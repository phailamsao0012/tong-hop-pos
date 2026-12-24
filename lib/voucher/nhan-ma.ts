// Đọc mã voucher giấy trong ô ghi chú của đơn (plan docs/plans/2026-12-24-voucher-giay, mục 4 luật 1, 2, 3). Hàm thuần, không đọc database.
//
// Mã in trên tờ = phần đầu của bộ + 6 ký tự cuối, ví dụ XX-YY-7K4MPA. Nhân viên hay gõ thiếu phần đầu, gõ liền, gõ thường, cách quãng,
// hoặc bị bộ gõ tiếng Việt đổi chữ (Telex: "A" rồi "R" thành "Ả"; VNI: "A3" thành "Ả"). Cách nào cũng chỉ nhận khi ra ĐÚNG một mã có thật,
// nên chữ thường trong ghi chú không bị bắt nhầm. Mã dính liền chữ khác ("ĐỔI7K4MPA", "7K4MPAx1") cũng nhận, khi 6 ký tự đầu hoặc cuối là mã có thật.

/** Danh sách mã đang dùng: 6 ký tự cuối của mọi tờ, và phần đầu của các bộ đã bỏ dấu gạch ("XXYY"). */
export type KhoMa = { ma: ReadonlySet<string>; dau: readonly string[] };
/** Một mã thấy trong ghi chú. `dung` = có trong danh sách; false = có phần đầu của bộ (hoặc chỉ sai một ký tự) mà không có mã đó. */
export type MaThay = { ma: string; dung: boolean };
export const DAI_MA = 6;

/** Ghép dấu, bỏ ký tự vô hình (chép từ chat hay dính). */
const sach = (s: string) => s.normalize('NFKC').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '');
const hoa = (s: string) => sach(s).toUpperCase();
const TU = /[\p{L}\p{N}]+/gu;
const tachTu = (s: string) => hoa(s).match(TU) ?? [];
/** Gỡ phần đầu của bộ và mã có thật ra khỏi một từ dính liền: "ĐỔI7K4MPA" thành "ĐỔI" + "7K4MPA". */
function goDinh(t: string, kho: KhoMa): string[] {
  if (t.length <= DAI_MA) return t ? [t] : [];
  const dau = kho.dau.find((d) => t.startsWith(d));
  if (dau) return [dau, ...goDinh(t.slice(dau.length), kho)];
  if (kho.ma.has(t.slice(-DAI_MA))) return [...goDinh(t.slice(0, -DAI_MA), kho), t.slice(-DAI_MA)];
  return kho.ma.has(t.slice(0, DAI_MA)) ? [t.slice(0, DAI_MA), ...goDinh(t.slice(DAI_MA), kho)] : [t];
}
const tachTuCoMa = (s: string, kho: KhoMa) => tachTu(s).flatMap((t) => goDinh(t, kho));
/** Bỏ dấu tiếng Việt, giữ chữ hoa. */
const boDau = (s: string) => s.normalize('NFD').replace(/\p{M}+/gu, '').replaceAll('Đ', 'D').replaceAll('đ', 'd');
export const chuanDau = (dau: string) => tachTu(dau).join('');
/** Chữ và số của câu đã gõ, bỏ phần đầu của bộ nếu có: "xx-yy-7k4" còn "7K4". */
export const boPhanDau = (chu: string, kho: Pick<KhoMa, 'dau'>): string => { const s = chuanDau(chu), d = kho.dau.find((x) => s.startsWith(x)); return d ? s.slice(d.length) : s; };
const ASCII = /^[A-Z0-9]+$/;

/** Phím đã gõ ra từng dấu: [Telex, VNI]. Dấu mũ kiểu Telex là gõ lại chính chữ đó. */
const PHIM: Record<string, [string, string]> = {
  '\u0300': ['F', '2'], '\u0301': ['S', '1'], '\u0309': ['R', '3'], '\u0303': ['X', '4'], '\u0323': ['J', '5'],
  '\u0302': ['', '6'], '\u031B': ['W', '7'], '\u0306': ['W', '8'],
};

/** Dấu thanh. Bộ gõ tự dời dấu thanh sang nguyên âm khác ("Y", "J", "E" ra "YẸ"), nên phím thanh có thể nằm trước chữ đang mang dấu. */
const THANH = '\u0300\u0301\u0309\u0303\u0323';

/** Các chuỗi 6 ký tự mà bộ gõ tiếng Việt có thể đã đổi thành `tu` ("7Ả4KPM" ← "7AR4KPM" không đủ 6 thì bỏ). */
export function phimDaGo(tu: string): string[] {
  if (ASCII.test(tu) || tu.length >= DAI_MA + 1 || tu.length < 3) return [];
  type O = { goc: string; phim: { k: string[]; thanh: boolean }[] };
  let cach: O[][] = [[]];
  for (const c of tu) {
    if (ASCII.test(c)) { cach = cach.map((x) => [...x, { goc: c, phim: [] }]); continue; }
    const [goc, ...dau] = c === 'Đ' ? ['D'] : Array.from(c.normalize('NFD'));
    if (!goc || !ASCII.test(goc)) return [];
    const phim = c === 'Đ' ? [{ k: ['D', '9'], thanh: false }] : dau.map((d) => ({ k: (PHIM[d] ?? ['', '']).map((k, i) => k || (i === 0 ? goc : '')).filter(Boolean), thanh: THANH.includes(d) }));
    if (phim.some((p) => !p.k.length)) return [];
    const them: O[] = [{ goc, phim }];
    // Telex: chỉ gõ W cũng ra Ư.
    if (goc === 'U' && dau.includes('\u031B')) them.push({ goc: 'W', phim: phim.filter((_, i) => dau[i] !== '\u031B') });
    cach = cach.flatMap((x) => them.map((o) => [...x, o]));
  }
  const ra = new Set<string>();
  for (const o of cach) {
    if (o.length + o.reduce((n, x) => n + x.phim.length, 0) !== DAI_MA) continue;
    let ds = [o.map((x) => x.goc).join('')];
    const chen = (i: number, k: string[]) => { ds = ds.flatMap((s) => k.flatMap((x) => Array.from({ length: s.length - i }, (_, n) => s.slice(0, i + 1 + n) + x + s.slice(i + 1 + n)))); };
    // Mũ, móc, trăng: từ chữ cuối về đầu, phím gõ ngay sau chữ đó hoặc muộn hơn tới hết từ. Dấu thanh: ở bất kỳ chỗ nào sau chữ đầu.
    for (let i = o.length - 1; i >= 0; i--) for (const p of o[i].phim) if (!p.thanh) chen(i, p.k);
    for (const x of o) for (const p of x.phim) if (p.thanh) chen(0, p.k);
    for (const s of ds) ra.add(s);
  }
  return [...ra];
}

/** Mã có thật của một cụm chữ, null khi không có hoặc ra hơn một mã. */
function maThat(s: string, kho: KhoMa): string | null {
  if (kho.ma.has(s)) return s;
  const co = phimDaGo(s).filter((x) => kho.ma.has(x));
  return co.length === 1 ? co[0] : null;
}

/** Sai đúng một lỗi: khác một ký tự, đảo hai ký tự liền nhau, thiếu hoặc thừa một ký tự. */
function lechMot(a: string, b: string) {
  if (a.length === b.length) {
    const khac = Array.from(a).flatMap((c, i) => (c === b[i] ? [] : [i]));
    return khac.length === 1 || (khac.length === 2 && khac[1] === khac[0] + 1 && a[khac[0]] === b[khac[1]] && a[khac[1]] === b[khac[0]]);
  }
  const [dai, ngan] = a.length > b.length ? [a, b] : [b, a];
  return dai.length === ngan.length + 1 && Array.from(dai).some((_, i) => dai.slice(0, i) + dai.slice(i + 1) === ngan);
}
/** Các mã có thật chỉ lệch một lỗi so với chữ đã gõ (để gợi ý ở "Cần xem"). */
export const maGan = (s: string, kho: Pick<KhoMa, 'ma'>): string[] => [...kho.ma].filter((m) => lechMot(hoa(s), m)).sort();

/** Chữ không dấu, có cả chữ lẫn số, như mọi mã. */
const giongMa = (s: string) => ASCII.test(s) && /\d/.test(s) && /[A-Z]/.test(s);

type Cho = MaThay & { tu: number; den: number };

/** Phần đầu của bộ bắt đầu ở từ thứ i (viết liền hay cách bằng gạch). `du` = phần dính liền sau nó, `k` = từ kế tiếp. */
function sauDau(t: readonly string[], i: number, dau: readonly string[]): { k: number; du: string } | null {
  let s = '';
  for (let j = i; j < t.length && j < i + 5; j++) {
    s += t[j];
    if (dau.includes(s)) return { k: j + 1, du: '' };
    const d = dau.find((x) => s.startsWith(x));
    if (d) return { k: j + 1, du: s.slice(d.length) };
    if (!dau.some((x) => x.startsWith(s))) return null;
  }
  return null;
}

/** Mọi chỗ có mã trong ghi chú, theo thứ tự xuất hiện. */
function timMa(t: readonly string[], kho: KhoMa): Cho[] {
  const ra: Cho[] = [];
  for (let i = 0; i < t.length;) {
    const dau = sauDau(t, i, kho.dau);
    // Các từ ghép lại thành mã, tính từ từ thứ `k` (`du` là phần dính liền phần đầu của bộ).
    const k = dau?.k ?? i, cum = dau?.du ? [dau.du] : [];
    let s = '', n = -1, dung: string | null = null;
    for (let j = 0; j < DAI_MA; j++) {
      const tu = cum[j] ?? t[k + j - cum.length];
      if (tu === undefined) break;
      s += tu;
      if (s.length > DAI_MA) break;
      dung = j === 0 || dau ? maThat(s, kho) : kho.ma.has(s) ? s : null;
      if (dung) { n = j + 1; break; }
    }
    if (dung) { const den = k + n - cum.length; ra.push({ ma: dung, dung: true, tu: i, den }); i = den; continue; }
    const tho = cum[0] ?? t[k] ?? '';
    if (dau) {
      // Có phần đầu của bộ mà không ra mã nào: chỉ coi là gõ sai mã khi cụm đó giống mã. Xét cả khi gõ cách quãng ("7K4 MPC" ghép lại đủ 6 ký tự).
      let ghep = cum[0] ?? '', q = k;
      while (ghep.length < DAI_MA && q < t.length && ghep.length + t[q].length <= DAI_MA) ghep += t[q++];
      const sai = ASCII.test(ghep) && ((ghep.length === DAI_MA && giongMa(ghep)) || maGan(ghep, kho).length) ? { ma: ghep, den: q } : (tho.length > 2 && /\d/.test(tho)) || (tho.length === DAI_MA && ASCII.test(tho)) || (ASCII.test(tho) && maGan(tho, kho).length) ? { ma: tho, den: cum.length ? k : k + 1 } : null;
      if (sai) { ra.push({ ma: sai.ma.slice(0, 12), dung: false, tu: i, den: sai.den }); i = sai.den; continue; }
      i = k; continue;
    }
    // Thiếu phần đầu mà lệch đúng một lỗi so với một mã có thật (sai, đảo, thiếu hoặc thừa một ký tự).
    if (Math.abs(tho.length - DAI_MA) <= 1 && giongMa(tho) && maGan(tho, kho).length) ra.push({ ma: tho, dung: false, tu: i, den: i + 1 });
    i++;
  }
  return ra;
}

/** Các mã trong ghi chú (mỗi mã một lần). Mã đúng đứng trước mã gõ sai. */
export function docMa(ghiChu: string | null | undefined, kho: KhoMa): MaThay[] {
  if (!ghiChu || !kho.ma.size) return [];
  const co = new Map<string, boolean>();
  for (const x of timMa(tachTuCoMa(ghiChu, kho), kho)) co.set(x.ma, x.dung);
  return [...co].map(([ma, dung]) => ({ ma, dung })).sort((a, b) => Number(b.dung) - Number(a.dung));
}

/** Che mã voucher trong ghi chú trước khi đưa ra báo cáo: chỉ còn 3 ký tự cuối. Không có mã, hoặc chưa nạp mã (null), thì trả nguyên văn. */
export function cheMa(ghiChu: string, kho: KhoMa | null): string {
  if (!kho?.ma.size) return ghiChu;
  const goc = sach(ghiChu), tu: { chu: string; dau: number; cuoi: number }[] = [];
  for (const m of goc.matchAll(TU)) { let o = m.index; for (const chu of goDinh(m[0].toUpperCase(), kho)) { tu.push({ chu, dau: o, cuoi: o + chu.length }); o += chu.length; } }
  const cho = timMa(tu.map((x) => x.chu), kho);
  if (!cho.length) return ghiChu;
  let ra = '', den = 0;
  for (const x of cho) { ra += `${goc.slice(den, tu[x.tu].dau)}•••${x.ma.slice(-3)}`; den = tu[x.den - 1].cuoi; }
  return ra + goc.slice(den);
}

/** Ghi chú nói mã này để làm gì: 'doi' = khách đổi quà, 'phat' = tờ bỏ kèm gói hàng, 'lan' = có cả hai chữ, null = không nói gì. */
export type Kieu = 'doi' | 'phat' | 'lan' | null;
// Câu chuẩn là "ĐỔI + mã" và "KÈM + mã". Không bỏ dấu khi so chữ kèm: "kẽm" không phải "kèm". "Tặng", "gửi", "bỏ" dùng cho cả hai việc nên không xét.
const DOI = new Set(['ĐỔI', 'DOI', 'ĐOI', 'DỔI', 'ĐỖI', 'ĐỐI', 'ĐÔI']), DUNG = new Set(['DÙNG', 'DỤNG', 'ÁP', 'XÀI', 'XAI']), KEM = new Set(['KÈM', 'KEM', 'PHÁT', 'PHAT']);
/** "Đổi địa chỉ", "đổi hàng"... trong ghi chú đơn không phải đổi quà. */
const DOI_VIEC_KHAC = new Set(['ĐỊA', 'DIA', 'ĐC', 'DC', 'HÀNG', 'HANG', 'SỐ', 'SO', 'SĐT', 'SDT', 'TRẢ', 'TRA', 'NGÀY', 'NGAY', 'LỊCH', 'LICH', 'GIỜ', 'GIO', 'TÊN', 'TEN', 'NGƯỜI', 'NGUOI', 'Ý', 'SIZE', 'LOẠI', 'LOAI', 'SANG', 'SHIP', 'KHO', 'XE', 'THÔNG', 'THONG', 'LẠI', 'LAI']);
/** "Doi 3 thon 5" gõ không dấu là đội 3 thôn 5, một địa chỉ. */
const NOI_O = new Set(['THON', 'THÔN', 'XOM', 'XÓM', 'XA', 'XÃ', 'LANG', 'LÀNG', 'AP', 'ẤP', 'KHU', 'TO', 'TỔ', 'HUYEN', 'HUYỆN']);
const KHONG = new Set(['KHÔNG', 'KHONG', 'KO', 'K', 'HK', 'CHƯA', 'CHUA', 'ĐỪNG', 'KHOAN']);
/** Chữ gọi tờ voucher. */
const TO_GIAY = new Set(['VOUCHER', 'VOCHER', 'VOUCHE', 'VC', 'PHIẾU', 'PHIEU', 'THẺ', 'THE', 'TỜ', 'TO', 'MÃ', 'MA', 'COUPON']);
const CHEN = (tu: string) => /^\d+$/.test(tu) || ['MỘT', 'MOT', 'THEO', 'THÊM', 'THEM', 'LUÔN', 'LUON', 'CẢ', 'CA', 'CÁI', 'CAI', 'HẾT', 'HET'].includes(tu);
const NOI = (tu: string) => /^\d+$/.test(tu) || TO_GIAY.has(tu) || ['VÀ', 'VA', 'VỚI', 'VOI', 'CỘNG', 'CONG', 'CÙNG', 'CUNG', 'SỐ', 'SO'].includes(tu);
/**
 * Xét 6 từ đứng trước mã và chữ "đổi" trong 5 từ đứng sau, không lấn sang mã khác. Các mã viết liền nhau ("ĐỔI A và B") dùng chung chữ đứng trước.
 * Chữ "kèm", "dùng" chỉ tính khi nói tới tờ voucher ("kèm voucher A", "kèm A"), không tính "tặng kèm 1 gói men theo voucher A".
 * "Chưa đổi", "không dùng" là đơn không đổi quà, tính như lúc phát: lần đầu thì là đơn giữ tờ, lần sau thì web hỏi lại.
 */
export function ghiKieu(ghiChu: string | null | undefined, ma: string, kho: KhoMa): Kieu {
  if (!ghiChu) return null;
  const t = tachTuCoMa(ghiChu, kho), nhom: { tu: number; den: number; ma: string[] }[] = [];
  for (const x of timMa(t, kho)) {
    const truoc = nhom.at(-1);
    if (truoc && t.slice(truoc.den, x.tu).every(NOI)) { truoc.den = x.den; truoc.ma.push(x.ma); } else nhom.push({ tu: x.tu, den: x.den, ma: [x.ma] });
  }
  /** Từ thứ i nói thẳng tới tờ voucher đứng ở từ thứ `toi`. */
  const chi = (i: number, toi: number) => { let j = i + 1; while (j < toi && CHEN(t[j])) j++; return j >= toi || TO_GIAY.has(t[j]); };
  const laDoi = (i: number) => {
    const sau = t[i + 1] ?? '';
    // "Voucher đổi quà" là tên gọi của tờ giấy, không phải việc đổi.
    return DOI.has(t[i]) && !DOI_VIEC_KHAC.has(sau) && !(TO_GIAY.has(t[i - 1] ?? '') && ['QUÀ', 'QUA'].includes(sau)) && !(t[i] === 'DOI' && /^\d+$/.test(sau) && NOI_O.has(t[i + 2] ?? ''));
  };
  const laDung = (i: number, toi: number) => (DUNG.has(t[i]) || (t[i] === 'DUNG' && ['SU', 'AP'].includes(t[i - 1] ?? ''))) && chi(i, toi);
  /** Chữ "đổi", "dùng" có chữ "không", "chưa" đứng ngay trước. */
  const phuDinh = (i: number, tuDau: number) => (i > tuDau && KHONG.has(t[i - 1])) || (i > tuDau + 1 && KHONG.has(t[i - 2]));
  const xet = nhom.map((n, k) => {
    const dau = Math.max(nhom[k - 1]?.den ?? 0, n.tu - 6), tu = Array.from({ length: n.tu - dau }, (_, i) => dau + i);
    const viec = tu.filter((i) => laDoi(i) || laDung(i, n.tu)), kem = tu.filter((i) => KEM.has(t[i]) && chi(i, n.tu));
    return { ...n, doi: viec.some((i) => !phuDinh(i, dau)), kem: kem.length > 0 || viec.some((i) => phuDinh(i, dau)), dau: Math.min(n.tu, ...viec, ...kem) };
  });
  let doi = false, kem = false;
  xet.forEach((n, k) => {
    if (!n.ma.includes(ma)) return;
    kem ||= n.kem; doi ||= n.doi;
    // Chữ "đổi" đứng sau mã: chỉ xét khi trước mã không nói gì, và chữ đó không phải của mã kế tiếp.
    if (!n.kem && !n.doi) for (let i = n.den; i < Math.min(xet[k + 1]?.dau ?? t.length, n.den + 5); i++) if (laDoi(i)) { if (phuDinh(i, n.den)) kem = true; else doi = true; }
  });
  return doi ? (kem ? 'lan' : 'doi') : kem ? 'phat' : null;
}

/** Chữ thường, bỏ dấu, một dấu cách: để so từ khoá quà với tên món và ghi chú. */
export const gonChu = (s: string | null | undefined) => tachTu(s ?? '').map(boDau).join(' ').toLowerCase();
/** Tên món hoặc ghi chú có một trong các từ khoá quà của bộ. Khớp từ đầu từ: "men" nhận "MENX500", không nhận "XMEN". */
export const coTuKhoa = (s: string | null | undefined, tuKhoa: readonly string[]) => {
  const chu = ` ${gonChu(s)} `;
  return tuKhoa.map(gonChu).some((k) => k && chu.includes(` ${k}`));
};
