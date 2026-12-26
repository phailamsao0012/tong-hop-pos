import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs } from './support/session';
import { RANK_STAGES } from '../lib/reports/mkt-rank';
import { maskMid, MKT_CELLS, type CellResult, type MktCell } from '../lib/reports/mkt-cell-orders';

type M = Record<string, number | undefined>;
type Line = { marketerId?: string; marketingTeamId?: string; stageMetrics: Record<string, M>; [k: string]: unknown };
type Report = { byMarketer: Line[]; byTeam: Line[]; summary: M; afterPackSummary: M; stageSummary: Record<string, M> };

/** Số trên bảng của từng ô (app/marketing-view.tsx cellsOf), theo mốc xếp hạng. */
const shown = (l: Line, cell: MktCell, stage: string): number => {
  const st = l.stageMetrics[stage], x = l as unknown as M;
  switch (cell) {
    case 've': return x.createdNewPhones!;
    case 'chua': return x.createdNewPhones! - x.createdNewClosedPhones!;
    case 'new': return x.newConfirmed!;
    case 'xnKho': return x.newWhConfirmed!;
    case 'dt': return st.newNet!;
    case 'dtNhan': return st.newReceivedNet!;
    case 'cskh': return st.cskhNet!;
    case 'di': return x.newPacked!;
    case 'huy': return x.newCancelledNet!;
    case 'hoan': return x.newReturnedNet!;
    case 'nhan': return x.deliveredOrders!;
  }
};
const got = (r: CellResult) => (['dt', 'dtNhan', 'cskh', 'huy', 'hoan'].includes(r.cell) ? r.money : r.count);

void test('Bấm ô Xếp hạng marketer: dòng cộng khớp đúng số trên bảng, mọi ô, mọi mốc, dòng marketer / team / tổng', async () => {
  const { raw } = await demoWorld(['2026-10-16'], Date.parse('2026-10-17T03:00:00Z'));
  await loginAs(raw, 'owner');
  const { GET } = await import('../app/api/reports/marketing/route');
  const DON = (await import('../app/api/reports/marketing/don/route')).GET;
  for (const basis of ['created', 'confirmed']) {
    const params = new URLSearchParams({ start: '2026-10-16', end: '2026-10-16', basis, stage: 'confirmed', team: 'all' });
    const rep = await (await GET(new Request(`http://local/api/reports/marketing?${params}`))).json() as Report;
    assert.ok(rep.byMarketer.length >= 2);
    const total: Line = { ...rep.summary, ...rep.afterPackSummary, stageMetrics: rep.stageSummary };
    const lines: [string, Line][] = [['all', total], ...rep.byMarketer.slice(0, 3).map((m): [string, Line] => [`m:${m.marketerId}`, m]), ...rep.byTeam.filter((t) => t.createdOrders).slice(0, 2).map((t): [string, Line] => [`t:${t.marketingTeamId}`, t])];
    let nonZero = 0;
    // Đã XN kho: có số thật để kiểm, không vượt Đơn New, đếm lại thẳng từ đơn gốc.
    assert.ok(total.newWhConfirmed as number > 0, 'dữ liệu ảo có đơn kho xác nhận');
    for (const [name, l] of lines) {
      assert.ok((l.newWhConfirmed as number) <= (l.newConfirmed as number), name);
      assert.equal(l.newWhConfirmed, l.newPacked, `${name}: kho xác nhận = kho đã nhận đóng hàng`);
    }
    for (const [row, line] of lines) for (const cell of MKT_CELLS) for (const stage of ['dt', 'dtNhan', 'cskh'].includes(cell) ? RANK_STAGES : ['confirmed'] as const) {
      const q = new URLSearchParams(params); q.set('cell', cell); q.set('row', row); q.set('cellStage', stage);
      const res = await DON(new Request(`http://local/api/reports/marketing/don?${q}`));
      assert.equal(res.status, 200);
      const r = await res.json() as CellResult;
      assert.equal(got(r), shown(line, cell, stage), `${basis} ${row} ${cell} ${stage}`);
      // Dòng trong danh sách cộng lại đúng tổng (chưa bị cắt).
      if (!r.truncated) assert.equal(r.kind === 'phones' ? r.phones.length : (['dt', 'dtNhan', 'cskh', 'huy', 'hoan'].includes(cell) ? r.orders.reduce((a, o) => a + o.net, 0) : r.orders.length), got(r));
      if (got(r)) nonZero++;
      for (const o of r.orders) assert.ok(!o.phone || o.phone.includes('•••'));
    }
    assert.ok(nonZero > 20);
  }
  // Ô không hợp lệ, dòng không hợp lệ.
  assert.equal((await DON(new Request('http://local/api/reports/marketing/don?start=2026-10-16&end=2026-10-16&cell=xx'))).status, 400);
  assert.equal((await DON(new Request("http://local/api/reports/marketing/don?start=2026-10-16&end=2026-10-16&cell=new&row=m:'x"))).status, 400);
});

void test('SĐT che giữa', () => {
  assert.equal(maskMid('0981234412'), '098•••412');
  assert.equal(maskMid(null), '');
  assert.equal(maskMid('12'), '•••');
});
