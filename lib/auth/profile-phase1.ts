// Trang Cá nhân Pha 1 (E1 + E3.5, 16/12/2026):
// - Tên mặc định từ POS/HR kèm mã nhân viên ("Nguyễn A · NV160"), chỉ xem không sửa.
// - Hồ sơ công việc chỉ xem: Bộ phận, Team, Vai trò, Mentor, Leader, POS đang làm.
// - Ảnh đại diện: đổi thoải mái, lưu ngay.
// - Số điện thoại và Email: phải gửi yêu cầu xin duyệt, giữ giá trị cũ kèm nhãn "Đang chờ duyệt" cho tới khi chủ hệ thống / HR duyệt.
import { allowedPos, NO_POS, ROLE_LABELS, type Role } from '@/lib/auth/access';
import { normalizeEmail, type SessionUser } from '@/lib/auth/auth';
import { readInAppNotifications, type AppInAppNotification } from '@/lib/reports/call-access';
import { POS } from '@/lib/shared/report-model';
import { todayVn } from '@/lib/shared/report-time';

export type PendingContactRequest = {
  phone: string | null;
  email: string | null;
  requestedAt: string;
  status: 'cho_duyet';
};

export type MyProfilePhase1 = {
  userId: string;
  immutableName: string;
  displayName: string;
  employeeCode: string | null;
  role: Role;
  roleLabel: string;
  department: string;
  teamName: string | null;
  mentorName: string | null;
  leaderName: string | null;
  posNames: string[];
  email: string;
  phone: string | null;
  avatarDataUrl: string | null;
  pendingRequest: PendingContactRequest | null;
  notifications?: AppInAppNotification[];
};

const MAX_AVATAR_LEN = 180_000;
const AVATAR_KEY = (uid: string) => `user_avatar:${uid}`;
const REQ_KEY = (uid: string) => `profile_req:${uid}`;

export function normalizeVnPhone(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const digits = input.trim().replace(/\D/g, '');
  const local = digits.startsWith('84') && digits.length === 11 ? `0${digits.slice(2)}` : digits;
  return /^0\d{9}$/.test(local) ? local : null;
}

export async function loadMyProfilePhase1(db: D1Database, user: SessionUser, today = todayVn()): Promise<MyProfilePhase1> {
  const empByMain = await db
    .prepare("SELECT id,code,full_name,phone FROM hr_employees WHERE main_user_id=? AND status<>'da_nghi' AND (left_on IS NULL OR left_on>=?) LIMIT 1")
    .bind(user.userId, today)
    .first<{ id: string; code: string; full_name: string; phone: string | null }>()
    .catch(() => null);

  let emp = empByMain;
  if (!emp) {
    const link = await db
      .prepare('SELECT value FROM app_settings WHERE key=?')
      .bind(`user_employee:${user.userId}`)
      .first<{ value: string }>()
      .catch(() => null);
    if (link?.value) {
      emp = await db
        .prepare("SELECT id,code,full_name,phone FROM hr_employees WHERE id=? AND status<>'da_nghi' LIMIT 1")
        .bind(link.value)
        .first<{ id: string; code: string; full_name: string; phone: string | null }>()
        .catch(() => null);
    }
  }

  let teamRow: { team: string; department: string | null; leader_name: string | null; head_name: string | null } | null = null;
  if (emp) {
    teamRow = await db
      .prepare("SELECT team,department,leader_name,head_name FROM hr_pos_team WHERE employee_id=? AND status<>'da_nghi' LIMIT 1")
      .bind(emp.id)
      .first<{ team: string; department: string | null; leader_name: string | null; head_name: string | null }>()
      .catch(() => null);
  }

  const [avatarRow, reqRow] = await db.batch([
    db.prepare('SELECT value FROM app_settings WHERE key=?').bind(AVATAR_KEY(user.userId)),
    db.prepare('SELECT value FROM app_settings WHERE key=?').bind(REQ_KEY(user.userId)),
  ]);

  const avatarDataUrl = (avatarRow.results[0] as { value?: string } | undefined)?.value ?? null;
  let pendingRequest: PendingContactRequest | null = null;
  const rawReq = (reqRow.results[0] as { value?: string } | undefined)?.value;
  if (rawReq) {
    try {
      const parsed = JSON.parse(rawReq) as PendingContactRequest;
      if (parsed && parsed.status === 'cho_duyet') pendingRequest = parsed;
    } catch { /* bỏ qua JSON hỏng */ }
  }

  const baseName = (emp?.full_name || user.displayName || 'Nhân sự').trim();
  const code = emp?.code?.trim() || null;
  const immutableName = code && !baseName.includes(code) ? `${baseName} · ${code}` : baseName;

  const deptCode = user.teamScope?.dept ?? teamRow?.team ?? user.team;
  const department = deptCode === 'sale' ? 'Kinh doanh (Sale)' : deptCode === 'cskh' ? 'Chăm sóc khách hàng (CSKH)' : deptCode === 'mkt' ? 'Marketing (MKT)' : 'Điều hành chung';

  const validPos = allowedPos(user).filter((id) => id !== NO_POS);
  const posNames = user.posIds === null
    ? ['Tất cả POS']
    : validPos.map((id) => POS.find((p) => p.id === id)?.name ?? id);

  return {
    userId: user.userId,
    immutableName,
    displayName: baseName,
    employeeCode: code,
    role: user.role,
    roleLabel: ROLE_LABELS[user.role] ?? user.title,
    department,
    teamName: teamRow?.department ?? null,
    mentorName: teamRow?.leader_name ?? null,
    leaderName: teamRow?.head_name ?? teamRow?.leader_name ?? null,
    posNames,
    email: user.email,
    phone: emp?.phone ?? null,
    avatarDataUrl,
    pendingRequest,
    notifications: await readInAppNotifications(db, user.userId),
  };
}

export async function saveMyAvatar(db: D1Database, userId: string, avatarDataUrl: unknown): Promise<{ error?: string }> {
  if (avatarDataUrl === null || avatarDataUrl === '') {
    await db.prepare('DELETE FROM app_settings WHERE key=?').bind(AVATAR_KEY(userId)).run();
    return {};
  }
  if (typeof avatarDataUrl !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(avatarDataUrl)) {
    return { error: 'Ảnh đại diện phải ở định dạng JPEG, PNG hoặc WebP.' };
  }
  if (avatarDataUrl.length > MAX_AVATAR_LEN) {
    return { error: 'Ảnh đại diện quá lớn (tối đa 120 KB sau khi cắt tròn).' };
  }
  const now = new Date().toISOString();
  await db
    .prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at')
    .bind(AVATAR_KEY(userId), avatarDataUrl, now)
    .run();
  return {};
}

export async function submitContactChangeRequest(
  db: D1Database,
  user: Pick<SessionUser, 'userId' | 'email'>,
  input: { phone?: unknown; email?: unknown },
  nowIso = new Date().toISOString(),
): Promise<{ error?: string; request?: PendingContactRequest }> {
  const rawPhone = typeof input.phone === 'string' ? input.phone.trim() : typeof input.phone === 'number' ? String(input.phone) : null;
  const rawEmail = typeof input.email === 'string' ? input.email.trim() : null;
  const wantPhone = input.phone !== undefined && input.phone !== null && rawPhone !== '';
  const wantEmail = input.email !== undefined && input.email !== null && rawEmail !== '';
  if (!wantPhone && !wantEmail) {
    return { error: 'Nhập số điện thoại hoặc email mới cần xin duyệt.' };
  }

  let cleanPhone: string | null = null;
  if (wantPhone) {
    cleanPhone = normalizeVnPhone(rawPhone);
    if (!cleanPhone) return { error: 'Số điện thoại mới không hợp lệ (cần 10 chữ số bắt đầu bằng 0).' };
  }

  let cleanEmail: string | null = null;
  if (wantEmail) {
    cleanEmail = normalizeEmail(input.email);
    if (!cleanEmail) return { error: 'Địa chỉ email mới không hợp lệ.' };
    if (cleanEmail === user.email.toLowerCase()) return { error: 'Email mới trùng với email hiện tại.' };
  }

  const req: PendingContactRequest = {
    phone: cleanPhone,
    email: cleanEmail,
    requestedAt: nowIso,
    status: 'cho_duyet',
  };
  await db
    .prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at')
    .bind(REQ_KEY(user.userId), JSON.stringify(req), nowIso)
    .run();
  return { request: req };
}
