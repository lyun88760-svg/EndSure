const path = require("node:path");
const sqlite3 = require("sqlite3");
const { open } = require("sqlite");

const DB_FILE = path.join(process.cwd(), "data", "monthly-no-panic.db");

const EMAIL_PATTERNS = [
  "desktop\\_%@example.com",
  "mobile\\_%@example.com",
  "conc\\_%@example.com",
  "tmp\\_%@example.com",
  "privacy\\_%@example.com",
  "probe\\_%@example.com",
];

async function main() {
  const db = await open({ filename: DB_FILE, driver: sqlite3.Database });
  try {
    await db.exec("PRAGMA foreign_keys = ON;");
    await db.exec("BEGIN IMMEDIATE;");

    const placeholders = EMAIL_PATTERNS.map(() => "email LIKE ? ESCAPE '\\'").join(" OR ");
    const users = await db.all(`SELECT id, email FROM users WHERE ${placeholders}`, ...EMAIL_PATTERNS);
    const userIds = users.map((x) => Number(x.id));
    const quotedIds = userIds.length > 0 ? userIds.map(() => "?").join(",") : "";

    if (userIds.length > 0) {
      await db.run(`DELETE FROM challenge_checkins WHERE user_id IN (${quotedIds})`, ...userIds);
      await db.run(`DELETE FROM expenses WHERE user_id IN (${quotedIds})`, ...userIds);
      await db.run(`DELETE FROM budgets WHERE user_id IN (${quotedIds})`, ...userIds);
      await db.run(`DELETE FROM wishlist WHERE user_id IN (${quotedIds})`, ...userIds);
      await db.run(`DELETE FROM subscriptions WHERE user_id IN (${quotedIds})`, ...userIds);
      await db.run(`DELETE FROM split_bills WHERE user_id IN (${quotedIds})`, ...userIds);
      await db.run(`DELETE FROM challenges WHERE user_id IN (${quotedIds})`, ...userIds);
      await db.run(`DELETE FROM community_post_likes WHERE user_id IN (${quotedIds})`, ...userIds);
      await db.run(`DELETE FROM community_comments WHERE user_id IN (${quotedIds})`, ...userIds);
      await db.run(
        `DELETE FROM community_reports WHERE reporter_user_id IN (${quotedIds}) OR target_user_id IN (${quotedIds})`,
        ...userIds,
        ...userIds
      );
      await db.run(
        `DELETE FROM user_blocks WHERE user_id IN (${quotedIds}) OR blocked_user_id IN (${quotedIds})`,
        ...userIds,
        ...userIds
      );
      await db.run(`DELETE FROM community_moderation_actions WHERE admin_user_id IN (${quotedIds})`, ...userIds);
      await db.run(`DELETE FROM community_posts WHERE user_id IN (${quotedIds})`, ...userIds);
      await db.run(`DELETE FROM push_subscriptions WHERE user_id IN (${quotedIds})`, ...userIds);
      await db.run(`DELETE FROM webauthn_credentials WHERE user_id IN (${quotedIds})`, ...userIds);
      await db.run(`DELETE FROM webauthn_challenges WHERE user_id IN (${quotedIds})`, ...userIds);
      await db.run(`DELETE FROM plaid_transactions WHERE user_id IN (${quotedIds})`, ...userIds);
      await db.run(`DELETE FROM plaid_accounts WHERE user_id IN (${quotedIds})`, ...userIds);
      await db.run(`DELETE FROM plaid_items WHERE user_id IN (${quotedIds})`, ...userIds);
      await db.run(`DELETE FROM users WHERE id IN (${quotedIds})`, ...userIds);
    }

    for (const pattern of EMAIL_PATTERNS) {
      await db.run(`DELETE FROM auth_events WHERE email LIKE ? ESCAPE '\\'`, pattern);
    }

    await db.exec("COMMIT;");
    await db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
    console.log(`cleanup_deleted_users=${userIds.length}`);
  } catch (error) {
    await db.exec("ROLLBACK;");
    throw error;
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
