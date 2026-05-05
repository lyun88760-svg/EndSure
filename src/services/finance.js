const dayjs = require("dayjs");

function monthKey(inputDate = dayjs()) {
  return dayjs(inputDate).format("YYYY-MM");
}

function monthRange(inputMonth = monthKey()) {
  const start = dayjs(`${inputMonth}-01`).startOf("month");
  const end = start.endOf("month");
  return {
    month: inputMonth,
    startDate: start.format("YYYY-MM-DD"),
    endDate: end.format("YYYY-MM-DD"),
    start,
    end,
  };
}

function clampCurrency(value) {
  if (!Number.isFinite(Number(value))) {
    return 0;
  }
  return Math.round(Number(value) * 100) / 100;
}

function getWeekendDaysLeft(today, end) {
  let weekendCount = 0;
  let cursor = dayjs(today);
  while (cursor.isBefore(end) || cursor.isSame(end, "day")) {
    const day = cursor.day();
    if (day === 0 || day === 6) {
      weekendCount += 1;
    }
    cursor = cursor.add(1, "day");
  }
  return weekendCount;
}

function calculateDailyAllowance({ totalBudget, monthSpent, today = dayjs() }) {
  const date = dayjs(today);
  const end = date.endOf("month");
  const daysLeft = Math.max(1, end.diff(date, "day") + 1);

  const remaining = clampCurrency(totalBudget - monthSpent);
  const baseDaily = clampCurrency(remaining / daysLeft);
  const weekendDays = getWeekendDaysLeft(date, end);

  // 预留部分预算给周末，防止工作日过度透支。
  const weekendBuffer = clampCurrency(Math.min(remaining * 0.18, baseDaily * weekendDays * 0.45));
  const todayLimit = clampCurrency(Math.max(0, (remaining - weekendBuffer) / daysLeft));

  return {
    totalBudget: clampCurrency(totalBudget),
    monthSpent: clampCurrency(monthSpent),
    remaining,
    daysLeft,
    baseDaily,
    weekendBuffer,
    todayLimit,
  };
}

module.exports = {
  monthKey,
  monthRange,
  clampCurrency,
  calculateDailyAllowance,
};
