import { auditHeaders } from '@/lib/ops/audit';
import { tellChat } from '@/lib/chat/noi-bo';
import { forbidden, forgetUserSessions, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { isOwner } from '@/lib/auth/access';
import { deleteAccount } from '@/lib/auth/account-delete';
import { approveStatement, cleanPos, cleanRole, cleanTeam, cleanViews, employeeLink, pendingRows, pendingUser, runStatements, userCount } from '@/lib/auth/user-admin';

// Cài đặt → Tài khoản → Chờ duyệt (12/12/2026, plan app iOS S5). Chỉ chủ hệ thống (scopeApi: /api/users là trang chủ hệ thống).
// GET: danh sách tài khoản tự tạo trên app đang chờ. POST {id, action:'approve', employeeId, role, views, posIds, team, demo}
// = nối hồ sơ nhân sự + cấp vai trò / quyền; POST {id, action:'reject'} = xoá hẳn tài khoản. Mỗi lần ghi nhật ký (auditHeaders).
const MAX_USERS = 60;
async function requireOwner() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  return isOwner(user) && !user.actingAs ? null : forbidden();
}

export async function GET() {
  const error = await requireOwner();
  if (error) return error;
  const rows = await pendingRows();
  return Response.json(rows.results.map((r) => ({ id: r.id, email: r.email, name: r.name, via: r.signup_via ?? 'email', createdAt: r.created_at, lastLoginAt: r.last_login_at })), { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  const error = await requireOwner();
  if (error) return error;
  let body: { id?: unknown; action?: unknown; employeeId?: unknown; role?: unknown; views?: unknown; posIds?: unknown; team?: unknown; demo?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  const target = await pendingUser(typeof body.id === 'string' ? body.id : '');
  if (!target) return Response.json({ error: 'Không còn tài khoản này trong danh sách chờ duyệt.' }, { status: 404 });
  if (body.action === 'reject') {
    await deleteAccount(target.id);
    await tellChat('xoa-nguoi', target.id);
    return Response.json({ ok: true }, { headers: auditHeaders(`Từ chối và xoá tài khoản chờ duyệt ${target.email}`, 'user.reject') });
  }
  if (body.action !== 'approve') return Response.json({ error: 'Chọn Duyệt hoặc Từ chối.' }, { status: 400 });
  const role = cleanRole(body.role);
  if (!role || role === 'owner') return Response.json({ error: 'Chọn vai trò (không cấp chủ hệ thống ở bước duyệt).' }, { status: 400 });
  const demo = body.demo === true;
  // Duyệt = chọn đúng người bên nhân sự (anh Vũ, plan S5); riêng tài khoản dùng thử cho người duyệt Apple không phải người thật.
  if (!demo && (typeof body.employeeId !== 'string' || !body.employeeId)) return Response.json({ error: 'Chọn người bên nhân sự cho tài khoản này.' }, { status: 400 });
  if (Number((await userCount())?.n ?? 0) >= MAX_USERS) return Response.json({ error: `Tối đa ${MAX_USERS} tài khoản.` }, { status: 400 });
  const link = demo ? null : await employeeLink(target.id, body.employeeId);
  if (link instanceof Response) return link;
  const now = new Date().toISOString();
  await runStatements([approveStatement(target.id, { role, views: cleanViews(body.views) ?? [], posIds: cleanPos(body.posIds) ?? [], team: cleanTeam(body.team) ?? 'all', demo }, now), ...(link ? [link] : [])]);
  forgetUserSessions(target.id);
  return Response.json({ ok: true }, { headers: auditHeaders(`Duyệt ${target.email} (${target.name}) · vai trò ${role}${demo ? ' · dùng thử số ảo' : ''}`, 'user.approve') });
}
