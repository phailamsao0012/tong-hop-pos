// Leader, Mentor mở trang ngoài bộ phận bằng ô tick (31/12/2026, anh Vũ "không ai được xem của team khác cả"): số tổng chung giữ nguyên,
// còn dòng của người, team, đơn ngoài phạm vi bị bỏ khỏi JSON ở máy chủ trước khi trả. Chạy sau bộ nhớ đệm, theo từng người xem.
import { laDanhSachDon, LEADER_GET, MKT_GET, TICK_THEM } from '@/lib/auth/staff-paths';
import type { Access } from '@/lib/auth/access';

type NguoiXem = Access & { phamVi?: { team: { id: string; ten: string }[] } | null };
/** Bảng một dòng một người: chỉ giữ dòng của người trong phạm vi. */
const BANG_NGUOI = new Set(['byEmployee', 'byEmployeePos', 'byEmployeeDay', 'byMarketer', 'byConfirmer', 'people', 'staff', 'allStaff', 'sellers', 'confirmers', 'marketers', 'marketerOptions', 'sellerOptions', 'careOptions', 'nguoi', 'sale', 'vd', 'rows', 'unmatchedSheet', 'coverage', 'names']);
/** Bảng một dòng một team: chỉ giữ team của tài khoản, và ba bộ phận chung. */
const BANG_TEAM = new Set(['teams', 'byTeam', 'teamNames', 'teamMembers', 'teamOptions', 'marketingTeams', 'sellerTeams', 'confirmerTeams']);
/** Danh sách đơn, số khách trên đường số tổng: không trả. */
const BO_HAN = new Set(['recentOrders', 'orders', 'phones', 'entries', 'detail', 'dons']);
const BO_PHAN = new Set(['sale', 'cskh', 'mkt', 'vandon', 'other', 'company', 'all']);
const MA_NGUOI = ['sellerId', 'marketerId', 'staffId', 'employeeId', 'authorId', 'closerId', 'careId', 'assignedId', 'pos_user_id'];
const BO = Symbol('bo');
const laObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const chuan = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').normalize('NFC').replace(/\s+/g, ' ').trim();

type Dien = { trong: Set<string>; tenTrong: Set<string>; ma: Set<string>; ten: Set<string>; tim: RegExp | null; team: Set<string> };

/** Danh bạ dùng chung mọi tài khoản, đọc lại mỗi phút. */
const danhBa = new WeakMap<D1Database, { luc: number; ds: Promise<{ id: string; ten: string }[]> }>();
async function docDanhBa(db: D1Database) {
  const cu = danhBa.get(db);
  if (cu && Date.now() - cu.luc < 60_000) return cu.ds;
  const ds = db.batch([
    db.prepare('SELECT DISTINCT user_id AS id, name AS ten FROM pos_users'),
    db.prepare('SELECT pos_user_id AS id, employee_name AS ten FROM hr_pos_team'),
  ]).then((r) => r.flatMap((x) => x.results as { id: string; ten: string }[]).map((x) => ({ id: chuan(x.id), ten: chuan(x.ten) })));
  danhBa.set(db, { luc: Date.now(), ds });
  ds.catch(() => danhBa.delete(db));
  return ds;
}

function dien(user: NguoiXem, ds: { id: string; ten: string }[]): Dien {
  const trong = new Set(user.nguoiXem ?? []), tenTrong = new Set(ds.filter((x) => x.ten && trong.has(x.id)).map((x) => x.ten));
  const ngoai = ds.filter((x) => !trong.has(x.id));
  const ten = new Set(ngoai.map((x) => x.ten).filter((t) => t && !tenTrong.has(t)));
  // Tên nằm giữa câu: chỉ dò tên đủ dài (từ hai chữ) để không bắt nhầm chữ thường.
  const dai = [...ten].filter((t) => t.length >= 8 && t.includes(' ')).sort((a, b) => b.length - a.length).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return { trong, tenTrong, ma: new Set(ngoai.map((x) => x.id).filter(Boolean)), ten, tim: dai.length ? new RegExp(dai.join('|')) : null, team: new Set((user.phamVi?.team ?? []).flatMap((t) => [t.id, chuan(t.ten)])) };
}

const laNgoai = (v: unknown, d: Dien): boolean => typeof v === 'string' && v !== '' && !d.trong.has(v) && (d.ma.has(v) || d.ten.has(chuan(v)) || !!d.tim && v.length >= 8 && d.tim.test(chuan(v)));
/** Dòng nói về người ngoài phạm vi: có mã hay tên người đó đứng thẳng trong dòng, hoặc ô mã người khác rỗng mà không thuộc phạm vi. */
const dongNgoai = (o: Record<string, unknown>, d: Dien) => Object.values(o).some((v) => laNgoai(v, d)) || MA_NGUOI.some((k) => typeof o[k] === 'string' && o[k] !== '' && !d.trong.has(o[k]));
const coTrong = (v: unknown, d: Dien): boolean => typeof v === 'string' ? d.trong.has(v) || d.tenTrong.has(chuan(v)) : laObj(v) && Object.values(v).some((x) => typeof x === 'string' && coTrong(x, d));
const teamMinh = (v: unknown, d: Dien): boolean => typeof v === 'string' ? d.team.has(chuan(v)) || BO_PHAN.has(v) : laObj(v) && ['id', 'key', 'teamId', 'teamName', 'name', 'label'].some((k) => typeof v[k] === 'string' && teamMinh(v[k], d));
/** Bảng người: dòng có ô mã thì mã phải thuộc phạm vi, dù tên trùng người trong team hay mã không có trong danh bạ. */
const maLa = (x: unknown, d: Dien) => laObj(x) && ['key', 'ma', ...MA_NGUOI].some((k) => typeof x[k] === 'string' && x[k] !== '' && !d.trong.has(x[k]));
/** Bảng "rows" dùng cho cả bảng người lẫn bảng theo ngày, hãng: chỉ coi là bảng người khi dòng mang mã người. */
const laBangNguoi = (key: string, v: unknown[], d: Dien) => key === 'rows' || key === 'sale' || key === 'vd' ? v.some((x) => laObj(x) && dongNgoai(x, d)) : BANG_NGUOI.has(key);

function boNgoai(v: unknown, key: string, d: Dien): unknown {
  if (typeof v === 'string') return laNgoai(v, d) ? BO : v;
  if (Array.isArray(v)) {
    if (BO_HAN.has(key)) return [];
    const giu = BANG_TEAM.has(key) ? v.filter((x) => teamMinh(x, d)) : laBangNguoi(key, v, d) ? v.filter((x) => coTrong(x, d) && !maLa(x, d)) : v;
    return giu.filter((x) => !(laObj(x) && dongNgoai(x, d))).map((x) => boNgoai(x, '', d)).filter((x) => x !== BO);
  }
  if (!laObj(v)) return v;
  if (key === 'notes') return {};
  const map = BANG_TEAM.has(key) || key === 'coverage' || key === 'names' || key === 'byMarketer';
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) {
    if (d.ma.has(k) || laNgoai(k, d) || map && !d.trong.has(k) && !d.team.has(k) && !BO_PHAN.has(k)) continue;
    const y = laObj(x) && dongNgoai(x, d) ? null : boNgoai(x, k, d);
    out[k] = y === BO ? '' : y;
  }
  return out;
}
/** Danh sách đơn đúng phạm vi: giữ dòng, chỉ bỏ tên và mã người ngoài team. */
function cheTen(v: unknown, d: Dien): unknown {
  if (typeof v === 'string') return laNgoai(v, d) ? '' : v;
  if (Array.isArray(v)) return v.map((x) => cheTen(x, d));
  return laObj(v) ? Object.fromEntries(Object.entries(v).filter(([k]) => !d.ma.has(k)).map(([k, x]) => [k, cheTen(x, d)])) : v;
}

/** Đường này của tài khoản này có phải lọc trước khi trả không. */
export function phaiLoc(user: Access | null, method: string, path: string): boolean {
  const s = user?.teamScope;
  if (!s?.ids.length || user!.role === 'staff' || method !== 'GET') return false;
  return path === '/api/reports/trend-cards' || TICK_THEM[s.dept].includes(path) && !(s.dept === 'mkt' ? MKT_GET : LEADER_GET).includes(path);
}

export async function locTheoTeam(db: D1Database, user: NguoiXem | null, method: string, url: URL, res: Response): Promise<Response> {
  if (!user || !phaiLoc(user, method, url.pathname) || !res.ok || res.status === 204) return res;
  const d = dien(user, await docDanhBa(db)), goc: unknown = await res.json();
  const headers = new Headers(res.headers);
  headers.delete('content-length');
  headers.delete('etag');
  return new Response(JSON.stringify(laDanhSachDon(url) ? cheTen(goc, d) : boNgoai(goc, '', d)), { status: res.status, headers });
}
