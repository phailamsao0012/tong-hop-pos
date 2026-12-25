// Kiểm duyệt ảnh, link, tệp của máy chủ nhắn tin (plan 2026-12-12-nhan-tin-trong-app, mục 9a). Máy quét giả, không gọi mạng ngoài.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createChatApp } from '../chat/app';
import { RULES_VERSION } from '../chat/lib/kho';
import { checkLinks, classifyLink, extractLinks, fileProblem, parseThresholds, verdictFromScores, zipEncrypted, type Scores } from '../chat/lib/kiem-duyet';
import { signChatTicket } from '../lib/chat/ve';

void test('link: tách link, quen / lạ / rút gọn, Safe Browsing chặn link độc, lỗi mạng không chặn nhầm', async () => {
  assert.deepEqual(extractLinks('xem https://drive.google.com/a?b=1, và www.abc.com. còn bit.ly/x'), ['https://drive.google.com/a?b=1', 'https://www.abc.com/', 'https://bit.ly/x']);
  assert.equal(classifyLink('https://m.facebook.com/x'), 'quen');
  assert.equal(classifyLink('https://posmegatech.com/'), 'quen');
  assert.equal(classifyLink('https://evilfacebook.com/'), 'la');
  assert.equal(classifyLink('https://tinyurl.com/x'), 'rut-gon');
  assert.equal(classifyLink('https://abc.com/', ['abc.com']), 'quen');
  assert.match((await checkLinks('bấm goo.gl/abc')).error ?? '', /rút gọn/);
  const calls: string[] = [];
  const fake = (async (_url: string, init: { body: string }) => { calls.push(init.body); return Response.json({ matches: [{ threat: { url: 'https://doc-hai.com/' } }] }); }) as unknown as typeof fetch;
  assert.match((await checkLinks('vào https://doc-hai.com/', { safeBrowsingKey: 'k', fetcher: fake })).error ?? '', /nguy hiểm/);
  assert.ok(calls[0].includes('doc-hai.com') && !calls[0].includes('vào'));
  const broken = (async () => { throw new Error('mất mạng'); }) as unknown as typeof fetch;
  assert.deepEqual((await checkLinks('https://la.com/x', { safeBrowsingKey: 'k', fetcher: broken })).links, [{ url: 'https://la.com/x', muc: 'la' }]);
  assert.deepEqual((await checkLinks('không có link nào')).links, []);
});

void test('tệp: chặn đuôi cài đặt (cả đuôi kép, viết hoa), zip có mật khẩu', () => {
  const dir = mkdtempSync(join(tmpdir(), 'zip-'));
  try {
    writeFileSync(join(dir, 'a.txt'), 'xin chào');
    execFileSync('zip', ['-q', '-j', join(dir, 'thuong.zip'), join(dir, 'a.txt')]);
    execFileSync('zip', ['-q', '-j', '-P', 'matkhau', join(dir, 'khoa.zip'), join(dir, 'a.txt')]);
    assert.equal(zipEncrypted(readFileSync(join(dir, 'thuong.zip'))), false);
    assert.equal(zipEncrypted(readFileSync(join(dir, 'khoa.zip'))), true);
    assert.match(fileProblem('tai-lieu.zip', readFileSync(join(dir, 'khoa.zip'))) ?? '', /mật khẩu/);
    assert.equal(fileProblem('tai-lieu.zip', readFileSync(join(dir, 'thuong.zip'))), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  for (const n of ['game.apk', 'CAI-DAT.EXE', 'bao-cao.pdf.exe', 'x.ipa', 'chay.bat', 'a.cmd', 'b.msi', 'c.scr', 'd.js', 'e.vbs']) assert.ok(fileProblem(n, Buffer.from('x')), n);
  assert.equal(fileProblem('bang-gia.xlsx', Buffer.from('x')), null);
});

void test('ảnh: ngưỡng thận trọng, thiếu điểm một mô hình thì chờ kiểm', () => {
  const s = (v: Partial<Scores>): Scores => ({ khieu_dam: 0, mau_me: 0, bao_luc: 0, vu_khi: 0, ...v });
  assert.equal(verdictFromScores(s({})), 'ok');
  assert.equal(verdictFromScores(s({ mau_me: 0.5 })), 'nghi');
  assert.equal(verdictFromScores(s({ vu_khi: 0.9 })), 'xau');
  assert.equal(verdictFromScores({ khieu_dam: 0.1 }), 'nghi');
  assert.equal(verdictFromScores(null), 'nghi');
  assert.deepEqual(parseThresholds('0.9,0.3'), { xau: 0.9, nghi: 0.3 });
  assert.deepEqual(parseThresholds('x'), { xau: 0.85, nghi: 0.4 });
});

void test('máy chủ: ảnh qua máy quét giả (1 luồng), chờ kiểm 423, chặn theo băm khi gửi lại, .apk bị chặn, hàng chờ nội bộ', async () => {
  const SECRET = 'khoa-thu-chi-dung-trong-test-456';
  const dir = mkdtempSync(join(tmpdir(), 'chat-kd-'));
  let running = 0, maxRunning = 0, scannerUp = true;
  const scores: Record<string, Scores> = { sach: { khieu_dam: 0.01, mau_me: 0.02, bao_luc: 0.01, vu_khi: 0 }, nghi: { khieu_dam: 0.1, mau_me: 0.6, bao_luc: 0.2, vu_khi: 0 }, xau: { khieu_dam: 0, mau_me: 0.1, bao_luc: 0.2, vu_khi: 0.95 } };
  const scanner = {
    async scan(data: Buffer) {
      running++; maxRunning = Math.max(maxRunning, running);
      await new Promise((r) => setTimeout(r, 15));
      running--;
      return scannerUp ? scores[data.toString()] ?? null : null;
    },
    status: async () => scannerUp,
  };
  const app = createChatApp({ dbFile: join(dir, 'chat.sqlite'), filesDir: join(dir, 'tep'), secret: SECRET, timers: false, minFreeBytes: 0, scanner });
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  app.applyDirectory({ people: [{ uid: 'u1', name: 'Một', title: null, team: null }, { uid: 'u2', name: 'Hai', title: null, team: null }] });
  const tk: Record<string, string> = {};
  for (const u of ['u1', 'u2']) tk[u] = await signChatTicket(SECRET, { uid: u, name: u, demo: false, sid: '', exp: Date.now() + 3600_000 });
  const call = async (u: string, path: string, body?: unknown, form?: FormData) => {
    const res = await fetch(`${base}${path}`, { method: body || form ? 'POST' : 'GET', headers: { Authorization: `Bearer ${tk[u]}`, ...(form ? {} : { 'Content-Type': 'application/json' }) }, body: form ?? (body ? JSON.stringify(body) : undefined) });
    return { status: res.status, data: await res.json().catch(() => null) as Record<string, string> | null };
  };
  const up = (u: string, content: string, name = 'anh.jpg', mime = 'image/jpeg', kind = 'anh') => { const f = new FormData(); f.set('kind', kind); f.set('file', new Blob([content], { type: mime }), name); return call(u, '/api/tep', undefined, f); };
  try {
    for (const u of ['u1', 'u2']) await call(u, '/api/noi-quy', { version: RULES_VERSION });
    const room = (await call('u1', '/api/phong/rieng', { uid: 'u2' })).data!.id;
    const ups = await Promise.all(['sach', 'nghi', 'xau'].map((c) => up('u1', c)));
    assert.equal(maxRunning, 1);
    const send = async (fileId: string, cid: string) => (await call('u1', `/api/phong/${room}/tin`, { clientId: cid, fileId })).data as unknown as { id: string; moderation?: string; file?: { fileId: string } };
    const [ok, pending, blocked] = [await send(ups[0].data!.fileId, 'a'), await send(ups[1].data!.fileId, 'b'), await send(ups[2].data!.fileId, 'c')];
    assert.equal(ok.moderation, undefined);
    assert.equal(pending.moderation, 'cho-kiem');
    assert.equal(blocked.moderation, 'chan');
    assert.equal((await fetch(`${base}/tep/${ups[1].data!.fileId}`, { headers: { Authorization: `Bearer ${tk.u2}` } })).status, 423);
    assert.equal((await fetch(`${base}/tep/${ups[0].data!.fileId}`, { headers: { Authorization: `Bearer ${tk.u2}` } })).status, 200);
    // Người nhận chuyển tiếp ảnh sạch thì được, không phải quét lại; ảnh chờ kiểm thì chưa.
    const tiep = await call('u2', `/api/phong/${room}/tin`, { clientId: 'tiep', fileId: ups[0].data!.fileId });
    assert.equal(tiep.status, 200); assert.equal((tiep.data as unknown as { moderation?: string }).moderation, undefined);
    assert.equal((await call('u2', `/api/phong/${room}/tin`, { clientId: 'tiep-cho', fileId: ups[1].data!.fileId })).status, 400);
    const again = await up('u1', 'xau', 'chuyen-tiep.jpg');
    assert.equal(again.status, 422);
    assert.equal((await up('u1', 'x', 'game.apk', 'application/vnd.android.package-archive', 'tep')).status, 400);
    const h = { 'x-chat-secret': SECRET };
    const q = await (await fetch(`${base}/noi-bo/kiem-duyet`, { headers: h })).json() as { images: { msgId: string }[]; locked: { uid: string }[]; scanner: boolean };
    assert.deepEqual(q.images.map((i) => i.msgId), [pending.id]);
    assert.deepEqual(q.locked.map((p) => p.uid), []);
    assert.equal(q.scanner, true);
    assert.equal((await fetch(`${base}/noi-bo/anh/${pending.id}`, { headers: h })).status, 200);
    assert.equal((await fetch(`${base}/noi-bo/anh/${ok.id}`, { headers: h })).status, 404); // ảnh bình thường không mở được từ đây
    assert.equal((await fetch(`${base}/noi-bo/kiem-duyet`, { method: 'POST', headers: h, body: JSON.stringify({ msgId: pending.id, action: 'chan' }) })).status, 200);
    // Lần chặn thứ 3 trong ngày (ảnh xấu, gửi lại theo băm, chặn tay) → khoá gửi ảnh.
    assert.equal((await up('u1', 'sach', 'b.jpg')).status, 403);
    // Máy quét tắt: ảnh vào hàng chờ, trang Cài đặt báo tắt.
    await fetch(`${base}/noi-bo/mo-khoa-anh`, { method: 'POST', headers: h, body: JSON.stringify({ uid: 'u1' }) });
    scannerUp = false;
    const off = await up('u1', 'sach', 'c.jpg');
    assert.equal((await send(off.data!.fileId, 'd')).moderation, 'cho-kiem');
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
