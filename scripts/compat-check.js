const { chromium, devices } = require("playwright");

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3000";

async function runDesktop() {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const email = `desktop_${Date.now()}@example.com`;
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
  await page.locator('.tab[data-tab="mine"]').click();
  await page.locator("#registerForm input[name='email']").fill(email);
  await page.locator("#registerForm input[name='password']").fill("Passw0rd!");
  await page.locator("#registerForm input[name='nickname']").fill("desktop");
  await page.locator("#registerForm button[type='submit']").click();
  await page.waitForSelector(`#authStatus:has-text("${email}")`, { timeout: 15000 });

  await page.locator('.tab[data-tab="budget"]').click();
  await page.locator("#budgetForm input[name='totalBudget']").fill("3000");
  await page.locator("#budgetForm button[type='submit']").click();

  await page.locator('.tab[data-tab="mine"]').click();
  await page.locator("#savingsGoalForm input[name='name']").fill("Desktop Goal");
  await page.locator("#savingsGoalForm input[name='targetAmount']").fill("2000");
  await page.locator("#savingsGoalForm button[type='submit']").click();
  await page.waitForSelector("#savingsGoalList li", { timeout: 10000 });

  await page.locator("#priceWatchForm input[name='itemName']").fill("Desktop Watch");
  await page.locator("#priceWatchForm input[name='targetPrice']").fill("888");
  await page.locator("#priceWatchForm button[type='submit']").click();
  await page.waitForSelector("#priceWatchList li", { timeout: 10000 });

  await page.locator("#impulseGuardForm input[name='itemName']").fill("Desktop Impulse");
  await page.locator("#impulseGuardForm input[name='price']").fill("299");
  await page.locator("#impulseGuardForm input[name='threshold']").fill("200");
  await page.locator("#impulseGuardForm button[type='submit']").click();
  await page.waitForSelector("#impulseGuardList li", { timeout: 10000 });

  await page.locator("#householdCreateForm input[name='name']").fill("Desktop Family");
  await page.locator("#householdCreateForm button[type='submit']").click();
  await page.waitForSelector("#householdInfo", { timeout: 10000 });

  await page.locator('.tab[data-tab="home"]').click();
  await page.waitForSelector("#todayLimit", { timeout: 10000 });
  const todayLimit = await page.locator("#todayLimit").textContent();
  const savingsCount = await page.locator("#savingsGoalList li").count();
  const watchCount = await page.locator("#priceWatchList li").count();
  const impulseCount = await page.locator("#impulseGuardList li").count();

  await browser.close();
  return {
    email,
    todayLimit: todayLimit || "",
    savingsCount,
    watchCount,
    impulseCount,
  };
}

async function runMobile() {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const context = await browser.newContext({
    ...devices["iPhone 12"],
  });
  const page = await context.newPage();

  const email = `mobile_${Date.now()}@example.com`;
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
  await page.locator('.tab[data-tab="mine"]').click();
  await page.locator("#registerForm input[name='email']").fill(email);
  await page.locator("#registerForm input[name='password']").fill("Passw0rd!");
  await page.locator("#registerForm input[name='nickname']").fill("mobile");
  await page.locator("#registerForm button[type='submit']").click();
  await page.waitForSelector(`#authStatus:has-text("${email}")`, { timeout: 15000 });

  await page.locator('.tab[data-tab="expense"]').click();
  await page.waitForFunction(() => {
    const select = document.querySelector("#expenseCategory");
    return Boolean(select && select.options.length > 0);
  });
  await page.locator("#expenseForm input[name='amount']").fill("18.5");
  await page.locator("#expenseForm input[name='expenseDate']").fill(new Date().toISOString().slice(0, 10));
  const [expenseResp] = await Promise.all([
    page.waitForResponse((resp) => resp.url().includes("/api/expenses") && resp.request().method() === "POST"),
    page.locator("#expenseForm button[type='submit']").click(),
  ]);

  const token = await page.evaluate(() => localStorage.getItem("end_sure_token"));
  const month = new Date().toISOString().slice(0, 7);
  const expenses = await fetch(`${BASE_URL}/api/expenses?month=${month}`, {
    headers: { Authorization: `Bearer ${token}` },
  }).then((r) => r.json());
  const dashboard = await fetch(`${BASE_URL}/api/dashboard?month=${month}`, {
    headers: { Authorization: `Bearer ${token}` },
  }).then((r) => r.json());

  await browser.close();
  return {
    email,
    expenseStatus: expenseResp.status(),
    expenseCount: expenses.length,
    dashboardHasNewModules:
      Array.isArray(dashboard.savingsGoals) &&
      Array.isArray(dashboard.priceWatchItems) &&
      Array.isArray(dashboard.impulseGuards),
  };
}

async function main() {
  const desktop = await runDesktop();
  const mobile = await runMobile();

  console.log(`desktop_email=${desktop.email}`);
  console.log(`desktop_today_limit=${desktop.todayLimit}`);
  console.log(`mobile_email=${mobile.email}`);
  console.log(`mobile_expense_status=${mobile.expenseStatus}`);
  console.log(`mobile_expense_count=${mobile.expenseCount}`);
  console.log(`desktop_savings_count=${desktop.savingsCount}`);
  console.log(`desktop_watch_count=${desktop.watchCount}`);
  console.log(`desktop_impulse_count=${desktop.impulseCount}`);
  console.log(`mobile_dashboard_has_new_modules=${mobile.dashboardHasNewModules}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
