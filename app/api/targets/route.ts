import { env } from 'cloudflare:workers';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { isOwner } from '@/lib/auth/access';
import { canWriteTarget, lastTargetBackup, managedTeams, targetStaff, listTargets, parseTargetCosts, readTargetSetting, storedTargets, undoTargets, visibleTargets, writeTargets } from '@/lib/kpi/targets';
import { docNhomNguoi } from '@/lib/kpi/kpi-cong-ty';
import { audit } from '@/lib/ops/audit';

// Chỉ chủ hệ thống được đặt KPI (anh Vũ 29/12/2026); vai trò khác xem theo phạm vi.
// scope: pos (cửa hàng), employee (tài khoản POS), team (team Sale/CSKH bên web nhân sự, refId = mã team),
// dept_pos (bộ phận Sale / CSKH / MKT trên một POS, refId = 'sale:<pos>', anh Vũ 12/11/2026; chỉ chủ hệ thống đặt).
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const month = p.get('month') ?? '';
  if (!MONTH_RE.test(month)) return Response.json({ error: 'Tháng không hợp lệ.' }, { status: 400 });
  // ?nhom=1: kèm dự án chính của từng người, để trang KPI chia khối (01/01/2027).
  const [nhom, items, prev] = await Promise.all([p.get('nhom') === '1' ? docNhomNguoi(env.DB, month) : undefined, listTargets(month), (async () => {
    const [y, m] = month.split('-').map(Number);
    const pm = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
    return { month: pm, items: await listTargets(pm) };
  })()]);
  if (isOwner(user)) return Response.json({ month, items, previous: prev, seeKpiOf: null, nhom, undo: await lastTargetBackup(month) }, { headers: { 'Cache-Control': 'private, no-store' } });
  const ids = user.role === 'staff' ? [] : await targetStaff(env.DB, user);
  // Leader / mentor / giám đốc: thấy KPI của team mình cầm (chỉ xem, đặt KPI team vẫn chỉ chủ hệ thống).
  const teams = await managedTeams(env.DB, user);
  const visible = await visibleTargets(env.DB, user, items, ids, teams);
  // seeKpiOf: KPI cá nhân của ai xem được (người mình quản lý + chính mình). Trang cộng KPI cả team mà thiếu người thì hiện "–" (17/11/2026).
  const seeKpiOf = [...new Set([...(ids ?? []), ...visible.filter((i) => i.scope === 'employee').map((i) => i.refId)])];
  return Response.json({ month, items: visible, previous: { ...prev, items: await visibleTargets(env.DB, user, prev.items, ids, teams) }, teams, seeKpiOf, nhom: nhom && Object.fromEntries(seeKpiOf.flatMap((id) => nhom[id] ? [[id, nhom[id]]] : [])) }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function PUT(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!canWriteTarget(user)) return forbidden();
  let body: { month?: string; only?: string[]; cu?: Record<string, { revenue?: number; closeRate?: number | null }>; items?: { scope?: string; refId?: string; revenue?: number; closedOrders?: number; workingDays?: number | null; costCeiling?: number | null; closeRate?: number | null; aov?: number | null }[] };
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  if (!body || typeof body !== 'object' || (Array.isArray(body.items) && body.items.some((it) => !it || typeof it !== 'object'))) return Response.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
  const month = body.month ?? '';
  if (!MONTH_RE.test(month) || !Array.isArray(body.items) || body.items.length > 500) return Response.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
  if (body.items.some((it) => !['pos', 'employee', 'team', 'dept_pos'].includes(it.scope ?? '') || typeof it.refId !== 'string' || !/^[^\s]{1,100}$/.test(it.refId)
    || [it.revenue, it.closedOrders, it.workingDays, it.closeRate, it.aov].some((value) => value != null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0))))
    return Response.json({ error: 'Chỉ tiêu không hợp lệ.' }, { status: 400 });
  if (body.only !== undefined && (!Array.isArray(body.only) || body.only.length > 500 || body.only.some((k) => typeof k !== 'string' || !/^(pos|employee|team|dept_pos):[^\s]{1,100}$/.test(k)))) return Response.json({ error: 'Phạm vi không hợp lệ.' }, { status: 400 });
  // `cu`: số trình duyệt đang giữ của từng ô sắp sửa. Khác số trong kho nghĩa là người khác vừa đổi: không ghi đè, mời tải lại.
  if (body.cu !== undefined) {
    if (!body.cu || typeof body.cu !== 'object') return Response.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
    const kho = new Map((await storedTargets(month)).map((t) => [`${t.scope}:${t.refId}`, t]));
    if (Object.entries(body.cu).some(([k, c]) => (kho.get(k)?.revenue || 0) !== (c?.revenue || 0) || (kho.get(k)?.closeRate || 0) !== (c?.closeRate || 0)))
      return Response.json({ error: 'KPI vừa được người khác đổi. Tải lại rồi sửa tiếp.' }, { status: 409 });
  }
  const now = new Date().toISOString();
  const storedCaps = await readTargetSetting(`target_cost:${month}`);
  const caps = parseTargetCosts(storedCaps?.value);
  if (body.items.some((it) => it.closeRate != null && (it.closeRate > 100 || (it.scope !== 'employee' && it.scope !== 'team')))) return Response.json({ error: 'Tỉ lệ chốt không hợp lệ (0–100%).' }, { status: 400 });
  if (body.items.some((it) => it.aov != null && it.scope !== 'team' && it.scope !== 'employee')) return Response.json({ error: 'KPI trung bình đơn đặt cho từng người hoặc cả team.' }, { status: 400 });
  const storedRates = await readTargetSetting(`target_rate:${month}`);
  const storedAov = await readTargetSetting(`target_aov:${month}`);
  for (const it of body.items) if (it.costCeiling != null && (it.scope !== 'team' || !Number.isFinite(it.costCeiling) || it.costCeiling < 0)) return Response.json({ error: 'Chi phí trần không hợp lệ.' }, { status: 400 });
  const only = await writeTargets(user, { only: body.only, items: body.items }, month, caps, storedRates, now, storedAov?.value ?? null);
  await audit({ action: 'targets.set', userId: user.userId, target: month, detail: JSON.stringify({ keys: only ?? body.items.map((it) => `${it.scope}:${it.refId}`) }), request });
  return Response.json({ ok: true, month, items: await listTargets(month) });
}

/** Hoàn tác lần lưu KPI gần nhất của tháng trên web (chủ hệ thống; plan sửa web 1.1, 17/11/2026). */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user)) return forbidden();
  let body: { month?: string; action?: string };
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  const month = body?.month ?? '';
  if (body?.action !== 'undo' || !MONTH_RE.test(month)) return Response.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
  const done = await undoTargets(month, new Date().toISOString(), user.displayName || user.email);
  if (!done) return Response.json({ error: 'Không còn lần lưu nào để hoàn tác.' }, { status: 404 });
  await audit({ action: 'targets.undo', userId: user.userId, target: month, detail: JSON.stringify(done), request });
  return Response.json({ ok: true, month, ...done, items: await listTargets(month), undo: await lastTargetBackup(month) });
}
