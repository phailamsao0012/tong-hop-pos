// "Số bây giờ" khi người hỏi là Leader đã gán team (plan 2026-12-17-ghi-chu-trong-ngay mục 11.8, 25/12/2026): Sale, CSKH, Marketing chỉ là số của team đó, nên
// không đem so với KPI, chi phí của cả công ty. Người xem cả công ty và báo cáo gửi theo giờ giữ nguyên. Số ảo của thế giới demo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateCardPayload, type ZbsCardPayload } from '../chat/lib/kho';
import { theCua, type BaoCao, type BaoCaoO } from '../lib/chat/the-bao-cao';
import type { BotBaoCao } from '../lib/chat/bot-cai-dat';
import { overviewForecastTarget } from '../lib/reports/overview-api';
import { withSegLens } from '../lib/shared/seg-lens';
import { GIU_SO_MS, soBot } from '../lib/zalo/bot-may-chu';
import { bossReportData } from '../lib/zalo/boss-data';
import { BOSS_PAGES, OUTSIDE_TEAM } from '../lib/zalo/boss-report';
import { theBaoCao } from '../lib/zalo/the-bao-cao';
import { demoWorld } from './support/d1-sqlite';

const WT = 'wt_00000000-0000-4000-8000-00000000000a', LUC = Date.parse('2026-10-16T17:00:00+07:00'), STAMP = '2026-10-16T03:00:00';
const oCua = (b: BaoCao) => new Map(b.muc.flatMap((m) => (m.kieu === 'o' ? m.o : [])).map((x): [string, BaoCaoO] => [x.nhan, x]));
const chuY = (b: BaoCao) => b.muc.flatMap((m) => (m.kieu === 'chu-y' ? m.dong : [])).map((x) => `${x.ten}: ${x.so}`);

void test('số bây giờ của Leader có team: KPI chỉ của người trong team, chi phí cả công ty không bị coi là chi không ra đơn, đủ 5 bot', async () => {
  const { raw, db } = await demoWorld(['2026-10-15', '2026-10-16'], LUC);
  const { env } = await import('cloudflare:workers'), cu = env.DEMO_MODE; (env as { DEMO_MODE?: string }).DEMO_MODE = '';
  try {
    const nv = (raw.prepare(`SELECT o.seller_id AS id FROM raw_pos_orders o JOIN hr_pos_team h ON h.pos_user_id=o.seller_id AND h.team='sale'
      WHERE o.first_closed_at IS NOT NULL AND o.created_at>='2026-10-15T17:00:00' GROUP BY 1 ORDER BY SUM(o.net_total) DESC LIMIT 3`).all() as { id: string }[]).map((r) => r.id);
    assert.equal(nv.length, 3);
    const team = nv.slice(1);
    raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('web_teams_v1',?,?)").run(JSON.stringify([{ id: WT, name: 'Team ảo A', dept: 'sale', office: null, memberIds: team }]), STAMP);
    const kpi = raw.prepare("INSERT INTO targets (id,month,scope,ref_id,revenue,updated_at) VALUES (?,'2026-10',?,?,?,?)");
    for (const [scope, ref, tien] of [['employee', nv[0], 900e6], ['employee', nv[1], 100e6], ['employee', nv[2], 50e6], ['dept_pos', 'sale:mycos', 5e9], ['dept_pos', 'cskh:mycos', 2e9]] as const) kpi.run(`${scope}:${ref}`, scope, ref, tien, STAMP);
    // Marketer nào cũng có chi phí. Đơn New của người chỉ do Sale ngoài team bán thì với Leader DT New bằng 0: không phải lỗi của marketer đó.
    const mkt = (raw.prepare("SELECT DISTINCT marketer_id AS id FROM raw_pos_orders WHERE NULLIF(marketer_id,'') IS NOT NULL").all() as { id: string }[]).map((r) => r.id);
    for (const id of mkt) raw.prepare('INSERT INTO ad_costs (id,day,marketer_id,amount,campaign,created_at,updated_at) VALUES (?,?,?,?,?,?,?)').run(`c-${id}`, '2026-10-16', id, 3e6, 'Sản phẩm ảo', STAMP, STAMP);
    raw.exec(`UPDATE raw_pos_orders SET marketer_id=NULL WHERE seller_id IN (${team.map((x) => `'${x}'`).join(',')})`);
    raw.exec('PRAGMA foreign_keys=OFF');
    raw.prepare("INSERT INTO zalo_tasks (id,no,title,detail,assignee_id,assigner_id,status,due_date,created_at,updated_at) VALUES ('t1',1,'Việc ảo','','x','x','dang_lam','2026-10-10',?,?)").run(STAMP, STAMP);

    const leader = <T>(run: () => T) => withSegLens(new URL(`https://x/api/giao-viec/bot/so?wscope=${WT}`), run);
    const lay = async (chay: <T>(run: () => T) => T) => { const r = {} as Record<BotBaoCao, BaoCao>; for (const { page } of BOSS_PAGES) r[page] = (await chay(() => soBot(db, page, LUC))).the; return r; };
    const cua = await lay(leader), ca = await lay((run) => run());

    // KPI: Leader = 100 + 50 triệu của hai người trong team; cả công ty = cộng KPI từng người như trước.
    for (const [b, kpiThang] of [[cua, '150 tr'], [ca, '1,05 tỷ']] as const) for (const [the, nhan] of [[b.sale, 'Doanh thu Sale'], [b.tong, 'Sale']] as const) {
      const x = oCua(the).get(nhan)!;
      assert.deepEqual([x.phu?.split('/').at(-1), x.kpi?.t?.split('/')[1]], [kpiThang, kpiThang], 'thanh KPI và câu chữ cùng một số');
    }
    for (const [b, nhan] of [[cua.tong, 'CSKH'], [cua.cskh, 'Doanh thu CSKH'], [cua.tong, 'MKT (DT New)'], [cua.mkt, 'DT New']] as const) assert.deepEqual([oCua(b).get(nhan)!.phu, oCua(b).get(nhan)!.kpi], ['Chưa có KPI riêng của team', undefined], nhan);
    assert.match(oCua(ca.tong).get('CSKH')!.phu!, /\/2 tỷ$/, 'người xem cả công ty vẫn so với KPI theo POS');

    // Chi phí QC là của cả công ty, DT New chỉ của team: cả hai team marketing đều có chi mà DT New bằng 0, Leader không bị báo oan; người xem cả công ty vẫn được báo.
    const khongRa = (b: BaoCao) => chuY(b).filter((x) => /chưa ra DT New/.test(x));
    assert.deepEqual([khongRa(cua.tong), khongRa(ca.tong)], [[], ['Team MKT 2: chi 3 tr, chưa ra DT New']]);
    const mktTeam = (b: BaoCao) => b.muc.flatMap((m) => (m.id === 'team' && m.kieu === 'dong' ? m.dong : [])).map((x) => [x.so, x.tt]);
    assert.deepEqual([mktTeam(cua.mkt), mktTeam(ca.mkt).at(-1)], [[['0', undefined], ['0', undefined]], ['0', 'xau']]);
    assert.deepEqual([cua, ca].map((x) => oCua(x.mkt).get('Chi phí QC')!.phu), ['cả công ty', '138% DT New']);

    // Việc quá hạn là của cả công ty.
    assert.ok(chuY(cua.tong).includes('Giao việc · cả công ty: 1 việc quá hạn') && chuY(ca.tong).includes('Giao việc: 1 việc quá hạn'));
    // Bảng theo người, theo team của Leader không có ai ngoài team.
    const nguoi = cua.sale.muc.find((m) => m.id === 'nguoi'); assert.ok(nguoi?.kieu === 'dong' && nguoi.dong.length && nguoi.dong.length <= 2);
    assert.doesNotMatch(JSON.stringify(cua.sale.muc.find((m) => m.id === 'team') ?? ''), new RegExp(OUTSIDE_TEAM));

    // Cả 5 thẻ nói rõ phạm vi, qua được máy chủ chat không bị cắt.
    for (const { page } of BOSS_PAGES) {
      assert.match(cua[page].phu, /team của người hỏi|chỉ (là|tính) .*team/i, page); assert.doesNotMatch(ca[page].phu, /người hỏi/, page);
      const { payload } = validateCardPayload('zbs', JSON.parse(JSON.stringify(theCua(cua[page]))));
      assert.equal((payload as ZbsCardPayload).baoCao!.phu, cua[page].phu, `${page}: câu phụ bị cắt`);
    }
    // Báo cáo gửi theo giờ: không có cờ của Leader, thẻ y như thẻ người xem cả công ty vừa hỏi.
    const gui = await bossReportData('2026-10-16', '17:00', false, LUC, db);
    assert.equal(gui.chiTeam, undefined);
    for (const { page } of BOSS_PAGES) assert.deepEqual(theBaoCao(gui, page), ca[page], page);
    // KPI đặt cho cả team đứng trước KPI cộng từng người, như Tổng quan khi xem team đó. Người xem cả công ty vẫn cộng từng người.
    kpi.run(`team:${WT}`, 'team', WT, 400e6, STAMP);
    const sau = LUC + GIU_SO_MS, moi = (await leader(() => soBot(db, 'sale', sau))).the, chung = (await soBot(db, 'sale', sau)).the;
    assert.deepEqual([moi, chung].map((b) => oCua(b).get('Doanh thu Sale')!.phu!.split('/').at(-1)), ['400 tr', '1,05 tỷ']);
    assert.equal((await leader(() => overviewForecastTarget('sale', { source: 'web', id: WT, dept: 'sale' } as never, [], '2026-10-16', { role: 'owner' as never }))), 400e6, 'cùng số với Tổng quan');
  } finally { (env as { DEMO_MODE?: string }).DEMO_MODE = cu; raw.close(); }
});

void test('số bây giờ của Leader: không lấy KPI theo POS hay KPI của marketer thay cho team; người đứng chung hai team thì dòng của team kia nói rõ chỉ là phần của người đó', async (t) => {
  const { raw, db } = await demoWorld(['2026-10-15', '2026-10-16'], LUC);
  const { env } = await import('cloudflare:workers'), cu = env.DEMO_MODE; (env as { DEMO_MODE?: string }).DEMO_MODE = '';
  try {
    const nv = (raw.prepare(`SELECT o.seller_id AS id FROM raw_pos_orders o JOIN hr_pos_team h ON h.pos_user_id=o.seller_id AND h.team='sale'
      WHERE o.first_closed_at IS NOT NULL AND o.created_at>='2026-10-15T17:00:00' GROUP BY 1 ORDER BY SUM(o.net_total) DESC LIMIT 3`).all() as { id: string }[]).map((r) => r.id);
    const B = `${WT.slice(0, -1)}b`, team = (id: string, name: string, memberIds: string[]) => ({ id, name, dept: 'sale', office: null, memberIds });
    // Người thứ hai đứng chung hai team.
    raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('web_teams_v1',?,?)").run(JSON.stringify([team(WT, 'Team ảo A', [nv[0], nv[1]]), team(B, 'Team ảo B', [nv[1], nv[2]])]), STAMP);
    const datKpi = (rows: [string, string, number][]) => {
      raw.exec("DELETE FROM targets WHERE month='2026-10'");
      for (const [s, r, v] of rows) raw.prepare("INSERT INTO targets (id,month,scope,ref_id,revenue,updated_at) VALUES (?,'2026-10',?,?,?,?)").run(`${s}:${r}`, s, r, v, STAMP);
    };
    raw.exec('PRAGMA foreign_keys=OFF');
    raw.prepare("INSERT INTO zalo_tasks (id,no,title,detail,assignee_id,assigner_id,status,due_date,created_at,updated_at) VALUES ('t1',1,'Việc ảo','','x','x','dang_lam','2026-10-10',?,?)").run(STAMP, STAMP);
    // Mỗi lần hỏi cách nhau 6 phút để không gặp số nhớ sẵn của lần trước.
    let lan = 0;
    const hoi = async (page: BotBaoCao, scope: string[] | null, luc = LUC + lan++ * 360000) => (await withSegLens(new URL(`https://x/api/giao-viec/bot/so${scope ? `?wscope=${scope.join(',')}` : ''}`), () => soBot(db, page, luc))).the;

    const mkt = (raw.prepare("SELECT DISTINCT marketer_id AS id FROM raw_pos_orders WHERE NULLIF(marketer_id,'') IS NOT NULL").all() as { id: string }[]).map((r) => r.id);
    datKpi([['dept_pos', 'sale:mycos', 5e9], ...mkt.map((m): [string, string, number] => ['employee', m, 40e6])]);
    const [sale, m, tong, ca] = [await hoi('sale', [WT]), await hoi('mkt', [WT]), await hoi('tong', [WT]), await hoi('tong', null)];
    await t.test('KPI theo POS, KPI của marketer là của cả công ty', () => {
      for (const [b, nhan] of [[sale, 'Doanh thu Sale'], [tong, 'Sale'], [m, 'DT New'], [tong, 'MKT (DT New)']] as const) assert.deepEqual([oCua(b).get(nhan)!.phu, oCua(b).get(nhan)!.kpi], ['Chưa có KPI riêng của team', undefined], nhan);
      assert.match(oCua(ca).get('Sale')!.phu!, /\/5 tỷ$/); assert.match(oCua(ca).get('MKT (DT New)')!.phu!, /^KPI tháng/);
    });
    await t.test('câu đủ của dòng việc quá hạn', () => {
      const cau = (b: BaoCao) => b.muc.flatMap((x) => (x.kieu === 'chu-y' ? x.dong : [])).map((x) => x.t).filter((x) => /việc quá hạn/.test(x));
      assert.deepEqual([cau(tong), cau(ca)], [['1 việc quá hạn (Giao việc, cả công ty)'], ['1 việc quá hạn (Giao việc)']]);
    });

    datKpi([['employee', nv[0], 100e6], ['employee', nv[1], 50e6], ['employee', nv[2], 70e6]]);
    const dongTeam = async (scope: string[] | null) => { const b = await hoi('sale', scope); return b.muc.flatMap((x) => (x.id === 'team' && x.kieu === 'dong' ? x.dong : [])).filter((x) => x.ten !== OUTSIDE_TEAM); };
    await t.test('dòng của team khác khi có người đứng chung', async () => {
      const tatCa = await dongTeam(null), cuaA = await dongTeam([WT]), cuaB = await dongTeam([B]), haiTeam = await dongTeam([WT, B]);
      const chung = ' (phần của người đứng chung)', ten = (l: typeof tatCa) => l.map((x) => x.ten).sort();
      assert.deepEqual([ten(tatCa), ten(cuaA), ten(cuaB), ten(haiTeam)], [['Team ảo A', 'Team ảo B'], ['Team ảo A', `Team ảo B${chung}`], [`Team ảo A${chung}`, 'Team ảo B'], ['Team ảo A', 'Team ảo B']]);
      // Dòng của team mình y như người xem cả công ty thấy; dòng của team kia không so KPI.
      for (const [l, minh] of [[cuaA, 'Team ảo A'], [cuaB, 'Team ảo B']] as const) {
        const a = l.find((x) => x.ten === minh)!, b = tatCa.find((x) => x.ten === minh)!, kia = l.find((x) => x.ten !== minh)!;
        assert.deepEqual([a.so, a.phu], [b.so, b.phu]); assert.match(a.phu!, /KPI tháng/); assert.doesNotMatch(kia.phu!, /KPI/);
        // Bấm dòng nào cũng mở bảng nhân viên của đúng team đó, như người xem cả công ty bấm.
        const den = (x: { ten: string; den?: string }) => new URL(x.den!).searchParams.get('team'), kiaTatCa = tatCa.find((x) => kia.ten.startsWith(x.ten))!;
        assert.deepEqual([den(a), den(kia), den(b), den(kiaTatCa)], minh === 'Team ảo A' ? [WT, B, WT, B] : [B, WT, B, WT]);
      }
    });
  } finally { (env as { DEMO_MODE?: string }).DEMO_MODE = cu; raw.close(); }
});
