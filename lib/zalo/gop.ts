// Ghép mọi ảnh báo cáo của một người ở cùng một mốc thành 1 ảnh (anh Vũ 17/12/2026: "chữ tối ưu lại, không cần dài dòng đâu, tối ưu ở ảnh cho t là được";
// plan docs/plans/2026-12-17-gop-anh-zalo, G1 + G2). Phần thuần: chia nhóm và xếp chỗ. Gửi ở lib/zalo/gop-gui.ts, vẽ ở app/zalo-gop-image.tsx.
export const GOP_KEY = 'zalo_gop_v1';
/** cols: 1 = nối dọc (ảnh mẫu 17/12), 2 = hai cột. moiAnh: tối đa mấy phần trong 1 ảnh (ảnh team tính nửa phần); 0 = không giới hạn.
 *  baoCho: mã tài khoản web nhận tin báo sắp hết hạn mức, trên app. */
export type GopSettings = { on: boolean; cols: 1 | 2; moiAnh: number; baoCho: string[] };
export const DEFAULT_GOP: GopSettings = { on: true, cols: 1, moiAnh: 0, baoCho: [] };
export function parseGop(raw: unknown): GopSettings {
  let v = raw;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = null; } }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return DEFAULT_GOP;
  const x = v as Partial<GopSettings>;
  return {
    on: x.on !== false, cols: x.cols === 2 ? 2 : 1,
    moiAnh: typeof x.moiAnh === 'number' && x.moiAnh > 0 ? x.moiAnh : 0,
    baoCho: Array.isArray(x.baoCho) ? x.baoCho.filter((i): i is string => typeof i === 'string' && !!i) : [],
  };
}

/** Ảnh ghép lưu trong kho ảnh Zalo: chỉ giữ mã các ảnh con (đã lưu riêng), nên nhiều người chung ảnh con không tốn thêm chỗ. */
export type GopImage = { kind: 'gop'; cols: 1 | 2; ids: string[] };

/** Người nhận chỉ trong app: mỗi phần một tin riêng từ bot của phần đó, chú thích 1 dòng (ảnh team thêm tên team; nhiều ảnh cùng bot thì đánh số). */
export function tachBot<T extends { bot: string; team: string }>(parts: T[]): { phan: T; duoi: string }[] {
  const n = new Map<string, number>(), i = new Map<string, number>();
  for (const p of parts) if (!p.team) n.set(p.bot, (n.get(p.bot) ?? 0) + 1);
  return parts.map((phan) => {
    if (phan.team) return { phan, duoi: ` · ${phan.team}` };
    const k = (i.get(phan.bot) ?? 0) + 1; i.set(phan.bot, k);
    return { phan, duoi: n.get(phan.bot)! > 1 ? ` (${k}/${n.get(phan.bot)})` : '' };
  });
}

/** Chia các phần của một người thành từng ảnh: nhẹ = ảnh team (nửa bề ngang) tính nửa phần. */
export function chiaAnh<T extends { nho: boolean }>(parts: T[], s: Pick<GopSettings, 'on' | 'moiAnh'>): T[][] {
  if (!s.on) return parts.map((p) => [p]);
  if (!s.moiAnh) return parts.length ? [parts] : [];
  const out: T[][] = [];
  let used = 0;
  for (const p of parts) {
    const w = p.nho ? 0.5 : 1;
    if (!out.length || used + w > s.moiAnh) { out.push([]); used = 0; }
    out[out.length - 1].push(p); used += w;
  }
  return out;
}

export const GOP_COL = 1080, GOP_GAP = 14;
export type GopBox = { i: number; x: number; y: number; w: number; h: number; scale: number };
type Size = { w: number; h: number };
/** Xếp các ảnh con: ảnh rộng 1080 chiếm cả cột; các ảnh team rộng 720 liền nhau xếp 2 cột nhỏ (team kế tiếp vào bên đang ngắn hơn).
 *  Toàn ảnh team thì giữ nguyên cỡ chữ, khung rộng 720 × 2. Một ảnh team lẻ giữa các ảnh lớn nằm giữa khung. */
export function xepGop(parts: Size[], cols: 1 | 2 = 1): { width: number; height: number; boxes: GopBox[] } {
  const small = (p: Size) => p.w < GOP_COL;
  const allSmall = parts.length > 1 && parts.every(small);
  const colW = allSmall ? parts[0].w * 2 + GOP_GAP : GOP_COL;
  // Gom thành khối: 1 ảnh lớn, hoặc một dãy ảnh team liền nhau.
  const blocks: { h: number; boxes: GopBox[] }[] = [];
  for (let i = 0; i < parts.length;) {
    if (!small(parts[i])) { blocks.push({ h: parts[i].h, boxes: [{ i, x: 0, y: 0, w: parts[i].w, h: parts[i].h, scale: 1 }] }); i++; continue; }
    let j = i; while (j < parts.length && small(parts[j])) j++;
    if (j - i === 1) { const p = parts[i]; blocks.push({ h: p.h, boxes: [{ i, x: Math.round((colW - p.w) / 2), y: 0, w: p.w, h: p.h, scale: 1 }] }); i = j; continue; }
    const half = (colW - GOP_GAP) / 2, tall = [0, 0], boxes: GopBox[] = [];
    for (let k = i; k < j; k++) {
      const side = tall[1] < tall[0] ? 1 : 0, scale = half / parts[k].w, h = Math.ceil(parts[k].h * scale);
      const y = tall[side] ? tall[side] + GOP_GAP : 0;
      boxes.push({ i: k, x: side ? half + GOP_GAP : 0, y, w: half, h, scale });
      tall[side] = y + h;
    }
    blocks.push({ h: Math.max(...tall), boxes }); i = j;
  }
  const n = cols === 2 && blocks.length > 1 ? 2 : 1, y = Array.from({ length: n }, () => 0), boxes: GopBox[] = [];
  for (const b of blocks) {
    const c = n === 2 && y[1] < y[0] ? 1 : 0, top = y[c] ? y[c] + GOP_GAP : 0;
    for (const x of b.boxes) boxes.push({ ...x, x: x.x + c * (colW + GOP_GAP), y: x.y + top });
    y[c] = top + b.h;
  }
  return { width: n === 2 ? colW * 2 + GOP_GAP : colW, height: Math.max(1, ...y), boxes };
}

/** Bản chữ thay ảnh (leader / nhân viên khi Zalo không nhận ảnh): nối các phần, mỗi tin tối đa 2.000 ký tự, không cắt giữa phần. */
export function noiChu(texts: string[], max = 2000): string[] {
  const out: string[] = [];
  for (const raw of texts.filter((x) => x.trim())) {
    const t = raw.slice(0, max), last = out.at(-1);
    if (last !== undefined && last.length + 2 + t.length <= max) out[out.length - 1] = `${last}\n\n${t}`;
    else out.push(t);
  }
  return out;
}
