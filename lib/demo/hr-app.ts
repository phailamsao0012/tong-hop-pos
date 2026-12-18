// Web nhân sự giả cho phần Nhân sự của app iPhone (16/12/2026, plan sửa app iPhone lần 2, S15): các đường /api/v1/app/* mà web tổng
// chuyển tiếp qua /api/sat/hr/* (lib/ops/sat-proxy.ts). Mọi số tính từ cùng một ảnh nhân sự ảo (hrSnapshot, lib/demo/world.ts), nên
// Tổng quan, Danh sách, Sơ đồ và Hồ sơ tự khớp nhau. Khuôn trả lời theo web nhân sự (megatech-crm lib/app-shape.ts) và model app (HR.swift).
// Không có trường nhạy cảm (CCCD, ngân hàng, địa chỉ…); không có yêu cầu chờ duyệt.
import type { HrSnapshot } from '@/lib/teams/hr-copy';

type Snap = HrSnapshot;
type Emp = Snap['employees'][number];

const STATUS_LABEL: Record<string, string> = { dang_lam: 'Đang làm', thu_viec: 'Thử việc', da_nghi: 'Đã nghỉ' };
const working = (e: Emp, day: string) => e.joined_on != null && e.joined_on <= day && (!e.left_on || e.left_on > day);

function index(s: Snap) {
  const dept = new Map(s.departments.map((d) => [d.id, d]));
  const office = new Map(s.offices.map((o) => [o.id, o]));
  const level = new Map(s.levels.map((l) => [l.id, l]));
  const title = new Map(s.titles.map((t) => [t.id, t]));
  const emp = new Map(s.employees.map((e) => [e.id, e]));
  const primary = new Map(s.assignments.filter((a) => a.is_primary).map((a) => [a.employee_id, a]));
  const roleLabel = (employeeId: string) => {
    const a = primary.get(employeeId);
    if (!a) return null;
    return [title.get(a.title_id ?? '')?.name ?? level.get(a.level_id ?? '')?.name, dept.get(a.department_id ?? '')?.name].filter(Boolean).join(' · ');
  };
  return { dept, office, level, title, emp, primary, roleLabel };
}

/** /api/v1/app/people: mọi nhân sự (cả người đã nghỉ), chi nhánh, vai trò chính, quản lý trực tiếp. */
export function demoHrPeople(s: Snap) {
  const ix = index(s);
  return {
    offices: s.offices.map((o) => ({ id: o.id, name: o.name })),
    departments: s.departments.filter((d) => d.active !== 0).map((d) => ({ id: d.id, name: d.name, parent_id: d.parent_id, kind: d.kind, office_id: d.office_id })),
    people: s.employees.map((e) => {
      const a = ix.primary.get(e.id);
      const others = s.assignments.filter((x) => x.employee_id === e.id && !x.is_primary && !x.end_on).length;
      return {
        id: e.id, code: e.code, full_name: e.full_name, nickname: null, phone: e.phone, email: e.email, avatar_url: null,
        office_id: e.office_id, status: e.status, status_label: STATUS_LABEL[e.status] ?? e.status, joined_on: e.joined_on, left_on: e.left_on,
        department_id: a?.department_id ?? null, role_label: ix.roleLabel(e.id), manager_name: a?.manager_employee_id ? ix.emp.get(a.manager_employee_id)?.full_name ?? null : null,
        concurrent: others, placed: !!a && !a.end_on && ix.dept.has(a.department_id ?? ''),
      };
    }),
  };
}

const monthsBack = (to: string, n: number) => {
  const out: string[] = [];
  let [y, m] = to.slice(0, 7).split('-').map(Number);
  for (let i = 0; i < n; i++) { out.unshift(`${y}-${String(m).padStart(2, '0')}`); m--; if (!m) { m = 12; y--; } }
  return out;
};
const monthEnd = (month: string) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const dayBefore = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);

/** /api/v1/app/overview?from=&to=: quân số đầu/cuối kỳ, vào, nghỉ theo công ty, chi nhánh, phòng; 12 tháng. Tổng = cộng chi nhánh. */
export function demoHrOverview(s: Snap, from: string, to: string) {
  const ix = index(s);
  const before = dayBefore(from);
  const joinedIn = (e: Emp) => !!e.joined_on && e.joined_on >= from && e.joined_on <= to;
  const leftIn = (e: Emp) => !!e.left_on && e.left_on >= from && e.left_on <= to;
  const stat = (list: Emp[]) => {
    const start = list.filter((e) => working(e, before)).length, end = list.filter((e) => working(e, to)).length;
    const joined = list.filter(joinedIn).length, left = list.filter(leftIn).length;
    const avg = (start + end) / 2;
    return { start, end, joined, left, turnover: avg ? Math.round((left / avg) * 1000) / 10 : 0 };
  };
  const deptOf = (e: Emp) => ix.primary.get(e.id)?.department_id ?? null;
  const flow = (e: Emp, day: string | null, reason: string | null) => {
    const d = deptOf(e);
    return { employee_id: e.id, name: e.full_name, day, department: d ? ix.dept.get(d)?.name ?? null : null, office: ix.office.get(e.office_id ?? '')?.name ?? null, reason };
  };
  const total = stat(s.employees);
  return {
    from, to, total, probation: s.employees.filter((e) => e.status === 'thu_viec' && working(e, to)).length,
    unplaced: s.employees.filter((e) => working(e, to) && !deptOf(e)).length, pending: 0,
    offices: s.offices.map((o) => {
      const list = s.employees.filter((e) => e.office_id === o.id);
      const st = stat(list);
      return { id: o.id, name: o.name, headcount: st.end, joined: st.joined, left: st.left, probation: list.filter((e) => e.status === 'thu_viec' && working(e, to)).length };
    }),
    departments: s.departments.filter((d) => d.active !== 0).map((d) => {
      const st = stat(s.employees.filter((e) => deptOf(e) === d.id));
      return { id: d.id, name: d.name, parent_id: d.parent_id, kind: d.kind, office_id: d.office_id, headcount: st.end, joined: st.joined, left: st.left, turnover: st.turnover };
    }),
    series: monthsBack(to, 12).map((month) => {
      const end = month === to.slice(0, 7) ? to : monthEnd(month);
      return {
        month, headcount: s.employees.filter((e) => working(e, end)).length,
        joined: s.employees.filter((e) => e.joined_on?.startsWith(month)).length, left: s.employees.filter((e) => e.left_on?.startsWith(month)).length,
      };
    }),
    joined: s.employees.filter(joinedIn).map((e) => flow(e, e.joined_on, null)),
    left: s.employees.filter(leftIn).map((e) => flow(e, e.left_on, 'Nghỉ việc')),
  };
}

/** /api/v1/app/org: phòng/team đang dùng, người đứng đầu (Leader / Trưởng phòng / Giám đốc) và thành viên đang làm. */
export function demoHrOrg(s: Snap, today: string) {
  const ix = index(s);
  const live = s.departments.filter((d) => d.active !== 0);
  return {
    units: live.map((d) => {
      const open = s.assignments.filter((a) => a.department_id === d.id && !a.end_on && working(ix.emp.get(a.employee_id)!, today));
      const head = open.map((a) => ({ a, l: ix.level.get(a.level_id ?? '') })).filter((x) => x.l?.is_manager).sort((x, y) => (y.l!.rank ?? 0) - (x.l!.rank ?? 0))[0];
      return {
        id: d.id, name: d.name, parent_id: d.parent_id, kind: d.kind, office_id: d.office_id, office_name: ix.office.get(d.office_id ?? '')?.name ?? null,
        head: head ? { id: head.a.employee_id, full_name: ix.emp.get(head.a.employee_id)?.full_name ?? null } : null,
        members: open.map((a) => ({ id: a.employee_id, full_name: ix.emp.get(a.employee_id)?.full_name ?? null, level_name: ix.level.get(a.level_id ?? '')?.name ?? null, title_name: ix.title.get(a.title_id ?? '')?.name ?? null, is_primary: !!a.is_primary })),
      };
    }),
  };
}

/** /api/v1/app/person?id=: hồ sơ một người (không giấy tờ, không trường nhạy cảm), vai trò, chuỗi quản lý, cấp dưới, tài khoản POS. null = không có. */
export function demoHrPerson(s: Snap, id: string, today: string) {
  const ix = index(s);
  const e = ix.emp.get(id);
  if (!e) return null;
  const chain: { id: string; full_name: string; role_label: string | null }[] = [];
  let cur = ix.primary.get(id)?.manager_employee_id ?? null;
  while (cur && chain.length < 10 && !chain.some((c) => c.id === cur)) {
    const m = ix.emp.get(cur);
    if (!m) break;
    chain.push({ id: m.id, full_name: m.full_name, role_label: ix.roleLabel(m.id) });
    cur = ix.primary.get(m.id)?.manager_employee_id ?? null;
  }
  return {
    employee: {
      id: e.id, code: e.code, full_name: e.full_name, nickname: null, gender: null, birth_date: null, phone: e.phone, email: e.email, avatar_url: null,
      office_id: e.office_id, office_name: ix.office.get(e.office_id ?? '')?.name ?? null, joined_on: e.joined_on, joined_source: null, contract_type: null,
      status: e.status, status_label: STATUS_LABEL[e.status] ?? e.status, left_on: e.left_on, leave_reason: e.left_on ? 'nghi_viec' : null,
      leave_reason_label: e.left_on ? 'Nghỉ việc' : null, official_on: e.joined_on, education: null, note: null, role_label: ix.roleLabel(e.id),
    },
    assignments: s.assignments.filter((a) => a.employee_id === id).map((a) => ({
      id: a.id, department_name: ix.dept.get(a.department_id ?? '')?.name ?? null, level_name: ix.level.get(a.level_id ?? '')?.name ?? null,
      title_name: ix.title.get(a.title_id ?? '')?.name ?? null, manager_name: a.manager_employee_id ? ix.emp.get(a.manager_employee_id)?.full_name ?? null : null,
      is_primary: !!a.is_primary, start_on: a.start_on, end_on: a.end_on, open: !a.end_on || a.end_on > today,
    })),
    statusHistory: [
      ...(e.left_on ? [{ status: 'da_nghi', status_label: 'Đã nghỉ', effective_on: e.left_on, reason: 'Nghỉ việc', note: null }] : []),
      { status: 'dang_lam', status_label: 'Đang làm', effective_on: e.joined_on, reason: null, note: null },
    ],
    chain,
    reports: s.assignments.filter((a) => a.manager_employee_id === id && !a.end_on && a.employee_id !== id).map((a) => ({ id: a.employee_id, full_name: ix.emp.get(a.employee_id)?.full_name ?? null, role_label: ix.roleLabel(a.employee_id) })),
    posAccounts: s.posAccounts.filter((p) => p.employee_id === id).map((p) => p.pos_user_id),
    requests: [],
  };
}

/** Bộ chuyển cho demoHrFetch: đường /api/v1/app/* → trả lời; null = đường không có bản giả. */
export function demoHrApp(s: Snap, path: string, today: string): Response | null {
  const url = new URL(path, 'http://demo');
  const q = url.searchParams;
  const day = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  switch (url.pathname) {
    case '/api/v1/app/people': return Response.json(demoHrPeople(s));
    case '/api/v1/app/org': return Response.json(demoHrOrg(s, today));
    case '/api/v1/app/overview': {
      const to = day(q.get('to')) ?? today, from = day(q.get('from')) ?? `${to.slice(0, 8)}01`;
      if (from > to) return Response.json({ error: 'Ngày bắt đầu phải trước ngày kết thúc.' }, { status: 400 });
      return Response.json(demoHrOverview(s, from, to));
    }
    case '/api/v1/app/person': {
      const p = demoHrPerson(s, q.get('id') ?? '', today);
      return p ? Response.json(p) : Response.json({ error: 'Không tìm thấy nhân sự.' }, { status: 404 });
    }
    case '/api/v1/app/approvals': return Response.json({ requests: [] });
    case '/api/v1/app/badge': return Response.json({ pending: 0 });
    default: return null;
  }
}
