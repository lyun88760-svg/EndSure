(function () {
  const STORAGE_KEY = "end_sure_local_db_v1";
  const TOKEN_PREFIX = "local-token-";

  const DEFAULT_CATEGORIES = [
    "餐饮",
    "奶茶咖啡",
    "外卖",
    "交通",
    "购物",
    "娱乐",
    "学习",
    "房租",
    "水电网",
    "订阅",
    "医疗",
    "其他",
  ].map((name, i) => ({ id: i + 1, name, icon: "", type: "expense" }));

  function nowIso() {
    return new Date().toISOString();
  }

  function todayStr() {
    return new Date().toISOString().slice(0, 10);
  }

  function monthStr(dateStr) {
    return String(dateStr || "").slice(0, 7);
  }

  function parseJson(text) {
    try {
      return JSON.parse(text);
    } catch (_error) {
      return null;
    }
  }

  function createEmptyDb() {
    return {
      seq: {
        user: 0,
        expense: 0,
        budget: 0,
        wishlist: 0,
        subscription: 0,
        split: 0,
        splitMember: 0,
        challenge: 0,
        savingsGoal: 0,
        priceWatch: 0,
        impulseGuard: 0,
        household: 0,
        householdMember: 0,
        recurring: 0,
        consent: 0,
        riskSnapshot: 0,
      },
      sessions: {},
      users: [],
      categories: DEFAULT_CATEGORIES,
      budgets: [],
      expenses: [],
      wishlist: [],
      subscriptions: [],
      splits: [],
      splitMembers: [],
      challenges: [],
      savingsGoals: [],
      priceWatchItems: [],
      impulseGuards: [],
      households: [],
      householdMembers: [],
      recurringStreams: [],
      dataSharingConsents: [],
      riskSnapshots: [],
    };
  }

  function readDb() {
    const parsed = parseJson(localStorage.getItem(STORAGE_KEY) || "");
    if (!parsed || typeof parsed !== "object") {
      const init = createEmptyDb();
      writeDb(init);
      return init;
    }
    parsed.seq = parsed.seq || {};
    parsed.sessions = parsed.sessions || {};
    parsed.users = parsed.users || [];
    parsed.categories = parsed.categories?.length ? parsed.categories : DEFAULT_CATEGORIES;
    parsed.budgets = parsed.budgets || [];
    parsed.expenses = parsed.expenses || [];
    parsed.wishlist = parsed.wishlist || [];
    parsed.subscriptions = parsed.subscriptions || [];
    parsed.splits = parsed.splits || [];
    parsed.splitMembers = parsed.splitMembers || [];
    parsed.challenges = parsed.challenges || [];
    parsed.savingsGoals = parsed.savingsGoals || [];
    parsed.priceWatchItems = parsed.priceWatchItems || [];
    parsed.impulseGuards = parsed.impulseGuards || [];
    parsed.households = parsed.households || [];
    parsed.householdMembers = parsed.householdMembers || [];
    parsed.recurringStreams = parsed.recurringStreams || [];
    parsed.dataSharingConsents = parsed.dataSharingConsents || [];
    parsed.riskSnapshots = parsed.riskSnapshots || [];
    return parsed;
  }

  function writeDb(db) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  function nextId(db, key) {
    const current = Number(db.seq[key] || 0) + 1;
    db.seq[key] = current;
    return current;
  }

  function sanitizeUser(user) {
    return {
      id: user.id,
      email: user.email,
      nickname: user.nickname || "",
      currency: user.currency || "CNY",
      monthly_budget: Number(user.monthly_budget || 0),
      is_admin: 0,
      created_at: user.created_at,
    };
  }

  function parseBody(request) {
    if (request.isForm) return request.body;
    if (typeof request.body === "string") {
      return parseJson(request.body) || {};
    }
    if (request.body && typeof request.body === "object") {
      return request.body;
    }
    return {};
  }

  function parseTokenFromHeaders(headers) {
    const auth = headers.get("Authorization") || "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    return token;
  }

  function getCurrentUser(db, headers) {
    const token = parseTokenFromHeaders(headers);
    if (!token) return null;
    const userId = Number(db.sessions[token] || 0);
    if (!userId) return null;
    return db.users.find((u) => u.id === userId) || null;
  }

  function requireUser(db, headers) {
    const user = getCurrentUser(db, headers);
    if (!user) {
      const err = new Error("请先登录");
      err.status = 401;
      throw err;
    }
    return user;
  }

  function daysLeftOfMonth(month) {
    const now = new Date();
    const [y, m] = String(month || "").split("-").map(Number);
    if (!y || !m) return 0;
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    if (currentMonth !== month) {
      const total = new Date(y, m, 0).getDate();
      return Math.max(0, total - 1);
    }
    const total = new Date(y, m, 0).getDate();
    return Math.max(0, total - now.getDate());
  }

  function getBudget(db, userId, month) {
    return db.budgets.find((b) => b.user_id === userId && b.month === month) || null;
  }

  function calcChallengeProgress(challenge, monthExpenses) {
    const spentTakeout = monthExpenses
      .filter((e) => ["外卖", "奶茶咖啡"].includes(e.category_name || ""))
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);

    if (challenge.type === "no_takeout_days") {
      const target = Math.max(1, Number(challenge.target_value || 1));
      const progress = Math.min(100, (Number(challenge.streak || 0) / target) * 100);
      return {
        progress,
        metricText: `目标 ${target} 天，当前连续 ${challenge.streak || 0} 天`,
        suggestion: progress >= 100 ? "挑战达成，继续保持。" : "今天忍住外卖就能继续积累连续天数。",
      };
    }

    if (challenge.type === "milk_tea_budget") {
      const target = Math.max(1, Number(challenge.target_value || 1));
      const used = monthExpenses
        .filter((e) => (e.category_name || "") === "奶茶咖啡")
        .reduce((sum, e) => sum + Number(e.amount || 0), 0);
      const remaining = Math.max(0, target - used);
      const progress = Math.min(100, ((target - remaining) / target) * 100);
      return {
        progress,
        metricText: `奶茶预算 ${target.toFixed(2)}，已用 ${used.toFixed(2)}，剩余 ${remaining.toFixed(2)}`,
        suggestion: remaining > 0 ? "可以继续控制单杯金额。" : "本月奶茶预算已用尽，建议暂停。",
      };
    }

    const target = Math.max(1, Number(challenge.target_value || 1));
    const impulseSpent = monthExpenses
      .filter((e) => ["购物", "娱乐"].includes(e.category_name || ""))
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const progress = impulseSpent <= target ? 100 : Math.max(0, 100 - ((impulseSpent - target) / target) * 100);
    return {
      progress,
      metricText: `冲动消费阈值 ${target.toFixed(2)}，当前估算 ${impulseSpent.toFixed(2)}`,
      suggestion: impulseSpent <= target ? "控制得不错，继续保持。" : "本周减少非刚需购买。",
    };
  }

  function computeSummary(db, user, month) {
    const expenses = db.expenses
      .filter((e) => e.user_id === user.id && monthStr(e.expense_date) === month)
      .map((e) => {
        const c = db.categories.find((x) => x.id === e.category_id);
        return {
          ...e,
          category_name: c?.name || "未分类",
        };
      });

    const monthSpent = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const budget = getBudget(db, user.id, month);
    const totalBudget = Number(budget?.total_budget || user.monthly_budget || 0);
    const daysLeft = daysLeftOfMonth(month);
    const monthRemaining = totalBudget - monthSpent;
    const todayRecommendedLimit = daysLeft > 0 ? monthRemaining / daysLeft : monthRemaining;

    const categoryTotals = db.categories.map((c) => ({
      categoryId: c.id,
      name: c.name,
      total: expenses
        .filter((e) => e.category_id === c.id)
        .reduce((sum, e) => sum + Number(e.amount || 0), 0),
    }));

    const today = new Date();
    const reminders = db.subscriptions
      .filter((s) => s.user_id === user.id && Number(s.is_active) === 1)
      .map((s) => {
        const billingDay = Math.min(Math.max(Number(s.billing_day || 1), 1), 31);
        let next = new Date(today.getFullYear(), today.getMonth(), billingDay);
        if (next < today) {
          next = new Date(today.getFullYear(), today.getMonth() + 1, billingDay);
        }
        const days = Math.ceil((next.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
        return {
          name: s.name,
          amount: Number(s.amount || 0),
          daysLeft: Math.max(0, days),
          billingDate: next.toISOString().slice(0, 10),
        };
      })
      .filter((r) => r.daysLeft <= 7)
      .sort((a, b) => a.daysLeft - b.daysLeft);

    const monthExpenses = expenses;
    const challengeReminders = db.challenges
      .filter((c) => c.user_id === user.id && c.status === "active")
      .map((c) => {
        const detail = calcChallengeProgress(c, monthExpenses);
        const checkedToday = c.last_checkin_date === todayStr();
        return {
          id: c.id,
          message: checkedToday ? `「${c.title}」今日已打卡` : `「${c.title}」今天还没打卡`,
          streak: Number(c.streak || 0),
          checkedToday,
          progress: detail.progress,
        };
      });

    return {
      month,
      monthSpent,
      totalBudget,
      monthRemaining,
      daysLeft,
      todayRecommendedLimit,
      categoryTotals,
      reminders,
      challengeReminders,
      categoryBudgets: {
        food: Number(budget?.food_budget || 0),
        shopping: Number(budget?.shopping_budget || 0),
        entertainment: Number(budget?.entertainment_budget || 0),
        transport: Number(budget?.transport_budget || 0),
      },
    };
  }

  function adviceForScenario(summary, scenario, payload) {
    const analysis = [];
    if (scenario === "buy_decision") {
      const price = Number(payload.price || 0);
      const remain = Number(summary.monthRemaining || 0);
      const days = Math.max(1, Number(summary.daysLeft || 1));
      const after = remain - price;
      const afterDaily = after / days;

      if (after < 0) {
        return {
          decision: "不建议买",
          analysis: [
            `买完会超预算 ${Math.abs(after).toFixed(2)} 元。`,
            `剩余 ${days} 天日均可花会降到 ${afterDaily.toFixed(2)} 元。`,
            "建议先放入 48 小时冷静清单。",
          ],
        };
      }

      if (afterDaily < 30 && payload.isNeed !== true) {
        return {
          decision: "建议等等",
          analysis: [
            `买完后本月剩余 ${after.toFixed(2)} 元。`,
            `日均可花将降到 ${afterDaily.toFixed(2)} 元。`,
            "如果不是刚需，先冷静 48 小时。",
          ],
        };
      }

      return {
        decision: "可以买",
        analysis: [
          `买完后本月预计还剩 ${after.toFixed(2)} 元。`,
          `接下来 ${days} 天日均可花 ${afterDaily.toFixed(2)} 元。`,
          "建议同步记录一次对应节省动作，降低后悔概率。",
        ],
      };
    }

    if (scenario === "overspent_plan") {
      const over = Math.max(0, -Number(summary.monthRemaining || 0));
      return {
        decision: over > 0 ? "先止损" : "预算稳定",
        analysis: over > 0
          ? [
            `你已超支 ${over.toFixed(2)} 元。`,
            "建议暂停外卖和非必要网购 3 天。",
            "优先保证房租、餐饮、交通等刚需。",
          ]
          : ["你当前没有超预算，继续按今日额度消费即可。"],
      };
    }

    if (scenario === "save_money") {
      analysis.push("优先减少高频小额消费（奶茶、外卖、零食）。");
      analysis.push("把非刚需购买先加入冷静清单，48 小时后再决定。");
      analysis.push("每周至少设置 1 个省钱挑战并打卡。 ");
      return { decision: "本周省钱建议", analysis };
    }

    return {
      decision: "本周消费复盘",
      analysis: [
        `本月已花 ${Number(summary.monthSpent || 0).toFixed(2)} 元。`,
        `本月剩余 ${Number(summary.monthRemaining || 0).toFixed(2)} 元。`,
        "建议优先控制外卖和冲动购物。",
      ],
    };
  }

  function parseExpenseFromText(text) {
    const str = String(text || "").trim();
    const amountMatch = str.match(/(\d+(?:\.\d+)?)/);
    const amount = Number(amountMatch?.[1] || 0);

    let categoryName = "其他";
    if (/奶茶|咖啡/.test(str)) categoryName = "奶茶咖啡";
    else if (/外卖|美团|饿了么/.test(str)) categoryName = "外卖";
    else if (/地铁|公交|打车|滴滴|交通/.test(str)) categoryName = "交通";
    else if (/电影|演唱会|娱乐/.test(str)) categoryName = "娱乐";
    else if (/超市|买菜|午饭|晚饭|早餐|餐/.test(str)) categoryName = "餐饮";
    else if (/购物|淘宝|京东|拼多多/.test(str)) categoryName = "购物";

    return { amount, categoryName, note: str };
  }

  function requireConfirmDelete(body) {
    if (String(body.confirmText || "").trim() !== "DELETE") {
      const err = new Error("请在确认文本中输入 DELETE");
      err.status = 400;
      throw err;
    }
  }

  function buildLocalError(message, status) {
    const err = new Error(message || "请求失败");
    err.status = status || 400;
    return err;
  }

  function asExpenseList(db, userId, month) {
    return db.expenses
      .filter((e) => e.user_id === userId && monthStr(e.expense_date) === month)
      .sort((a, b) => String(b.expense_date).localeCompare(String(a.expense_date)) || b.id - a.id)
      .map((e) => {
        const category = db.categories.find((c) => c.id === e.category_id);
        return {
          id: e.id,
          amount: Number(e.amount),
          category_id: e.category_id,
          category_name: category?.name || "未分类",
          note: e.note || "",
          expense_date: e.expense_date,
          created_at: e.created_at,
        };
      });
  }

  function toSavingsGoalView(row) {
    const target = Number(row.target_amount || 0);
    const current = Number(row.current_amount || 0);
    const progress = target > 0 ? Math.min(100, (current / target) * 100) : 0;
    return {
      ...row,
      progress: Number(progress.toFixed(1)),
      remaining_amount: Math.max(0, target - current),
    };
  }

  function getMembership(db, userId) {
    return db.householdMembers.find((m) => m.user_id === userId) || null;
  }

  function getHouseholdById(db, householdId) {
    return db.households.find((h) => h.id === householdId) || null;
  }

  function getHouseholdContext(db, user, month) {
    const membership = getMembership(db, user.id);
    if (!membership) return null;
    const household = getHouseholdById(db, membership.household_id);
    if (!household) return null;

    const members = db.householdMembers
      .filter((m) => m.household_id === household.id)
      .sort((a, b) => (a.role === "owner" ? -1 : 1) - (b.role === "owner" ? -1 : 1) || String(a.created_at).localeCompare(String(b.created_at)))
      .map((m) => {
        const memberUser = db.users.find((u) => u.id === m.user_id);
        const spent = db.expenses
          .filter((e) => e.user_id === m.user_id && monthStr(e.expense_date) === month)
          .reduce((sum, e) => sum + Number(e.amount || 0), 0);
        return {
          userId: m.user_id,
          role: m.role,
          email: memberUser?.email || "",
          nickname: memberUser?.nickname || "",
          joinedAt: m.created_at,
          monthSpent: spent,
        };
      });

    return {
      householdId: household.id,
      name: household.name,
      inviteCode: household.invite_code,
      ownerUserId: household.owner_user_id,
      myRole: membership.role,
      members,
      monthSpentTotal: members.reduce((sum, m) => sum + Number(m.monthSpent || 0), 0),
    };
  }

  function getOverdraftForecastLocal(db, user, days = 7, persist = false) {
    const scopeDays = Math.max(1, Math.min(30, Number(days || 7)));
    const month = new Date().toISOString().slice(0, 7);
    const summary = computeSummary(db, user, month);
    const today = new Date();
    const end = new Date(today.getTime() + scopeDays * 24 * 60 * 60 * 1000);
    const endStr = end.toISOString().slice(0, 10);

    const recurringDueSoon = db.recurringStreams
      .filter((x) => x.user_id === user.id && x.direction === "outflow" && Number(x.is_active) === 1)
      .filter((x) => !x.predicted_next_date || x.predicted_next_date <= endStr);
    const recurringOutflow = recurringDueSoon.reduce((sum, x) => sum + Number(x.last_amount || x.average_amount || 0), 0);

    const subsOutflow = db.subscriptions
      .filter((s) => s.user_id === user.id && Number(s.is_active) === 1)
      .reduce((sum, s) => sum + Number(s.amount || 0), 0);

    const dailyAvg = Number(summary.monthSpent || 0) / Math.max(1, new Date().getDate());
    const variableOutflow = dailyAvg * scopeDays;

    const availableBalance = Number(summary.monthRemaining || 0);
    const projectedOutflow = recurringOutflow + subsOutflow + variableOutflow;
    const projectedRemaining = availableBalance - projectedOutflow;
    const level = projectedRemaining < 0 ? "high" : projectedRemaining < 100 ? "medium" : "low";

    const payload = {
      days: scopeDays,
      asOf: nowIso(),
      availableBalance,
      projectedOutflow,
      projectedRemaining,
      recurringOutflow,
      subscriptionOutflow: subsOutflow,
      variableOutflow,
      dailyAverageSpend: dailyAvg,
      level,
      topDrivers: recurringDueSoon.slice(0, 5).map((x) => ({
        source: "local_recurring",
        label: x.merchant_name || x.description || "Recurring outflow",
        amount: Number(x.last_amount || x.average_amount || 0),
        dueDate: x.predicted_next_date || null,
      })),
    };
    if (persist) {
      db.riskSnapshots.push({
        id: nextId(db, "riskSnapshot"),
        user_id: user.id,
        scope: "overdraft_forecast",
        payload_json: JSON.stringify(payload),
        created_at: nowIso(),
      });
    }
    return payload;
  }

  async function handle(request) {
    const db = readDb();
    const method = String(request.method || "GET").toUpperCase();
    const url = new URL(request.url, window.location.origin);
    const path = url.pathname;
    const body = parseBody(request);

    if (path === "/api/auth/register" && method === "POST") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const nickname = String(body.nickname || "").trim();

      if (!email || !password) throw buildLocalError("邮箱和密码必填", 400);
      if (password.length < 8) throw buildLocalError("密码至少 8 位", 400);
      if (db.users.some((u) => u.email === email)) throw buildLocalError("该邮箱已注册", 409);

      const user = {
        id: nextId(db, "user"),
        email,
        password,
        nickname,
        currency: "CNY",
        monthly_budget: 0,
        is_admin: 0,
        created_at: nowIso(),
      };
      db.users.push(user);
      const token = `${TOKEN_PREFIX}${user.id}-${Date.now()}`;
      db.sessions[token] = user.id;
      writeDb(db);
      return { token, user: sanitizeUser(user) };
    }

    if (path === "/api/auth/login" && method === "POST") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const user = db.users.find((u) => u.email === email);
      if (!user || user.password !== password) {
        throw buildLocalError("邮箱或密码错误", 401);
      }
      const token = `${TOKEN_PREFIX}${user.id}-${Date.now()}`;
      db.sessions[token] = user.id;
      writeDb(db);
      return { token, user: sanitizeUser(user) };
    }

    if (path === "/api/auth/me" && method === "GET") {
      const user = requireUser(db, request.headers);
      return sanitizeUser(user);
    }

    if (path === "/api/bootstrap" && method === "GET") {
      const user = requireUser(db, request.headers);
      const month = url.searchParams.get("month") || new Date().toISOString().slice(0, 7);
      const summary = computeSummary(db, user, month);
      return {
        categories: db.categories,
        challengeReminders: summary.challengeReminders || [],
      };
    }

    if (path === "/api/summary" && method === "GET") {
      const user = requireUser(db, request.headers);
      const month = url.searchParams.get("month") || new Date().toISOString().slice(0, 7);
      return computeSummary(db, user, month);
    }

    if (path === "/api/dashboard" && method === "GET") {
      const user = requireUser(db, request.headers);
      const month = url.searchParams.get("month") || new Date().toISOString().slice(0, 7);
      const summary = computeSummary(db, user, month);
      const expenses = asExpenseList(db, user.id, month);
      const wishlist = db.wishlist
        .filter((w) => w.user_id === user.id)
        .sort((a, b) => b.id - a.id)
        .map((w) => ({
          ...w,
          can_decide: w.status === "cooling" && new Date(w.cooldown_until).getTime() <= Date.now() ? 1 : 0,
        }));
      const subscriptions = db.subscriptions
        .filter((s) => s.user_id === user.id)
        .sort((a, b) => b.id - a.id);
      const splits = db.splits
        .filter((s) => s.user_id === user.id)
        .sort((a, b) => b.id - a.id)
        .map((s) => ({
          ...s,
          members: db.splitMembers.filter((m) => m.split_id === s.id),
        }));
      const challenges = db.challenges
        .filter((c) => c.user_id === user.id)
        .sort((a, b) => b.id - a.id)
        .map((c) => {
          const ext = calcChallengeProgress(c, expenses);
          return {
            ...c,
            progress: ext.progress,
            metricText: ext.metricText,
            suggestion: ext.suggestion,
            checkedToday: c.last_checkin_date === todayStr(),
          };
        });
      const savingsGoals = db.savingsGoals
        .filter((x) => x.user_id === user.id)
        .sort((a, b) => b.id - a.id)
        .map(toSavingsGoalView);
      const priceWatchItems = db.priceWatchItems
        .filter((x) => x.user_id === user.id)
        .sort((a, b) => b.id - a.id);
      const impulseGuards = db.impulseGuards
        .filter((x) => x.user_id === user.id)
        .sort((a, b) => b.id - a.id)
        .map((x) => ({
          ...x,
          can_decide: x.decision === "pending" && new Date(x.cooling_until).getTime() <= Date.now() ? 1 : 0,
        }));
      const household = getHouseholdContext(db, user, month);
      const recurringDueSoon = db.recurringStreams
        .filter((x) => x.user_id === user.id && Number(x.is_active) === 1 && x.direction === "outflow")
        .sort((a, b) => String(a.predicted_next_date || "").localeCompare(String(b.predicted_next_date || "")))
        .slice(0, 20);
      const riskForecast = getOverdraftForecastLocal(db, user, 7);
      const riskAlerts =
        riskForecast.level !== "low"
          ? [
            {
              level: riskForecast.level,
              message:
                riskForecast.level === "high"
                  ? `预计 7 天后资金缺口 ${Math.abs(Number(riskForecast.projectedRemaining || 0)).toFixed(2)} 元。`
                  : `预计 7 天后资金紧张，剩余 ${Number(riskForecast.projectedRemaining || 0).toFixed(2)} 元。`,
            },
          ]
          : [];

      return {
        month,
        summary: {
          ...summary,
          challenges,
          riskForecast,
          riskAlerts,
        },
        categories: db.categories,
        expenses,
        wishlist,
        subscriptions,
        splits,
        recurringDueSoon,
        riskForecast,
        dataSharingConsents: db.dataSharingConsents
          .filter((x) => x.user_id === user.id)
          .sort((a, b) => b.id - a.id)
          .map((x) => ({ ...x, scopes: x.scopes_json ? JSON.parse(x.scopes_json) : [] })),
        savingsGoals,
        priceWatchItems,
        impulseGuards,
        household,
        challenges,
        challengeReminders: summary.challengeReminders || [],
        pushConfig: { enabled: false, vapidPublicKey: null },
        passkeys: [],
        plaidStatus: {
          enabled: false,
          linkedItems: 0,
          recurringOutflowStreams: recurringDueSoon.length,
        },
      };
    }

    if (path === "/api/expenses" && method === "GET") {
      const user = requireUser(db, request.headers);
      const month = url.searchParams.get("month") || new Date().toISOString().slice(0, 7);
      return asExpenseList(db, user.id, month);
    }

    if (path === "/api/expenses" && method === "POST") {
      const user = requireUser(db, request.headers);
      const amount = Number(body.amount || 0);
      if (!Number.isFinite(amount) || amount <= 0) throw buildLocalError("金额必须大于 0", 400);
      const categoryId = Number(body.categoryId || 0) || db.categories[db.categories.length - 1].id;
      const expense = {
        id: nextId(db, "expense"),
        user_id: user.id,
        amount,
        category_id: categoryId,
        note: String(body.note || ""),
        expense_date: String(body.expenseDate || todayStr()),
        created_at: nowIso(),
      };
      db.expenses.push(expense);
      writeDb(db);
      return { ok: true, id: expense.id };
    }

    if (path === "/api/voice/parse" && method === "POST") {
      const user = requireUser(db, request.headers);
      const parsed = parseExpenseFromText(body.text);
      if (!parsed.amount) throw buildLocalError("未识别到有效金额", 400);
      if (body.save === true) {
        const cat = db.categories.find((c) => c.name === parsed.categoryName) || db.categories[db.categories.length - 1];
        db.expenses.push({
          id: nextId(db, "expense"),
          user_id: user.id,
          amount: Number(parsed.amount),
          category_id: cat.id,
          note: parsed.note,
          expense_date: todayStr(),
          created_at: nowIso(),
        });
        writeDb(db);
      }
      return {
        amount: parsed.amount,
        categoryName: parsed.categoryName,
        note: parsed.note,
      };
    }

    if (path === "/api/ocr/expense" && method === "POST") {
      requireUser(db, request.headers);
      throw buildLocalError("离线模式暂不支持 OCR，请先用手动或语音记账", 501);
    }

    if (path === "/api/budget" && method === "POST") {
      const user = requireUser(db, request.headers);
      const month = String(body.month || new Date().toISOString().slice(0, 7));
      const totalBudget = Number(body.totalBudget || 0);
      if (!Number.isFinite(totalBudget) || totalBudget < 0) throw buildLocalError("预算格式不正确", 400);

      const existing = getBudget(db, user.id, month);
      if (existing) {
        existing.total_budget = totalBudget;
        existing.food_budget = Number(body.foodBudget || 0);
        existing.shopping_budget = Number(body.shoppingBudget || 0);
        existing.entertainment_budget = Number(body.entertainmentBudget || 0);
        existing.transport_budget = Number(body.transportBudget || 0);
      } else {
        db.budgets.push({
          id: nextId(db, "budget"),
          user_id: user.id,
          month,
          total_budget: totalBudget,
          food_budget: Number(body.foodBudget || 0),
          shopping_budget: Number(body.shoppingBudget || 0),
          entertainment_budget: Number(body.entertainmentBudget || 0),
          transport_budget: Number(body.transportBudget || 0),
          created_at: nowIso(),
        });
      }

      user.monthly_budget = totalBudget;
      writeDb(db);
      return { ok: true };
    }

    if (path === "/api/ai/advice" && method === "POST") {
      const user = requireUser(db, request.headers);
      const month = String(body.month || new Date().toISOString().slice(0, 7));
      const summary = computeSummary(db, user, month);
      return adviceForScenario(summary, String(body.scenario || "general"), body.data || {});
    }

    if (path === "/api/wishlist" && method === "GET") {
      const user = requireUser(db, request.headers);
      const now = Date.now();
      return db.wishlist
        .filter((w) => w.user_id === user.id)
        .sort((a, b) => b.id - a.id)
        .map((w) => ({
          ...w,
          can_decide: w.status === "cooling" && new Date(w.cooldown_until).getTime() <= now ? 1 : 0,
        }));
    }

    if (path === "/api/wishlist" && method === "POST") {
      const user = requireUser(db, request.headers);
      const itemName = String(body.itemName || "").trim();
      const price = Number(body.price || 0);
      if (!itemName || !price) throw buildLocalError("请填写完整的愿望清单信息", 400);
      const cooldown = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
      db.wishlist.push({
        id: nextId(db, "wishlist"),
        user_id: user.id,
        item_name: itemName,
        price,
        is_need: body.isNeed === true ? 1 : 0,
        status: "cooling",
        cooldown_until: cooldown,
        created_at: nowIso(),
      });
      writeDb(db);
      return { ok: true };
    }

    const wishlistPatch = path.match(/^\/api\/wishlist\/(\d+)$/);
    if (wishlistPatch && method === "PATCH") {
      const user = requireUser(db, request.headers);
      const id = Number(wishlistPatch[1]);
      const item = db.wishlist.find((w) => w.id === id && w.user_id === user.id);
      if (!item) throw buildLocalError("记录不存在", 404);
      const status = String(body.status || "");
      if (!["cooling", "bought", "skipped"].includes(status)) throw buildLocalError("状态不合法", 400);
      item.status = status;
      writeDb(db);
      return { ok: true };
    }

    if (path === "/api/subscriptions" && method === "GET") {
      const user = requireUser(db, request.headers);
      return db.subscriptions
        .filter((s) => s.user_id === user.id)
        .sort((a, b) => b.id - a.id);
    }

    if (path === "/api/subscriptions" && method === "POST") {
      const user = requireUser(db, request.headers);
      const name = String(body.name || "").trim();
      const amount = Number(body.amount || 0);
      const billingDay = Number(body.billingDay || 1);
      if (!name || !amount) throw buildLocalError("订阅参数不完整", 400);
      db.subscriptions.push({
        id: nextId(db, "subscription"),
        user_id: user.id,
        name,
        amount,
        billing_day: Math.min(31, Math.max(1, billingDay)),
        cycle: "monthly",
        is_active: 1,
        last_used_at: null,
        created_at: nowIso(),
      });
      writeDb(db);
      return { ok: true };
    }

    const subPatch = path.match(/^\/api\/subscriptions\/(\d+)$/);
    if (subPatch && method === "PATCH") {
      const user = requireUser(db, request.headers);
      const id = Number(subPatch[1]);
      const item = db.subscriptions.find((s) => s.id === id && s.user_id === user.id);
      if (!item) throw buildLocalError("订阅不存在", 404);
      if (Object.prototype.hasOwnProperty.call(body, "is_active")) {
        item.is_active = Number(body.is_active) === 1 ? 1 : 0;
      }
      if (Object.prototype.hasOwnProperty.call(body, "last_used_at")) {
        item.last_used_at = String(body.last_used_at || "") || null;
      }
      writeDb(db);
      return { ok: true };
    }

    if (path === "/api/splits" && method === "GET") {
      const user = requireUser(db, request.headers);
      return db.splits
        .filter((s) => s.user_id === user.id)
        .sort((a, b) => b.id - a.id)
        .map((s) => ({
          ...s,
          members: db.splitMembers.filter((m) => m.split_id === s.id),
        }));
    }

    if (path === "/api/splits" && method === "POST") {
      const user = requireUser(db, request.headers);
      const title = String(body.title || "").trim();
      const totalAmount = Number(body.totalAmount || 0);
      const members = Array.isArray(body.members) ? body.members : [];
      if (!title || !totalAmount || members.length < 2) throw buildLocalError("分账参数不完整", 400);

      const splitId = nextId(db, "split");
      db.splits.push({
        id: splitId,
        user_id: user.id,
        title,
        total_amount: totalAmount,
        split_mode: "equal",
        created_at: nowIso(),
      });

      const per = totalAmount / members.length;
      for (const member of members) {
        db.splitMembers.push({
          id: nextId(db, "splitMember"),
          split_id: splitId,
          member_name: String(member.name || "成员"),
          amount: per,
          paid_amount: 0,
        });
      }

      writeDb(db);
      return { ok: true };
    }

    if (path === "/api/challenges" && method === "GET") {
      const user = requireUser(db, request.headers);
      const month = new Date().toISOString().slice(0, 7);
      const monthExpenses = asExpenseList(db, user.id, month);
      return db.challenges
        .filter((c) => c.user_id === user.id)
        .sort((a, b) => b.id - a.id)
        .map((c) => {
          const ext = calcChallengeProgress(c, monthExpenses);
          return {
            ...c,
            progress: ext.progress,
            metricText: ext.metricText,
            suggestion: ext.suggestion,
            checkedToday: c.last_checkin_date === todayStr(),
          };
        });
    }

    if (path === "/api/challenges" && method === "POST") {
      const user = requireUser(db, request.headers);
      const type = String(body.type || "no_takeout_days");
      const targetValue = Number(body.targetValue || 1);
      const title = String(body.title || "省钱挑战").trim();
      db.challenges.push({
        id: nextId(db, "challenge"),
        user_id: user.id,
        type,
        title,
        target_value: Math.max(1, targetValue),
        status: "active",
        streak: 0,
        last_checkin_date: null,
        created_at: nowIso(),
      });
      writeDb(db);
      return { ok: true };
    }

    if (path === "/api/challenges/templates" && method === "POST") {
      const user = requireUser(db, request.headers);
      const templates = [
        { type: "no_takeout_days", title: "7 天不点外卖", target_value: 7 },
        { type: "milk_tea_budget", title: "本月奶茶预算控制", target_value: 120 },
        { type: "no_impulse_buy", title: "本周不冲动购物", target_value: 1 },
      ];
      for (const t of templates) {
        const exists = db.challenges.some((c) => c.user_id === user.id && c.type === t.type && c.status === "active");
        if (exists) continue;
        db.challenges.push({
          id: nextId(db, "challenge"),
          user_id: user.id,
          type: t.type,
          title: t.title,
          target_value: t.target_value,
          status: "active",
          streak: 0,
          last_checkin_date: null,
          created_at: nowIso(),
        });
      }
      writeDb(db);
      return { ok: true };
    }

    const challengeCheckin = path.match(/^\/api\/challenges\/(\d+)\/checkin$/);
    if (challengeCheckin && method === "POST") {
      const user = requireUser(db, request.headers);
      const id = Number(challengeCheckin[1]);
      const c = db.challenges.find((x) => x.id === id && x.user_id === user.id);
      if (!c) throw buildLocalError("挑战不存在", 404);
      if (c.last_checkin_date !== todayStr()) {
        c.streak = Number(c.streak || 0) + 1;
        c.last_checkin_date = todayStr();
        writeDb(db);
      }
      return { ok: true };
    }

    if (path === "/api/savings-goals" && method === "GET") {
      const user = requireUser(db, request.headers);
      return db.savingsGoals
        .filter((x) => x.user_id === user.id)
        .sort((a, b) => b.id - a.id)
        .map(toSavingsGoalView);
    }

    if (path === "/api/savings-goals" && method === "POST") {
      const user = requireUser(db, request.headers);
      const name = String(body.name || "").trim();
      const targetAmount = Number(body.targetAmount || 0);
      const currentAmount = Number(body.currentAmount || 0);
      const targetDate = String(body.targetDate || "").trim();
      if (!name || name.length > 80) throw buildLocalError("目标名称不合法", 400);
      if (!Number.isFinite(targetAmount) || targetAmount <= 0) throw buildLocalError("目标金额必须大于 0", 400);
      if (!Number.isFinite(currentAmount) || currentAmount < 0) throw buildLocalError("当前金额不合法", 400);
      if (targetDate && !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) throw buildLocalError("目标日期格式应为 YYYY-MM-DD", 400);
      const row = {
        id: nextId(db, "savingsGoal"),
        user_id: user.id,
        name,
        target_amount: targetAmount,
        current_amount: currentAmount,
        target_date: targetDate || null,
        status: "active",
        created_at: nowIso(),
        updated_at: nowIso(),
      };
      db.savingsGoals.push(row);
      writeDb(db);
      return toSavingsGoalView(row);
    }

    const savingsPatch = path.match(/^\/api\/savings-goals\/(\d+)$/);
    if (savingsPatch && method === "PATCH") {
      const user = requireUser(db, request.headers);
      const id = Number(savingsPatch[1]);
      const row = db.savingsGoals.find((x) => x.id === id && x.user_id === user.id);
      if (!row) throw buildLocalError("目标不存在", 404);

      if (body.name !== undefined) {
        const name = String(body.name || "").trim();
        if (!name || name.length > 80) throw buildLocalError("目标名称不合法", 400);
        row.name = name;
      }
      if (body.targetAmount !== undefined) {
        const targetAmount = Number(body.targetAmount);
        if (!Number.isFinite(targetAmount) || targetAmount <= 0) throw buildLocalError("目标金额必须大于 0", 400);
        row.target_amount = targetAmount;
      }
      if (body.currentAmount !== undefined) {
        const currentAmount = Number(body.currentAmount);
        if (!Number.isFinite(currentAmount) || currentAmount < 0) throw buildLocalError("当前金额不合法", 400);
        row.current_amount = currentAmount;
      }
      if (body.increment !== undefined) {
        const increment = Number(body.increment);
        if (!Number.isFinite(increment)) throw buildLocalError("增量金额不合法", 400);
        row.current_amount = Math.max(0, Number(row.current_amount || 0) + increment);
      }
      if (body.targetDate !== undefined) {
        const targetDate = String(body.targetDate || "").trim();
        if (targetDate && !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) throw buildLocalError("目标日期格式应为 YYYY-MM-DD", 400);
        row.target_date = targetDate || null;
      }
      if (body.status !== undefined) {
        const status = String(body.status || "");
        if (!["active", "completed", "paused", "cancelled"].includes(status)) {
          throw buildLocalError("状态不合法", 400);
        }
        row.status = status;
      }
      row.updated_at = nowIso();
      writeDb(db);
      return toSavingsGoalView(row);
    }

    if (savingsPatch && method === "DELETE") {
      const user = requireUser(db, request.headers);
      const id = Number(savingsPatch[1]);
      const before = db.savingsGoals.length;
      db.savingsGoals = db.savingsGoals.filter((x) => !(x.id === id && x.user_id === user.id));
      if (db.savingsGoals.length === before) throw buildLocalError("目标不存在", 404);
      writeDb(db);
      return { ok: true };
    }

    if (path === "/api/price-watch" && method === "GET") {
      const user = requireUser(db, request.headers);
      return db.priceWatchItems
        .filter((x) => x.user_id === user.id)
        .sort((a, b) => b.id - a.id);
    }

    if (path === "/api/price-watch" && method === "POST") {
      const user = requireUser(db, request.headers);
      const itemName = String(body.itemName || "").trim();
      const source = String(body.source || "").trim();
      const targetPrice = Number(body.targetPrice || 0);
      const currentPrice = body.currentPrice === undefined ? null : Number(body.currentPrice);
      if (!itemName || itemName.length > 120) throw buildLocalError("商品名不合法", 400);
      if (!Number.isFinite(targetPrice) || targetPrice <= 0) throw buildLocalError("目标价格必须大于 0", 400);
      if (currentPrice !== null && (!Number.isFinite(currentPrice) || currentPrice <= 0)) {
        throw buildLocalError("当前价格不合法", 400);
      }
      const row = {
        id: nextId(db, "priceWatch"),
        user_id: user.id,
        item_name: itemName,
        source: source || null,
        target_price: targetPrice,
        current_price: currentPrice,
        last_checked_at: currentPrice !== null ? nowIso() : null,
        status: currentPrice !== null && currentPrice <= targetPrice ? "hit_target" : "watching",
        created_at: nowIso(),
        updated_at: nowIso(),
      };
      db.priceWatchItems.push(row);
      writeDb(db);
      return row;
    }

    const priceWatchPatch = path.match(/^\/api\/price-watch\/(\d+)$/);
    if (priceWatchPatch && method === "PATCH") {
      const user = requireUser(db, request.headers);
      const id = Number(priceWatchPatch[1]);
      const row = db.priceWatchItems.find((x) => x.id === id && x.user_id === user.id);
      if (!row) throw buildLocalError("价格观察项不存在", 404);
      if (body.itemName !== undefined) {
        const itemName = String(body.itemName || "").trim();
        if (!itemName || itemName.length > 120) throw buildLocalError("商品名不合法", 400);
        row.item_name = itemName;
      }
      if (body.source !== undefined) {
        const source = String(body.source || "").trim();
        if (source.length > 120) throw buildLocalError("来源过长", 400);
        row.source = source || null;
      }
      if (body.targetPrice !== undefined) {
        const targetPrice = Number(body.targetPrice);
        if (!Number.isFinite(targetPrice) || targetPrice <= 0) throw buildLocalError("目标价格不合法", 400);
        row.target_price = targetPrice;
      }
      if (body.currentPrice !== undefined) {
        const currentPrice = Number(body.currentPrice);
        if (!Number.isFinite(currentPrice) || currentPrice <= 0) throw buildLocalError("当前价格不合法", 400);
        row.current_price = currentPrice;
        row.last_checked_at = nowIso();
      }
      if (body.status !== undefined) {
        const status = String(body.status || "");
        if (!["watching", "hit_target", "archived"].includes(status)) throw buildLocalError("状态不合法", 400);
        row.status = status;
      }
      if (Number(row.current_price || 0) > 0 && Number(row.current_price) <= Number(row.target_price || 0)) {
        row.status = "hit_target";
      }
      row.updated_at = nowIso();
      writeDb(db);
      return row;
    }

    if (priceWatchPatch && method === "DELETE") {
      const user = requireUser(db, request.headers);
      const id = Number(priceWatchPatch[1]);
      const before = db.priceWatchItems.length;
      db.priceWatchItems = db.priceWatchItems.filter((x) => !(x.id === id && x.user_id === user.id));
      if (db.priceWatchItems.length === before) throw buildLocalError("价格观察项不存在", 404);
      writeDb(db);
      return { ok: true };
    }

    if (path === "/api/impulse-guards" && method === "GET") {
      const user = requireUser(db, request.headers);
      return db.impulseGuards
        .filter((x) => x.user_id === user.id)
        .sort((a, b) => b.id - a.id)
        .map((x) => ({
          ...x,
          can_decide: x.decision === "pending" && new Date(x.cooling_until).getTime() <= Date.now() ? 1 : 0,
        }));
    }

    if (path === "/api/impulse-guards" && method === "POST") {
      const user = requireUser(db, request.headers);
      const itemName = String(body.itemName || "").trim();
      const price = Number(body.price || 0);
      const threshold = Number(body.threshold || 0);
      const note = String(body.note || "");
      const coolingHours = Number(body.coolingHours || 24);
      if (!itemName || itemName.length > 120) throw buildLocalError("商品名不合法", 400);
      if (!Number.isFinite(price) || price <= 0) throw buildLocalError("价格必须大于 0", 400);
      if (!Number.isFinite(threshold) || threshold <= 0) throw buildLocalError("阈值必须大于 0", 400);
      if (!Number.isInteger(coolingHours) || coolingHours < 1 || coolingHours > 720) throw buildLocalError("冷静小时数不合法", 400);
      const row = {
        id: nextId(db, "impulseGuard"),
        user_id: user.id,
        item_name: itemName,
        price,
        threshold,
        decision: "pending",
        cooling_until: new Date(Date.now() + coolingHours * 60 * 60 * 1000).toISOString(),
        note: note.slice(0, 200),
        created_at: nowIso(),
        updated_at: nowIso(),
      };
      db.impulseGuards.push(row);
      writeDb(db);
      return row;
    }

    const impulsePatch = path.match(/^\/api\/impulse-guards\/(\d+)$/);
    if (impulsePatch && method === "PATCH") {
      const user = requireUser(db, request.headers);
      const id = Number(impulsePatch[1]);
      const row = db.impulseGuards.find((x) => x.id === id && x.user_id === user.id);
      if (!row) throw buildLocalError("冲动守卫记录不存在", 404);
      if (body.itemName !== undefined) {
        const itemName = String(body.itemName || "").trim();
        if (!itemName || itemName.length > 120) throw buildLocalError("商品名不合法", 400);
        row.item_name = itemName;
      }
      if (body.price !== undefined) {
        const price = Number(body.price);
        if (!Number.isFinite(price) || price <= 0) throw buildLocalError("价格不合法", 400);
        row.price = price;
      }
      if (body.threshold !== undefined) {
        const threshold = Number(body.threshold);
        if (!Number.isFinite(threshold) || threshold <= 0) throw buildLocalError("阈值不合法", 400);
        row.threshold = threshold;
      }
      if (body.note !== undefined) {
        row.note = String(body.note || "").slice(0, 200);
      }
      if (body.coolingHours !== undefined) {
        const coolingHours = Number(body.coolingHours);
        if (!Number.isInteger(coolingHours) || coolingHours < 1 || coolingHours > 720) throw buildLocalError("冷静小时数不合法", 400);
        row.cooling_until = new Date(Date.now() + coolingHours * 60 * 60 * 1000).toISOString();
        row.decision = "pending";
      }
      if (body.decision !== undefined) {
        const decision = String(body.decision || "");
        if (!["pending", "bought", "skipped"].includes(decision)) throw buildLocalError("决策状态不合法", 400);
        const canDecide = row.decision !== "pending" || new Date(row.cooling_until).getTime() <= Date.now();
        if (decision !== "pending" && !canDecide) throw buildLocalError("冷静期未结束", 400);
        row.decision = decision;
      }
      row.updated_at = nowIso();
      writeDb(db);
      return {
        ...row,
        can_decide: row.decision === "pending" && new Date(row.cooling_until).getTime() <= Date.now() ? 1 : 0,
      };
    }

    if (impulsePatch && method === "DELETE") {
      const user = requireUser(db, request.headers);
      const id = Number(impulsePatch[1]);
      const before = db.impulseGuards.length;
      db.impulseGuards = db.impulseGuards.filter((x) => !(x.id === id && x.user_id === user.id));
      if (db.impulseGuards.length === before) throw buildLocalError("冲动守卫记录不存在", 404);
      writeDb(db);
      return { ok: true };
    }

    if (path === "/api/households/me" && method === "GET") {
      const user = requireUser(db, request.headers);
      const month = url.searchParams.get("month") || new Date().toISOString().slice(0, 7);
      return { household: getHouseholdContext(db, user, month) };
    }

    if (path === "/api/households" && method === "POST") {
      const user = requireUser(db, request.headers);
      const name = String(body.name || "").trim();
      if (!name || name.length > 80) throw buildLocalError("家庭名称不合法", 400);
      if (getMembership(db, user.id)) throw buildLocalError("你已加入家庭", 409);
      const householdId = nextId(db, "household");
      const household = {
        id: householdId,
        name,
        invite_code: Math.random().toString(36).slice(2, 10).toUpperCase(),
        owner_user_id: user.id,
        created_at: nowIso(),
        updated_at: nowIso(),
      };
      db.households.push(household);
      db.householdMembers.push({
        id: nextId(db, "householdMember"),
        household_id: householdId,
        user_id: user.id,
        role: "owner",
        created_at: nowIso(),
      });
      writeDb(db);
      return { household: getHouseholdContext(db, user, new Date().toISOString().slice(0, 7)) };
    }

    if (path === "/api/households/join" && method === "POST") {
      const user = requireUser(db, request.headers);
      const inviteCode = String(body.inviteCode || "").trim().toUpperCase();
      if (!inviteCode) throw buildLocalError("邀请码不能为空", 400);
      if (getMembership(db, user.id)) throw buildLocalError("你已加入家庭", 409);
      const household = db.households.find((h) => String(h.invite_code || "").toUpperCase() === inviteCode);
      if (!household) throw buildLocalError("邀请码无效", 404);
      db.householdMembers.push({
        id: nextId(db, "householdMember"),
        household_id: household.id,
        user_id: user.id,
        role: "member",
        created_at: nowIso(),
      });
      writeDb(db);
      return { household: getHouseholdContext(db, user, new Date().toISOString().slice(0, 7)) };
    }

    if (path === "/api/households/leave" && method === "POST") {
      const user = requireUser(db, request.headers);
      const membership = getMembership(db, user.id);
      if (!membership) throw buildLocalError("当前未加入家庭", 404);
      const household = getHouseholdById(db, membership.household_id);
      if (!household) throw buildLocalError("家庭不存在", 404);

      if (membership.role === "owner") {
        const members = db.householdMembers
          .filter((m) => m.household_id === household.id && m.user_id !== user.id)
          .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
        if (members.length > 0) {
          const successor = members[0];
          household.owner_user_id = successor.user_id;
          household.updated_at = nowIso();
          successor.role = "owner";
          db.householdMembers = db.householdMembers.filter((m) => !(m.household_id === household.id && m.user_id === user.id));
        } else {
          db.householdMembers = db.householdMembers.filter((m) => m.household_id !== household.id);
          db.households = db.households.filter((h) => h.id !== household.id);
        }
      } else {
        db.householdMembers = db.householdMembers.filter((m) => !(m.household_id === household.id && m.user_id === user.id));
      }
      writeDb(db);
      return { ok: true };
    }

    if (path === "/api/households/refresh-invite" && method === "POST") {
      const user = requireUser(db, request.headers);
      const membership = getMembership(db, user.id);
      if (!membership) throw buildLocalError("当前未加入家庭", 404);
      if (membership.role !== "owner") throw buildLocalError("仅户主可以刷新邀请码", 403);
      const household = getHouseholdById(db, membership.household_id);
      if (!household) throw buildLocalError("家庭不存在", 404);
      household.invite_code = Math.random().toString(36).slice(2, 10).toUpperCase();
      household.updated_at = nowIso();
      writeDb(db);
      return { household: getHouseholdContext(db, user, new Date().toISOString().slice(0, 7)) };
    }

    if (path === "/api/plaid/recurring" && method === "GET") {
      const user = requireUser(db, request.headers);
      const days = Number(url.searchParams.get("days") || 30);
      const until = new Date(Date.now() + Math.max(1, Math.min(60, days)) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const streams = db.recurringStreams
        .filter((x) => x.user_id === user.id && Number(x.is_active) === 1)
        .sort((a, b) => String(a.predicted_next_date || "").localeCompare(String(b.predicted_next_date || "")));
      return {
        days,
        totalStreams: streams.length,
        outflowStreams: streams.filter((x) => x.direction === "outflow").length,
        inflowStreams: streams.filter((x) => x.direction === "inflow").length,
        dueSoonCount: streams.filter((x) => x.direction === "outflow" && (!x.predicted_next_date || x.predicted_next_date <= until)).length,
        streams,
      };
    }

    if (path === "/api/plaid/recurring/refresh" && method === "POST") {
      requireUser(db, request.headers);
      return { ok: true, mode: "local", itemCount: 0, outflow: 0, inflow: 0 };
    }

    if (path === "/api/risk/overdraft-forecast" && method === "GET") {
      const user = requireUser(db, request.headers);
      const days = Number(url.searchParams.get("days") || 7);
      const forecast = getOverdraftForecastLocal(db, user, days, true);
      writeDb(db);
      return forecast;
    }

    if (path === "/api/data-sharing/consents" && method === "GET") {
      const user = requireUser(db, request.headers);
      return db.dataSharingConsents
        .filter((x) => x.user_id === user.id)
        .sort((a, b) => b.id - a.id)
        .map((x) => ({ ...x, scopes: x.scopes_json ? JSON.parse(x.scopes_json) : [] }));
    }

    if (path === "/api/data-sharing/consents" && method === "POST") {
      const user = requireUser(db, request.headers);
      const providerName = String(body.providerName || "").trim();
      const purpose = String(body.purpose || "");
      const scopes = Array.isArray(body.scopes) ? body.scopes.map((x) => String(x || "").trim()).filter(Boolean) : [];
      const expiresAt = String(body.expiresAt || "").trim();
      if (!providerName || providerName.length > 120) throw buildLocalError("机构名称不合法", 400);
      if (purpose.length > 200) throw buildLocalError("用途过长", 400);
      if (scopes.length === 0 || scopes.length > 20) throw buildLocalError("授权范围不合法", 400);
      if (expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) throw buildLocalError("到期日期格式应为 YYYY-MM-DD", 400);
      const row = {
        id: nextId(db, "consent"),
        user_id: user.id,
        provider_name: providerName,
        purpose,
        scopes_json: JSON.stringify(scopes),
        status: "active",
        granted_at: nowIso(),
        expires_at: expiresAt || null,
        revoked_at: null,
        created_at: nowIso(),
        updated_at: nowIso(),
      };
      db.dataSharingConsents.push(row);
      writeDb(db);
      return { ...row, scopes };
    }

    const consentPatch = path.match(/^\/api\/data-sharing\/consents\/(\d+)$/);
    if (consentPatch && method === "PATCH") {
      const user = requireUser(db, request.headers);
      const id = Number(consentPatch[1]);
      const row = db.dataSharingConsents.find((x) => x.id === id && x.user_id === user.id);
      if (!row) throw buildLocalError("授权记录不存在", 404);
      if (body.providerName !== undefined) {
        const providerName = String(body.providerName || "").trim();
        if (!providerName || providerName.length > 120) throw buildLocalError("机构名称不合法", 400);
        row.provider_name = providerName;
      }
      if (body.purpose !== undefined) {
        const purpose = String(body.purpose || "");
        if (purpose.length > 200) throw buildLocalError("用途过长", 400);
        row.purpose = purpose;
      }
      if (body.expiresAt !== undefined) {
        const expiresAt = String(body.expiresAt || "").trim();
        if (expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) throw buildLocalError("到期日期格式应为 YYYY-MM-DD", 400);
        row.expires_at = expiresAt || null;
      }
      if (body.scopes !== undefined) {
        if (!Array.isArray(body.scopes)) throw buildLocalError("授权范围不合法", 400);
        const scopes = body.scopes.map((x) => String(x || "").trim()).filter(Boolean);
        if (scopes.length === 0 || scopes.length > 20) throw buildLocalError("授权范围不合法", 400);
        row.scopes_json = JSON.stringify(scopes);
      }
      if (body.status !== undefined) {
        const status = String(body.status || "");
        if (!["active", "paused", "revoked", "expired"].includes(status)) throw buildLocalError("状态不合法", 400);
        row.status = status;
        if (status === "revoked") row.revoked_at = nowIso();
      }
      row.updated_at = nowIso();
      writeDb(db);
      return { ...row, scopes: row.scopes_json ? JSON.parse(row.scopes_json) : [] };
    }

    if (consentPatch && method === "DELETE") {
      const user = requireUser(db, request.headers);
      const id = Number(consentPatch[1]);
      const before = db.dataSharingConsents.length;
      db.dataSharingConsents = db.dataSharingConsents.filter((x) => !(x.id === id && x.user_id === user.id));
      if (db.dataSharingConsents.length === before) throw buildLocalError("授权记录不存在", 404);
      writeDb(db);
      return { ok: true };
    }

    if (path === "/api/push/config" && method === "GET") {
      requireUser(db, request.headers);
      return { enabled: false };
    }

    if (path === "/api/passkey/credentials" && method === "GET") {
      requireUser(db, request.headers);
      return [];
    }

    if (path.startsWith("/api/passkey/") || path.startsWith("/api/auth/passkey")) {
      requireUser(db, request.headers);
      throw buildLocalError("离线模式暂不支持 Passkey", 501);
    }

    if (path === "/api/plaid/status" && method === "GET") {
      const user = requireUser(db, request.headers);
      return {
        enabled: false,
        refreshEnabled: false,
        linkedItems: 0,
        recurringOutflowStreams: db.recurringStreams.filter(
          (x) => x.user_id === user.id && x.direction === "outflow" && Number(x.is_active) === 1
        ).length,
        lastSyncedAt: null,
      };
    }

    if (path === "/api/plaid/refresh" && method === "POST") {
      requireUser(db, request.headers);
      throw buildLocalError("离线模式暂不支持 Plaid 刷新", 501);
    }

    if (path === "/api/privacy/export" && method === "GET") {
      const user = requireUser(db, request.headers);
      const userId = user.id;
      const month = new Date().toISOString().slice(0, 7);
      return {
        exportedAt: nowIso(),
        mode: "local",
        user: sanitizeUser(user),
        data: {
          budgets: db.budgets.filter((x) => x.user_id === userId),
          expenses: db.expenses.filter((x) => x.user_id === userId),
          wishlist: db.wishlist.filter((x) => x.user_id === userId),
          subscriptions: db.subscriptions.filter((x) => x.user_id === userId),
          splits: db.splits.filter((x) => x.user_id === userId),
          splitMembers: db.splitMembers.filter((x) => db.splits.some((s) => s.user_id === userId && s.id === x.split_id)),
          challenges: db.challenges.filter((x) => x.user_id === userId),
          savingsGoals: db.savingsGoals.filter((x) => x.user_id === userId).map(toSavingsGoalView),
          priceWatchItems: db.priceWatchItems.filter((x) => x.user_id === userId),
          impulseGuards: db.impulseGuards.filter((x) => x.user_id === userId),
          household: getHouseholdContext(db, user, month),
          recurringStreams: db.recurringStreams.filter((x) => x.user_id === userId),
          riskSnapshots: db.riskSnapshots.filter((x) => x.user_id === userId),
          dataSharingConsents: db.dataSharingConsents
            .filter((x) => x.user_id === userId)
            .map((x) => ({ ...x, scopes: x.scopes_json ? JSON.parse(x.scopes_json) : [] })),
        },
      };
    }

    if (path === "/api/account" && method === "DELETE") {
      const user = requireUser(db, request.headers);
      requireConfirmDelete(body);
      const userId = user.id;

      db.users = db.users.filter((u) => u.id !== userId);
      db.budgets = db.budgets.filter((x) => x.user_id !== userId);
      db.expenses = db.expenses.filter((x) => x.user_id !== userId);
      db.wishlist = db.wishlist.filter((x) => x.user_id !== userId);
      db.subscriptions = db.subscriptions.filter((x) => x.user_id !== userId);
      const splitIds = db.splits.filter((x) => x.user_id === userId).map((x) => x.id);
      db.splits = db.splits.filter((x) => x.user_id !== userId);
      db.splitMembers = db.splitMembers.filter((x) => !splitIds.includes(x.split_id));
      db.challenges = db.challenges.filter((x) => x.user_id !== userId);
      db.savingsGoals = db.savingsGoals.filter((x) => x.user_id !== userId);
      db.priceWatchItems = db.priceWatchItems.filter((x) => x.user_id !== userId);
      db.impulseGuards = db.impulseGuards.filter((x) => x.user_id !== userId);
      db.recurringStreams = db.recurringStreams.filter((x) => x.user_id !== userId);
      db.riskSnapshots = db.riskSnapshots.filter((x) => x.user_id !== userId);
      db.dataSharingConsents = db.dataSharingConsents.filter((x) => x.user_id !== userId);

      const membership = getMembership(db, userId);
      if (membership) {
        const household = getHouseholdById(db, membership.household_id);
        if (household) {
          if (membership.role === "owner") {
            const others = db.householdMembers
              .filter((m) => m.household_id === household.id && m.user_id !== userId)
              .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
            if (others.length > 0) {
              const successor = others[0];
              household.owner_user_id = successor.user_id;
              household.updated_at = nowIso();
              successor.role = "owner";
              db.householdMembers = db.householdMembers.filter((m) => !(m.household_id === household.id && m.user_id === userId));
            } else {
              db.householdMembers = db.householdMembers.filter((m) => m.household_id !== household.id);
              db.households = db.households.filter((h) => h.id !== household.id);
            }
          } else {
            db.householdMembers = db.householdMembers.filter((m) => !(m.household_id === household.id && m.user_id === userId));
          }
        }
      }

      for (const [token, sessionUid] of Object.entries(db.sessions)) {
        if (Number(sessionUid) === userId) delete db.sessions[token];
      }

      writeDb(db);
      return { ok: true };
    }

    throw buildLocalError("离线模式暂不支持该接口", 404);
  }

  window.EndSureLocalApi = {
    mode: "local",
    async request(request) {
      return handle(request);
    },
  };
})();
