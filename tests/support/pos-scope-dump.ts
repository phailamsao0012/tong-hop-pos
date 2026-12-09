// Chạy trong tiến trình con (tests/chon-pos-chi-pos-do.test.ts): mở file SQLite thế giới demo, gọi mọi API trong
// pos-scope-routes.ts với từng POS một, in JSON kết quả (đã bỏ trường thời gian). keep = '*' giữ đủ mọi POS;
// keep = <posId> xoá trước mọi dòng của POS khác (bảng có cột pos_id). Tiến trình riêng để cache trong module không lẫn hai lượt.
import { mock } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { env } from 'cloudflare:workers';
import { d1 } from './d1-sqlite';
import { POS_SCOPE_ROUTES } from './pos-scope-routes';

const [file, keep, token, nowIso, varsJson] = process.argv.slice(2);
mock.timers.enable({ apis: ['Date'], now: Date.parse(nowIso) });
const varsByPos = JSON.parse(varsJson) as Record<string, Record<string, string>>;

const raw = new DatabaseSync(file);
if (keep !== '*') {
  const tables = raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map((r) => String(r.name));
  for (const t of tables) {
    const cols = raw.prepare(`PRAGMA table_info("${t}")`).all().map((c) => String(c.name));
    if (cols.includes('pos_id')) raw.prepare(`DELETE FROM "${t}" WHERE pos_id IS NOT ? `).run(keep);
  }
  // Nhân sự không có tài khoản ở POS này: bỏ khỏi bản sao team (hr_pos_team không có cột pos_id).
  raw.exec('DELETE FROM hr_pos_team WHERE pos_user_id NOT IN (SELECT user_id FROM pos_users)');
}
// THP_UI_MOI=1 để kiểm cả route Tổng quan kiểu mới (chỉ route đó đọc cờ).
Object.assign(env as object, { DB: d1(raw), THP_UI_MOI: '1' });
(globalThis as { __testCookie?: string }).__testCookie = `thp_session=${token}`;

// Bỏ trường đo lúc chạy (giống scripts/dev/so-api.mjs).
const VOLATILE_KEY = /^(requestId|took|tookMs|elapsed|elapsedMs|durationMs|generatedAt|fetchedAt|syncedAt|updatedAt|updated_at|lastSync|last_sync|serverTime|cachedAt|expires|expiresAt)$/;
const scrub = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(scrub);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => !VOLATILE_KEY.test(k)).map(([k, x]) => [k, scrub(x)]));
  return v;
};

const out: Record<string, Record<string, { status: number; body: unknown }>> = {};
for (const pos of keep === '*' ? Object.keys(varsByPos) : [keep]) {
  const vars = varsByPos[pos];
  const fill = (u: string) => u.replace(/\{(\w+)\}/g, (_, k: string) => encodeURIComponent(vars[k] ?? ''));
  out[pos] = {};
  for (const [name, tpl] of Object.entries(POS_SCOPE_ROUTES)) {
    const url = fill(tpl), path = url.split('?')[0];
    try {
      const mod = (await import(`../../app${path}/route.ts`)) as { GET?: (r: Request) => Promise<Response> };
      const r = await mod.GET!(new Request(`https://test.invalid${url}`));
      const text = await r.text();
      let body: unknown = text;
      try { body = scrub(JSON.parse(text)); } catch { /* không phải JSON */ }
      out[pos][name] = { status: r.status, body };
    } catch (e) {
      out[pos][name] = { status: -1, body: String(e instanceof Error ? e.stack : e) };
    }
  }
}
raw.close();
process.stdout.write(JSON.stringify(out));
