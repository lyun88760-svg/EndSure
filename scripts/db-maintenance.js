const path = require("node:path");
const sqlite3 = require("sqlite3");
const { open } = require("sqlite");

const DB_FILE = process.env.DB_FILE || path.join(process.cwd(), "data", "monthly-no-panic.db");
const CHECK_MODE = String(process.env.DB_CHECK_MODE || "quick").toLowerCase();

async function main() {
  const db = await open({ filename: DB_FILE, driver: sqlite3.Database });
  try {
    await db.exec("PRAGMA optimize;");
    const checkpoint = await db.get("PRAGMA wal_checkpoint(PASSIVE);");
    const checkSql = CHECK_MODE === "full" ? "PRAGMA integrity_check;" : "PRAGMA quick_check;";
    const checkRows = await db.all(checkSql);
    const first = String(checkRows?.[0]?.integrity_check || checkRows?.[0]?.quick_check || "");
    if (first.toLowerCase() !== "ok") {
      throw new Error(`database check failed: ${first || "unknown error"}`);
    }
    console.log(
      `db_maintenance_ok=true wal_busy=${Number(checkpoint?.busy || 0)} wal_log=${Number(
        checkpoint?.log || 0
      )} wal_checkpointed=${Number(checkpoint?.checkpointed || 0)} check_mode=${CHECK_MODE}`
    );
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

