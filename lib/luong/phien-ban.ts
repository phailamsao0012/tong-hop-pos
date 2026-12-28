// Cơ chế hoa hồng theo tháng (anh Vũ duyệt plan 14 việc 09/12/2026, việc 1): sửa ở trang Lương áp TỪ tháng đang sửa trở đi,
// tháng trước giữ nguyên (trừ khi bấm "Áp cả tháng trước"); có tỉ lệ riêng từng người; mỗi lần lưu ghi ai sửa, lúc nào, và giữ bản
// trước để bấm "Về bản trước". Hàm thuần (không đụng D1) để test được; đọc/ghi ở lib/luong/cai-dat.ts.
//   luong_co_che_v1        = bản gốc (áp mọi tháng chưa có phiên bản riêng), như trước
//   luong_co_che_thang_v1  = PhienBanLuu dưới đây
export const LUONG_THANG_KEY = 'luong_co_che_thang_v1';
const MAX_LICH_SU = 20;

/** Tỉ lệ riêng: mã người POS → % hoa hồng thay cho % của bậc (thưởng doanh số của bậc giữ nguyên). */
export type TiLeRieng = Record<string, number>;
export type PhienBan = { tu: string; value: string; rieng: TiLeRieng };
export type LichSuSua = { luc: string; boi: string; thang: string | null; caThangTruoc: boolean };
type ChupLai = { goc: string | null; riengGoc: TiLeRieng; phienBan: PhienBan[] };
export type PhienBanLuu = { phienBan: PhienBan[]; riengGoc: TiLeRieng; lichSu: (LichSuSua & { truoc: ChupLai })[] };
export const PHIEN_BAN_TRONG: PhienBanLuu = { phienBan: [], riengGoc: {}, lichSu: [] };

const THANG = /^\d{4}-(0[1-9]|1[0-2])$/;
export const laThang = (v: unknown): v is string => typeof v === 'string' && THANG.test(v);

/** Kiểm tỉ lệ riêng gửi lên: tối đa 2000 người, mỗi người 0–100%, null/'' = bỏ. */
export function kiemRieng(input: unknown): { rieng?: TiLeRieng; loi?: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { loi: 'Tỉ lệ riêng không hợp lệ.' };
  const out: TiLeRieng = {};
  const list = Object.entries(input as Record<string, unknown>);
  if (list.length > 2000) return { loi: 'Quá nhiều người.' };
  for (const [id, v] of list) {
    if (!id || id.length > 100) return { loi: 'Mã người không hợp lệ.' };
    if (v === null || v === '' || v === undefined) continue;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100) return { loi: 'Tỉ lệ riêng phải từ 0 tới 100%.' };
    out[id] = Math.round(v * 1000) / 1000;
  }
  return { rieng: out };
}

export function docPhienBan(value: string | null | undefined): PhienBanLuu {
  if (!value) return PHIEN_BAN_TRONG;
  try {
    const v = JSON.parse(value) as Partial<PhienBanLuu>;
    const phienBan = Array.isArray(v.phienBan) ? v.phienBan.filter((p) => p && laThang(p.tu) && typeof p.value === 'string').map((p) => ({ tu: p.tu, value: p.value, rieng: kiemRieng(p.rieng ?? {}).rieng ?? {} })) : [];
    phienBan.sort((a, b) => a.tu.localeCompare(b.tu));
    return { phienBan, riengGoc: kiemRieng(v.riengGoc ?? {}).rieng ?? {}, lichSu: Array.isArray(v.lichSu) ? v.lichSu.slice(-MAX_LICH_SU) : [] };
  } catch { return PHIEN_BAN_TRONG; }
}

/** Bản áp cho tháng `thang`: phiên bản mới nhất có tu ≤ thang, không có thì bản gốc. */
export function banChoThang(s: PhienBanLuu, goc: string | null, thang: string | null): { value: string | null; rieng: TiLeRieng; tu: string | null } {
  const p = thang ? [...s.phienBan].reverse().find((x) => x.tu <= thang) : undefined;
  return p ? { value: p.value, rieng: p.rieng, tu: p.tu } : { value: goc, rieng: s.riengGoc, tu: null };
}

/** Lưu một bản: thang = tháng đang sửa (áp từ tháng đó trở đi, bỏ phiên bản các tháng sau); caThangTruoc hoặc thang null = áp mọi tháng
 *  (ghi vào bản gốc, bỏ hết phiên bản). Trả trạng thái mới và bản gốc mới. Bản cũ được chụp lại vào lịch sử để "Về bản trước". */
export function luuBan(s: PhienBanLuu, goc: string | null, input: { value: string; rieng: TiLeRieng; thang: string | null; caThangTruoc: boolean; boi: string; luc: string }): { s: PhienBanLuu; goc: string | null } {
  const truoc: ChupLai = { goc, riengGoc: s.riengGoc, phienBan: s.phienBan };
  const ghi: LichSuSua = { luc: input.luc, boi: input.boi, thang: input.thang, caThangTruoc: input.caThangTruoc || !input.thang };
  const lichSu = [...s.lichSu, { ...ghi, truoc }].slice(-MAX_LICH_SU);
  if (ghi.caThangTruoc) return { s: { phienBan: [], riengGoc: input.rieng, lichSu }, goc: input.value };
  const phienBan = [...s.phienBan.filter((p) => p.tu < input.thang!), { tu: input.thang!, value: input.value, rieng: input.rieng }];
  return { s: { phienBan, riengGoc: s.riengGoc, lichSu }, goc };
}

/** Về bản trước lần lưu gần nhất (bỏ lần lưu đó khỏi lịch sử; ai bấm, lúc nào ghi ở nhật ký audit_log); không còn bản nào thì null. */
export function veBanTruoc(s: PhienBanLuu): { s: PhienBanLuu; goc: string | null; boLan: LichSuSua } | null {
  const last = s.lichSu[s.lichSu.length - 1];
  if (!last) return null;
  const { truoc, ...boLan } = last;
  return { s: { phienBan: truoc.phienBan, riengGoc: truoc.riengGoc, lichSu: s.lichSu.slice(0, -1) }, goc: truoc.goc, boLan };
}

/** Lịch sử để hiện (không kèm bản chụp). */
export const lichSuHien = (s: PhienBanLuu): LichSuSua[] => s.lichSu.map(({ luc, boi, thang, caThangTruoc }) => ({ luc, boi, thang, caThangTruoc })).reverse();
