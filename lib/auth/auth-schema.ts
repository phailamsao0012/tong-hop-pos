// Bảng / cột phục vụ đăng nhập mới (25/09/2026): yêu cầu đăng nhập bằng QR hoặc duyệt trên app, và thông tin từng phiên.
// Tự tạo khi cần (một lần mỗi isolate) để khỏi phải chạy migration tay; drizzle/0029_login_requests.sql ghi lại cùng nội dung.
import { env } from 'cloudflare:workers';

const SESSION_COLUMNS: [string, string][] = [
  ['client', 'TEXT'], ['method', 'TEXT'], ['ip', 'TEXT'], ['place', 'TEXT'], ['device', 'TEXT'], ['last_seen_at', 'TEXT'],
];
const USER_COLUMNS: [string, string][] = [
  ['status', "TEXT NOT NULL DEFAULT 'hoat_dong'"], ['is_demo', 'INTEGER NOT NULL DEFAULT 0'], ['signup_via', 'TEXT'],
];
// Nhớ bằng cờ, không giữ Promise dùng chung giữa các yêu cầu (yêu cầu bị hủy giữa chừng làm yêu cầu khác chờ mãi).
// Các lệnh đều IF NOT EXISTS / kiểm tra cột trước, chạy trùng khi hai yêu cầu cùng lúc vẫn an toàn.
let ready = false;
export async function ensureAuthSchema() {
  if (ready) return;
  {
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS login_requests (
      id TEXT PRIMARY KEY, poll_hash TEXT NOT NULL, kind TEXT NOT NULL, user_id TEXT, number INTEGER NOT NULL, choices TEXT NOT NULL,
      status TEXT NOT NULL, remember INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, decided_at TEXT,
      decided_by TEXT, requester_ua TEXT, requester_ip TEXT, requester_place TEXT, requester_device TEXT)`).run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_login_requests_user ON login_requests (user_id,status)').run();
    const cols = await env.DB.prepare('PRAGMA table_info(sessions)').all<{ name: string }>();
    const have = new Set(cols.results.map((c) => c.name));
    for (const [name, type] of SESSION_COLUMNS) if (!have.has(name)) await env.DB.prepare(`ALTER TABLE sessions ADD COLUMN ${name} ${type}`).run().catch((e: unknown) => { if (!/duplicate column/i.test(String(e))) throw e; });
    // Đăng nhập nhiều cách cho app iOS (12/12/2026, drizzle/0060_dang_nhap_nhieu_cach.sql).
    const ucols = await env.DB.prepare('PRAGMA table_info(users)').all<{ name: string }>();
    const uhave = new Set(ucols.results.map((c) => c.name));
    for (const [name, type] of USER_COLUMNS) if (!uhave.has(name)) await env.DB.prepare(`ALTER TABLE users ADD COLUMN ${name} ${type}`).run().catch((e: unknown) => { if (!/duplicate column/i.test(String(e))) throw e; });
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS auth_identities (provider TEXT NOT NULL, subject TEXT NOT NULL, user_id TEXT NOT NULL, email TEXT,
      refresh_token TEXT, created_at TEXT NOT NULL, last_used_at TEXT, PRIMARY KEY (provider, subject))`).run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_auth_identities_user ON auth_identities (user_id)').run();
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS auth_codes (id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, user_id TEXT, payload TEXT,
      attempts INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT)`).run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_auth_codes_expires ON auth_codes (expires_at)').run();
  }
  ready = true;
}
