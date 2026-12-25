// Sổ mốc báo cáo (25/12/2026): mỗi giờ gửi trong ngày một dòng, ghi phần nào còn thiếu và báo cáo nào đã tới tay ai.
// Trước đây mỗi giờ chỉ có đúng một phút để gửi: đọc số lỗi, web tắt hay khởi động lại đúng phút đó thì mất luôn báo cáo của giờ ấy.
// Nay các lượt cron sau làm tiếp đúng phần còn thiếu, số vẫn cắt tại giờ hẹn; ai nhận rồi thì không nhận lại.
// Không gửi bù: giờ vừa thêm trong cài đặt, giờ đang tạm im, giờ đã qua quá 60 phút, giờ của hôm trước. Hết hạn vẫn không có số thì nhắn một tin ngắn.
// Sổ nằm trong một dòng app_settings (không thêm bảng), sang ngày mới thì làm lại từ đầu. Mọi lần ghi đều kèm giá trị cũ nên hai lượt chạy chồng không ghi đè nhau.
import { onPc } from '@/lib/shared/pc-runtime';

export const SO_MOC_KEY = 'bao_cao_moc_v1';
/** Quá giờ hẹn chừng này thì thôi (bằng hàng chờ ảnh, lib/zalo/photo-wait.ts; anh Vũ 20/11/2026 "gửi chậm hoặc không kịp thì chờ"). */
export const MOC_HAN_MS = 60 * 60000;
/** Nghỉ sau lần 1, 2, 3… rồi mới làm lại, thưa dần: đọc số lỗi thường do máy đang bận, làm lại ngay chỉ thêm tải. Cộng lại 54 phút, vừa trong hạn. */
export const MOC_CHO_MS = [1, 3, 10, 15, 25].map((phut) => phut * 60000);
export const MOC_LAN = MOC_CHO_MS.length + 1;
/** Không phải máy PC (Cloudflare nhiều phiên cùng lúc) thì không biết lượt kia còn chạy hay đã chết: quá chừng này mới coi là đã chết. */
const LUOT_CHET_MS = 10 * 60000;

/** doi = báo cáo team (sáng hoặc ca); sep = báo cáo theo giờ; homqua = Sale + MKT trọn ngày hôm qua; goi = báo cáo tự chọn; viec = nhắc việc tới hạn. */
export const PHAN_MOC = ['doi', 'sep', 'homqua', 'goi', 'viec'] as const;
export type PhanMoc = (typeof PHAN_MOC)[number];
/** Đã tới bằng cách nào; 'cho-…' = máy chủ chat đang hỏng, thẻ hoặc ảnh đã vào hàng chờ gửi lại (lib/zalo/photo-wait.ts). */
export type CachToi = 'the' | 'anh' | 'chu' | 'cho-the' | 'cho-anh';
/** luc: lúc bắt đầu lần gần nhất. chay: đang làm dở (bỏ khi làm xong lần đó). may: tiến trình đang làm. con: các phần chưa xong, rỗng = xong cả. da: "<mã danh bạ>|<phần>:<mã>" → đã tới bằng cách nào. */
export type DongMoc = { luc: number; lan: number; may: string; chay?: true; con: PhanMoc[]; da: Record<string, CachToi> };
export type SoMoc = { day: string; moc: Record<string, DongMoc> };

/** Mã của tiến trình này, tạo khi cần (Cloudflare không cho tạo số ngẫu nhiên lúc nạp tệp). */
let may: string | null = null;
const mayNay = () => (may ??= crypto.randomUUID());
/** Trí nhớ của tiến trình. truoc: trước phút này thì không còn giờ nào bị lỡ mà chưa làm (null = vừa khởi động, chưa biết). chay: các mốc đang làm.
 *  da: phần đã gửi mà ghi sổ không được, để lần sau vẫn biết. */
type Nho = { day: string; truoc: number | null; chay: Set<string>; da: Map<string, CachToi> };
const NHO = new WeakMap<object, Nho>();
function nhoCua(db: D1Database, day: string): Nho {
  let n = NHO.get(db);
  if (!n) NHO.set(db, n = { day, truoc: null, chay: new Set(), da: new Map() });
  if (n.day !== day) { n.day = day; n.da.clear(); }
  return n;
}

const gioMs = (day: string, time: string) => Date.parse(`${day}T${time}:00+07:00`);
/** Hạn chót của một mốc: 60 phút sau giờ hẹn, và không qua ngày hôm sau (sổ làm lại từ đầu lúc 0h). */
const hanMs = (day: string, time: string) => Math.min(gioMs(day, time) + MOC_HAN_MS, gioMs(day, '24:00'));
const laDong = (x: unknown): x is DongMoc => {
  const d = x as Partial<DongMoc> | null;
  return !!d && typeof d === 'object' && Number.isFinite(d.luc) && Number.isInteger(d.lan) && Array.isArray(d.con) && !!d.da && typeof d.da === 'object';
};
function doc(raw: string | null | undefined): SoMoc | null {
  try {
    const v = raw ? JSON.parse(raw) as Partial<SoMoc> | null : null;
    if (!v || typeof v.day !== 'string' || !v.moc || typeof v.moc !== 'object') return null;
    return { day: v.day, moc: Object.fromEntries(Object.entries(v.moc).filter(([, d]) => laDong(d))) };
  } catch { return null; }
}
/** Sổ của đúng ngày `day`; chưa có, hỏng hoặc của ngày khác thì là sổ trống. */
export const docSoMoc = (raw: string | null | undefined, day: string): SoMoc => { const s = doc(raw); return s?.day === day ? s : { day, moc: {} }; };

/** Các mốc phải làm ở lượt cron này, xếp theo thứ tự làm: mốc đúng phút trước, rồi từ mốc cũ nhất. truoc: xem Nho.truoc.
 *  co(t): ở giờ t có phần nào tới giờ không. song(dòng): lần đang làm dở của dòng đó có thể còn chạy ở máy khác. */
export function mocPhaiLam(o: { day: string; time: string; now: number; mocs: readonly string[]; so: SoMoc; truoc: number | null; co: (t: string) => boolean; song: (d: DongMoc) => boolean }): string[] {
  return [...new Set(o.mocs)].filter((t) => {
    if (t > o.time || o.now >= hanMs(o.day, t)) return false;
    const d = o.so.moc[t];
    // Chưa ai làm mốc này: đúng phút thì làm. Đã qua thì chỉ làm khi web không chạy ở phút đó (tắt, khởi động lại, đứng); web vẫn chạy mà không có dòng nào
    // nghĩa là lúc đó chưa có gì tới giờ, như giờ vừa thêm trong cài đặt.
    if (!d) return (t === o.time || o.truoc === null || gioMs(o.day, t) > o.truoc) && o.co(t);
    return d.con.length > 0 && d.lan < MOC_LAN && o.now - d.luc >= MOC_CHO_MS[d.lan - 1] && !(d.chay && o.song(d));
  }).sort((a, b) => Number(b === o.time) - Number(a === o.time) || a.localeCompare(b));
}

async function thay(db: D1Database, raw: string | null, so: SoMoc, now: number) {
  const value = JSON.stringify(so), at = new Date(now).toISOString();
  const r = raw === null
    ? await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO NOTHING').bind(SO_MOC_KEY, value, at).run()
    : await db.prepare('UPDATE app_settings SET value=?, updated_at=? WHERE key=? AND value=?').bind(value, at, SO_MOC_KEY, raw).run();
  return Number(r.meta?.changes ?? 0) > 0;
}
/** Đọc sổ mới nhất, sửa rồi ghi; lượt khác vừa ghi chen thì đọc lại. fn trả false = không sửa nữa. Trả true khi đã ghi. */
async function sua(db: D1Database, day: string, now: number, fn: (so: SoMoc) => boolean): Promise<boolean> {
  for (let i = 0; i < 6; i++) {
    const raw = (await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(SO_MOC_KEY).first<{ value: string }>())?.value ?? null;
    // Lượt của hôm trước còn chạy qua nửa đêm thì không được ghi đè sổ của hôm nay.
    if ((doc(raw)?.day ?? '') > day) return false;
    const so = docSoMoc(raw, day);
    if (!fn(so)) return false;
    if (await thay(db, raw, so, now)) return true;
  }
  throw new Error('sổ mốc báo cáo: nhiều lượt cùng ghi');
}

export type LuotMoc = {
  time: string; lan: number; /** Không còn lần nào nữa trong hạn: vẫn lỗi thì báo người nhận. */ cuoi: boolean; /** Trễ mấy phút so với giờ hẹn. */ tre: number; con: PhanMoc[];
  da: (khoa: string) => CachToi | undefined;
  /** Ghi ngay sau khi một phần tới tay, để web có tắt giữa chừng thì lần sau không gửi lại. */ ghi: (khoa: string, cach: CachToi) => Promise<void>;
  /** Làm xong lần này: con = các phần vẫn thiếu. */ dong: (con: PhanMoc[]) => Promise<void>;
  /** Luôn gọi khi rời lượt, kể cả khi lỗi. */ nha: () => void;
};
/** Chọn và nhận một mốc để làm (ghi sổ trước khi làm). null = phút này không có mốc nào phải làm, hoặc lượt khác vừa nhận.
 *  raw: sổ vừa đọc chung một câu với cài đặt. phan(t): các phần tới giờ ở giờ t, chỉ hỏi khi mốc chưa có dòng trong sổ. */
export async function nhanMoc(db: D1Database, o: { day: string; time: string; now: number; raw: string | null; mocs: readonly string[]; phan: (t: string) => PhanMoc[] }): Promise<LuotMoc | null> {
  const { day, now } = o, nho = nhoCua(db, day), so = docSoMoc(o.raw, day);
  const viec = mocPhaiLam({ day, time: o.time, now, mocs: o.mocs.filter((t) => !nho.chay.has(t)), so, truoc: nho.truoc, co: (t) => o.phan(t).length > 0,
    song: (d) => d.may !== mayNay() && !onPc() && now - d.luc < LUOT_CHET_MS });
  // Đang làm dở mốc khác thì chỉ nhận mốc đúng phút này, việc làm lại để sau: không đọc hai lượt số nặng cùng lúc.
  const time = nho.chay.size ? viec.find((t) => t === o.time) : viec[0];
  // Còn giờ khác bị lỡ mà chưa có dòng trong sổ thì chưa dời, để lượt sau làm tiếp giờ đó.
  const doiTruoc = () => { if (!viec.some((t) => t !== time && !so.moc[t])) nho.truoc = now; };
  if (!time) { doiTruoc(); return null; }
  const cu = JSON.stringify(so.moc[time] ?? null), con = so.moc[time]?.con ?? o.phan(time);
  let dong!: DongMoc;
  nho.chay.add(time);
  const nha = () => { nho.chay.delete(time); };
  try {
    const duoc = await sua(db, day, now, (s) => {
      if (JSON.stringify(s.moc[time] ?? null) !== cu) return false;
      dong = s.moc[time] = { luc: now, lan: (s.moc[time]?.lan ?? 0) + 1, may: mayNay(), chay: true, con, da: s.moc[time]?.da ?? {} };
      return true;
    });
    doiTruoc();
    if (!duoc) { nha(); return null; }
  } catch (e) { nha(); throw e; }
  const ma = (khoa: string) => `${time} ${khoa}`, tre = Math.floor((now - gioMs(day, time)) / 60000), loi = (e: unknown) => (e instanceof Error ? e.message : e);
  return {
    time, lan: dong.lan, tre, con, nha,
    cuoi: dong.lan >= MOC_LAN || now + MOC_CHO_MS[dong.lan - 1] >= hanMs(day, time),
    da: (khoa) => dong.da[khoa] ?? nho.da.get(ma(khoa)),
    async ghi(khoa, cach) {
      dong.da[khoa] = cach;
      await sua(db, day, now, (s) => { const d = s.moc[time]; if (!d) return false; d.da[khoa] = cach; return true; })
        .catch((e) => { nho.da.set(ma(khoa), cach); console.error('so moc: ghi phần đã gửi lỗi', loi(e)); });
    },
    async dong(thieu) {
      if (thieu.length) console.error(`so moc: báo cáo ${time} còn thiếu ${thieu.join(', ')} sau lần ${dong.lan}/${MOC_LAN}`);
      else if (dong.lan > 1 || tre > 0) console.log(`so moc: đã gửi đủ báo cáo ${time}, trễ ${tre} phút (lần ${dong.lan})`);
      // Ghi không được thì lượt sau thấy mốc này còn dở, làm lại và bỏ qua các phần đã ghi là tới tay.
      await sua(db, day, now, (s) => { const d = s.moc[time]; if (!d) return false; d.con = thieu; delete d.chay; return true; }).catch((e) => console.error('so moc: đóng sổ lỗi', loi(e)));
    },
  };
}
