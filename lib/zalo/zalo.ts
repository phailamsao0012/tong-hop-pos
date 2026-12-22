// Mọi lần gọi Zalo đi qua đây; demo chỉ ghi hộp thư D1.
import { env } from 'cloudflare:workers';
import { guardReadOnly, isReadOnly } from '@/lib/ops/read-only';
import { parseRetryAfter, pollPause, type PollOutcome } from '@/lib/zalo/poll-backoff';
import { demGui, ghi429, laHetThang, loadHanMuc } from '@/lib/zalo/han-muc';
import { loadTat } from '@/lib/zalo/tat-bot';

export async function webhookSecret(token: string) {
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', bytes.encode(token), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes.encode('zalo-webhook-v1'))), b => b.toString(16).padStart(2, '0')).join('');
}
/** Zalo từ chối: giữ mã HTTP và mô tả để biết hết hạn mức tháng hay lỗi khác. */
class ZaloTuChoi extends Error {
  constructor(message: string, readonly http: number, readonly moTa: string) { super(message); }
}
async function call(token: string, method: string, body: unknown, timeoutMs = 10000) {
  guardReadOnly('gọi Zalo');
  const response = await fetch(`https://bot-api.zaloplatforms.com/bot${token}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs),
  });
  const result = await response.json().catch(() => ({})) as { ok?: boolean; result?: unknown; error_code?: number; description?: string };
  // Lý do từ chối (mã HTTP, mã lỗi, mô tả của Zalo) để ghi log; không có khoá bot trong đó.
  // Zalo có khi trả HTTP 200 kèm error_code 429: coi như 429.
  if (!response.ok || result.ok !== true) throw new ZaloTuChoi(`Zalo từ chối ${method}: HTTP ${response.status}${result.error_code != null ? ` mã ${result.error_code}` : ''}${result.description ? ` ${String(result.description).slice(0, 200)}` : ''}`,
    Number(result.error_code) === 429 ? 429 : response.status, String(result.description ?? ''));
  return result;
}
export async function sendZalo(token: string | undefined, chatId: string, text: string, db: D1Database = env.DB, now = Date.now()) {
  if (env.DEMO_MODE === '1') {
    const row = await db.prepare("SELECT value FROM app_settings WHERE key='demo_zalo_outbox'").first<{ value: string }>();
    const outbox = row ? JSON.parse(row.value) as unknown[] : [];
    const contact = await db.prepare('SELECT name FROM zalo_contacts WHERE chat_id=? AND active=1').bind(chatId).first<{ name: string }>();
    outbox.push({ to: chatId, name: contact?.name ?? '', text: text.slice(0, 2000), at: new Date(now).toISOString() });
    await db.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('demo_zalo_outbox',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(JSON.stringify(outbox.slice(-100)), new Date(now).toISOString()).run();
    return { ok: true };
  }
  if (!token?.trim()) return { skipped: true };
  // Bot đang tắt (lib/zalo/tat-bot.ts): không gọi Zalo, kể cả trả lời.
  if (await loadTat(db)) return { ok: false, tat: true };
  // Zalo đã báo hết hạn mức tháng: không gọi nữa tới tháng sau (lib/zalo/han-muc.ts).
  if ((await loadHanMuc(db, now)).until) return { ok: false, hetHanMuc: true };
  try {
    const out = await call(token.trim(), 'sendMessage', { chat_id: chatId, text: text.slice(0, 2000) });
    await demGui(db, now);
    return out;
  } catch (e) {
    console.error('zalo send failed');
    if (e instanceof ZaloTuChoi && laHetThang(e.http, e.moTa)) await ghi429(db, now, e.moTa);
    return { ok: false };
  }
}
/** Chờ trước khi gửi ảnh lại (test đặt 0). */
export const photoRetry = { ms: 20000 };
/** Gửi ảnh (Zalo tự tải từ photoUrl công khai) kèm chữ. Trả false khi Zalo từ chối để nơi gọi gửi bản chữ thay. */
export async function sendZaloPhoto(token: string | undefined, chatId: string, photoUrl: string, caption: string, db: D1Database = env.DB, now = Date.now()) {
  if (env.DEMO_MODE === '1') { await sendZalo(token, chatId, `[Ảnh] ${photoUrl}\n${caption}`, db, now); return true; }
  if (!token?.trim()) return false;
  if (await loadTat(db)) return false;
  // Hết hạn mức tháng, hoặc vừa bị báo gửi quá nhanh: không gọi Zalo, nơi gọi giữ ảnh trong hàng chờ như cũ.
  const q = await loadHanMuc(db, now);
  if (q.until || q.slow) return false;
  // 17/11/2026: 12h và 17h ảnh không tới (web bận, Zalo tải ảnh quá lâu). Vẽ sẵn ảnh trước (đường ảnh giữ ảnh đã vẽ 30 phút),
  // gửi; lỗi thì ghi lý do, chờ 20 giây gửi lại 1 lần; vẫn lỗi thì trả false: báo cáo sếp vào hàng chờ ảnh (lib/zalo/photo-wait.ts), leader nhận bản chữ.
  // Đường ảnh trên tên miền cũ trả 307 sang posmegatech.com; Zalo có thể không đi theo chuyển hướng (từ 22h 16/11/2026 mọi ảnh đều hỏng).
  // Tự tải ảnh trước: vừa vẽ sẵn, vừa lấy đường cuối cùng sau chuyển hướng để đưa Zalo đúng đường trả thẳng ảnh PNG.
  let url = photoUrl;
  try {
    const r = await fetch(photoUrl, { signal: AbortSignal.timeout(90000) });
    await r.arrayBuffer();
    if (r.ok && (r.headers.get('content-type') ?? '').startsWith('image/') && r.url.startsWith('https://')) url = r.url;
    else console.error(`zalo photo warm: HTTP ${r.status} ${r.headers.get('content-type') ?? ''}`);
    // 5xx (vd 530 khi đường hầm Cloudflare chết, 20/11/2026): Zalo cũng không tải được ảnh, khỏi gửi; nơi gọi giữ ảnh chờ gửi lại.
    if (r.status >= 500) return false;
  } catch (e) { console.error('zalo photo warm failed', e instanceof Error ? e.message : e); }
  for (let attempt = 1; attempt <= 2; attempt++) {
    try { await call(token.trim(), 'sendPhoto', { chat_id: chatId, photo: url, caption: caption.slice(0, 2000) }, 30000); await demGui(db, now); return true; }
    catch (e) {
      console.error(`zalo photo failed (lần ${attempt}): ${e instanceof Error ? e.message : String(e)}`);
      // 429: gửi lại ngay chỉ làm Zalo chặn lâu hơn (17/12/2026: 91 lần thử lại trong ngày).
      if (e instanceof ZaloTuChoi && e.http === 429) { await ghi429(db, now, e.moTa); return false; }
      if (attempt === 1) await new Promise((r) => setTimeout(r, photoRetry.ms));
    }
  }
  return false;
}
export async function setWebhook(token: string | undefined, url: string) {
  if (env.DEMO_MODE === '1' || !token?.trim()) return { skipped: true };
  try { return await call(token.trim(), 'setWebhook', { url, secret_token: await webhookSecret(token.trim()) }); }
  catch { console.error('zalo webhook setup failed'); return { ok: false }; }
}
/** Chuyển sang nhận tin bằng getUpdates: Zalo không gọi được webhook vào *.workers.dev, còn .io.vn hay lỗi DNSSEC. */
export async function deleteWebhook(token: string | undefined) {
  if (env.DEMO_MODE === '1' || !token?.trim()) return { skipped: true };
  try { return await call(token.trim(), 'deleteWebhook', {}); }
  catch { console.error('zalo webhook delete failed'); return { ok: false }; }
}
type ZaloRaw = { ok?: boolean; result?: unknown; error_code?: unknown; description?: unknown };
async function raw(token: string, method: string, body: unknown, timeoutMs = 10000): Promise<{ http: number; body: ZaloRaw | string; retryAfter?: number }> {
  if (isReadOnly()) return { http: 0, body: 'bản chỉ xem: không gọi Zalo' };
  try {
    const response = await fetch(`https://bot-api.zaloplatforms.com/bot${token}/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text(), retryAfter = parseRetryAfter(response.headers.get('retry-after'));
    try { return { http: response.status, body: JSON.parse(text) as ZaloRaw, retryAfter }; } catch { return { http: response.status, body: text.replace(/\s+/g, ' ').trim().slice(0, 200), retryAfter }; }
  } catch (error) { return { http: 0, body: error instanceof Error ? error.message.slice(0, 200) : 'lỗi mạng' }; }
}
function brief(r: { http: number; body: ZaloRaw | string }) {
  // 429 của Zalo trả trang HTML nhiều dòng: chỉ giữ đầu trang trên một dòng.
  if (typeof r.body === 'string') return `HTTP ${r.http}: ${r.body.slice(0, r.http === 429 ? 40 : 200)}`;
  const b = r.body, res = b.result;
  const shape = Array.isArray(res) ? `mảng ${res.length} tin` : res && typeof res === 'object' ? `đối tượng {${Object.keys(res).join(',')}}` : String(res);
  return `HTTP ${r.http} ok=${String(b.ok)}${b.error_code !== undefined ? ` mã=${String(b.error_code)}` : ''}${b.description ? ` (${String(b.description).slice(0, 120)})` : ''} · ${shape}`;
}
export type ZaloPollStats = {
  calls: number; got: number; handled: number; webhook: string; last: string; err: string; shape: string;
  /** Số lần Zalo trả 408 / không có tin, số lần 429 trong lượt. */
  n408?: number; n429?: number;
  /** Mức chờ 429 (ms) và mốc được hỏi lại (ms); nạp từ lượt trước, lượt này ghi lại để lượt sau nối tiếp. */
  rate?: number; until?: number;
};
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
/** Một dòng log cho mỗi tin nhận: giờ VN, loại tin, mã người gửi rút gọn (không nội dung, không mã bot). */
function logIncoming(item: unknown) {
  const o = item && typeof item === 'object' ? item as { event_name?: unknown; message?: { from?: { id?: unknown }; chat?: { id?: unknown } } } : {};
  const raw = o.message?.from?.id ?? o.message?.chat?.id;
  const who = typeof raw === 'string' ? raw : typeof raw === 'number' ? String(raw) : '';
  const at = new Date(Date.now() + 7 * 3600000).toISOString().slice(11, 19);
  console.log(`zalo nhận tin: ${at} ${typeof o.event_name === 'string' ? o.event_name.slice(0, 40) : 'không rõ loại'} từ ${who ? `…${who.slice(-4)}` : '?'}`);
}
/** Mỗi phút cron gọi getUpdates (long polling) tới khi hết quỹ giờ; mỗi tin đưa vào handle dạng { result: tin }.
 *  Chỉ gỡ webhook khi Zalo báo còn webhook (gỡ mỗi lượt có thể làm rơi tin đang chờ giữa hai lượt),
 *  Zalo KHÔNG giữ tin: tin đến lúc không có lượt getUpdates nào đang chờ là mất, nên lượt cron hỏi liền tay tới hết quỹ giờ
 *  (mặc định dài hơn một phút một chút để nối với lượt sau). Hết giờ chờ thì hỏi tiếp ngay; 408 / không có tin thì nghỉ 1,5 giây;
 *  429 thì nghỉ tăng dần 5-10-20-40 giây, trần 60 giây (theo Retry-After nếu có), mức chờ nối qua lượt cron (stats.rate/until);
 *  lỗi mạng/tạm thời khác nghỉ 2 giây; chỉ dừng khi Zalo báo sai mã bot (401/403/404). Nhịp nghỉ: lib/zalo/poll-backoff.ts.
 *  onRate: gọi khi vừa gặp 429 để lưu mức chờ ngay (lượt cron sau chạy chồng vài giây cũng biết mà chờ). */
export async function pollZaloUpdates(token: string | undefined, handle: (update: unknown) => Promise<void>, budgetMs = 64000, waitSec = 20, stats: ZaloPollStats = { calls: 0, got: 0, handled: 0, webhook: '', last: '', err: '', shape: '' }, onRate?: (stats: ZaloPollStats) => Promise<void>) {
  if (env.DEMO_MODE === '1' || !token?.trim()) return 0;
  const t = token.trim(), end = Date.now() + budgetMs;
  stats.n408 ??= 0; stats.n429 ??= 0; stats.rate ??= 0; stats.until ??= 0;
  // Lượt trước đang bị 429 và chưa tới giờ hỏi lại: chờ tiếp (trong quỹ giờ) rồi mới hỏi.
  const resumeAt = stats.until ?? 0;
  if (resumeAt > Date.now()) await sleep(Math.min(resumeAt - Date.now(), Math.max(0, end - Date.now())));
  if (end - Date.now() < 2000) return stats.handled;
  const info = await raw(t, 'getWebhookInfo', {});
  const hookUrl = typeof info.body === 'object' && info.body.result && typeof info.body.result === 'object' ? (info.body.result as { url?: unknown }).url : '';
  stats.webhook = typeof hookUrl === 'string' && hookUrl ? 'còn webhook, đã gỡ' : 'không có webhook';
  if (typeof hookUrl === 'string' && hookUrl) {
    const del = await raw(t, 'deleteWebhook', {});
    if (typeof del.body !== 'object' || del.body.ok !== true) { stats.webhook = `gỡ webhook lỗi: ${brief(del)}`; console.log('zalo poll: deleteWebhook', brief(del)); }
  }
  for (let left = end - Date.now(); left >= 2000; left = end - Date.now()) {
    const started = Date.now(), wait = Math.max(1, Math.min(waitSec, Math.floor(left / 1000) - 1));
    const r = await raw(t, 'getUpdates', { timeout: String(wait) }, (wait + 5) * 1000);
    stats.calls++;
    stats.last = brief(r);
    if (typeof r.body !== 'object' || r.body.ok !== true) {
      const why = typeof r.body === 'object' ? String(r.body.description ?? '') : r.body;
      const code = typeof r.body === 'object' ? Number(r.body.error_code) : NaN;
      const outcome: PollOutcome = r.http === 429 || code === 429 ? 'rate'
        : r.http !== 0 && (r.http === 408 || code === 408 || /timeout|time out|no update/i.test(why)) ? 'empty' : 'error';
      if (outcome === 'error' && ([401, 403, 404].includes(r.http) || [401, 403, 404].includes(code))) { console.log('zalo poll: getUpdates', stats.last); return stats.handled; }
      const next = pollPause(outcome, stats.rate ?? 0, r.retryAfter);
      stats.rate = next.level;
      if (outcome === 'empty') stats.n408 = (stats.n408 ?? 0) + 1;
      else if (outcome === 'rate') {
        stats.n429 = (stats.n429 ?? 0) + 1;
        stats.until = Date.now() + next.pauseMs;
        // Một dòng ngắn mỗi lần 429 (đã giãn ít nhất 5 giây), không in trang HTML.
        console.log(`zalo poll: getUpdates HTTP 429, nghỉ ${Math.round(next.pauseMs / 1000)} giây${r.retryAfter != null ? ` (Retry-After ${r.retryAfter})` : ''}`);
        await onRate?.(stats).catch(() => console.error('zalo poll: lưu mức chờ lỗi'));
      } else console.log('zalo poll: getUpdates', stats.last);
      await sleep(Math.min(next.pauseMs, Math.max(0, end - Date.now())));
      continue;
    }
    stats.rate = pollPause('ok', stats.rate ?? 0).level;
    stats.until = 0;
    const res = r.body.result;
    const items = Array.isArray(res) ? res : res && typeof res === 'object' ? [res] : [];
    stats.got += items.length;
    for (const item of items) {
      const m = item && typeof item === 'object' ? (item as { message?: unknown }).message : undefined;
      stats.shape = `tin {${item && typeof item === 'object' ? Object.keys(item).join(',') : typeof item}}${m && typeof m === 'object' ? ` message {${Object.keys(m).join(',')}}` : ''}`;
      logIncoming(item);
      try { await handle({ result: item }); stats.handled++; }
      catch (error) { stats.err = error instanceof Error ? error.message.slice(0, 120) : 'lỗi xử lý'; console.error('zalo update failed'); }
    }
    if (!items.length && Date.now() - started < 1000) await sleep(1000);
  }
  return stats.handled;
}
/** Nút "Bật nhận tin Zalo": gỡ webhook, xem webhook còn không, thử lấy tin một lần; trả về tóm tắt để biết Zalo trả gì (không có token trong kết quả). */
export async function zaloDiagnose(token: string | undefined, handle: (update: unknown) => Promise<void>, db?: D1Database) {
  if (env.DEMO_MODE === '1' || !token?.trim()) return { skipped: true };
  const t = token.trim();
  const del = await raw(t, 'deleteWebhook', {});
  const info = await raw(t, 'getWebhookInfo', {});
  const poll = await raw(t, 'getUpdates', { timeout: '3' }, 10000);
  let handled = 0;
  if (typeof poll.body === 'object' && poll.body.ok === true) {
    const res = poll.body.result;
    for (const item of Array.isArray(res) ? res : res && typeof res === 'object' ? [res] : []) { try { await handle({ result: item }); handled++; } catch { console.error('zalo update failed'); } }
  }
  const ok = typeof del.body === 'object' && del.body.ok === true;
  const steps = [`Gỡ webhook: ${brief(del)}`, `Webhook hiện tại: ${brief(info)}`, `Lấy tin thử: ${brief(poll)}`, `Đã xử lý ${handled} tin`];
  const auto = db ? await db.prepare("SELECT value FROM app_settings WHERE key='zalo_poll_v1'").first<{ value: string }>().catch(() => null) : null;
  steps.push(`Tự lấy tin mỗi phút: ${auto?.value ?? 'chưa chạy lượt nào'}`);
  return { ok, steps };
}
/** Một lượt xử lý gửi tối đa 30 tin, cách nhau ít nhất 300 ms. */
export function createZaloSender(db: D1Database, now = Date.now()) {
  let count = 0;
  let tail = Promise.resolve();
  return (chatId: string, text: string) => {
    if (count >= 30) return Promise.resolve();
    const index = count++;
    const job = tail.then(async () => {
      if (index) await new Promise(resolve => setTimeout(resolve, 300));
      await sendZalo(env.ZALO_BOT_TOKEN, chatId, text, db, now);
    });
    tail = job.catch(() => { console.error('zalo outbox failed'); });
    return tail;
  };
}
