// Bản cài Android phát qua web (28/12/2026, plan android-du-nhu-iphone): thông tin bản mới nhất đọc từ ban-moi.json trên PC (pc/apk.ts).
// Tệp thiếu, sai mã SHA256 hoặc chép dở thì coi như chưa có bản, không phát tệp hỏng cho ai.
export type KhoApk = {
  /** Nội dung ban-moi.json; null = chưa có. */ banMoi(): Promise<string | null>;
  tep(ten: string): Promise<{ dungLuong: number; sha256: string } | null>;
  mo(ten: string): ReadableStream | null;
};
/** ban-moi.json: maBan = versionCode, tenBan = versionName, batBuocTu = bản thấp hơn số này phải cập nhật mới dùng tiếp. */
export type BanAndroid = { maBan: number; tenBan: string; tep: string; sha256: string; ngay: string; ghiChu: string[]; batBuocTu: number };

export function docBanMoi(chu: string | null): BanAndroid | null {
  let v: Partial<Record<keyof BanAndroid, unknown>> | null = null;
  // PowerShell ghi UTF-8 kèm BOM: bỏ trước khi đọc.
  try { v = chu ? JSON.parse(chu.replace(/^\uFEFF/, '')) : null; } catch { return null; }
  if (!v || typeof v !== 'object') return null;
  const { maBan, tenBan, tep, sha256, ngay } = v, bat = v.batBuocTu ?? 0;
  if (!Number.isSafeInteger(maBan) || Number(maBan) < 1 || typeof tenBan !== 'string' || !/^[\w.-]{1,30}$/.test(tenBan) || typeof tep !== 'string' || typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(sha256)) return null;
  // Đòi bản cao hơn bản đang phát thì mọi máy bị khoá mà không có gì để cài.
  if (!Number.isSafeInteger(bat) || Number(bat) < 0 || Number(bat) > Number(maBan)) return null;
  return {
    maBan: Number(maBan), tenBan, tep, sha256: sha256.toLowerCase(), ngay: typeof ngay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ngay) ? ngay : '', batBuocTu: Number(bat),
    ghiChu: (Array.isArray(v.ghiChu) ? v.ghiChu : []).filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, 10).map((x) => x.trim().slice(0, 200)),
  };
}

/** Bản đang phát: tệp có thật và đúng mã SHA256 ghi trong ban-moi.json. */
export async function banDangPhat(kho: KhoApk | undefined): Promise<(BanAndroid & { dungLuong: number }) | null> {
  const ban = kho ? docBanMoi(await kho.banMoi()) : null, tep = ban && await kho!.tep(ban.tep);
  if (!ban || !tep) return null;
  if (tep.sha256 !== ban.sha256) { console.error('android: tệp cài không đúng mã SHA256 trong ban-moi.json, không phát'); return null; }
  return { ...ban, dungLuong: tep.dungLuong };
}

export const DUONG_TAI = '/api/app/android/tai';
export type TraLoiBan = { coBan: false } | { coBan: true; maBan: number; tenBan: string; ngay: string; ghiChu: string[]; dungLuong: number; sha256: string; tai: string; /** Máy đang chạy bản cũ hơn. */ coMoi: boolean; /** Phải cập nhật mới dùng tiếp. */ batBuoc: boolean };
/** Trả lời cho app: `dang` là maBan của máy; không gửi thì chỉ xem thông tin bản. */
export function traLoiBan(b: Awaited<ReturnType<typeof banDangPhat>>, dang: number | null): TraLoiBan {
  if (!b) return { coBan: false };
  const { maBan, tenBan, ngay, ghiChu, dungLuong, sha256 } = b;
  return { coBan: true, maBan, tenBan, ngay, ghiChu, dungLuong, sha256, tai: DUONG_TAI, coMoi: dang !== null && dang < maBan, batBuoc: dang !== null && dang < b.batBuocTu };
}
