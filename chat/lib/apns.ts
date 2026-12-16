// Thông báo màn khoá qua APNs (plan 2026-12-12-nhan-tin-trong-app, C8): HTTP/2 + JWT ES256 từ khoá .p8, không gói npm.
// Khoá đọc từ file (APNS_KEY_FILE, trong C:\thp\bi-mat), không nằm trong code. Hai bản app: bản chính và bản thử "M Test" (topic khác nhau),
// mỗi thiết bị ghi env (prod / sandbox) để gửi đúng máy chủ Apple.
import { createPrivateKey, sign } from 'node:crypto';
import { connect, constants, type ClientHttp2Session } from 'node:http2';

export type ApnsConfig = { keyPem: string; keyId: string; teamId: string; hosts?: { prod: string; sandbox: string }; insecure?: boolean };
export type ApnsDevice = { token: string; env: string; topic: string };
export type ApnsResult = { status: number; reason?: string; dead: boolean };

const b64url = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** JWT nhà cung cấp: ES256, chữ ký dạng r||s (ieee-p1363), sống tối đa 1 giờ (Apple), làm lại sau 50 phút. */
export function apnsJwt(cfg: Pick<ApnsConfig, 'keyPem' | 'keyId' | 'teamId'>, nowSec: number) {
  const head = b64url(Buffer.from(JSON.stringify({ alg: 'ES256', kid: cfg.keyId })));
  const body = b64url(Buffer.from(JSON.stringify({ iss: cfg.teamId, iat: nowSec })));
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key: createPrivateKey(cfg.keyPem), dsaEncoding: 'ieee-p1363' });
  return `${head}.${body}.${b64url(sig)}`;
}

/** Nội dung thông báo: tiêu đề = tên phòng (1-1: tên người gửi; thẻ ZBS S6.3: tiêu đề thẻ), thân = 1–2 dòng số chính, KHÔNG chứa SĐT hay tên khách. */
export function apnsPayload(input: { roomName: string; direct: boolean; fromName: string; text?: string; fileKind?: 'anh' | 'tep'; badge: number; roomId: string; msgId: string; summary?: string; titleOverride?: string }) {
  // summary: dòng ngắn thay nội dung (tin Hệ thống / thẻ ZBS S6.3, vd "Đơn chuyển đi: 102 đơn · DS: 238,4 tr").
  const what = input.summary ? input.summary.slice(0, 180) : input.text ? input.text.slice(0, 180) : input.fileKind === 'anh' ? 'đã gửi 1 ảnh' : 'đã gửi 1 tệp';
  const body = input.titleOverride ? what : input.direct ? what : `${input.fromName}: ${what}`;
  const title = input.titleOverride ? input.titleOverride.slice(0, 100) : input.direct ? input.fromName : input.roomName;
  return { aps: { alert: { title, body }, badge: input.badge, sound: 'default', 'thread-id': input.roomId, 'mutable-content': 1 }, roomId: input.roomId, msgId: input.msgId };
}

/** Ngày 1/1/2001 (mốc của Date trong Swift): ContentState.updatedAt giải mã mặc định theo số giây từ mốc này. */
const SWIFT_EPOCH_SEC = 978_307_200;

export type IslandState = {
  mode: 'revenue' | 'shift' | 'alert' | 'chat'; headlineValue: string; compactValue: string; deltaText: string;
  primaryProgress: number; primaryLabel: string; secondaryProgress: number; isWarning: boolean;
  saleText: string; cskhText: string; mktText: string; alertTitle?: string | null; alertDetail?: string | null;
};

/** Che tiền khi máy đang "Ẩn số tiền" (giống app): số to thành •••, bỏ so cùng giờ. Tỷ lệ chốt, ROAS vẫn hiện. */
export function maskIsland(s: IslandState): IslandState {
  return { ...s, headlineValue: '•••\u00A0tr\u00A0₫', compactValue: '•••', deltaText: '' };
}

/** Thân push liveactivity (Dynamic Island / màn khoá). event 'end' gỡ đảo. Hết hạn số sau 30 phút (stale-date). */
export function apnsIslandPayload(state: IslandState, nowMs: number, event: 'update' | 'end' = 'update') {
  const now = Math.floor(nowMs / 1000);
  const contentState = { ...state, alertTitle: state.alertTitle ?? undefined, alertDetail: state.alertDetail ?? undefined, updatedAt: now - SWIFT_EPOCH_SEC };
  const aps: Record<string, unknown> = { timestamp: now, event, 'content-state': contentState, 'stale-date': now + 30 * 60 };
  if (event === 'end') aps['dismissal-date'] = now;
  return { aps };
}

export class Apns {
  private jwt = { value: '', at: 0 };
  private sessions = new Map<string, ClientHttp2Session>();
  constructor(private cfg: ApnsConfig, private clock: () => number = Date.now) {}
  private token() {
    const now = Math.floor(this.clock() / 1000);
    if (!this.jwt.value || now - this.jwt.at > 50 * 60) this.jwt = { value: apnsJwt(this.cfg, now), at: now };
    return this.jwt.value;
  }
  private session(host: string) {
    const have = this.sessions.get(host);
    if (have && !have.closed && !have.destroyed) return have;
    const s = connect(host, this.cfg.insecure ? { rejectUnauthorized: false } : {});
    s.on('error', () => s.destroy());
    s.on('close', () => { if (this.sessions.get(host) === s) this.sessions.delete(host); });
    s.unref();
    this.sessions.set(host, s);
    return s;
  }
  /** pushType 'liveactivity': cập nhật Dynamic Island, topic = bundle + ".push-type.liveactivity" (Apple). */
  send(device: ApnsDevice, payload: unknown, pushType: 'alert' | 'liveactivity' = 'alert'): Promise<ApnsResult> {
    const topic = pushType === 'liveactivity' ? `${device.topic}.push-type.liveactivity` : device.topic;
    const hosts = this.cfg.hosts ?? { prod: 'https://api.push.apple.com', sandbox: 'https://api.sandbox.push.apple.com' };
    const host = device.env === 'sandbox' ? hosts.sandbox : hosts.prod;
    return new Promise((resolve) => {
      let req;
      try {
        req = this.session(host).request({
          [constants.HTTP2_HEADER_METHOD]: 'POST', [constants.HTTP2_HEADER_PATH]: `/3/device/${device.token}`,
          authorization: `bearer ${this.token()}`, 'apns-topic': topic, 'apns-push-type': pushType, 'apns-priority': '10', 'content-type': 'application/json',
        });
      } catch { resolve({ status: 0, dead: false }); return; }
      let status = 0, text = '';
      req.setTimeout(10000, () => req.close());
      req.on('response', (h) => { status = Number(h[constants.HTTP2_HEADER_STATUS]); });
      req.on('data', (c: Buffer) => { text += c.toString(); });
      req.on('error', () => resolve({ status: 0, dead: false }));
      req.on('close', () => {
        let reason: string | undefined;
        try { reason = (JSON.parse(text) as { reason?: string }).reason; } catch { /* rỗng khi 200 */ }
        resolve({ status, reason, dead: status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered' || reason === 'DeviceTokenNotForTopic' });
      });
      req.end(JSON.stringify(payload));
    });
  }
  close() { for (const s of this.sessions.values()) s.close(); this.sessions.clear(); }
}
