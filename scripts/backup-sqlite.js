const fs = require("node:fs");
const path = require("node:path");
const sqlite3 = require("sqlite3");
const { open } = require("sqlite");

const SRC_DB = process.env.DB_FILE || path.join(process.cwd(), "data", "monthly-no-panic.db");
const BACKUP_DIR = process.env.BACKUP_DIR || path.join(process.cwd(), "data", "backups");

function fileStamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

async function main() {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  if (!fs.existsSync(SRC_DB)) {
    throw new Error(`db file not found: ${SRC_DB}`);
  }
  const target = path.join(BACKUP_DIR, `endsure-backup-${fileStamp()}.db`);
  const db = await open({ filename: SRC_DB, driver: sqlite3.Database });
  try {
    const escaped = target.replace(/'/g, "''");
    await db.exec(`VACUUM INTO '${escaped}'`);
  } finally {
    await db.close();
  }
  console.log(`backup_created=${target}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
