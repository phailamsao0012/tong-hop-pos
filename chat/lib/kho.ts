// Kho tin nhắn (plan 2026-12-12-nhan-tin-trong-app, C2 + C6 + C7 + C9): mọi đọc ghi SQLite của máy chủ chat nằm ở đây,
// đồng bộ (node:sqlite), không phụ thuộc http để test thẳng. Hình dạng Room / Message đúng hợp đồng mục 6 của plan.
import { randomBytes } from 'node:crypto';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { ensureChatSchema } from '../schema';
import { zbsActionLinkProblem } from './kiem-duyet';
import { BOTS, BOT_IDS, botOfUid, type BotId } from '../../lib/chat/bot';
import { docBotVe, macDinhBot, type BotVe } from '../../lib/chat/bot-cai-dat';
import { chonMuc, theCua, type BaoCao } from '../../lib/chat/the-bao-cao';
import { docBaoCao } from './the-bao-cao';

export const RULES_VERSION = '2026-12-12';
/** Sáu cảm xúc của máy chủ, thêm 😆 và 😠 mà các bản app iPhone đã cài đang gửi (25/12/2026: trước đó thả hai cái này luôn báo lỗi). */
export const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '😡', '😆', '😠'] as const;
export const MAX_TEXT = 4000;
export const PAGE = 50;
export const MAX_PINS = 3;
export const RECALL_MS = 24 * 3600_000;
export const GROUP_MIN = 3, GROUP_MAX = 200;
/** Bundle ID app được nhận thông báo (12/12/2026): bản chính + bản thử "M Test" ký phát triển. */
export const APP_TOPICS = ['vn.megatech.tonghoppos', 'vn.megatech.tonghoppos.test'];
/** Người "Hệ thống" (anh 13/12/2026 "chuyển báo cáo sang app"): gửi báo cáo vào app, không đăng nhập được, không ai nhắn lại được. */
export const SYSTEM_UID = 'he-thong';
export const SYSTEM_NAME = 'Hệ thống';
/** Người gửi tự động: "Hệ thống" và các bot báo cáo (lib/chat/bot.ts). Không đăng nhập, không ai mở phòng hay nhắn lại được. */
export const isAuto = (uid: string) => uid === SYSTEM_UID || botOfUid(uid) !== null;
const AUTO_UIDS = [SYSTEM_UID, ...BOT_IDS.map((id) => BOTS[id].uid)];
const AUTO_SQL = AUTO_UIDS.map(() => '?').join(',');
export const SYSTEM_REPLY_ERROR = 'Đây là kênh báo cáo, không trả lời được.';

export class ChatError extends Error {
  constructor(public status: number, message: string, public extra?: Record<string, unknown>) { super(message); }
}

export type Space = 'that' | 'thu';
export type Person = { uid: string; name: string; title: string | null; team: string | null };
export type FileView = { fileId: string; name: string; size: number; mime: string; width?: number; height?: number };
export type MessageKind = 'text' | 'khach' | 'don' | 'zbs';
export type CustomerCardPayload = { ref: string; posId: string; posName?: string; name: string; maskedPhone: string; summary?: string };
export type OrderCardPayload = { id?: string; orderId: string; posId: string; posName?: string; statusName?: string };
export type ZbsCardRow = { label: string; value: string; alert?: boolean; sensitive?: boolean };
export type ZbsCardPayload = {
  senderTag: string;
  title: string;
  intro: string;
  rows: ZbsCardRow[];
  primaryTitle: string;
  primaryAction: string;
  secondaryTitle?: string;
  secondaryAction?: string;
  pushSummary?: string;
  /** Thẻ báo cáo đủ mục (lib/chat/the-bao-cao.ts); app cũ bỏ qua và đọc 5 dòng trên. */
  baoCao?: BaoCao;
  /** Thẻ được chuyển tiếp: tên bot gửi gốc và lúc báo cáo được gửi. Chỉ máy chủ ghi. */
  chuyenTu?: { ten: string; luc: string };
};
export type CardPayload = CustomerCardPayload | OrderCardPayload | ZbsCardPayload;
export type Message = {
  id: string; roomId: string; clientId: string; from: { uid: string; name: string }; at: string; text?: string; file?: FileView;
  kind?: MessageKind; payload?: CardPayload;
  replyTo?: { id: string; from: { uid: string; name: string }; text?: string; fileName?: string };
  reactions: Record<string, string[]>; recalled: boolean; editedAt?: string;
  /** Link trong tin (mục 9a): quen = bấm bình thường, la = app cảnh báo vàng, phải xác nhận. */
  links?: LinkInfo[];
  /** Ảnh đang chờ chủ hệ thống kiểm (người nhận thấy ô mờ) / bị chặn (chỉ người gửi thấy tin này). */
  moderation?: 'cho-kiem' | 'chan';
};

const RAW_PHONE_RE = /(?<![\d+])(?:\+?84|0)(?:[\s.-]?\d){8,10}(?!\d)/;
const KHACH_KEYS = new Set(['ref', 'posId', 'posName', 'name', 'maskedPhone', 'summary']);
const DON_KEYS = new Set(['id', 'orderId', 'posId', 'posName', 'statusName']);
const ZBS_KEYS = new Set(['senderTag', 'title', 'intro', 'rows', 'primaryTitle', 'primaryAction', 'secondaryTitle', 'secondaryAction', 'pushSummary', 'baoCao']);

export function validateCardPayload(
  kind: unknown,
  raw: unknown,
  opts: { linkAllow?: string[] } = {},
): { kind: MessageKind; payload: CardPayload | null; searchLine: string } {
  if (kind === undefined || kind === null || kind === '' || kind === 'text') {
    if (raw !== undefined && raw !== null) throw new ChatError(400, 'Tin chữ thường không nhận payload thẻ.');
    return { kind: 'text', payload: null, searchLine: '' };
  }
  if (kind !== 'khach' && kind !== 'don' && kind !== 'zbs') throw new ChatError(400, 'Loại tin nhắn không hợp lệ.');
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ChatError(400, 'Thiếu dữ liệu thẻ đính kèm.');
  const obj = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

  if (kind === 'zbs') {
    for (const k of Object.keys(obj)) {
      if (!ZBS_KEYS.has(k)) throw new ChatError(400, `Trường không được phép trong thẻ zbs: ${k}.`);
    }
    const senderTag = str(obj.senderTag).slice(0, 80);
    const title = str(obj.title).slice(0, 120);
    const intro = str(obj.intro).slice(0, 240);
    const primaryTitle = str(obj.primaryTitle).slice(0, 60);
    const primaryAction = str(obj.primaryAction).slice(0, 240);
    const secondaryTitle = typeof obj.secondaryTitle === 'string' ? obj.secondaryTitle.trim().slice(0, 60) : undefined;
    const secondaryAction = typeof obj.secondaryAction === 'string' ? obj.secondaryAction.trim().slice(0, 240) : undefined;
    const pushSummary = typeof obj.pushSummary === 'string' ? obj.pushSummary.trim().slice(0, 160) : undefined;
    if (!senderTag || !title || !primaryTitle || !primaryAction) throw new ChatError(400, 'Thẻ thông báo ZBS thiếu trường bắt buộc.');
    if ([senderTag, title, intro, primaryTitle, secondaryTitle ?? '', pushSummary ?? ''].some((s) => RAW_PHONE_RE.test(s))) {
      throw new ChatError(400, 'Thẻ thông báo ZBS không được chứa số điện thoại đầy đủ.');
    }
    const primaryProblem = zbsActionLinkProblem(primaryAction, opts.linkAllow);
    if (primaryProblem) throw new ChatError(400, primaryProblem);
    if (secondaryAction !== undefined && secondaryAction !== '') {
      const secondaryProblem = zbsActionLinkProblem(secondaryAction, opts.linkAllow);
      if (secondaryProblem) throw new ChatError(400, secondaryProblem);
    }
    if (!Array.isArray(obj.rows) || obj.rows.length === 0 || obj.rows.length > 5) {
      throw new ChatError(400, 'Thẻ thông báo ZBS chỉ cho phép tối đa 5 dòng nhãn và số (S6.2).');
    }
    const rows: ZbsCardRow[] = obj.rows.map((item) => {
      if (!item || typeof item !== 'object') throw new ChatError(400, 'Dòng thẻ ZBS không hợp lệ.');
      const r = item as Record<string, unknown>;
      const label = str(r.label).slice(0, 60);
      const value = str(r.value).slice(0, 100);
      if (!label || !value) throw new ChatError(400, 'Dòng thẻ ZBS thiếu nhãn hoặc giá trị.');
      if (RAW_PHONE_RE.test(label) || RAW_PHONE_RE.test(value)) {
        throw new ChatError(400, 'Số điện thoại trên thẻ ZBS bắt buộc phải che giữa.');
      }
      return {
        label,
        value,
        ...(r.alert === true ? { alert: true } : {}),
        ...(r.sensitive === true ? { sensitive: true } : {}),
      };
    });
    const payload: ZbsCardPayload = {
      senderTag,
      title,
      intro,
      rows,
      primaryTitle,
      primaryAction,
      ...(secondaryTitle ? { secondaryTitle } : {}),
      ...(secondaryAction ? { secondaryAction } : {}),
      ...(pushSummary ? { pushSummary } : {}),
    };
    if (obj.baoCao !== undefined) {
      try { payload.baoCao = docBaoCao(obj.baoCao); } catch (e) { throw new ChatError(400, e instanceof Error ? e.message : 'Thẻ báo cáo không hợp lệ.'); }
    }
    return { kind: 'zbs', payload, searchLine: `zbs ${title} ${intro} ${rows.map((r) => `${r.label} ${r.value}`).join(' ')}` };
  }

  const allowed = kind === 'khach' ? KHACH_KEYS : DON_KEYS;
  for (const k of Object.keys(obj)) {
    if (!allowed.has(k)) throw new ChatError(400, `Trường không được phép trong thẻ ${kind}: ${k}.`);
    const v = obj[k];
    if (v !== undefined && v !== null && typeof v !== 'string') throw new ChatError(400, `Trường ${k} phải là chuỗi.`);
    if (typeof v === 'string') {
      if (k === 'ref') {
        if (/^\+?[\d\s().-]{9,15}$/.test(v.trim())) throw new ChatError(400, 'Không được đưa số điện thoại thật vào mã tham chiếu.');
      } else if (RAW_PHONE_RE.test(v)) {
        throw new ChatError(400, 'Máy chủ chat không lưu số điện thoại đầy đủ trong thẻ.');
      }
    }
  }
  if (kind === 'khach') {
    const ref = str(obj.ref).slice(0, 400);
    const posId = str(obj.posId).slice(0, 40);
    const name = str(obj.name).slice(0, 120);
    const maskedPhone = str(obj.maskedPhone).slice(0, 32);
    const posName = typeof obj.posName === 'string' ? obj.posName.trim().slice(0, 80) : undefined;
    const summary = typeof obj.summary === 'string' ? obj.summary.trim().slice(0, 240) : undefined;
    if (!ref || !posId || !name || !maskedPhone) throw new ChatError(400, 'Thẻ khách thiếu thông tin bắt buộc.');
    if (/\d{7,}/.test(maskedPhone.replace(/\D/g, '')) && !/[•*xX]/.test(maskedPhone)) {
      throw new ChatError(400, 'Số điện thoại trên thẻ khách bắt buộc phải che giữa.');
    }
    const payload: CustomerCardPayload = { ref, posId, name, maskedPhone, ...(posName ? { posName } : {}), ...(summary ? { summary } : {}) };
    return { kind: 'khach', payload, searchLine: `khach ${name} ${maskedPhone} ${posName ?? posId}` };
  }
  const orderId = str(obj.orderId).replace(/^#/, '').slice(0, 60);
  const posId = str(obj.posId).slice(0, 40);
  const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 100) : undefined;
  const posName = typeof obj.posName === 'string' ? obj.posName.trim().slice(0, 80) : undefined;
  const statusName = typeof obj.statusName === 'string' ? obj.statusName.trim().slice(0, 60) : undefined;
  if (!orderId || !posId) throw new ChatError(400, 'Thẻ đơn thiếu mã đơn hoặc POS.');
  if (RAW_PHONE_RE.test(orderId)) throw new ChatError(400, 'Mã đơn không hợp lệ.');
  const payload: OrderCardPayload = { orderId, posId, ...(id ? { id } : {}), ...(posName ? { posName } : {}), ...(statusName ? { statusName } : {}) };
  return { kind: 'don', payload, searchLine: `don ${orderId} ${posName ?? posId} ${statusName ?? ''}` };
}
export type LinkInfo = { url: string; muc: 'quen' | 'la' };
export type ScanVerdict = 'ok' | 'xau' | 'nghi';
/** Bị chặn ảnh từng này lần trong một ngày (giờ VN) thì tự khoá gửi ảnh (anh 12/12/2026). */
export const IMAGE_STRIKES_LOCK = 3;
export const EVIDENCE_DAYS = 365;
const vnDay = (ms: number) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
export type RoomKind = 'rieng' | 'nhom' | 'team';
export type Room = {
  id: string; kind: RoomKind; name: string; members: { uid: string; name: string; role: 'truong' | 'thanh-vien' }[];
  lastMessage?: Message; unread: number; muted: boolean; pinned: boolean; pinnedMessages: Message[]; readUpTo: Record<string, string>;
  /** Phòng của người gửi tự động: 'he-thong' hoặc mã bot (lib/chat/bot.ts). App dùng để vẽ hình riêng và bỏ ô nhập. */
  bot?: BotId | typeof SYSTEM_UID;
  /** Hình và màu của bot do chủ hệ thống chọn (lib/chat/bot-cai-dat.ts). */
  botIcon?: string; botMau?: string;
};
/** Ảnh hoặc video: đi qua máy quét (mục 9a). */
export const isVisual = (mime: string) => mime.startsWith('image/') || mime.startsWith('video/');
export type FileRow = { id: string; owner_uid: string; name: string; mime: string; size: number; path: string; thumb_path: string | null; sha256: string | null; scan: string | null };
export type TeamInput = { key: string; name: string; uids: string[]; leaderUids: string[] };

const CROCK = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
let lastMs = 0;
/** Mã sắp theo thời gian (kiểu ULID): tiền tố + 10 ký tự thời gian + 8 ký tự ngẫu nhiên; cùng mili giây thì đẩy thời gian lên 1. */
export function newId(prefix: string, nowMs = Date.now()) {
  const ms = nowMs > lastMs ? nowMs : lastMs + 1;
  lastMs = ms;
  let t = ms, time = '';
  for (let i = 0; i < 10; i++) { time = CROCK[t % 32] + time; t = Math.floor(t / 32); }
  const rnd = randomBytes(8);
  let tail = '';
  for (const b of rnd) tail += CROCK[b % 32];
  return `${prefix}_${time}${tail}`;
}

/** Dòng SQLite của các bảng chat: chỉ có cột chữ / số. */
type Row = Record<string, string | number | null>;

export class Kho {
  constructor(public db: DatabaseSync, private clock: () => number = Date.now) { ensureChatSchema(db); this.ensureSystem(); }
  private ensureSystem() {
    const add = (uid: string, name: string, title: string) => this.run(`INSERT INTO people (uid,name,title,space,active,updated_at) VALUES (?,?,?,'that',1,?)
      ON CONFLICT(uid) DO UPDATE SET name=excluded.name, title=excluded.title, active=1, deleted=0`, uid, name, title, this.now());
    add(SYSTEM_UID, SYSTEM_NAME, 'Báo cáo tự động');
    for (const id of BOT_IDS) add(BOTS[id].uid, this.botVe(id).ten, BOTS[id].title);
  }
  /** Tên, hình, màu bot lấy từ web tổng (đồng bộ danh bạ); chưa có thì mặc định. */
  private botVe(id: BotId): BotVe { const d = macDinhBot(id); return this.get<BotVe>('SELECT id,ten,icon,mau FROM bot_ve WHERE id=?', id) ?? { id, ten: d.ten, icon: d.icon, mau: d.mau }; }
  /** Lưu tên, hình, màu bot; trả các bot vừa đổi để báo app vẽ lại phòng. */
  syncBots(raw: unknown): BotId[] {
    const doi = docBotVe(raw).filter((v) => { const cu = this.botVe(v.id); return cu.ten !== v.ten || cu.icon !== v.icon || cu.mau !== v.mau; });
    for (const v of doi) {
      this.run('INSERT INTO bot_ve (id,ten,icon,mau) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET ten=excluded.ten,icon=excluded.icon,mau=excluded.mau', v.id, v.ten, v.icon, v.mau);
      this.run('UPDATE people SET name=?, updated_at=? WHERE uid=?', v.ten, this.now(), BOTS[v.id].uid);
    }
    return doi.map((v) => v.id);
  }
  roomIdsOf(uid: string) { return this.all<{ room_id: string }>('SELECT room_id FROM room_members WHERE uid=?', uid).map((r) => r.room_id); }
  private now() { return new Date(this.clock()).toISOString(); }
  private get<T>(sql: string, ...args: SQLInputValue[]) { return this.db.prepare(sql).get(...args) as T | undefined; }
  private all<T>(sql: string, ...args: SQLInputValue[]) { return this.db.prepare(sql).all(...args) as T[]; }
  private run(sql: string, ...args: SQLInputValue[]) { return this.db.prepare(sql).run(...args); }
  tx<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try { const out = fn(); this.db.exec('COMMIT'); return out; } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  // ---------- người ----------
  /** Người trong vé (tên mới nhất) + không gian; tài khoản dùng thử dựng sẵn không gian thử. */
  touchPerson(uid: string, name: string, demo: boolean) {
    const space: Space = demo ? 'thu' : 'that';
    this.run(`INSERT INTO people (uid,name,space,active,updated_at) VALUES (?,?,?,1,?)
      ON CONFLICT(uid) DO UPDATE SET name=excluded.name, space=excluded.space, deleted=0, updated_at=excluded.updated_at`, uid, name.slice(0, 80) || 'Không tên', space, this.now());
    if (demo) this.ensureDemoSpace(uid);
  }
  person(uid: string) { return this.get<{ uid: string; name: string; space: Space; deleted: number; active: number; chat_locked_until: string | null; image_locked: number }>('SELECT * FROM people WHERE uid=?', uid); }
  spaceOf(uid: string): Space { return this.person(uid)?.space ?? 'that'; }
  nameOf(uid: string) { const p = this.person(uid); return !p || p.deleted ? 'Tài khoản đã xoá' : p.name; }

  /** Danh bạ từ web tổng (chỉ không gian thật): thêm / đổi tên; ai không còn trong danh sách thì thôi hoạt động. */
  syncPeople(list: Person[]) {
    const now = this.now();
    this.tx(() => {
      this.run(`UPDATE people SET active=0 WHERE space='that' AND uid NOT IN (${AUTO_SQL})`, ...AUTO_UIDS);
      for (const p of list) if (!isAuto(p.uid)) this.run(`INSERT INTO people (uid,name,title,team,space,active,updated_at) VALUES (?,?,?,?,'that',1,?)
        ON CONFLICT(uid) DO UPDATE SET name=excluded.name,title=excluded.title,team=excluded.team,active=1,updated_at=excluded.updated_at WHERE people.space='that'`,
      p.uid, p.name.slice(0, 80), p.title, p.team, now);
    });
  }
  directory(viewer: string): Person[] {
    return this.all<Person>(`SELECT uid,name,title,team FROM people WHERE space=? AND active=1 AND deleted=0 AND uid<>? AND uid NOT IN (${AUTO_SQL}) ORDER BY name`, this.spaceOf(viewer), viewer, ...AUTO_UIDS);
  }

  /** Không gian thử cho tài khoản dùng thử (người duyệt Apple): 4 người ảo + nhóm "Team thử", không thấy người thật. */
  ensureDemoSpace(uid: string) {
    const fakes = [['thu:1', 'Nguyễn Văn An (thử)'], ['thu:2', 'Trần Thị Bình (thử)'], ['thu:3', 'Lê Văn Cường (thử)'], ['thu:4', 'Phạm Thị Dung (thử)']];
    const now = this.now();
    for (const [id, name] of fakes) this.run("INSERT OR IGNORE INTO people (uid,name,title,team,space,active,updated_at) VALUES (?,?,'Nhân viên','Team thử','thu',1,?)", id, name, now);
    const key = `thu:${uid}`;
    if (this.get('SELECT 1 AS x FROM rooms WHERE team_key=?', key)) return;
    const id = newId('c', this.clock());
    this.tx(() => {
      this.run("INSERT INTO rooms (id,kind,name,team_key,space,created_at) VALUES (?,'team','Team thử',?,'thu',?)", id, key, now);
      for (const m of [uid, ...fakes.map((f) => f[0])]) this.run('INSERT INTO room_members (room_id,uid,role,joined_at) VALUES (?,?,?,?)', id, m, m === 'thu:1' ? 'truong' : 'thanh-vien', now);
    });
    const hello = this.insertMessage(id, 'thu:1', `chao-${uid}`, 'Chào bạn, đây là nhóm thử để xem tính năng nhắn tin.', null, null);
    this.run('UPDATE rooms SET last_msg_id=? WHERE id=?', hello, id);
  }

  /** Xoá tài khoản bên web tổng: bỏ thiết bị, chặn, thành viên phòng; tin đã gửi hiện "Tài khoản đã xoá". */
  deletePerson(uid: string) {
    this.tx(() => {
      this.run('UPDATE people SET deleted=1, active=0, name=? WHERE uid=?', 'Tài khoản đã xoá', uid);
      this.run('DELETE FROM devices WHERE uid=?', uid);
      this.run('DELETE FROM live_activities WHERE uid=?', uid);
      this.run('DELETE FROM blocks WHERE uid=? OR blocked_uid=?', uid, uid);
      for (const r of this.all<{ room_id: string; role: string }>('SELECT room_id,role FROM room_members WHERE uid=?', uid)) {
        this.run('DELETE FROM room_members WHERE room_id=? AND uid=?', r.room_id, uid);
        if (r.role === 'truong') this.promoteNext(r.room_id);
      }
    });
  }

  // ---------- nội quy, chặn, khoá chat ----------
  rulesAccepted(uid: string) { return !!this.get('SELECT 1 AS x FROM rules_accepts WHERE uid=? AND version=?', uid, RULES_VERSION); }
  acceptRules(uid: string, version: string) {
    if (version !== RULES_VERSION) throw new ChatError(409, 'Nội quy đã đổi, mở lại để đọc bản mới.', { rulesVersion: RULES_VERSION });
    this.run('INSERT OR IGNORE INTO rules_accepts (uid,version,at) VALUES (?,?,?)', uid, version, this.now());
  }
  blocked(uid: string) { return this.all<{ blocked_uid: string }>('SELECT blocked_uid FROM blocks WHERE uid=? ORDER BY at', uid).map((r) => r.blocked_uid); }
  block(uid: string, other: string, on: boolean) {
    if (uid === other) throw new ChatError(400, 'Không tự chặn mình được.');
    if (on) this.run('INSERT OR IGNORE INTO blocks (uid,blocked_uid,at) VALUES (?,?,?)', uid, other, this.now());
    else this.run('DELETE FROM blocks WHERE uid=? AND blocked_uid=?', uid, other);
    return this.blocked(uid);
  }
  private blockedBetween(a: string, b: string) { return !!this.get('SELECT 1 AS x FROM blocks WHERE (uid=? AND blocked_uid=?) OR (uid=? AND blocked_uid=?)', a, b, b, a); }
  lockChat(uid: string, days: number) {
    const until = new Date(this.clock() + days * 86400_000).toISOString();
    this.run('UPDATE people SET chat_locked_until=? WHERE uid=?', until, uid);
    return until;
  }
  // ---------- phòng ----------
  private member(roomId: string, uid: string) {
    return this.get<{ role: string; muted: number; pinned: number; read_up_to: string | null }>('SELECT role,muted,pinned,read_up_to FROM room_members WHERE room_id=? AND uid=?', roomId, uid);
  }
  private roomRow(roomId: string) { return this.get<{ id: string; kind: RoomKind; name: string | null; space: Space; last_msg_id: string | null; team_key: string | null }>('SELECT * FROM rooms WHERE id=?', roomId); }
  requireMember(roomId: string, uid: string) {
    const room = this.roomRow(roomId), m = room && this.member(roomId, uid);
    if (!room || !m) throw new ChatError(404, 'Không tìm thấy cuộc trò chuyện.');
    return { room, m };
  }
  memberUids(roomId: string) { return this.all<{ uid: string }>('SELECT uid FROM room_members WHERE room_id=?', roomId).map((r) => r.uid); }
  private requireLeader(roomId: string, uid: string) {
    const { room, m } = this.requireMember(roomId, uid);
    if (room.kind === 'rieng') throw new ChatError(400, 'Chat 1-1 không có trưởng nhóm.');
    if (room.kind === 'team') throw new ChatError(403, 'Nhóm theo team tự cập nhật từ web tổng.');
    if (m.role !== 'truong') throw new ChatError(403, 'Chỉ trưởng nhóm làm được việc này.');
    return room;
  }
  private checkPeople(viewer: string, uids: string[]) {
    const space = this.spaceOf(viewer);
    for (const u of uids) {
      const p = this.person(u);
      if (!p || p.deleted || !p.active || p.space !== space || isAuto(u)) throw new ChatError(400, 'Có người không còn trong danh bạ.');
    }
  }

  openDirect(uid: string, other: string): string {
    if (uid === other) throw new ChatError(400, 'Không tự nhắn cho mình được.');
    if (isAuto(uid) || isAuto(other)) throw new ChatError(403, SYSTEM_REPLY_ERROR);
    this.checkPeople(uid, [other]);
    return this.directRoom(uid, other);
  }
  /** Phòng 1-1 Hệ thống (hoặc một bot báo cáo) ↔ một người (chỉ đường nội bộ /noi-bo/gui gọi). Người chưa có / đã xoá / tài khoản thử → 404. */
  systemRoom(uid: string, from: string = SYSTEM_UID): string {
    const p = this.person(uid);
    if (!p || p.deleted || !p.active || p.space !== 'that' || isAuto(uid) || !isAuto(from)) throw new ChatError(404, 'Người nhận chưa có trong danh bạ nhắn tin.');
    return this.directRoom(from, uid);
  }
  private directRoom(uid: string, other: string): string {
    const key = [uid, other].sort().join('|');
    const have = this.get<{ id: string }>('SELECT id FROM rooms WHERE direct_key=?', key);
    if (have) return have.id;
    const id = newId('c', this.clock()), now = this.now();
    this.tx(() => {
      this.run("INSERT INTO rooms (id,kind,direct_key,space,created_by,created_at) VALUES (?,'rieng',?,?,?,?)", id, key, this.spaceOf(uid), uid, now);
      for (const u of [uid, other]) this.run('INSERT INTO room_members (room_id,uid,joined_at) VALUES (?,?,?)', id, u, now);
    });
    return id;
  }

  createGroup(uid: string, name: string, uids: string[]): string {
    const clean = name.trim().slice(0, 80);
    if (!clean) throw new ChatError(400, 'Đặt tên nhóm.');
    const all = [...new Set([uid, ...uids])];
    if (all.length < GROUP_MIN || all.length > GROUP_MAX) throw new ChatError(400, `Nhóm có từ ${GROUP_MIN} đến ${GROUP_MAX} người.`);
    this.checkPeople(uid, all.filter((u) => u !== uid));
    const id = newId('c', this.clock()), now = this.now();
    this.tx(() => {
      this.run("INSERT INTO rooms (id,kind,name,space,created_by,created_at) VALUES (?,'nhom',?,?,?,?)", id, clean, this.spaceOf(uid), uid, now);
      for (const u of all) this.run('INSERT INTO room_members (room_id,uid,role,joined_at) VALUES (?,?,?,?)', id, u, u === uid ? 'truong' : 'thanh-vien', now);
    });
    return id;
  }

  updateRoom(roomId: string, uid: string, patch: { name?: unknown; muted?: unknown; pinned?: unknown }) {
    const { room } = this.requireMember(roomId, uid);
    if (patch.name !== undefined) {
      if (room.kind !== 'nhom') throw new ChatError(400, 'Chỉ đổi tên được nhóm tự tạo.');
      this.requireLeader(roomId, uid);
      const name = (typeof patch.name === 'string' ? patch.name : '').trim().slice(0, 80);
      if (!name) throw new ChatError(400, 'Đặt tên nhóm.');
      this.run('UPDATE rooms SET name=? WHERE id=?', name, roomId);
    }
    if (typeof patch.muted === 'boolean') this.run('UPDATE room_members SET muted=? WHERE room_id=? AND uid=?', patch.muted ? 1 : 0, roomId, uid);
    if (typeof patch.pinned === 'boolean') this.run('UPDATE room_members SET pinned=? WHERE room_id=? AND uid=?', patch.pinned ? 1 : 0, roomId, uid);
  }

  addMembers(roomId: string, uid: string, uids: string[]) {
    this.requireLeader(roomId, uid);
    const fresh = [...new Set(uids)].filter((u) => !this.member(roomId, u));
    this.checkPeople(uid, fresh);
    if (this.memberUids(roomId).length + fresh.length > GROUP_MAX) throw new ChatError(400, `Nhóm tối đa ${GROUP_MAX} người.`);
    const now = this.now();
    for (const u of fresh) this.run('INSERT INTO room_members (room_id,uid,joined_at) VALUES (?,?,?)', roomId, u, now);
    return fresh;
  }

  /** Trưởng nhóm bớt người, hoặc tự rời (target = mình). Trưởng nhóm rời thì người vào sớm nhất lên thay. */
  removeMember(roomId: string, uid: string, target: string) {
    const { room, m } = this.requireMember(roomId, uid);
    if (room.kind === 'rieng') throw new ChatError(400, 'Không rời được chat 1-1.');
    if (room.kind === 'team') throw new ChatError(403, 'Không rời được nhóm theo team, chỉ tắt thông báo được.');
    if (target !== uid && m.role !== 'truong') throw new ChatError(403, 'Chỉ trưởng nhóm bớt người được.');
    const t = this.member(roomId, target);
    if (!t) throw new ChatError(404, 'Người này không ở trong nhóm.');
    this.tx(() => {
      this.run('DELETE FROM room_members WHERE room_id=? AND uid=?', roomId, target);
      if (t.role === 'truong') this.promoteNext(roomId);
    });
  }
  private promoteNext(roomId: string) {
    const next = this.get<{ uid: string }>('SELECT uid FROM room_members WHERE room_id=? ORDER BY joined_at, uid LIMIT 1', roomId);
    if (next) this.run("UPDATE room_members SET role='truong' WHERE room_id=? AND uid=?", roomId, next.uid);
  }
  transferLeader(roomId: string, uid: string, target: string) {
    this.requireLeader(roomId, uid);
    if (!this.member(roomId, target)) throw new ChatError(404, 'Người này không ở trong nhóm.');
    this.tx(() => {
      this.run("UPDATE room_members SET role='thanh-vien' WHERE room_id=? AND uid=?", roomId, uid);
      this.run("UPDATE room_members SET role='truong' WHERE room_id=? AND uid=?", roomId, target);
    });
  }

  /** Nhóm theo team web tổng (C7): tạo nếu chưa có, đổi tên, đặt đúng thành viên + trưởng nhóm. Trả các phòng đã đổi và người bị bớt. */
  syncTeams(teams: TeamInput[]) {
    const changed: { roomId: string; removed: string[] }[] = [];
    const now = this.now();
    const known = new Set(this.all<{ uid: string }>("SELECT uid FROM people WHERE space='that' AND active=1 AND deleted=0").map((r) => r.uid));
    const keep = new Set<string>();
    for (const t of teams) {
      const key = `team:${t.key}`;
      keep.add(key);
      const want = new Map<string, 'truong' | 'thanh-vien'>();
      for (const u of t.uids) if (known.has(u)) want.set(u, 'thanh-vien');
      for (const u of t.leaderUids) if (known.has(u)) want.set(u, 'truong');
      let room = this.get<{ id: string; name: string }>('SELECT id,name FROM rooms WHERE team_key=?', key);
      let dirty = false;
      if (!room) {
        if (!want.size) continue;
        room = { id: newId('c', this.clock()), name: t.name };
        this.run("INSERT INTO rooms (id,kind,name,team_key,space,created_at) VALUES (?,'team',?,?,'that',?)", room.id, t.name.slice(0, 80), key, now);
        dirty = true;
      } else if (room.name !== t.name) { this.run('UPDATE rooms SET name=? WHERE id=?', t.name.slice(0, 80), room.id); dirty = true; }
      const have = new Map(this.all<{ uid: string; role: string }>('SELECT uid,role FROM room_members WHERE room_id=?', room.id).map((r) => [r.uid, r.role]));
      const removed: string[] = [];
      for (const [u] of have) if (!want.has(u)) { this.run('DELETE FROM room_members WHERE room_id=? AND uid=?', room.id, u); removed.push(u); dirty = true; }
      for (const [u, role] of want) {
        if (!have.has(u)) { this.run('INSERT INTO room_members (room_id,uid,role,joined_at) VALUES (?,?,?,?)', room.id, u, role, now); dirty = true; }
        else if (have.get(u) !== role) { this.run('UPDATE room_members SET role=? WHERE room_id=? AND uid=?', role, room.id, u); dirty = true; }
      }
      if (dirty) changed.push({ roomId: room.id, removed });
    }
    // Team không còn trên web tổng: bỏ hết thành viên (giữ tin cũ trong DB).
    for (const r of this.all<{ id: string; team_key: string }>("SELECT id,team_key FROM rooms WHERE kind='team' AND team_key LIKE 'team:%'")) {
      if (keep.has(r.team_key)) continue;
      const removed = this.memberUids(r.id);
      if (!removed.length) continue;
      this.run('DELETE FROM room_members WHERE room_id=?', r.id);
      changed.push({ roomId: r.id, removed });
    }
    return changed;
  }

  // ---------- tin ----------
  private insertMessage(
    roomId: string,
    from: string,
    clientId: string,
    text: string | null,
    fileId: string | null,
    replyTo: string | null,
    extra: { moderation?: string | null; links?: LinkInfo[]; kind?: MessageKind; payload?: CardPayload | null; searchLine?: string } = {},
  ) {
    const id = newId('m', this.clock());
    const kind: MessageKind = extra.kind ?? 'text';
    const payloadJson = extra.payload ? JSON.stringify(extra.payload) : null;
    this.run(
      'INSERT INTO messages (id,room_id,client_id,from_uid,at,text,file_id,reply_to,moderation,links,kind,payload) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      id, roomId, clientId, from, this.now(), text, fileId, replyTo,
      extra.moderation ?? null, extra.links?.length ? JSON.stringify(extra.links) : null, kind, payloadJson,
    );
    const ftsText = [text ?? '', extra.searchLine ?? ''].filter(Boolean).join(' ').trim();
    if (ftsText && extra.moderation !== 'chan') this.run('INSERT INTO messages_fts (msg_id,room_id,text) VALUES (?,?,?)', id, roomId, ftsText);
    return id;
  }

  /** Gửi tin. Trùng clientId của cùng người → trả tin cũ (created=false), không nhân đôi. */
  postMessage(
    roomId: string,
    uid: string,
    input: { clientId?: unknown; text?: unknown; fileId?: unknown; replyTo?: unknown; kind?: unknown; payload?: unknown },
    links: LinkInfo[] = [],
    linkAllow: string[] = [],
    /** Thẻ do máy chủ dựng lại khi chuyển tiếp (chuyenTiepThe). */ theChuyen?: { chuyenTu: { ten: string; luc: string } },
  ): { message: Message; created: boolean } {
    const rawKind = typeof input.kind === 'string' ? input.kind.trim().toLowerCase() : input.kind;
    if (!isAuto(uid) && rawKind === 'zbs' && !theChuyen) {
      throw new ChatError(403, 'Chỉ hệ thống mới được gửi thẻ thông báo ZBS.');
    }
    const clientId = typeof input.clientId === 'string' ? input.clientId.trim().slice(0, 64) : '';
    if (!clientId) throw new ChatError(400, 'Thiếu clientId.');
    const dup = this.get<{ id: string; room_id: string }>('SELECT id,room_id FROM messages WHERE from_uid=? AND client_id=?', uid, clientId);
    if (dup) return { message: this.message(dup.id, uid)!, created: false };
    const { room } = this.requireMember(roomId, uid);
    if (!isAuto(uid) && room.kind === 'rieng' && this.memberUids(roomId).some(isAuto)) throw new ChatError(403, SYSTEM_REPLY_ERROR);
    const me = this.person(uid);
    if (me?.chat_locked_until && me.chat_locked_until > this.now()) throw new ChatError(403, 'Tài khoản đang bị tạm khoá nhắn tin.');
    const text = typeof input.text === 'string' ? input.text.replace(/\r\n/g, '\n').trim() : '';
    const fileId = typeof input.fileId === 'string' && input.fileId ? input.fileId : null;
    const cardCheck = validateCardPayload(rawKind, input.payload, { linkAllow });
    if (theChuyen && cardCheck.payload) (cardCheck.payload as ZbsCardPayload).chuyenTu = theChuyen.chuyenTu;
    if (cardCheck.kind !== 'text' && RAW_PHONE_RE.test(text)) {
      throw new ChatError(400, 'Lời nhắn kèm thẻ không được chứa số điện thoại đầy đủ.');
    }
    if (!text && !fileId && cardCheck.kind === 'text') throw new ChatError(400, 'Tin trống.');
    if (text.length > MAX_TEXT) throw new ChatError(413, `Tin dài quá ${MAX_TEXT} ký tự.`);
    if (room.kind === 'rieng') {
      const other = this.memberUids(roomId).find((u) => u !== uid);
      if (other && this.blockedBetween(uid, other)) throw new ChatError(403, 'Không gửi được tin cho người này.');
    }
    let moderation: 'cho-kiem' | 'chan' | null = null;
    if (fileId) {
      // Tệp mình tải lên, hoặc tệp người khác / bot gửi mà mình đang xem được trong phòng của mình (app bấm "Chuyển tiếp", 25/12/2026).
      const f = this.fileFor(fileId, uid);
      if (f === 'cho-kiem') throw new ChatError(400, 'Ảnh đang chờ kiểm, chưa chuyển tiếp được.');
      if (!f) throw new ChatError(400, 'Tệp không hợp lệ, tải lên lại.');
      // Ảnh / video (mục 9a): quét lúc tải lên; xấu → chặn, không chắc hoặc chưa quét được → chờ chủ hệ thống kiểm.
      if (isVisual(f.mime)) {
        if (me?.image_locked) throw new ChatError(403, 'Tài khoản đang bị khoá gửi ảnh, liên hệ quản trị.');
        if (f.owner_uid === uid) moderation = f.scan === 'ok' ? null : f.scan === 'xau' ? 'chan' : 'cho-kiem';
        // Ảnh của người khác chỉ tới được đây khi có tin đã qua kiểm; đã vào danh sách chặn thì thôi, không tính lỗi cho người chuyển tiếp.
        else if (f.sha256 && this.hashBlocked(f.sha256)) throw new ChatError(400, 'Ảnh đã bị chặn, không chuyển tiếp được.');
      }
    }
    const replyTo = typeof input.replyTo === 'string' && input.replyTo ? input.replyTo : null;
    if (replyTo && !this.get('SELECT 1 AS x FROM messages WHERE id=? AND room_id=?', replyTo, roomId)) throw new ChatError(400, 'Tin trích dẫn không có trong cuộc trò chuyện này.');
    const id = this.tx(() => {
      const id = this.insertMessage(roomId, uid, clientId, text || null, fileId, replyTo, {
        moderation,
        links,
        kind: cardCheck.kind,
        payload: cardCheck.payload,
        searchLine: cardCheck.searchLine,
      });
      if (fileId) this.run('UPDATE files SET used=1 WHERE id=?', fileId);
      // Tin bị chặn: người khác không thấy, không đổi tin cuối của phòng.
      if (moderation !== 'chan') this.run('UPDATE rooms SET last_msg_id=? WHERE id=?', id, roomId);
      this.run('UPDATE room_members SET read_up_to=? WHERE room_id=? AND uid=?', id, roomId, uid);
      if (moderation === 'chan') this.blockImage(id, uid);
      return id;
    });
    return { message: this.message(id, uid)!, created: true };
  }

  /** Chuyển tiếp thẻ báo cáo cho người khác (anh Vũ 22/12/2026): máy chủ chép lại từ tin gốc người gửi đang xem được, chỉ các mục đã chọn,
   *  nên không ai tự bịa hay sửa số trong thẻ. Bấm vào chi tiết thì web tổng vẫn kiểm quyền của người nhận. */
  chuyenTiepThe(roomId: string, uid: string, msgId: string, clientId: unknown, muc: string[] | null, linkAllow: string[] = []) {
    const src = this.msgFor(msgId, uid), m = this.message(src.id, uid);
    const p = m?.kind === 'zbs' ? m.payload as ZbsCardPayload | undefined : undefined;
    if (!m || !p || m.recalled) throw new ChatError(400, 'Tin này không phải thẻ báo cáo, hoặc đã thu hồi.');
    const { chuyenTu, baoCao, ...gon } = p;
    let payload: Record<string, unknown> = gon;
    if (baoCao) {
      const phan = chonMuc(baoCao, muc);
      if (!phan) throw new ChatError(400, 'Chọn ít nhất một mục để gửi.');
      payload = theCua(phan, this.nameOf(BOTS[phan.loai].uid));
    }
    return this.postMessage(roomId, uid, { clientId, kind: 'zbs', payload }, [], linkAllow, { chuyenTu: chuyenTu ?? { ten: m.from.name, luc: m.at } });
  }

  /** viewer: người xem; tin bị chặn chỉ người gửi thấy nội dung (người khác nhận bản rỗng). Không có viewer = bản đầy đủ (nội bộ). */
  message(id: string, viewer?: string): Message | null {
    const r = this.get<Row>('SELECT m.*, f.name AS f_name, f.size AS f_size, f.mime AS f_mime, f.width AS f_w, f.height AS f_h FROM messages m LEFT JOIN files f ON f.id=m.file_id WHERE m.id=?', id);
    return r ? this.view(r, viewer) : null;
  }
  private view(r: Row, viewer?: string): Message {
    const recalled = !!r.recalled_at;
    const msg: Message = { id: String(r.id), roomId: String(r.room_id), clientId: String(r.client_id), from: { uid: String(r.from_uid), name: this.nameOf(String(r.from_uid)) }, at: String(r.at), reactions: {}, recalled };
    if (r.moderation === 'cho-kiem' || r.moderation === 'chan') msg.moderation = r.moderation;
    const hidden = msg.moderation === 'chan' && viewer !== undefined && viewer !== msg.from.uid;
    if (!recalled && !hidden) {
      if (r.links) { try { msg.links = JSON.parse(String(r.links)) as LinkInfo[]; } catch { /* bỏ qua */ } }
      if (r.text) msg.text = String(r.text);
      if ((r.kind === 'khach' || r.kind === 'don' || r.kind === 'zbs') && r.payload) {
        try {
          msg.kind = r.kind;
          msg.payload = JSON.parse(String(r.payload)) as CardPayload;
        } catch { /* bỏ qua */ }
      }
      if (r.file_id && r.f_name) msg.file = { fileId: String(r.file_id), name: String(r.f_name), size: Number(r.f_size), mime: String(r.f_mime), ...(r.f_w ? { width: Number(r.f_w), height: Number(r.f_h) } : {}) };
      for (const x of this.all<{ uid: string; emoji: string }>('SELECT uid,emoji FROM reactions WHERE msg_id=? ORDER BY at', msg.id)) (msg.reactions[x.emoji] ??= []).push(x.uid);
    }
    if (r.reply_to) {
      const q = this.get<Row>('SELECT m.id,m.from_uid,m.text,m.recalled_at,f.name AS f_name FROM messages m LEFT JOIN files f ON f.id=m.file_id WHERE m.id=?', String(r.reply_to));
      if (q) msg.replyTo = { id: String(q.id), from: { uid: String(q.from_uid), name: this.nameOf(String(q.from_uid)) }, ...(q.recalled_at ? {} : { ...(q.text ? { text: String(q.text).slice(0, 200) } : {}), ...(q.f_name ? { fileName: String(q.f_name) } : {}) }) };
    }
    return msg;
  }

  listMessages(roomId: string, uid: string, opts: { before?: string | null; after?: string | null }) {
    this.requireMember(roomId, uid);
    const base = 'SELECT m.*, f.name AS f_name, f.size AS f_size, f.mime AS f_mime, f.width AS f_w, f.height AS f_h FROM messages m LEFT JOIN files f ON f.id=m.file_id WHERE m.room_id=? AND m.removed_by_admin=0 AND (m.moderation IS NOT \'chan\' OR m.from_uid=?)';
    let rows: Row[];
    if (opts.after) rows = this.all<Row>(`${base} AND m.id>? ORDER BY m.id LIMIT ?`, roomId, uid, opts.after, PAGE + 1);
    else {
      rows = opts.before ? this.all<Row>(`${base} AND m.id<? ORDER BY m.id DESC LIMIT ?`, roomId, uid, opts.before, PAGE + 1) : this.all<Row>(`${base} ORDER BY m.id DESC LIMIT ?`, roomId, uid, PAGE + 1);
    }
    const more = rows.length > PAGE;
    rows = rows.slice(0, PAGE);
    if (!opts.after) rows.reverse();
    return { messages: rows.map((r) => this.view(r, uid)), more };
  }

  /** Đánh dấu đã xem tới tin msgId (không lùi). Trả true khi có đổi. */
  markRead(roomId: string, uid: string, msgId: string) {
    const { m } = this.requireMember(roomId, uid);
    if (!this.get('SELECT 1 AS x FROM messages WHERE id=? AND room_id=?', msgId, roomId)) throw new ChatError(404, 'Không tìm thấy tin.');
    if (m.read_up_to && m.read_up_to >= msgId) return false;
    this.run('UPDATE room_members SET read_up_to=? WHERE room_id=? AND uid=?', msgId, roomId, uid);
    return true;
  }
  unread(roomId: string, uid: string) {
    const m = this.member(roomId, uid);
    if (!m) return 0;
    return Number(this.get<{ n: number }>("SELECT COUNT(*) AS n FROM messages WHERE room_id=? AND id>? AND from_uid<>? AND recalled_at IS NULL AND removed_by_admin=0 AND moderation IS NOT 'chan'", roomId, m.read_up_to ?? '', uid)?.n ?? 0);
  }
  /** Tổng tin chưa xem (số đỏ trên biểu tượng app). Phòng tắt thông báo không tính. */
  unreadTotal(uid: string) {
    return Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM room_members rm JOIN messages m ON m.room_id=rm.room_id
      WHERE rm.uid=? AND rm.muted=0 AND m.id>COALESCE(rm.read_up_to,'') AND m.from_uid<>? AND m.recalled_at IS NULL AND m.removed_by_admin=0 AND m.moderation IS NOT 'chan'`, uid, uid)?.n ?? 0);
  }

  room(roomId: string, uid: string): Room {
    const { room, m } = this.requireMember(roomId, uid);
    const members = this.all<{ uid: string; role: string }>('SELECT uid,role FROM room_members WHERE room_id=? ORDER BY role=\'truong\' DESC, joined_at, uid', roomId)
      .map((x) => ({ uid: x.uid, name: this.nameOf(x.uid), role: x.role === 'truong' ? 'truong' as const : 'thanh-vien' as const }));
    const readUpTo: Record<string, string> = {};
    for (const x of this.all<{ uid: string; read_up_to: string | null }>('SELECT uid,read_up_to FROM room_members WHERE room_id=?', roomId)) if (x.read_up_to) readUpTo[x.uid] = x.read_up_to;
    const name = room.kind === 'rieng' ? (members.find((x) => x.uid !== uid)?.name ?? 'Tài khoản đã xoá') : (room.name ?? 'Nhóm');
    const last = room.last_msg_id ? this.message(room.last_msg_id) : null;
    const pinnedMessages = this.all<{ msg_id: string }>('SELECT msg_id FROM pins WHERE room_id=? ORDER BY at DESC', roomId).map((p) => this.message(p.msg_id)).filter((x): x is Message => !!x);
    const auto = room.kind === 'rieng' ? members.find((x) => x.uid !== uid && isAuto(x.uid)) : undefined;
    const botId = auto ? botOfUid(auto.uid) : null, ve = botId ? this.botVe(botId) : null;
    return { id: room.id, kind: room.kind, name, members, ...(auto ? { bot: botId ?? SYSTEM_UID } : {}), ...(ve ? { botIcon: ve.icon, botMau: ve.mau } : {}), ...(last ? { lastMessage: last } : {}), unread: this.unread(roomId, uid), muted: !!m.muted, pinned: !!m.pinned, pinnedMessages, readUpTo };
  }

  /** Phòng của mình, sắp theo tin mới nhất (phòng ghim lên đầu trang đầu), 50 / lần; `before` = thời điểm tin cuối của trang trước. */
  rooms(uid: string, before?: string | null) {
    const rows = this.all<{ id: string; pinned: number; at: string }>(`SELECT r.id, rm.pinned, COALESCE(m.at, r.created_at) AS at FROM room_members rm JOIN rooms r ON r.id=rm.room_id
      LEFT JOIN messages m ON m.id=r.last_msg_id WHERE rm.uid=? ${before ? 'AND COALESCE(m.at, r.created_at)<?' : ''}
      ORDER BY ${before ? '' : 'rm.pinned DESC,'} at DESC, r.id DESC LIMIT ?`, ...(before ? [uid, before, PAGE + 1] : [uid, PAGE + 1]));
    return { rooms: rows.slice(0, PAGE).map((r) => this.room(r.id, uid)), more: rows.length > PAGE };
  }

  // ---------- cảm xúc, thu hồi, ghim, tìm (C6) ----------
  private msgFor(msgId: string, uid: string) {
    const r = this.get<{ id: string; room_id: string; from_uid: string; at: string; recalled_at: string | null; removed_by_admin: number; moderation: string | null }>('SELECT id,room_id,from_uid,at,recalled_at,removed_by_admin,moderation FROM messages WHERE id=?', msgId);
    if (!r || r.removed_by_admin || (r.moderation === 'chan' && r.from_uid !== uid)) throw new ChatError(404, 'Không tìm thấy tin.');
    this.requireMember(r.room_id, uid);
    return r;
  }
  react(msgId: string, uid: string, emoji: string) {
    const r = this.msgFor(msgId, uid);
    if (r.recalled_at) throw new ChatError(400, 'Tin đã thu hồi.');
    if (!emoji) this.run('DELETE FROM reactions WHERE msg_id=? AND uid=?', msgId, uid);
    else {
      if (!(REACTIONS as readonly string[]).includes(emoji)) throw new ChatError(400, 'Cảm xúc không hợp lệ.');
      this.run('INSERT INTO reactions (msg_id,uid,emoji,at) VALUES (?,?,?,?) ON CONFLICT(msg_id,uid) DO UPDATE SET emoji=excluded.emoji, at=excluded.at', msgId, uid, emoji, this.now());
    }
    return this.message(msgId)!;
  }
  recall(msgId: string, uid: string) {
    const r = this.msgFor(msgId, uid);
    if (r.from_uid !== uid) throw new ChatError(403, 'Chỉ người gửi thu hồi được.');
    if (r.recalled_at) return this.message(msgId)!;
    if (this.clock() - Date.parse(r.at) > RECALL_MS) throw new ChatError(403, 'Chỉ thu hồi được tin trong 24 giờ.');
    this.wipe(msgId, false);
    return this.message(msgId)!;
  }
  /** Thu hồi (người gửi) hoặc xoá theo báo cáo (chủ hệ thống): bỏ chữ khỏi chỉ mục tìm, bỏ cảm xúc, bỏ ghim. */
  private wipe(msgId: string, admin: boolean) {
    this.tx(() => {
      this.run(`UPDATE messages SET recalled_at=?, text=NULL, kind='text', payload=NULL ${admin ? ', removed_by_admin=1' : ''} WHERE id=?`, this.now(), msgId);
      this.run('DELETE FROM messages_fts WHERE msg_id=?', msgId);
      this.run('DELETE FROM reactions WHERE msg_id=?', msgId);
      this.run('DELETE FROM pins WHERE msg_id=?', msgId);
    });
  }
  pin(msgId: string, uid: string, on: boolean) {
    const r = this.msgFor(msgId, uid);
    if (on) {
      if (r.recalled_at) throw new ChatError(400, 'Tin đã thu hồi.');
      if (!this.get('SELECT 1 AS x FROM pins WHERE room_id=? AND msg_id=?', r.room_id, msgId)) {
        const n = Number(this.get<{ n: number }>('SELECT COUNT(*) AS n FROM pins WHERE room_id=?', r.room_id)?.n ?? 0);
        if (n >= MAX_PINS) throw new ChatError(409, `Mỗi cuộc trò chuyện ghim tối đa ${MAX_PINS} tin, bỏ ghim bớt trước.`);
        this.run('INSERT INTO pins (room_id,msg_id,by_uid,at) VALUES (?,?,?,?)', r.room_id, msgId, uid, this.now());
      }
    } else this.run('DELETE FROM pins WHERE room_id=? AND msg_id=?', r.room_id, msgId);
    return r.room_id;
  }
  search(uid: string, q: string, roomId?: string | null, kindFilter?: string | null) {
    const validKind = kindFilter === 'khach' || kindFilter === 'don' ? kindFilter : null;
    const words = q.trim().split(/\s+/).filter(Boolean).slice(0, 8);
    if (!words.length) {
      if (!validKind) return [];
      const rows = this.all<{ id: string }>(
        `SELECT m.id FROM messages m JOIN room_members rm ON rm.room_id=m.room_id AND rm.uid=?
         WHERE m.kind=? AND m.recalled_at IS NULL AND m.removed_by_admin=0 ${roomId ? 'AND m.room_id=?' : ''}
         ORDER BY m.id DESC LIMIT ?`,
        ...(roomId ? [uid, validKind, roomId, PAGE] : [uid, validKind, PAGE]),
      );
      return rows.map((r) => this.message(r.id, uid)).filter((m): m is Message => !!m && !m.recalled);
    }
    const match = words.map((w, i) => `"${w.replace(/"/g, '""')}"${i === words.length - 1 ? '*' : ''}`).join(' ');
    const args: SQLInputValue[] = [uid];
    if (validKind) args.push(validKind);
    args.push(match);
    if (roomId) args.push(roomId);
    args.push(PAGE);
    const rows = this.all<{ msg_id: string }>(
      `SELECT f.msg_id FROM messages_fts f JOIN room_members rm ON rm.room_id=f.room_id AND rm.uid=?
       ${validKind ? 'JOIN messages m ON m.id=f.msg_id AND m.kind=?' : ''}
       WHERE messages_fts MATCH ? ${roomId ? 'AND f.room_id=?' : ''} ORDER BY f.msg_id DESC LIMIT ?`,
      ...args,
    );
    return rows.map((r) => this.message(r.msg_id, uid)).filter((m): m is Message => !!m && !m.recalled);
  }

  /** Kho Ảnh, File, Link của một phòng (/api/phong/:id/tep). */
  roomMedia(roomId: string, uid: string) {
    this.requireMember(roomId, uid);
    const rows = this.all<Row>(
      `SELECT m.id,m.from_uid,m.at,m.text,m.links,m.file_id,f.name AS f_name,f.size AS f_size,f.mime AS f_mime,f.width AS f_w,f.height AS f_h
       FROM messages m LEFT JOIN files f ON f.id=m.file_id
       WHERE m.room_id=? AND m.recalled_at IS NULL AND m.removed_by_admin=0 AND (m.moderation IS NOT 'chan' OR m.from_uid=?)
         AND (m.file_id IS NOT NULL OR m.links IS NOT NULL)
       ORDER BY m.id DESC LIMIT 200`,
      roomId, uid,
    );
    return rows.map((r) => this.view(r, uid));
  }

  // ---------- tệp (C5) ----------
  addFile(f: { id: string; owner: string; kind: 'anh' | 'tep'; name: string; mime: string; size: number; path: string; thumbPath: string | null; width?: number | null; height?: number | null }) {
    this.run('INSERT INTO files (id,owner_uid,kind,name,mime,size,path,thumb_path,width,height,at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      f.id, f.owner, f.kind, f.name, f.mime, f.size, f.path, f.thumbPath, f.width ?? null, f.height ?? null, this.now());
  }
  /** Tệp được tải khi người xem là chủ tệp, hoặc ở trong phòng có tin chứa tệp (tin chưa thu hồi, không bị chặn).
   *  Ảnh đang chờ kiểm: người khác người gửi nhận 'cho-kiem' (máy chủ trả 423, app hiện ô mờ). */
  fileFor(fileId: string, uid: string): FileRow | 'cho-kiem' | null {
    const f = this.get<FileRow>('SELECT * FROM files WHERE id=?', fileId);
    if (!f) return null;
    if (f.owner_uid === uid) return f;
    const rows = this.all<{ moderation: string | null }>('SELECT m.moderation FROM messages m JOIN room_members rm ON rm.room_id=m.room_id AND rm.uid=? WHERE m.file_id=? AND m.recalled_at IS NULL AND m.removed_by_admin=0', uid, fileId);
    if (rows.some((r) => !r.moderation)) return f;
    return rows.some((r) => r.moderation === 'cho-kiem') ? 'cho-kiem' : null;
  }

  // ---------- kiểm duyệt ảnh (mục 9a) ----------
  setScan(fileId: string, sha256: string, verdict: ScanVerdict, scores: unknown) {
    this.run('UPDATE files SET sha256=?, scan=?, scan_scores=? WHERE id=?', sha256, verdict, JSON.stringify(scores ?? null), fileId);
  }
  hashBlocked(sha256: string) { return !!this.get('SELECT 1 AS x FROM blocked_hashes WHERE sha256=?', sha256); }
  imageLocked(uid: string) { return !!this.person(uid)?.image_locked; }
  /** Ghi một lần bị chặn ảnh (ngày giờ VN); đủ 3 lần trong ngày thì khoá gửi ảnh. Trả true khi vừa bị khoá. */
  strike(uid: string) {
    const day = vnDay(this.clock());
    this.run('INSERT INTO image_strikes (uid,day,n) VALUES (?,?,1) ON CONFLICT(uid,day) DO UPDATE SET n=n+1', uid, day);
    const n = Number(this.get<{ n: number }>('SELECT n FROM image_strikes WHERE uid=? AND day=?', uid, day)?.n ?? 0);
    if (n >= IMAGE_STRIKES_LOCK && !this.imageLocked(uid)) { this.run('UPDATE people SET image_locked=1 WHERE uid=?', uid); return true; }
    return false;
  }
  private blockHashOf(msgId: string) {
    const sha = this.get<{ sha256: string | null }>('SELECT f.sha256 FROM messages m JOIN files f ON f.id=m.file_id WHERE m.id=?', msgId)?.sha256;
    if (sha) this.run('INSERT OR IGNORE INTO blocked_hashes (sha256,msg_id,at) VALUES (?,?,?)', sha, msgId, this.now());
  }
  /** Ảnh bị chặn: băm vào danh sách chặn (tải lại / chuyển tiếp bị chặn), tính một lần cho người gửi. */
  private blockImage(msgId: string, uid: string) { this.blockHashOf(msgId); this.strike(uid); }
  /** Hàng chờ kiểm của chủ hệ thống: ảnh không chắc, hoặc máy quét tắt lúc gửi. */
  pendingImages() {
    return this.all<Row>(`SELECT m.id, m.room_id, m.from_uid, m.at, f.id AS file_id, f.name, f.mime, f.size, f.scan, f.scan_scores FROM messages m JOIN files f ON f.id=m.file_id
      WHERE m.moderation='cho-kiem' AND m.recalled_at IS NULL AND m.removed_by_admin=0 ORDER BY m.id LIMIT 200`).map((r) => ({
      msgId: String(r.id), roomId: String(r.room_id), from: { uid: String(r.from_uid), name: this.nameOf(String(r.from_uid)) }, at: String(r.at),
      file: { fileId: String(r.file_id), name: String(r.name), mime: String(r.mime), size: Number(r.size) },
      scanned: r.scan === 'nghi', scores: r.scan_scores ? JSON.parse(String(r.scan_scores)) as unknown : null,
    }));
  }
  /** Ảnh của tin đang trong diện kiểm duyệt (chờ kiểm / đã chặn): chỉ những ảnh này chủ hệ thống được mở xem. */
  moderatedFile(msgId: string) {
    return this.get<FileRow>("SELECT f.* FROM messages m JOIN files f ON f.id=m.file_id WHERE m.id=? AND m.moderation IN ('cho-kiem','chan')", msgId) ?? null;
  }
  decideImage(msgId: string, action: string) {
    const r = this.get<{ from_uid: string; room_id: string; moderation: string | null }>('SELECT from_uid,room_id,moderation FROM messages WHERE id=?', msgId);
    if (!r || r.moderation !== 'cho-kiem') throw new ChatError(404, 'Ảnh này không còn trong hàng chờ.');
    if (action !== 'cho-qua' && action !== 'chan') throw new ChatError(400, 'Thao tác không hợp lệ.');
    let locked = false;
    this.tx(() => {
      if (action === 'cho-qua') { this.run('UPDATE messages SET moderation=NULL WHERE id=?', msgId); return; }
      this.run("UPDATE messages SET moderation='chan' WHERE id=?", msgId);
      this.run('DELETE FROM messages_fts WHERE msg_id=?', msgId);
      this.run('DELETE FROM pins WHERE msg_id=?', msgId);
      this.run('DELETE FROM reactions WHERE msg_id=?', msgId);
      this.blockHashOf(msgId);
      locked = this.strike(r.from_uid);
      // Tin cuối của phòng đang là ảnh này thì lùi về tin trước đó.
      const prev = this.get<{ id: string }>("SELECT id FROM messages WHERE room_id=? AND moderation IS NOT 'chan' ORDER BY id DESC LIMIT 1", r.room_id);
      this.run('UPDATE rooms SET last_msg_id=? WHERE id=? AND last_msg_id=?', prev?.id ?? null, r.room_id, msgId);
    });
    return { roomId: r.room_id, from: r.from_uid, locked };
  }
  imageLockedPeople() { return this.all<{ uid: string; name: string }>('SELECT uid,name FROM people WHERE image_locked=1 ORDER BY name'); }
  unlockImages(uid: string) {
    this.run('UPDATE people SET image_locked=0 WHERE uid=?', uid);
    this.run('DELETE FROM image_strikes WHERE uid=? AND day=?', uid, vnDay(this.clock()));
  }
  /** Bằng chứng giữ 1 năm (anh 12/12/2026): tin bị chặn + báo cáo đã xử lý quá 365 ngày thì xoá; trả đường dẫn tệp để xoá trên đĩa. */
  purgeEvidence() {
    const cut = new Date(this.clock() - EVIDENCE_DAYS * 86400_000).toISOString();
    const rows = this.all<{ id: string; file_id: string | null; path: string | null; thumb_path: string | null }>("SELECT m.id, m.file_id, f.path, f.thumb_path FROM messages m LEFT JOIN files f ON f.id=m.file_id WHERE m.moderation='chan' AND m.at<?", cut);
    this.tx(() => { for (const r of rows) { this.run('DELETE FROM messages WHERE id=?', r.id); if (r.file_id) this.run('DELETE FROM files WHERE id=?', r.file_id); } });
    this.run("DELETE FROM reports WHERE status<>'mo' AND at<?", cut);
    this.run('DELETE FROM image_strikes WHERE day<?', cut.slice(0, 10));
    return rows.filter((r) => r.path).map((r) => ({ path: r.path!, thumb_path: r.thumb_path }));
  }
  /** Tệp tải lên mà không gửi sau 24 giờ: trả danh sách để máy chủ xoá trên đĩa. */
  orphanFiles() {
    const cut = new Date(this.clock() - 24 * 3600_000).toISOString();
    const rows = this.all<{ id: string; path: string; thumb_path: string | null }>('SELECT id,path,thumb_path FROM files WHERE used=0 AND at<?', cut);
    for (const r of rows) this.run('DELETE FROM files WHERE id=?', r.id);
    return rows;
  }

  // ---------- thiết bị (C8) ----------
  /** Thiết bị nhận thông báo. topic = bundle ID của bản app (bản chính hoặc bản thử "M Test"), env = máy chủ APNs thật hay sandbox. */
  addDevice(uid: string, token: string, env: string, topic: string = APP_TOPICS[0]) {
    if (!/^[0-9a-f]{32,200}$/i.test(token)) throw new ChatError(400, 'Mã thiết bị không hợp lệ.');
    if (!APP_TOPICS.includes(topic)) throw new ChatError(400, 'Bản app không hợp lệ.');
    this.run('INSERT INTO devices (token,uid,env,topic,at) VALUES (?,?,?,?,?) ON CONFLICT(token) DO UPDATE SET uid=excluded.uid, env=excluded.env, topic=excluded.topic, at=excluded.at', token, uid, env === 'sandbox' ? 'sandbox' : 'prod', topic, this.now());
  }
  /** Máy Android (FCM) nằm chung bảng devices, env = 'android', không thêm cột hay bảng. */
  addAndroid(uid: string, token: string, topic: string = APP_TOPICS[0]) {
    if (!/^[\w:-]{60,1000}$/.test(token)) throw new ChatError(400, 'Mã thiết bị không hợp lệ.');
    if (!APP_TOPICS.includes(topic)) throw new ChatError(400, 'Bản app không hợp lệ.');
    this.run("INSERT INTO devices (token,uid,env,topic,at) VALUES (?,?,'android',?,?) ON CONFLICT(token) DO UPDATE SET uid=excluded.uid, env=excluded.env, topic=excluded.topic, at=excluded.at", token, uid, topic, this.now());
  }
  removeDevice(uid: string, token: string) { this.run('DELETE FROM devices WHERE token=? AND uid=?', token, uid); }
  dropDevice(token: string) { this.run('DELETE FROM devices WHERE token=?', token); }
  devices(uid: string) { return this.all<{ token: string; env: string; topic: string }>('SELECT token,env,topic FROM devices WHERE uid=?', uid); }
  // ---------- Dynamic Island / màn khoá (giao diện 2.0 đợt 5) ----------
  /** Token Live Activity: mỗi lần app bật đảo có token mới. hide = máy đang "Ẩn số tiền" thì máy chủ che tiền trước khi gửi. */
  addActivity(uid: string, token: string, env: string, topic: string = APP_TOPICS[0], scope = '', hide = false) {
    if (!/^[0-9a-f]{32,400}$/i.test(token)) throw new ChatError(400, 'Mã đảo không hợp lệ.');
    if (!APP_TOPICS.includes(topic)) throw new ChatError(400, 'Bản app không hợp lệ.');
    this.run('INSERT INTO live_activities (token,uid,env,topic,scope,hide,at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(token) DO UPDATE SET uid=excluded.uid, env=excluded.env, topic=excluded.topic, scope=excluded.scope, hide=excluded.hide, at=excluded.at',
      token, uid, env === 'sandbox' ? 'sandbox' : 'prod', topic, scope.slice(0, 60), hide ? 1 : 0, this.now());
  }
  /** Đảo còn sống (iOS tự tắt Live Activity sau tối đa 12 giờ): uid rỗng = mọi người. */
  activities(uid?: string) {
    const cut = new Date(this.clock() - 12 * 3600_000).toISOString();
    type Row = { token: string; uid: string; env: string; topic: string; scope: string; hide: number };
    return uid ? this.all<Row>('SELECT token,uid,env,topic,scope,hide FROM live_activities WHERE uid=? AND at>=?', uid, cut)
      : this.all<Row>('SELECT token,uid,env,topic,scope,hide FROM live_activities WHERE at>=?', cut);
  }
  dropActivity(token: string) { this.run('DELETE FROM live_activities WHERE token=?', token); }
  pruneActivities() { this.run('DELETE FROM live_activities WHERE at<?', new Date(this.clock() - 12 * 3600_000).toISOString()); }
  muted(roomId: string, uid: string) { return !!this.member(roomId, uid)?.muted; }

  // ---------- báo cáo (C9) ----------
  report(msgId: string, uid: string, reason: string) {
    const r = this.msgFor(msgId, uid);
    if (r.from_uid === uid) throw new ChatError(400, 'Không báo cáo tin của chính mình.');
    const clean = reason.trim().slice(0, 500);
    if (!clean) throw new ChatError(400, 'Ghi lý do báo cáo.');
    // Bản chép: tin bị báo cáo + 5 tin trước / sau trong phòng (chủ hệ thống chỉ thấy phần này).
    const raw = (sql: string, ...a: SQLInputValue[]) => this.all<Row>(sql, ...a);
    const target = raw('SELECT m.id,m.from_uid,m.at,m.text,m.file_id,f.name AS f_name FROM messages m LEFT JOIN files f ON f.id=m.file_id WHERE m.id=?', msgId);
    const before = raw('SELECT m.id,m.from_uid,m.at,m.text,f.name AS f_name FROM messages m LEFT JOIN files f ON f.id=m.file_id WHERE m.room_id=? AND m.id<? ORDER BY m.id DESC LIMIT 5', r.room_id, msgId).reverse();
    const after = raw('SELECT m.id,m.from_uid,m.at,m.text,f.name AS f_name FROM messages m LEFT JOIN files f ON f.id=m.file_id WHERE m.room_id=? AND m.id>? ORDER BY m.id LIMIT 5', r.room_id, msgId);
    const pack = (x: Row) => ({ id: x.id, from: { uid: x.from_uid, name: this.nameOf(String(x.from_uid)) }, at: x.at, text: x.text ?? null, fileName: x.f_name ?? null, fileId: x.file_id ?? null });
    const snapshot = JSON.stringify({ target: target.map(pack)[0], before: before.map(pack), after: after.map(pack) });
    this.run('INSERT OR IGNORE INTO reports (id,msg_id,room_id,reporter_uid,reason,snapshot,at) VALUES (?,?,?,?,?,?,?)', newId('b', this.clock()), msgId, r.room_id, uid, clean, snapshot, this.now());
  }
  reports(status: 'mo' | 'tat-ca' = 'mo') {
    const rows = this.all<{ id: string; msg_id: string; room_id: string; reporter_uid: string; reason: string; snapshot: string; status: string; at: string; handled_at: string | null }>(
      `SELECT * FROM reports ${status === 'mo' ? "WHERE status='mo'" : ''} ORDER BY at DESC LIMIT 200`);
    return rows.map((r) => ({ id: r.id, msgId: r.msg_id, roomId: r.room_id, reporter: { uid: r.reporter_uid, name: this.nameOf(r.reporter_uid) }, reason: r.reason, status: r.status, at: r.at, handledAt: r.handled_at, snapshot: JSON.parse(r.snapshot) as unknown }));
  }
  /** Chủ hệ thống xử lý: bo-qua / xoa-tin / khoa (khoá chat người gửi N ngày, đồng thời xoá tin). */
  handleReport(id: string, action: string, by: string, days = 7) {
    const r = this.get<{ msg_id: string; snapshot: string }>('SELECT msg_id,snapshot FROM reports WHERE id=?', id);
    if (!r) throw new ChatError(404, 'Không tìm thấy báo cáo.');
    if (!['bo-qua', 'xoa-tin', 'khoa'].includes(action)) throw new ChatError(400, 'Thao tác không hợp lệ.');
    const msg = this.get<{ from_uid: string; room_id: string }>('SELECT from_uid,room_id FROM messages WHERE id=?', r.msg_id);
    if (action !== 'bo-qua' && msg) this.wipe(r.msg_id, true);
    let lockedUntil: string | null = null;
    if (action === 'khoa' && msg) lockedUntil = this.lockChat(msg.from_uid, Math.min(Math.max(Math.round(days), 1), 365));
    this.run("UPDATE reports SET status=?, handled_at=?, handled_by=? WHERE msg_id=? AND status='mo'", action, this.now(), by, r.msg_id);
    return { msgId: r.msg_id, roomId: msg?.room_id ?? null, lockedUntil };
  }
}
