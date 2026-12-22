// Hạn mức gửi tin của bot Zalo (plan docs/plans/2026-12-17-gop-anh-zalo, G3 + G4).
// Gói miễn phí: 3.000 lần gửi mỗi tháng cho mỗi bot, ảnh kèm chữ tính 1 lần. 17/12/2026 bot hết hạn mức và cứ gửi lại liên tục (91 lần trong ngày).
// - Đếm mỗi lần Zalo nhận tin (chữ hoặc ảnh) trong một dòng app_settings, theo tháng giờ VN.
// - Tới HAN_MUC_BAO: báo người trong cài đặt baoCho một tin trên app (lib/zalo/gop-gui.ts). Tới HAN_MUC_SEP: tin chủ động chỉ còn gửi sếp.
// - Zalo báo hết hạn mức tháng: dừng tới đầu tháng sau, không gọi Zalo nữa. Lỗi 429 khác (gửi quá nhanh): nghỉ ảnh 10 phút.
import { loadTat } from '@/lib/zalo/tat-bot';

export const HAN_MUC_KEY = 'zalo_han_muc_v1';
export const HAN_MUC = 3000;
export const HAN_MUC_BAO = 2700;
export const HAN_MUC_SEP = 2950;
export const NGHI_NHANH_MS = 10 * 60000;

export type HanMuc = {
  /** Tháng giờ VN "2026-12". */ month: string; sent: number;
  /** Zalo báo hết hạn mức: không gọi Zalo tới lúc này (ISO). */ until?: string;
  /** Lý do dừng, để hiện trên trang. */ reason?: string;
  /** Bị báo gửi quá nhanh: nghỉ gửi ảnh tới lúc này (ISO). */ slow?: string;
  /** Đã báo mức nào trong tháng ("bao" / "het"), để không báo lại. */ told?: string[];
};
const monthVn = (now: number) => new Date(now + 7 * 3600000).toISOString().slice(0, 7);
const iso = (ms: number) => new Date(ms).toISOString();

/** Zalo báo hết hạn mức tháng (khác với gửi quá nhanh): "monthly message limit has been reached". */
export const laHetThang = (http: number, description: string) => http === 429 && /month/i.test(description);
/** Dừng tới 0h ngày 1 tháng sau (giờ VN). Hai ngày đầu tháng mà vẫn báo hết là Zalo chưa đặt lại số đếm: chỉ dừng 6 giờ rồi thử. */
export function dungToi(now: number) {
  const vn = new Date(now + 7 * 3600000);
  if (vn.getUTCDate() <= 2) return now + 6 * 3600000;
  return Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth() + 1, 1) - 7 * 3600000;
}
export function docHanMuc(raw: string | null | undefined, now: number): HanMuc {
  const month = monthVn(now);
  try {
    const v = JSON.parse(raw ?? '') as Partial<HanMuc>;
    const until = typeof v.until === 'string' && Date.parse(v.until) > now ? { until: v.until, reason: String(v.reason ?? '') } : {};
    const slow = typeof v.slow === 'string' && Date.parse(v.slow) > now ? { slow: v.slow } : {};
    const same = v.month === month;
    return { month, sent: same ? Number(v.sent) || 0 : 0, told: same && Array.isArray(v.told) ? v.told.map(String) : [], ...until, ...slow };
  } catch { return { month, sent: 0, told: [] }; }
}
/** Đọc hạn mức; lỗi đọc thì coi như chưa gửi gì (không chặn gửi vì hỏng sổ đếm). */
export async function loadHanMuc(db: D1Database, now = Date.now()): Promise<HanMuc> {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(HAN_MUC_KEY).first<{ value: string }>().catch(() => null);
  return docHanMuc(row?.value, now);
}
/** Cộng 1 lần gửi đã được Zalo nhận. Một câu ghi, nên hai lượt gửi chạy chồng vẫn đếm đủ. Sang tháng mới đếm lại từ 1. */
export async function demGui(db: D1Database, now = Date.now()) {
  const month = monthVn(now);
  try {
    await db.prepare(`INSERT INTO app_settings (key,value,updated_at) VALUES (?1,json_object('month',?2,'sent',1),?3)
      ON CONFLICT(key) DO UPDATE SET updated_at=excluded.updated_at, value=CASE WHEN json_extract(value,'$.month')=?2
        THEN json_set(json_remove(value,'$.until','$.reason','$.slow'),'$.sent',COALESCE(json_extract(value,'$.sent'),0)+1) ELSE excluded.value END`)
      .bind(HAN_MUC_KEY, month, iso(now)).run();
  } catch (e) { console.error('zalo han muc: không ghi được số đếm', e instanceof Error ? e.message : e); }
}
async function sua(db: D1Database, now: number, change: (q: HanMuc) => HanMuc) {
  try {
    const next = change(await loadHanMuc(db, now));
    await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at')
      .bind(HAN_MUC_KEY, JSON.stringify(next), iso(now)).run();
  } catch (e) { console.error('zalo han muc: không ghi được', e instanceof Error ? e.message : e); }
}
/** Zalo trả 429: hết hạn mức tháng thì dừng tới tháng sau; quá nhanh thì nghỉ gửi ảnh 10 phút. */
export async function ghi429(db: D1Database, now: number, description: string) {
  if (laHetThang(429, description)) {
    const until = iso(dungToi(now));
    console.error(`zalo han muc: Zalo báo hết hạn mức tháng, dừng gửi tới ${until}`);
    await sua(db, now, (q) => ({ ...q, until, reason: 'Zalo báo đã hết hạn mức tin của tháng' }));
  } else await sua(db, now, (q) => ({ ...q, slow: iso(now + NGHI_NHANH_MS) }));
}
export const danhDauDaBao = (db: D1Database, now: number, muc: string) => sua(db, now, (q) => ({ ...q, told: [...new Set([...(q.told ?? []), muc])] }));

/** Gần hết hạn mức (từ HAN_MUC_SEP): tin chủ động chỉ còn gửi sếp, leader và nhân viên tạm dừng để sếp còn báo cáo tới hết tháng. */
export const chiConSep = (q: HanMuc) => q.sent >= HAN_MUC_SEP;
/** Tin chủ động tới chat này có được gửi qua Zalo không. Chỉ đọc danh bạ khi đã gần hết hạn mức. */
export async function duocGuiChuDong(db: D1Database, chatId: string, now = Date.now()) {
  if (await loadTat(db)) return false;
  const q = await loadHanMuc(db, now);
  if (q.until) return false;
  if (!chiConSep(q)) return true;
  const c = await db.prepare('SELECT kind FROM zalo_contacts WHERE chat_id=? AND active=1').bind(chatId).first<{ kind: string }>().catch(() => null);
  return c?.kind === 'boss';
}
