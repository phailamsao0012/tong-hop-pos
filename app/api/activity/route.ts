import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { audit } from '@/lib/ops/audit';
import { env } from 'cloudflare:workers';
import { VIEW_LABELS, canExportView, canView } from '@/lib/auth/access';
import { logView, rowFromBody } from '@/lib/ops/view-log';

// Trình duyệt báo trang vừa mở (để nhật ký biết ai xem gì). Mỗi lần đổi trang một dòng.
const EXTRA: Record<string, string> = { config: 'Cấu hình & kết nối', security: 'Bảo mật tài khoản', audit: 'Nhật ký hoạt động', 'cskh-kpi': 'KPI CSKH', 'sale-kpi': 'KPI Sale' };
export async function POST(request: Request) {
  const user = await getSessionUser(); if (!user) return unauthorized();
  let body: { view?: unknown; posIds?: unknown; team?: unknown; kind?: unknown; filters?: unknown; metric?: unknown; metrics?: unknown; labels?: unknown; ms?: unknown; export?: { file?: unknown; rows?: unknown; sheets?: unknown } };
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  const view = typeof body.view === 'string' ? body.view.slice(0, 40) : '';
  // Chỉ nhận mã trang dạng chữ thường, số, gạch ngang (QA 11/10 N3): nhật ký không nhận chuỗi tuỳ ý từ trình duyệt.
  if (!/^[a-z0-9-]{1,40}$/.test(view)) return Response.json({ error: 'Thiếu trang.' }, { status: 400 });
  // Sổ lượt xem (sổ đêm bước 2, 06/12/2026): lượt mở kèm bộ lọc và thời gian tải, đổi bộ lọc, thông số bấm / nhìn. Không ghi nhật ký hoạt động.
  if (body.kind !== undefined) {
    if (!canView(user, view) && !Object.hasOwn(EXTRA, view)) return Response.json({ error: 'Trang không hợp lệ.' }, { status: 400 });
    const metrics = body.kind === 'metric' ? (Array.isArray(body.metrics) ? body.metrics.slice(0, 30) : [body.metric]) : [null];
    const labels = body.labels && typeof body.labels === 'object' && !Array.isArray(body.labels) ? (body.labels as Record<string, unknown>) : {};
    const nameOf = (m: unknown) => typeof m === 'string' && Object.hasOwn(labels, m.split('#')[0]) ? labels[m.split('#')[0]] : undefined;
    const rows = metrics.map((m) => rowFromBody(user.userId, { ...body, view, metric: m, label: nameOf(m) } as Record<string, unknown>)).filter((r) => r !== null);
    if (!rows.length) return Response.json({ error: 'Lượt xem không hợp lệ.' }, { status: 400 });
    for (const r of rows) void logView(env.DB, r);
    return Response.json({ ok: true });
  }
  const label = (Object.hasOwn(VIEW_LABELS, view) ? VIEW_LABELS[view] : Object.hasOwn(EXTRA, view) ? EXTRA[view] : null) ?? view;
  // Xuất Excel trên trình duyệt (mọi cỡ): ghi tên file + số dòng, không ghi nội dung (luật dữ liệu cá nhân, QA 11/10/2026).
  if (body.export && typeof body.export === 'object') {
    // Trình duyệt tự khai (QA M2): chỉ nhận trang có thật mà tài khoản được xem, số dòng là số nguyên hữu hạn ≤ 1.000.000.
    const known = view === 'export' || Object.hasOwn(VIEW_LABELS, view) || Object.hasOwn(EXTRA, view);
    if (!known || (view !== 'export' && !canView(user, view))) return Response.json({ error: 'Trang không hợp lệ.' }, { status: 400 });
    if (!canExportView(user, view)) return Response.json({ error: 'Nhân viên không được xuất Excel trang này.' }, { status: 403 });
    const file = typeof body.export.file === 'string' ? Array.from(body.export.file).filter((ch) => ch.charCodeAt(0) >= 32).join('').slice(0, 160) : '';
    const n = Number(body.export.rows);
    const rows = Number.isFinite(n) ? Math.min(1_000_000, Math.max(0, Math.floor(n))) : 0;
    await audit({ action: 'export.file', target: view, detail: `${label} · ${file} · ${rows} dòng (trình duyệt báo)`, userId: user.userId, email: user.email, name: user.displayName, request, status: 200 });
    return Response.json({ ok: true });
  }
  await audit({ action: 'view', target: view, detail: label, userId: user.userId, email: user.email, name: user.displayName, request, status: 200 });
  return Response.json({ ok: true });
}
