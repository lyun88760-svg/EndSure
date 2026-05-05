const dayjs = require("dayjs");

const CATEGORY_KEYWORDS = [
  { name: "外卖", keywords: ["外卖", "美团", "饿了么", "闪送", "takeout", "delivery", "eleme", "meituan"] },
  { name: "奶茶咖啡", keywords: ["奶茶", "咖啡", "瑞幸", "星巴克", "喜茶", "奈雪", "茶百道", "coffee", "latte"] },
  { name: "交通", keywords: ["地铁", "公交", "打车", "滴滴", "高铁", "火车", "taxi", "uber", "metro"] },
  { name: "购物", keywords: ["淘宝", "京东", "拼多多", "购物", "下单", "shopping", "order"] },
  { name: "娱乐", keywords: ["电影", "游戏", "KTV", "演唱会", "movie", "concert", "game"] },
  { name: "订阅", keywords: ["会员", "续费", "订阅", "spotify", "netflix", "subscription"] },
  { name: "餐饮", keywords: ["午饭", "晚饭", "早餐", "餐厅", "饭", "lunch", "dinner", "breakfast"] },
];

function normalizeText(text = "") {
  return String(text)
    .replace(/[，,]/g, ".")
    .replace(/[^\S\r\n]+/g, " ")
    .trim();
}

function extractAmount(text) {
  const normalized = normalizeText(text);
  const numberFriendly = normalized.replace(/(?<=\d)[Oo](?=\d)/g, "0").replace(/(?<=\d)[Oo]/g, "0");
  const patterns = [
    /(?:¥|￥|RMB|CNY)\s*([0-9]+(?:\.[0-9]{1,2})?)/gi,
    /([0-9]+(?:\.[0-9]{1,2})?)\s*(?:元|块)/gi,
    /总计[:：]?\s*([0-9]+(?:\.[0-9]{1,2})?)/gi,
    /支付[:：]?\s*([0-9]+(?:\.[0-9]{1,2})?)/gi,
    /花了\s*([0-9]+(?:\.[0-9]{1,2})?)/gi,
  ];

  const candidates = [];
  for (const pattern of patterns) {
    let match = pattern.exec(numberFriendly);
    while (match) {
      const amount = Number(match[1]);
      if (Number.isFinite(amount) && amount > 0 && amount < 1000000) {
        candidates.push(amount);
      }
      match = pattern.exec(normalized);
    }
  }

  if (candidates.length === 0) {
  const looseMatches = numberFriendly.match(/\b([0-9]+(?:\.[0-9]{1,2})?)\b/g) || [];
    const loose = looseMatches
      .map((x) => Number(x))
      .filter((x) => Number.isFinite(x) && x > 0 && x < 1000000);
    if (loose.length === 0) return null;
    return Math.max(...loose);
  }
  return Math.max(...candidates);
}

function extractDate(text) {
  const normalized = normalizeText(text);
  const ymd = normalized.match(/(20\d{2})[\/\-年](\d{1,2})[\/\-月](\d{1,2})/);
  if (ymd) {
    const d = dayjs(`${ymd[1]}-${ymd[2]}-${ymd[3]}`);
    if (d.isValid()) return d.format("YYYY-MM-DD");
  }

  const md = normalized.match(/(\d{1,2})[\/\-月](\d{1,2})/);
  if (md) {
    const currentYear = dayjs().year();
    const d = dayjs(`${currentYear}-${md[1]}-${md[2]}`);
    if (d.isValid()) return d.format("YYYY-MM-DD");
  }

  return dayjs().format("YYYY-MM-DD");
}

function detectCategoryName(text) {
  const normalized = normalizeText(text).toLowerCase();
  for (const item of CATEGORY_KEYWORDS) {
    for (const keyword of item.keywords) {
      if (normalized.includes(keyword.toLowerCase())) {
        return item.name;
      }
    }
  }
  return "其他";
}

function parseExpenseText(text) {
  const normalized = normalizeText(text);
  return {
    rawText: normalized,
    amount: extractAmount(normalized),
    categoryName: detectCategoryName(normalized),
    expenseDate: extractDate(normalized),
    note: normalized.slice(0, 120),
  };
}

module.exports = {
  parseExpenseText,
};
