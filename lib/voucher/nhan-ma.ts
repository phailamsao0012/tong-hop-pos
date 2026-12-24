// Đọc mã voucher giấy trong ô ghi chú của đơn (plan docs/plans/2026-12-24-voucher-giay, mục 4 luật 1, 2, 3). Hàm thuần, không đọc database.
//
// Mã in trên tờ = phần đầu của bộ + 6 ký tự cuối, ví dụ XX-YY-7K4MPA. Nhân viên hay gõ thiếu phần đầu, gõ liền, gõ thường, cách quãng,
// hoặc bị bộ gõ tiếng Việt đổi chữ (Telex: "A" rồi "R" thành "Ả"; VNI: "A3" thành "Ả"). Cách nào cũng chỉ nhận khi ra ĐÚNG một mã có thật,
// nên chữ thường trong ghi chú không bị bắt nhầm. Không dò bên trong từ dài.

/** Danh sách mã đang dùng: 6 ký tự cuối của mọi tờ, và phần đầu của các bộ đã bỏ dấu gạch ("XXYY"). */
export type KhoMa = { ma: ReadonlySet<string>; dau: readonly string[] };
/** Một mã thấy trong ghi chú. `dung` = có trong danh sách; false = có phần đầu của bộ (hoặc chỉ sai một ký tự) mà không có mã đó. */
export type MaThay = { ma: string; dung: boolean };
export const DAI_MA = 6;

/** Chữ hoa, ghép dấu, bỏ ký tự vô hình (chép từ chat hay dính). */
const hoa = (s: string) => s.normalize('NFKC').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').toUpperCase();
const tachTu = (s: string) => hoa(s).match(/[\p{L}\p{N}]+/gu) ?? [];
/** Bỏ dấu tiếng Việt, giữ chữ hoa. */
const boDau = (s: string) => s.normalize('NFD').replace(/\p{M}+/gu, '').replaceAll('Đ', 'D').replaceAll('đ', 'd');
export const chuanDau = (dau: string) => tachTu(dau).join('');
const ASCII = /^[A-Z0-9]+$/;

/** Phím đã gõ ra từng dấu: [Telex, VNI]. Dấu mũ kiểu Telex là gõ lại chính chữ đó. */
const PHIM: Record<string, [string, string]> = {
  '\u0300': ['F', '2'], '\u0301': ['S', '1'], '\u0309': ['R', '3'], '\u0303': ['X', '4'], '\u0323': ['J', '5'],
  '\u0302': ['', '6'], '\u031B': ['W', '7'], '\u0306': ['W', '8'],
};

/** Các chuỗi 6 ký tự mà bộ gõ tiếng Việt có thể đã đổi thành `tu` ("7Ả4KPM" ← "7AR4KPM" không đủ 6 thì bỏ). */
export function phimDaGo(tu: string): string[] {
  if (ASCII.test(tu) || tu.length >= DAI_MA + 1 || tu.length < 3) return [];
  type O = { goc: string; phim: string[][] };
  let cach: O[][] = [[]];
  for (const c of tu) {
    if (ASCII.test(c)) { cach = cach.map((x) => [...x, { goc: c, phim: [] }]); continue; }
    const [goc, ...dau] = c === 'Đ' ? ['D'] : Array.from(c.normalize('NFD'));
    if (!goc || !ASCII.test(goc)) return [];
    const phim = c === 'Đ' ? [['D', '9']] : dau.map((d) => (PHIM[d] ?? ['', '']).map((k, i) => k || (i === 0 ? goc : '')).filter(Boolean));
    if (phim.some((p) => !p.length)) return [];
    const them: O[] = [{ goc, phim }];
    // Telex: chỉ gõ W cũng ra Ư.
    if (goc === 'U' && dau.includes('\u031B')) them.push({ goc: 'W', phim: phim.filter((_, i) => dau[i] !== '\u031B') });
    cach = cach.flatMap((x) => them.map((o) => [...x, o]));
  }
  const ra = new Set<string>();
  for (const o of cach) {
    if (o.length + o.reduce((n, x) => n + x.phim.length, 0) !== DAI_MA) continue;
    let ds = [o.map((x) => x.goc).join('')];
    // Từ chữ cuối về đầu: phím dấu gõ ngay sau chữ đó, hoặc muộn hơn tới hết từ.
    for (let i = o.length - 1; i >= 0; i--) for (const p of o[i].phim) {
      ds = ds.flatMap((s) => p.flatMap((k) => Array.from({ length: s.length - i }, (_, n) => s.slice(0, i + 1 + n) + k + s.slice(i + 1 + n))));
    }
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
      // Có phần đầu của bộ mà không ra mã nào: chỉ coi là gõ sai mã khi cụm đó giống mã (có chữ số, hoặc đủ 6 ký tự không dấu).
      const den = cum.length ? k : k + 1;
      if (tho && (/\d/.test(tho) || (tho.length === DAI_MA && ASCII.test(tho)))) { ra.push({ ma: tho.slice(0, 12), dung: false, tu: i, den }); i = den; continue; }
      i = k; continue;
    }
    // Thiếu phần đầu mà lệch đúng một lỗi so với một mã có thật.
    if (tho.length === DAI_MA && ASCII.test(tho) && /\d/.test(tho) && /[A-Z]/.test(tho) && maGan(tho, kho).length) ra.push({ ma: tho, dung: false, tu: i, den: i + 1 });
    i++;
  }
  return ra;
}

/** Các mã trong ghi chú (mỗi mã một lần). Mã đúng đứng trước mã gõ sai. */
export function docMa(ghiChu: string | null | undefined, kho: KhoMa): MaThay[] {
  if (!ghiChu || !kho.ma.size) return [];
  const co = new Map<string, boolean>();
  for (const x of timMa(tachTu(ghiChu), kho)) co.set(x.ma, x.dung);
  return [...co].map(([ma, dung]) => ({ ma, dung })).sort((a, b) => Number(b.dung) - Number(a.dung));
}

/** Ghi chú nói mã này để làm gì: 'doi' = khách đổi quà, 'phat' = tờ bỏ kèm gói hàng, 'lan' = có cả hai chữ, null = không nói gì. */
export type Kieu = 'doi' | 'phat' | 'lan' | null;
// "Tặng" dùng cho cả hai việc nên không xét. Không bỏ dấu khi so chữ phát: "bộ", "kẽm" không phải "bỏ", "kèm".
const DOI = new Set(['ĐỔI', 'DOI', 'ĐOI', 'DỔI', 'DÙNG', 'DỤNG', 'ÁP']), PHAT = new Set(['KÈM', 'KEM', 'PHÁT', 'PHAT', 'BỎ', 'GỬI', 'GỞI', 'GUI']);
/** "Đổi địa chỉ", "đổi hàng"... trong ghi chú đơn không phải đổi quà. */
const DOI_VIEC_KHAC = new Set(['ĐỊA', 'DIA', 'ĐC', 'DC', 'HÀNG', 'HANG', 'SỐ', 'SO', 'SĐT', 'SDT', 'TRẢ', 'TRA', 'NGÀY', 'NGAY', 'LỊCH', 'LICH', 'GIỜ', 'GIO', 'TÊN', 'TEN', 'NGƯỜI', 'NGUOI', 'Ý', 'SIZE', 'LOẠI', 'LOAI']);
/** Xét 6 từ đứng trước mã và chữ "đổi" trong 3 từ đứng sau, không vượt qua một mã khác. */
export function ghiKieu(ghiChu: string | null | undefined, ma: string, kho: KhoMa): Kieu {
  if (!ghiChu) return null;
  const t = tachTu(ghiChu), cho = timMa(t, kho);
  let doi = false, phat = false;
  cho.forEach((x, n) => {
    if (x.ma !== ma) return;
    const dau = Math.max(cho[n - 1]?.den ?? 0, x.tu - 6), cuoi = Math.min(cho[n + 1]?.tu ?? t.length, x.den + 3);
    const laDoi = (i: number) => DOI.has(t[i]) && !DOI_VIEC_KHAC.has(t[i + 1] ?? '');
    for (let i = dau; i < x.tu; i++) { doi ||= laDoi(i); phat ||= PHAT.has(t[i]); }
    for (let i = x.den; i < cuoi; i++) doi ||= laDoi(i) && boDau(t[i]) === 'DOI';
  });
  return doi ? (phat ? 'lan' : 'doi') : phat ? 'phat' : null;
}

/** Chữ thường, bỏ dấu, một dấu cách: để so từ khoá quà với tên món và ghi chú. */
export const gonChu = (s: string | null | undefined) => tachTu(s ?? '').map(boDau).join(' ').toLowerCase();
/** Tên món hoặc ghi chú có một trong các từ khoá quà của bộ. Khớp từ đầu từ: "men" nhận "MENX500", không nhận "XMEN". */
export const coTuKhoa = (s: string | null | undefined, tuKhoa: readonly string[]) => {
  const chu = ` ${gonChu(s)} `;
  return tuKhoa.map(gonChu).some((k) => k && chu.includes(` ${k}`));
};
