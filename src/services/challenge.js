const dayjs = require("dayjs");
const { clampCurrency } = require("./finance");

async function getCategoryIdByName(db, name) {
  const row = await db.get(`SELECT id FROM categories WHERE name = ?`, name);
  return row?.id || null;
}

async function getCheckinMeta(db, challengeId, userId) {
  const today = dayjs().format("YYYY-MM-DD");
  const rows = await db.all(
    `SELECT checkin_date
     FROM challenge_checkins
     WHERE challenge_id = ? AND user_id = ?
     ORDER BY checkin_date DESC`,
    challengeId,
    userId
  );

  const checkinDates = rows.map((x) => x.checkin_date);
  const checkedToday = checkinDates.includes(today);

  let streak = 0;
  let cursor = dayjs(today);
  while (checkinDates.includes(cursor.format("YYYY-MM-DD"))) {
    streak += 1;
    cursor = cursor.subtract(1, "day");
  }

  return {
    checkinDates,
    checkedToday,
    streak,
    checkinCount: checkinDates.length,
  };
}

function buildResult(challenge, extra) {
  return {
    ...challenge,
    progress: Math.max(0, Math.min(100, Number(extra.progress || 0))),
    metricText: extra.metricText || "",
    suggestion: extra.suggestion || "",
    status: extra.status || challenge.status,
    checkedToday: Boolean(extra.checkedToday),
    streak: Number(extra.streak || 0),
    checkinCount: Number(extra.checkinCount || 0),
  };
}

async function evalNoTakeoutDays(db, challenge, userId) {
  const checkinMeta = await getCheckinMeta(db, challenge.id, userId);
  const target = Number(challenge.target_value || 7);
  const start = challenge.start_date;
  const end = challenge.end_date;
  const totalDays = Math.max(1, dayjs(end).diff(dayjs(start), "day") + 1);
  const categoryId = await getCategoryIdByName(db, "外卖");
  const takeawayDaysRow = categoryId
    ? await db.get(
        `SELECT COUNT(DISTINCT expense_date) AS cnt
         FROM expenses
         WHERE user_id = ? AND category_id = ? AND expense_date BETWEEN ? AND ?`,
        userId,
        categoryId,
        start,
        end
      )
    : { cnt: 0 };

  const takeawayDays = Number(takeawayDaysRow?.cnt || 0);
  const noTakeoutDays = Math.max(0, totalDays - takeawayDays);
  const completed = noTakeoutDays >= target;

  return buildResult(challenge, {
    progress: (noTakeoutDays / target) * 100,
    metricText: `已达成 ${noTakeoutDays}/${target} 天无外卖`,
    suggestion: completed ? "太稳了，继续保持。" : "下一步：把外卖替换成备餐或食堂。",
    status: completed ? "completed" : "active",
    ...checkinMeta,
  });
}

async function evalMilkTeaBudget(db, challenge, userId) {
  const checkinMeta = await getCheckinMeta(db, challenge.id, userId);
  const target = Number(challenge.target_value || 100);
  const categoryId = await getCategoryIdByName(db, "奶茶咖啡");
  const spentRow = categoryId
    ? await db.get(
        `SELECT COALESCE(SUM(amount), 0) AS spent
         FROM expenses
         WHERE user_id = ? AND category_id = ? AND expense_date BETWEEN ? AND ?`,
        userId,
        categoryId,
        challenge.start_date,
        challenge.end_date
      )
    : { spent: 0 };

  const spent = Number(spentRow?.spent || 0);
  const remain = clampCurrency(target - spent);
  const safeRatio = target > 0 ? (remain / target) * 100 : 0;

  return buildResult(challenge, {
    progress: safeRatio,
    metricText: `奶茶已花 ${spent.toFixed(2)} / 预算 ${target.toFixed(2)} 元`,
    suggestion: remain >= 0 ? `还可花 ${remain.toFixed(2)} 元` : `已超出 ${Math.abs(remain).toFixed(2)} 元`,
    status: remain >= 0 ? "active" : "failed",
    ...checkinMeta,
  });
}

async function evalNoImpulseBuy(db, challenge, userId) {
  const checkinMeta = await getCheckinMeta(db, challenge.id, userId);
  const row = await db.get(
    `SELECT COUNT(*) AS cnt
     FROM wishlist
     WHERE user_id = ? AND status = 'bought' AND is_need = 0 AND created_at BETWEEN ? AND ?`,
    userId,
    `${challenge.start_date}T00:00:00.000Z`,
    `${challenge.end_date}T23:59:59.999Z`
  );
  const impulseCount = Number(row?.cnt || 0);
  const ok = impulseCount === 0;

  return buildResult(challenge, {
    progress: ok ? 100 : 0,
    metricText: `冲动购买次数：${impulseCount}`,
    suggestion: ok ? "不错，本期没有冲动下单。" : "把想买的都先放进 48h 冷静清单。",
    status: ok ? "active" : "failed",
    ...checkinMeta,
  });
}

async function evaluateChallenge(db, challenge, userId) {
  if (challenge.type === "no_takeout_days") return evalNoTakeoutDays(db, challenge, userId);
  if (challenge.type === "milk_tea_budget") return evalMilkTeaBudget(db, challenge, userId);
  if (challenge.type === "no_impulse_buy") return evalNoImpulseBuy(db, challenge, userId);
  return buildResult(challenge, {
    progress: 0,
    metricText: "暂不支持该挑战类型",
    suggestion: "请使用系统推荐挑战模板。",
  });
}

module.exports = {
  evaluateChallenge,
};
