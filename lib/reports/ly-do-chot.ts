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
  khong_nhu_cau: 'Không có nhu cầu',
  trung: 'Trùng',
  sai_so: 'Sai số, sai đối tượng',
  khac: 'Khác',
  chua_ro: 'Chưa rõ',
} as const;
export type LyDo = keyof typeof NHOM_LY_DO;

/** Nhóm đứng trước thắng khi ghi chú có nhiều lý do. Hai nhóm cuối chỉ nói tình trạng cuộc gọi: có lý do thật thì lấy lý do thật. */
const THU_TU = ['trung', 'khong_nhu_cau', 'sai_so', 'khac', 'lech_ky_vong', 'da_dung_khac', 'mua_le', 'gia_cao', 'hoi_nguoi_quyet', 'tham_khao', 'khong_lien_he', 'dang_hen'] as const satisfies readonly LyDo[];
const TINH_TRANG: readonly LyDo[] = ['khong_lien_he', 'dang_hen'];

// Cách viết một mục: các chữ đứng liền nhau; "a|b" là một trong hai; "~2" là cách nhau tới 2 chữ; "#tien" là một số tiền ("350k", "1tr2").
// "?" đứng đầu là mục yếu: chỉ dùng khi không nhóm nào khác có mục mạnh.
const TU_KHOA: Record<(typeof THU_TU)[number], string> = {
  trung: 'trùng, được tư vấn rồi, có người tư vấn rồi, ?tư vấn rồi',
  khong_nhu_cau: `kcnc, không|chưa|hết|chả có nhu cầu, không|chưa|hết|chả nhu cầu, không|chưa có nc, không nuôi nữa, nghỉ|bỏ nuôi, bán|giết|mổ thịt, giết, thịt luôn|rồi|hết, bán hết|rồi|luôn, chết hết|sạch, chết rồi,
    tư vấn ~2 không mua|lấy, không muốn|thích nghe, không nghe đâu|giới, không nghe tư vấn, không quan tâm`,
  sai_so: `sai số, nhầm số, bấm nhầm, số nhầm, gọi nhầm, nhập nhầm, người khác để|đặt|đăng, người nghe không biết, không để|đăng số, không biết gì, không nuôi, không cần tư vấn, khách ngáo, đừng gửi về, không đặt gì, spam gọi`,
  khac: 'hàng mạng, bị|sợ lừa, không tin, hoàn 1|2 lần, không đồng ý cọc, ?không mua nữa, hủy đơn, thăm khám, không ship|giao, không có ship, không trụ',
  lech_ky_vong: `tưởng, tg ~2 #tien, #tien thì mua|lấy, sao bảo|nói|ghi ~2 #tien, đòi tặng|giá, bên|chỗ nào có ~1 #tien, cho rẻ, rẻ hơn, qc, quảng cáo, live, đại lý, ở đâu, bên|chỗ khác rẻ, miễn phí, 0 đồng, người ta mua`,
  da_dung_khac: `đặt|lấy|mua bên|chỗ khác, bên|chỗ khác ~2 rồi, mua thuốc rồi, mua rồi, đã mua, đang dùng|tiêm|uống|chữa|trị, đang điều trị, đang cho uống|ăn|dùng, thuốc khác, dùng ở|thuốc ngoài, dùng nốt, nốt liều|thuốc, mua mãi, dùng rồi, vẫn dùng tốt, dùng chả|không khỏi, khỏi rồi, sắp khỏi, đỡ rồi, tiêm ~3 khỏi, tiêm amox, vừa mới tiêm,
    thú y về tiêm, thú y vào kiểm tra, mua|ra thú y, mua thuốc ngoài, thuốc nhỏ rồi, có thuốc, không lứa nào bị, chưa|chả bệnh gì, gà|vịt|heo|lợn|bò|đàn|con không bị, không bị bệnh|gì|sao`,
  mua_le: `mua|lấy|bán lẻ, lẻ thôi, 1|2|3|4 gói, gói thôi, goithooi, nửa hộp, 1|một nửa, nửa thôi, nửa liệu trình, lấy hộp ~2 thôi, 1|2|3|5 g, mua|lấy|nuôi ~2 1|2|3|4|5 con, nuôi ít, nuôi vui,
    dùng không hết, không hết, cả hộp|bộ, mua ít`,
  gia_cao: `đắt, đăt, mắc, giá cao, cao quá|thế, chê giá, giá ~3 dập|tắt|cúp|ngắt|tml|ôi|ối|trời, nghe|báo giá ~2 thôi, tk ~2 cao, cao ~1 tk, tận #tien, #tien ~1 nhiều|cao|đắt, #tien thì|thế thôi, mượn|gom|vay|góp|kiếm tiền, không|chưa có tiền, không đủ tiền, nhiều tiền, hết tiền, tiền đâu, tài chính, tiền có giới hạn, chưa có lương, có lương, không nổi, kiếm kèo,
    ?rẻ, ?làm gì, ?không lấy|mua được, hết hơi`,
  hoi_nguoi_quyet: `hỏi ~2 vợ|chồng|con|cháu|ông|bà|cô|chú|bác|dâu|chủ|bố|mẹ|anh|nhà, hỏi xung quanh, hỏi họ|hộ, hỏi ở nhà, hỏi gia đình, hỏi người, bảo vợ|chồng, nói với vợ|chồng, nghe máy hộ, nghe hộ, hàng xóm, bàn với, nch với, nói chuyện với, sợ bà xã, bà xã, vợ|chồng|con|cháu về, chờ|đợi vợ|chồng, xin tiền, rủ,
    lấy|mua chung|cùng, không tự quyết`,
  tham_khao: `tham khảo, tk, hỏi giá, nghe giá, xem lại, xem xét, suy nghĩ, nghiên cứu, n cứu, theo dõi, để xem, xem thế nào, xem ntn, chưa ý định, chưa có ý định, chưa mua|lấy, nghe|hỏi thử, hỏi phòng, để cân đối, hỏi biết giá`,
  khong_lien_he: `knm, knmx, knn, knghe, không nghe, không bắt|nhấc máy, thuê bao, tbao, tb, không liên lạc|hệ, đang|báo|máy|ấn bận, đang họp, không tiện, bận ~2 gọi lại, gọi lại ~2 bận|tắt, tml, tắt|dập|cúp máy, ấn tắt, không tín hiệu, không có tín hiệu,
    im lặng, không nói gì`,
  dang_hen: `gls, gl, gọi|điện lại, hẹn, nhận|mua sau, có tiền rồi, khi nào, nào có tiền, qua kho, zalo, chờ khách gửi, gửi được, tối|chiều gọi`,
};
/** Nói về tiền thì giá cao thắng mua lẻ ("chỉ lấy 1 gói, không đủ tiền"). */
const VE_TIEN = /tiền|tài chính|lương|nổi/;

// Chữ mà bỏ dấu thì thành chữ khác hẳn: ghi chú đã gõ có dấu thì các chữ này phải đủ dấu mới tính.
const CAN_DU_DAU = new Set(['dat', 'mac', 're', 'trung', 'hen', 'tuong', 'ban', 'ho', 'ba', 'chu', 'bac', 'me', 'le', 'ru', 'oi', 'nhu']);
// Chữ đứng cạnh làm từ khoá mang nghĩa khác: "nhiễm trùng", "mắc bệnh", "không đắt", "ho hen".
const BO_KHI: Record<string, { truoc?: string[]; sau?: string[] }> = {
  trùng: { truoc: ['huyết', 'sinh', 'côn', 'nhiễm', 'ấu', 'khử', 'tiệt', 'vi'], sau: ['đẻ', 'gà', 'vịt', 'roi'] },
  'hỏi ~2 vợ|chồng|con|cháu|ông|bà|cô|chú|bác|dâu|chủ|bố|mẹ|anh|nhà': { sau: ['gà', 'vịt', 'heo', 'lợn', 'bò', 'này'] },
  hẹn: { truoc: ['ho', 'bị', 'gà', 'không'], sau: ['khẹc', 'gà', 'ghép'] },
  mắc: { truoc: ['không', 'đang', 'bị'], sau: ['bệnh', 'phải', 'dịch'] },
  đắt: { truoc: ['không', 'chưa'] },
  'không nghe': { sau: ['đâu', 'giới', 'tư'] },
  'không nghe đâu|giới': { sau: ['được'] },
  'bán|giết|mổ thịt': { truoc: ['nuôi', 'để'] },
  'bán hết|rồi|luôn': { truoc: ['không', 'chưa', 'bên'] },
};
// Viết tắt. "k" ngay sau con số là nghìn ("350k"), đã đọc thành số tiền từ trước. "kh" có thể là không hoặc khách nên thử cả hai.
const TAT: Record<string, string[]> = {
  k: ['không'], ko: ['không'], hk: ['không'], khg: ['không'], hông: ['không'], kh: ['không', 'khách'], đc: ['được'], dc: ['được'], đk: ['được'], vk: ['vợ'], ck: ['chồng'], đag: ['đang'], dag: ['đang'], đg: ['đang'], hok: ['không'], hem: ['không'], hong: ['không'], kô: ['không'], ngươi: ['người'], ng: ['người'], vs: ['với'], bn: ['bao nhiêu'], r: ['rồi'], h: ['giờ'],
};
const NOI: Record<string, string> = { bxa: 'bà xã', ngta: 'người ta', tvan: 'tư vấn', tv: 'tư vấn', hxom: 'hàng xóm', gđ: 'gia đình', gđinh: 'gia đình', đt: 'điện thoại' };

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

const TIEN: Chu = { goc: '#tien', am: '', thanh: '' };
/** Một chỗ trong mục từ khoá: danh sách chữ được nhận, hoặc số chữ được bỏ qua. */
type O = Chu[] | number;
type Khoa = { chu: string; yeu: boolean; o: O[]; truoc: Chu[]; sau: Chu[] };
const BO_TU: { nhom: (typeof THU_TU)[number]; khoa: Khoa[] }[] = THU_TU.map((nhom) => ({ nhom, khoa: TU_KHOA[nhom].split(',').map((x) => {
  const yeu = x.trim().startsWith('?'), chu = x.trim().replace(/^\?/, '').replace(/\s+/g, ' ');
  return { chu, yeu, o: chu.split(' ').map((w): O => (w.startsWith('~') ? Number(w.slice(1)) : w === '#tien' ? [TIEN] : w.split('|').map(tach))), truoc: (BO_KHI[chu]?.truoc ?? []).map(tach), sau: (BO_KHI[chu]?.sau ?? []).map(tach) };
}) }));

// "lần 2 k nghe": chữ k đứng rời là "không", chỉ dính liền hoặc sau số từ hai chữ số mới là nghìn.
const SO_TIEN = /(?:\d+(?:[.,]\d+)*k|\d{2,}\s+k|\d+(?:[.,]\d+)*\s*(?:nghìn|nghin|ngàn|ngan|trăm|tram|triệu|trieu|tr|củ))(?:\d+)?(?!\p{L})/gu;
/** Ghi chú thành dãy chữ; mỗi chỗ có thể có nhiều cách hiểu (viết tắt). */
function docGhiChu(note: string): Chu[][] {
  const s = note.replace(SO_TIEN, ' #tien ').replace(/(?<!\p{L})k0(?![\p{L}\d])/gu, 'không').replace(/(^|\s)0(?=\s*(nghe|bắt|bat|mua|lấy|lay|có|co|nuôi|nuoi|liên|lien)(\s|$))/g, '$1không');
  const ra: Chu[][] = [];
  for (const [w1] of s.matchAll(/#tien|\p{L}+|\d+/gu)) {
    // Lỗi gõ hay gặp: lặp chữ ("đắttt", "tieen"), đảo hai chữ cuối ("khogn", "nhahn").
    const w0 = w1 === '#tien' || /^\d/.test(w1) ? w1 : w1.replace(/(\p{L})\1+/gu, '$1').replace(/gn$/, 'ng').replace(/hn$/, 'nh');
    // Gõ dấu hỏng để lại chữ đuôi ("chôngf", "trungf"): tiếng Việt không có chữ nào kết thúc bằng f, j, s, x, w, r.
    const w = /[aeiouyăâêôơư]\p{M}*\p{L}*[fjsxwr]$/u.test(w0) && w0.length > 2 ? w0.slice(0, -1) : w0;
    if (w === '#tien') ra.push([TIEN]);
    else if (Object.hasOwn(TAT, w)) ra.push([tach(w), ...TAT[w].map(tach)]);
    else if (Object.hasOwn(NOI, w)) for (const x of NOI[w].split(' ')) ra.push([tach(x)]);
    else ra.push([tach(w)]);
  }
  return ra;
}

export type KetQuaLyDo = { chinh: LyDo; phu: LyDo[]; /** Từ khoá đã khớp của từng nhóm, để chấm và chỉnh. */ khop: Partial<Record<LyDo, string[]>> };

function xepDoan(note: string): KetQuaLyDo {
  const day = docGhiChu(note), coDau = /[^\p{ASCII}]/u.test(note.replace(/[^\p{L}]/gu, ''));
  const khop: KetQuaLyDo['khop'] = {}, manh: LyDo[] = [], yeu: LyDo[] = [];
  const la = (i: number, k: Chu, du: boolean) => !!day[i]?.some((v) => khopChu(v, k, du && coDau && CAN_DU_DAU.has(k.goc)));
  const canh = (i: number, ds: Chu[]) => ds.some((k) => la(i, k, false));
  /** Khớp từ chỗ i; trả vị trí ngay sau chữ cuối, không khớp thì -1. */
  const den = (o: O[], j: number, i: number): number => {
    if (j === o.length) return i;
    const x = o[j];
    if (typeof x !== 'number') return x.some((k) => la(i, k, true)) ? den(o, j + 1, i + 1) : -1;
    for (let b = 0; b <= x; b++) { const c = den(o, j + 1, i + b); if (c >= 0) return c; }
    return -1;
  };
  // Mục nào có chữ không hề xuất hiện trong ghi chú thì bỏ ngay, khỏi dò từng chỗ (một tháng có vài nghìn ghi chú).
  const co = new Set(day.flatMap((o) => o.map((v) => v.goc)));
  for (const { nhom, khoa } of BO_TU) {
    const thay = khoa.filter((k) => k.o.every((x) => typeof x === 'number' || x.some((c) => co.has(c.goc))) && day.some((_, i) => { const c = den(k.o, 0, i); return c >= 0 && !canh(i - 1, k.truoc) && !canh(c, k.sau); }));
    if (!thay.length) continue;
    khop[nhom] = thay.map((k) => k.chu);
    (thay.some((k) => !k.yeu) ? manh : yeu).push(nhom);
  }
  const that = manh.filter((n) => !TINH_TRANG.includes(n));
  if (that.includes('mua_le') && that.includes('gia_cao') && khop.gia_cao?.some((k) => VE_TIEN.test(k))) {
    that.splice(that.indexOf('gia_cao'), 1);
    that.splice(that.indexOf('mua_le'), 0, 'gia_cao');
  }
  // "đắt, ra thú y mua": giá là lý do, thú y chỉ là chỗ khách chuyển sang.
  if (that.includes('da_dung_khac') && that.includes('gia_cao') && khop.da_dung_khac?.every((k) => k.includes('ra thú y'))) {
    that.splice(that.indexOf('gia_cao'), 1);
    that.splice(that.indexOf('da_dung_khac'), 0, 'gia_cao');
  }
  const xep = [...that, ...yeu, ...manh.filter((n) => TINH_TRANG.includes(n))];
  return { chinh: xep[0] ?? 'chua_ro', phu: xep.slice(1), khop };
}

function xepGoc(note: string | null | undefined): KetQuaLyDo {
  const s = (note ?? '').normalize('NFC').toLowerCase();
  // Dòng "xn ..." là bước gọi xác nhận, chỉ dùng khi các dòng khác không cho lý do nào.
  const dong = s.split(/\r?\n/), chinh = dong.filter((d) => !/^\s*xn(?!\p{L})/u.test(d));
  if (chinh.length < dong.length) { const r = xepDoan(chinh.join('\n')); if (r.chinh !== 'chua_ro') return r; }
  return xepDoan(s);
}

/**
 * Lượt hai (30/12/2026): luật chỉnh theo ghi chú thật, chỉ xét khi lượt đầu cho ra một nhóm trong `khi`; luật đầu tiên khớp thì thắng, nhóm cũ thành lý do phụ.
 * Mẫu so trên chữ thường, bỏ dấu, mọi ký tự ngoài [a-z0-9/.,%-] thành dấu cách.
 */
const AMT = String.raw`\d+(?:[.,]\d+)?\s*(?:k|nghin|ngan|tr|trieu|tram|d)?(?:\s*-\s*\d+\s*(?:k|tram)?)?`;
const LUOT_HAI: { ra: LyDo; khi: LyDo[]; mau: RegExp; /** Ghi chú có chữ này thì bỏ qua luật. */ tru?: RegExp }[] = [
  { ra: 'tham_khao', khi: ['chua_ro', 'khong_lien_he'], mau: /(?:khao gia|can doi|doi (?:\S+ ){0,4}(?:roi |r )?tinh|nao lay thi|xem quang|chi nghe (?:moi )?gia|tvbg bao ban|tv xong bao ban)/ },
  { ra: 'lech_ky_vong', khi: ['chua_ro', 'tham_khao', 'khong_lien_he', 'khong_nhu_cau', 'mua_le', 'gia_cao'], mau: new RegExp(`${AMT}\\s*(?:/\\s*)?(?:1\\s*)?(?:goi|hop|h|kg|bo|cb)?\\s*(?:thi|moi)\\s*(?:moi\\s*)?(?:mua|lay)`) },
  { ra: 'gia_cao', khi: ['dang_hen', 'chua_ro'], mau: /(?:nao|khi nao|bao gio|bao h|doi|tuan nua|it nua|may nua|cuoi thang|dau thang)\s(?:\S+\s){0,4}?co tien/ },
  { ra: 'mua_le', khi: ['chua_ro', 'khong_lien_he'], mau: /(?:nuoi co \d+ con|chi mua \d+ goi|mua \d+ goi|mua 1 g |lay \d+ ?g |goi thoo?i|nua (?:lieu trinh|ltrinh|goi|hop)|\d+ ?c (?:lon|heo) (?:k|ko) lay|ca dan \d+ ?kg|chi mua hop)/ },
  { ra: 'khac', khi: ['chua_ro'], mau: /(?:(?:k|ko|khong) (?:lay|mua) (?:dau|gi)|co mua dau|de (?:lai )?so (?:\S+ ){0,4}?(?:k|ko|khong) ?mua|kmua|van ben nay)/ },
  { ra: 'gia_cao', khi: ['chua_ro', 'khong_lien_he', 'tham_khao'], mau: /(?:ket tien|muon tien|gom tien|chua du tien|nhie tien|nhieu tien|tien dau|cai qua|chee cao|gai cao|tlh cao|nhieu qua nhieu qua|\d+\s*k? nhieu qua)/ },
  { ra: 'da_dung_khac', khi: ['chua_ro', 'tham_khao'], mau: /(?:chua thuoc|mua tiem|thuoc tiem|tin thu y|dung suot|chua bi sao|dnag dung|dag dung|dang dieu tri|dang cho uong|(?:k|ko|khong|cha) do (?:ty|ti|gi)|(?:k|ko|cha|khong) khoi|co thuoc|binh thuong|(?:k|ko|khong) co dau hieu|mua thuoc tren nay|thuoc khac)/ },
  { ra: 'tham_khao', khi: ['gia_cao'], mau: /(?:^| )(?:chi )?(?:nghe|hoi) (?:moi |thu )?gia (?:the )?thoi(?: nhe| nha)?\s*$|chi nghe moi gia/, tru: /dat|cao|tien|mac/ },
  { ra: 'khong_lien_he', khi: ['chua_ro'], mau: /(?:^| )knn(?: |$)|(?:k|ko|khong) (?:co )?tin hieu/ },
  { ra: 'hoi_nguoi_quyet', khi: ['chua_ro', 'dang_hen'], mau: /(?:hoi (?:lai |ho )?(?:thang|ong|ba|co|chu|vo|chong|con|me|bo|chi dau|xung quanh|hx|hang xom|cai nha)|\sru (?:ae|anh em|nhau|ban|di|hxom|hang xom|them)|mua chung|mua cung|con no hieu|nch voi|bao vk|bao ck|nghe may ho|vk bao|ck bao)/, tru: /hoi (?:lai |ho )?con (?:ga|vit|heo|lon|bo|ngan|ngong|cho|cut|trau|de) / },
  { ra: 'gia_cao', khi: ['khong_nhu_cau'], mau: /(?:dat|gia cao|cao qua|nhieu tien|\d{3}\s*k?\s*(?:\/\s*\S+\s*)?(?:thi|dau|e))/ },
  { ra: 'dang_hen', khi: ['chua_ro'], mau: /(?:dat sau|nhan fb|gui dia chi|chat zalo|nhan zalo|nt cho)/ },
];
const boDau = (s: string) => ` ${s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/[^a-z0-9/.,%-]+/g, ' ').trim()} `;

export function xepLyDo(note: string | null | undefined): KetQuaLyDo {
  const r = xepGoc(note);
  if (!note) return r;
  const s = boDau(note.toLowerCase()), i = LUOT_HAI.findIndex((l) => l.khi.includes(r.chinh) && l.mau.test(s) && !l.tru?.test(s));
  if (i < 0) return r;
  const { ra } = LUOT_HAI[i];
  return { chinh: ra, phu: [...(r.chinh === 'chua_ro' ? [] : [r.chinh]), ...r.phu].filter((n) => n !== ra), khop: { ...r.khop, [ra]: [...(r.khop[ra] ?? []), `lượt hai, luật ${i + 1}`] } };
}
