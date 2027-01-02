// Cảnh báo đặt tay (anh Vũ 28/12/2026: "cái này cũng nên cho set thủ công chứ"; plan 2026-12-28-canh-bao-dat-tay). Phần thuần: web, máy chủ và test dùng chung,
// nên danh sách "ai đang bị báo" và tin xem trước ở trang Cảnh báo đúng bằng thứ sẽ gửi.
import { NGUONG_MAC_DINH, type Nguong } from '@/lib/shared/close-rate';

export type BoPhanCb = 'sale' | 'cskh' | 'mkt';
export const TEN_BO_PHAN: Record<BoPhanCb, string> = { sale: 'Sale', cskh: 'CSKH', mkt: 'MKT' };
export type ChiSoCb = 'chot' | 'hoan' | 'huy' | 'goi' | 'kpi' | 'gia';
type MoTa = {
  ten: string; boPhan: readonly BoPhanCb[]; donVi: '%' | 'cuộc' | 'nghìn'; /** true: báo khi dưới ngưỡng; false: báo khi từ ngưỡng trở lên. */ duoi: boolean;
  /** Đơn vị của số mẫu; null = không xét số mẫu tối thiểu. */ mau: string | null; toiDa: number; macDinh: { nguong: number; mau: number }; cach: string;
};
export const CHI_SO_CB: Record<ChiSoCb, MoTa> = {
  chot: { ten: 'Tỉ lệ chốt', boPhan: ['sale'], donVi: '%', duoi: true, mau: 'số', toiDa: 100, macDinh: { nguong: NGUONG_MAC_DINH.chot, mau: 10 }, cach: 'Hôm nay, theo cách tính tỉ lệ chốt mặc định của công ty, như trang Tổng quan Sale' },
  hoan: { ten: 'Tỉ lệ hoàn', boPhan: ['sale', 'cskh'], donVi: '%', duoi: false, mau: 'đơn', toiDa: 100, macDinh: { nguong: NGUONG_MAC_DINH.hoan, mau: 20 }, cach: 'Từ đầu tháng, theo cách tính tỉ lệ hoàn mặc định của công ty' },
  huy: { ten: 'Tỉ lệ hủy', boPhan: ['sale', 'cskh'], donVi: '%', duoi: false, mau: 'đơn', toiDa: 100, macDinh: { nguong: NGUONG_MAC_DINH.huy, mau: 20 }, cach: 'Từ đầu tháng: đơn hủy ÷ đơn lên' },
  goi: { ten: 'Số cuộc gọi trong ngày', boPhan: ['cskh'], donVi: 'cuộc', duoi: true, mau: null, toiDa: 1000, macDinh: { nguong: 30, mau: 0 }, cach: 'Hôm nay, đếm theo ghi chú Pancake. Ghi chú có thể về trễ tới vài giờ nên số lúc này có thể thấp hơn thật' },
  kpi: { ten: 'Doanh thu so với tiến độ KPI', boPhan: ['sale', 'cskh'], donVi: '%', duoi: true, mau: null, toiDa: 500, macDinh: { nguong: 80, mau: 0 }, cach: 'Doanh thu tháng này ÷ phần KPI tháng phải có đến hôm nay. Người chưa đặt KPI thì không xét' },
  gia: { ten: 'Chi phí cho một số', boPhan: ['mkt'], donVi: 'nghìn', duoi: false, mau: 'số', toiDa: 100_000, macDinh: { nguong: 130, mau: 10 }, cach: 'Hôm nay: chi phí quảng cáo ÷ số về, như trang Marketing. Tính theo nghìn đồng' },
};
export const CHI_SO_IDS = Object.keys(CHI_SO_CB) as ChiSoCb[];
/** Ba chỉ số dùng ngưỡng chung: đổi ở đây thì màu đỏ trên web và báo cáo sếp đổi theo. */
export type ChiSoChung = keyof Nguong;
export const laChung = (c: ChiSoCb): c is ChiSoChung => c === 'chot' || c === 'hoan' || c === 'huy';

export type CanhBao = {
  id: string; chiSo: ChiSoCb; boPhan: BoPhanCb; /** Chỉ dùng khi chỉ số không thuộc ngưỡng chung, hoặc cảnh báo này có ngưỡng riêng. */ nguong: number; mau: number;
  /** Chỉ số chung nhưng cảnh báo này báo theo `nguong` của nó; màu đỏ trên web không đổi (sếp 01/01/2027: báo Sale chốt dưới 38%, đỏ vẫn 40%). */ rieng?: true;
  /** Rỗng = tất cả. */ team: string[]; pos: string[]; nhanVien: boolean; leader: boolean; sep: boolean; gio: string[]; bat: boolean;
};
export type CauHinhCb = { nguong: Nguong; ds: CanhBao[] };
export type DongSu = { luc: string; boi: string; chu: string };
export const CANH_BAO_KEY = 'canh_bao_v1', DA_GUI_KEY = 'canh_bao_da_gui_v1';
export const GIO_CB = ['08:00', '10:00', '12:00', '15:00', '17:00', '20:00'] as const;
export const TOI_DA_CB = 20;
const ID_RE = /^[a-z0-9-]{1,40}$/, MA_RE = /^[\w:-]{1,80}$/;

export const canhBaoMoi = (id: string, chiSo: ChiSoCb = 'chot', boPhan: BoPhanCb = CHI_SO_CB[chiSo].boPhan[0], gio: string[] = ['17:00']): CanhBao =>
  ({ id, chiSo, boPhan, ...CHI_SO_CB[chiSo].macDinh, team: [], pos: [], nhanVien: false, leader: true, sep: false, gio, bat: false });
/** Chưa ai đặt: sáu cảnh báo soạn sẵn, tất cả đang tắt; ngưỡng chung đúng số web đang dùng. */
export const macDinhCb = (): CauHinhCb => ({
  nguong: { ...NGUONG_MAC_DINH },
  ds: [canhBaoMoi('chot-sale', 'chot', 'sale', ['10:00', '15:00', '17:00']), canhBaoMoi('hoan-sale', 'hoan', 'sale'), canhBaoMoi('huy-sale', 'huy', 'sale'),
    canhBaoMoi('goi-cskh', 'goi', 'cskh'), canhBaoMoi('kpi-cskh', 'kpi', 'cskh', ['08:00']), canhBaoMoi('gia-mkt', 'gia', 'mkt', ['12:00', '17:00'])],
});

const laObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const so = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v * 10) / 10 : null);
const dsMa = (v: unknown, dung: (x: string) => boolean): string[] | null => (Array.isArray(v) && v.length <= 100 && v.every((x) => typeof x === 'string' && dung(x)) ? [...new Set(v as string[])].sort() : null);
/** Kiểm cấu hình gửi lên hoặc đọc từ kho. Sai chỗ nào cũng trả null, không tự sửa. */
export function kiemCauHinh(v: unknown): CauHinhCb | null {
  if (!laObj(v) || !laObj(v.nguong) || !Array.isArray(v.ds) || v.ds.length > TOI_DA_CB) return null;
  const chot = so(v.nguong.chot, 100), hoan = so(v.nguong.hoan, 100), huy = so(v.nguong.huy, 100);
  if (chot === null || hoan === null || huy === null) return null;
  const ds: CanhBao[] = [];
  for (const x of v.ds as unknown[]) {
    if (!laObj(x) || typeof x.id !== 'string' || !ID_RE.test(x.id) || ds.some((d) => d.id === x.id)) return null;
    const chiSo = CHI_SO_IDS.find((c) => c === x.chiSo), mt = chiSo && CHI_SO_CB[chiSo], boPhan = mt?.boPhan.find((b) => b === x.boPhan);
    if (!chiSo || !mt || !boPhan) return null;
    const nguong = so(x.nguong, mt.toiDa), mau = so(x.mau, 10_000), team = dsMa(x.team, (t) => MA_RE.test(t)), pos = dsMa(x.pos, (t) => MA_RE.test(t)), gio = dsMa(x.gio, (g) => (GIO_CB as readonly string[]).includes(g));
    if (nguong === null || mau === null || !Number.isInteger(mau) || !team || !pos || !gio) return null;
    if ([x.nhanVien, x.leader, x.sep, x.bat].some((b) => typeof b !== 'boolean') || (x.rieng !== undefined && typeof x.rieng !== 'boolean')) return null;
    ds.push({ id: x.id, chiSo, boPhan, nguong, mau, team, pos, gio, nhanVien: x.nhanVien as boolean, leader: x.leader as boolean, sep: x.sep as boolean, bat: x.bat as boolean, ...(x.rieng && laChung(chiSo) ? { rieng: true as const } : {}) });
  }
  return { nguong: { chot, hoan, huy }, ds };
}

export const nguongCua = (c: Pick<CauHinhCb, 'nguong'>, a: CanhBao) => (laChung(a.chiSo) && !a.rieng ? c.nguong[a.chiSo] : a.nguong);
export const tenCb = (a: Pick<CanhBao, 'chiSo' | 'boPhan'>) => `${CHI_SO_CB[a.chiSo].ten} ${TEN_BO_PHAN[a.boPhan]}`;
export const chuSo = (n: number, le = 1) => (Math.round(n * 10 ** le) / 10 ** le).toLocaleString('vi-VN');
export const giaTri = (c: ChiSoCb, v: number) => `${chuSo(v)}${CHI_SO_CB[c].donVi === '%' ? '%' : ` ${CHI_SO_CB[c].donVi}`}`;
export const mucBao = (a: CanhBao, nguong: number) => `${CHI_SO_CB[a.chiSo].duoi ? 'dưới' : 'từ'} ${giaTri(a.chiSo, nguong)}`;

export type SoNguoi = { id: string; ten: string; team: string[]; v: number; /** Số mẫu, null khi chỉ số không có mẫu. */ mau: number | null };
/** Người trong phạm vi của cảnh báo (đã lọc POS lúc đọc số). */
export const trongPhamVi = (a: CanhBao, ds: readonly SoNguoi[]) => (a.team.length ? ds.filter((n) => n.team.some((t) => a.team.includes(t))) : [...ds]);
/** Ai bị báo, nặng nhất trước. So bằng số chưa làm tròn: 39,96% vẫn là dưới 40%. */
export function biBao(a: CanhBao, nguong: number, ds: readonly SoNguoi[]): SoNguoi[] {
  const { duoi, mau } = CHI_SO_CB[a.chiSo];
  return trongPhamVi(a, ds).filter((n) => (mau === null || (n.mau ?? 0) >= Math.max(1, a.mau)) && (duoi ? n.v < nguong : n.v >= nguong))
    .sort((x, y) => (duoi ? x.v - y.v : y.v - x.v) || x.ten.localeCompare(y.ten, 'vi'));
}

/** Tài khoản có thể nhận: minh = mã POS của chính họ, xem = mọi mã họ được xem (team mình), theo lib/auth/pham-vi.ts. */
export type NguoiNhan = { uid: string; ten: string; vai: 'nhan_vien' | 'leader' | 'sep'; minh: string[]; xem: string[] };
/** bao, minh: đúng những người có trong text, để dựng thẻ (lib/canh-bao/the.ts) mà không lọc lại quyền. */
export type TinCb = { uid: string; ten: string; vai: NguoiNhan['vai']; text: string; bao?: SoNguoi[]; minh?: SoNguoi };
const CAU: Record<ChiSoCb, (v: string, mau: string) => string> = {
  chot: (v, m) => `Hôm nay bạn chốt ${v} trong ${m} số. Xem lại các số chưa chốt nhé.`,
  hoan: (v, m) => `Tháng này ${v} trong ${m} đơn của bạn bị hoàn. Gọi xác nhận kỹ trước khi gửi nhé.`,
  huy: (v, m) => `Tháng này ${v} trong ${m} đơn của bạn bị hủy. Xem lại lý do hủy nhé.`,
  goi: (v) => `Hôm nay web mới thấy ${v} bạn đã ghi. Ghi chú có thể về trễ, nếu đã gọi thì nhớ ghi chú trên Pancake.`,
  kpi: (v) => `Bạn đang đạt ${v} tiến độ KPI tính tới hôm nay.`,
  gia: (v, m) => `Hôm nay mỗi số của bạn tốn ${v} đồng, tính trên ${m} số về.`,
};
const DONG_TOI_DA = 12;
const dongNguoi = (a: CanhBao, ds: SoNguoi[]) => {
  const dv = CHI_SO_CB[a.chiSo].mau, ra = ds.slice(0, DONG_TOI_DA).map((n) => `• ${n.ten}: ${giaTri(a.chiSo, n.v)}${dv ? ` (${chuSo(n.mau ?? 0, 0)} ${dv})` : ''}`);
  if (ds.length > DONG_TOI_DA) ra.push(`• và ${ds.length - DONG_TOI_DA} người khác`);
  return ra;
};
/** Mọi tin của một lượt. Nhân viên chỉ nhận số của mình; leader, mentor chỉ thấy người mình được xem, trừ chính mình; sếp thấy gộp cả bộ phận. */
export function soanTin(a: CanhBao, nguong: number, ds: readonly SoNguoi[], nhan: readonly NguoiNhan[]): TinCb[] {
  const bao = biBao(a, nguong, ds), ra: TinCb[] = [];
  if (!bao.length) return ra;
  const { duoi } = CHI_SO_CB[a.chiSo], tieuDe = `${tenCb(a)} ${mucBao(a, nguong)}`;
  for (const n of nhan) {
    if (n.vai !== 'sep' && a.nhanVien) for (const b of bao.filter((x) => n.minh.includes(x.id)).slice(0, 1))
      ra.push({ uid: n.uid, ten: n.ten, vai: 'nhan_vien', minh: b, text: `${CHI_SO_CB[a.chiSo].ten} của bạn\n${CAU[a.chiSo](giaTri(a.chiSo, b.v), chuSo(b.mau ?? 0, 0))}\nMức đặt ra: ${duoi ? 'từ' : 'dưới'} ${giaTri(a.chiSo, nguong)}${duoi ? ' trở lên' : ''}.` });
    const thay = n.vai === 'sep' ? (a.sep ? bao : []) : n.vai === 'leader' && a.leader ? bao.filter((x) => n.xem.includes(x.id) && !n.minh.includes(x.id)) : [];
    if (thay.length) ra.push({ uid: n.uid, ten: n.ten, vai: n.vai, bao: thay, text: `${tieuDe}: ${thay.length} người\n${dongNguoi(a, thay).join('\n')}` });
  }
  return ra;
}

/** Câu lịch sử: so hai cấu hình, mỗi chỗ đổi một câu. */
export function moTaSua(cu: CauHinhCb, moi: CauHinhCb, tenTeam: (id: string) => string = (x) => x, tenPos: (id: string) => string = (x) => x): string[] {
  const ra: string[] = [], bt = (b: boolean) => (b ? 'bật' : 'tắt');
  for (const k of ['chot', 'hoan', 'huy'] as const) if (cu.nguong[k] !== moi.nguong[k]) ra.push(`${CHI_SO_CB[k].ten}: ngưỡng chung ${giaTri(k, cu.nguong[k])} thành ${giaTri(k, moi.nguong[k])}`);
  for (const m of moi.ds) {
    const c = cu.ds.find((x) => x.id === m.id), t = tenCb(m);
    if (!c) { ra.push(`Thêm ${t}`); continue; }
    if (tenCb(c) !== t) ra.push(`${tenCb(c)} đổi thành ${t}`);
    if (c.chiSo === m.chiSo && (laChung(m.chiSo) ? !!(c.rieng || m.rieng) : true) && (c.nguong !== m.nguong || !c.rieng !== !m.rieng))
      ra.push(laChung(m.chiSo) && !m.rieng ? `${t}: về ngưỡng chung` : `${t}: ngưỡng${m.rieng ? ' riêng' : ''} ${giaTri(m.chiSo, nguongCua(cu, c))} thành ${giaTri(m.chiSo, m.nguong)}`);
    if (c.chiSo === m.chiSo && c.mau !== m.mau) ra.push(`${t}: số tối thiểu ${c.mau} thành ${m.mau}`);
    const ds = (a: string[], b: string[], ten: (x: string) => string) => { if (a.join() !== b.join()) ra.push(`${t}: ${b.length ? b.map(ten).join(', ') : 'tất cả'}`); };
    ds(c.team, m.team, tenTeam); ds(c.pos, m.pos, tenPos);
    if (c.gio.join() !== m.gio.join()) ra.push(`${t}: giờ gửi ${m.gio.length ? m.gio.join(', ') : 'chưa chọn'}`);
    for (const [k, chu] of [['nhanVien', 'gửi chính nhân viên'], ['leader', 'gửi leader, mentor'], ['sep', 'gửi sếp']] as const) if (c[k] !== m[k]) ra.push(`${t}: ${bt(m[k])} ${chu}`);
    if (c.bat !== m.bat) ra.push(`${m.bat ? 'Bật' : 'Tắt'} cảnh báo ${t}`);
  }
  for (const c of cu.ds) if (!moi.ds.some((m) => m.id === c.id)) ra.push(`Xoá ${tenCb(c)}`);
  return ra;
}

/** Lượt gửi còn trễ được bao lâu: web tắt đúng phút hẹn thì trong khoảng này vẫn gửi bù, quá thì bỏ. */
export const TRE_PHUT = 15;
const phut = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Đã qua giờ hẹn bao nhiêu phút (âm: chưa tới). */
export const phutTre = (hen: string, gio: string) => phut(gio) - phut(hen);
/** Khung giờ đang tới của một cảnh báo; null = lúc này không gửi. Giờ gửi chỉ chọn được 8h–20h nên ban đêm luôn yên. */
export const khungCua = (a: CanhBao, gio: string): string | null => (a.bat && (a.nhanVien || a.leader || a.sep) ? a.gio.find((g) => phutTre(g, gio) >= 0 && phutTre(g, gio) < TRE_PHUT) ?? null : null);
/** Mỗi người đúng một tin cho một cảnh báo: leader vừa bị báo vừa có người trong team bị báo thì gộp hai phần vào một tin. */
export type TinGop = Pick<TinCb, 'uid' | 'text' | 'bao' | 'minh'>;
export function gopTin(tin: readonly TinCb[]): TinGop[] {
  const ra = new Map<string, TinGop>();
  for (const { uid, text, bao, minh } of tin) {
    const c = ra.get(uid);
    ra.set(uid, { uid, text: c ? `${c.text}\n\n${text}` : text, bao: bao ?? c?.bao, minh: minh ?? c?.minh });
  }
  return [...ra.values()];
}
