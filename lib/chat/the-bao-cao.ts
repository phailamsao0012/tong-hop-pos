// Thẻ báo cáo trong app (anh Vũ 22/12/2026: "báo cáo giờ t không muốn là ảnh, muốn là những thông tin có sự liên kết, có thể tương tác,
// ấn vào là ra thông tin chi tiết, có thể chuyển tiếp cho nhân sự khác"). Dữ liệu là chữ thật, chia thành từng mục; mỗi dòng có thể có đường dẫn
// trong app (den). Phần thuần: web tổng, máy chủ chat và test dùng chung; máy chủ kiểm lại ở chat/lib/the-bao-cao.ts.
// Tin lưu dạng kind='zbs' với payload.baoCao: app cũ (Build 20) đọc phần thẻ gọn 5 dòng, app mới đọc baoCao đủ mục.
import { BOTS, type BotId } from './bot';

/** Số điện thoại đầy đủ: máy chủ chat từ chối thẻ có số này, nên chữ người khác gõ (tên việc, tên họp) phải che trước khi đưa vào thẻ. */
export const SDT = /(?<![\d+])(?:\+?84|0)(?:[\s.-]?\d){8,10}(?!\d)/;
export const cheSdt = (t: string) => t.replace(new RegExp(SDT.source, 'g'), 'số đã ẩn');

export type Sac = 'tot' | 'xau';
/** Mức của một ô số hay một dòng (anh Vũ 23/12/2026: "k thấy được cái nào nên chú ý, cái nào tốt, xấu cái nào cần cải thiện"; anh chọn thẻ kiểu B,
 *  khối có tab). Web gán mức, app chỉ tô: tốt xanh, theo dõi cam, xấu đỏ. Luật gán ở lib/zalo/the-bao-cao.ts. App Build 22 trở về trước bỏ qua
 *  các trường thêm ngày này (tt, ly, kpi, nhom, ngan, c, cot, tab, ten và so của dòng chú ý) và vẽ theo trường cũ như trước. */
export type Muc3 = 'tot' | 'theo-doi' | 'xau';
export const MUC3: readonly Muc3[] = ['tot', 'theo-doi', 'xau'];
/** Tiến độ KPI tháng của một ô số, theo phần trăm một số lẻ: dat = đã đạt, can = phải đạt tính cả ngày của số, cham = đang chậm, t = "đã đạt/KPI" bằng tiền. */
export type BaoCaoKpi = { dat: number; can: number; cham?: true; t?: string };
/** Ô của bảng theo cột: sac = màu chữ theo mức (chữ có dấu + − đầu thì app vẽ ▲ ▼), nen = ô xấu tô nền đỏ. */
export type BaoCaoCot = { t: string; sac?: Muc3; nen?: true };
/** Giới hạn của bảng theo cột, web và máy chủ chat dùng chung. */
export const MAX_COT = 7;
/** Cỡ lớn nhất của một thẻ (JSON, byte) mà máy chủ chat nhận. Trước 23/12/2026 là 24 KB; bảng theo cột làm thẻ nặng thêm khoảng 40% nên nâng lên 40 KB
 *  (thân yêu cầu gửi thẻ tối đa 64 KB, chat/app.ts). Web tự bỏ bớt bảng theo cột khi vượt (vuaCo) nên không thẻ nào bị từ chối vì cỡ. */
export const MAX_BAO_CAO = 40 * 1024;
/** Ô số lớn đầu thẻ. phan: mã mục để bật tắt ở cài đặt bot (lib/chat/bot-cai-dat.ts), bỏ trước khi gửi. tt = mức, ly = lý do ngắn của mức xấu. */
export type BaoCaoO = { phan?: string; nhan: string; so: string; lech?: string; sac?: Sac; phu?: string; do?: boolean; den?: string; tt?: Muc3; ly?: string; kpi?: BaoCaoKpi };
/** Một dòng: tên bên trái, số chính bên phải; phu = dòng nhỏ dưới tên, lech = số nhỏ dưới số chính, chip = nhãn (vd "Chốt 35,3%", xau = đỏ).
 *  Thẻ kiểu B: nhom = tên team đi kèm tên, c = các ô theo cột của mục (đủ cot.length − 1 ô), tt = mức của cả dòng,
 *  ngan = tên ngắn hiện ở cột tên của bảng theo cột (tên ngắn của POS, lib/shared/pos-short.ts); ten vẫn là tên đủ. */
export type BaoCaoDong = { ten: string; so?: string; phu?: string; lech?: string; sac?: Sac; chip?: { t: string; xau?: boolean }; den?: string; tt?: Muc3; nhom?: string; ngan?: string; c?: BaoCaoCot[] };
/** Dòng cảnh báo: t = câu đủ (app cũ); thẻ kiểu B vẽ ten bên trái (kèm nhom) và so bên phải. */
export type BaoCaoChuY = { t: string; den?: string; ten?: string; nhom?: string; so?: string };
export type BaoCaoMuc =
  | { id: string; kieu: 'o'; ten: string; o: BaoCaoO[] }
  /** hien: số dòng hiện sẵn, còn lại bấm "Xem hết". cot: tiêu đề cột (cột đầu là cột tên), có cot thì dòng nào cũng có c. tab: nhãn tab ngắn. */
  | { id: string; kieu: 'dong'; ten: string; dong: BaoCaoDong[]; hien?: number; ghiChu?: string; cot?: string[]; tab?: string }
  | { id: string; kieu: 'chu-y'; ten: string; dong: BaoCaoChuY[] };
export type BaoCao = { v: 1; loai: BotId; ngay: string; tieuDe: string; phu: string; muc: BaoCaoMuc[]; ghiChu?: string; nut: { ten: string; den: string }[] };

type Dong5 = { label: string; value: string; alert?: true };
/** Tối đa 5 dòng cho thẻ gọn: các ô số trước, rồi "Cần chú ý", rồi các dòng đầu của bảng kế. Chỉ lấy từ các mục có trong thẻ. */
export function dongGon(b: BaoCao): Dong5[] {
  const out: Dong5[] = [];
  const them = (label: string, value: string, alert?: boolean) => { if (label && value && out.length < 5) out.push({ label: label.slice(0, 60), value: value.slice(0, 100), ...(alert ? { alert: true as const } : {}) }); };
  for (const m of b.muc) if (m.kieu === 'o') for (const o of m.o) them(o.nhan, [o.so, o.lech ? `(${o.lech})` : ''].filter(Boolean).join(' '), o.do);
  for (const m of b.muc) if (m.kieu === 'chu-y' && m.dong.length) them(m.ten, m.dong.length === 1 ? m.dong[0].t : `${m.dong.length} mục`, true);
  for (const m of b.muc) if (m.kieu === 'dong') for (const d of m.dong) them(d.ten, [d.so, d.lech ? `(${d.lech})` : '', d.so ? '' : d.chip?.t ?? ''].filter(Boolean).join(' '), d.chip?.xau);
  return out.length ? out : [{ label: b.tieuDe, value: 'Mở để xem' }];
}

const coThe = (b: BaoCao) => new TextEncoder().encode(JSON.stringify(b)).length;
/** Thẻ vượt cỡ máy chủ chat nhận thì bỏ dần bảng theo cột (cot, c, ngan), mục nhiều dòng nhất trước: app vẽ các dòng đó kiểu cũ, không mất số nào. */
export function vuaCo(b: BaoCao, max = MAX_BAO_CAO - 1024): BaoCao {
  let out = b;
  while (coThe(out) > max) {
    let i = -1, n = 0;
    out.muc.forEach((m, j) => { if (m.kieu === 'dong' && m.cot && m.dong.length > n) { i = j; n = m.dong.length; } });
    if (i < 0) break;
    out = { ...out, muc: out.muc.map((m, j) => { if (j !== i || m.kieu !== 'dong') return m; const { cot: _cot, ...con } = m; return { ...con, dong: m.dong.map(({ c: _c, ngan: _ngan, ...d }) => d) }; }) };
  }
  return out;
}

/** Payload thẻ gửi máy chủ chat: phần gọn cho app cũ + baoCao đủ mục. ten: tên bot đã đặt ở cài đặt bot. */
export function theCua(b: BaoCao, ten = BOTS[b.loai].name) {
  const [chinh, phu] = b.nut;
  return {
    senderTag: ten, title: b.tieuDe, intro: b.phu, rows: dongGon(b),
    primaryTitle: chinh.ten, primaryAction: chinh.den, ...(phu ? { secondaryTitle: phu.ten, secondaryAction: phu.den } : {}),
    baoCao: vuaCo({ ...b, muc: b.muc.map((m) => (m.kieu === 'o' ? { ...m, o: m.o.map(({ phan: _phan, ...o }): BaoCaoO => o) } : m)) }),
  };
}

/** Chỉ giữ các mục người chuyển tiếp chọn; null = không còn mục nào. */
export function chonMuc(b: BaoCao, ids: readonly string[] | null | undefined): BaoCao | null {
  if (!ids) return b;
  const muc = b.muc.filter((m) => ids.includes(m.id));
  return muc.length ? { ...b, muc } : null;
}
