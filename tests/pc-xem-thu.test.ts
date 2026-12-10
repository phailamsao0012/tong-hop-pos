// Bản xem thử trên web chính ĐÃ BỎ (anh Vũ 10/12/2026, pc/xem-thu.ts): posmegatech.com không chuyển request nào sang bản xem thử (8790).
// /xem-thu và /thoat-xem-thu xoá cookie xem thử rồi về /login web thật; cookie thp_xt cũ thì web thật trả lời bình thường kèm Set-Cookie xoá.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { hasXtCookie, handleXemThuRoute, isWebhook, staleXtCookies } from '../pc/xem-thu';

const listen = (s: Server) => new Promise<number>((r) => s.listen(0, '127.0.0.1', () => r((s.address() as AddressInfo).port)));
const close = (s: Server) => new Promise<void>((r) => s.close(() => r()));

void test('nhận cookie xem thử cũ: thp_xt và xt_*; không nhầm cookie thật', () => {
  assert.ok(hasXtCookie('a=1; thp_xt=1')); assert.ok(hasXtCookie('thp_xt=0')); assert.ok(hasXtCookie('thp_session=THAT; xt_thp_session=AO'));
  assert.ok(!hasXtCookie('thp_session=THAT; thp_device=D')); assert.ok(!hasXtCookie('xt_=x')); assert.ok(!hasXtCookie(undefined));
});

void test('webhook vẫn nhận ra như cũ', () => {
  for (const p of ['/api/zalo/webhook', '/api/recruit/webhook', '/api/marketing/sheet-webhook', '/api/telegram', '/api/telegram/x']) assert.ok(isWebhook(p), p);
  for (const p of ['/api/reports/overview', '/login', '/api/config']) assert.ok(!isWebhook(p), p);
});

void test('pc/server.ts không còn đường chuyển sang bản xem thử', () => {
  const src = readFileSync(new URL('../pc/server.ts', import.meta.url), 'utf8');
  const mod = readFileSync(new URL('../pc/xem-thu.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /proxyXemThu|THP_XEM_THU_PORT\s*\?\?|8790\)/);
  assert.doesNotMatch(mod, /httpRequest|\.pipe\(/);
  assert.match(src, /writeResponse\(res, r, req\.method === 'HEAD', stale\)/);
});

void test('máy chủ thật: cookie thp_xt=1 không sang 8790, /xem-thu về /login web thật, cookie cũ bị xoá', async () => {
  const seen: string[] = [];
  const demo = createServer((req, res) => { seen.push(req.url ?? ''); res.end('so-ao'); });
  await listen(demo);
  // Cùng thứ tự như pc/server.ts: /xem-thu, /thoat-xem-thu → (tệp tĩnh) → web thật, kèm Set-Cookie xoá cookie xem thử cũ.
  const front = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    if (handleXemThuRoute(req, res, path)) return;
    const stale = staleXtCookies(req);
    res.setHeader('set-cookie', ['thp_session=THAT2; Path=/; HttpOnly', ...stale]);
    res.end('so-that');
  });
  const port = await listen(front);
  const url = (p: string) => `http://127.0.0.1:${port}${p}`;
  try {
    const enter = await fetch(url('/xem-thu'), { redirect: 'manual', headers: { 'x-forwarded-proto': 'https', cookie: 'thp_session=THAT' } });
    assert.equal(enter.status, 302); assert.equal(enter.headers.get('location'), '/login');
    assert.deepEqual(enter.headers.getSetCookie(), ['thp_xt=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure'], '/xem-thu không đặt thp_xt=1');

    const r = await fetch(url('/api/reports/overview?x=1'), { headers: { cookie: 'thp_session=THAT; thp_xt=1; xt_thp_session=AO' } });
    assert.equal(await r.text(), 'so-that', 'cookie thp_xt=1: web thật');
    const sc = r.headers.getSetCookie();
    assert.equal(sc[0], 'thp_session=THAT2; Path=/; HttpOnly', 'giữ cookie web thật');
    assert.deepEqual(sc.slice(1).map((c) => c.split('=')[0]).sort(), ['thp_xt', 'xt_thp_session']);
    assert.ok(sc.slice(1).every((c) => /Max-Age=0/.test(c)));

    const post = await fetch(url('/api/auth/login'), { method: 'POST', body: '{}', headers: { cookie: 'thp_xt=1', 'content-type': 'application/json' } });
    assert.equal(await post.text(), 'so-that');

    const plain = await fetch(url('/api/reports/overview'), { headers: { cookie: 'thp_session=THAT' } });
    assert.equal(await plain.text(), 'so-that');
    assert.deepEqual(plain.headers.getSetCookie(), ['thp_session=THAT2; Path=/; HttpOnly'], 'không có cookie cũ: không thêm gì');

    const exit = await fetch(url('/thoat-xem-thu'), { redirect: 'manual', headers: { cookie: 'thp_session=THAT; thp_xt=1; xt_thp_session=AO; xt_thp_device=AO2' } });
    assert.equal(exit.status, 302); assert.equal(exit.headers.get('location'), '/login');
    assert.deepEqual(exit.headers.getSetCookie().map((c) => c.split('=')[0]).sort(), ['thp_xt', 'xt_thp_device', 'xt_thp_session']);
    assert.ok(!exit.headers.getSetCookie().some((c) => c.startsWith('thp_session=')), 'không đụng phiên thật');

    assert.deepEqual(seen, [], 'không request nào sang bản xem thử');
  } finally {
    await close(front); await close(demo);
  }
});
