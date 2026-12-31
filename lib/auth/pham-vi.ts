// Phạm vi xem của một tài khoản (28/12/2026, plan quyền xem theo vai trò, Đợt 2): nhân viên chỉ chính mình, leader và mentor thêm người trong
// team được gán, giám đốc và chủ hệ thống như cũ. Tính ở máy chủ mỗi lần đọc phiên; lib/auth/access.ts scopeApi ép lên từng đường API.
import { canView, trangMoThem, type Access, type Role } from '@/lib/auth/access';
import { ownPosUserIds } from '@/lib/auth/nguoi-cua-toi';
import { nameSuffixDept } from '@/lib/teams/team';
import { MARKETING_TEAMS_KEY, parseMarketingTeams, type MarketingTeam } from '@/lib/teams/marketing-teams';
import { WEB_TEAMS_KEY, maNguoi, parseWebTeams, teamScopeFor, type TeamScope, type WebTeam } from '@/lib/teams/web-teams';

export type BoPhan = 'sale' | 'cskh' | 'mkt';
type LyDo = 'chua_noi_ho_so' | 'chua_ro_bo_phan' | 'chua_gan_team' | 'cho_duyet';
export type PhamVi = {
  vaiTro: 'nhan_vien' | 'mentor' | 'leader' | 'giam_doc' | 'chu';
  boPhan: BoPhan | 'tat_ca' | null;
  xem: 'minh' | 'team' | 'tat_ca' | 'khong';
  nguoi: { id: string; ten: string }[];
  team: { id: string; ten: string; boPhan: BoPhan }[];
  muc: string[];
  trangThai: 'ok' | 'chua_cap_quyen';
  ly_do?: LyDo;
  loiNhac: string | null;
};
const VAI_TRO: Record<Role, PhamVi['vaiTro']> = { staff: 'nhan_vien', mentor: 'mentor', lead: 'leader', director: 'giam_doc', owner: 'chu' };
export const LOI_NHAC: Record<LyDo, string> = {
  chua_noi_ho_so: 'Tài khoản chưa nối với người trên POS nên chưa xem được số. Nhờ chủ hệ thống nối hồ sơ ở Team & tài khoản.',
  chua_ro_bo_phan: 'Tài khoản chưa rõ bộ phận nên chưa xem được số. Nhờ chủ hệ thống chọn Sale, CSKH hoặc MKT ở Team & tài khoản.',
  chua_gan_team: 'Tài khoản chưa được gán team nên chưa xem được số. Nhờ chủ hệ thống gán team ở Team & tài khoản.',
  cho_duyet: 'Tài khoản đang chờ duyệt.',
};
const laBoPhan = (v: unknown): v is BoPhan => v === 'sale' || v === 'cskh' || v === 'mkt';

export type Nguon = { minh: { id: string; ten: string; boPhan: string | null }[]; web: WebTeam[]; mkt: MarketingTeam[] };
export type KetQua = { teamScope: TeamScope | null; /** Mọi mã người trong phạm vi, để chặn mã gửi lên từ trình duyệt. */ nguoiXem: string[]; phamVi: Omit<PhamVi, 'muc'> };

/** Phần tính thuần: vai trò, ô bộ phận của tài khoản và các nguồn đã đọc → phạm vi. */
export function tinhPhamVi(role: Role, userId: string, boPhanGhi: string | null | undefined, n: Nguon): KetQua {
  const nguoi = n.minh.map(({ id, ten }) => ({ id, ten })), minh = n.minh.map((x) => x.id), vaiTro = VAI_TRO[role];
  const khong = (dept: TeamScope['dept'], boPhan: PhamVi['boPhan'], ly_do: LyDo): KetQua => ({ teamScope: { ids: [], dept }, nguoiXem: [], phamVi: { vaiTro, boPhan, xem: 'khong', nguoi, team: [], trangThai: 'chua_cap_quyen', ly_do, loiNhac: LOI_NHAC[ly_do] } });
  if (role === 'staff') {
    const boPhan = laBoPhan(boPhanGhi) ? boPhanGhi : n.minh.map((x) => x.boPhan).find(laBoPhan) ?? null;
    if (!minh.length) return khong(boPhan ?? 'all', boPhan, 'chua_noi_ho_so');
    if (!boPhan) return khong('all', null, 'chua_ro_bo_phan');
    return { teamScope: { ids: minh.map(maNguoi), dept: boPhan }, nguoiXem: minh, phamVi: { vaiTro, boPhan, xem: 'minh', nguoi, team: [], trangThai: 'ok', loiNhac: null } };
  }
  const web = teamScopeFor(n.web, userId), mkt = n.mkt.filter((t) => t.mentorUserId === userId || t.leaderUserId === userId);
  if (mkt.length && (boPhanGhi === 'mkt' || !web)) {
    const ids = [...new Set([...mkt.flatMap((t) => t.memberIds), ...minh])];
    return { teamScope: { ids: ids.map(maNguoi), dept: 'mkt' }, nguoiXem: ids, phamVi: { vaiTro, boPhan: 'mkt', xem: 'team', nguoi, team: mkt.map((t) => ({ id: t.id, ten: t.name, boPhan: 'mkt' as const })), trangThai: 'ok', loiNhac: null } };
  }
  if (!web) return khong(laBoPhan(boPhanGhi) ? boPhanGhi : 'all', laBoPhan(boPhanGhi) ? boPhanGhi : null, 'chua_gan_team');
  const team = n.web.filter((t) => web.ids.includes(t.id));
  return {
    teamScope: { ids: [...web.ids, ...minh.map(maNguoi)], dept: web.dept }, nguoiXem: [...new Set([...team.flatMap((t) => t.memberIds), ...minh])],
    phamVi: { vaiTro, boPhan: web.dept === 'all' ? 'tat_ca' : web.dept, xem: 'team', nguoi, team: team.map((t) => ({ id: t.id, ten: t.name, boPhan: t.dept })), trangThai: 'ok', loiNhac: null },
  };
}

/** Đọc nguồn rồi tính. Chủ hệ thống, giám đốc: null, quyền giữ nguyên. */
export async function docPhamVi(db: D1Database, role: Role, user: { userId: string; email: string }, boPhanGhi: string | null | undefined): Promise<KetQua | null> {
  if (role === 'owner' || role === 'director') return null;
  const minh = await ownPosUserIds(db, user);
  const [caiDat, ten] = await db.batch([
    db.prepare('SELECT key,value FROM app_settings WHERE key IN (?,?)').bind(WEB_TEAMS_KEY, MARKETING_TEAMS_KEY),
    db.prepare(`SELECT user_id AS id, MAX(name) AS ten, MAX(${nameSuffixDept()}) AS boPhan FROM pos_users WHERE user_id IN (SELECT value FROM json_each(?)) GROUP BY user_id`).bind(JSON.stringify(minh)),
  ]);
  const gia = new Map((caiDat.results as { key: string; value: string }[]).map((r) => [r.key, r.value]));
  return tinhPhamVi(role, user.userId, boPhanGhi, { minh: ten.results as Nguon['minh'], web: parseWebTeams(gia.get(WEB_TEAMS_KEY)), mkt: parseMarketingTeams(gia.get(MARKETING_TEAMS_KEY)) });
}

/** Phạm vi trả ở /api/auth/me; `muc` là các mục app được mở, đúng thứ tự hiện. */
export function phamViChoApp(a: Access & { phamVi?: Omit<PhamVi, 'muc'> | null; status?: string }): PhamVi {
  if (a.status === 'cho_duyet') return { vaiTro: VAI_TRO[a.role], boPhan: null, xem: 'khong', nguoi: [], team: [], muc: [], trangThai: 'chua_cap_quyen', ly_do: 'cho_duyet', loiNhac: LOI_NHAC.cho_duyet };
  const voucher = canView(a, 'voucher') ? ['voucher'] : [];
  if (!a.phamVi) {
    const co = ([['tong-quan', ['overview', 'center']], ['sale', ['sale-overview']], ['cskh', ['cskh-overview']], ['mkt', ['marketing']], ['van-don', ['van-don']]] as [string, string[]][]).filter(([, v]) => v.some((x) => canView(a, x))).map(([m]) => m);
    return { vaiTro: VAI_TRO[a.role], boPhan: 'tat_ca', xem: 'tat_ca', nguoi: [], team: [], muc: [...co, ...voucher, 'tin-nhan'], trangThai: 'ok', loiNhac: null };
  }
  const p = a.phamVi;
  if (p.trangThai !== 'ok') return { ...p, muc: voucher };
  const boPhan = p.boPhan === 'tat_ca' ? ['sale', 'cskh'] : p.boPhan ? [p.boPhan] : [];
  // Mục mở thêm theo ô tick (chỉ trang được tick thẳng, không tính trang tự mở theo).
  // Không có 'mkt': màn MKT của app chỉ gồm chi phí, ROAS, chỉ team Marketing có (đã nằm ở boPhan) (31/12/2026).
  const them = ([['tong-quan', 'overview'], ['sale', 'sale-overview'], ['cskh', 'cskh-overview'], ['van-don', 'van-don']] as const).filter(([, v]) => (a.views ?? []).includes(v) && trangMoThem(a, v)).map(([m]) => m);
  return { ...p, muc: [...(p.xem === 'team' ? ['team'] : []), ...(p.nguoi.length ? ['cua-toi'] : []), ...boPhan, ...them, ...voucher, 'tin-nhan'] };
}
