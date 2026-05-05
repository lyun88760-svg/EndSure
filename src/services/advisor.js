const dayjs = require("dayjs");
const { clampCurrency } = require("./finance");

function parseFrequencyScore(freq = "") {
  const value = String(freq).toLowerCase();
  if (value.includes("每天") || value.includes("daily")) return 1;
  if (value.includes("每周") || value.includes("weekly")) return 0.8;
  if (value.includes("每月") || value.includes("monthly")) return 0.5;
  return 0.3;
}

function getToneTag(ratio) {
  if (ratio <= 0.35) return "high_risk";
  if (ratio <= 0.65) return "medium_risk";
  return "low_risk";
}

function buildBuyDecision(context) {
  const {
    itemName,
    price,
    isNeed,
    reason,
    expectedFrequency,
    budgetRemaining,
    daysLeft,
    currentDailyAllowance,
  } = context;

  const buyPrice = clampCurrency(price);
  const remainAfterBuy = clampCurrency(budgetRemaining - buyPrice);
  const dailyAfterBuy = clampCurrency(remainAfterBuy / Math.max(1, daysLeft));
  const ratio = currentDailyAllowance > 0 ? dailyAfterBuy / currentDailyAllowance : 0;
  const tone = getToneTag(ratio);
  const freqScore = parseFrequencyScore(expectedFrequency);
  const needScore = isNeed ? 1 : 0.45;

  let decision = "建议等等";
  let action = "放入 48 小时冷静清单";
  const tips = [];

  if (remainAfterBuy < 0) {
    decision = "不建议买";
    action = "本月预算明显不足，建议下月再买";
    tips.push("你购买后会直接超预算。");
  } else if (tone === "low_risk" && needScore * freqScore >= 0.6) {
    decision = "可以买";
    action = "购买后把本周非必要支出控制在计划内";
    tips.push("预算可承受，且预计使用频率较高。");
  } else if (tone === "medium_risk") {
    decision = "谨慎购买";
    action = "先冷静 48 小时，再确认是否仍想买";
    tips.push("预算仍可覆盖，但会明显压缩后续可花额度。");
  } else {
    decision = "不建议买";
    action = "先替代方案：本周减少 3-4 次外卖再评估";
    tips.push("买完后每天可花额度会明显偏低。");
  }

  if (reason) {
    tips.push(`你填写的购买原因：${reason}`);
  }

  return {
    scenario: "buy_decision",
    itemName,
    decision,
    action,
    analysis: [
      `当前预算剩余 ${budgetRemaining.toFixed(2)} 元，若购买 ${buyPrice.toFixed(2)} 元后还剩 ${remainAfterBuy.toFixed(2)} 元。`,
      `接下来 ${daysLeft} 天，日均可花将从 ${currentDailyAllowance.toFixed(2)} 元降到 ${dailyAfterBuy.toFixed(2)} 元。`,
      ...tips,
    ],
    metrics: {
      budgetRemaining,
      remainAfterBuy,
      currentDailyAllowance,
      dailyAfterBuy,
    },
  };
}

function buildOverspentPlan(context) {
  const { budgetRemaining, topCategories = [], daysLeft } = context;
  const hot = topCategories.slice(0, 3);
  const suggestions = [];

  if (hot.length > 0) {
    suggestions.push(
      `本月支出最高的分类是：${hot.map((c) => `${c.name}(${c.total.toFixed(0)}元)`).join("、")}。`
    );
  }

  if (budgetRemaining <= 0) {
    suggestions.push("本月已超预算，建议进入“低消模式”：只保留必要支出。");
    suggestions.push("把非必要购买全部放入冷静清单，至少 48 小时后再决定。");
  } else {
    const daily = clampCurrency(budgetRemaining / Math.max(1, daysLeft));
    suggestions.push(`剩余 ${daysLeft} 天，建议把日均支出压到 ${daily.toFixed(2)} 元以内。`);
  }

  suggestions.push("可执行动作：未来一周少点 3 次外卖 + 暂停 1 个低频订阅。");

  return {
    scenario: "overspent_plan",
    decision: "执行缩减计划",
    analysis: suggestions,
  };
}

function buildSaveMoneyAdvice(context) {
  const { subscriptions = [], topCategories = [] } = context;
  const lines = [];
  const unusedSubs = subscriptions.filter((s) => {
    if (!s.last_used_at) return true;
    return dayjs().diff(dayjs(s.last_used_at), "day") >= 21;
  });

  if (unusedSubs.length > 0) {
    lines.push(
      `有 ${unusedSubs.length} 个低频订阅可优先检查：${unusedSubs
        .slice(0, 3)
        .map((s) => s.name)
        .join("、")}。`
    );
  }

  const high = topCategories[0];
  if (high) {
    lines.push(`本月最高消费分类是 ${high.name}，先从这里做 10%-15% 缩减最有效。`);
  }

  lines.push("先定一个微目标：本周把非必要支出减少 100 元。");

  return {
    scenario: "save_money",
    decision: "从订阅和高频消费双线省钱",
    analysis: lines,
  };
}

function generateAdvice({ scenario, context }) {
  if (scenario === "buy_decision") return buildBuyDecision(context);
  if (scenario === "overspent_plan") return buildOverspentPlan(context);
  if (scenario === "save_money") return buildSaveMoneyAdvice(context);

  return {
    scenario: "general",
    decision: "先建立预算与记账闭环",
    analysis: [
      "先设置月预算。",
      "连续记录 7 天消费后再做针对性调整。",
      "每次大额支出前先用“花前想想”评估。",
    ],
  };
}

module.exports = {
  generateAdvice,
};
