const fs = require("node:fs");
const path = require("node:path");
const sqlite3 = require("sqlite3");
const { open } = require("sqlite");

const configuredDbFile = String(process.env.ENDSURE_DB_FILE || "").trim();
const DB_FILE = configuredDbFile ? path.resolve(configuredDbFile) : path.join(__dirname, "..", "data", "monthly-no-panic.db");

let dbPromise = null;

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
];

function nowIso() {
  return new Date().toISOString();
}

async function ensureUsersTableColumns(db) {
  const rows = await db.all(`PRAGMA table_info(users)`);
  const columns = new Set(rows.map((x) => x.name));

  if (!columns.has("email")) {
    await db.exec(`ALTER TABLE users ADD COLUMN email TEXT`);
  }
  if (!columns.has("password_hash")) {
    await db.exec(`ALTER TABLE users ADD COLUMN password_hash TEXT`);
  }
  if (!columns.has("updated_at")) {
    await db.exec(`ALTER TABLE users ADD COLUMN updated_at TEXT`);
  }
  if (!columns.has("accepted_ugc_terms_at")) {
    await db.exec(`ALTER TABLE users ADD COLUMN accepted_ugc_terms_at TEXT`);
  }
  if (!columns.has("is_admin")) {
    await db.exec(`ALTER TABLE users ADD COLUMN is_admin INTEGER DEFAULT 0`);
  }
  if (!columns.has("is_suspended")) {
    await db.exec(`ALTER TABLE users ADD COLUMN is_suspended INTEGER DEFAULT 0`);
  }
  if (!columns.has("webauthn_user_id")) {
    await db.exec(`ALTER TABLE users ADD COLUMN webauthn_user_id TEXT`);
  }
  if (!columns.has("pin_hash")) {
    await db.exec(`ALTER TABLE users ADD COLUMN pin_hash TEXT`);
  }
}

async function ensureCommunityPostsColumns(db) {
  const rows = await db.all(`PRAGMA table_info(community_posts)`);
  const columns = new Set(rows.map((x) => x.name));
  if (rows.length === 0) return;

  if (!columns.has("spam_score")) {
    await db.exec(`ALTER TABLE community_posts ADD COLUMN spam_score REAL DEFAULT 0`);
  }
  if (!columns.has("risk_level")) {
    await db.exec(`ALTER TABLE community_posts ADD COLUMN risk_level TEXT DEFAULT 'low'`);
  }
  if (!columns.has("moderation_status")) {
    await db.exec(`ALTER TABLE community_posts ADD COLUMN moderation_status TEXT DEFAULT 'visible'`);
  }
}

async function seedDefaults(db) {
  const { count } = await db.get("SELECT COUNT(*) AS count FROM categories");
  if (count === 0) {
    for (const name of DEFAULT_CATEGORIES) {
      await db.run(
        `INSERT INTO categories (name, icon, type)
         VALUES (?, ?, 'expense')`,
        name,
        "🧾"
      );
    }
  }
}

async function initSchema(db) {
  await db.exec("PRAGMA foreign_keys = ON;");
  await db.exec("PRAGMA journal_mode = WAL;");
  await db.exec("PRAGMA synchronous = NORMAL;");
  await db.exec("PRAGMA wal_autocheckpoint = 500;");
  await db.exec("PRAGMA journal_size_limit = 67108864;");
  await db.exec("PRAGMA busy_timeout = 5000;");
  await db.exec("PRAGMA optimize=0x10002;");

  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE,
      password_hash TEXT,
      nickname TEXT,
      currency TEXT DEFAULT 'CNY',
      monthly_budget REAL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT,
      accepted_ugc_terms_at TEXT,
      is_admin INTEGER DEFAULT 0,
      is_suspended INTEGER DEFAULT 0,
      webauthn_user_id TEXT
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      icon TEXT,
      type TEXT DEFAULT 'expense'
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      category_id INTEGER,
      note TEXT,
      payment_method TEXT,
      expense_date TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (category_id) REFERENCES categories(id)
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      month TEXT NOT NULL,
      total_budget REAL NOT NULL,
      food_budget REAL,
      shopping_budget REAL,
      entertainment_budget REAL,
      transport_budget REAL,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, month),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS wishlist (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      item_name TEXT NOT NULL,
      price REAL NOT NULL,
      is_need INTEGER DEFAULT 0,
      reason TEXT,
      expected_frequency TEXT,
      cooldown_until TEXT NOT NULL,
      status TEXT DEFAULT 'cooling',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      amount REAL NOT NULL,
      cycle TEXT NOT NULL,
      billing_day INTEGER NOT NULL,
      last_used_at TEXT,
      is_active INTEGER DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS split_bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      total_amount REAL NOT NULL,
      split_mode TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS split_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      split_bill_id INTEGER NOT NULL,
      member_name TEXT NOT NULL,
      amount REAL NOT NULL,
      paid_amount REAL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (split_bill_id) REFERENCES split_bills(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS challenges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      target_value REAL NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS challenge_checkins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      challenge_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      checkin_date TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(challenge_id, checkin_date),
      FOREIGN KEY (challenge_id) REFERENCES challenges(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS community_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      is_deleted INTEGER DEFAULT 0,
      spam_score REAL DEFAULT 0,
      risk_level TEXT DEFAULT 'low',
      moderation_status TEXT DEFAULT 'visible',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS community_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_user_id INTEGER NOT NULL,
      target_post_id INTEGER,
      target_user_id INTEGER,
      reason TEXT NOT NULL,
      note TEXT,
      status TEXT DEFAULT 'open',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (reporter_user_id) REFERENCES users(id),
      FOREIGN KEY (target_post_id) REFERENCES community_posts(id),
      FOREIGN KEY (target_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS user_blocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      blocked_user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, blocked_user_id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (blocked_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS community_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      is_deleted INTEGER DEFAULT 0,
      spam_score REAL DEFAULT 0,
      risk_level TEXT DEFAULT 'low',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS community_post_likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(post_id, user_id),
      FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS community_moderation_actions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_user_id INTEGER NOT NULL,
      target_type TEXT NOT NULL,
      target_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (admin_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS moderation_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_type TEXT NOT NULL,
      source_id INTEGER NOT NULL,
      severity TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      status TEXT DEFAULT 'open',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      endpoint TEXT NOT NULL,
      keys_p256dh TEXT NOT NULL,
      keys_auth TEXT NOT NULL,
      user_agent TEXT,
      last_error TEXT,
      last_success_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, endpoint),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notification_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      payload_json TEXT,
      status TEXT NOT NULL,
      error TEXT,
      sent_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS webauthn_credentials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      webauthn_user_id TEXT NOT NULL,
      credential_id TEXT NOT NULL UNIQUE,
      public_key TEXT NOT NULL,
      counter INTEGER DEFAULT 0,
      transports TEXT,
      device_type TEXT,
      backed_up INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      last_used_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS webauthn_challenges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      purpose TEXT NOT NULL,
      challenge TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS auth_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      email TEXT,
      event_type TEXT NOT NULL,
      result TEXT NOT NULL,
      ip TEXT,
      user_agent TEXT,
      details TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS job_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_name TEXT NOT NULL,
      status TEXT NOT NULL,
      duration_ms INTEGER,
      details TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS plaid_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      item_id TEXT NOT NULL UNIQUE,
      access_token TEXT NOT NULL,
      institution_name TEXT,
      cursor TEXT,
      is_active INTEGER DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS plaid_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      item_id TEXT NOT NULL,
      account_id TEXT NOT NULL UNIQUE,
      name TEXT,
      mask TEXT,
      subtype TEXT,
      balances_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS plaid_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      item_id TEXT NOT NULL,
      transaction_id TEXT NOT NULL UNIQUE,
      account_id TEXT NOT NULL,
      amount REAL NOT NULL,
      iso_currency_code TEXT,
      name TEXT,
      merchant_name TEXT,
      category_json TEXT,
      pending INTEGER DEFAULT 0,
      transaction_date TEXT,
      raw_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS plaid_recurring_streams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      item_id TEXT NOT NULL,
      account_id TEXT,
      stream_id TEXT NOT NULL UNIQUE,
      direction TEXT NOT NULL,
      description TEXT,
      merchant_name TEXT,
      category TEXT,
      frequency TEXT,
      first_date TEXT,
      last_date TEXT,
      predicted_next_date TEXT,
      last_amount REAL,
      average_amount REAL,
      is_active INTEGER DEFAULT 1,
      raw_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS risk_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      scope TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS data_sharing_consents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      provider_name TEXT NOT NULL,
      purpose TEXT,
      scopes_json TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      granted_at TEXT NOT NULL,
      expires_at TEXT,
      revoked_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS savings_goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      target_amount REAL NOT NULL,
      current_amount REAL DEFAULT 0,
      target_date TEXT,
      status TEXT DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS price_watch_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      item_name TEXT NOT NULL,
      source TEXT,
      target_price REAL NOT NULL,
      current_price REAL,
      last_checked_at TEXT,
      status TEXT DEFAULT 'watching',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS impulse_guards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      item_name TEXT NOT NULL,
      price REAL NOT NULL,
      threshold REAL NOT NULL,
      decision TEXT DEFAULT 'pending',
      cooling_until TEXT,
      note TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS households (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      invite_code TEXT UNIQUE NOT NULL,
      owner_user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS household_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      household_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      role TEXT DEFAULT 'member',
      created_at TEXT NOT NULL,
      UNIQUE(household_id, user_id),
      FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS admin_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rule_key TEXT UNIQUE NOT NULL,
      rule_json TEXT NOT NULL,
      updated_by_user_id INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_expenses_user_date ON expenses(user_id, expense_date);
    CREATE INDEX IF NOT EXISTS idx_wishlist_user_status ON wishlist(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_subscriptions_user_active ON subscriptions(user_id, is_active);
    CREATE INDEX IF NOT EXISTS idx_split_members_bill ON split_members(split_bill_id);
    CREATE INDEX IF NOT EXISTS idx_challenges_user_date ON challenges(user_id, start_date, end_date);
    CREATE INDEX IF NOT EXISTS idx_challenge_checkins_date ON challenge_checkins(challenge_id, checkin_date);
    CREATE INDEX IF NOT EXISTS idx_community_posts_created ON community_posts(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_community_posts_user ON community_posts(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_community_reports_reporter ON community_reports(reporter_user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_community_reports_target_post ON community_reports(target_post_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_user_blocks_user ON user_blocks(user_id, blocked_user_id);
    CREATE INDEX IF NOT EXISTS idx_community_comments_post ON community_comments(post_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_community_likes_post ON community_post_likes(post_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_mod_actions_created ON community_moderation_actions(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_moderation_alerts_open ON moderation_alerts(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_push_user ON push_subscriptions(user_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notification_events(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_notifications_type ON notification_events(type, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_webauthn_user ON webauthn_credentials(user_id);
    CREATE INDEX IF NOT EXISTS idx_webauthn_challenge ON webauthn_challenges(user_id, purpose, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_auth_events_created ON auth_events(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_auth_events_email ON auth_events(email, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_auth_events_type ON auth_events(event_type, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_job_runs_name ON job_runs(job_name, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_plaid_items_user ON plaid_items(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_plaid_accounts_user ON plaid_accounts(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_plaid_tx_user_date ON plaid_transactions(user_id, transaction_date DESC);
    CREATE INDEX IF NOT EXISTS idx_plaid_recurring_user ON plaid_recurring_streams(user_id, direction, predicted_next_date);
    CREATE INDEX IF NOT EXISTS idx_plaid_recurring_item ON plaid_recurring_streams(item_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_risk_snapshots_user ON risk_snapshots(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_data_sharing_user ON data_sharing_consents(user_id, status, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_savings_goals_user ON savings_goals(user_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_price_watch_user ON price_watch_items(user_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_impulse_user ON impulse_guards(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_household_members_user ON household_members(user_id, household_id);
  `);

  await ensureUsersTableColumns(db);
  await ensureCommunityPostsColumns(db);
  await db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_webauthn_user_id ON users(webauthn_user_id)`);
  await seedDefaults(db);
}

async function getDb() {
  if (!dbPromise) {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    dbPromise = open({
      filename: DB_FILE,
      driver: sqlite3.Database,
    }).then(async (db) => {
      await initSchema(db);
      return db;
    });
  }

  return dbPromise;
}

async function closeDb() {
  if (!dbPromise) return;
  const db = await dbPromise;
  await db.close();
  dbPromise = null;
}

module.exports = {
  getDb,
  closeDb,
  nowIso,
};
