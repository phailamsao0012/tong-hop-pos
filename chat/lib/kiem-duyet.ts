// Kiểm duyệt ảnh, link, tệp của máy chủ nhắn tin (plan 2026-12-12-nhan-tin-trong-app, mục 9a; anh 12/12/2026 22h23:
// "chat thì thoải mái, sợ ảnh và link thôi"). Chữ không lọc. Máy quét ảnh chạy trên PC (scripts/pc/quet-anh), ảnh không ra ngoài.
import type { LinkInfo, ScanVerdict } from './kho';

// ---------- link ----------
/** Trang quen: bấm bình thường (khớp tên miền hoặc tên miền con). Thêm bằng CHAT_LINK_ALLOW. */
export const LINK_ALLOW = ['posmegatech.com', 'tonghopposmegatech.io.vn', 'pancake.vn', 'pages.fm', 'drive.google.com', 'docs.google.com', 'sheets.google.com', 'forms.gle',
  'facebook.com', 'fb.com', 'fb.me', 'messenger.com', 'zalo.me', 'zalo.vn', 'shopee.vn', 'shp.ee', 'tiktok.com', 'youtube.com', 'youtu.be', 'apple.com', 'google.com', 'maps.app.goo.gl'];
/** Link rút gọn: che địa chỉ thật nên chặn hẳn. */
export const LINK_SHORTENERS = ['bit.ly', 'bitly.com', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'cutt.ly', 'shorturl.at', 'rb.gy', 'ow.ly', 's.id', 'v.gd', 'tiny.cc', 'rebrand.ly',
  'short.link', 'bl.ink', 'buff.ly', 'shorte.st', 'adf.ly', 'tr.im', 'x.co', 'lnkd.in', 'cli.re', 'urlz.fr', 'surl.li', 'tinyurl.vn', 'link.vn'];

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+|\b(?:[a-z0-9-]+\.)+(?:com|vn|net|org|io|ly|co|me|gl|gd|at|gy|li|cc|fr|in|link|info|xyz|top|site|online|app|dev)(?:\/[^\s<>"'`]*)?/gi;

export function extractLinks(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(URL_RE)) {
    let raw = m[0].replace(/[),.;:!?\]]+$/, '');
    if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
    try { const u = new URL(raw); if (u.hostname.includes('.')) out.add(u.toString()); } catch { /* không phải link */ }
    if (out.size >= 20) break;
  }
  return [...out];
}
const hostMatch = (host: string, list: string[]) => list.some((d) => host === d || host.endsWith(`.${d}`));
export function classifyLink(url: string, extraAllow: string[] = []): 'quen' | 'la' | 'rut-gon' {
  const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  if (hostMatch(host, LINK_SHORTENERS)) return 'rut-gon';
  return hostMatch(host, [...LINK_ALLOW, ...extraAllow]) ? 'quen' : 'la';
}

/** Google Safe Browsing (miễn phí; chỉ gửi địa chỉ link, không gửi nội dung tin). Không có khoá hoặc lỗi mạng → bỏ qua bước này. */
export async function unsafeLinks(urls: string[], apiKey: string | undefined, fetcher: typeof fetch = fetch): Promise<Set<string>> {
  const bad = new Set<string>();
  if (!apiKey || !urls.length) return bad;
  try {
    const res = await fetcher(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(4000),
      body: JSON.stringify({ client: { clientId: 'megatech-chat', clientVersion: '1' }, threatInfo: { threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'], platformTypes: ['ANY_PLATFORM'], threatEntryTypes: ['URL'], threatEntries: urls.map((url) => ({ url })) } }),
    });
    if (!res.ok) return bad;
    const data = await res.json() as { matches?: { threat?: { url?: string } }[] };
    for (const m of data.matches ?? []) if (m.threat?.url) bad.add(m.threat.url);
  } catch { /* mạng lỗi: không chặn nhầm tin */ }
  return bad;
}

export type LinkCheck = { links: LinkInfo[]; error?: string };
export async function checkLinks(text: string, opts: { allow?: string[]; safeBrowsingKey?: string; fetcher?: typeof fetch } = {}): Promise<LinkCheck> {
  const urls = extractLinks(text);
  if (!urls.length) return { links: [] };
  const kinds = urls.map((url) => ({ url, kind: classifyLink(url, opts.allow) }));
  if (kinds.some((k) => k.kind === 'rut-gon')) return { links: [], error: 'Không gửi được link rút gọn, dán link gốc.' };
  const bad = await unsafeLinks(urls, opts.safeBrowsingKey, opts.fetcher);
  if (bad.size) return { links: [], error: 'Link này bị Google báo nguy hiểm, không gửi được.' };
  return { links: kinds.map((k) => ({ url: k.url, muc: k.kind === 'quen' ? 'quen' : 'la' })) };
}

// ---------- tệp ----------
export const BLOCKED_EXT = ['apk', 'exe', 'ipa', 'bat', 'cmd', 'msi', 'scr', 'js', 'vbs', 'jse', 'vbe', 'wsf', 'ps1', 'com', 'pif', 'jar', 'dmg', 'pkg', 'xapk', 'apks'];
/** Lý do chặn tệp, hoặc null. Đuôi tính cả đuôi kép (bao-cao.pdf.exe) và viết hoa; .zip có mật khẩu đọc cờ mã hoá trong đầu tệp. */
export function fileProblem(name: string, data: Buffer): string | null {
  const parts = name.toLowerCase().split('.').slice(1);
  if (parts.some((p) => BLOCKED_EXT.includes(p.trim()))) return 'Không gửi được tệp cài đặt / chạy được (.apk, .exe, .ipa, .bat…).';
  if (zipEncrypted(data)) return 'Không gửi được tệp nén có mật khẩu.';
  if (rarOrSevenZipEncrypted(data)) return 'Không gửi được tệp nén có mật khẩu.';
  return null;
}
/** Zip: mọi đầu mục (local file header PK\x03\x04 và central directory PK\x01\x02) có bit 0 của cờ = mã hoá. */
export function zipEncrypted(data: Buffer) {
  if (data.length < 30 || data.readUInt32LE(0) !== 0x04034b50) return false;
  for (let i = 0; i + 30 <= data.length;) {
    const sig = data.readUInt32LE(i);
    if (sig === 0x04034b50) {
      if (data.readUInt16LE(i + 6) & 1) return true;
      const comp = data.readUInt32LE(i + 18), nameLen = data.readUInt16LE(i + 26), extraLen = data.readUInt16LE(i + 28);
      if (data.readUInt16LE(i + 6) & 8) break; // cỡ nằm sau dữ liệu: đọc ở thư mục trung tâm
      i += 30 + nameLen + extraLen + comp;
      continue;
    }
    break;
  }
  const cd = data.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (cd < 0 || cd + 22 > data.length) return false;
  let p = data.readUInt32LE(cd + 16);
  const n = data.readUInt16LE(cd + 10);
  for (let k = 0; k < n && p + 46 <= data.length && data.readUInt32LE(p) === 0x02014b50; k++) {
    if (data.readUInt16LE(p + 8) & 1) return true;
    p += 46 + data.readUInt16LE(p + 28) + data.readUInt16LE(p + 30) + data.readUInt16LE(p + 32);
  }
  return false;
}
/** RAR5 có khối "Archive encryption header" (kiểu 4) ngay sau chữ ký; 7z mã hoá tên tệp có header mã hoá (kEncodedHeader + AES). Chỉ nhận ra trường hợp chắc chắn. */
export function rarOrSevenZipEncrypted(data: Buffer) {
  const rar5 = Buffer.from([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00]);
  if (data.length > 16 && data.subarray(0, 8).equals(rar5)) {
    // sau chữ ký: CRC32 (4) + cỡ khối (vint) + kiểu khối (vint)
    let i = 12;
    while (i < data.length && data[i] & 0x80) i++;
    i++;
    return data[i] === 4;
  }
  const sz = Buffer.from([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]);
  if (data.length > 32 && data.subarray(0, 6).equals(sz)) {
    const off = 32 + Number(data.readBigUInt64LE(12)), size = Number(data.readBigUInt64LE(20));
    if (off < 32 || off + size > data.length || size <= 0) return false;
    const head = data.subarray(off, off + size);
    // kEncodedHeader (0x17) mà có mã thuật toán AES-256 + SHA-256 (06 F1 07 01) → mã hoá cả tên tệp (có mật khẩu)
    return head[0] === 0x17 && head.includes(Buffer.from([0x06, 0xf1, 0x07, 0x01]));
  }
  return false;
}

// ---------- ảnh ----------
export type Scores = { khieu_dam?: number; mau_me?: number; bao_luc?: number; vu_khi?: number };
export const SCORE_LABELS: Record<keyof Scores, string> = { khieu_dam: 'khiêu dâm', mau_me: 'máu me', bao_luc: 'bạo lực', vu_khi: 'vũ khí' };
/** Ngưỡng thận trọng (anh lo nhất ảnh gây thương tích nguy hiểm): ≥ xau = chắc chắn xấu; ≥ nghi = không chắc → hàng chờ. */
export type Thresholds = { xau: number; nghi: number };
export const DEFAULT_THRESHOLDS: Thresholds = { xau: 0.85, nghi: 0.4 };
export function parseThresholds(v: string | undefined): Thresholds {
  const [a, b] = (v ?? '').split(',').map(Number);
  return Number.isFinite(a) && Number.isFinite(b) && a > b && b > 0 && a <= 1 ? { xau: a, nghi: b } : DEFAULT_THRESHOLDS;
}
export function verdictFromScores(scores: Scores | null, t: Thresholds = DEFAULT_THRESHOLDS): ScanVerdict {
  if (!scores) return 'nghi';
  const values = (Object.keys(SCORE_LABELS) as (keyof Scores)[]).map((k) => scores[k]);
  if (values.some((v) => typeof v !== 'number' || !Number.isFinite(v))) return 'nghi'; // thiếu một mô hình → không cho lọt
  const top = Math.max(...(values as number[]));
  return top >= t.xau ? 'xau' : top >= t.nghi ? 'nghi' : 'ok';
}

export type ImageScanner = { scan(data: Buffer, mime: string): Promise<Scores | null>; status(): Promise<boolean> };
/** Máy quét trên PC (scripts/pc/quet-anh): POST byte ảnh → { scores }. Lỗi / tắt → null (ảnh vào hàng chờ, không cho lọt). */
export function httpScanner(url: string, fetcher: typeof fetch = fetch): ImageScanner {
  const base = url.replace(/\/quet\/?$/, '').replace(/\/+$/, '');
  return {
    async scan(data, mime) {
      try {
        const res = await fetcher(`${base}/quet`, { method: 'POST', headers: { 'Content-Type': mime }, body: new Uint8Array(data), signal: AbortSignal.timeout(30000) });
        if (!res.ok) return null;
        const out = await res.json() as { scores?: Scores };
        return out.scores ?? null;
      } catch { return null; }
    },
    async status() {
      try { return (await fetcher(`${base}/suc-khoe`, { signal: AbortSignal.timeout(3000) })).ok; } catch { return false; }
    },
  };
}
