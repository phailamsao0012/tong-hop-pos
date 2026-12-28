// Cài đặt từng bot báo cáo (anh Vũ 23/12/2026: "phải có phần setting, setting con bot nào tên gì, báo cáo gì").
// Phần thuần: web, cron, máy chủ chat và test dùng chung. Kho: app_settings BOT_CAI_DAT_KEY, chỉ giữ phần đã chỉnh; thiếu hoặc hỏng thì
// dùng mặc định (bật, đủ mục, mọi mốc giờ), nên chưa ai chỉnh thì bot chạy y như trước. Ai nhận nằm ở gói từng người (lib/zalo/goi/goi.ts).
import { BOTS, BOT_IDS, isBotId, type BotId } from './bot';
import type { BaoCao, BaoCaoMuc, BaoCaoO } from './the-bao-cao';

export const BOT_CAI_DAT_KEY = 'bot_cai_dat_v1';
export const BOT_DA_GUI_KEY = 'bot_da_gui_v1';
/** Tạm im mọi bot (23/12/2026): {den: giờ ISO hoặc 'vo-han' = tới khi bật lại}. Không có dòng này = không im. */
export const BOT_IM_KEY = 'bot_im_v1';
export const IM_VO_HAN = 'vo-han';
export const IM_TOI_DA_NGAY = 31;

/** Hình của bot (bộ icon Solar, vẽ ở app/bot-icon.tsx và trong app). */
export const BOT_ICONS = ['bieu-do', 'dien-thoai', 'tai-nghe', 'loa', 'xe-tai', 'viec', 'lich', 'coi', 'cup', 'tien'] as const;
export type BotIcon = (typeof BOT_ICONS)[number];
export const BOT_ICON_TEN: Record<BotIcon, string> = { 'bieu-do': 'Biểu đồ', 'dien-thoai': 'Điện thoại', 'tai-nghe': 'Tai nghe', loa: 'Loa', 'xe-tai': 'Xe tải', viec: 'Bảng việc', lich: 'Lịch', coi: 'Còi báo', cup: 'Cúp', tien: 'Tiền' };
export const BOT_MAUS = ['xanh', 'la', 'lam', 'cam', 'tim', 'duong', 'ngoc', 'do'] as const;
export type BotMau = (typeof BOT_MAUS)[number];
export const BOT_MAU_TEN: Record<BotMau, string> = { xanh: 'Xanh Megatech', la: 'Xanh lá', lam: 'Xanh lam', cam: 'Cam', tim: 'Tím', duong: 'Xanh dương', ngoc: 'Xanh ngọc', do: 'Đỏ' };
/** Hai đầu màu của khối nền (sáng, đậm); web và app dùng chung. */
export const BOT_MAU_HEX: Record<BotMau, readonly [string, string]> = { xanh: ['#3a9a55', '#155c2b'], la: ['#95c83f', '#4d8a1b'], lam: ['#2aa3c4', '#005a70'], cam: ['#f4ac3c', '#bd6309'], tim: ['#9a7cf0', '#5030ab'], duong: ['#4f8bf0', '#234ead'], ngoc: ['#2db5a5', '#0a6a62'], do: ['#f4647b', '#bf1f3c'] };

export type PhanBot = { id: string; ten: string; moTa: string };
/** Mục chọn được của từng bot. Bot báo cáo theo giờ: mã mục trùng `id` của mục hoặc `phan` của ô số trong lib/zalo/the-bao-cao.ts. */
export const PHAN_BOT: Record<BotId, readonly PhanBot[]> = {
  tong: [
    { id: 'cong-ty', ten: 'Doanh thu công ty', moTa: 'cộng các POS' },
    { id: 'bo-phan', ten: 'Sale, CSKH, Marketing', moTa: 'doanh thu và KPI tháng từng bộ phận' },
    { id: 'chu-y', ten: 'Cần chú ý', moTa: 'POS và người đang tụt, việc quá hạn' },
    { id: 'pos', ten: 'Doanh thu theo POS', moTa: 'từng POS' },
  ],
  sale: [
    { id: 'doanh-thu', ten: 'Doanh thu Sale', moTa: 'kèm KPI tháng' },
    { id: 'chot', ten: 'Tỉ lệ chốt', moTa: 'đơn chốt ÷ số được chia' },
    { id: 'di-hoan-huy', ten: 'Đơn đi, hoàn, hủy', moTa: 'từ đầu tháng' },
    { id: 'chu-y', ten: 'Cần kèm', moTa: 'người chốt thấp' },
    { id: 'pos', ten: 'Sale theo POS', moTa: 'từng POS' },
    { id: 'team', ten: 'Sale theo team', moTa: 'từng team' },
    { id: 'nguoi', ten: 'Từng nhân viên Sale', moTa: 'doanh thu cao xuống thấp' },
  ],
  cskh: [
    { id: 'doanh-thu', ten: 'Doanh thu CSKH', moTa: 'kèm KPI tháng' },
    { id: 'don-chot', ten: 'Đơn chốt', moTa: 'và trung bình mỗi đơn' },
    { id: 'don-cu', ten: 'Chốt đơn cũ', moTa: 'đơn tạo ngày trước, chốt hôm nay' },
    { id: 'pos', ten: 'CSKH theo POS', moTa: 'từng POS' },
    { id: 'team', ten: 'CSKH theo team', moTa: 'từng team' },
    { id: 'nguoi', ten: 'Từng nhân viên CSKH', moTa: 'doanh thu cao xuống thấp' },
  ],
  mkt: [
    { id: 'dt-new', ten: 'DT New', moTa: 'doanh thu đơn New, kèm KPI tháng' },
    { id: 'so-new', ten: 'Số new', moTa: 'số điện thoại mới chia cho Sale' },
    { id: 'chot', ten: 'Tỉ lệ chốt', moTa: 'đơn New chốt ÷ số new' },
    { id: 'chi-phi', ten: 'Chi phí quảng cáo', moTa: 'và phần trăm trên DT New' },
    { id: 'chu-y', ten: 'Cần kèm', moTa: 'marketer có số chốt thấp' },
    { id: 'team', ten: 'Marketing theo team', moTa: 'từng team' },
    { id: 'san-pham', ten: 'Tỉ lệ chốt theo sản phẩm', moTa: 'từng sản phẩm' },
    { id: 'nguoi', ten: 'Từng marketer', moTa: 'DT New cao xuống thấp' },
  ],
  vandon: [
    { id: 'chuyen-di', ten: 'Đơn chuyển đi', moTa: 'và doanh số chuyển đi' },
    { id: 'hoan-huy', ten: 'Hoàn, hủy', moTa: 'đỏ theo ngưỡng ở Cài đặt, Cảnh báo' },
    { id: 'du-an', ten: 'Theo dự án', moTa: 'từ đầu tháng' },
    { id: 'hang', ten: 'Theo hãng', moTa: 'trong khoảng giờ báo cáo' },
    { id: 'hang-thang', ten: 'Theo hãng, từ đầu tháng', moTa: 'đã nhận, hoàn, hủy' },
  ],
  viec: [
    { id: 'cua-minh', ten: 'Việc của mình', moTa: 'tới hạn hôm nay và quá hạn' },
    { id: 'cua-team', ten: 'Việc đã giao bị trễ', moTa: 'ai, trễ mấy ngày' },
  ],
  hop: [{ id: 'nhac', ten: 'Nhắc trước giờ họp', moTa: 'giờ, nơi họp' }],
  'canh-bao': [
    { id: 'chot-thap', ten: 'Nhân viên chốt thấp', moTa: 'tỉ lệ chốt dưới ngưỡng đỏ' },
    { id: 'nguon', ten: 'Nguồn Marketing chốt thấp', moTa: 'theo từng nguồn số' },
    { id: 'lau', ten: 'Nhân viên lâu không nhận số', moTa: 'báo leader Sale' },
  ],
};
/** 5 bot gửi báo cáo số theo giờ; 3 bot còn lại gửi tin chữ theo sự việc. */
export const BOT_BAO_CAO = ['tong', 'sale', 'cskh', 'mkt', 'vandon'] as const satisfies readonly BotId[];
export type BotBaoCao = (typeof BOT_BAO_CAO)[number];
export const laBotBaoCao = (id: unknown): id is BotBaoCao => (BOT_BAO_CAO as readonly unknown[]).includes(id);
/** Bot có thêm một lượt số trọn ngày hôm qua (ảnh Sale + MKT hôm qua, lịch chung boss.yesterdayTime). */
export const coHomQua = (id: BotId) => id === 'sale' || id === 'mkt';

export type BotCaiDat = {
  ten: string; icon: BotIcon; mau: BotMau; bat: boolean;
  /** Mọi mục của bot theo thứ tự hiện, bat = có gửi mục này. */
  phan: { id: string; bat: boolean }[];
  /** Giờ gửi trong các mốc của lịch chung; null = mọi mốc (mốc mới thêm vào lịch chung cũng gửi). */
  gio: string[] | null;
  /** Thứ gửi: 0 = Chủ nhật … 6 = thứ Bảy. */
  thu: number[];
  kieu: 'the' | 'anh';
};
export type BotCaiDatMap = Record<BotId, BotCaiDat>;
const MOI_THU = [0, 1, 2, 3, 4, 5, 6];
const HINH: Record<BotId, [BotIcon, BotMau]> = {
  tong: ['bieu-do', 'xanh'], sale: ['dien-thoai', 'la'], cskh: ['tai-nghe', 'lam'], mkt: ['loa', 'cam'], vandon: ['xe-tai', 'tim'], viec: ['viec', 'duong'], hop: ['lich', 'ngoc'], 'canh-bao': ['coi', 'do'],
};
/** Bot Vận đơn mặc định chỉ gửi 17h (ý sếp 05/12/2026: "hằng ngày báo cáo vận đơn này gửi 1 lần là 17h thôi"); các bot khác gửi mọi mốc. */
const GIO_MAC_DINH: Partial<Record<BotId, string[]>> = { vandon: ['17:00'] };
export const macDinhBot = (id: BotId): BotCaiDat => ({
  ten: BOTS[id].name, icon: HINH[id][0], mau: HINH[id][1], bat: true, phan: PHAN_BOT[id].map((p) => ({ id: p.id, bat: true })), gio: GIO_MAC_DINH[id] ? [...GIO_MAC_DINH[id]] : null, thu: [...MOI_THU], kieu: 'the',
});
export const macDinhMap = (): BotCaiDatMap => Object.fromEntries(BOT_IDS.map((id) => [id, macDinhBot(id)])) as BotCaiDatMap;

const GIO_RE = /^([01]\d|2[0-3]):(00|15|30|45)$/;
const vat = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
/** Mục đã lưu theo thứ tự đã lưu; mục mới thêm vào danh mục sau này đứng cuối và bật. */
function docPhan(id: BotId, v: unknown): BotCaiDat['phan'] {
  const biet = new Set(PHAN_BOT[id].map((p) => p.id)), out: BotCaiDat['phan'] = [];
  for (const x of Array.isArray(v) ? v : []) { const o = vat(x); if (typeof o.id === 'string' && biet.delete(o.id)) out.push({ id: o.id, bat: o.bat !== false }); }
  for (const p of PHAN_BOT[id]) if (biet.has(p.id)) out.push({ id: p.id, bat: true });
  return out.some((p) => p.bat) ? out : out.map((p) => ({ ...p, bat: true }));
}
const docThu = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b) : []);
const tenGon = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 30) : '');

const docGio = (v: unknown) => { const g = Array.isArray(v) ? [...new Set(v.filter((t): t is string => typeof t === 'string' && GIO_RE.test(t)))].sort() : []; return g.length ? g : null; };

function docBot(id: BotId, v: unknown): BotCaiDat {
  const d = macDinhBot(id), o = vat(v), thu = docThu(o.thu);
  return {
    ten: tenGon(o.ten) || d.ten,
    icon: (BOT_ICONS as readonly unknown[]).includes(o.icon) ? o.icon as BotIcon : d.icon,
    mau: (BOT_MAUS as readonly unknown[]).includes(o.mau) ? o.mau as BotMau : d.mau,
    bat: o.bat !== false,
    phan: docPhan(id, o.phan),
    gio: o.gio === null ? null : docGio(o.gio) ?? d.gio,
    thu: thu.length ? thu : d.thu,
    kieu: o.kieu === 'anh' ? 'anh' : 'the',
  };
}
/** Đọc kho: thiếu, hỏng hoặc chưa chỉnh thì mặc định. */
export function docCaiDat(raw: unknown): BotCaiDatMap {
  let v = raw;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = null; } }
  const bots = vat(vat(v).bots);
  return Object.fromEntries(BOT_IDS.map((id) => [id, docBot(id, bots[id])])) as BotCaiDatMap;
}

/** Kiểm dữ liệu trang cài đặt gửi lên. gioChon: các mốc bot này chọn được; chọn đủ mọi mốc thì lưu null (theo lịch chung). */
export function kiemBot(id: BotId, v: unknown, gioChon: readonly string[]): BotCaiDat {
  const o = vat(v), loi = (t: string): never => { throw new Error(t); };
  if (!tenGon(o.ten)) loi('Đặt tên cho bot (tối đa 30 ký tự).');
  if (!(BOT_ICONS as readonly unknown[]).includes(o.icon) || !(BOT_MAUS as readonly unknown[]).includes(o.mau)) loi('Hình hoặc màu của bot không hợp lệ.');
  if (typeof o.bat !== 'boolean') loi('Thiếu công tắc bật, tắt bot.');
  const phan = Array.isArray(o.phan) ? o.phan.map(vat) : loi('Thiếu danh sách mục báo cáo.');
  if (phan.some((p) => typeof p.bat !== 'boolean' || !PHAN_BOT[id].some((x) => x.id === p.id))) loi('Có mục báo cáo không còn, tải lại trang rồi lưu lại.');
  if (!phan.some((p) => p.bat)) loi('Chọn ít nhất một mục báo cáo, hoặc tắt bot.');
  let gio: string[] | null = null;
  if (laBotBaoCao(id) && o.gio !== null && o.gio !== undefined) {
    if (!Array.isArray(o.gio) || o.gio.some((t) => !gioChon.includes(t as string))) loi('Giờ gửi chỉ chọn trong các mốc đang có.');
    if (!(o.gio as string[]).length) loi('Chọn ít nhất một giờ gửi, hoặc tắt bot.');
    gio = [...new Set(o.gio as string[])].sort();
    if (gioChon.every((t) => gio!.includes(t))) gio = null;
  }
  const thu = docThu(o.thu);
  if (!thu.length) loi('Chọn ít nhất một ngày gửi, hoặc tắt bot.');
  return docBot(id, { ...o, gio, thu });
}

/** Mốc giờ một bot báo cáo chọn được: mọi mốc báo cáo sếp của lịch chung; Sale và Marketing thêm mốc "hôm qua". Bot chữ không chọn ở đây. */
export function gioChonDuoc(id: BotId, boss: { times: readonly string[]; yesterdayTime: string | null }): string[] {
  if (!laBotBaoCao(id)) return [];
  return [...new Set([...boss.times, ...(coHomQua(id) && boss.yesterdayTime ? [boss.yesterdayTime] : [])])].sort();
}
/** Lịch chung bỏ hết các mốc bot đang chọn thì bot theo mọi mốc còn lại (Vận đơn: mốc cuối ngày), để đổi lịch chung không làm bot im. */
export const theoLich = (m: BotCaiDatMap, boss: { times: readonly string[]; yesterdayTime: string | null }): BotCaiDatMap =>
  Object.fromEntries(BOT_IDS.map((id) => { const c = m[id]; if (!c.gio) return [id, c]; const co = gioChonDuoc(id, boss), gio = c.gio.filter((t) => co.includes(t)); return [id, { ...c, gio: gio.length ? gio : id === 'vandon' && co.length ? co.slice(-1) : null }]; })) as BotCaiDatMap;

/** Đang im tới lúc nào: giờ ISO, 'vo-han', hoặc null khi không im, đã hết giờ, dữ liệu hỏng (hỏng thì thà gửi còn hơn mất báo cáo). */
export function docIm(raw: unknown, now: number): string | null {
  let v = raw;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = null; } }
  const den = vat(v).den;
  return den === IM_VO_HAN ? den : typeof den === 'string' && Date.parse(den) > now ? den : null;
}
/** Kiểm giờ trang gửi lên: null = bật lại. */
export function kiemIm(den: unknown, now: number): string | null {
  if (den === null) return null;
  if (den === IM_VO_HAN) return den;
  const t = typeof den === 'string' ? Date.parse(den) : NaN;
  if (!Number.isFinite(t)) throw new Error('Giờ tạm im không hợp lệ.');
  if (t <= now) throw new Error('Giờ tạm im phải sau lúc này.');
  if (t > now + IM_TOI_DA_NGAY * 86400000) throw new Error(`Tạm im tối đa ${IM_TOI_DA_NGAY} ngày. Muốn lâu hơn thì chọn tới khi bật lại.`);
  return new Date(t).toISOString();
}
/** Cài đặt dùng để gửi lúc đang im: mọi bot coi như tắt, cài đặt đã lưu giữ nguyên. */
export const botIm = (m: BotCaiDatMap): BotCaiDatMap => Object.fromEntries(BOT_IDS.map((id) => [id, { ...m[id], bat: false }])) as BotCaiDatMap;

const thuCua = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
/** Bot có gửi vào mốc giờ này của ngày này không (day: YYYY-MM-DD giờ VN). */
export const botGui = (c: BotCaiDat, time: string, day: string) => c.bat && (!c.gio || c.gio.includes(time)) && c.thu.includes(thuCua(day));
export const botGuiNgay = (c: BotCaiDat, day: string) => c.bat && c.thu.includes(thuCua(day));
export const phanBat = (c: BotCaiDat, id: string) => c.phan.some((p) => p.id === id && p.bat);

/** Lần gửi kế tiếp trong 7 ngày tới; null = bot tắt hoặc không có mốc nào. gios: mọi mốc bot này chọn được. */
export function lanToi(c: BotCaiDat, gios: readonly string[], day: string, time: string): { day: string; time: string } | null {
  const gio = (c.gio ?? gios).filter((t) => gios.includes(t)).sort();
  for (let i = 0; i < 8; i++) {
    const d = new Date(Date.parse(`${day}T00:00:00Z`) + i * 86400000).toISOString().slice(0, 10), t = gio.find((x) => i > 0 || x > time);
    if (t && botGuiNgay(c, d)) return { day: d, time: t };
  }
  return null;
}

/** Thẻ báo cáo theo giờ: chỉ giữ mục đang bật, xếp theo thứ tự đã chọn. Các ô số đứng liền nhau gom vào một mục ô. null = không còn gì để gửi. */
export function locPhan(b: BaoCao, c: BotCaiDat): BaoCao | null {
  const muc: BaoCaoMuc[] = [], con = [...b.muc];
  let khoi: { id: string; kieu: 'o'; ten: string; o: BaoCaoO[] } | null = null;
  const boPhan = ({ phan: _phan, ...o }: BaoCaoO): BaoCaoO => o;
  for (const p of c.phan) {
    const oSo = con.flatMap((m) => (m.kieu === 'o' ? m.o.filter((o) => o.phan === p.id) : [])), m = con.find((x) => x.kieu !== 'o' && x.id === p.id);
    if (!p.bat || (!oSo.length && !m)) continue;
    if (oSo.length) {
      // Máy chủ chat nhận tối đa 6 ô một mục.
      if (!khoi || khoi.o.length + oSo.length > 6) { const n: number = muc.filter((x) => x.kieu === 'o').length; khoi = { id: n ? `so-${n + 1}` : 'so', kieu: 'o', ten: 'Số chính', o: [] }; muc.push(khoi); }
      khoi.o.push(...oSo.map(boPhan));
    }
    if (m) { muc.push(m); khoi = null; }
  }
  return muc.length ? { ...b, muc } : null;
}

/** Hình của các bot gửi kèm danh bạ cho máy chủ chat (tên phòng, hình trong app). */
export type BotVe = { id: BotId; ten: string; icon: BotIcon; mau: BotMau };
export const botVe = (m: BotCaiDatMap): BotVe[] => BOT_IDS.map((id) => ({ id, ten: m[id].ten, icon: m[id].icon, mau: m[id].mau }));
/** Máy chủ chat đọc danh sách trên; phần tử hỏng thì bỏ. */
export function docBotVe(v: unknown): BotVe[] {
  return (Array.isArray(v) ? v : []).flatMap((x) => { const o = vat(x); return isBotId(o.id) ? [{ id: o.id, ...(({ ten, icon, mau }) => ({ ten, icon, mau }))(docBot(o.id, o)) }] : []; });
}

/** Các lần đã gửi, mới nhất trước. */
export type LanGui = { at: string; nguoi: number; loi: number; kieu: 'the' | 'anh' | 'chu' };
export type DaGui = Partial<Record<BotId, LanGui[]>>;
export const GIU_LAN = 12;
export function docDaGui(raw: unknown): DaGui {
  let v = raw;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = null; } }
  const o = vat(v), out: DaGui = {};
  for (const id of BOT_IDS) {
    const ds = (Array.isArray(o[id]) ? o[id] as unknown[] : []).map(vat).filter((x) => typeof x.at === 'string' && Number.isFinite(Number(x.nguoi)))
      .map((x): LanGui => ({ at: x.at as string, nguoi: Number(x.nguoi), loi: Number(x.loi) || 0, kieu: x.kieu === 'anh' || x.kieu === 'chu' ? x.kieu : 'the' }));
    if (ds.length) out[id] = ds.slice(0, GIU_LAN);
  }
  return out;
}
/** Gộp kết quả của một lượt vào sổ: mỗi bot một dòng. */
export type LuotGui = { bot: BotId; nguoi: string; ok: boolean; kieu: LanGui['kieu'] };
export function themLanGui(cu: DaGui, luot: LuotGui[], at: string): DaGui {
  const out = { ...cu };
  for (const id of BOT_IDS) {
    const x = luot.filter((l) => l.bot === id);
    if (!x.length) continue;
    const toi = new Set(x.filter((l) => l.ok).map((l) => l.nguoi)), loi = new Set(x.filter((l) => !l.ok && !toi.has(l.nguoi)).map((l) => l.nguoi));
    out[id] = [{ at, nguoi: toi.size, loi: loi.size, kieu: (x.find((l) => l.ok) ?? x[0]).kieu }, ...(cu[id] ?? [])].slice(0, GIU_LAN);
  }
  return out;
}
