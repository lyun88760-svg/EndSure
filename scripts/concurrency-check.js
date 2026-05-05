const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3000";
const USERS = Number(process.env.CONC_USERS || 20);
const EXPENSES_PER_USER = Number(process.env.CONC_EXPENSES_PER_USER || 10);

async function api(url, options = {}) {
  const res = await fetch(`${BASE_URL}${url}`, options);
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function authHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

async function registerUser(index) {
  const email = `conc_${Date.now()}_${index}@example.com`;
  const payload = {
    email,
    password: "Passw0rd!",
    nickname: `u${index}`,
  };
  const res = await api("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`register failed ${email}: ${res.status} ${JSON.stringify(res.data)}`);
  return { email, token: res.data.token, user: res.data.user };
}

async function getAnyCategoryId(token) {
  const res = await api(`/api/bootstrap?month=${new Date().toISOString().slice(0, 7)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`bootstrap failed: ${res.status}`);
  const id = res.data?.categories?.[0]?.id;
  if (!id) throw new Error("no category id");
  return id;
}

async function runForUser(user, categoryId) {
  const month = new Date().toISOString().slice(0, 7);
  const date = new Date().toISOString().slice(0, 10);
  const totalBudget = 5000;

  const budget = await api("/api/budget", {
    method: "POST",
    headers: authHeaders(user.token),
    body: JSON.stringify({ month, totalBudget }),
  });
  if (!budget.ok) throw new Error(`budget failed ${user.email}`);

  const amount = 3.5;
  const tasks = [];
  for (let i = 0; i < EXPENSES_PER_USER; i += 1) {
    tasks.push(
      api("/api/expenses", {
        method: "POST",
        headers: authHeaders(user.token),
        body: JSON.stringify({
          amount,
          categoryId,
          note: `concurrent-${i}`,
          expenseDate: date,
        }),
      })
    );
  }
  const results = await Promise.all(tasks);
  const failures = results.filter((x) => !x.ok);
  if (failures.length > 0) {
    throw new Error(`expense writes failed for ${user.email}: ${failures[0].status}`);
  }

  const summary = await api(`/api/summary?month=${month}`, {
    headers: { Authorization: `Bearer ${user.token}` },
  });
  if (!summary.ok) throw new Error(`summary failed ${user.email}`);
  const expected = Number((amount * EXPENSES_PER_USER).toFixed(2));
  const actual = Number(Number(summary.data.monthSpent || 0).toFixed(2));
  if (Math.abs(actual - expected) > 0.01) {
    throw new Error(`spent mismatch ${user.email}: expected ${expected}, got ${actual}`);
  }
}

async function testCrossUserIsolation(userA, userB) {
  const create = await api("/api/subscriptions", {
    method: "POST",
    headers: authHeaders(userA.token),
    body: JSON.stringify({ name: "IsolationTest", amount: 9.9, cycle: "monthly", billingDay: 15 }),
  });
  if (!create.ok) throw new Error("create subscription for isolation test failed");

  const id = create.data.id;
  const patchByOther = await api(`/api/subscriptions/${id}`, {
    method: "PATCH",
    headers: authHeaders(userB.token),
    body: JSON.stringify({ name: "HackedName" }),
  });
  if (patchByOther.status !== 404) {
    throw new Error(`cross-user patch should be 404, got ${patchByOther.status}`);
  }
}

async function main() {
  const users = await Promise.all(Array.from({ length: USERS }, (_, i) => registerUser(i)));
  const categoryId = await getAnyCategoryId(users[0].token);
  await Promise.all(users.map((u) => runForUser(u, categoryId)));
  await testCrossUserIsolation(users[0], users[1]);
  console.log(`ok users=${USERS} expenses_per_user=${EXPENSES_PER_USER}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
