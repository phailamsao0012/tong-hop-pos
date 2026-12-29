// File "Xuất theo ngày": mỗi dòng một người, một ngày (anh Vũ 29/12/2026). File thuần để dùng ở trình duyệt và trong test.
import { RATE_BASES, closeRateOf, closeRateOfMany, type RateBase } from '@/lib/reports/metrics';
import { ratePct, ratePctCapped } from '@/lib/shared/close-rate';
import { whRate } from '@/lib/shared/mkt-rank-groups';
import { daysBetween } from '@/lib/shared/report-time';
import { gioXuat, oNgay, type O, type Trang } from '@/lib/shared/trang-excel';

export const NGAY_TOI_DA = 92;
export const kyQuaDai = (start: string, end: string) => daysBetween(start, end) + 1 > NGAY_TOI_DA;
export const CAU_QUA_DAI = `Xuất theo ngày: chọn kỳ tối đa ${NGAY_TOI_DA} ngày.`;

const dmy = (d: string) => d.split('-').reverse().join('/');
/** Phần đầu của mọi trang: dòng 1 tên báo cáo; dòng 2 kỳ, phạm vi đang lọc, giờ xuất. */
export const dongDau = (ten: string, start: string, end: string, loc: string, luc = new Date()) => [
  ten, [start === end ? `Ngày ${dmy(start)}` : `Kỳ ${dmy(start)} đến ${dmy(end)}`, loc, gioXuat(luc)].filter(Boolean).join(' · '),
];

export type NhanVienNgay = {
  ngay: string; posId: string; sellerId: string; name: string;
  orders: number; closedOrders: number; closedNet: number; assignedOrders: number; assignedClosedOrders: number; assignedHidden: boolean;
  /** Chỉ có ở file CSKH, khi tài khoản được xem đơn chia. */ duocGiao?: number; tuTao?: number;
};

type LocNguoi = { rows: NhanVienNgay[]; giu: { sellerId: string; posId: string }[]; tachPos: boolean };
/** Gom dòng ngày theo người (và POS), đúng những người đang hiện trên bảng, đúng thứ tự; bỏ ngày không có gì. */
function theoNguoi(o: LocNguoi): NhanVienNgay[][] {
  const khoa = (r: { sellerId: string; posId: string }) => o.tachPos ? `${r.posId}:${r.sellerId}` : r.sellerId;
  const nhom = new Map<string, NhanVienNgay[]>(o.giu.map((r) => [khoa(r), []]));
  for (const r of o.rows) if (r.orders || r.assignedOrders || r.closedOrders) nhom.get(khoa(r))?.push(r);
  return [...nhom.values()].filter((x) => x.length).map((x) => x.sort((a, b) => a.ngay.localeCompare(b.ngay)));
}

/** File Sale > Nhân viên. giu: người (và POS) đang hiện trên bảng, theo đúng thứ tự trên bảng; tachPos: bảng đang tách dòng theo POS. */
export function trangSale(o: {
  rows: NhanVienNgay[]; giu: { sellerId: string; posId: string }[]; tachPos: boolean; rateBase: RateBase; start: string; end: string; tenPos: (id: string) => string; loc: string; luc?: Date;
}): Trang[] {
  const cot = ['Đơn chia', 'Đơn lên', 'Đơn chốt', 'Doanh thu đơn chốt', 'Tỷ lệ chốt %'];
  const so = (r: NhanVienNgay, tiLe = closeRateOf(r, o.rateBase)): O[] => [r.assignedHidden ? '' : r.assignedOrders, r.orders, r.closedOrders, r.closedNet, tiLe];
  const cac = theoNguoi(o);
  const cong = (x: NhanVienNgay[]): NhanVienNgay => x.reduce((a, r) => ({
    ...a, orders: a.orders + r.orders, closedOrders: a.closedOrders + r.closedOrders, closedNet: a.closedNet + r.closedNet,
    assignedOrders: a.assignedOrders + r.assignedOrders, assignedClosedOrders: a.assignedClosedOrders + r.assignedClosedOrders, assignedHidden: a.assignedHidden || r.assignedHidden,
  }));
  const tong = (trong: number): O[][] => cac.length ? [['Tổng', ...Array<O>(trong).fill(''), ...so(cong(cac.flat()), closeRateOfMany(cac.map(cong), o.rateBase))]] : [];
  const dau = (ten: string) => [...dongDau(ten, o.start, o.end, o.loc, o.luc), `Tỷ lệ chốt = ${o.rateBase === 'created' ? 'đơn chốt ÷ đơn lên' : RATE_BASES[o.rateBase].short}. Ngày = ngày tạo đơn. Đơn chia là số đơn, không phải số điện thoại.`];
  return [
    { ten: 'Theo ngày', cotYen: 2, dau: dau('Sale theo ngày'), rows: [['Ngày', 'Nhân viên', 'POS', ...cot],
      ...cac.flatMap((x) => x.map((r) => [oNgay(r.ngay), r.name, o.tenPos(r.posId), ...so(r)])), ...tong(2)] },
    { ten: 'Tổng từng người', cotYen: 1, dau: dau('Sale, tổng từng người'), rows: [['Nhân viên', 'POS', 'Số ngày có đơn', ...cot],
      ...cac.map((x) => [x[0].name, [...new Set(x.map((r) => o.tenPos(r.posId)))].join(', '), new Set(x.map((r) => r.ngay)).size, ...so(cong(x))]), ...tong(2)] },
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

/** File CSKH > Nhân viên (anh Vũ chọn "Đếm theo đơn được giao" 29/12/2026): không có tỉ lệ chốt. */
export function trangCskh(o: LocNguoi & { start: string; end: string; tenPos: (id: string) => string; loc: string; luc?: Date }): Trang[] {
  const cac = theoNguoi(o), an = cac.some((x) => x.some((r) => r.assignedHidden));
  const cot = ['Đơn được giao (người khác tạo)', 'Đơn tự tạo', 'Đơn chốt', 'Doanh thu đơn chốt'];
  const so = (x: NhanVienNgay[]): O[] => {
    const cong = (f: (r: NhanVienNgay) => number) => x.reduce((s, r) => s + f(r), 0), giau = x.some((r) => r.assignedHidden);
    return [giau ? '' : cong((r) => r.duocGiao ?? 0), giau ? '' : cong((r) => r.tuTao ?? 0), cong((r) => r.closedOrders), cong((r) => r.closedNet)];
  };
  const tong: O[][] = cac.length ? [['Tổng', '', '', ...so(cac.flat())]] : [];
  const dau = (ten: string) => [...dongDau(ten, o.start, o.end, o.loc, o.luc), 'Khách được chia mà chưa phát sinh đơn thì chưa đếm được. Ngày = ngày tạo đơn.',
    ...(an ? ['Đơn được giao và đơn tự tạo để trống: tài khoản này không được xem số chia của CSKH.'] : [])];
  return [
    { ten: 'Theo ngày', cotYen: 2, dau: dau('CSKH theo ngày'), rows: [['Ngày', 'Nhân viên', 'POS', ...cot], ...cac.flatMap((x) => x.map((r) => [oNgay(r.ngay), r.name, o.tenPos(r.posId), ...so([r])])), ...tong] },
    { ten: 'Tổng từng người', cotYen: 1, dau: dau('CSKH, tổng từng người'), rows: [['Nhân viên', 'POS', 'Số ngày có đơn', ...cot],
      ...cac.map((x) => [x[0].name, [...new Set(x.map((r) => o.tenPos(r.posId)))].join(', '), new Set(x.map((r) => r.ngay)).size, ...so(x)]), ...tong] },
    { ten: 'Cách tính', dau: [], rong: [22, 110], rows: [['Mục', 'Cách tính'],
      ['Ngày', 'Ngày tạo đơn. Đơn tạo hôm trước, chốt hôm sau vẫn nằm ở ngày tạo, nên số ngày cũ có thể đổi khi đơn được chốt hoặc hủy muộn.'],
      ['Đơn được giao', 'Đơn tạo trong ngày đứng tên nhân viên nhưng do người khác tạo, hoặc không ghi người tạo. Trừ đơn xóa.'],
      ['Đơn tự tạo', 'Đơn tạo trong ngày do chính nhân viên đứng tên tạo. Trừ đơn xóa. Đơn được giao cộng đơn tự tạo bằng tổng đơn lên.'],
      ['Đơn chốt, doanh thu', 'Đơn tạo trong ngày nay đã chốt, và tổng tiền các đơn đó sau giảm giá, chưa gồm phí vận chuyển.'],
      ['Chưa đếm được', 'Khách được chia cho nhân viên nhưng chưa phát sinh đơn nào.'],
      ['Đơn đổi người', 'Đơn chuyển sang người khác thì tính cho người đang đứng tên lúc xuất file.'],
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
/** Thứ tự cột: đơn, tiền, tỉ lệ (chuẩn file xuất 29/12/2026). */
const COT_DON = ['Đơn tạo', 'SĐT trên đơn', 'Số về (chia Sale)', 'Đơn New', 'Đơn New kho XN', 'Đơn CSKH', 'Đơn đi (New)', 'Đã cho ĐVVC', 'Đã nhận', 'Hoàn', 'Hủy'];
const COT_TIEN = ['DT chốt', 'DT New đã nhận', 'DT CSKH', 'DT chuyển', 'Tiền hoàn / hủy', 'Doanh thu sau hoàn hủy', 'Doanh thu / SĐT', 'AOV'];
const COT_TI_LE = ['TL chốt New %', 'Kho XN / Số về %', 'Tỉ lệ đi %', 'Tỉ lệ hủy %', 'Tỉ lệ hoàn %', 'Tỷ lệ giao TC %'];
export const cotMkt = (coPhi: boolean) => [...COT_DON, ...(coPhi ? ['Chi phí QC'] : []), ...COT_TIEN, ...COT_TI_LE];
export const soMkt = (x: SoMkt, phi?: number): O[] => [
  x.createdOrders, x.createdPhones, x.createdNewPhones, x.newConfirmed, x.newWhConfirmed ?? '', x.cskhConfirmed, x.newPacked, x.shippedOrders, x.deliveredOrders, x.returnedOrders, x.cancelledOrders,
  ...(phi === undefined ? [] : [phi]), x.newNet, x.newReceivedNet ?? '', x.cskhNet, x.shipNet, x.refundNet, x.netAfterRefund, Math.round(x.revenuePerPhone ?? 0), Math.round(x.averageOrder ?? 0),
  ratePctCapped(x.newConfirmed, x.createdNewPhones), whRate(x), ratePct(x.newPacked, x.newConfirmed), ratePct(x.newCancelled, x.newConfirmed), ratePct(x.newReturned, x.newConfirmed), x.deliveryRate,
];

type Nguoi = SoMkt & { marketerId: string; marketerName: string; marketingTeamName: string };
/** Số cả kỳ của phạm vi đang xem (dòng Tổng trên trang), và số của người không có tài khoản trên POS đang chọn (trang gộp một dòng). */
export type TongMkt = { tong: SoMkt; ngoaiPos: SoMkt | null };
const TEN_NGOAI = 'Người ngoài POS này';

/** File "Xuất Excel" của Marketing > Tổng quan. motNguoi: đang xem một người, file chỉ có người đó, không kèm bảng team (anh Vũ 29/12/2026). */
export function trangMktKy(o: {
  people: Nguoi[]; teams: (SoMkt & { marketingTeamName: string; marketerCount: number })[]; motNguoi: boolean; sp: { ten: string; don: number; sdt: number; sl: number; tien: number }[]; spTong: { don: number; sdt: number; tien: number };
  start: string; end: string; loc: string; luc?: Date;
} & TongMkt): Trang[] {
  const dau = (ten: string, them?: string) => [...dongDau(ten, o.start, o.end, o.loc, o.luc), ...(them ? [them] : [])];
  const cot = cotMkt(false), tong = (ten: string, trong: O[]): O[][] => o.motNguoi ? [] : [[ten, ...trong, ...soMkt(o.tong)]];
  return [
    { ten: 'Hiệu suất marketer', cotYen: 1, dau: dau('Hiệu suất marketer'), rows: [['Marketer', 'Team Marketing', ...cot],
      ...o.people.map((r) => [r.marketerName, r.marketingTeamName, ...soMkt(r)]), ...(o.ngoaiPos && !o.motNguoi ? [[TEN_NGOAI, '', ...soMkt(o.ngoaiPos)]] : []), ...tong('Tổng đơn duy nhất', [''])] },
    ...(o.motNguoi ? [] : [{ ten: 'Hiệu suất team MKT', cotYen: 1, dau: dau('Hiệu suất team Marketing'), rows: [['Team Marketing', 'Marketer có dữ liệu', ...cot],
      ...o.teams.map((r) => [r.marketingTeamName, r.marketerCount, ...soMkt(r)]), ...tong('Tổng đơn duy nhất', [''])] }]),
    { ten: 'Sản phẩm', cotYen: 1, dau: dau('Sản phẩm trên đơn Marketing', 'Một đơn có nhiều sản phẩm thì được đếm ở từng sản phẩm. Dòng "Tổng đơn duy nhất" đếm mỗi đơn một lần.'), rows: [['Sản phẩm Pancake', 'Đơn có sản phẩm', 'SĐT', 'Số lượng bán', 'Thành tiền dòng sản phẩm'],
      ...o.sp.map((r) => [r.ten, r.don, r.sdt, r.sl, r.tien]),
      ['Tổng dòng sản phẩm', '', '', o.sp.reduce((s, r) => s + r.sl, 0), o.sp.reduce((s, r) => s + r.tien, 0)], ['Tổng đơn duy nhất', o.spTong.don, o.spTong.sdt, '', o.spTong.tien]] },
  ];
}

export type MktNgay = SoMkt & { ngay: string; marketerId: string };
export type ChiPhiNgay = { id: string; ngay: string; chiPhi: number };
/** File Marketing. people: các dòng đang hiện ở bảng xếp hạng, đúng thứ tự; trang tổng lấy thẳng số cả kỳ của các dòng này. chiPhi null: không được xem hoặc trang đang ẩn chi phí. */
export function trangMkt(o: {
  rows: MktNgay[]; people: Nguoi[]; chiPhi: ChiPhiNgay[] | null; theoXacNhan: boolean; start: string; end: string; loc: string; mocXep: string; luc?: Date;
} & TongMkt): Trang[] {
  const co = new Set(o.people.map((p) => p.marketerId));
  const so = new Map(o.rows.filter((r) => co.has(r.marketerId)).map((r) => [`${r.marketerId}|${r.ngay}`, r]));
  const tien = new Map<string, number>(), tongTien = new Map<string, number>();
  for (const c of o.chiPhi ?? []) if (co.has(c.id) && c.chiPhi) { tien.set(`${c.id}|${c.ngay}`, (tien.get(`${c.id}|${c.ngay}`) ?? 0) + c.chiPhi); tongTien.set(c.id, (tongTien.get(c.id) ?? 0) + c.chiPhi); }
  const ngayCua = new Map<string, Set<string>>(o.people.map((p) => [p.marketerId, new Set()]));
  for (const k of [...so.keys(), ...tien.keys()]) { const i = k.lastIndexOf('|'); ngayCua.get(k.slice(0, i))!.add(k.slice(i + 1)); }
  const coPhi = !!o.chiPhi, cot = cotMkt(coPhi), hang = (x: SoMkt | undefined, phi: number): O[] => soMkt(x ?? RONG, coPhi ? phi : undefined);
  // Còn người ngoài POS thì tổng của trang gồm cả họ: không ghi dòng tổng để khỏi lệch với các dòng trong file.
  const tong: O[][] = o.people.length && !o.ngoaiPos ? [['Tổng cả kỳ', '', '', ...hang(o.tong, [...tongTien.values()].reduce((a, b) => a + b, 0))]] : [];
  const dau = (ten: string) => [...dongDau(ten, o.start, o.end, o.loc, o.luc), 'Đơn và tiền cộng các ngày bằng cả kỳ. Số điện thoại và tỉ lệ không cộng được (một số có đơn ở hai ngày được đếm ở cả hai ngày): dòng tổng lấy số cả kỳ.'];
  return [
    { ten: 'Theo ngày', cotYen: 2, dau: dau('Marketing theo ngày'), rows: [['Ngày', 'Marketer', 'Team Marketing', ...cot],
      ...o.people.flatMap((p) => [...ngayCua.get(p.marketerId)!].sort().map((d) => [oNgay(d), p.marketerName, p.marketingTeamName, ...hang(so.get(`${p.marketerId}|${d}`), tien.get(`${p.marketerId}|${d}`) ?? 0)])), ...tong] },
    { ten: 'Tổng từng người', cotYen: 1, dau: dau('Marketing, tổng từng người'), rows: [['Marketer', 'Team Marketing', ...cot],
      ...o.people.map((p) => [p.marketerName, p.marketingTeamName, ...hang(p, tongTien.get(p.marketerId) ?? 0)]), ...(o.people.length > 1 ? tong.map((r) => r.filter((_, i) => i !== 1)) : [])] },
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
