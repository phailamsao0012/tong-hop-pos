// Máy chủ WebSocket tối giản cho máy chủ chat (plan 2026-12-12-nhan-tin-trong-app, bước C1).
// Không thêm gói npm: bắt tay RFC 6455 trên sự kiện 'upgrade' của node:http, chỉ nhận khung chữ, tự ping 25 giây,
// không có pong trong 60 giây thì ngắt. Một tin tối đa 64 KB (ghép cả khung nối tiếp), lớn hơn đóng mã 1009.
import { createHash } from 'node:crypto';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export const acceptKey = (key: string) => createHash('sha1').update(key + GUID).digest('base64');

export interface WsConn<T> {
  readonly id: number;
  readonly data: T;
  readonly open: boolean;
  send(obj: unknown): void;
  close(code?: number, reason?: string): void;
}

export type WsOptions<T> = {
  path: string;
  /** Kiểm vé trước khi bắt tay; trả dữ liệu gắn vào kết nối, hoặc { status, error } để từ chối. */
  authorize(req: IncomingMessage, url: URL): Promise<{ data: T } | { status: number; error: string }>;
  onOpen?(conn: WsConn<T>): void;
  onMessage(conn: WsConn<T>, text: string): void;
  onClose?(conn: WsConn<T>): void;
  maxMessage?: number;
  pingMs?: number;
  deadMs?: number;
};

/** Khung gửi đi (máy chủ không che). */
export function encodeFrame(opcode: number, payload: Buffer): Buffer {
  const n = payload.length;
  const head = n < 126 ? Buffer.alloc(2) : n < 65536 ? Buffer.alloc(4) : Buffer.alloc(10);
  head[0] = 0x80 | opcode;
  if (n < 126) head[1] = n;
  else if (n < 65536) { head[1] = 126; head.writeUInt16BE(n, 2); }
  else { head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([head, payload]);
}

export type Frame = { fin: boolean; opcode: number; payload: Buffer };

/** Tách các khung trọn vẹn khỏi bộ đệm. error: vi phạm giao thức (máy khách không che, khung quá lớn). */
export function decodeFrames(buf: Buffer, max: number): { frames: Frame[]; rest: Buffer; error?: { code: number; reason: string } } {
  const frames: Frame[] = [];
  let off = 0;
  while (buf.length - off >= 2) {
    const b0 = buf[off], b1 = buf[off + 1];
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f, p = off + 2;
    if (len === 126) { if (buf.length - p < 2) break; len = buf.readUInt16BE(p); p += 2; }
    else if (len === 127) {
      if (buf.length - p < 8) break;
      const big = buf.readBigUInt64BE(p); p += 8;
      if (big > BigInt(max)) return { frames, rest: Buffer.alloc(0), error: { code: 1009, reason: 'Tin quá lớn' } };
      len = Number(big);
    }
    if (len > max) return { frames, rest: Buffer.alloc(0), error: { code: 1009, reason: 'Tin quá lớn' } };
    if (!masked) return { frames, rest: Buffer.alloc(0), error: { code: 1002, reason: 'Khung không che' } };
    if (buf.length - p < 4 + len) break;
    const mask = buf.subarray(p, p + 4); p += 4;
    const payload = Buffer.from(buf.subarray(p, p + len));
    for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
    frames.push({ fin: (b0 & 0x80) !== 0, opcode: b0 & 0x0f, payload });
    off = p + len;
  }
  return { frames, rest: off ? Buffer.from(buf.subarray(off)) : buf };
}

function reject(socket: Duplex, status: number, error: string) {
  const body = JSON.stringify({ error });
  socket.end(`HTTP/1.1 ${status} ${status === 401 ? 'Unauthorized' : status === 403 ? 'Forbidden' : 'Bad Request'}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`);
}

/** Gắn WebSocket vào máy chủ http. Trả hàm đóng mọi kết nối + dừng ping. */
export function attachWs<T>(server: Server, opts: WsOptions<T>) {
  const max = opts.maxMessage ?? 64 * 1024, pingMs = opts.pingMs ?? 25000, deadMs = opts.deadMs ?? 60000;
  const live = new Set<{ conn: WsConn<T>; socket: Duplex; lastPong: number; end(code: number, reason: string): void }>();
  let seq = 0;

  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    socket.on('error', () => socket.destroy());
    const url = new URL(req.url ?? '/', 'http://chat.local');
    const key = req.headers['sec-websocket-key'];
    if (url.pathname !== opts.path || String(req.headers.upgrade).toLowerCase() !== 'websocket' || typeof key !== 'string' || req.headers['sec-websocket-version'] !== '13') {
      reject(socket, 400, 'Yêu cầu WebSocket không hợp lệ.');
      return;
    }
    opts.authorize(req, url).then((auth) => {
      if ('status' in auth) { reject(socket, auth.status, auth.error); return; }
      if (socket.destroyed) return;
      socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${acceptKey(key)}\r\n\r\n`);
      start(socket, auth.data, head);
    }, () => reject(socket, 400, 'Không kiểm được vé.'));
  });

  function start(socket: Duplex, data: T, head: Buffer) {
    let buf: Buffer = head?.length ? Buffer.from(head) : Buffer.alloc(0);
    let parts: Buffer[] = [], partLen = 0, partOp = 0, open = true;
    const write = (op: number, payload: Buffer) => { if (!socket.destroyed) socket.write(encodeFrame(op, payload)); };
    const conn: WsConn<T> = {
      id: ++seq,
      data,
      get open() { return open; },
      send(obj) { if (open) write(0x1, Buffer.from(JSON.stringify(obj))); },
      close(code = 1000, reason = '') { end(code, reason); },
    };
    const entry = { conn, socket, lastPong: Date.now(), end };
    function end(code: number, reason: string) {
      if (!open) return;
      open = false;
      live.delete(entry);
      const r = Buffer.from(reason).subarray(0, 120);
      const p = Buffer.alloc(2 + r.length); p.writeUInt16BE(code, 0); r.copy(p, 2);
      write(0x8, p);
      socket.end();
      setTimeout(() => socket.destroy(), 1000).unref();
      opts.onClose?.(conn);
    }
    live.add(entry);
    socket.on('close', () => { if (open) { open = false; live.delete(entry); opts.onClose?.(conn); } });
    socket.on('data', (chunk: Buffer) => {
      buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
      const out = decodeFrames(buf, max);
      buf = out.rest;
      for (const f of out.frames) {
        if (!open) return;
        entry.lastPong = Date.now();
        if (f.opcode === 0x8) { end(1000, ''); return; }
        if (f.opcode === 0x9) { write(0xa, f.payload); continue; }
        if (f.opcode === 0xa) continue;
        if (f.opcode === 0x2 || (f.opcode === 0x0 && partOp === 0x2)) { end(1003, 'Chỉ nhận khung chữ'); return; }
        if (f.opcode === 0x1) { parts = []; partLen = 0; partOp = 0x1; }
        else if (f.opcode !== 0x0) { end(1002, 'Khung lạ'); return; }
        partLen += f.payload.length;
        if (partLen > max) { end(1009, 'Tin quá lớn'); return; }
        parts.push(f.payload);
        if (f.fin) {
          const text = Buffer.concat(parts).toString('utf8');
          parts = []; partLen = 0; partOp = 0;
          try { opts.onMessage(conn, text); } catch (error) { console.error('chat ws message', error); }
        }
      }
      if (out.error) end(out.error.code, out.error.reason);
    });
    opts.onOpen?.(conn);
  }

  const timer = setInterval(() => {
    const now = Date.now();
    for (const e of [...live]) {
      if (now - e.lastPong > deadMs) { e.end(1001, 'Mất kết nối'); continue; }
      if (!e.socket.destroyed) e.socket.write(encodeFrame(0x9, Buffer.alloc(0)));
    }
  }, pingMs);
  timer.unref();

  return {
    connections: () => [...live].map((e) => e.conn),
    close() { clearInterval(timer); for (const e of [...live]) e.end(1001, 'Máy chủ tắt'); },
  };
}
