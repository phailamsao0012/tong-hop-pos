// Xác thực máy-với-máy giữa web đào tạo (Cloudflare Workers) và web tổng bằng HMAC-SHA256.
// Thuần logic, không import React. Cùng công thức với dao-tao/src/ky.ts và bộ vector kiem-thu/ky-vector.json.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const HEADER_DAO_TAO_TS = 'x-dao-tao-ts';
export const HEADER_DAO_TAO_SIG = 'x-dao-tao-sig';

const LECH_GIO_TOI_DA_GIAY = 60;
const NHO_CHU_KY_MS = 2 * 60_000;
const NHO_TOI_DA = 10_000;

const chuKyDaDung = new Map<string, number>();

export function xoaNhoChuKy(): void {
  chuKyDaDung.clear();
}

function donNhoChuKy(nowMs: number): void {
  for (const [k, hetHan] of chuKyDaDung) {
    if (hetHan <= nowMs) chuKyDaDung.delete(k);
  }
  while (chuKyDaDung.size > NHO_TOI_DA) {
    const dau = chuKyDaDung.keys().next().value;
    if (dau === undefined) break;
    chuKyDaDung.delete(dau);
  }
}

/** Tính chữ ký hex HMAC-SHA256(khoa, ts + "\n" + phuongThuc + "\n" + duongDan + "\n" + than). */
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

export type KetQuaKiemChuKy =
  | { ok: true }
  | { ok: false; status: 401 | 503; error: string };

/** Kiểm tra khoá, độ lệch giờ (±60s), chữ ký bằng timingSafeEqual và chống gửi lại trong 2 phút. */
export function kiemChuKyYeuCau(
  request: Request,
  khoa: string | undefined,
  than: string,
  nowMs = Date.now(),
): KetQuaKiemChuKy {
  const key = khoa?.trim() ?? '';
  if (!key) {
    return { ok: false, status: 503, error: 'Chưa cấu hình khoá đào tạo' };
  }

  const ts = request.headers.get(HEADER_DAO_TAO_TS)?.trim() ?? '';
  const sig = request.headers.get(HEADER_DAO_TAO_SIG)?.trim() ?? '';
  if (!/^\d{1,16}$/.test(ts) || !/^[0-9a-f]{64}$/i.test(sig)) {
    return { ok: false, status: 401, error: 'Sai chữ ký' };
  }

  const tsNum = Number(ts);
  const nowSec = Math.floor(nowMs / 1000);
  if (!Number.isSafeInteger(tsNum) || Math.abs(nowSec - tsNum) > LECH_GIO_TOI_DA_GIAY) {
    return { ok: false, status: 401, error: 'Sai chữ ký' };
  }

  const url = new URL(request.url);
  const duongDan = url.pathname + url.search;
  const mongDoi = kyYeuCau(key, ts, request.method, duongDan, than);
  const sigLower = sig.toLowerCase();
  const bufNhan = Buffer.from(sigLower, 'hex');
  const bufMong = Buffer.from(mongDoi, 'hex');
  if (bufNhan.length !== 32 || bufMong.length !== 32 || !timingSafeEqual(bufNhan, bufMong)) {
    return { ok: false, status: 401, error: 'Sai chữ ký' };
  }

  donNhoChuKy(nowMs);
  if (chuKyDaDung.has(sigLower)) {
    return { ok: false, status: 401, error: 'Sai chữ ký' };
  }
  chuKyDaDung.set(sigLower, nowMs + NHO_CHU_KY_MS);
  return { ok: true };
}
