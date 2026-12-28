// Máy chủ nhắn tin (plan 2026-12-12-nhan-tin-trong-app, C4–C10): REST mục 6 + sự kiện WebSocket mục 7 + đường nội bộ cho web tổng.
// Chạy riêng một tiến trình Node (chat/server.ts), DB SQLite riêng, tệp ở thư mục riêng; không chạm DB web tổng.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, readdir, rm, stat, statfs, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { CHAT_SECRET_HEADER, CHAT_TICKET_TTL_MS, chatSecretMatches, verifyChatTicket, type ChatTicket } from '../lib/chat/ve';
import type { Fcm } from './lib/fcm';
import { Apns, apnsIslandPayload, apnsPayload, maskIsland, type IslandState } from './lib/apns';
import { checkLinks, checkZbsPayloadLinks, fileProblem, verdictFromScores, type ImageScanner, type Thresholds } from './lib/kiem-duyet';
import { BOTS, isBotId } from '../lib/chat/bot';
import { ChatError, Kho, RULES_VERSION, SYSTEM_UID, isAuto, isVisual, newId, type FileRow, type Message, type TeamInput, type ZbsCardPayload } from './lib/kho';
import { boundaryOf, cleanFileName, parseMultipart } from './lib/multipart';
import { attachWs, type WsConn } from './ws';

export const MAX_FILE = 50 * 1024 * 1024;
export const MAX_IMAGE = 5 * 1024 * 1024;
const MAX_THUMB = 512 * 1024;
const MAX_JSON = 64 * 1024;
const RATE = { count: 30, ms: 10_000 };
const IMAGE_MIME = ['image/jpeg', 'image/png', 'image/heic', 'image/webp', 'image/gif'];

export type ChatConfig = {
  dbFile: string;
  filesDir: string;
  backupDir?: string;
  secret: string;
  /** Web tổng trên cùng PC, để kéo danh bạ (mặc định http://127.0.0.1:8787). */
  webUrl?: string;
  apns?: Apns | null;
  /** Thông báo cho máy Android; null = chưa có khoá, máy Android chỉ nhận tin khi mở app. */
  fcm?: Fcm | null;
  clock?: () => number;
  /** Giờ (UTC) của các việc định kỳ; test tắt hẹn giờ bằng false. */
  timers?: boolean;
  pingMs?: number;
  minFreeBytes?: number;
  /** Máy quét ảnh trên PC (mục 9a); null = chưa chạy → mọi ảnh vào hàng chờ kiểm. */
  scanner?: ImageScanner | null;
  thresholds?: Thresholds;
  /** Trang quen thêm (CHAT_LINK_ALLOW) và khoá Google Safe Browsing (SAFE_BROWSING_API_KEY, chưa có thì bỏ bước). */
  linkAllow?: string[];
  safeBrowsingKey?: string;
  /** Hàm fetch tuỳ chọn để kiểm thử đường báo nhật ký thẻ sang web tổng mà không cần mở cổng thật. */
  webFetcher?: typeof fetch;
  /** Hàm fetch tuỳ chọn cho Google Safe Browsing trong test. */
  linkFetcher?: typeof fetch;
};
type Conn = WsConn<ChatTicket>;

const json = (res: ServerResponse, status: number, body: unknown) => {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(text), 'Cache-Control': 'no-store' });
  res.end(text);
};
function readBody(req: IncomingMessage, max: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length'] ?? 0);
    if (declared > max) { reject(new ChatError(413, 'Tệp quá lớn.')); req.resume(); return; }
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > max) { reject(new ChatError(413, 'Tệp quá lớn.')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const buf = await readBody(req, MAX_JSON);
  if (!buf.length) return {};
  try { const v: unknown = JSON.parse(buf.toString('utf8')); return v && typeof v === 'object' ? v as Record<string, unknown> : {}; }
  catch { throw new ChatError(400, 'JSON không hợp lệ.'); }
}
/** Trường chữ trong JSON app gửi; khác kiểu chữ coi như rỗng. */
const txt = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const initials = (name: string) => name.trim().split(/\s+/).slice(-2).map((w) => w[0] ?? '').join('').toUpperCase();
const vnDay = (ms: number) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** Rộng × cao trong khối IHDR của PNG (để app giữ đúng tỉ lệ khung ảnh). */
const pngSize = (png: Buffer) => (png.length >= 24 && png.toString('latin1', 12, 16) === 'IHDR' ? { w: png.readUInt32BE(16), h: png.readUInt32BE(20) } : null);

export function createChatApp(cfg: ChatConfig) {
  const clock = cfg.clock ?? Date.now;
  const db = new DatabaseSync(cfg.dbFile);
  const kho = new Kho(db, clock);
  const conns = new Map<string, Set<Conn>>();
  const revokedAt = new Map<string, number>();
  const sendLog = new Map<string, number[]>();
  const touched = new Map<string, string>();
  const webUrl = (cfg.webUrl ?? 'http://127.0.0.1:8787').replace(/\/+$/, '');
  const webFetch = cfg.webFetcher ?? fetch;
  let lastSync: { at: string; error?: string } | null = null;

  // ---------- vé ----------
  async function ticketOf(token: string | null | undefined): Promise<ChatTicket | null> {
    const t = await verifyChatTicket(cfg.secret, token, clock());
    if (!t || isAuto(t.uid)) return null;
    const rev = revokedAt.get(t.uid);
    if (rev && rev >= t.exp - CHAT_TICKET_TTL_MS) return null;
    const p = kho.person(t.uid);
    if (p?.deleted) return null;
    const sig = `${t.name}|${t.demo}`;
    if (touched.get(t.uid) !== sig || !p) { kho.touchPerson(t.uid, t.name, t.demo); touched.set(t.uid, sig); }
    return t;
  }

  // ---------- phát sự kiện ----------
  const online = (uid: string) => [...(conns.get(uid) ?? [])].filter((c) => c.open);
  function toUser(uid: string, ev: unknown, except?: Conn) { for (const c of online(uid)) if (c !== except) c.send(ev); }
  function toRoom(roomId: string, ev: unknown, opts: { except?: Conn; skipUid?: string } = {}) {
    for (const uid of kho.memberUids(roomId)) if (uid !== opts.skipUid) toUser(uid, ev, opts.except);
  }
  function roomChanged(roomId: string) { for (const uid of kho.memberUids(roomId)) if (online(uid).length) toUser(uid, { t: 'phong', room: kho.room(roomId, uid) }); }

  /** S6.3: Tóm tắt thẻ ZBS ra màn khoá: tiêu đề = tiêu đề thẻ, thân = 1–2 dòng số chính, TUYỆT ĐỐI bỏ dòng Khách / SĐT. */
  function zbsLockScreenInfo(p: ZbsCardPayload): { title: string; body: string } {
    if (p.pushSummary) return { title: p.title, body: p.pushSummary };
    const safeRows = p.rows.filter((r) => {
      if (r.sensitive) return false;
      const k = r.label.toLowerCase();
      if (k.includes('khách') || k.includes('điện thoại') || k.includes('sđt') || k.includes('liên hệ') || k.includes('ghi chú')) return false;
      if (/[•*]{2,}/.test(r.value)) return false;
      return true;
    });
    const body = safeRows.length
      ? safeRows.slice(0, 2).map((r) => `${r.label}: ${r.value}`).join(' · ')
      : 'Chạm để mở chi tiết thông báo trong ứng dụng.';
    return { title: p.title, body };
  }

  async function pushFor(message: Message, summary?: string) {
    if (!cfg.apns && !cfg.fcm) return;
    const roomId = message.roomId;
    const r = db.prepare('SELECT kind,name FROM rooms WHERE id=?').get(roomId) as { kind: string; name: string | null } | undefined;
    const fileKind = message.file ? (message.file.mime.startsWith('image/') ? 'anh' as const : 'tep' as const) : undefined;
    let titleOverride: string | undefined;
    let cardSummary = summary;
    if (message.kind === 'zbs' && message.payload && 'rows' in message.payload) {
      const z = zbsLockScreenInfo(message.payload);
      // Thẻ được chuyển tiếp: tiêu đề là người gửi, thân chỉ có tên báo cáo, không có số.
      if (message.payload.chuyenTu) cardSummary = `Chuyển tiếp: ${z.title}`;
      else { titleOverride = z.title; cardSummary = summary ?? z.body; }
    } else if (!summary && message.kind === 'khach') {
      // S6.3: Thông báo đẩy ngoài màn khoá KHÔNG được lộ tên khách hay SĐT khách.
      cardSummary = 'Đã gửi 1 thẻ khách hàng';
    } else if (!summary && message.kind === 'don' && message.payload && 'orderId' in message.payload) {
      cardSummary = `[Đơn] #${message.payload.orderId}`;
    }
    // Người đang nối vẫn nhận (anh 22/12/2026 "thông báo như Zalo"): iPhone tắt màn hình không báo rớt nối, máy chủ còn thấy
    // "đang nối" tới 60 giây, tin trong lúc đó từng mất thông báo. App tự ẩn khi đang mở đúng phòng (Push.swift willPresent).
    for (const uid of kho.memberUids(roomId)) {
      if (uid === message.from.uid || kho.muted(roomId, uid) || kho.blocked(uid).includes(message.from.uid)) continue;
      const devices = kho.devices(uid);
      if (!devices.length) continue;
      const payload = apnsPayload({ roomName: r?.name ?? 'Nhóm', direct: r?.kind === 'rieng', fromName: message.from.name, text: message.text, fileKind, badge: kho.unreadTotal(uid), roomId, msgId: message.id, summary: cardSummary, titleOverride });
      for (const d of devices) {
        const out = d.env === 'android' ? await cfg.fcm?.send(d.token, payload) : await cfg.apns?.send(d, payload);
        if (d.env === 'android' && out && out.status !== 200) console.error('chat fcm', out.status, out.reason ?? '');
        if (out?.dead) kho.dropDevice(d.token);
      }
    }
  }

  function islandState(v: unknown): IslandState {
    const o = v && typeof v === 'object' ? v as Record<string, unknown> : null;
    const str = (k: string, max = 60) => { const x = o?.[k]; if (typeof x !== 'string') throw new ChatError(400, `Thiếu ${k}.`); return x.slice(0, max); };
    const num = (k: string) => { const x = Number(o?.[k] ?? 0); return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0; };
    const mode = str('mode');
    if (!['revenue', 'shift', 'alert', 'chat'].includes(mode)) throw new ChatError(400, 'Chế độ đảo không hợp lệ.');
    const opt = (k: string) => (typeof o?.[k] === 'string' ? (o[k] as string).slice(0, 120) : null);
    return { mode: mode as IslandState['mode'], headlineValue: str('headlineValue'), compactValue: str('compactValue', 20), deltaText: str('deltaText', 20),
      primaryProgress: num('primaryProgress'), primaryLabel: str('primaryLabel', 30), secondaryProgress: num('secondaryProgress'), isWarning: o?.isWarning === true,
      saleText: str('saleText', 20), cskhText: str('cskhText', 20), mktText: str('mktText', 20), alertTitle: opt('alertTitle'), alertDetail: opt('alertDetail') };
  }
  async function islandPush(uid: string | undefined, state: IslandState, event: 'update' | 'end') {
    if (!cfg.apns) return { sent: 0, dead: 0, apns: false };
    let sent = 0, dead = 0;
    for (const a of kho.activities(uid)) {
      const out = await cfg.apns.send(a, apnsIslandPayload(a.hide ? maskIsland(state) : state, clock(), event), 'liveactivity');
      if (out.dead) { kho.dropActivity(a.token); dead++; } else if (out.status === 200) sent++;
    }
    return { sent, dead, apns: true };
  }

  function limited(uid: string) {
    const now = clock();
    const list = (sendLog.get(uid) ?? []).filter((t) => now - t < RATE.ms);
    if (list.length >= RATE.count) { sendLog.set(uid, list); return true; }
    list.push(now); sendLog.set(uid, list);
    return false;
  }
  async function reportCardSentAudit(message: Message) {
    if ((message.kind !== 'khach' && message.kind !== 'don') || !message.payload) return;
    await webFetch(`${webUrl}/api/chat-noi-bo/nhat-ky`, {
      method: 'POST',
      headers: { [CHAT_SECRET_HEADER]: cfg.secret, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uid: message.from.uid,
        name: message.from.name,
        roomId: message.roomId,
        kind: message.kind,
        payload: message.payload,
      }),
      signal: AbortSignal.timeout(5000),
    });
  }

  /** Gửi tin (REST hoặc WS). Trả tin đã lưu; phát 'tin' cho mọi kết nối trong phòng trừ kết nối gửi (nó nhận 'da-nhan'). */
  async function send(uid: string, roomId: string, body: Record<string, unknown>, from?: Conn) {
    const rawKind = typeof body.kind === 'string' ? body.kind.trim().toLowerCase() : body.kind;
    if (rawKind === 'zbs') {
      throw new ChatError(403, 'Chỉ hệ thống mới được gửi thẻ thông báo ZBS.');
    }
    if (typeof body.clientId === 'string' && limited(uid)) throw new ChatError(429, 'Gửi nhanh quá, chờ vài giây.');
    // Link (mục 9a): rút gọn / Google báo độc → chặn; link lạ → app cảnh báo vàng. Chữ không lọc.
    const check = typeof body.text === 'string'
      ? await checkLinks(body.text, { allow: cfg.linkAllow, safeBrowsingKey: cfg.safeBrowsingKey, fetcher: cfg.linkFetcher })
      : { links: [] };
    if (check.error) throw new ChatError(400, check.error);
    const { message, created } = kho.postMessage(roomId, uid, body, check.links, cfg.linkAllow);
    if (created) {
      // Ảnh bị chặn: chỉ người gửi (các máy khác của mình) thấy, không thông báo ai.
      if (message.moderation === 'chan') toUser(uid, { t: 'tin', message }, from);
      else {
        toRoom(roomId, { t: 'tin', message }, { except: from });
        void pushFor(message).catch((e) => console.error('chat apns', e));
        if (message.kind === 'khach' || message.kind === 'don') {
          void reportCardSentAudit(message).catch(() => null);
        }
      }
    }
    return message;
  }

  /** Chuyển tiếp thẻ báo cáo {msgId, clientId, muc?, text?}: muc = mã các mục muốn gửi (thiếu = cả thẻ); text = lời nhắn, gửi thành tin chữ ngay sau thẻ. */
  async function forward(uid: string, roomId: string, b: Record<string, unknown>) {
    if (limited(uid)) throw new ChatError(429, 'Gửi nhanh quá, chờ vài giây.');
    if (b.muc !== undefined && b.muc !== null && (!Array.isArray(b.muc) || b.muc.some((x) => typeof x !== 'string'))) throw new ChatError(400, 'Danh sách mục không hợp lệ.');
    const clientId = txt(b.clientId).trim();
    const { message, created } = kho.chuyenTiepThe(roomId, uid, txt(b.msgId), clientId, Array.isArray(b.muc) ? b.muc as string[] : null, cfg.linkAllow);
    if (created) {
      toRoom(roomId, { t: 'tin', message });
      void pushFor(message).catch((e) => console.error('chat apns', e));
    }
    const text = txt(b.text).trim();
    const loiNhan = text ? await send(uid, roomId, { text, ...(clientId ? { clientId: `${clientId}-loi`.slice(0, 64) } : {}) }) : undefined;
    return { message, ...(loiNhan ? { loiNhan } : {}) };
  }

  // ---------- tin Hệ thống (báo cáo vào app, anh 13/12/2026) ----------
  /** bot: gửi từ bot báo cáo nào (lib/chat/bot.ts); không có hoặc bot lạ → người "Hệ thống", để không mất tin.
   *  Web tổng gửi báo cáo cho một người: chữ và/hoặc ảnh PNG (base64). Ảnh không qua máy quét (nguồn tin cậy) nhưng vẫn giới hạn cỡ. */
  async function systemSend(b: Record<string, unknown>) {
    const uid = txt(b.uid).trim();
    if (!uid) throw new ChatError(400, 'Thiếu uid.');
    const text = txt(b.text).trim();
    const png = typeof b.png === 'string' && b.png ? Buffer.from(b.png, 'base64') : null;
    const hasZbs = b.zbs !== undefined && b.zbs !== null;
    if (!text && !png && !hasZbs) throw new ChatError(400, 'Tin trống.');
    if (png && png.length > MAX_IMAGE) throw new ChatError(413, 'Ảnh quá 5 MB.');
    if (png && !png.subarray(0, 8).equals(PNG_MAGIC)) throw new ChatError(400, 'Ảnh phải là PNG.');
    const textLinks = text
      ? await checkLinks(text, { allow: cfg.linkAllow, safeBrowsingKey: cfg.safeBrowsingKey, fetcher: cfg.linkFetcher })
      : { links: [] };
    if (textLinks.error) throw new ChatError(400, textLinks.error);
    if (hasZbs) {
      const zbsCheck = await checkZbsPayloadLinks(b.zbs, {
        allow: cfg.linkAllow,
        safeBrowsingKey: cfg.safeBrowsingKey,
        fetcher: cfg.linkFetcher,
      });
      if (zbsCheck.error) throw new ChatError(400, zbsCheck.error);
    }
    const from = isBotId(b.bot) ? BOTS[b.bot].uid : SYSTEM_UID;
    const roomId = kho.systemRoom(uid, from);
    let fileId: string | undefined;
    if (png) {
      fileId = newId('f', clock());
      const d = new Date(clock());
      const dir = join(cfg.filesDir, String(d.getUTCFullYear()), String(d.getUTCMonth() + 1).padStart(2, '0'));
      await mkdir(dir, { recursive: true });
      const path = join(dir, fileId);
      await writeFile(path, png);
      const name = cleanFileName(txt(b.fileName) || 'bao-cao.png');
      kho.addFile({ id: fileId, owner: from, kind: 'anh', name: name.toLowerCase().endsWith('.png') ? name : `${name}.png`, mime: 'image/png', size: png.length, path, thumbPath: null, width: pngSize(png)?.w, height: pngSize(png)?.h });
      kho.setScan(fileId, createHash('sha256').update(png).digest('hex'), 'ok', null);
    }
    const clientId = txt(b.clientId).trim().slice(0, 64) || newId('he', clock());
    const { message, created } = kho.postMessage(
      roomId,
      from,
      {
        clientId,
        text: text || undefined,
        fileId,
        ...(hasZbs ? { kind: 'zbs', payload: b.zbs } : {}),
      },
      textLinks.links,
      cfg.linkAllow,
    );
    if (created) {
      toRoom(roomId, { t: 'tin', message });
      roomChanged(roomId);
      const summary = txt(b.tomTat).trim().slice(0, 120) || undefined;
      void pushFor(message, summary).catch((e) => console.error('chat apns', e));
    }
    return { ok: true, roomId, msgId: message.id, created };
  }

  // ---------- máy quét ảnh: 1 ảnh một lúc (giới hạn 1 luồng quét trên PC) ----------
  let scanChain: Promise<unknown> = Promise.resolve();
  function scanOne(data: Buffer, mime: string) {
    const run = scanChain.then(() => cfg.scanner!.scan(data, mime), () => cfg.scanner!.scan(data, mime));
    scanChain = run.catch(() => null);
    return run;
  }
  let scannerSeen: { at: number; on: boolean } = { at: 0, on: false };
  async function scannerOn() {
    if (!cfg.scanner) return false;
    if (clock() - scannerSeen.at > 30_000) scannerSeen = { at: clock(), on: await cfg.scanner.status() };
    return scannerSeen.on;
  }
  /** Tin đổi (cho qua / chặn): gửi mỗi người bản tin theo góc nhìn của họ (tin bị chặn chỉ người gửi thấy nội dung). */
  function messageChanged(msgId: string, roomId: string) {
    for (const uid of kho.memberUids(roomId)) { const m = kho.message(msgId, uid); if (m) toUser(uid, { t: 'tin-doi', message: m }); }
    roomChanged(roomId);
  }
  async function purgeEvidence() {
    for (const f of kho.purgeEvidence()) { await rm(f.path, { force: true }); if (f.thumb_path) await rm(f.thumb_path, { force: true }); }
  }

  // ---------- đồng bộ danh bạ, team (C7) ----------
  async function syncFromWeb() {
    try {
      const res = await fetch(`${webUrl}/api/chat-noi-bo/danh-ba`, { headers: { [CHAT_SECRET_HEADER]: cfg.secret }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`web trả ${res.status}`);
      const data = await res.json() as { people?: { uid: string; name: string; title: string | null; team: string | null }[]; teams?: TeamInput[]; bots?: unknown };
      applyDirectory(data);
      lastSync = { at: new Date(clock()).toISOString() };
    } catch (e) { lastSync = { at: new Date(clock()).toISOString(), error: String(e instanceof Error ? e.message : e) }; }
    return lastSync;
  }
  function applyDirectory(data: { people?: { uid: string; name: string; title: string | null; team: string | null }[]; teams?: TeamInput[]; /** Tên, hình, màu bot (lib/chat/bot-cai-dat.ts). */ bots?: unknown }) {
    for (const id of kho.syncBots(data.bots)) for (const r of kho.roomIdsOf(BOTS[id].uid)) roomChanged(r);
    if (Array.isArray(data.people)) kho.syncPeople(data.people.filter((p) => p && typeof p.uid === 'string' && typeof p.name === 'string'));
    if (Array.isArray(data.teams)) {
      for (const ch of kho.syncTeams(data.teams)) {
        for (const uid of ch.removed) toUser(uid, { t: 'roi-phong', roomId: ch.roomId });
        roomChanged(ch.roomId);
      }
    }
  }

  // ---------- tệp (C5) ----------
  async function freeBytes() {
    try { const s = await statfs(cfg.filesDir); return s.bavail * s.bsize; } catch { return Number.MAX_SAFE_INTEGER; }
  }
  async function upload(req: IncomingMessage, uid: string) {
    if (await freeBytes() < (cfg.minFreeBytes ?? 2 * 1024 ** 3)) throw new ChatError(507, 'Ổ lưu tệp sắp đầy, báo quản trị.');
    const boundary = boundaryOf(req.headers['content-type']);
    if (!boundary) throw new ChatError(400, 'Cần multipart/form-data.');
    const body = await readBody(req, MAX_FILE + MAX_THUMB + 64 * 1024);
    const parts = parseMultipart(body, boundary);
    const file = parts.find((p) => p.name === 'file' && p.filename !== undefined);
    if (!file) throw new ChatError(400, 'Thiếu tệp.');
    const field = (n: string) => parts.find((p) => p.name === n && p.filename === undefined)?.data.toString('utf8').trim();
    const kind = field('kind') === 'anh' ? 'anh' as const : 'tep' as const;
    const mime = (file.contentType ?? 'application/octet-stream').slice(0, 100);
    if (file.data.length > MAX_FILE) throw new ChatError(413, 'Tệp quá 50 MB.');
    if (!file.data.length) throw new ChatError(400, 'Tệp rỗng.');
    if (kind === 'anh') {
      if (!IMAGE_MIME.includes(mime)) throw new ChatError(400, 'Ảnh phải là JPEG, PNG, HEIC, WebP hoặc GIF.');
      if (file.data.length > MAX_IMAGE) throw new ChatError(413, 'Ảnh quá 5 MB (app nén trước khi gửi).');
    }
    const name = cleanFileName(file.filename ?? 'tep');
    const problem = fileProblem(name, file.data);
    if (problem) throw new ChatError(400, problem);
    const visual = isVisual(mime);
    const thumb = visual ? parts.find((p) => p.name === 'thumb' && p.filename !== undefined) : undefined;
    if (thumb && thumb.data.length > MAX_THUMB) throw new ChatError(413, 'Ảnh nhỏ quá 512 KB.');
    // Kiểm duyệt ảnh / video (mục 9a): ảnh từng bị chặn (theo băm) → chặn ngay, kể cả chuyển tiếp; quét trên PC trước khi gửi đi.
    const sha256 = createHash('sha256').update(file.data).digest('hex');
    if (visual) {
      if (kho.imageLocked(uid)) throw new ChatError(403, 'Tài khoản đang bị khoá gửi ảnh, liên hệ quản trị.');
      if (kho.hashBlocked(sha256)) { kho.strike(uid); throw new ChatError(422, 'Ảnh bị chặn.'); }
    }
    const scanTarget = !visual ? null : mime.startsWith('image/') ? file.data : thumb?.data.length ? thumb.data : null;
    const scores = scanTarget && cfg.scanner ? await scanOne(scanTarget, mime.startsWith('image/') ? mime : 'image/jpeg') : null;
    const id = newId('f', clock());
    const d = new Date(clock());
    const dir = join(cfg.filesDir, String(d.getUTCFullYear()), String(d.getUTCMonth() + 1).padStart(2, '0'));
    await mkdir(dir, { recursive: true });
    const path = join(dir, id);
    await writeFile(path, file.data);
    let thumbPath: string | null = null;
    if (thumb?.data.length) { thumbPath = `${path}.nho`; await writeFile(thumbPath, thumb.data); }
    const num = (n: string) => { const v = Number(field(n)); return Number.isFinite(v) && v > 0 && v < 100000 ? Math.round(v) : null; };
    kho.addFile({ id, owner: uid, kind, name, mime, size: file.data.length, path, thumbPath, width: num('width'), height: num('height') });
    kho.setScan(id, sha256, visual ? verdictFromScores(scores, cfg.thresholds) : 'ok', scores);
    const width = num('width'), height = num('height');
    return { fileId: id, name, size: file.data.length, mime, ...(width && height ? { width, height } : {}) };
  }
  async function download(res: ServerResponse, uid: string, fileId: string, small: boolean) {
    const found = kho.fileFor(fileId, uid);
    if (found === 'cho-kiem') throw new ChatError(423, 'Ảnh đang chờ kiểm.');
    if (!found) throw new ChatError(404, 'Không tìm thấy tệp.');
    return streamFile(res, found, small);
  }
  async function streamFile(res: ServerResponse, f: FileRow, small: boolean) {
    const path = small && f.thumb_path ? f.thumb_path : f.path;
    const size = (await stat(path)).size;
    res.writeHead(200, {
      'Content-Type': small && f.thumb_path ? 'image/jpeg' : f.mime, 'Content-Length': size, 'Cache-Control': 'private, max-age=31536000, immutable',
      'Content-Disposition': `${f.mime.startsWith('image/') ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`, 'X-Content-Type-Options': 'nosniff',
    });
    createReadStream(path).pipe(res);
  }

  // ---------- REST ----------
  async function api(req: IncomingMessage, res: ServerResponse, url: URL, t: ChatTicket) {
    const uid = t.uid, method = req.method ?? 'GET', p = url.pathname;
    const seg = p.split('/').filter(Boolean).map((s) => decodeURIComponent(s)); // ['api', ...]
    if (p === '/api/toi' && method === 'GET') return json(res, 200, { uid, name: t.name, rulesAccepted: kho.rulesAccepted(uid), rulesVersion: RULES_VERSION, unreadTotal: kho.unreadTotal(uid) });
    if (p === '/api/noi-quy' && method === 'POST') { const b = await readJson(req); kho.acceptRules(uid, txt(b.version)); return json(res, 200, { ok: true }); }
    if (!kho.rulesAccepted(uid)) throw new ChatError(403, 'Đồng ý nội quy nhắn tin trước khi dùng.', { needRules: true, rulesVersion: RULES_VERSION });
    if (p === '/api/danh-ba' && method === 'GET') return json(res, 200, { people: kho.directory(uid).map((x) => ({ ...x, avatarText: initials(x.name) })), updatedAt: lastSync?.at ?? null });
    if (p === '/api/phong' && method === 'GET') return json(res, 200, kho.rooms(uid, url.searchParams.get('truoc')));
    if (p === '/api/phong/rieng' && method === 'POST') {
      const b = await readJson(req);
      const id = kho.openDirect(uid, txt(b.uid));
      return json(res, 200, kho.room(id, uid));
    }
    if (p === '/api/phong/nhom' && method === 'POST') {
      const b = await readJson(req);
      const id = kho.createGroup(uid, txt(b.name), Array.isArray(b.uids) ? b.uids.map(txt) : []);
      roomChanged(id);
      return json(res, 200, kho.room(id, uid));
    }
    if (seg[1] === 'phong' && seg[2]) {
      const roomId = seg[2];
      if (seg.length === 3 && method === 'PATCH') {
        const b = await readJson(req);
        kho.updateRoom(roomId, uid, b);
        if (b.name !== undefined) roomChanged(roomId); else toUser(uid, { t: 'phong', room: kho.room(roomId, uid) });
        return json(res, 200, kho.room(roomId, uid));
      }
      if (seg[3] === 'thanh-vien' && seg.length === 4 && method === 'POST') {
        const b = await readJson(req);
        kho.addMembers(roomId, uid, Array.isArray(b.uids) ? b.uids.map(txt) : []);
        roomChanged(roomId);
        return json(res, 200, kho.room(roomId, uid));
      }
      if (seg[3] === 'thanh-vien' && seg[4] && method === 'DELETE') {
        kho.removeMember(roomId, uid, seg[4]);
        toUser(seg[4], { t: 'roi-phong', roomId });
        roomChanged(roomId);
        return seg[4] === uid ? json(res, 200, { ok: true }) : json(res, 200, kho.room(roomId, uid));
      }
      if (seg[3] === 'truong-nhom' && method === 'POST') {
        const b = await readJson(req);
        kho.transferLeader(roomId, uid, txt(b.uid));
        roomChanged(roomId);
        return json(res, 200, kho.room(roomId, uid));
      }
      if (seg[3] === 'tin' && method === 'GET') return json(res, 200, kho.listMessages(roomId, uid, { before: url.searchParams.get('truoc'), after: url.searchParams.get('sau') }));
      if (seg[3] === 'tin' && method === 'POST') return json(res, 200, await send(uid, roomId, await readJson(req)));
      if (seg[3] === 'chuyen-tiep' && method === 'POST') return json(res, 200, await forward(uid, roomId, await readJson(req)));
      if (seg[3] === 'tep' && method === 'GET') return json(res, 200, { messages: kho.roomMedia(roomId, uid) });
      if (seg[3] === 'da-xem' && method === 'POST') {
        const b = await readJson(req);
        const msgId = txt(b.msgId);
        if (kho.markRead(roomId, uid, msgId)) { toRoom(roomId, { t: 'da-xem', roomId, uid, msgId }, { skipUid: uid }); toUser(uid, { t: 'phong', room: kho.room(roomId, uid) }); }
        return json(res, 200, { ok: true });
      }
    }
    if (seg[1] === 'tin' && seg[2]) {
      const msgId = seg[2];
      if (seg[3] === 'cam-xuc' && method === 'POST') {
        const b = await readJson(req);
        const m = kho.react(msgId, uid, txt(b.emoji));
        toRoom(m.roomId, { t: 'tin-doi', message: m });
        return json(res, 200, m);
      }
      if (seg[3] === 'thu-hoi' && method === 'POST') {
        const m = kho.recall(msgId, uid);
        toRoom(m.roomId, { t: 'tin-doi', message: m });
        roomChanged(m.roomId);
        return json(res, 200, m);
      }
      if (seg[3] === 'ghim' && (method === 'POST' || method === 'DELETE')) {
        const roomId = kho.pin(msgId, uid, method === 'POST');
        roomChanged(roomId);
        return json(res, 200, kho.room(roomId, uid));
      }
    }
    if (p === '/api/tim' && method === 'GET') return json(res, 200, { messages: kho.search(uid, (url.searchParams.get('q') ?? '').slice(0, 100), url.searchParams.get('phong'), url.searchParams.get('kind') ?? url.searchParams.get('loai')) });
    if (p === '/api/tep' && method === 'POST') return json(res, 200, await upload(req, uid));
    if (p === '/api/bao-cao' && method === 'POST') { const b = await readJson(req); kho.report(txt(b.msgId), uid, txt(b.reason)); return json(res, 200, { ok: true }); }
    if (p === '/api/chan' && method === 'GET') return json(res, 200, { blocked: kho.blocked(uid) });
    if (seg[1] === 'chan' && seg[2] && (method === 'POST' || method === 'DELETE')) return json(res, 200, { blocked: kho.block(uid, seg[2], method === 'POST') });
    if (p === '/api/thiet-bi' && method === 'POST') {
      const b = await readJson(req);
      // Máy Android gửi {loai:'android', token, bundle}; iPhone giữ nguyên {apnsToken, env, bundle}.
      if (b.loai === 'android') kho.addAndroid(uid, txt(b.token), typeof b.bundle === 'string' && b.bundle ? b.bundle : undefined);
      else kho.addDevice(uid, txt(b.apnsToken), txt(b.env), typeof b.bundle === 'string' && b.bundle ? b.bundle : undefined);
      return json(res, 200, { ok: true });
    }
    if (seg[1] === 'thiet-bi' && seg[2] && method === 'DELETE') { kho.removeDevice(uid, seg[2]); return json(res, 200, { ok: true }); }
    if (p === '/api/live-activity' && method === 'POST') {
      const b = await readJson(req);
      kho.addActivity(uid, txt(b.token), txt(b.env), typeof b.bundle === 'string' && b.bundle ? b.bundle : undefined, txt(b.scope), b.hide === true);
      return json(res, 200, { ok: true });
    }
    throw new ChatError(404, 'Không có đường này.');
  }

  // ---------- nội bộ (web tổng gọi, khoá chung) ----------
  async function internal(req: IncomingMessage, res: ServerResponse, url: URL) {
    const method = req.method ?? 'GET', what = url.pathname.slice('/noi-bo/'.length);
    if (what === 'thu-hoi' || what === 'xoa-nguoi') {
      const b = await readJson(req);
      const uid = txt(b.uid);
      if (!uid) throw new ChatError(400, 'Thiếu uid.');
      revokedAt.set(uid, clock());
      for (const c of online(uid)) { c.send({ t: 'het-ve' }); c.close(4001, 'Đã thu hồi'); }
      if (what === 'xoa-nguoi') {
        const rooms = (db.prepare('SELECT room_id FROM room_members WHERE uid=?').all(uid) as { room_id: string }[]).map((r) => r.room_id);
        kho.deletePerson(uid);
        for (const r of rooms) roomChanged(r);
      }
      return json(res, 200, { ok: true });
    }
    if (what.startsWith('bao-cao') && method === 'GET') return json(res, 200, { reports: kho.reports(url.searchParams.get('tat-ca') === '1' ? 'tat-ca' : 'mo') });
    if (what === 'bao-cao' && method === 'POST') {
      const b = await readJson(req);
      const out = kho.handleReport(txt(b.id), txt(b.action), txt(b.by), Number(b.days ?? 7));
      if (out.roomId && b.action !== 'bo-qua') {
        const m = kho.message(out.msgId);
        if (m) toRoom(out.roomId, { t: 'tin-doi', message: m });
      }
      return json(res, 200, { ok: true, lockedUntil: out.lockedUntil });
    }
    if (what === 'dong-bo' && method === 'POST') return json(res, 200, await syncFromWeb());
    // Dynamic Island: web tổng gửi số đã định dạng (cùng số báo cáo); uid rỗng = mọi đảo đang bật. end=true gỡ đảo.
    if (what === 'dao' && method === 'GET') return json(res, 200, { activities: kho.activities().map((a) => ({ uid: a.uid, scope: a.scope })) });
    if (what === 'dao' && method === 'POST') {
      const b = await readJson(req);
      const state = islandState(b.state);
      return json(res, 200, await islandPush(txt(b.uid) || undefined, state, b.end === true ? 'end' : 'update'));
    }
    if (what === 'gui' && method === 'POST') {
      const buf = await readBody(req, Math.ceil(MAX_IMAGE * 4 / 3) + MAX_JSON);
      let b: Record<string, unknown>;
      try { const v: unknown = JSON.parse(buf.toString('utf8')); b = v && typeof v === 'object' ? v as Record<string, unknown> : {}; }
      catch { throw new ChatError(400, 'JSON không hợp lệ.'); }
      return json(res, 200, await systemSend(b));
    }
    // Kiểm duyệt ảnh (mục 9a): hàng chờ + người bị khoá gửi ảnh + máy quét có chạy không.
    if (what === 'kiem-duyet' && method === 'GET') return json(res, 200, { images: kho.pendingImages(), locked: kho.imageLockedPeople(), scanner: await scannerOn() });
    if (what === 'kiem-duyet' && method === 'POST') {
      const b = await readJson(req);
      const out = kho.decideImage(txt(b.msgId), txt(b.action));
      messageChanged(txt(b.msgId), out.roomId);
      return json(res, 200, { ok: true, locked: out.locked });
    }
    if (what === 'mo-khoa-anh' && method === 'POST') { const b = await readJson(req); kho.unlockImages(txt(b.uid)); return json(res, 200, { ok: true }); }
    const anh = /^anh\/([^/]+)$/.exec(what);
    if (anh && method === 'GET') {
      // Chỉ ảnh đang trong diện kiểm duyệt; ảnh trong tin riêng bình thường không mở được từ đây.
      const f = kho.moderatedFile(decodeURIComponent(anh[1]));
      if (!f) throw new ChatError(404, 'Không có ảnh này trong hàng kiểm.');
      return streamFile(res, f, false);
    }
    if (what === 'tinh-trang' && method === 'GET') {
      const n = (sql: string) => Number((db.prepare(sql).get() as { n: number }).n);
      return json(res, 200, { online: [...conns.values()].reduce((a, s) => a + s.size, 0), people: n('SELECT COUNT(*) AS n FROM people WHERE active=1'), rooms: n('SELECT COUNT(*) AS n FROM rooms'), messages: n('SELECT COUNT(*) AS n FROM messages'), freeBytes: await freeBytes(), lastSync, apns: !!cfg.apns, scanner: await scannerOn() });
    }
    throw new ChatError(404, 'Không có đường này.');
  }

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://chat.local');
    const done = (e: unknown) => {
      if (res.headersSent) { res.destroy(); return; }
      if (e instanceof ChatError) return json(res, e.status, { error: e.message, ...e.extra });
      console.error('chat api', e);
      json(res, 500, { error: 'Máy chủ nhắn tin gặp lỗi, thử lại sau.' });
    };
    (async () => {
      if (url.pathname === '/suc-khoe') return json(res, 200, { ok: true });
      if (url.pathname.startsWith('/noi-bo/')) {
        // Chỉ nhận từ máy cùng PC (web tổng), không đi qua đường hầm.
        const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') && !req.headers['cf-connecting-ip'];
        if (!local || !chatSecretMatches(cfg.secret, req.headers[CHAT_SECRET_HEADER] as string | undefined)) throw new ChatError(403, 'Sai khoá nội bộ.');
        return internal(req, res, url);
      }
      if (!url.pathname.startsWith('/api/') && !url.pathname.startsWith('/tep/')) throw new ChatError(404, 'Không có đường này.');
      const auth = req.headers.authorization ?? '';
      const t = await ticketOf(auth.startsWith('Bearer ') ? auth.slice(7).trim() : null);
      if (!t) throw new ChatError(401, 'Vé nhắn tin hết hạn, lấy vé mới.');
      const tep = /^\/tep\/([^/]+)(\/nho)?$/.exec(url.pathname);
      if (tep && req.method === 'GET') return download(res, t.uid, tep[1], !!tep[2]);
      return api(req, res, url, t);
    })().catch(done);
  });

  // ---------- WebSocket ----------
  const hub = attachWs<ChatTicket>(server, {
    path: '/ws',
    pingMs: cfg.pingMs,
    async authorize(_req, url) {
      const t = await ticketOf(url.searchParams.get('token'));
      if (!t) return { status: 401, error: 'Vé nhắn tin hết hạn, lấy vé mới.' };
      if (!kho.rulesAccepted(t.uid)) return { status: 403, error: 'Đồng ý nội quy nhắn tin trước khi dùng.' };
      return { data: t };
    },
    onOpen(conn) {
      const set = conns.get(conn.data.uid) ?? new Set<Conn>();
      set.add(conn); conns.set(conn.data.uid, set);
      conn.send({ t: 'xin-chao', uid: conn.data.uid, unreadTotal: kho.unreadTotal(conn.data.uid) });
      // Vé hết hạn khi đang nối: báo app lấy vé mới rồi nối lại.
      const left = conn.data.exp - clock();
      setTimeout(() => { if (conn.open) { conn.send({ t: 'het-ve' }); conn.close(4001, 'Hết vé'); } }, Math.max(left, 0)).unref();
    },
    onClose(conn) { conns.get(conn.data.uid)?.delete(conn); },
    onMessage(conn, text) {
      let ev: Record<string, unknown>;
      try { ev = JSON.parse(text) as Record<string, unknown>; } catch { conn.send({ t: 'loi', error: 'Khung không phải JSON.' }); return; }
      const uid = conn.data.uid, roomId = txt(ev.roomId);
      try {
        if (ev.t === 'gui') {
          void send(uid, roomId, ev, conn).then((message) => conn.send({ t: 'da-nhan', clientId: message.clientId, message }), (e: unknown) => {
            conn.send({ t: 'loi', error: e instanceof ChatError ? e.message : 'Máy chủ nhắn tin gặp lỗi.', ...(typeof ev.clientId === 'string' ? { clientId: ev.clientId } : {}) });
            if (!(e instanceof ChatError)) console.error('chat ws', e);
          });
        } else if (ev.t === 'dang-soan') {
          kho.requireMember(roomId, uid);
          toRoom(roomId, { t: 'dang-soan', roomId, uid, name: conn.data.name }, { skipUid: uid });
        } else if (ev.t === 'da-xem') {
          const msgId = txt(ev.msgId);
          if (kho.markRead(roomId, uid, msgId)) { toRoom(roomId, { t: 'da-xem', roomId, uid, msgId }, { skipUid: uid }); toUser(uid, { t: 'phong', room: kho.room(roomId, uid) }); }
        } else conn.send({ t: 'loi', error: 'Loại sự kiện lạ.' });
      } catch (e) {
        conn.send({ t: 'loi', error: e instanceof ChatError ? e.message : 'Máy chủ nhắn tin gặp lỗi.', ...(typeof ev.clientId === 'string' ? { clientId: ev.clientId } : {}) });
        if (!(e instanceof ChatError)) console.error('chat ws', e);
      }
    },
  });

  // ---------- việc định kỳ: kéo danh bạ 10 phút, dọn tệp mồ côi, sao lưu đêm 2h30 (C10) ----------
  async function cleanOrphans() {
    kho.pruneActivities();
    for (const f of kho.orphanFiles()) { await rm(f.path, { force: true }); if (f.thumb_path) await rm(f.thumb_path, { force: true }); }
  }
  /** Sao lưu đêm: VACUUM INTO bản DB theo ngày + chép tệp chưa có trong thư mục sao lưu; giữ 14 bản DB gần nhất. */
  async function backup() {
    if (!cfg.backupDir) return null;
    const day = vnDay(clock());
    await mkdir(cfg.backupDir, { recursive: true });
    const target = join(cfg.backupDir, `chat-${day}.sqlite`);
    await rm(target, { force: true });
    db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
    let copied = 0;
    const walk = async (rel: string) => {
      for (const e of await readdir(join(cfg.filesDir, rel), { withFileTypes: true }).catch(() => [])) {
        const r = join(rel, e.name);
        if (e.isDirectory()) { await walk(r); continue; }
        const dst = join(cfg.backupDir!, 'tep', r);
        if (await stat(dst).then(() => true, () => false)) continue;
        await mkdir(join(cfg.backupDir!, 'tep', rel), { recursive: true });
        await copyFile(join(cfg.filesDir, r), dst);
        copied++;
      }
    };
    await walk('');
    const olds = (await readdir(cfg.backupDir)).filter((n) => /^chat-\d{4}-\d{2}-\d{2}\.sqlite$/.test(n)).sort();
    for (const n of olds.slice(0, Math.max(olds.length - 14, 0))) await rm(join(cfg.backupDir, n), { force: true });
    return { file: target, copied };
  }
  let lastBackupDay = '';
  const timers: NodeJS.Timeout[] = [];
  if (cfg.timers !== false) {
    void syncFromWeb();
    timers.push(setInterval(() => void syncFromWeb(), 10 * 60_000));
    timers.push(setInterval(() => {
      const now = clock(), vn = new Date(now + 7 * 3600_000);
      if (vn.getUTCHours() === 2 && vn.getUTCMinutes() >= 30 && lastBackupDay !== vnDay(now)) {
        lastBackupDay = vnDay(now);
        void cleanOrphans().then(purgeEvidence).then(backup).then((r) => r && console.log(`chat sao lưu ${r.file}, ${r.copied} tệp mới`)).catch((e) => console.error('chat sao lưu', e));
      }
    }, 60_000));
    for (const t of timers) t.unref();
  }

  return {
    server, kho, db, hub, syncFromWeb, applyDirectory, backup, cleanOrphans, purgeEvidence,
    close() { for (const t of timers) clearInterval(t); hub.close(); cfg.apns?.close(); server.closeAllConnections(); return new Promise<void>((r) => server.close(() => { db.close(); r(); })); },
  };
}
