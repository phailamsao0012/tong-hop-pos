// Vào nhanh bản demo (anh Vũ 09/12/2026 "web thử mà cứ để pass làm gì"): bấm thẻ vai trò trên trang đăng nhập là vào luôn, không gõ mật khẩu.
// Chỉ mở khi DEMO_MODE=1 VÀ D1 là kho demo (có mốc 'demo_world' do lib/demo/mode.ts ghi). Web thật: đường này trả 404 như không tồn tại.
import { env } from 'cloudflare:workers';

/** Kho D1 đang nối có phải kho demo không: chỉ kho demo có mốc phiên bản thế giới ảo. */
export async function isDemoDb(db: D1Database) {
  const row = await db.prepare("SELECT value FROM app_settings WHERE key='demo_world'").first<{ value: string }>().catch(() => null);
  return !!row?.value;
}

export type VaoNhanh = { ok: true; user: { id: string; name: string; email: string } } | { ok: false; status: 400 | 403 | 404; error: string } // 404 = không phải bản demo (route trả 404 trơn);

/** Tìm tài khoản demo theo email. emails = danh sách tài khoản demo cố định (DEMO_ACCOUNTS); email khác không vào được bằng đường này. */
export async function demoQuickUser(db: D1Database, email: string, emails: readonly string[]): Promise<VaoNhanh> {
  if (env.DEMO_MODE !== '1' || !(await isDemoDb(db))) return { ok: false, status: 404, error: 'Không có trang này.' };
  const e = email.trim().toLowerCase();
  if (!emails.includes(e)) return { ok: false, status: 400, error: 'Chỉ vào nhanh được các tài khoản demo.' };
  const user = await db.prepare('SELECT id,name,email,disabled FROM users WHERE email=?').bind(e).first<{ id: string; name: string; email: string; disabled: number }>();
  if (!user) return { ok: false, status: 400, error: 'Tài khoản demo chưa được tạo. Tải lại trang rồi thử lại.' };
  if (user.disabled) return { ok: false, status: 403, error: 'Tài khoản demo này đang khoá.' };
  return { ok: true, user: { id: user.id, name: user.name, email: user.email } };
}
