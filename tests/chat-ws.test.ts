// Máy chủ WebSocket tự viết của máy chủ chat (plan 2026-12-12-nhan-tin-trong-app, C1): thử với client WebSocket chuẩn của Node 22.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { acceptKey, attachWs, decodeFrames, encodeFrame } from '../chat/ws';

function nextMessage(ws: WebSocket) {
  return new Promise<unknown>((resolve) => ws.addEventListener('message', (e) => resolve(JSON.parse(String(e.data))), { once: true }));
}
const opened = (ws: WebSocket) => new Promise<void>((resolve, reject) => { ws.addEventListener('open', () => resolve(), { once: true }); ws.addEventListener('error', () => reject(new Error('không mở được')), { once: true }); });

void test('khoá bắt tay theo ví dụ RFC 6455', () => {
  assert.equal(acceptKey('dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
});

void test('giải khung che + từ chối khung không che / quá lớn', () => {
  const payload = Buffer.from('xin chào');
  const mask = Buffer.from([1, 2, 3, 4]);
  const masked = Buffer.from(payload.map((b, i) => b ^ mask[i & 3]));
  const frame = Buffer.concat([Buffer.from([0x81, 0x80 | payload.length]), mask, masked]);
  const out = decodeFrames(Buffer.concat([frame, frame.subarray(0, 3)]), 1024);
  assert.equal(out.frames.length, 1);
  assert.equal(out.frames[0].payload.toString(), 'xin chào');
  assert.equal(out.rest.length, 3);
  assert.equal(decodeFrames(encodeFrame(1, payload), 1024).error?.code, 1002);
  assert.equal(decodeFrames(Buffer.concat([Buffer.from([0x81, 0xfe, 0x10, 0x00]), mask]), 1024).error?.code, 1009);
});

void test('2 kết nối nhắn qua lại, vé sai bị từ chối, tin quá 64 KB bị đóng', async () => {
  const server = createServer((_, res) => res.end());
  const hub = attachWs<{ uid: string }>(server, {
    path: '/ws',
    authorize: async (_, url) => url.searchParams.get('token') ? { data: { uid: url.searchParams.get('token')! } } : { status: 401, error: 'Vé không hợp lệ.' },
    onMessage(conn, text) {
      for (const other of hub.connections()) if (other !== conn) other.send({ t: 'tin', from: conn.data.uid, text });
    },
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as AddressInfo).port;
  try {
    const a = new WebSocket(`ws://127.0.0.1:${port}/ws?token=a`), b = new WebSocket(`ws://127.0.0.1:${port}/ws?token=b`);
    await Promise.all([opened(a), opened(b)]);
    const gotB = nextMessage(b);
    a.send('chào b');
    assert.deepEqual(await gotB, { t: 'tin', from: 'a', text: 'chào b' });
    const gotA = nextMessage(a);
    b.send('x'.repeat(30000));
    assert.equal(((await gotA) as { text: string }).text.length, 30000);

    const bad = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    await assert.rejects(opened(bad));

    const closed = new Promise<number>((r) => b.addEventListener('close', (e) => r(e.code), { once: true }));
    b.send('y'.repeat(70 * 1024));
    assert.equal(await closed, 1009);
    a.close();
  } finally {
    hub.close();
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
});
