// Hàm ký HMAC-SHA256 máy-với-máy (cùng công thức với lib/dao-tao/ky.ts trên web tổng) và tiện ích gọi web tổng.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { docCauHinh, type Env } from './types';

export const HEADER_DAO_TAO_TS = 'x-dao-tao-ts';
export const HEADER_DAO_TAO_SIG = 'x-dao-tao-sig';

/** hex(HMAC-SHA256(khoa, ts + "\n" + phuongThuc + "\n" + duongDan + "\n" + than)). */
export function kyYeuCau(
  khoa: string,
  ts: string,
  phuongThuc: string,
  duongDan: string,
  than: string,
): string {
  return createHmac('sha256', khoa)
    .update(`${ts}\n${phuongThuc.toUpperCase()}\n${duongDan}\n${than}`)
    .digest('hex');
}

export function sha256Hex(chuoi: string): string {
  return createHash('sha256').update(chuoi).digest('hex');
}

export function ngauNhienHex(soByte = 32): string {
  return randomBytes(soByte).toString('hex');
}

/** So sánh khoá bí mật theo thời gian hằng số. */
export function soAnToan(a: string | undefined | null, b: string | undefined | null): boolean {
  const s1 = a?.trim() ?? '';
  const s2 = b?.trim() ?? '';
  if (!s1 || !s2) return false;
  const h1 = createHash('sha256').update(s1).digest();
  const h2 = createHash('sha256').update(s2).digest();
  return s1.length === s2.length && timingSafeEqual(h1, h2);
}

/** Băm SHA-256 hai bên rồi so sánh hằng thời gian (không so chuỗi hay độ dài trực tiếp). */
export function soMatKhauHangThoiGian(nhap: string, biMat: string): boolean {
  const h1 = createHash('sha256').update(nhap, 'utf8').digest();
  const h2 = createHash('sha256').update(biMat, 'utf8').digest();
  return timingSafeEqual(h1, h2);
}

export interface KetQuaWebTong {
  ok: boolean;
  status: number;
  text: string;
  loiMang?: boolean;
}

/** Gọi sang web tổng bằng chữ ký HMAC. Luôn dùng giờ thật Date.now() cho chữ ký (mục 5.8). */
export async function goiWebTong(
  env: Env,
  phuongThuc: 'GET' | 'POST',
  duongDan: string,
  vao?: unknown,
  timeoutMs = 5_000,
): Promise<KetQuaWebTong> {
  const khoa = env.DAO_TAO_KEY?.trim() ?? '';
  if (!khoa) {
    return { ok: false, status: 503, text: '', loiMang: true };
  }
  const { webTongUrl } = docCauHinh(env);
  const dauNoi = duongDan.includes('?') ? '&' : '?';
  const duongDanKy = `${duongDan}${dauNoi}_rid=${ngauNhienHex(8)}`;
  const than = phuongThuc === 'GET' || vao === undefined ? '' : JSON.stringify(vao);
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = kyYeuCau(khoa, ts, phuongThuc, duongDanKy, than);
  const headers: Record<string, string> = {
    [HEADER_DAO_TAO_TS]: ts,
    [HEADER_DAO_TAO_SIG]: sig,
  };
  if (phuongThuc === 'POST') headers['content-type'] = 'application/json';
  try {
    const res = await fetch(`${webTongUrl}${duongDanKy}`, {
      method: phuongThuc,
      headers,
      ...(phuongThuc === 'GET' ? {} : { body: than }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } catch {
    return { ok: false, status: 503, text: '', loiMang: true };
  }
}
