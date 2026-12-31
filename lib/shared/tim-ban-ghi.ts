// Ô Tìm mọi thứ đợt 3 (plan docs/plans/2026-12-06-tim-moi-thu-dot-2-3, bước 5): tìm bản ghi ngay trong ô.
// Mỗi loại tối đa 5 dòng; mỗi câu SQL đi theo chỉ mục có sẵn:
//  - đơn: chỉ tra đúng mã (khoá chính raw_pos_orders.id = "<POS>:<mã>"), KHÔNG quét raw_pos_orders theo chữ;
//  - khách: qua customer_stats (khoá chính "<POS>:<SĐT>" khi gõ đủ số; tên / đuôi số lọc trong các POS được xem, như ô tìm ở trang Khách hàng);
//  - việc V12, họp H3: chỉ mục duy nhất theo số; sản phẩm: pos_products theo POS; nhân viên: cùng danh sách với /api/employees.
// Quyền: loại nào cũng kiểm canView như menu; POS theo allowedPos; khách và đơn theo bộ phận của tài khoản. Tài khoản bị giới hạn theo
// team (teamScope) hoặc Mentor không nhận khách / đơn / nhân viên ở đây (trang của họ đã lọc theo danh sách người riêng), để không rò.
// SĐT che như các trang khác (customerPhone: chủ hệ thống và giám đốc thấy đủ, vai khác thấy 3 số cuối).
import type { SessionUser } from '@/lib/auth/auth';
import { allowedPos, canView } from '@/lib/auth/access';
import { POS, posTenSo } from '@/lib/shared/report-model';
import { escapeLike, orderKeys, phoneVariants } from '@/lib/shared/search-query';
import { findNamed, foldVi, scoreText, taskNo } from '@/lib/shared/tim-kiem';
import { scopeTeams, teamFilter } from '@/lib/teams/team';
import { maskPhone } from '@/lib/bot/bot-guard-core';

export const RECORD_KINDS = ['staff', 'customer', 'order', 'task', 'meeting', 'product', 'pos'] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];
/** Tên nhóm hiện trong ô (đúng thứ tự RECORD_KINDS). */
export const RECORD_LABEL: Record<RecordKind, string> = {
  staff: 'Nhân viên', customer: 'Khách', order: 'Đơn', task: 'Việc', meeting: 'Họp', product: 'Sản phẩm', pos: 'POS',
};
/** Một dòng bản ghi. `view` + `hint` là trang chi tiết có sẵn sẽ mở (hint đọc bằng takeNavHint ở trang đích). */
export type RecordHit = {
  kind: RecordKind;
  id: string;
  title: string;
  sub?: string;
  view: string;
  hint?: Record<string, string>;
};
export type RecordResult = Partial<Record<RecordKind, RecordHit[]>>;
export const RECORD_LIMIT = 5;
/** Ký tự tối thiểu: gọi API từ 2 ký tự; khách cần ≥ 3. */
export const MIN_QUERY = 2, MIN_CUSTOMER = 3;

type Who = Pick<SessionUser, 'role' | 'views' | 'posIds' | 'team' | 'teamScope'> & { userId?: string };

/** Loại nào được tra với chữ gõ này (không đụng D1): việc/họp chỉ khi gõ V12 / H3; đơn chỉ khi giống mã; khách từ 3 ký tự. */
export function recordPlan(q: string, who: Who): Set<RecordKind> {
  const text = q.trim(), out = new Set<RecordKind>();
  if (text.length < MIN_QUERY || text.length > 60) return out;
  const no = taskNo(text);
  if (no) { out.add(no.kind); return out; }
  const narrow = who.role === 'mentor' || !!who.teamScope;
  if (canView(who, 'ho-so') && !narrow) out.add('staff');
  if (canView(who, 'products')) out.add('product');
  out.add('pos');
  if (!narrow && canView(who, 'customers') && text.length >= MIN_CUSTOMER) out.add('customer');
  if (!narrow && canView(who, 'raw-orders') && orderKeys(text, ['x']).length) out.add('order');
  return out;
}

/** SĐT hiện trong ô: chủ hệ thống và giám đốc thấy đủ số, vai khác che (cùng luật customerPhone ở trang khách). */
export const shownPhone = (phone: string | null | undefined, role: Who['role']) =>
  !phone ? '' : role === 'owner' || role === 'director' ? phone : maskPhone(phone);

/** POS khớp tên (không đọc D1). */
export function findPos(q: string, who: Who): RecordHit[] {
  const allowed = new Set(allowedPos(who));
  return findNamed(q, POS.filter((p) => allowed.has(p.id)), (p) => posTenSo(p).join(' '), RECORD_LIMIT)
    .map((p) => ({ kind: 'pos' as const, id: p.id, title: p.name, sub: 'Mở Tổng quan POS, chỉ chọn POS này', view: 'overview' }));
}

type Emp = { user_id: string; name: string; department: string | null; active: number };
/** Tài khoản hệ thống Pancake và tài khoản chỉ còn mã: bỏ như /api/employees. */
const junk = (name: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(name) || /api[_ ]?connection|webhook/i.test(name);

export type RecordDeps = {
  db: D1Database;
  /** Danh sách nhân viên (cùng nguồn /api/employees); test thay bằng bản giả. */
  employees: () => Promise<Emp[]>;
  /** Người dùng được giao việc (isBoss) không. */
  workBoss: () => Promise<boolean>;
};

/** Tìm bản ghi cho một chữ gõ. Các loại chạy song song; loại lỗi thì bỏ, không làm hỏng cả ô. */
export async function findRecords(q: string, who: Who, deps: RecordDeps): Promise<RecordResult> {
  const text = q.trim(), plan = recordPlan(text, who), out: RecordResult = {};
  if (!plan.size) return out;
  const posIds = allowedPos(who), { db } = deps;
  const tasks: Promise<void>[] = [];
  const put = (kind: RecordKind, run: () => Promise<RecordHit[]>) =>
    tasks.push(run().then((rows) => { if (rows.length) out[kind] = rows.slice(0, RECORD_LIMIT); }, () => {}));

  if (plan.has('task') || plan.has('meeting')) {
    const no = taskNo(text)!;
    put(no.kind, async () => {
      if (!(await deps.workBoss())) return [];
      if (no.kind === 'task') {
        const t = await db.prepare('SELECT id,no,title,status FROM zalo_tasks WHERE no=?').bind(no.no).first<{ id: string; no: number; title: string; status: string }>();
        return t ? [{ kind: 'task', id: t.id, title: `V${t.no} · ${t.title}`, sub: 'Giao việc', view: 'giao-viec', hint: { 'gv.task': t.id } }] : [];
      }
      const m = await db.prepare('SELECT id,no,title,start_at FROM zalo_meetings WHERE no=?').bind(no.no).first<{ id: string; no: number; title: string; start_at: string }>();
      return m ? [{ kind: 'meeting', id: m.id, title: `H${m.no} · ${m.title}`, sub: 'Họp', view: 'giao-viec-hop', hint: { 'gv.meeting': m.id } }] : [];
    });
  }
  if (plan.has('pos')) put('pos', async () => findPos(text, who));
  if (plan.has('staff')) {
    put('staff', async () => {
      const rows = (await deps.employees()).filter((e) => e.active && !junk(e.name));
      return findNamed(text, rows, (e) => e.name, RECORD_LIMIT).map((e) => ({
        kind: 'staff' as const, id: e.user_id, title: e.name, sub: e.department ? `Hồ sơ nhân sự · ${e.department}` : 'Hồ sơ nhân sự', view: 'ho-so',
      }));
    });
  }
  if (plan.has('product') && posIds.length) {
    put('product', async () => {
      const likes = likeVariants(text);
      // pos_products nhỏ (danh mục), đọc theo chỉ mục (pos_id, product_id); lấy dư rồi gộp theo tên sản phẩm.
      const rows = (await db.prepare(`SELECT pos_id,product_id,product_name FROM pos_products WHERE pos_id IN (${posIds.map(() => '?').join(',')}) AND is_hidden=0 AND ${likeAny('product_name', likes.length)} LIMIT 40`)
        .bind(...posIds, ...likes).all<{ pos_id: string; product_id: string; product_name: string }>()).results;
      const seen = new Map<string, { name: string; pos: Set<string> }>();
      for (const r of rows) {
        const key = foldVi(r.product_name);
        const cur = seen.get(key) ?? { name: r.product_name, pos: new Set<string>() };
        cur.pos.add(r.pos_id);
        seen.set(key, cur);
      }
      return [...seen.values()]
        .sort((a, b) => scoreText(text, b.name) - scoreText(text, a.name) || a.name.localeCompare(b.name, 'vi'))
        .slice(0, RECORD_LIMIT)
        .map((p) => ({ kind: 'product' as const, id: foldVi(p.name), title: p.name, sub: `Sản phẩm · ${[...p.pos].map(posName).join(', ')}`, view: 'products' }));
    });
  }
  if (plan.has('customer') && posIds.length) {
    put('customer', async () => {
      const where = [`pos_id IN (${posIds.map(() => '?').join(',')})`], binds: string[] = [...posIds];
      const phones = phoneVariants(text), digits = text.replace(/\D/g, '');
      if (phones.length) {
        // Đủ số: tra đúng khoá chính "<POS>:<SĐT>".
        const ids = posIds.flatMap((p) => phones.map((ph) => `${p}:${ph}`));
        where.splice(0, 1, `id IN (${ids.map(() => '?').join(',')})`);
        binds.splice(0, binds.length, ...ids);
      } else if (/^\d{3,8}$/.test(text)) { where.push("phone LIKE ? ESCAPE '\\'"); binds.push(`%${escapeLike(digits)}`); }
      else { const likes = likeVariants(text); where.push(likeAny('name', likes.length)); binds.push(...likes); }
      const tf = who.team !== 'all' || scopeTeams() ? teamFilter('seller_id', who.team) : '';
      // Không ORDER BY: tìm theo tên dừng ngay khi đủ 5 dòng, không đọc hết bảng để sắp xếp.
      const rows = (await db.prepare(`SELECT id,pos_id,phone,name FROM customer_stats WHERE ${where.join(' AND ')}${tf} LIMIT ?`)
        .bind(...binds, RECORD_LIMIT).all<{ id: string; pos_id: string; phone: string; name: string }>()).results;
      return rows.map((r, i) => {
        const phone = shownPhone(r.phone, who.role), full = who.role === 'owner' || who.role === 'director';
        // Trang Khách hàng tìm theo chữ: vai thấy đủ số mở theo SĐT; vai bị che mở theo chữ chính họ đã gõ.
        const q = full ? r.phone : text;
        // Mã dòng không mang SĐT với vai bị che (mã khách = "<POS>:<SĐT>" sẽ lộ số trong trang).
        return { kind: 'customer' as const, id: full ? r.id : `${r.pos_id}:${i}`, title: r.name || phone, sub: `${phone} · ${posName(r.pos_id)}`, view: 'customers', hint: { 'cust.q': q } };
      });
    });
  }
  if (plan.has('order') && posIds.length) {
    put('order', async () => {
      const keys = orderKeys(text, posIds);
      const tf = who.team !== 'all' || scopeTeams() ? teamFilter('seller_id', who.team) : '';
      const rows = (await db.prepare(`SELECT id,source_order_id,pos_id,phone,customer_name FROM raw_pos_orders WHERE id IN (${keys.map(() => '?').join(',')})${tf} LIMIT ?`)
        .bind(...keys, RECORD_LIMIT).all<{ id: string; source_order_id: string; pos_id: string; phone: string | null; customer_name: string | null }>()).results;
      return rows.map((r) => ({
        kind: 'order' as const, id: r.id, title: `Đơn ${r.source_order_id}`,
        sub: [posName(r.pos_id), r.customer_name, shownPhone(r.phone, who.role)].filter(Boolean).join(' · '),
        view: 'raw-orders', hint: { 'raw.q': r.source_order_id },
      }));
    });
  }
  await Promise.all(tasks);
  return out;
}

/** LIKE của SQLite chỉ bỏ hoa thường với chữ không dấu ("ả" khác "Ả"): thử thêm bản viết thường và bản viết hoa chữ đầu mỗi từ
 *  (tên khách, tên sản phẩm thường viết hoa chữ đầu). */
export function likeVariants(text: string): string[] {
  const lower = text.toLocaleLowerCase('vi'), title = lower.replace(/(^|\s)(\p{L})/gu, (_m, sp: string, c: string) => sp + c.toLocaleUpperCase('vi'));
  return [...new Set([text, lower, title, text.toLocaleUpperCase('vi')])].map((v) => `%${escapeLike(v)}%`);
}
const likeAny = (column: string, n: number) => `(${Array.from({ length: n }, () => `${column} LIKE ? ESCAPE '\\'`).join(' OR ')})`;

const posName = (id: string) => POS.find((p) => p.id === id)?.name ?? id;
