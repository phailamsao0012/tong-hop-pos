// Phần thuần của kênh gửi báo cáo (Zalo / App / Cả hai, anh Vũ 13/12/2026): trình duyệt và test dùng chung, không import env.
export const KENH_KEY = 'zalo_kenh_v1';
export const KENHS = ['zalo', 'app', 'ca_hai'] as const;
export type Kenh = (typeof KENHS)[number];
export type KenhMap = Record<string, Kenh>;
export const KENH_LABELS: Record<Kenh, string> = { zalo: 'Zalo', app: 'App', ca_hai: 'Cả hai' };

export function parseKenhMap(raw: unknown): KenhMap {
  let v = raw;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { return {}; } }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: KenhMap = {};
  for (const [id, k] of Object.entries(v as Record<string, unknown>)) if (k === 'app' || k === 'ca_hai') out[id] = k;
  return out;
}
/** Lưu từ màn Cài đặt: chỉ id có trong danh bạ, chỉ 3 giá trị; 'zalo' không lưu (mặc định). */
export function validateKenhMap(raw: unknown, contactIds: Set<string>): KenhMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Dữ liệu kênh gửi không hợp lệ.');
  const out: KenhMap = {};
  for (const [id, k] of Object.entries(raw as Record<string, unknown>)) {
    if (!contactIds.has(id) || !(KENHS as readonly unknown[]).includes(k)) throw new Error('Dữ liệu kênh gửi không hợp lệ.');
    if (k !== 'zalo') out[id] = k as Kenh;
  }
  return out;
}
export const kenhOf = (map: KenhMap, contactId: string | null | undefined): Kenh => (contactId && map[contactId]) || 'zalo';

/**
 * Chọn kênh cho một tin (thuần, test được). zalo(): gửi Zalo, true khi tới. app(): gửi app, true khi tới.
 * Trả true khi ít nhất một kênh tới. kenh 'app' mà app hỏng / chưa gắn tài khoản → rơi về Zalo.
 */
export async function deliverByKenh(kenh: Kenh, hasUser: boolean, zalo: () => Promise<boolean>, app: () => Promise<boolean>, log: (msg: string) => void = (m) => console.error(m)): Promise<boolean> {
  if (kenh === 'zalo') return zalo();
  let appOk = false;
  if (!hasUser) log(`kenh ${kenh}: người nhận chưa gắn tài khoản web, gửi Zalo`);
  else {
    try { appOk = await app(); } catch { appOk = false; }
    if (!appOk) log(`kenh ${kenh}: gửi app lỗi${kenh === 'app' ? ', gửi Zalo thay' : ''}`);
  }
  if (kenh === 'app' && appOk) return true;
  const zaloOk = await zalo();
  return appOk || zaloOk;
}

export function toBase64(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
/** Dòng tóm tắt cho thông báo màn khoá: dòng đầu của tin, ngắn. */
export const tomTatOf = (text: string) => (text.split('\n').find((l) => l.trim()) ?? '').trim().slice(0, 80) || 'Báo cáo mới';

