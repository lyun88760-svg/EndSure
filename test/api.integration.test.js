const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHealth(baseUrl, maxWaitMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch (_error) {
      // retry
    }
    await sleep(300);
  }
  throw new Error("server did not become healthy in time");
}

function startServer(port, extraEnv = {}) {
  const root = path.join(__dirname, "..");
  const dbFile = path.join(
    os.tmpdir(),
    "endsure-tests",
    `integration-${port}-${Date.now()}-${Math.floor(Math.random() * 100000)}.db`
  );
  const child = spawn(process.execPath, [path.join("src", "server.js")], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: "test",
      PORT: String(port),
      ENDSURE_DB_FILE: dbFile,
      JWT_SECRET: "test-only-secret-should-not-use-in-production",
      REGISTER_LIMIT_PER_WINDOW: "9999",
      REGISTER_MAX_ATTEMPTS_PER_IP_10M: "9999",
      REGISTER_MAX_SUCCESS_PER_IP_1H: "9999",
      ...extraEnv,
    },
    stdio: "ignore",
  });
  return child;
}

async function getRegisterChallengePayload(baseUrl) {
  const challengeRes = await fetch(`${baseUrl}/api/auth/register/challenge`);
  assert.equal(challengeRes.status, 200);
  const challenge = await challengeRes.json();
  if (challenge.enabled === false) {
    return {};
  }
  const prompt = String(challenge.prompt || "");
  const match = prompt.match(/(\d+)\s*\+\s*(\d+)/);
  assert.ok(match, `unexpected challenge prompt: ${prompt}`);
  const answer = Number(match[1]) + Number(match[2]);
  return {
    challengeToken: challenge.challengeToken,
    challengeAnswer: String(answer),
    formStartedAt: Date.now() - 3000,
    website: "",
  };
}

async function registerUser(baseUrl, payload) {
  const antiBot = await getRegisterChallengePayload(baseUrl);
  return fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...payload,
      ...antiBot,
    }),
  });
}

async function registerUserWithHeaders(baseUrl, payload, headers = {}) {
  const antiBot = await getRegisterChallengePayload(baseUrl);
  return fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify({
      ...payload,
      ...antiBot,
    }),
  });
}

test("community endpoints and dashboard endpoint are reachable", async (t) => {
  const port = 34000 + Math.floor(Math.random() * 1000);
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = startServer(port);

  t.after(() => {
    if (!server.killed) server.kill();
  });

  await waitForHealth(baseUrl);

  const email = `it_${Date.now()}_${Math.floor(Math.random() * 10000)}@example.com`;
  const registerRes = await registerUser(baseUrl, {
    email,
    password: "Passw0rd!",
    nickname: "it",
  });
  assert.equal(registerRes.status, 201);
  const registerData = await registerRes.json();
  assert.ok(registerData.token);

  const authHeaders = {
    Authorization: `Bearer ${registerData.token}`,
    "Content-Type": "application/json",
  };

  const termsRes = await fetch(`${baseUrl}/api/community/terms`, { headers: authHeaders });
  assert.equal(termsRes.status, 200);
  const termsData = await termsRes.json();
  assert.equal(Array.isArray(termsData.guidelines), true);

  const month = new Date().toISOString().slice(0, 7);
  const dashboardRes = await fetch(`${baseUrl}/api/dashboard?month=${month}`, { headers: authHeaders });
  assert.equal(dashboardRes.status, 200);
  const dashboard = await dashboardRes.json();
  assert.ok(dashboard.summary);
  assert.equal(Array.isArray(dashboard.categories), true);
  assert.equal(Array.isArray(dashboard.expenses), true);
  assert.equal(Array.isArray(dashboard.splits), true);
  assert.equal(Array.isArray(dashboard.savingsGoals), true);
  assert.equal(Array.isArray(dashboard.priceWatchItems), true);
  assert.equal(Array.isArray(dashboard.impulseGuards), true);
  assert.equal(Array.isArray(dashboard.dataSharingConsents), true);
  assert.ok(dashboard.riskForecast);
  assert.ok(dashboard.plaidStatus);
  assert.equal(typeof dashboard.plaidStatus.recurringOutflowStreams, "number");

  const createGoalRes = await fetch(`${baseUrl}/api/savings-goals`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({
      name: "Emergency Fund",
      targetAmount: 3000,
      currentAmount: 200,
    }),
  });
  assert.equal(createGoalRes.status, 201);
  const createdGoal = await createGoalRes.json();
  assert.equal(createdGoal.name, "Emergency Fund");

  const createWatchRes = await fetch(`${baseUrl}/api/price-watch`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({
      itemName: "AirPods",
      targetPrice: 999,
      currentPrice: 1099,
      source: "JD",
    }),
  });
  assert.equal(createWatchRes.status, 201);

  const createImpulseRes = await fetch(`${baseUrl}/api/impulse-guards`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({
      itemName: "Game Console",
      price: 2199,
      threshold: 1500,
      coolingHours: 24,
      note: "Wait before buying",
    }),
  });
  assert.equal(createImpulseRes.status, 201);

  const householdCreateRes = await fetch(`${baseUrl}/api/households`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({ name: "Roommates" }),
  });
  assert.equal(householdCreateRes.status, 201);
  const householdCreate = await householdCreateRes.json();
  assert.ok(householdCreate.household?.inviteCode);

  const consentCreateRes = await fetch(`${baseUrl}/api/data-sharing/consents`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({
      providerName: "Demo Fintech",
      purpose: "Budget analytics",
      scopes: ["transactions", "balances"],
      expiresAt: "2027-12-31",
    }),
  });
  assert.equal(consentCreateRes.status, 201);

  const forecastRes = await fetch(`${baseUrl}/api/risk/overdraft-forecast?days=7`, { headers: authHeaders });
  assert.equal(forecastRes.status, 200);
  const forecast = await forecastRes.json();
  assert.equal(typeof forecast.projectedOutflow, "number");

  const consentsRes = await fetch(`${baseUrl}/api/data-sharing/consents`, { headers: authHeaders });
  assert.equal(consentsRes.status, 200);
  const consents = await consentsRes.json();
  assert.ok(consents.length >= 1);

  const plaidRefreshRes = await fetch(`${baseUrl}/api/plaid/refresh`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({}),
  });
  assert.equal(plaidRefreshRes.status, 503);

  const summaryRes = await fetch(`${baseUrl}/api/summary?month=${month}`, { headers: authHeaders });
  assert.equal(summaryRes.status, 200);
  const cacheControl = String(summaryRes.headers.get("cache-control") || "").toLowerCase();
  assert.ok(cacheControl.includes("no-store"));

  const meRes = await fetch(`${baseUrl}/api/households/me?month=${month}`, { headers: authHeaders });
  assert.equal(meRes.status, 200);
  const meHousehold = await meRes.json();
  assert.equal(meHousehold.household?.name, "Roommates");
});

test("admin can update AI assistant provider config", async (t) => {
  const port = 35000 + Math.floor(Math.random() * 1000);
  const baseUrl = `http://127.0.0.1:${port}`;
  const adminEmail = `admin_ai_${Date.now()}_${Math.floor(Math.random() * 10000)}@example.com`;
  const adminEmail2 = `admin_ai2_${Date.now()}_${Math.floor(Math.random() * 10000)}@example.com`;
  const server = startServer(port, {
    ADMIN_EMAILS: `${adminEmail},${adminEmail2}`,
  });

  t.after(() => {
    if (!server.killed) server.kill();
  });

  await waitForHealth(baseUrl);

  const registerAdminRes = await registerUser(baseUrl, {
    email: adminEmail,
    password: "Passw0rd!",
    nickname: "admin",
  });
  assert.equal(registerAdminRes.status, 201);
  const adminData = await registerAdminRes.json();
  const adminHeaders = {
    Authorization: `Bearer ${adminData.token}`,
    "Content-Type": "application/json",
  };

  const initialConfigRes = await fetch(`${baseUrl}/api/admin/ai/config`, { headers: adminHeaders });
  assert.equal(initialConfigRes.status, 200);
  const initialConfig = await initialConfigRes.json();
  assert.equal(typeof initialConfig.hasApiKey, "boolean");

  const missingConfirmRes = await fetch(`${baseUrl}/api/admin/ai/config`, {
    method: "PATCH",
    headers: adminHeaders,
    body: JSON.stringify({ model: "gpt-4.1-mini" }),
  });
  assert.equal(missingConfirmRes.status, 400);

  const patchRes = await fetch(`${baseUrl}/api/admin/ai/config`, {
    method: "PATCH",
    headers: adminHeaders,
    body: JSON.stringify({
      provider: "openai_compatible",
      baseUrl: "https://api.openai.com/v1",
      model: "gpt-4.1-mini",
      apiKey: "sk-test-admin-key-123456",
      confirmPassword: "Passw0rd!",
    }),
  });
  assert.equal(patchRes.status, 200);
  const patched = await patchRes.json();
  assert.equal(patched.hasApiKey, true);
  assert.equal(patched.model, "gpt-4.1-mini");

  const confirmRes = await fetch(`${baseUrl}/api/admin/ai/config`, { headers: adminHeaders });
  assert.equal(confirmRes.status, 200);
  const confirmed = await confirmRes.json();
  assert.equal(confirmed.hasApiKey, true);
  assert.ok(String(confirmed.apiKeyMask || "").length >= 6);
  assert.equal(typeof confirmed.updatedAt, "string");
  assert.equal(typeof confirmed.updatedBy, "string");

  const conflictPatchRes = await fetch(`${baseUrl}/api/admin/ai/config`, {
    method: "PATCH",
    headers: adminHeaders,
    body: JSON.stringify({
      apiKey: "sk-should-fail",
      clearApiKey: true,
      confirmPassword: "Passw0rd!",
    }),
  });
  assert.equal(conflictPatchRes.status, 400);

  const usersRes = await fetch(`${baseUrl}/api/admin/users?limit=20`, { headers: adminHeaders });
  assert.equal(usersRes.status, 200);
  const users = await usersRes.json();
  assert.equal(Array.isArray(users), true);
  assert.ok(users.some((u) => String(u.email || "").toLowerCase() === adminEmail.toLowerCase()));

  const usersInvalidPagingRes = await fetch(`${baseUrl}/api/admin/users?limit=abc&offset=-99`, { headers: adminHeaders });
  assert.equal(usersInvalidPagingRes.status, 200);
  const usersInvalidPaging = await usersInvalidPagingRes.json();
  assert.equal(Array.isArray(usersInvalidPaging), true);

  const pagedActionsRes = await fetch(`${baseUrl}/api/admin/mod/actions?paged=true&limit=10`, { headers: adminHeaders });
  assert.equal(pagedActionsRes.status, 200);
  const pagedActions = await pagedActionsRes.json();
  assert.equal(Array.isArray(pagedActions.items), true);
  assert.equal(typeof pagedActions.page?.hasMore, "boolean");

  const actionsCsvRes = await fetch(`${baseUrl}/api/admin/mod/actions?format=csv&limit=10`, {
    headers: { Authorization: `Bearer ${adminData.token}` },
  });
  assert.equal(actionsCsvRes.status, 200);
  assert.ok(String(actionsCsvRes.headers.get("content-type") || "").includes("text/csv"));

  const invalidRangeRes = await fetch(`${baseUrl}/api/admin/mod/actions?from=2027-01-01&to=2026-01-01`, {
    headers: adminHeaders,
  });
  assert.equal(invalidRangeRes.status, 400);

  const runJobRes = await fetch(`${baseUrl}/api/admin/jobs/run`, {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ jobName: "sqlite_maintenance_daily", confirmPassword: "Passw0rd!" }),
  });
  assert.equal(runJobRes.status, 200);
  const runJob = await runJobRes.json();
  assert.equal(runJob.ok, true);
  assert.equal(runJob.run?.job_name, "sqlite_maintenance_daily");

  const bulkPostsRes = await fetch(`${baseUrl}/api/admin/mod/posts/bulk-action`, {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ ids: [999999], action: "hide" }),
  });
  assert.equal(bulkPostsRes.status, 200);
  const bulkPosts = await bulkPostsRes.json();
  assert.equal(bulkPosts.ok, true);
  assert.equal(typeof bulkPosts.notFound, "number");

  const userEmail = `normal_${Date.now()}@example.com`;
  const registerUserRes = await registerUser(baseUrl, {
    email: userEmail,
    password: "Passw0rd!",
    nickname: "=2+2",
  });
  assert.equal(registerUserRes.status, 201);
  const userData = await registerUserRes.json();
  const userHeaders = {
    Authorization: `Bearer ${userData.token}`,
    "Content-Type": "application/json",
  };

  const registerSecondAdminRes = await registerUser(baseUrl, {
    email: adminEmail2,
    password: "Passw0rd!",
    nickname: "admin2",
  });
  assert.equal(registerSecondAdminRes.status, 201);
  const secondAdminData = await registerSecondAdminRes.json();
  const secondAdminHeaders = {
    Authorization: `Bearer ${secondAdminData.token}`,
    "Content-Type": "application/json",
  };
  const secondAdminId = Number(secondAdminData?.user?.id || 0);
  assert.ok(secondAdminId > 0);

  const suspendSecondAdminRes = await fetch(`${baseUrl}/api/admin/mod/users/${secondAdminId}`, {
    method: "PATCH",
    headers: adminHeaders,
    body: JSON.stringify({ action: "suspend", confirmPassword: "Passw0rd!" }),
  });
  assert.equal(suspendSecondAdminRes.status, 200);
  const suspendedAdminForbiddenRes = await fetch(`${baseUrl}/api/admin/ai/config`, {
    headers: secondAdminHeaders,
  });
  assert.equal(suspendedAdminForbiddenRes.status, 403);
  const forbiddenRes = await fetch(`${baseUrl}/api/admin/ai/config`, {
    method: "PATCH",
    headers: userHeaders,
    body: JSON.stringify({ model: "not-allowed" }),
  });
  assert.equal(forbiddenRes.status, 403);

  const forbiddenUsersRes = await fetch(`${baseUrl}/api/admin/users?limit=10`, {
    headers: userHeaders,
  });
  assert.equal(forbiddenUsersRes.status, 403);

  const forbiddenBulkRes = await fetch(`${baseUrl}/api/admin/mod/posts/bulk-action`, {
    method: "POST",
    headers: userHeaders,
    body: JSON.stringify({ ids: [1], action: "hide" }),
  });
  assert.equal(forbiddenBulkRes.status, 403);

  const forbiddenAlertsBulkRes = await fetch(`${baseUrl}/api/admin/mod/alerts/bulk-action`, {
    method: "POST",
    headers: userHeaders,
    body: JSON.stringify({ ids: [1], status: "seen" }),
  });
  assert.equal(forbiddenAlertsBulkRes.status, 403);

  const forbiddenReportsBulkRes = await fetch(`${baseUrl}/api/admin/mod/reports/bulk-action`, {
    method: "POST",
    headers: userHeaders,
    body: JSON.stringify({ ids: [1], action: "dismiss" }),
  });
  assert.equal(forbiddenReportsBulkRes.status, 403);

  const forbiddenUsersBulkRes = await fetch(`${baseUrl}/api/admin/mod/users/bulk-action`, {
    method: "POST",
    headers: userHeaders,
    body: JSON.stringify({ ids: [1], action: "suspend" }),
  });
  assert.equal(forbiddenUsersBulkRes.status, 403);

  const forbiddenAiTestRes = await fetch(`${baseUrl}/api/admin/ai/config/test`, {
    method: "POST",
    headers: userHeaders,
    body: JSON.stringify({}),
  });
  assert.equal(forbiddenAiTestRes.status, 403);

  const usersCsvRes = await fetch(`${baseUrl}/api/admin/users?format=csv&limit=200`, {
    headers: { Authorization: `Bearer ${adminData.token}` },
  });
  assert.equal(usersCsvRes.status, 200);
  const usersCsvText = await usersCsvRes.text();
  assert.ok(usersCsvText.includes("'=2+2"));
});

test("metrics endpoint requires token when configured", async (t) => {
  const port = 37000 + Math.floor(Math.random() * 1000);
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = startServer(port, {
    NODE_ENV: "production",
    METRICS_REQUIRE_TOKEN: "true",
    METRICS_ENABLED: "true",
  });

  t.after(() => {
    if (!server.killed) server.kill();
  });

  await waitForHealth(baseUrl);

  const noTokenRes = await fetch(`${baseUrl}/metrics`);
  assert.equal(noTokenRes.status, 503);

  const serverWithToken = startServer(port + 1, {
    NODE_ENV: "production",
    METRICS_REQUIRE_TOKEN: "true",
    METRICS_ENABLED: "true",
    METRICS_TOKEN: "metrics-secret-token",
  });
  t.after(() => {
    if (!serverWithToken.killed) serverWithToken.kill();
  });
  const baseUrlWithToken = `http://127.0.0.1:${port + 1}`;
  await waitForHealth(baseUrlWithToken);

  const unauthorizedRes = await fetch(`${baseUrlWithToken}/metrics`);
  assert.equal(unauthorizedRes.status, 401);
  const authorizedRes = await fetch(`${baseUrlWithToken}/metrics`, {
    headers: { Authorization: "Bearer metrics-secret-token" },
  });
  assert.equal(authorizedRes.status, 200);
});

test("admin ai base url blocks localhost/private targets in production by default", async (t) => {
  const port = 37100 + Math.floor(Math.random() * 1000);
  const baseUrl = `http://127.0.0.1:${port}`;
  const adminEmail = `admin_ssrf_${Date.now()}_${Math.floor(Math.random() * 10000)}@example.com`;
  const server = startServer(port, {
    NODE_ENV: "production",
    ADMIN_EMAILS: adminEmail,
    ALLOW_PRIVATE_AI_BASE_URL: "false",
  });

  t.after(() => {
    if (!server.killed) server.kill();
  });

  await waitForHealth(baseUrl);

  const registerAdminRes = await registerUser(baseUrl, {
    email: adminEmail,
    password: "Passw0rd!",
    nickname: "admin_ssrf",
  });
  assert.equal(registerAdminRes.status, 201);
  const adminData = await registerAdminRes.json();
  const adminHeaders = {
    Authorization: `Bearer ${adminData.token}`,
    "Content-Type": "application/json",
  };

  const rejectLocalhostRes = await fetch(`${baseUrl}/api/admin/ai/config`, {
    method: "PATCH",
    headers: adminHeaders,
    body: JSON.stringify({
      baseUrl: "http://127.0.0.1:11434/v1",
      model: "gpt-4.1-mini",
      confirmPassword: "Passw0rd!",
    }),
  });
  assert.equal(rejectLocalhostRes.status, 400);
  const rejectBody = await rejectLocalhostRes.json();
  assert.equal(typeof rejectBody.error, "string");
});

test("register endpoint blocks bot-like mass signup behaviors", async (t) => {
  const port = 36000 + Math.floor(Math.random() * 1000);
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = startServer(port, {
    REGISTER_LIMIT_PER_WINDOW: "4",
    REGISTER_MAX_SUCCESS_PER_IP_1H: "9999",
    REGISTER_MAX_ATTEMPTS_PER_IP_10M: "9999",
    REGISTER_FORM_MIN_FILL_MS: "1200",
  });

  t.after(() => {
    if (!server.killed) server.kill();
  });

  await waitForHealth(baseUrl);

  const hpChallenge = await getRegisterChallengePayload(baseUrl);
  const honeypotRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: `hp_${Date.now()}@example.com`,
      password: "Passw0rd!",
      nickname: "hp",
      ...hpChallenge,
      website: "https://spam-bot.example",
    }),
  });
  assert.equal(honeypotRes.status, 400);

  for (let i = 0; i < 3; i += 1) {
    const okRes = await registerUser(baseUrl, {
      email: `botdef_ok_${Date.now()}_${i}@example.com`,
      password: "Passw0rd!",
      nickname: `ok_${i}`,
    });
    assert.equal(okRes.status, 201);
  }

  const blockedRes = await registerUser(baseUrl, {
    email: `botdef_block_${Date.now()}@example.com`,
    password: "Passw0rd!",
    nickname: "blocked",
  });
  assert.equal(blockedRes.status, 429);
  const blockedBody = await blockedRes.json();
  assert.equal(typeof blockedBody.error, "string");
});

test("register limiter is not bypassed by spoofed X-Forwarded-For when trust proxy is off", async (t) => {
  const port = 38000 + Math.floor(Math.random() * 1000);
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = startServer(port, {
    REGISTER_LIMIT_PER_WINDOW: "3",
    REGISTER_MAX_SUCCESS_PER_IP_1H: "9999",
    REGISTER_MAX_ATTEMPTS_PER_IP_10M: "9999",
  });

  t.after(() => {
    if (!server.killed) server.kill();
  });

  await waitForHealth(baseUrl);

  for (let i = 0; i < 3; i += 1) {
    const okRes = await registerUserWithHeaders(
      baseUrl,
      {
        email: `xff_ok_${Date.now()}_${i}@example.com`,
        password: "Passw0rd!",
        nickname: `xff_${i}`,
      },
      { "X-Forwarded-For": `198.51.100.${10 + i}:${41000 + i}` }
    );
    assert.equal(okRes.status, 201);
  }

  const blockedRes = await registerUserWithHeaders(
    baseUrl,
    {
      email: `xff_block_${Date.now()}@example.com`,
      password: "Passw0rd!",
      nickname: "xff_block",
    },
    { "X-Forwarded-For": "203.0.113.99:49999" }
  );
  assert.equal(blockedRes.status, 429);
});
