// Ảnh sản phẩm cho ảnh Zalo (ký hiệu C, việc 10, 09/12/2026): tải /sp/<mã>.png từ chính web một lần, giữ trong bộ nhớ tiến trình
// dạng data URI để satori không phải tự tải (tải lỗi thì ảnh Zalo vẫn vẽ, chỉ ghi mã chữ). Dùng chung cho /api/zalo/anh và xem trước.
import { SP_ANH } from '@/lib/shared/san-pham-chung';

const memo = new Map<string, string>();
const bytesToBase64 = (buf: ArrayBuffer) => {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCodePoint(...b.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Trả { mã: data URI } cho các mã có ảnh; mã không tải được thì bỏ qua. */
export async function loadSpIcons(origin: string, khs: readonly string[]): Promise<Record<string, string>> {
  const want = [...new Set(khs)].filter((kh) => SP_ANH.has(kh));
  await Promise.all(want.filter((kh) => !memo.has(kh)).map(async (kh) => {
    try {
      const res = await fetch(`${origin}/sp/${kh}.png`, { signal: AbortSignal.timeout(5000) });
      if (res.ok && (res.headers.get('content-type') ?? '').includes('image/png')) memo.set(kh, `data:image/png;base64,${bytesToBase64(await res.arrayBuffer())}`);
    } catch { /* bỏ qua: ảnh Zalo ghi mã chữ */ }
  }));
  return Object.fromEntries(want.filter((kh) => memo.has(kh)).map((kh) => [kh, memo.get(kh)!]));
}
