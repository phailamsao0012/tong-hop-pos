// Gợi ý người trong POS khi thêm vào Danh bạ Zalo (anh Vũ 17/12/2026, plan chung E6):
// gõ từng chữ là hiện người đang làm việc (bỏ người đã nghỉ), tìm theo tên có dấu / không dấu và mã nhân viên.
// Chỉ đọc bản sao nhân sự (hr_pos_team, hr_employees) và danh sách tài khoản POS (pos_users): bảng nhỏ, không đụng bảng đơn.
import { POS } from '@/lib/shared/report-model';

export type GoiYNguoi = {
  /** Khoá ổn định: mã nhân sự bên web nhân sự, hoặc mã tài khoản POS khi chưa có hồ sơ. */
  key: string;
  name: string;
  /** Mã nhân viên (hr_employees.code); rỗng khi chưa có hồ sơ nhân sự. */
  code: string;
  /** Bộ phận theo web nhân sự: sale / cskh / mkt / … */
  dept: string;
  /** Tên phòng / team bên web nhân sự (chỉ để hiện). */
  unit: string;
  posUserIds: string[];
  posNames: string[];
};

export type GoiYRow = {
  pos_user_id: string;
  employee_id: string | null;
  employee_name: string;
  team: string | null;
  department: string | null;
  code: string | null;
  status: string | null;
  emp_status: string | null;
  left_on: string | null;
};

export const GOI_Y_MAX = 8;

export const foldVi = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const posName = (id: string) => POS.find((p) => p.id === id)?.name ?? id;

/** Gom các tài khoản POS của cùng một người; bỏ người đã nghỉ (bên POS hoặc bên hồ sơ nhân sự, kể cả ngày nghỉ đã qua). */
export function groupGoiY(
  rows: GoiYRow[],
  posOf: Map<string, string[]>,
  today: string,
): GoiYNguoi[] {
  const byKey = new Map<string, GoiYNguoi>();
  for (const r of rows) {
    if (r.status === 'da_nghi' || r.emp_status === 'da_nghi') continue;
    if (r.left_on && r.left_on < today) continue;
    const key = r.employee_id || `pos:${r.pos_user_id}`;
    const g = byKey.get(key) ?? {
      key,
      name: r.employee_name.trim(),
      code: (r.code ?? '').trim(),
      dept: r.team ?? '',
      unit: r.department ?? '',
      posUserIds: [],
      posNames: [],
    };
    if (!g.posUserIds.includes(r.pos_user_id)) g.posUserIds.push(r.pos_user_id);
    for (const p of posOf.get(r.pos_user_id) ?? [])
      if (!g.posNames.includes(posName(p))) g.posNames.push(posName(p));
    byKey.set(key, g);
  }
  return [...byKey.values()]
    .filter((g) => g.name)
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

/** Dò gợi ý: khớp mã NV đầu tiên, rồi tên bắt đầu bằng chữ gõ, rồi một từ trong tên bắt đầu bằng chữ gõ, cuối cùng là chứa chữ gõ. */
export function matchGoiY(
  list: GoiYNguoi[],
  query: string,
  max = GOI_Y_MAX,
): GoiYNguoi[] {
  const q = foldVi(query);
  if (!q) return [];
  const scored: { g: GoiYNguoi; s: number }[] = [];
  for (const g of list) {
    const name = foldVi(g.name),
      code = foldVi(g.code);
    let s = -1;
    if (code && code.startsWith(q)) s = 0;
    else if (name.startsWith(q)) s = 1;
    else if (name.split(' ').some((w) => w.startsWith(q))) s = 2;
    else if (name.includes(q) || (code && code.includes(q))) s = 3;
    if (s >= 0) scored.push({ g, s });
  }
  return scored
    .sort((a, b) => a.s - b.s || a.g.name.localeCompare(b.g.name, 'vi'))
    .slice(0, max)
    .map((x) => x.g);
}

/** Người này đã có trong danh bạ chưa: trùng một mã người bán POS, hoặc trùng tên (không dấu) khi chưa có mã. */
export function contactOfGoiY<
  C extends { id: string; name: string; kind: string; pos_seller_ids: string },
>(g: GoiYNguoi, contacts: C[]): C | null {
  const ids = new Set(g.posUserIds);
  const folded = foldVi(g.name);
  for (const c of contacts) {
    if (c.kind === 'boss' || c.kind === 'ngoai') continue;
    let sellers: unknown = [];
    try {
      sellers = JSON.parse(c.pos_seller_ids || '[]');
    } catch {
      sellers = [];
    }
    if (
      Array.isArray(sellers) &&
      sellers.some((s) => typeof s === 'string' && ids.has(s))
    )
      return c;
  }
  return (
    contacts.find(
      (c) =>
        c.kind !== 'boss' && c.kind !== 'ngoai' && foldVi(c.name) === folded,
    ) ?? null
  );
}

/** Danh sách gợi ý từ D1 (chỉ đọc). */
export async function loadGoiY(
  db: D1Database,
  today: string,
): Promise<GoiYNguoi[]> {
  const rows = await db
    .prepare(
      `SELECT t.pos_user_id, t.employee_id, t.employee_name, t.team, t.department, e.code, t.status, e.status AS emp_status, e.left_on
       FROM hr_pos_team t LEFT JOIN hr_employees e ON e.id = t.employee_id`,
    )
    .all<GoiYRow>()
    .catch(() => ({ results: [] as GoiYRow[] }));
  const pos = await db
    .prepare('SELECT DISTINCT user_id, pos_id FROM pos_users')
    .all<{ user_id: string; pos_id: string }>()
    .catch(() => ({ results: [] as { user_id: string; pos_id: string }[] }));
  const posOf = new Map<string, string[]>();
  for (const r of pos.results)
    posOf.set(r.user_id, [...(posOf.get(r.user_id) ?? []), r.pos_id]);
  return groupGoiY(rows.results, posOf, today);
}
