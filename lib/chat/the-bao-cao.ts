// Thẻ báo cáo trong app (anh Vũ 22/12/2026: "báo cáo giờ t không muốn là ảnh, muốn là những thông tin có sự liên kết, có thể tương tác,
// ấn vào là ra thông tin chi tiết, có thể chuyển tiếp cho nhân sự khác"). Dữ liệu là chữ thật, chia thành từng mục; mỗi dòng có thể có đường dẫn
// trong app (den). Phần thuần: web tổng, máy chủ chat và test dùng chung; máy chủ kiểm lại ở chat/lib/the-bao-cao.ts.
// Tin lưu dạng kind='zbs' với payload.baoCao: app cũ (Build 20) đọc phần thẻ gọn 5 dòng, app mới đọc baoCao đủ mục.
import { BOTS, type BotId } from './bot';

/** Số điện thoại đầy đủ: máy chủ chat từ chối thẻ có số này, nên chữ người khác gõ (tên việc, tên họp) phải che trước khi đưa vào thẻ. */
export const SDT = /(?<![\d+])(?:\+?84|0)(?:[\s.-]?\d){8,10}(?!\d)/;
export const cheSdt = (t: string) => t.replace(new RegExp(SDT.source, 'g'), 'số đã ẩn');

export type Sac = 'tot' | 'xau';
/** Ô số lớn đầu thẻ. phan: mã mục để bật tắt ở cài đặt bot (lib/chat/bot-cai-dat.ts), bỏ trước khi gửi. */
export type BaoCaoO = { phan?: string; nhan: string; so: string; lech?: string; sac?: Sac; phu?: string; do?: boolean; den?: string };
/** Một dòng: tên bên trái, số chính bên phải; phu = dòng nhỏ dưới tên, lech = số nhỏ dưới số chính, chip = nhãn (vd "Chốt 35,3%", xau = đỏ). */
export type BaoCaoDong = { ten: string; so?: string; phu?: string; lech?: string; sac?: Sac; chip?: { t: string; xau?: boolean }; den?: string };
export type BaoCaoMuc =
  | { id: string; kieu: 'o'; ten: string; o: BaoCaoO[] }
  /** hien: số dòng hiện sẵn, còn lại bấm "Xem hết". */
  | { id: string; kieu: 'dong'; ten: string; dong: BaoCaoDong[]; hien?: number; ghiChu?: string }
  | { id: string; kieu: 'chu-y'; ten: string; dong: { t: string; den?: string }[] };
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

/** Payload thẻ gửi máy chủ chat: phần gọn cho app cũ + baoCao đủ mục. ten: tên bot đã đặt ở cài đặt bot. */
export function theCua(b: BaoCao, ten = BOTS[b.loai].name) {
  const [chinh, phu] = b.nut;
  return {
    senderTag: ten, title: b.tieuDe, intro: b.phu, rows: dongGon(b),
    primaryTitle: chinh.ten, primaryAction: chinh.den, ...(phu ? { secondaryTitle: phu.ten, secondaryAction: phu.den } : {}),
    baoCao: { ...b, muc: b.muc.map((m) => (m.kieu === 'o' ? { ...m, o: m.o.map(({ phan: _phan, ...o }): BaoCaoO => o) } : m)) },
  };
}

/** Chỉ giữ các mục người chuyển tiếp chọn; null = không còn mục nào. */
export function chonMuc(b: BaoCao, ids: readonly string[] | null | undefined): BaoCao | null {
  if (!ids) return b;
  const muc = b.muc.filter((m) => ids.includes(m.id));
  return muc.length ? { ...b, muc } : null;
}
