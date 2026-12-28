// Kho bản cài Android trên PC (plan 2026-12-28-android-du-nhu-iphone): thư mục THP_APK_DIR gồm ban-moi.json và các tệp .apk.
// Tệp cài KHÔNG nằm trong repo hay trong dist. Đổi bản = chép tệp mới vào rồi ghi lại ban-moi.json, không phải khởi động lại web.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import type { KhoApk } from '../lib/shared/ban-android';

export const TEP_APK = /^[A-Za-z0-9][\w.-]{0,80}\.apk$/;

export function khoApk(dir: string): KhoApk {
  // Mã SHA256 chỉ tính lại khi tệp đổi.
  let nho: { khoa: string; sha: Promise<string> } | null = null;
  const duong = (ten: string) => (TEP_APK.test(ten) ? join(dir, ten) : null);
  return {
    async banMoi() { try { return await readFile(join(dir, 'ban-moi.json'), 'utf8'); } catch { return null; } },
    async tep(ten) {
      const f = duong(ten);
      if (!f) return null;
      const st = await stat(f).catch(() => null);
      if (!st?.isFile()) return null;
      const khoa = `${f}|${st.size}|${st.mtimeMs}`;
      if (nho?.khoa !== khoa) {
        const sha = (async () => { const h = createHash('sha256'); for await (const c of createReadStream(f)) h.update(c as Buffer); return h.digest('hex'); })();
        nho = { khoa, sha };
        sha.catch(() => { if (nho?.sha === sha) nho = null; });
      }
      return { dungLuong: st.size, sha256: await nho.sha };
    },
    mo(ten) { const f = duong(ten); return f ? Readable.toWeb(createReadStream(f)) as unknown as ReadableStream : null; },
  };
}
