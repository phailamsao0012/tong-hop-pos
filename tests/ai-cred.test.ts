import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { loginAs } from './support/session';
import { aiCredView, checkAiCredInput, forgetAiCred, loadAiCred, parseAiCred, testAiCred } from '../lib/ai/ai-cred';
import { chooseAiSource, withSavedCred } from '../lib/ai/ai-provider';
import { DELETE, GET, POST, PUT } from '../app/api/ai/khoa/route';

// Ô "Khoá Workers AI" (09/12/2026): khoá nhập trên web, máy chủ không bao giờ trả khoá về trình duyệt.
const ACC = 'abcdef0123456789abcdef0123456789';
const TOKEN = 'TokAAAAbbbbCCCCdddd-eeee_ffffWXYZ';
const put = (body: unknown) => new Request('http://local/api/ai/khoa', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

void test('kiểm dữ liệu nhập: Account ID 32 ký tự hex, token đúng dạng; lời lỗi không lặp lại giá trị', () => {
  assert.equal(checkAiCredInput(ACC, TOKEN), null);
  assert.match(checkAiCredInput('abc', TOKEN)!, /Account ID/);
  assert.match(checkAiCredInput(ACC, 'ngan')!, /Token/);
  assert.match(checkAiCredInput(ACC, 'có dấu cách và chữ có dấu ở đây nhé')!, /Token/);
  assert.ok(!checkAiCredInput(ACC, 'x'.repeat(5))!.includes('xxxxx'));
  assert.equal(parseAiCred('{hỏng'), null);
});

void test('bản ra trình duyệt chỉ có 4 ký tự cuối của token, không có Account ID', () => {
  const v = aiCredView({ accountId: ACC, token: TOKEN, savedAt: '2026-12-09T08:00:00.000Z' });
  assert.deepEqual(v, { has: true, tail: 'WXYZ', savedAt: '2026-12-09T08:00:00.000Z' });
  assert.ok(!JSON.stringify(v).includes(ACC) && !JSON.stringify(v).includes(TOKEN.slice(0, 10)));
  assert.deepEqual(aiCredView(null), { has: false });
});

void test('biến môi trường ưu tiên; thiếu thì dùng khoá đã lưu; không có gì thì tắt êm', () => {
  const saved = { accountId: ACC, token: TOKEN };
  assert.deepEqual(withSavedCred({ CF_AI_ACCOUNT_ID: 'env-a', CF_AI_TOKEN: 'env-t' }, saved), { CF_AI_ACCOUNT_ID: 'env-a', CF_AI_TOKEN: 'env-t' });
  assert.deepEqual(chooseAiSource(withSavedCred({}, saved)), { source: 'workers', via: 'rest' });
  assert.equal(chooseAiSource(withSavedCred({}, null)).source, null);
  // Chọn Claude rõ ràng thì khoá Workers không đổi lựa chọn.
  assert.equal(chooseAiSource(withSavedCred({ THP_AI_SOURCE: 'claude' }, saved)).source, null);
});

void test('khoá đã lưu được nhớ 5 phút trong tiến trình', async () => {
  forgetAiCred();
  let reads = 0;
  const db = { prepare: () => ({ bind: () => ({ first: async () => { reads++; return { value: JSON.stringify({ accountId: ACC, token: TOKEN, savedAt: 'x' }) }; } }) }) } as unknown as D1Database;
  const t0 = 1_000_000;
  await loadAiCred(db, t0);
  await loadAiCred(db, t0 + 4 * 60_000);
  assert.equal(reads, 1);
  await loadAiCred(db, t0 + 5 * 60_000);
  assert.equal(reads, 2);
  await loadAiCred(db, t0 + 5 * 60_000, true);
  assert.equal(reads, 3);
  forgetAiCred();
});

void test('nút Thử: 401 / 403 ghi rõ, được thì báo câu trả lời; lời báo không chứa khoá', async () => {
  const fake = (status: number, body: unknown = {}) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  const r401 = await testAiCred({ accountId: ACC, token: TOKEN }, 'm', fake(401));
  assert.deepEqual([r401.ok, (r401 as { status?: number }).status], [false, 401]);
  assert.match((r401 as { message: string }).message, /401/);
  const r403 = await testAiCred({ accountId: ACC, token: TOKEN }, 'm', fake(403));
  assert.match((r403 as { message: string }).message, /403/);
  const ok = await testAiCred({ accountId: ACC, token: TOKEN }, 'm', fake(200, { result: { response: 'OK' } }));
  assert.deepEqual(ok, { ok: true, reply: 'OK' });
  const down = await testAiCred({ accountId: ACC, token: TOKEN }, 'm', (async () => { throw new Error(TOKEN); }) as unknown as typeof fetch);
  assert.ok(!JSON.stringify(down).includes(TOKEN));
});

void test('API: chỉ chủ hệ thống; lưu xong GET không lộ Account ID hay token; xoá được', async () => {
  forgetAiCred();
  const { raw } = emptyDb();
  await loginAs(raw, 'lead');
  assert.equal((await GET()).status, 403);
  assert.equal((await PUT(put({ accountId: ACC, token: TOKEN }))).status, 403);
  await loginAs(raw, 'owner');
  assert.equal((await PUT(put({ accountId: 'sai', token: TOKEN }))).status, 400);
  const saved = await PUT(put({ accountId: ACC, token: TOKEN }));
  assert.equal(saved.status, 200);
  for (const res of [saved, await GET()]) {
    const text = await res.text();
    assert.ok(!text.includes(ACC) && !text.includes(TOKEN) && !text.includes(TOKEN.slice(0, 12)), 'không trả khoá về trình duyệt');
    assert.match(text, /"tail":"WXYZ"/);
  }
  // Khoá vẫn nằm trong DB để PC dùng.
  assert.equal(parseAiCred((raw.prepare("SELECT value FROM app_settings WHERE key='ai_cf_cred'").get() as { value: string }).value)?.token, TOKEN);
  const removed = await (await DELETE()).json() as { cred: { has: boolean } };
  assert.equal(removed.cred.has, false);
  const tried = await (await POST()).json() as { ok: boolean; message: string };
  assert.equal(tried.ok, false);
  raw.close();
  forgetAiCred();
});
