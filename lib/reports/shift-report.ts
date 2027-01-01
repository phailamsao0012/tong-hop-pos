// Tách khỏi app/api/reports/shift/route.ts (cải tổ B4, 05/11/2026): chỉ dời chỗ, câu SQL và số liệu giữ nguyên.
import { CLOSE_RATE_RED } from '@/lib/shared/close-rate';
import { env } from 'cloudflare:workers';
import type { Role } from '@/lib/auth/access';
import { maskPhone } from '@/lib/bot/bot-guard-core';
import { normalizePhone } from '@/lib/reports/customer-stats';
import { hotCloseByEmployee } from '@/lib/kpi/hot-close';
import { POS } from '@/lib/shared/report-model';
import { addDays } from '@/lib/shared/report-time';
import { CLOSED } from '@/lib/reports/stats';
import { ORDER_STATUS } from '@/lib/pancake/pancake';
import { parseStatus, statusSql } from '@/lib/pancake/order-status';
import { parseTeam, teamFilter } from '@/lib/teams/team';
import { listStaffSettings } from '@/lib/teams/staff-settings';

// Điều hành trong ca: số nhận / số chốt nóng theo SĐT trong khung giờ của một ngày (giờ VN),
// so với cùng khung giờ hôm trước; diễn biến theo giờ; hoạt động xác nhận mới nhất; cảnh báo.
// Ca đêm 0h–8h thêm theo ý sếp (anh Vũ 07/11/2026).
// Từ 03/12/2026 (anh Vũ, plan 2026-12-03-chot-nong-ngay-tao): số nhận, số chốt, theo giờ, đơn nhận trong ca đều theo NGÀY TẠO ĐƠN
// (đơn tạo trong khung, đã có người bán); đơn cũ chia lại trong khung không tính. "Xác nhận mới nhất" vẫn theo giờ xác nhận.
export const SHIFTS: Record<string, [number, number]> = { night: [0, 8], morning: [8, 12], afternoon: [12, 17], evening: [17, 22], day: [0, 24], personal: [0, 24] };
const utcAt = (date: string, hour: number) => new Date(Date.parse(`${date}T00:00:00+07:00`) + hour * 3600000).toISOString().slice(0, 19);
const NET = 'COALESCE(net_total,COALESCE(current_total,0)-COALESCE(total_discount,0))';

export async function shiftReport(user: { role: Role }, p: URLSearchParams, posIds: string[], today: string, date: string) {
  const shiftKey = p.get('shift') ?? 'auto';
  const nowHourVn = (new Date(Date.now() + 7 * 3600000).getUTCHours());
  const autoShift = nowHourVn < 8 ? 'night' : nowHourVn < 12 ? 'morning' : nowHourVn < 17 ? 'afternoon' : 'evening';
  const shift = shiftKey && Object.hasOwn(SHIFTS, shiftKey) ? shiftKey : autoShift;
  const [h0, h1] = SHIFTS[shift];
  // Ca cá nhân: mỗi nhân viên tính theo giờ ca đã cấu hình (Cấu hình → Mục tiêu tháng); chưa cấu hình thì cả ngày.
  const personal = shift === 'personal' ? new Map((await listStaffSettings()).filter((s) => s.shiftStart !== null && s.shiftEnd !== null && s.shiftEnd > s.shiftStart).map((s) => [s.userId, [s.shiftStart!, s.shiftEnd!] as [number, number]])) : null;
  const windowFor = (day: string) => personal ? (id: string) => { const w = personal.get(id); return w ? [utcAt(day, w[0]), utcAt(day, w[1])] as [string, string] : null; } : undefined;
  const startUtc = utcAt(date, h0), endUtc = utcAt(date, h1);
  const yesterday = addDays(date, -1);
  const yStart = utcAt(yesterday, h0), yEnd = utcAt(yesterday, h1);
  const dayStart = utcAt(date, 0), dayEnd = utcAt(date, 24);
  const team = parseTeam(p.get('team'));
  const tf = teamFilter('__COL__', team);
  // Leader, Mentor: danh sách từng đơn chỉ gồm đơn trong phạm vi xem; số hoạt động không đổi.
  const hepDon = user.role === 'lead' || user.role === 'mentor';
  const db = env.DB;
  // Trạng thái đơn tính là "chốt" (bộ lọc chung, mặc định đã chốt trở đi: từ Chờ xác nhận).
  const status = parseStatus(p.get('status'));
  const cdate = status.isDefault ? 'first_closed_at' : 'COALESCE(first_closed_at,created_at)';
  const cwhere = status.isDefault ? CLOSED : statusSql(status);
  const ph = posIds.map(() => '?').join(',');

  const [assigned, confirmed, pending, names, shops, employees, yEmployees] = await Promise.all([
    db.prepare(`SELECT id, source_order_id, customer_name, status_code, ${NET} AS net, pos_id, phone, seller_id, seller_assigned_at, created_at, CASE WHEN ${cwhere} THEN 1 ELSE 0 END AS is_closed FROM raw_pos_orders WHERE pos_id IN (${ph}) AND created_at>=? AND created_at<? AND seller_id IS NOT NULL AND status_code<>7${tf.replace('__COL__', 'seller_id')}`).bind(...posIds, startUtc, endUtc).all<{ id: string; source_order_id: string; customer_name: string | null; status_code: number; net: number; pos_id: string; phone: string | null; seller_id: string | null; seller_assigned_at: string | null; created_at: string; is_closed: number }>(),
    db.prepare(`SELECT id, source_order_id, pos_id, phone, customer_name, COALESCE(first_confirmed_by,seller_id) AS closer_id, ${cdate} AS first_confirmed_at, ${NET} AS net, status_code, ${hepDon ? `CASE WHEN 1=1${tf.replace('__COL__', 'seller_id')} THEN 1 ELSE 0 END` : '1'} AS trong_pham_vi FROM raw_pos_orders WHERE pos_id IN (${ph}) AND ${cdate}>=? AND ${cdate}<? AND ${cwhere}${tf.replace('__COL__', 'COALESCE(first_confirmed_by,seller_id)')} ORDER BY first_confirmed_at DESC`).bind(...posIds, startUtc, endUtc).all<{ id: string; source_order_id: string; pos_id: string; phone: string | null; customer_name: string | null; closer_id: string | null; first_confirmed_at: string; net: number; status_code: number; trong_pham_vi: number }>(),
    // Đơn tạo trong ngày còn Mới (chưa chốt) theo người bán; Chờ xác nhận đã tính là chốt (08/10/2026).
    db.prepare(`SELECT seller_id, COUNT(*) AS n FROM raw_pos_orders WHERE pos_id IN (${ph}) AND created_at>=? AND created_at<? AND status_code=0 AND seller_id IS NOT NULL${tf.replace('__COL__', 'seller_id')} GROUP BY seller_id`).bind(...posIds, dayStart, dayEnd).all<{ seller_id: string; n: number }>(),
    db.prepare("SELECT user_id, MAX(name) AS name, MAX(department) AS department FROM pos_users WHERE name<>'' GROUP BY user_id").all<{ user_id: string; name: string; department: string | null }>(),
    db.prepare(`SELECT id, last_sync_at, status, last_error FROM pos_shops WHERE id IN (${ph})`).bind(...posIds).all<{ id: string; last_sync_at: string | null; status: string; last_error: string | null }>(),
    hotCloseByEmployee(db, posIds, startUtc, endUtc, [], tf, windowFor(date)),
    hotCloseByEmployee(db, posIds, yStart, yEnd, [], tf, windowFor(yesterday)),
  ]);
  const nameMap = new Map(names.results.map((r) => [r.user_id, r]));
  const who = (id: string | null) => id ? nameMap.get(id)?.name ?? `NV ${id.slice(0, 8)}` : 'Chưa gán';

  // Theo giờ (giờ VN, theo giờ TẠO đơn): số nhận = SĐT khác nhau của đơn tạo trong giờ; số chốt = trong đó, SĐT có đơn đã chốt; giá trị = các đơn đã chốt.
  const hourOf = (iso: string) => (new Date(Date.parse(`${iso}Z`) + 7 * 3600000).getUTCHours());
  const hours = Array.from({ length: h1 - h0 }, (_, i) => ({ hour: `${String(h0 + i).padStart(2, '0')}:00`, received: 0, closed: 0, value: 0 }));
  const seenPhones = new Set<string>(), closedPhones = new Set<string>();
  for (const a of [...assigned.results].sort((x, y) => (x.created_at < y.created_at ? -1 : x.created_at > y.created_at ? 1 : 0))) {
    const phone = normalizePhone(a.phone);
    if (!phone) continue;
    const key = `${a.pos_id}:${phone}`;
    const h = hourOf(a.created_at) - h0;
    if (!seenPhones.has(key)) { seenPhones.add(key); if (hours[h]) hours[h].received++; }
    if (!Number(a.is_closed)) continue;
    if (hours[h]) hours[h].value += Number(a.net);
    if (!closedPhones.has(key)) { closedPhones.add(key); if (hours[h]) hours[h].closed++; }
  }
  // Đơn nhận trong ca (đơn tạo trong khung giờ, đã có người bán): đã chốt (đã xác nhận trở đi) / chưa chốt (Mới, Chờ xác nhận); đơn hủy không tính.
  const stateOf = (code: number) => code === 0 ? 'open' : code === 6 ? null : 'closed';
  // Đơn chia của CSKH chỉ chủ hệ thống / giám đốc được xem (cùng quy tắc với số nhận).
  const canSeeAssigned = user.role === 'owner' || user.role === 'director';
  const orderRows = assigned.results.filter((a) => (canSeeAssigned || !/cskh|chăm sóc/i.test(nameMap.get(a.seller_id ?? '')?.department ?? '')) && stateOf(Number(a.status_code)) !== null && (!personal || (() => { const w = windowFor(date)?.(a.seller_id ?? ''); return !w || (a.created_at >= w[0] && a.created_at < w[1]); })()));
  const byStaffOrders = new Map<string, { closed: number; open: number; closedNet: number }>();
  const hourOrders = hours.map(() => ({ closed: 0, open: 0 }));
  for (const a of orderRows) {
    const st = stateOf(Number(a.status_code))!;
    const k = a.seller_id ?? '';
    if (!byStaffOrders.has(k)) byStaffOrders.set(k, { closed: 0, open: 0, closedNet: 0 });
    const b = byStaffOrders.get(k)!;
    if (st === 'closed') { b.closed++; b.closedNet += Number(a.net); } else b.open++;
    const h = hourOf(a.created_at) - h0;
    if (hourOrders[h]) hourOrders[h][st]++;
  }
  const sum = (rows: Awaited<ReturnType<typeof hotCloseByEmployee>>) => rows.reduce((a, r) => ({ received: a.received + r.received, closed: a.closed + r.closed, hotOrders: a.hotOrders + r.hotOrders, hotValue: a.hotValue + r.hotValue, activityOrders: a.activityOrders + r.activityOrders, activityValue: a.activityValue + r.activityValue }), { received: 0, closed: 0, hotOrders: 0, hotValue: 0, activityOrders: 0, activityValue: 0 });
  const total = sum(employees), yTotal = sum(yEmployees);
  const pendingMap = new Map(pending.results.map((r) => [r.seller_id, Number(r.n)]));
  const yMap = new Map(yEmployees.map((r) => [r.employeeId, r]));
  const staff = employees.map((r) => ({
    ...r, name: who(r.employeeId), department: nameMap.get(r.employeeId)?.department ?? null,
    pending: pendingMap.get(r.employeeId) ?? 0,
    shiftHours: personal?.get(r.employeeId) ? `${String(personal.get(r.employeeId)![0]).padStart(2, '0')}:00 – ${String(personal.get(r.employeeId)![1]).padStart(2, '0')}:00` : null,
    posIds: [...new Set(assigned.results.filter((a) => a.seller_id === r.employeeId).map((a) => a.pos_id))],
    yesterday: yMap.get(r.employeeId) ? { received: yMap.get(r.employeeId)!.received, closed: yMap.get(r.employeeId)!.closed, rate: yMap.get(r.employeeId)!.rate } : null,
  }));
  const assignedVisible = user.role === 'owner' || user.role === 'director';
  if (!assignedVisible) for (const s of staff) if (/cskh|chăm sóc/i.test(s.department ?? '')) { s.received = 0; s.rate = null; s.hotOrders = 0; s.hotValue = 0; if (s.yesterday) s.yesterday = { received: 0, closed: s.yesterday.closed, rate: null }; (s as typeof s & { assignedHidden?: boolean }).assignedHidden = true; }
  // Cảnh báo.
  const now = Date.now();
  const alerts: { kind: 'rate' | 'sync' | 'overload' | 'error'; level: 'high' | 'medium'; title: string; detail: string; at: string | null }[] = [];
  for (const s of staff) {
    if (s.received >= 10 && (s.rate ?? 0) < CLOSE_RATE_RED) alerts.push({ kind: 'rate', level: 'high', title: 'Tỷ lệ chốt thấp', detail: `${s.name} đang dưới ${CLOSE_RATE_RED}% (${(s.rate ?? 0).toFixed(1).replace('.', ',')}% · ${s.closed}/${s.received} số)`, at: null });
    if (s.pending >= 20) alerts.push({ kind: 'overload', level: 'medium', title: 'Nhân viên quá tải', detail: `${s.name} đang có ${s.pending} đơn mới chưa chốt trong ngày`, at: null });
  }
  for (const s of shops.results) {
    const age = s.last_sync_at ? now - Date.parse(s.last_sync_at) : Infinity;
    if (s.last_error) alerts.push({ kind: 'error', level: 'high', title: 'Lỗi đồng bộ', detail: `${POS.find((x) => x.id === s.id)?.name ?? s.id}: ${s.last_error.slice(0, 120)}`, at: s.last_sync_at });
    else if (age > 15 * 60000) alerts.push({ kind: 'sync', level: 'medium', title: 'Đồng bộ chậm', detail: `${POS.find((x) => x.id === s.id)?.name ?? s.id} chưa đồng bộ trong ${Math.round(age / 60000)} phút`, at: s.last_sync_at });
  }
  // Bảo vệ dữ liệu cá nhân (10/10/2026): chỉ chủ hệ thống, giám đốc thấy đủ SĐT khách của cả ca; người khác thấy 3 số cuối (mở chi tiết đơn nếu cần).
  const fullPhone = user.role === 'owner' || user.role === 'director';
  const phoneOut = (p: string | null) => (p && !fullPhone ? maskPhone(p) : p);
  return {
    date, shift, hours: { start: h0, end: h1 }, shifts: SHIFTS, isToday: date === today, assignedVisible,
    generatedAt: new Date().toISOString(),
    syncedAt: shops.results.map((s) => s.last_sync_at).filter((x): x is string => !!x).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).at(-1) ?? null,
    total: { ...total, rate: total.received ? total.closed / total.received * 100 : null },
    yesterday: { ...yTotal, rate: yTotal.received ? yTotal.closed / yTotal.received * 100 : null },
    hourly: hours.map((h, i) => ({ ...h, closedOrders: hourOrders[i].closed, openOrders: hourOrders[i].open })),
    orderStates: {
      total: { closed: orderRows.filter((a) => stateOf(Number(a.status_code)) === 'closed').length, open: orderRows.filter((a) => stateOf(Number(a.status_code)) === 'open').length },
      staff: [...byStaffOrders.entries()].map(([id, b]) => ({ sellerId: id, name: who(id || null), ...b, rate: b.closed + b.open ? b.closed / (b.closed + b.open) * 100 : null })).sort((a, b) => b.closed + b.open - (a.closed + a.open)),
      orders: orderRows.slice(0, 3000).map((a) => ({ id: a.id, orderId: a.source_order_id, posId: a.pos_id, posName: POS.find((x) => x.id === a.pos_id)?.name ?? a.pos_id, phone: phoneOut(a.phone), customer: a.customer_name,
        sellerId: a.seller_id ?? '', assignedAt: a.seller_assigned_at, createdAt: a.created_at, state: stateOf(Number(a.status_code)), statusName: ORDER_STATUS[Number(a.status_code)] ?? String(a.status_code), net: Number(a.net) })),
    },
    staff: staff.sort((a, b) => b.received - a.received || b.closed - a.closed),
    feed: confirmed.results.filter((c) => Number(c.trong_pham_vi) === 1).slice(0, 15).map((c) => ({ id: c.id, orderId: c.source_order_id, posId: c.pos_id, posName: POS.find((x) => x.id === c.pos_id)?.name ?? c.pos_id, phone: null, customer: c.customer_name, closer: who(c.closer_id), at: c.first_confirmed_at, net: Number(c.net) })),
    alerts: alerts.sort((a, b) => (a.level === b.level ? 0 : a.level === 'high' ? -1 : 1)),
    definitions: {
      received: 'Số nhận = SĐT khác nhau của đơn tạo trong khung giờ, đã có người bán (theo ngày tạo đơn, giờ Việt Nam). Đơn cũ được chia lại trong khung không tính.',
      closed: 'Số chốt nóng = trong các SĐT đó, SĐT có đơn đang ở trạng thái đã chốt (từ Chờ xác nhận trở đi, theo ngày tạo đơn); một SĐT nhiều đơn chỉ tính một.',
      value: 'Giá trị hiện tại = tổng doanh thu (sau giảm trừ) của các đơn chốt nóng (đơn tạo trong khung, đã chốt), theo trạng thái lúc đồng bộ; không phải doanh thu Pancake.',
      activity: 'Hoạt động xác nhận = mọi đơn được chốt lần đầu trong khung giờ (theo giờ chốt), kể cả đơn tạo ngoài khung.',
      states: 'Đơn nhận trong ca = đơn tạo trong khung giờ, đã có người bán (theo ngày tạo đơn). Đã chốt = đang ở trạng thái từ Chờ xác nhận trở đi; Chưa chốt = còn Mới. Đơn đã hủy không tính.',
    },
  };
}
