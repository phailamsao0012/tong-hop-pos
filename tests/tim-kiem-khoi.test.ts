// Bộ câu tìm khối (Ctrl K đợt 2, Đầu não soạn 06/12/2026, 45 câu): khối đúng nằm trong 3 dòng đầu của ô (thứ tự như ô hiện) ≥ 85%.
// Câu không có khối tương ứng ghi null: khi đó trang đúng nằm trong 3 dòng đầu là đạt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findPagesAndBlocks } from '../lib/shared/tim-kiem';
import { findLenh, lenhFirst } from '../lib/shared/lenh';
import { canView } from '../lib/auth/access';

const owner = { role: 'owner' } as Parameters<typeof canView>[0];
const can = (id: string) => canView(owner, id);

/** Ba dòng đầu của ô (khối đứng trên, lệnh, trang, khối khác — đúng thứ tự app/find-everything.tsx). Lệnh ghi "-". */
export function topRows(q: string): string[] {
  const { pages, lead, blocks } = findPagesAndBlocks(q, can);
  const cmds = findLenh(q, { owner: true, teamFree: true, posIds: null }).map(() => '-');
  const first = lenhFirst(findLenh(q, { owner: true, teamFree: true, posIds: null }), pages[0]?.score ?? 0);
  const key = (h: (typeof blocks)[number]) => `${h.block.view}#${h.block.id}`;
  return [...lead.map(key), ...(first ? cmds : []), ...pages.map((h) => h.route.view), ...blocks.map(key), ...(first ? [] : cmds)].slice(0, 3);
}

void test('bộ 45 câu tìm khối: khối đúng trong 3 dòng đầu ≥ 85%', () => {
  const set = JSON.parse(readFileSync(new URL('./tim-kiem-khoi.json', import.meta.url), 'utf8')) as [string, string, string | null][];
  assert.equal(set.length, 45);
  const miss: string[] = [];
  let ok = 0;
  for (const [q, view, id] of set) {
    const rows = topRows(q);
    if (rows.includes(id ? `${view}#${id}` : view)) ok++;
    else miss.push(`${q} → ${rows.join(', ') || '(không có)'}`);
  }
  assert.ok(ok / set.length >= 0.85, `3 dòng đầu ${ok}/${set.length}; trượt: ${miss.join(' | ')}`);
  console.log(`tìm khối: ${ok}/${set.length}${miss.length ? ' · trượt: ' + miss.join(' | ') : ''}`);
});

void test('vai không vào Cài đặt thì không thấy khối Cài đặt', () => {
  const lead = { role: 'lead', permissions: ['sale-overview'] } as unknown as Parameters<typeof canView>[0];
  const r = findPagesAndBlocks('sao lưu', (id) => canView(lead, id));
  assert.equal([...r.lead, ...r.blocks].filter((b) => b.block.view === 'config').length, 0);
});

void test('gõ đúng tên khối thì khối đứng trước trang chỉ khớp nhờ từ hay gọi', () => {
  const r = findPagesAndBlocks('sao lưu', () => true);
  assert.equal(r.lead[0]?.block.id, 'sao-luu');
  // Trang trùng tên vẫn đứng trước khối.
  assert.equal(findPagesAndBlocks('lương', () => true).lead.length, 0);
});

void test('bộ 70 câu cũ theo thứ tự ô hiện (khối và lệnh xen vào): trang hoặc lệnh đúng trong 3 dòng đầu ≥ 69/70', () => {
  const set = JSON.parse(readFileSync(new URL('./tim-kiem-70-cau.json', import.meta.url), 'utf8')) as [string, string][];
  const miss: string[] = [];
  let ok = 0;
  for (const [q, w] of set) {
    if (topRows(q).some((r) => w.split('|').includes(r))) ok++;
    else miss.push(q);
  }
  assert.ok(ok >= 69, `3 dòng đầu ${ok}/70; trượt: ${miss.join(' | ')}`);
  console.log(`70 câu theo ô: ${ok}/70 · trượt: ${miss.join(' | ')}`);
});
