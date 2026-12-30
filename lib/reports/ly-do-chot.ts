// Xếp ghi chú của Sale vào nhóm "vì sao không chốt" (anh Vũ duyệt 30/12/2026). Chỉ đọc chữ trong ghi chú, không gọi ra ngoài.
// Một đơn có đúng một nhóm chính để tổng các nhóm bằng số đơn; lý do khác tìm thấy trong cùng ghi chú để ở `phu`.
// Từ khoá viết ĐÚNG DẤU. Ghi chú gõ thiếu dấu vẫn khớp, nhưng dấu đã gõ thì phải trùng: "dat" khớp "đắt", còn "đặt" thì không.

export const NHOM_LY_DO = {
  gia_cao: 'Giá cao, thiếu tiền',
  khong_lien_he: 'Không liên hệ được',
  tham_khao: 'Tham khảo, chưa mua',
  mua_le: 'Mua lẻ, nuôi ít',
  lech_ky_vong: 'Lệch giá, ưu đãi so với quảng cáo',
  hoi_nguoi_quyet: 'Hỏi người quyết định',
  da_dung_khac: 'Đã dùng loại khác, đã khỏi',
  dang_hen: 'Đang hẹn',
  trung: 'Trùng',
  sai_so: 'Sai số, sai đối tượng',
  khac: 'Khác',
  chua_ro: 'Chưa rõ',
} as const;
export type LyDo = keyof typeof NHOM_LY_DO;

/** Nhóm đứng trước thắng khi ghi chú có nhiều lý do. "Không liên hệ được" và "Đang hẹn" ở cuối: có lý do thật thì lấy lý do thật. */
const THU_TU = ['trung', 'sai_so', 'khac', 'da_dung_khac', 'lech_ky_vong', 'mua_le', 'gia_cao', 'hoi_nguoi_quyet', 'tham_khao', 'khong_lien_he', 'dang_hen'] as const satisfies readonly LyDo[];

const TU_KHOA: Record<(typeof THU_TU)[number], string> = {
  trung: 'trùng, trungf, được tư vấn rồi, tv rồi, có người tư vấn rồi',
  sai_so: `sai số, bấm nhầm, số nhầm, gọi nhầm, nhập nhầm, không biết gì, không nuôi, không cần tư vấn, khách ngáo, đừng gửi về, không đặt gì, spam gọi`,
  khac: 'hàng mạng, bị lừa, sợ lừa, không tin, hoàn 1 lần, hoàn 2 lần, không đồng ý cọc, không mua nữa, hủy đơn, thăm khám',
  da_dung_khac: `đặt chỗ khác, lấy bên khác, lấy chỗ khác, mua bên khác, mua chỗ khác, mua thuốc rồi, mua rồi, đã mua, đang dùng, dùng rồi, khỏi rồi, sắp khỏi, đỡ rồi, thú y về tiêm,
    tiêm amox, vừa mới tiêm, mua thú y, ra thú y, mua thuốc ngoài, thuốc nhỏ rồi, có thuốc, không lứa nào bị, chưa bệnh gì, chả bệnh gì, thú y vào kiểm tra, không bị`,
  lech_ky_vong: 'tưởng, qc, quảng cáo, live, rẻ hơn, đại lý, ở đâu, chỗ khác rẻ, bên khác rẻ, miễn phí, 0 đồng, người ta mua',
  mua_le: `mua lẻ, lấy lẻ, bán lẻ, lẻ thôi, 1 gói, 2 gói, 3 gói, 4 gói, gói thôi, goithooi, nửa hộp, một nửa, 1 nửa, nửa thôi, 1 g, 2 g, 3 g, 5 g, 1 con, 2 con, 4 con heo, nuôi ít, nuôi vui,
    dùng không hết, không hết, cả hộp, cả bộ, mua ít`,
  gia_cao: `đắt, mắc, giá cao, cao quá, cao thế, không có tiền, chưa có tiền, không đủ tiền, nhiều tiền, tài chính, tiền có giới hạn, hết tiền, kiếm kèo, chưa có lương, có lương, chê giá, rẻ, làm gì,
    không lấy được, không mua được, hết hơi, lấy tiền đâu`,
  hoi_nguoi_quyet: `hỏi vợ, hỏi chồng, hỏi con, hỏi bà, hỏi chú, hỏi mẹ, hỏi bác, hỏi họ, hỏi lại vợ, hỏi ở nhà, bàn với, bà xã, vợ về, chồng về, con về, cháu về, xin tiền, rủ người, rủ thêm,
    lấy chung, mua chung, không tự quyết, chờ chồng, chờ vợ`,
  tham_khao: `tham khảo, tk, hỏi giá, nghe giá, báo giá, xem lại, xem xét, suy nghĩ, nghiên cứu, n cứu, theo dõi, để xem, xem thế nào, xem ntn, chưa ý định, chưa có ý định, chưa mua, nghe thử, hỏi thử,
    hỏi phòng, để cân đối, chưa lấy, hỏi biết giá`,
  khong_lien_he: `knm, knmx, knn, knghe, không nghe, không bắt máy, không nhấc máy, thuê bao, tbao, tb, không liên lạc, không liên hệ, đang bận, báo bận, máy bận, tml, tắt máy, dập máy, cúp máy,
    không có tín hiệu, im lặng, không nói gì, nói giá dập`,
  dang_hen: `gls, gl, gọi lại, điện lại, hẹn, nhận sau, mua sau, có tiền rồi, khi nào, nào có tiền, qua kho, trao đổi qua zalo, kết nối zalo, kết bạn zalo, zalo, chờ khách gửi, gửi được, tối gọi, chiều gọi`,
};

// Chữ mà bỏ dấu thì thành chữ khác hẳn: ghi chú đã gõ có dấu thì các chữ này phải đủ dấu mới tính.
const CAN_DU_DAU = new Set(['dat', 'mac', 're', 'trung', 'hen', 'tuong', 'ban', 'ho', 'ba', 'chu', 'bac', 'me', 'le']);
// Chữ đứng cạnh làm từ khoá mang nghĩa khác: "nhiễm trùng", "mắc bệnh", "không đắt", "ho hen".
const BO_KHI: Record<string, { truoc?: string[]; sau?: string[] }> = {
  trùng: { truoc: ['sinh', 'côn', 'nhiễm', 'ấu', 'khử', 'tiệt', 'vi'], sau: ['đẻ', 'gà', 'vịt', 'roi'] },
  hẹn: { truoc: ['ho', 'bị', 'gà', 'không'], sau: ['khẹc', 'gà', 'ghép'] },
  mắc: { truoc: ['không', 'đang', 'bị'], sau: ['bệnh', 'phải', 'dịch'] },
  đắt: { truoc: ['không', 'chưa'] },
};
// Viết tắt. "k" ngay sau con số là nghìn ("350k") nên không đổi. "kh" có thể là không hoặc khách nên thử cả hai.
const TAT: Record<string, string[]> = {
  k: ['không'], ko: ['không'], hk: ['không'], khg: ['không'], hông: ['không'], kh: ['không', 'khách'], đc: ['được'], dc: ['được'], đk: ['được'], vk: ['vợ'], ck: ['chồng'], ng: ['người'], vs: ['với'], bn: ['bao nhiêu'], r: ['rồi'], h: ['giờ'],
};
const NOI: Record<string, string> = { bxa: 'bà xã', ngta: 'người ta', tvan: 'tư vấn', đt: 'điện thoại' };

type Chu = { goc: string; am: string; thanh: string };
const AM = '\u0302\u0306\u031b', THANH = '\u0300\u0301\u0303\u0309\u0323';
/** Tách một chữ: chữ cái không dấu, dấu của từng chữ cái (ă â ê ô ơ ư đ), dấu thanh của cả chữ ("hoà" và "hòa" là một). */
function tach(w: string): Chu {
  let goc = '', thanh = ''; const am: string[] = [];
  for (const c of w.normalize('NFD')) {
    if (THANH.includes(c)) thanh = c;
    else if (AM.includes(c)) am[am.length - 1] = c;
    else if (c === 'đ') { goc += 'd'; am.push('đ'); } else { goc += c; am.push('-'); }
  }
  return { goc, am: am.join(''), thanh };
}
/** Chữ trong ghi chú khớp chữ trong từ khoá: cùng chữ cái, dấu nào đã gõ thì phải trùng. `du`: phải đủ dấu. */
function khopChu(viet: Chu, khoa: Chu, du: boolean): boolean {
  if (viet.goc !== khoa.goc) return false;
  if (viet.am === khoa.am && viet.thanh === khoa.thanh) return true;
  if (du || (viet.thanh && viet.thanh !== khoa.thanh)) return false;
  const a = Array.from(viet.am), b = Array.from(khoa.am);
  return a.every((x, i) => x === '-' || x === b[i]);
}

type Khoa = { chu: string; tu: Chu[]; bo?: { truoc: Chu[]; sau: Chu[] } };
const BO_TU: { nhom: (typeof THU_TU)[number]; khoa: Khoa[] }[] = THU_TU.map((nhom) => ({ nhom, khoa: TU_KHOA[nhom].split(',').map((x) => x.trim().replace(/\s+/g, ' ')).map((chu) => {
  const b = BO_KHI[chu];
  return { chu, tu: chu.split(' ').map(tach), ...(b ? { bo: { truoc: (b.truoc ?? []).map(tach), sau: (b.sau ?? []).map(tach) } } : {}) };
}) }));

/** Ghi chú thành dãy chữ; mỗi chỗ có thể có nhiều cách hiểu (viết tắt). */
function docGhiChu(note: string): Chu[][] {
  const s = note.normalize('NFC').toLowerCase().replace(/\bk0\b/g, 'không').replace(/(^|\s)0(?=\s*(nghe|bắt|bat|mua|lấy|lay|có|co|nuôi|nuoi|liên|lien)(\s|$))/g, '$1không');
  const ra: Chu[][] = [];
  let truocLaSo = false;
  for (const [w] of s.matchAll(/\p{L}+|\d+/gu)) {
    const so = /^\d/.test(w);
    if (!so && !(truocLaSo && w === 'k') && Object.hasOwn(TAT, w)) ra.push([tach(w), ...TAT[w].map(tach)]);
    else if (Object.hasOwn(NOI, w)) for (const x of NOI[w].split(' ')) ra.push([tach(x)]);
    else ra.push([tach(w)]);
    truocLaSo = so;
  }
  return ra;
}

export type KetQuaLyDo = { chinh: LyDo; phu: LyDo[]; /** Từ khoá đã khớp của từng nhóm, để chấm và chỉnh. */ khop: Partial<Record<LyDo, string[]>> };

export function xepLyDo(note: string | null | undefined): KetQuaLyDo {
  const day = docGhiChu(note ?? ''), coDau = /[^\p{ASCII}]/u.test((note ?? '').normalize('NFC').replace(/[^\p{L}]/gu, ''));
  const khop: KetQuaLyDo['khop'] = {}, nhom: LyDo[] = [];
  const la = (o: Chu[] | undefined, k: Chu) => !!o?.some((v) => khopChu(v, k, coDau && CAN_DU_DAU.has(k.goc)));
  const canh = (o: Chu[] | undefined, ds: Chu[]) => !!o?.some((v) => ds.some((k) => khopChu(v, k, false)));
  for (const { nhom: ten, khoa } of BO_TU) {
    const thay = khoa.filter((k) => day.some((_, i) => k.tu.every((c, j) => la(day[i + j], c)) && !(k.bo && (canh(day[i - 1], k.bo.truoc) || canh(day[i + k.tu.length], k.bo.sau))))).map((k) => k.chu);
    if (thay.length) { khop[ten] = thay; nhom.push(ten); }
  }
  return { chinh: nhom[0] ?? 'chua_ro', phu: nhom.slice(1), khop };
}
