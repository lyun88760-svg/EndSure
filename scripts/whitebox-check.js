const path = require("node:path");
const sqlite3 = require("sqlite3");
const { open } = require("sqlite");

const DB_FILE = path.join(process.cwd(), "data", "monthly-no-panic.db");

const REQUIRED_TABLES = [
  "users",
  "categories",
  "expenses",
  "budgets",
  "wishlist",
  "subscriptions",
  "split_bills",
  "split_members",
  "challenges",
  "challenge_checkins",
  "community_posts",
  "community_comments",
  "community_reports",
  "community_post_likes",
  "user_blocks",
  "community_moderation_actions",
  "moderation_alerts",
  "push_subscriptions",
  "notification_events",
  "webauthn_credentials",
  "webauthn_challenges",
  "auth_events",
  "job_runs",
  "plaid_items",
  "plaid_accounts",
  "plaid_transactions",
];

const REQUIRED_USER_COLUMNS = ["email", "password_hash", "is_admin", "is_suspended", "webauthn_user_id"];

async function expectTables(db) {
  const rows = await db.all(`SELECT name FROM sqlite_master WHERE type = 'table'`);
  const names = new Set(rows.map((x) => x.name));
  const missing = REQUIRED_TABLES.filter((x) => !names.has(x));
  if (missing.length > 0) throw new Error(`missing tables: ${missing.join(", ")}`);
}

async function expectUserColumns(db) {
  const rows = await db.all(`PRAGMA table_info(users)`);
  const names = new Set(rows.map((x) => x.name));
  const missing = REQUIRED_USER_COLUMNS.filter((x) => !names.has(x));
  if (missing.length > 0) throw new Error(`users missing columns: ${missing.join(", ")}`);
}

async function expectCriticalIndexes(db) {
  const rows = await db.all(`SELECT name FROM sqlite_master WHERE type='index'`);
  const names = new Set(rows.map((x) => x.name));
  const critical = [
    "idx_users_email",
    "idx_users_webauthn_user_id",
    "idx_expenses_user_date",
    "idx_push_user",
    "idx_webauthn_user",
    "idx_auth_events_created",
    "idx_plaid_tx_user_date",
  ];
  const missing = critical.filter((x) => !names.has(x));
  if (missing.length > 0) throw new Error(`missing indexes: ${missing.join(", ")}`);
}

async function checkForeignKeysEnabled(db) {
  await db.exec("PRAGMA foreign_keys = ON;");
  const row = await db.get(`PRAGMA foreign_keys`);
  if (!row || Number(row.foreign_keys) !== 1) {
    throw new Error("PRAGMA foreign_keys is not enabled");
  }
}

async function main() {
  const db = await open({ filename: DB_FILE, driver: sqlite3.Database });
  try {
    await checkForeignKeysEnabled(db);
    await expectTables(db);
    await expectUserColumns(db);
    await expectCriticalIndexes(db);
  } finally {
    await db.close();
  }
  console.log("whitebox_schema_ok=true");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
