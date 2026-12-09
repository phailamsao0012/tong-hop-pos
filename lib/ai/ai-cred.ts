// Khoá Workers AI nhập trên web (anh Vũ 09/12/2026 chọn nguồn AI = Workers AI qua mạng; anh xem trên điện thoại, không dán lệnh được).
// Chủ hệ thống nhập Account ID + token ở Cài đặt > Hệ thống > Lịch tính nặng; lưu ở app_settings 'ai_cf_cred'.
// Luật: KHÔNG bao giờ trả giá trị về trình duyệt (chỉ "đã có · …4 ký tự cuối · lưu lúc"), không ghi log giá trị.
// Biến môi trường CF_AI_ACCOUNT_ID / CF_AI_TOKEN vẫn được ưu tiên; không có thì dùng khoá này (nhớ trong tiến trình 5 phút).

export const AI_CRED_KEY = 'ai_cf_cred';
export const AI_CRED_TTL_MS = 5 * 60_000;
export type AiCred = { accountId: string; token: string; savedAt: string };
/** Phần được phép đưa ra trình duyệt: không có Account ID, không có token. */
export type AiCredView = { has: false } | { has: true; tail: string; savedAt: string };

const ACCOUNT_RE = /^[0-9a-f]{32}$/i;
const TOKEN_RE = /^[\w-]{20,200}$/;

/** Kiểm dữ liệu nhập; trả lời lỗi tiếng Việt hoặc null khi hợp lệ. Không lặp lại giá trị trong lời lỗi. */
export function checkAiCredInput(accountId: unknown, token: unknown): string | null {
  if (typeof accountId !== 'string' || !ACCOUNT_RE.test(accountId.trim())) return 'Account ID phải là 32 ký tự 0-9, a-f (xem ở trang Cloudflare, mục Account ID).';
  if (typeof token !== 'string' || !TOKEN_RE.test(token.trim())) return 'Token không đúng dạng (chữ, số, dấu - hoặc _, từ 20 ký tự).';
  return null;
}

export function parseAiCred(raw: string | null | undefined): AiCred | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<AiCred>;
    return typeof v.accountId === 'string' && typeof v.token === 'string' && v.accountId && v.token
      ? { accountId: v.accountId, token: v.token, savedAt: typeof v.savedAt === 'string' ? v.savedAt : '' } : null;
  } catch { return null; }
}

export function aiCredView(c: AiCred | null): AiCredView {
  return c ? { has: true, tail: c.token.slice(-4), savedAt: c.savedAt } : { has: false };
}

// Nhớ trong tiến trình (PC chạy một tiến trình Node): đọc DB tối đa 5 phút một lần.
let memo: { at: number; cred: AiCred | null } | null = null;
/** Khoá đang nhớ (đồng bộ, cho pickAi); null khi chưa đọc hoặc chưa có. */
export const cachedAiCred = () => memo?.cred ?? null;
export const forgetAiCred = () => { memo = null; };

/** fresh = true: đọc lại DB ngay (ô cài đặt), bỏ qua bản nhớ. */
export async function loadAiCred(db: D1Database, now = Date.now(), fresh = false): Promise<AiCred | null> {
  if (!fresh && memo && now - memo.at >= 0 && now - memo.at < AI_CRED_TTL_MS) return memo.cred;
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(AI_CRED_KEY).first<{ value: string }>().catch(() => null);
  memo = { at: now, cred: parseAiCred(row?.value) };
  return memo.cred;
}

export async function saveAiCred(db: D1Database, accountId: string, token: string, now = new Date()) {
  const cred: AiCred = { accountId: accountId.trim(), token: token.trim(), savedAt: now.toISOString() };
  await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at')
    .bind(AI_CRED_KEY, JSON.stringify(cred), cred.savedAt).run();
  memo = { at: now.getTime(), cred };
  return cred;
}

export async function deleteAiCred(db: D1Database) {
  await db.prepare('DELETE FROM app_settings WHERE key=?').bind(AI_CRED_KEY).run();
  memo = { at: Date.now(), cred: null };
}

export type AiCredTest = { ok: true; reply: string } | { ok: false; status?: number; message: string };

/** Nút Thử: gọi một câu ngắn tới Workers AI qua mạng. Lỗi 401 / 403 ghi rõ; không đưa khoá vào lời báo. */
export async function testAiCred(cred: Pick<AiCred, 'accountId' | 'token'>, model: string, fetchFn: typeof fetch = fetch): Promise<AiCredTest> {
  let res: Response;
  try {
    res = await fetchFn(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cred.accountId)}/ai/run/${model}`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${cred.token}` },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'Trả lời đúng một chữ: OK' }], max_tokens: 8 }), signal: AbortSignal.timeout(30_000),
    });
  } catch { return { ok: false, message: 'Không gọi được Cloudflare (mạng PC lỗi hoặc quá 30 giây).' }; }
  if (res.status === 401) return { ok: false, status: 401, message: 'Lỗi 401: token sai hoặc đã bị thu hồi.' };
  if (res.status === 403) return { ok: false, status: 403, message: 'Lỗi 403: token không có quyền Workers AI, hoặc Account ID không khớp token.' };
  if (res.status === 404) return { ok: false, status: 404, message: 'Lỗi 404: không thấy tài khoản hoặc mô hình (kiểm Account ID).' };
  if (!res.ok) return { ok: false, status: res.status, message: `Cloudflare trả lỗi ${res.status}.` };
  const out = await res.json().catch(() => null) as { result?: { response?: unknown } } | null;
  const reply = typeof out?.result?.response === 'string' ? out.result.response.trim().slice(0, 60) : '';
  return { ok: true, reply };
}
