import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyDb } from './support/d1-sqlite';
import { DEMO_ACCOUNTS } from '../lib/demo/mode';
import { GET, POST } from '../app/api/auth/demo/route';

const req = (email: string) => new Request('http://x/api/auth/demo', { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'test' }, body: JSON.stringify({ email }) });
const owner = DEMO_ACCOUNTS[0].email;
const seed = (raw: ReturnType<typeof emptyDb>['raw'], world: boolean) => {
  const now = new Date().toISOString();
  raw.prepare('INSERT INTO users (id,email,name,password_hash,role,disabled,created_at,updated_at,views_json,pos_ids_json,team) VALUES (?,?,?,?,?,0,?,?,?,?,?)')
    .run('u1', owner, 'Chủ demo', '-', 'owner', now, now, '', '', 'all');
  if (world) raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('demo_world','6',?)").run(now);
};

void test('vào nhanh: DEMO_MODE tắt thì 404, kể cả khi có tài khoản demo trong kho', async () => {
  for (const demo of ['0', '']) {
    const { raw } = emptyDb({ DEMO_MODE: demo });
    seed(raw, true);
    assert.equal((await POST(req(owner))).status, 404);
    assert.equal(GET().status, 404);
    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM sessions').get() as { n: number }).n, 0);
  }
});

void test('vào nhanh: DEMO_MODE=1 nhưng kho không phải kho demo thì 404', async () => {
  const { raw } = emptyDb({ DEMO_MODE: '1' });
  seed(raw, false);
  assert.equal((await POST(req(owner))).status, 404);
});

void test('vào nhanh: bản demo bấm vai trò là có phiên; email ngoài danh sách demo bị từ chối', async () => {
  const { raw } = emptyDb({ DEMO_MODE: '1' });
  seed(raw, true);
  const r = await POST(req(owner.toUpperCase()));
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { step: 'done' });
  assert.match(r.headers.get('set-cookie') ?? '', /thp_session=/);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM sessions WHERE user_id='u1'").get() as { n: number }).n, 1);
  assert.equal((await POST(req('nguoila@example.com'))).status, 400);
  raw.prepare("UPDATE users SET disabled=1 WHERE id='u1'").run();
  assert.equal((await POST(req(owner))).status, 403);
});
