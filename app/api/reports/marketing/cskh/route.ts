import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { longOrNow } from '@/lib/ops/long-response';
import { mktCskhChot, ROW_RE } from '@/lib/reports/mkt-cskh-chot';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE } from '@/lib/shared/report-time';
import { resolveMktLens } from '@/lib/shared/scope-filter';

// Khối "Đơn MKT do CSKH chốt" (web và app, 28/12/2026). Cùng tham số, cùng phạm vi quyền với /api/reports/marketing (đường dẫn nằm dưới
// đó nên worker áp đúng giới hạn POS / team). row: bảng sản phẩm của cả bộ phận, một team hay một marketer.
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const start = p.get('start') ?? '', end = p.get('end') ?? '';
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) return Response.json({ error: 'Khoảng ngày không hợp lệ.' }, { status: 400 });
  const row = p.get('row') ?? 'all';
  if (!ROW_RE.test(row)) return Response.json({ error: 'Dòng không hợp lệ.' }, { status: 400 });
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  const validPos = new Set<string>(POS.map((x) => x.id));
  if (requested.some((id) => !validPos.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const posIds = requested.length ? requested : POS.map((x) => x.id);
  const lens = await resolveMktLens(env.DB, p);
  if (lens instanceof Response) return lens;
  return longOrNow(request, user.userId, start, end, async () => {
    const body = await mktCskhChot(user, p, posIds, start, end, lens, row);
    return body ? { status: 200, body } : { status: 400, body: { error: 'Team Marketing không còn tồn tại.' } };
  });
}
