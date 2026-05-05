const test = require("node:test");
const assert = require("node:assert/strict");
const { calculateDailyAllowance } = require("../src/services/finance");
const { generateAdvice } = require("../src/services/advisor");
const { parseExpenseText } = require("../src/services/expenseParser");

test("calculateDailyAllowance returns non-negative today limit", () => {
  const result = calculateDailyAllowance({
    totalBudget: 3000,
    monthSpent: 1800,
    today: "2026-04-18",
  });

  assert.equal(result.remaining, 1200);
  assert.ok(result.todayLimit >= 0);
  assert.ok(result.daysLeft > 0);
});

test("buy decision should reject when budget cannot cover", () => {
  const advice = generateAdvice({
    scenario: "buy_decision",
    context: {
      itemName: "耳机",
      price: 499,
      isNeed: false,
      reason: "想要新款",
      expectedFrequency: "偶尔",
      budgetRemaining: 220,
      daysLeft: 8,
      currentDailyAllowance: 40,
    },
  });

  assert.equal(advice.decision, "不建议买");
});

test("expense parser should extract amount and category from text", () => {
  const parsed = parseExpenseText("takeout paid 38.5");
  assert.equal(parsed.amount, 38.5);
  assert.equal(parsed.categoryName, "外卖");
});
