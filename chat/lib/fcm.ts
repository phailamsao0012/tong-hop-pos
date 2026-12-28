// Thông báo cho máy Android qua Firebase Cloud Messaging HTTP v1 (28/12/2026, plan android-du-nhu-iphone): JWT RS256 từ khoá tài khoản dịch vụ, không gói npm.
// Khoá đọc từ file (FCM_KEY_FILE, trong C:\thp\bi-mat), không nằm trong code. Chưa có khoá thì chat vẫn chạy, chỉ máy Android không có thông báo.
import { createPrivateKey, sign, type KeyObject } from 'node:crypto';
import type { apnsPayload } from './apns';

export type FcmConfig = { projectId: string; email: string; key: KeyObject };
export type FcmResult = { status: number; reason?: string; dead: boolean };
const TOKEN_URL = 'https://oauth2.googleapis.com/token', SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
/** Kênh thông báo app phải tạo sẵn; app chưa tạo thì Android dùng kênh mặc định của Firebase. */
export const FCM_KENH = 'tin-nhan';
const b64url = (s: string | Buffer) => Buffer.from(s).toString('base64url');

/** Đọc tệp JSON của tài khoản dịch vụ. Lỗi thì báo thiếu gì, KHÔNG kèm nội dung tệp. */
export function docKhoaFcm(chu: string): FcmConfig {
  let v: { project_id?: unknown; client_email?: unknown; private_key?: unknown } | null = null;
  try { v = JSON.parse(chu.replace(/^\uFEFF/, '')); } catch { /* báo bên dưới */ }
  if (!v || typeof v.project_id !== 'string' || !/^[a-z0-9-]{4,40}$/.test(v.project_id) || typeof v.client_email !== 'string' || typeof v.private_key !== 'string') throw new Error('tệp khoá FCM không đúng dạng tài khoản dịch vụ');
  try { return { projectId: v.project_id, email: v.client_email, key: createPrivateKey(v.private_key) }; } catch { throw new Error('khoá riêng trong tệp FCM không đọc được'); }
}

/** Cùng tiêu đề và thân với iPhone (apnsPayload đã bỏ SĐT, tên khách). data là chuỗi để app mở đúng phòng, đúng tin. */
export function fcmMessage(token: string, p: ReturnType<typeof apnsPayload>) {
  return { message: {
    token, notification: p.aps.alert, data: { roomId: p.roomId, msgId: p.msgId },
    android: { priority: 'HIGH', ttl: '86400s', notification: { channel_id: FCM_KENH, sound: 'default', tag: p.msgId, notification_count: p.aps.badge } },
  } };
}

export class Fcm {
  private phep = { value: '', until: 0 };
  private dangXin: Promise<string> | null = null;
  constructor(private cfg: FcmConfig, private opt: { clock?: () => number; fetcher?: typeof fetch } = {}) {}
  private now() { return (this.opt.clock ?? Date.now)(); }
  private goi(url: string, init: RequestInit) { return (this.opt.fetcher ?? fetch)(url, { ...init, method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000) }); }
  /** Phép gửi sống khoảng 1 giờ; làm lại trước khi hết hạn 5 phút, nhiều tin cùng lúc chỉ xin một lần. */
  private xinPhep(): Promise<string> {
    if (this.phep.value && this.now() < this.phep.until) return Promise.resolve(this.phep.value);
    this.dangXin ??= (async () => {
      const iat = Math.floor(this.now() / 1000), than = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify({ iss: this.cfg.email, scope: SCOPE, aud: TOKEN_URL, iat, exp: iat + 3600 }))}`;
      const r = await this.goi(TOKEN_URL, { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${than}.${b64url(sign('sha256', Buffer.from(than), this.cfg.key))}` }).toString() });
      const j = await r.json().catch(() => null) as { access_token?: unknown; expires_in?: unknown } | null;
      if (!r.ok || typeof j?.access_token !== 'string') throw new Error(`Google không cấp phép gửi (${r.status})`);
      this.phep = { value: j.access_token, until: this.now() + Math.max(0, Number(j.expires_in) || 3600) * 1000 - 300_000 };
      return j.access_token;
    })().finally(() => { this.dangXin = null; });
    return this.dangXin;
  }
  /** Không bao giờ ném lỗi: một máy hỏng không được chặn máy khác. dead = mã máy đã gỡ app, bỏ khỏi danh sách. */
  async send(token: string, p: ReturnType<typeof apnsPayload>): Promise<FcmResult> {
    try {
      for (let lan = 0; ; lan++) {
        const phep = await this.xinPhep();
        const r = await this.goi(`https://fcm.googleapis.com/v1/projects/${this.cfg.projectId}/messages:send`, { headers: { authorization: `Bearer ${phep}`, 'content-type': 'application/json' }, body: JSON.stringify(fcmMessage(token, p)) });
        if (r.ok) { await r.body?.cancel(); return { status: r.status, dead: false }; }
        const j = await r.json().catch(() => null) as { error?: { status?: string; details?: { errorCode?: string }[] } } | null;
        // Phép bị thu hồi giữa chừng: xin lại đúng một lần.
        if (r.status === 401 && lan === 0) { if (this.phep.value === phep) this.phep = { value: '', until: 0 }; continue; }
        const reason = j?.error?.details?.find((d) => d.errorCode)?.errorCode ?? j?.error?.status;
        return { status: r.status, reason, dead: reason === 'UNREGISTERED' || reason === 'SENDER_ID_MISMATCH' };
      }
    } catch (e) { return { status: 0, reason: e instanceof Error ? e.message : 'lỗi mạng', dead: false }; }
  }
}
