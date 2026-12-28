// Tách khỏi app/api/reports/cskh-origin/route.ts (cải tổ B4, 05/11/2026): chỉ dời chỗ, câu SQL và số liệu giữ nguyên.
import { env } from 'cloudflare:workers';
import type { Role } from '@/lib/auth/access';
import { maskPhone } from '@/lib/bot/bot-guard-core';
import { parseStatus, statusSql } from '@/lib/pancake/order-status';
import { GROUP_BASES, GROUP_DIMS, groupsOf, itemNames, parseGroupOptions, sortGroups } from '@/lib/reports/product-groups';
import { POS } from '@/lib/shared/report-model';
import { vnRangeUtc } from '@/lib/shared/report-time';
import { CLOSED, revenueDate } from '@/lib/reports/stats';
import { teamFilter, type HrUnit } from '@/lib/teams/team';

// Khách của CSKH bắt nguồn từ đâu (yêu cầu 25/09/2026): với các khách mà mỗi nhân viên CSKH có đơn trong kỳ,
// xem đơn ĐẦU TIÊN của khách đó (cùng SĐT, trên các POS đang chọn, không tính đơn hủy / xóa) thuộc nhóm sản phẩm nào.
// Trước 09/12/2026 tìm trên cả 6 POS; quy tắc POS là lớp tính đầu tiên (anh Vũ 12/11/2026).
// ?dim / ?basis: cách chia nhóm (lib/product-groups). ?staffId=&group= → danh sách khách của ô đó.
// Nhân viên = NV chăm sóc trên đơn (trống thì người bán), như trang Tự ups & từ MKT.
type Own = { staff: string | null; pos_id: string; phone: string; customer_name: string | null; n: number };
type Hist = { id: string; pos_id: string; phone: string; created_at: string; tags_json: string | null; customer_name: string | null; source_order_id: string };

export async function cskhOriginReport(user: { role: Role }, p: URLSearchParams, posIds: string[], start: string, end: string, unit: HrUnit | null) {
  // Danh sách khách của một ô: nhân viên chỉ thấy 3 số cuối SĐT (luật dữ liệu cá nhân, QA 11/10/2026); chủ hệ thống, giám đốc thấy đủ.
  const phoneOut = (v: string) => (user.role === 'owner' || user.role === 'director' ? v : maskPhone(v));
  const { dim, basis } = parseGroupOptions(p);
  const status = parseStatus(p.get('status'));
  const { startUtc, endUtc } = vnRangeUtc(start, end);
  const staffCol = 'seller_id'; // đơn do nhân viên CSKH lên (anh Vũ 21/10/2026)
  const cdate = revenueDate(); // theo ngày tạo đơn (27/11/2026), mọi trạng thái lọc
  const cwhere = status.isDefault ? CLOSED : statusSql(status);
  const db = env.DB;
  const [own, names] = await db.batch([
    db.prepare(`SELECT ${staffCol} AS staff, pos_id, phone, MAX(customer_name) AS customer_name, COUNT(*) AS n FROM raw_pos_orders
      WHERE pos_id IN (${posIds.map(() => '?').join(',')}) AND ${cdate}>=? AND ${cdate}<? AND ${cwhere} AND phone IS NOT NULL AND phone<>''${teamFilter(staffCol, 'cskh', true, unit)}
      GROUP BY 1,2,3`).bind(...posIds, startUtc, endUtc),
    db.prepare("SELECT user_id, MAX(name) AS name, MAX(department) AS department FROM pos_users WHERE name<>'' GROUP BY user_id"),
  ]);
  const everyone = own.results as Own[];
  // Chọn nhân viên (?staffIds=a,b): chỉ tính khách của những người này; danh sách nhân viên để chọn vẫn đủ.
  const pickIds = (p.get('staffIds') ?? '').split(',').filter(Boolean);
  const rows = pickIds.length ? everyone.filter((r) => pickIds.includes(r.staff ?? '')) : everyone;
  // Đơn đầu tiên của từng SĐT trên các POS đang chọn (chỉ mục pos_id+phone), 90 SĐT một câu.
  const phones = [...new Set(rows.map((r) => r.phone))];
  const all = posIds;
  const statements: D1PreparedStatement[] = [];
  for (let i = 0; i < phones.length; i += 90) {
    const chunk = phones.slice(i, i + 90);
    statements.push(db.prepare(`SELECT id, pos_id, phone, created_at, tags_json, customer_name, source_order_id FROM raw_pos_orders
      WHERE pos_id IN (${all.map(() => '?').join(',')}) AND phone IN (${chunk.map(() => '?').join(',')}) AND status_code NOT IN (6,7)`).bind(...all, ...chunk));
  }
  const first = new Map<string, Hist>();
  for (let i = 0; i < statements.length; i += 100) {
    for (const res of await db.batch(statements.slice(i, i + 100))) {
      for (const h of res.results as Hist[]) { const f = first.get(h.phone); if (!f || h.created_at < f.created_at) first.set(h.phone, h); }
    }
  }
  const items = await itemNames(db, [...first.values()].map((h) => h.id));
  const groupOfPhone = new Map([...first.entries()].map(([phone, h]) => [phone, groupsOf(h.tags_json, items.get(h.id) ?? [], dim, basis)]));

  const nameMap = new Map((names.results as { user_id: string; name: string; department: string | null }[]).map((r) => [r.user_id, r]));
  const staff = new Map<string, { customers: Set<string>; byGroup: Map<string, Set<string>> }>();
  const totals = new Map<string, Set<string>>();
  for (const r of rows) {
    const sid = r.staff ?? '';
    if (!staff.has(sid)) staff.set(sid, { customers: new Set(), byGroup: new Map() });
    const s = staff.get(sid)!;
    s.customers.add(r.phone);
    for (const g of groupOfPhone.get(r.phone) ?? ['Không tìm thấy đơn đầu']) {
      if (!s.byGroup.has(g)) s.byGroup.set(g, new Set());
      s.byGroup.get(g)!.add(r.phone);
      if (!totals.has(g)) totals.set(g, new Set());
      totals.get(g)!.add(r.phone);
    }
  }
  const order = sortGroups(dim, new Map([...totals.entries()].map(([g, set]) => [g, set.size])));
  const allCustomers = new Set(rows.map((r) => r.phone));

  // Danh sách khách của một ô (nhân viên × nhóm).
  let customers = null;
  const pickStaff = p.get('staffId'), pickGroup = p.get('group');
  if (pickStaff !== null) {
    const mine = rows.filter((r) => (r.staff ?? '') === pickStaff);
    const seen = new Set<string>();
    customers = mine.filter((r) => !pickGroup || (groupOfPhone.get(r.phone) ?? ['Không tìm thấy đơn đầu']).includes(pickGroup))
      .filter((r) => (seen.has(r.phone) ? false : (seen.add(r.phone), true))).slice(0, 500).map((r) => {
        const f = first.get(r.phone);
        return { phone: phoneOut(r.phone), name: r.customer_name ?? f?.customer_name ?? null, posId: r.pos_id, posName: POS.find((x) => x.id === r.pos_id)?.name ?? r.pos_id, ordersInPeriod: Number(r.n),
          firstAt: f?.created_at ?? null, firstPosName: f ? POS.find((x) => x.id === f.pos_id)?.name ?? f.pos_id : null, firstOrderId: f?.source_order_id ?? null,
          firstGroups: groupOfPhone.get(r.phone) ?? [], firstProducts: f ? items.get(f.id) ?? [] : [] };
      }).sort((a, b) => String(a.firstAt).localeCompare(String(b.firstAt)));
  }
  return {
    period: { start, end }, dim, basis, dims: GROUP_DIMS, bases: GROUP_BASES, statusLabel: status.label,
    groups: order.slice(0, dim === 'main' ? 10 : 30).map((g) => ({ label: g, customers: totals.get(g)!.size })),
    totalCustomers: allCustomers.size,
    staff: [...staff.entries()].filter(([id]) => id).map(([id, s]) => ({
      staffId: id, name: nameMap.get(id)?.name ?? `NV ${id.slice(0, 8)}`, department: nameMap.get(id)?.department ?? null, customers: s.customers.size,
      byGroup: Object.fromEntries([...s.byGroup.entries()].map(([g, set]) => [g, set.size])),
    })).sort((a, b) => b.customers - a.customers),
    customers,
    allStaff: [...new Set(everyone.map((r) => r.staff ?? '').filter(Boolean))].map((id) => ({ staffId: id, name: nameMap.get(id)?.name ?? `NV ${id.slice(0, 8)}`, department: nameMap.get(id)?.department ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi')),
    definitions: {
      scope: 'Khách = số điện thoại có đơn của nhân viên CSKH trong kỳ (theo bộ lọc trạng thái chung; nhân viên = NV chăm sóc trên đơn, trống thì người bán).',
      first: 'Bắt nguồn = đơn đầu tiên của số điện thoại đó trên các POS đang chọn (tính từ khi có dữ liệu, không tính đơn hủy / xóa). Một đơn đầu có nhiều nhóm thì khách nằm ở mỗi nhóm đó.',
      groups: 'Kháng sinh = BIO NANO SHIELD, GENTADOX, OXY + BỔ HUYẾT (kể cả thẻ BIO NANO); Combo = BIO NANO CLEAN, GODKILL, SK + GK (mua lẻ hay combo đều tính). Chọn nhận diện theo nhãn đơn, tên sản phẩm hoặc cả hai; hoặc xem theo từng nhãn / từng sản phẩm.',
    },
  };
}
