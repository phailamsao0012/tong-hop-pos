// Chuẩn trình bày mọi file Excel xuất từ web (anh Vũ 29/12/2026: "tiêu chuẩn đầu ra đàng hoàng"). Một khuôn cho mọi trang:
//   dòng 1 tên báo cáo, dòng 2 kỳ + phạm vi + giờ xuất, (dòng 3 ghi chú), tiêu đề cột nền xanh giữ yên khi cuộn, viền mảnh, dòng xen kẽ, dòng tổng đậm,
//   số căn phải có phân cách, tỉ lệ một số lẻ có %, ngày dd/mm/yyyy, in ngang vừa một trang giấy. Ô vẫn là số thật, không đổi số nào.
// Bản xlsx đang dùng không ghi được màu, viền, cột giữ yên: để nó dựng vỏ file, rồi thay nội dung từng trang bằng XML viết ở đây.

export type O = string | number | null | undefined | boolean | { t: 'n'; v: number; z: string };
/** dau[0] tên báo cáo, dau[1] kỳ và phạm vi, sau đó là ghi chú; rows[0] là tiêu đề cột; cotYen: số cột đầu giữ yên khi cuộn ngang. */
export type Trang = { ten: string; dau: string[]; rows: O[][]; cotYen?: number; rong?: number[] };

const NGAY = 'dd/mm/yyyy', GIO = 'dd/mm/yyyy hh:mm';
const soNgay = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86400000 + 25569;
/** Ô ngày thật của Excel (lọc, sắp xếp được), không phụ thuộc múi giờ máy. */
export const oNgay = (day: string): O => ({ t: 'n', v: soNgay(day), z: NGAY });
const dmy = (s: string) => s.replaceAll(/(\d{4})-(\d{2})-(\d{2})/g, '$3/$2/$1');
export const gioXuat = (luc = new Date()) => `Xuất lúc ${luc.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })}`;

const laChu = (v: O): v is string => typeof v === 'string' && v.trim() !== '';
const coGi = (v: O) => v !== null && v !== undefined && v !== '';
const demO = (r: O[]) => r.filter(coGi).length;

/** Đọc một trang dựng kiểu cũ (mảng dòng, không khuôn): tách phần đầu, tìm dòng tiêu đề cột. */
export function docTrang(ten: string, tho: O[][], o: { ten: string; loc: string; ky?: string; motTrang?: boolean; luc?: Date }): Trang {
  const trong = tho.findIndex((r) => !demO(r)), coDau = trong > 0 && trong < 14 && tho.slice(0, trong).every((r) => demO(r) <= 2) && tho.length > trong + 1;
  const dau = coDau ? tho.slice(0, trong) : [], rows = (coDau ? tho.slice(trong + 1) : tho).map((r) => [...r]);
  let tieuDe = o.motTrang ? o.ten : `${o.ten} · ${ten}`;
  const phu: string[] = [], ghiChu: string[] = [];
  dau.forEach((r, i) => {
    const c = r.filter(coGi).map((v) => typeof v === 'object' && v ? String(v.v) : String(v));
    if (!i) { const [a, ...b] = c[0].split(' · '); tieuDe = o.motTrang ? a : `${a} · ${ten}`; phu.push(...[...b, ...c.slice(1)].filter((x) => !(x.startsWith('POS: ') && o.loc.includes('POS')) && !x.endsWith(' —')).map((x) => x.replace(/^(\d{4})-(\d{2})$/, 'Tháng $2/$1'))); }
    // Bỏ mục không có giá trị, mục POS (đã ghi gọn ở o.loc) và giờ xuất (ghi một chỗ).
    else if (r.length > 1 && r[1] !== undefined ? c.length > 1 && c[1] !== '—' && !/^xuất lúc$/i.test(c[0]) && !(c[0] === 'POS' && o.loc.includes('POS')) : !/^xuất lúc$/i.test(c[0])) (c.length > 1 ? phu : ghiChu).push(c.join(': '));
  });
  const co = phu.join(' · ');
  if (o.ky && !/^Tháng |\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4}/.test(co)) phu.unshift(o.ky);
  if (o.loc && !co.includes('POS')) phu.push(o.loc);
  if (!/xuất (lúc )?\d/i.test(co)) phu.push(gioXuat(o.luc));
  // Trang "Cách tính", "Định nghĩa" không có dòng tiêu đề.
  if (/^(Cách tính|Định nghĩa)$/.test(ten) && rows[0]?.length === 2 && rows[0][0] !== 'Mục') rows.unshift(['Mục', 'Cách tính']);
  return { ten, dau: [tieuDe, dmy(phu.join(' · ')).replaceAll(' → ', ' đến '), ...ghiChu], rows, cotYen: 1 };
}

const TI_LE = /%|^(tỷ|tỉ) lệ|^TL |chuyển hàng\/chốt/i, MA = /^(mã|id)( |$)|^năm$/i, TONG = /^(tổng|cộng)(\s|$)/i;
const RONG_CHU = 60;
type Kieu = 'ten' | 'phu' | 'dau' | 'muc' | 'trong' | `${'chu' | 'dai' | 'so' | 'le' | 'pt' | 'ma' | 'ngay' | 'gio'}${'' | '-le' | '-tong'}`;
type OGhi = { v: string | number | null; k: Kieu };
const phanTram = (v: number) => Math.round(v * 100) / 10000;

function doiO(v: O, tiLe: boolean, ma: boolean, dai: boolean): { v: string | number | null; k: 'chu' | 'dai' | 'so' | 'le' | 'pt' | 'ma' | 'ngay' | 'gio' } {
  if (v && typeof v === 'object') return { v: v.v, k: v.z === GIO ? 'gio' : v.z === NGAY ? 'ngay' : Number.isInteger(v.v) ? 'so' : 'le' };
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return { v: null, k: 'chu' };
    if (tiLe) return { v: phanTram(v), k: 'pt' };
    return { v, k: ma ? 'ma' : Number.isInteger(v) || Math.abs(v) >= 1000 ? 'so' : 'le' };
  }
  if (!laChu(v)) return { v: null, k: tiLe ? 'pt' : 'chu' };
  let m = /^(\d{4}-\d{2}-\d{2})$/.exec(v);
  if (m) return { v: soNgay(m[1]), k: 'ngay' };
  m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
  if (m) return { v: soNgay(`${m[3]}-${m[2]}-${m[1]}`), k: 'ngay' };
  m = /^(\d{2}):(\d{2})[, ]+(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
  if (m) return { v: soNgay(`${m[5]}-${m[4]}-${m[3]}`) + (Number(m[1]) * 60 + Number(m[2])) / 1440, k: 'gio' };
  if (/^[+\-−]?\d[\d.,]*\s?%$/.test(v)) return { v, k: 'pt' }; // chênh lệch ghi bằng chữ: căn phải như số
  return { v, k: dai ? 'dai' : 'chu' };
}
const daiO = (o: { v: string | number | null; k: string }) => o.v === null ? 0 : o.k === 'pt' ? 6 : o.k === 'ngay' ? 10 : o.k === 'gio' ? 16 : typeof o.v === 'number' ? Math.round(Math.abs(o.v)).toLocaleString('en-US').length + (o.v < 0 ? 1 : 0) + (o.k === 'le' ? 2 : 0) : o.v.length;
/** Số dòng chữ khi xuống dòng theo từ trong cột rộng `w`. */
export function soDong(s: string, w: number): number {
  return s.split('\n').reduce((n, doan) => { let dong = 1, dai = 0; for (const t of doan.split(' ')) { if (dai && dai + 1 + t.length > w) { dong++; dai = 0; } dai += (dai ? 1 : 0) + t.length; if (dai > w) { dong += Math.ceil(dai / w) - 1; dai %= w; } } return n + dong; }, 0);
}
const cot = (c: number): string => (c >= 26 ? cot(Math.floor(c / 26) - 1) : '') + String.fromCharCode(65 + c % 26);

/** Trang đã xếp xong: mỗi ô biết giá trị và kiểu, đủ để viết XML (và để kiểm trong test). */
export type TrangXep = { ten: string; o: OGhi[][]; cao: (number | null)[]; rong: number[]; dongDau: number; cotYen: number; gop: number; soCot: number; locDen: number };
export function xepTrang(t: Trang): TrangXep {
  const tieuDe = t.rows[0] ?? [], soCot = Math.max(1, ...t.rows.map((r) => r.length)), than = t.rows.slice(1);
  // Bảng có hai dòng tiêu đề (Vận đơn chi tiết): dòng hai toàn chữ, ô đầu trống.
  const hai = than.length > 0 && !coGi(than[0][0]) && demO(than[0]) >= 2 && than[0].every((v) => !coGi(v) || typeof v === 'string');
  const dauCot = hai ? [tieuDe, than.shift()!] : [tieuDe];
  const tiLe = Array.from({ length: soCot }, (_, c) => laChu(tieuDe[c]) && TI_LE.test(tieuDe[c] as string));
  const ma = Array.from({ length: soCot }, (_, c) => laChu(tieuDe[c]) && MA.test(tieuDe[c] as string));
  const dai = Array.from({ length: soCot }, (_, c) => than.some((r) => laChu(r[c]) && (r[c] as string).length > RONG_CHU));
  let le = 0, tongCuoi = than.length;
  const thanXep = than.map((r, i): OGhi[] => {
    const n = demO(r);
    if (!n) { le = 0; return []; }
    if (n === 1 && laChu(r[0]) && soCot > 1 && (!i || !demO(than[i - 1]))) return [{ v: r[0] as string, k: 'muc' }];
    const tong = r.slice(0, 3).some((v) => laChu(v) && TONG.test(v)), dongTiLe = laChu(r[0]) && /^(tỷ|tỉ) lệ/i.test(r[0]);
    const duoi = tong ? '-tong' : le++ % 2 ? '-le' : '';
    return Array.from({ length: soCot }, (_, c) => { const x = doiO(r[c], tiLe[c] || (dongTiLe && c > 0), ma[c], dai[c]); return { v: x.v, k: `${x.k}${duoi}` as Kieu }; });
  });
  while (tongCuoi && thanXep[tongCuoi - 1][0]?.k.endsWith('-tong')) tongCuoi--;
  const ngan = (v: O) => laChu(v) ? dmy(v).replace(/ \(?%\)?$/, '').replace(/^(\d{4})-(\d{2})$/, '$2/$1') : v === null || v === undefined ? '' : String(typeof v === 'object' ? v.v : v);
  const dauXep = dauCot.map((r) => Array.from({ length: soCot }, (_, c): OGhi => ({ v: ngan(r[c]) || null, k: 'dau' })));
  const rong = Array.from({ length: soCot }, (_, c) => {
    if (t.rong?.[c]) return t.rong[c];
    const noiDung = thanXep.reduce((w, r) => Math.max(w, r[c] && r[c].k !== 'muc' ? daiO({ ...r[c], k: r[c].k.replace(/-.*/, '') }) + 4 : 0), 0);
    // Tiêu đề tự xuống dòng: cột chỉ cần vừa từ dài nhất và nửa tiêu đề, chừa chỗ nút lọc.
    const chu = dauXep.map((r) => String(r[c].v ?? '')), vua = Math.max(...chu.map((s) => Math.max(...s.split(/\s+/).map((x) => x.length)) + 5), ...chu.map((s) => Math.ceil(s.length / 2) + 5));
    return Math.min(RONG_CHU, Math.max(9, noiDung, vua));
  });
  // Dòng đầu gộp tới khi đủ rộng để đọc, không vượt quá bảng.
  let gop = 0, rongGop = rong[0];
  while (gop < soCot - 1 && rongGop < 120) rongGop += rong[++gop];
  const dau = t.dau.filter(laChu), o: OGhi[][] = [], cao: (number | null)[] = [];
  dau.forEach((s, i) => {
    o.push([{ v: s, k: i ? 'phu' : 'ten' }]);
    cao.push(i ? 14 * soDong(s, rongGop * 1.05) + 2 : 24 * soDong(s, rongGop * 0.6) + 4);
  });
  if (dau.length) { o.push([]); cao.push(6); }
  for (const r of dauXep) { o.push(r); cao.push(Math.max(24, 14 * Math.max(...r.map((x, c) => soDong(String(x.v ?? ''), rong[c] - 3))) + 8)); }
  const dongDau = o.length;
  for (const r of thanXep) { o.push(r); const d = Math.max(1, ...r.map((x, c) => x.k.startsWith('dai') && typeof x.v === 'string' ? soDong(x.v, rong[c] - 3) : 1)); cao.push(!r.length ? 8 : r[0].k === 'muc' ? 22 : 14 * Math.min(d, 28) + 4); }
  // Cột giữ yên chỉ khi còn chỗ xem các cột sau.
  let cotYen = Math.min(t.cotYen ?? 1, soCot - 1);
  while (cotYen > 0 && rong.slice(0, cotYen).reduce((a, b) => a + b, 0) > 50) cotYen--;
  return { ten: t.ten, o, cao, rong, dongDau, cotYen, gop: dau.length ? gop : 0, soCot, locDen: tongCuoi && soCot > 1 && !thanXep.some((r) => !r.length) ? dongDau + tongCuoi : 0 };
}

const esc = (s: string) => Array.from(s).filter((k) => k >= ' ' || k === '\n' || k === '\t' || k === '\r').join('').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const DAU_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';

/** Mọi kiểu ô của khuôn, theo thứ tự ghi vào styles.xml. */
const LOAI = ['chu', 'dai', 'so', 'le', 'pt', 'ma', 'ngay', 'gio'] as const;
const KIEU: Kieu[] = ['trong', 'ten', 'phu', 'dau', 'muc', ...LOAI.flatMap((l): Kieu[] => [l, `${l}-le`, `${l}-tong`])];
const SO_KIEU = new Map(KIEU.map((k, i) => [k, i]));
function stylesXml() {
  const phong = (them: string, co = 10, mau = '1B2B20') => `<font>${them}<sz val="${co}"/><color rgb="FF${mau}"/><name val="Arial"/><family val="2"/></font>`;
  const nen = (m: string) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${m}"/><bgColor indexed="64"/></patternFill></fill>`;
  const vien = (m: string) => `<border>${['left', 'right', 'top', 'bottom'].map((x) => `<${x} style="thin"><color rgb="FF${m}"/></${x}>`).join('')}<diagonal/></border>`;
  const FMT = { so: 3, le: 164, pt: 165, ma: 1, ngay: 166, gio: 167, chu: 0, dai: 0 };
  const xf = (k: Kieu) => {
    if (k === 'trong') return '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>';
    if (k === 'ten') return '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>';
    if (k === 'phu') return '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>';
    if (k === 'dau') return '<xf numFmtId="0" fontId="3" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>';
    if (k === 'muc') return '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>';
    const [loai, duoi] = k.split('-') as [keyof typeof FMT, string | undefined];
    const ngang = loai === 'chu' || loai === 'dai' ? 'left' : loai === 'ngay' || loai === 'gio' ? 'center' : 'right';
    return `<xf numFmtId="${FMT[loai]}" fontId="${duoi === 'tong' ? 4 : 0}" fillId="${duoi === 'tong' ? 4 : duoi ? 3 : 0}" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${ngang}" vertical="center"${ngang === 'center' ? '' : ' indent="1"'}${loai === 'dai' ? ' wrapText="1"' : ''}/></xf>`;
  };
  return `${DAU_XML}<styleSheet ${NS}><numFmts count="4"><numFmt numFmtId="164" formatCode="#,##0.0"/><numFmt numFmtId="165" formatCode="0.0%"/><numFmt numFmtId="166" formatCode="${NGAY}"/><numFmt numFmtId="167" formatCode="${GIO}"/></numFmts>`
    + `<fonts count="5">${phong('')}${phong('<b/>', 16, '186932')}${phong('', 9, '66756B')}${phong('<b/>', 10, 'FFFFFF')}${phong('<b/>', 10, '12401F')}</fonts>`
    + `<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${nen('186932')}${nen('F5FAF3')}${nen('DCECD0')}</fills>`
    + `<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border>${vien('D3DED2')}${vien('4E8F62')}</borders>`
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + `<cellXfs count="${KIEU.length}">${KIEU.map(xf).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="0"/><tableStyles count="0" defaultTableStyle="TableStyleMedium9" defaultPivotStyle="PivotStyleLight16"/></styleSheet>`;
}

function trangXml(x: TrangXep, chuSo: (s: string) => number, dauTien: boolean) {
  const cuoi = `${cot(x.soCot - 1)}${Math.max(1, x.o.length)}`, soDauTrang = x.o.findIndex((r) => r[0]?.k === 'dau');
  const dong = x.o.map((r, i) => {
    const o = r.map((c, j) => { const s = SO_KIEU.get(c.k), a = `${cot(j)}${i + 1}`; return c.v === null ? `<c r="${a}" s="${s}"/>` : typeof c.v === 'number' ? `<c r="${a}" s="${s}"><v>${c.v}</v></c>` : `<c r="${a}" s="${s}" t="s"><v>${chuSo(c.v)}</v></c>`; }).join('');
    return `<row r="${i + 1}"${x.cao[i] ? ` ht="${x.cao[i]}" customHeight="1"` : ''}>${o}</row>`;
  }).join('');
  const goc = `${cot(x.cotYen)}${x.dongDau + 1}`, o = x.cotYen ? 'bottomRight' : 'bottomLeft';
  const gop = x.gop ? Array.from({ length: Math.max(0, soDauTrang - 1) }, (_, i) => `<mergeCell ref="A${i + 1}:${cot(x.gop)}${i + 1}"/>`) : [];
  return `${DAU_XML}<worksheet ${NS}><sheetPr><tabColor rgb="FF186932"/><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${cuoi}"/>`
    + `<sheetViews><sheetView showGridLines="0"${dauTien ? ' tabSelected="1"' : ''} workbookViewId="0"><pane ${x.cotYen ? `xSplit="${x.cotYen}" ` : ''}ySplit="${x.dongDau}" topLeftCell="${goc}" activePane="${o}" state="frozen"/><selection pane="${o}" activeCell="${goc}" sqref="${goc}"/></sheetView></sheetViews>`
    + `<sheetFormatPr defaultRowHeight="18" customHeight="1"/><cols>${x.rong.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w + 1}" customWidth="1"/>`).join('')}</cols><sheetData>${dong}</sheetData>`
    + (x.locDen ? `<autoFilter ref="A${x.dongDau}:${cot(x.soCot - 1)}${x.locDen}"/>` : '')
    + (gop.length ? `<mergeCells count="${gop.length}">${gop.join('')}</mergeCells>` : '')
    + `<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="${Math.max(1, Math.round(x.rong.reduce((a, b) => a + b, 0) / 500))}" fitToHeight="0"/><headerFooter><oddFooter>&amp;C&amp;P / &amp;N</oddFooter></headerFooter>`
    + `<ignoredErrors><ignoredError sqref="A1:${cuoi}" numberStoredAsText="1"/></ignoredErrors></worksheet>`;
}

export type Cfb = { read: (d: Uint8Array, o: { type: 'array' }) => object; write: (z: object, o: { fileType: 'zip'; type: 'array'; compression: true }) => ArrayLike<number>; find: (z: object, path: string) => { content: ArrayLike<number>; size: number } | null };
type Vo = { utils: { book_new: () => object; aoa_to_sheet: (r: string[][]) => object; book_append_sheet: (wb: never, ws: never, ten: string) => unknown }; write: (wb: never, o: { type: 'array'; bookType: 'xlsx'; bookSST: true }) => ArrayBuffer };
const tenHopLe = (s: string) => s.replaceAll(/[\\/?*:[\]]/g, '-').slice(0, 31);

/** Dựng file .xlsx theo khuôn. XLSX là thư viện đang dùng (dựng vỏ file), cfb là phần đóng gói zip đi kèm nó. */
export function dungFile(XLSX: unknown, cfb: Cfb, trangs: Trang[]): Uint8Array {
  const lib = XLSX as Vo, vo = lib.utils.book_new(), xep = trangs.map((t) => xepTrang({ ...t, ten: tenHopLe(t.ten) }));
  for (const x of xep) lib.utils.book_append_sheet(vo as never, lib.utils.aoa_to_sheet([['.']]) as never, x.ten);
  const zip = cfb.read(new Uint8Array(lib.write(vo as never, { type: 'array', bookType: 'xlsx', bookSST: true })), { type: 'array' });
  const thay = (duong: string, f: (cu: string) => string) => {
    const e = cfb.find(zip, duong);
    if (!e) throw new Error(`Thiếu ${duong} trong vỏ file Excel.`);
    const b = new TextEncoder().encode(f(new TextDecoder().decode(new Uint8Array(e.content)))); e.content = b; e.size = b.length;
  };
  const chu = new Map<string, number>(); let luot = 0;
  const chuSo = (s: string) => { luot++; let i = chu.get(s); if (i === undefined) { i = chu.size; chu.set(s, i); } return i; };
  xep.forEach((x, i) => thay(`/xl/worksheets/sheet${i + 1}.xml`, () => trangXml(x, chuSo, !i)));
  thay('/xl/sharedStrings.xml', () => `${DAU_XML}<sst ${NS} count="${luot}" uniqueCount="${chu.size}">${[...chu.keys()].map((s) => `<si><t xml:space="preserve">${esc(s.slice(0, 32000))}</t></si>`).join('')}</sst>`);
  thay('/xl/styles.xml', stylesXml);
  const nhay = (s: string) => esc(`'${s.replaceAll("'", "''")}'`);
  const ten = xep.map((x, i) => (x.locDen ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${nhay(x.ten)}!$A$${x.dongDau}:$${cot(x.soCot - 1)}$${x.locDen}</definedName>` : '')
    + `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${nhay(x.ten)}!$${x.dongDau}:$${x.dongDau}</definedName>`).join('');
  thay('/xl/workbook.xml', (s) => s.replace('</sheets>', `</sheets><definedNames>${ten}</definedNames>`));
  return new Uint8Array(cfb.write(zip, { fileType: 'zip', type: 'array', compression: true }));
}
