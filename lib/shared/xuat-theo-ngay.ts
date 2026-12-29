// File "Xuất theo ngày": mỗi dòng một người, một ngày (anh Vũ 29/12/2026). File thuần để dùng ở trình duyệt và trong test.
import { RATE_BASES, closeRateOf, type RateBase } from '@/lib/reports/metrics';
import { ratePct, ratePctCapped } from '@/lib/shared/close-rate';
import { whRate } from '@/lib/shared/mkt-rank-groups';
import { daysBetween } from '@/lib/shared/report-time';
import { oNgay, type O, type Trang } from '@/lib/shared/trang-excel';

export const NGAY_TOI_DA = 92;
export const kyQuaDai = (start: string, end: string) => daysBetween(start, end) + 1 > NGAY_TOI_DA;
export const CAU_QUA_DAI = `Xuất theo ngày: chọn kỳ tối đa ${NGAY_TOI_DA} ngày.`;

const dmy = (d: string) => d.split('-').reverse().join('/');
/** Dòng đầu của mọi trang: tên báo cáo, kỳ, giờ xuất; phạm vi đang lọc. */
export const dongDau = (ten: string, start: string, end: string, loc: string, luc = new Date()) => [
  `${ten} · ${start === end ? dmy(start) : `${dmy(start)} đến ${dmy(end)}`} · xuất lúc ${luc.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })}`,
  loc,
];

export type NhanVienNgay = {
  ngay: string; posId: string; sellerId: string; name: string;
  orders: number; closedOrders: number; closedNet: number; assignedOrders: number; assignedClosedOrders: number; assignedHidden: boolean;
};

/** File Sale > Nhân viên. giu: người (và POS) đang hiện trên bảng, theo đúng thứ tự trên bảng; tachPos: bảng đang tách dòng theo POS. */
export function trangSale(o: {
  rows: NhanVienNgay[]; giu: { sellerId: string; posId: string }[]; tachPos: boolean; rateBase: RateBase; start: string; end: string; tenPos: (id: string) => string; loc: string; luc?: Date;
}): Trang[] {
  const khoa = (r: { sellerId: string; posId: string }) => o.tachPos ? `${r.posId}:${r.sellerId}` : r.sellerId;
  const nhom = new Map<string, NhanVienNgay[]>(o.giu.map((r) => [khoa(r), []]));
  for (const r of o.rows) if (r.orders || r.assignedOrders || r.closedOrders) nhom.get(khoa(r))?.push(r);
  const cot = ['Đơn chia', 'Đơn lên', 'Đơn chốt', 'Tỷ lệ chốt %', 'Doanh thu đơn chốt'];
  const so = (r: NhanVienNgay): O[] => [r.assignedHidden ? '' : r.assignedOrders, r.orders, r.closedOrders, closeRateOf(r, o.rateBase), r.closedNet];
  const cac = [...nhom.values()].filter((x) => x.length);
  const cong = (x: NhanVienNgay[]): NhanVienNgay => x.reduce((a, r) => ({
    ...a, orders: a.orders + r.orders, closedOrders: a.closedOrders + r.closedOrders, closedNet: a.closedNet + r.closedNet,
    assignedOrders: a.assignedOrders + r.assignedOrders, assignedClosedOrders: a.assignedClosedOrders + r.assignedClosedOrders,
  }));
  const dau = (ten: string) => [...dongDau(ten, o.start, o.end, o.loc, o.luc), `Tỷ lệ chốt = ${o.rateBase === 'created' ? 'đơn chốt ÷ đơn lên' : RATE_BASES[o.rateBase].short}. Ngày = ngày tạo đơn. Đơn chia là số đơn, không phải số điện thoại.`];
  return [
    { ten: 'Theo ngày', cotYen: 2, dau: dau('Sale theo ngày'), rows: [['Ngày', 'Nhân viên', 'POS', ...cot],
      ...cac.flatMap((x) => [...x].sort((a, b) => a.ngay.localeCompare(b.ngay)).map((r) => [oNgay(r.ngay), r.name, o.tenPos(r.posId), ...so(r)]))] },
    { ten: 'Tổng từng người', cotYen: 1, dau: dau('Sale, tổng từng người'), rows: [['Nhân viên', 'POS', 'Số ngày có đơn', ...cot],
      ...cac.map((x) => [x[0].name, [...new Set(x.map((r) => o.tenPos(r.posId)))].join(', '), new Set(x.map((r) => r.ngay)).size, ...so(cong(x))])] },
    { ten: 'Cách tính', dau: [], rong: [22, 110], rows: [['Mục', 'Cách tính'],
      ['Ngày', 'Ngày tạo đơn. Đơn tạo hôm trước, chốt hôm sau vẫn nằm ở ngày tạo, nên số ngày cũ có thể đổi khi đơn được chốt hoặc hủy muộn.'],
      ['Đơn chia', 'Số đơn tạo trong ngày đã giao cho người bán, trừ đơn xóa. Ô trống: tài khoản không được xem số này.'],
      ['Đơn lên', 'Số đơn tạo trong ngày đứng tên người bán, trừ đơn xóa.'],
      ['Đơn chốt, doanh thu', 'Đơn tạo trong ngày nay đã chốt, và tổng tiền các đơn đó sau giảm giá, chưa gồm phí vận chuyển.'],
      ['Tỷ lệ chốt', `${RATE_BASES[o.rateBase].hint}. Tỷ lệ cả kỳ tính lại từ tổng, không cộng tỷ lệ từng ngày.`],
      ['Ngày không có dòng', 'Người đó không có đơn nào trong ngày.'],
    ] },
  ];
}

/** Số của một dòng marketer (cả kỳ hoặc một ngày), đủ cho 24 cột của trang "Hiệu suất marketer". */
export type SoMkt = {
  createdOrders: number; createdPhones: number; createdNewPhones: number; newConfirmed: number; newWhConfirmed?: number; cskhConfirmed: number; newNet: number; newReceivedNet?: number; cskhNet: number;
  newPacked: number; shipNet: number; newCancelled: number; newReturned: number; refundNet: number; netAfterRefund: number; revenuePerPhone: number | null; averageOrder: number | null;
  shippedOrders: number; deliveredOrders: number; deliveryRate: number | null; returnedOrders: number; cancelledOrders: number;
};
export const COT_MKT = ['Đơn New', 'Đơn New kho XN', 'Đơn CSKH', 'DT chốt', 'DT New đã nhận', 'DT CSKH', 'Đơn đi (New)', 'DT chuyển', 'TL chốt New %', 'Kho XN / Số về %', 'Tỉ lệ đi %', 'Tỉ lệ hủy %', 'Tỉ lệ hoàn %', 'Tiền hoàn / hủy', 'Doanh thu sau hoàn hủy', 'Doanh thu / SĐT', 'AOV', 'Đã cho ĐVVC', 'Đã nhận', 'Tỷ lệ giao TC %', 'Hoàn', 'Hủy'];
export const soMkt = (x: SoMkt): O[] => [
  x.newConfirmed, x.newWhConfirmed ?? '', x.cskhConfirmed, x.newNet, x.newReceivedNet ?? '', x.cskhNet, x.newPacked, x.shipNet,
  ratePctCapped(x.newConfirmed, x.createdNewPhones), whRate(x), ratePct(x.newPacked, x.newConfirmed), ratePct(x.newCancelled, x.newConfirmed), ratePct(x.newReturned, x.newConfirmed),
  x.refundNet, x.netAfterRefund, Math.round(x.revenuePerPhone ?? 0), Math.round(x.averageOrder ?? 0), x.shippedOrders, x.deliveredOrders, x.deliveryRate, x.returnedOrders, x.cancelledOrders,
];

export type MktNgay = SoMkt & { ngay: string; marketerId: string };
export type ChiPhiNgay = { id: string; ngay: string; chiPhi: number };
/** File Marketing. people: các dòng đang hiện ở bảng xếp hạng, đúng thứ tự; trang tổng lấy thẳng số cả kỳ của các dòng này. chiPhi null: không được xem hoặc trang đang ẩn chi phí. */
export function trangMkt(o: {
  rows: MktNgay[]; people: (SoMkt & { marketerId: string; marketerName: string; marketingTeamName: string })[]; chiPhi: ChiPhiNgay[] | null; theoXacNhan: boolean; start: string; end: string; loc: string; mocXep: string; luc?: Date;
}): Trang[] {
  const co = new Set(o.people.map((p) => p.marketerId));
  const so = new Map(o.rows.filter((r) => co.has(r.marketerId)).map((r) => [`${r.marketerId}|${r.ngay}`, r]));
  const tien = new Map<string, number>(), tongTien = new Map<string, number>();
  for (const c of o.chiPhi ?? []) if (co.has(c.id) && c.chiPhi) { tien.set(`${c.id}|${c.ngay}`, (tien.get(`${c.id}|${c.ngay}`) ?? 0) + c.chiPhi); tongTien.set(c.id, (tongTien.get(c.id) ?? 0) + c.chiPhi); }
  const ngayCua = new Map<string, Set<string>>(o.people.map((p) => [p.marketerId, new Set()]));
  for (const k of [...so.keys(), ...tien.keys()]) { const i = k.lastIndexOf('|'); ngayCua.get(k.slice(0, i))!.add(k.slice(i + 1)); }
  const cot = ['Đơn tạo', 'SĐT trên đơn', 'Số về (chia Sale)', ...(o.chiPhi ? ['Chi phí QC'] : []), ...COT_MKT];
  const hang = (x: SoMkt | undefined, phi: number): O[] => { const v = x ?? RONG; return [v.createdOrders, v.createdPhones, v.createdNewPhones, ...(o.chiPhi ? [phi] : []), ...soMkt(v)]; };
  const dau = (ten: string) => [...dongDau(ten, o.start, o.end, o.loc, o.luc), 'Đơn và tiền cộng các ngày bằng cả kỳ. Số điện thoại và các tỉ lệ thì không cộng được: một số có đơn ở hai ngày được đếm ở cả hai ngày, xem trang Tổng từng người.'];
  return [
    { ten: 'Theo ngày', cotYen: 2, dau: dau('Marketing theo ngày'), rows: [['Ngày', 'Marketer', 'Team Marketing', ...cot],
      ...o.people.flatMap((p) => [...ngayCua.get(p.marketerId)!].sort().map((d) => [oNgay(d), p.marketerName, p.marketingTeamName, ...hang(so.get(`${p.marketerId}|${d}`), tien.get(`${p.marketerId}|${d}`) ?? 0)]))] },
    { ten: 'Tổng từng người', cotYen: 1, dau: dau('Marketing, tổng từng người'), rows: [['Marketer', 'Team Marketing', ...cot],
      ...o.people.map((p) => [p.marketerName, p.marketingTeamName, ...hang(p, tongTien.get(p.marketerId) ?? 0)])] },
    { ten: 'Cách tính', dau: [], rong: [26, 110], rows: [['Mục', 'Cách tính'],
      ['Ngày', o.theoXacNhan ? 'Đơn tạo, SĐT, Số về, Đã cho ĐVVC, Đã nhận, Hoàn, Hủy xếp theo ngày tạo đơn; các cột còn lại theo ngày xác nhận, như trang đang chọn.' : 'Ngày tạo đơn. Đơn tạo hôm trước, chốt hôm sau vẫn nằm ở ngày tạo, nên số ngày cũ có thể đổi khi đơn được chốt hoặc hủy muộn.'],
      ['Số về (chia Sale)', 'Số điện thoại khác nhau trên đơn tạo trong ngày, chia cho Sale. Là mẫu số của TL chốt New.'],
      ['Đơn New, Đơn CSKH', 'Đơn đã chốt do người bán thuộc Sale, thuộc CSKH; kể cả đơn sau đó hủy hoặc hoàn.'],
      ['TL chốt New %', 'Đơn New chia Số về, không vượt 100. Ngày không có Số về thì để trống.'],
      ['DT chốt, DT CSKH', `Tiền của đơn New và đơn CSKH theo mốc đang chọn trên trang: ${o.mocXep}.`],
      ...(o.chiPhi ? [['Chi phí QC', 'Chi phí quảng cáo của người đó trong ngày (sheet CPQC và nhập tay), chia theo POS đang chọn. Không tách theo Sale, CSKH, sản phẩm hay nguồn đơn. Người có chi phí nhưng không có đơn trong kỳ thì không có dòng.']] : []),
      ['Ngày không có dòng', 'Người đó không có đơn nào trong ngày.'],
    ] },
  ];
}
const RONG: SoMkt = { createdOrders: 0, createdPhones: 0, createdNewPhones: 0, newConfirmed: 0, newWhConfirmed: 0, cskhConfirmed: 0, newNet: 0, newReceivedNet: 0, cskhNet: 0, newPacked: 0, shipNet: 0, newCancelled: 0, newReturned: 0, refundNet: 0, netAfterRefund: 0, revenuePerPhone: null, averageOrder: null, shippedOrders: 0, deliveredOrders: 0, deliveryRate: null, returnedOrders: 0, cancelledOrders: 0 };
