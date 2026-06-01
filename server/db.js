import Database from "better-sqlite3";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const db = new Database(join(__dirname, "..", "taco.db"));

db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL DEFAULT (datetime('now')),
    type TEXT NOT NULL CHECK(type IN ('TARIFF', 'CONFLICT')),
    step INTEGER NOT NULL,
    source TEXT NOT NULL,
    text TEXT NOT NULL,
    auto_classified INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS playbook_state (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    tariff_step INTEGER NOT NULL DEFAULT 1,
    conflict_step INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL DEFAULT (datetime('now')),
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    dismissed INTEGER DEFAULT 0
  );

  INSERT OR IGNORE INTO playbook_state (id, tariff_step, conflict_step) VALUES (1, 1, 1);
`);

export default db;
