// Lược đồ SQLite riêng của máy chủ chat (plan 2026-12-12-nhan-tin-trong-app, C2). Tạo lúc chạy, không nằm trong drizzle/ của web tổng
// (DB web tổng không thêm bảng nào cho chat). Chạy lại nhiều lần vẫn an toàn (IF NOT EXISTS).
import type { DatabaseSync } from 'node:sqlite';

export function ensureChatSchema(db: DatabaseSync) {
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS people (uid TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, title TEXT, team TEXT,
    space TEXT NOT NULL DEFAULT 'that', active INTEGER NOT NULL DEFAULT 1, deleted INTEGER NOT NULL DEFAULT 0,
    chat_locked_until TEXT, image_locked INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, name TEXT, direct_key TEXT UNIQUE, team_key TEXT UNIQUE,
    space TEXT NOT NULL DEFAULT 'that', created_by TEXT, created_at TEXT NOT NULL, last_msg_id TEXT);
  CREATE TABLE IF NOT EXISTS room_members (room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, uid TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'thanh-vien', muted INTEGER NOT NULL DEFAULT 0, pinned INTEGER NOT NULL DEFAULT 0, read_up_to TEXT,
    joined_at TEXT NOT NULL, PRIMARY KEY (room_id, uid));
  CREATE INDEX IF NOT EXISTS idx_room_members_uid ON room_members (uid);
  CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY NOT NULL, room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    client_id TEXT NOT NULL, from_uid TEXT NOT NULL, at TEXT NOT NULL, text TEXT, file_id TEXT, reply_to TEXT,
    recalled_at TEXT, removed_by_admin INTEGER NOT NULL DEFAULT 0, moderation TEXT, links TEXT,
    kind TEXT NOT NULL DEFAULT 'text', payload TEXT, UNIQUE (from_uid, client_id));
  CREATE INDEX IF NOT EXISTS idx_messages_moderation ON messages (moderation) WHERE moderation IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_messages_room ON messages (room_id, id);
  CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(msg_id UNINDEXED, room_id UNINDEXED, text, tokenize='unicode61 remove_diacritics 2');
  CREATE TABLE IF NOT EXISTS reactions (msg_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE, uid TEXT NOT NULL, emoji TEXT NOT NULL,
    at TEXT NOT NULL, PRIMARY KEY (msg_id, uid));
  CREATE TABLE IF NOT EXISTS pins (room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, msg_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    by_uid TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (room_id, msg_id));
  CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY NOT NULL, owner_uid TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL,
    size INTEGER NOT NULL, path TEXT NOT NULL, thumb_path TEXT, width INTEGER, height INTEGER, at TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0,
    sha256 TEXT, scan TEXT, scan_scores TEXT);
  CREATE INDEX IF NOT EXISTS idx_files_sha ON files (sha256);
  CREATE TABLE IF NOT EXISTS blocked_hashes (sha256 TEXT PRIMARY KEY NOT NULL, msg_id TEXT, at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS image_strikes (uid TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (uid, day));
  CREATE TABLE IF NOT EXISTS devices (token TEXT PRIMARY KEY NOT NULL, uid TEXT NOT NULL, env TEXT NOT NULL, topic TEXT NOT NULL DEFAULT 'vn.megatech.tonghoppos', at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS idx_devices_uid ON devices (uid);
  CREATE TABLE IF NOT EXISTS live_activities (token TEXT PRIMARY KEY NOT NULL, uid TEXT NOT NULL, env TEXT NOT NULL, topic TEXT NOT NULL,
    scope TEXT NOT NULL DEFAULT '', hide INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS idx_live_activities_uid ON live_activities (uid);
  CREATE TABLE IF NOT EXISTS blocks (uid TEXT NOT NULL, blocked_uid TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (uid, blocked_uid));
  CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY NOT NULL, msg_id TEXT NOT NULL, room_id TEXT NOT NULL, reporter_uid TEXT NOT NULL,
    reason TEXT NOT NULL, snapshot TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'mo', at TEXT NOT NULL, handled_at TEXT, handled_by TEXT,
    UNIQUE (msg_id, reporter_uid));
  CREATE TABLE IF NOT EXISTS rules_accepts (uid TEXT NOT NULL, version TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (uid, version));
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS bot_ve (id TEXT PRIMARY KEY NOT NULL, ten TEXT NOT NULL, icon TEXT NOT NULL, mau TEXT NOT NULL);`);
  const msgCols = new Set((db.prepare('PRAGMA table_info(messages)').all() as { name: string }[]).map((c) => c.name));
  if (!msgCols.has('kind')) db.exec("ALTER TABLE messages ADD COLUMN kind TEXT NOT NULL DEFAULT 'text'");
  if (!msgCols.has('payload')) db.exec('ALTER TABLE messages ADD COLUMN payload TEXT');
  db.exec("CREATE INDEX IF NOT EXISTS idx_messages_kind ON messages (kind) WHERE kind <> 'text'");
}
