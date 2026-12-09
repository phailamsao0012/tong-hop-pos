// Bản xem thử trên web chính (07/12/2026, pc/xem-thu.ts): cookie thật không sang bản xem thử, Set-Cookie có tiền tố xt_,
// không có thp_xt thì như cũ, webhook không chuyển, bản xem thử tắt thì 503 (không rơi về web thật).
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { demoCookie, handleXemThuRoute, isWebhook, prefixSetCookie, proxyXemThu, wantsXemThu } from '../pc/xem-thu';

const listen = (s: Server) => new Promise<number>((r) => s.listen(0, '127.0.0.1', () => r((s.address() as AddressInfo).port)));
const close = (s: Server) => new Promise<void>((r) => s.close(() => r()));

void test('cookie: chỉ xt_* sang bản xem thử (bỏ tiền tố), Set-Cookie thêm tiền tố', () => {
  assert.equal(demoCookie('thp_session=THAT; xt_thp_session=AO; thp_xt=1; thp_device=D; xt_=x'), 'thp_session=AO');
  assert.equal(demoCookie('thp_session=THAT; thp_xt=1'), '');
  assert.equal(demoCookie(undefined), '');
  assert.equal(prefixSetCookie('thp_session=abc; Path=/; HttpOnly; Secure; SameSite=Lax'), 'xt_thp_session=abc; Path=/; HttpOnly; Secure; SameSite=Lax');
  assert.ok(wantsXemThu('a=1; thp_xt=1')); assert.ok(!wantsXemThu('thp_xt=0')); assert.ok(!wantsXemThu('xt_thp_xt=1')); assert.ok(!wantsXemThu(undefined));
});

void test('webhook luôn ở web thật', () => {
  for (const p of ['/api/zalo/webhook', '/api/recruit/webhook', '/api/marketing/sheet-webhook', '/api/telegram', '/api/telegram/x']) assert.ok(isWebhook(p), p);
  for (const p of ['/api/reports/overview', '/login', '/api/config']) assert.ok(!isWebhook(p), p);
});

void test('máy chủ thật + bản xem thử: vào / thoát, chuyển tiếp, cookie thật không sang, tắt thì 503', async () => {
  const seen: { path: string; cookie: string | undefined; body: string }[] = [];
  const demo = createServer((req, res) => {
    let body = '';
    req.on('data', (c: Buffer) => { body += c.toString(); });
    req.on('end', () => {
      seen.push({ path: req.url ?? '', cookie: req.headers.cookie, body });
      res.setHeader('set-cookie', ['thp_session=AO; Path=/; HttpOnly', 'thp_device=AO2; Path=/']);
      res.end('so-ao');
    });
  });
  const demoPort = await listen(demo);
  let xtPort = demoPort;
  // Cùng thứ tự như pc/server.ts: /xem-thu, /thoat-xem-thu → (tệp tĩnh) → có thp_xt và không phải webhook thì chuyển → còn lại web thật.
  const front = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    if (handleXemThuRoute(req, res, path)) return;
    if (wantsXemThu(req.headers.cookie) && !isWebhook(path)) return proxyXemThu(req, res, xtPort);
    res.end('so-that');
  });
  const port = await listen(front);
  const url = (p: string) => `http://127.0.0.1:${port}${p}`;
  try {
    const enter = await fetch(url('/xem-thu'), { redirect: 'manual', headers: { 'x-forwarded-proto': 'https' } });
    assert.equal(enter.status, 302); assert.equal(enter.headers.get('location'), '/login');
    const ec = enter.headers.getSetCookie()[0];
    assert.match(ec, /^thp_xt=1; Path=\/; Max-Age=604800; HttpOnly; SameSite=Lax; Secure$/);

    assert.equal(await (await fetch(url('/api/reports/overview'), { headers: { cookie: 'thp_session=THAT' } })).text(), 'so-that', 'không có thp_xt: như cũ');
    assert.equal(seen.length, 0);

    const r = await fetch(url('/api/reports/overview?x=1'), { headers: { cookie: 'thp_session=THAT; thp_device=DEV; thp_xt=1; xt_thp_session=AO' } });
    assert.equal(await r.text(), 'so-ao');
    assert.deepEqual(seen.at(-1), { path: '/api/reports/overview?x=1', cookie: 'thp_session=AO', body: '' }, 'chỉ cookie xem thử, giữ nguyên đường dẫn');
    assert.deepEqual(r.headers.getSetCookie(), ['xt_thp_session=AO; Path=/; HttpOnly', 'xt_thp_device=AO2; Path=/']);

    await fetch(url('/api/auth/login'), { method: 'POST', body: '{"email":"a"}', headers: { cookie: 'thp_session=THAT; thp_xt=1', 'content-type': 'application/json' } });
    assert.deepEqual(seen.at(-1), { path: '/api/auth/login', cookie: undefined, body: '{"email":"a"}' }, 'POST chuyển nguyên thân, không cookie thật');

    assert.equal(await (await fetch(url('/api/zalo/webhook'), { method: 'POST', body: '{}', headers: { cookie: 'thp_xt=1' } })).text(), 'so-that', 'webhook không chuyển');
    const n = seen.length;

    const exit = await fetch(url('/thoat-xem-thu'), { redirect: 'manual', headers: { cookie: 'thp_session=THAT; thp_xt=1; xt_thp_session=AO; xt_thp_device=AO2' } });
    assert.equal(exit.status, 302); assert.equal(exit.headers.get('location'), '/login');
    assert.deepEqual(exit.headers.getSetCookie().map((c) => c.split('=')[0]).sort(), ['thp_xt', 'xt_thp_device', 'xt_thp_session']);
    assert.ok(exit.headers.getSetCookie().every((c) => /Max-Age=0/.test(c)));
    assert.ok(!exit.headers.getSetCookie().some((c) => c.startsWith('thp_session=')), 'không đụng phiên thật');
    assert.equal(seen.length, n, '/thoat-xem-thu không sang bản xem thử');

    await close(demo); xtPort = demoPort;
    const off = await fetch(url('/sale/tong-quan'), { headers: { cookie: 'thp_session=THAT; thp_xt=1' } });
    assert.equal(off.status, 503);
    const offText = await off.text();
    assert.match(offText, /Bản xem thử đang tắt/); assert.doesNotMatch(offText, /so-that/);
  } finally {
    await close(front);
    if (demo.listening) await close(demo);
  }
});
