// Ghép nhiều ảnh PNG đã vẽ thành một ảnh PNG, theo chỗ đã xếp ở lib/zalo/gop.ts.
// Không vẽ cả ảnh dài bằng một khung next/og: thời gian vẽ tăng theo bình phương chiều cao (đo 22/12/2026: 5 trang sếp + 2 team quá 50 giây,
// vẽ rời rồi ghép điểm ảnh thì vài giây), mà lúc vẽ là web đứng.
import { promisify } from 'node:util';
import { deflate, inflate } from 'node:zlib';

const giaiNen = promisify(inflate), nen = promisify(deflate) as (b: Uint8Array, o: { level: number }) => Promise<Buffer>;
const DAU = [137, 80, 78, 71, 13, 10, 26, 10];
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** Đọc PNG 8 bit, màu RGB hoặc RGBA, không đan dòng (đúng loại next/og xuất ra). px: từng dòng liền nhau, chưa có byte lọc. */
export async function docPng(file: Uint8Array): Promise<{ width: number; height: number; kenh: 3 | 4; px: Uint8Array }> {
  if (DAU.some((v, i) => file[i] !== v)) throw new Error('png: sai định dạng');
  const v = new DataView(file.buffer, file.byteOffset, file.byteLength), idat: Uint8Array[] = [];
  let width = 0, height = 0, kenh: 3 | 4 = 4;
  for (let p = 8; p + 12 <= file.length;) {
    const len = v.getUint32(p), loai = String.fromCharCode(...file.subarray(p + 4, p + 8)), d = p + 8;
    if (loai === 'IHDR') {
      width = v.getUint32(d); height = v.getUint32(d + 4);
      if (file[d + 8] !== 8 || (file[d + 9] !== 6 && file[d + 9] !== 2) || file[d + 12] !== 0) throw new Error('png: kiểu màu chưa hỗ trợ');
      kenh = file[d + 9] === 6 ? 4 : 3;
    } else if (loai === 'IDAT') idat.push(file.subarray(d, d + len));
    else if (loai === 'IEND') break;
    p = d + len + 4;
  }
  const raw = await giaiNen(Buffer.concat(idat)), row = width * kenh, px = new Uint8Array(row * height);
  if (raw.length < (row + 1) * height) throw new Error('png: thiếu dữ liệu');
  for (let y = 0; y < height; y++) {
    const loc = raw[y * (row + 1)], s = y * (row + 1) + 1, o = y * row, tren = o - row;
    for (let i = 0; i < row; i++) {
      const x = raw[s + i], a = i >= kenh ? px[o + i - kenh] : 0, b = y ? px[tren + i] : 0;
      let c = 0;
      if (loc === 1) c = a; else if (loc === 2) c = b; else if (loc === 3) c = (a + b) >> 1;
      else if (loc === 4) { const g = y && i >= kenh ? px[tren + i - kenh] : 0, t = a + b - g, pa = Math.abs(t - a), pb = Math.abs(t - b), pc = Math.abs(t - g); c = pa <= pb && pa <= pc ? a : pb <= pc ? b : g; }
      px[o + i] = x + c;
    }
  }
  return { width, height, kenh, px };
}

/** Dựng ảnh width × height nền màu `mau`, đặt từng ảnh con vào (x, y). Phần tràn khung thì cắt. */
export async function ghepPng(width: number, height: number, con: { png: Uint8Array; x: number; y: number }[], mau: [number, number, number]): Promise<Uint8Array> {
  const row = width * 3 + 1, out = new Uint8Array(row * height);
  const dong = new Uint8Array(row); for (let x = 0; x < width; x++) dong.set(mau, 1 + x * 3);
  for (let y = 0; y < height; y++) out.set(dong, y * row);
  for (const c of con) {
    const a = await docPng(c.png), w = Math.min(a.width, width - c.x), h = Math.min(a.height, height - c.y);
    for (let y = 0; y < h; y++) {
      let s = y * a.width * a.kenh, o = (y + c.y) * row + 1 + c.x * 3;
      if (a.kenh === 3) { out.set(a.px.subarray(s, s + w * 3), o); continue; }
      for (let x = 0; x < w; x++, s += 4, o += 3) {
        const al = a.px[s + 3];
        if (al === 255) { out[o] = a.px[s]; out[o + 1] = a.px[s + 1]; out[o + 2] = a.px[s + 2]; }
        else if (al) for (let k = 0; k < 3; k++) out[o + k] = Math.round((a.px[s + k] * al + out[o + k] * (255 - al)) / 255);
      }
    }
  }
  const khoi = (loai: string, d: Uint8Array) => {
    const b = new Uint8Array(d.length + 12), v = new DataView(b.buffer);
    v.setUint32(0, d.length); for (let i = 0; i < 4; i++) b[4 + i] = loai.charCodeAt(i);
    b.set(d, 8); v.setUint32(d.length + 8, crc(b.subarray(4, d.length + 8)));
    return b;
  };
  const dau = new Uint8Array(13), v = new DataView(dau.buffer); v.setUint32(0, width); v.setUint32(4, height); dau.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Uint8Array.from(DAU), khoi('IHDR', dau), khoi('IDAT', await nen(out, { level: 7 })), khoi('IEND', new Uint8Array(0))]);
}
