// Đọc multipart/form-data (plan 2026-12-12-nhan-tin-trong-app, C5) không cần gói npm: thân yêu cầu đã đọc vào bộ nhớ (đã giới hạn cỡ).

export type Part = { name: string; filename?: string; contentType?: string; data: Buffer };

export function boundaryOf(contentType: string | undefined) {
  const m = /multipart\/form-data;.*boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType ?? '');
  return m ? (m[1] ?? m[2]) : null;
}

/** Tên tệp do máy gửi: bỏ đường dẫn, ký tự điều khiển, giới hạn 120 ký tự. */
export function cleanFileName(name: string) {
  const base = name.split(/[\\/]/).pop() ?? '';
  let clean = '';
  for (const c of base) if (c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127 && !'"<>|:*?'.includes(c)) clean += c;
  clean = clean.trim().slice(-120);
  return clean || 'tep';
}

export function parseMultipart(body: Buffer, boundary: string): Part[] {
  const delim = Buffer.from(`--${boundary}`);
  const parts: Part[] = [];
  let pos = body.indexOf(delim);
  if (pos < 0) return parts;
  for (;;) {
    pos += delim.length;
    if (body[pos] === 0x2d && body[pos + 1] === 0x2d) break; // "--" kết thúc
    if (body[pos] === 0x0d && body[pos + 1] === 0x0a) pos += 2;
    const headEnd = body.indexOf('\r\n\r\n', pos);
    if (headEnd < 0) break;
    const head = body.subarray(pos, headEnd).toString('utf8');
    const next = body.indexOf(Buffer.from(`\r\n--${boundary}`), headEnd + 4);
    if (next < 0) break;
    const disp = /content-disposition:[^\r\n]*/i.exec(head)?.[0] ?? '';
    const name = /\bname="([^"]*)"/i.exec(disp)?.[1];
    const star = /filename\*=UTF-8''([^;\r\n]+)/i.exec(disp)?.[1];
    const plain = /\bfilename="([^"]*)"/i.exec(disp)?.[1];
    const contentType = /content-type:\s*([^\r\n;]+)/i.exec(head)?.[1]?.trim().toLowerCase();
    let filename: string | undefined;
    if (star) { try { filename = decodeURIComponent(star); } catch { filename = star; } }
    else if (plain !== undefined) filename = plain;
    if (name) parts.push({ name, ...(filename !== undefined ? { filename } : {}), ...(contentType ? { contentType } : {}), data: body.subarray(headEnd + 4, next) });
    pos = next + 2;
  }
  return parts;
}
