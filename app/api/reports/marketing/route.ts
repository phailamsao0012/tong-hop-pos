import { resolveMktLens } from '@/lib/shared/scope-filter';
import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { longOrNow } from '@/lib/ops/long-response';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE } from '@/lib/shared/report-time';
import { marketerTheoNgay, marketingOverview } from '@/lib/reports/marketing-overview';
import { mktReadSource } from '@/lib/reports/mkt-source';
import { RANK_STAGES } from '@/lib/reports/mkt-rank';
import { CAU_QUA_DAI, kyQuaDai } from '@/lib/shared/xuat-theo-ngay';

// Tổng quan MKT (lib/reports/marketing-overview.ts).
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const start = p.get('start') ?? '', end = p.get('end') ?? '';
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) return Response.json({ error: 'Khoảng ngày không hợp lệ.' }, { status: 400 });
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  const validPos = new Set<string>(POS.map((x) => x.id));
  if (requested.some((id) => !validPos.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const posIds = requested.length ? requested : POS.map((x) => x.id);
  const checkedLens = await resolveMktLens(env.DB, p);
  if (checkedLens instanceof Response) return checkedLens;
  // ?theoNgay=1&moc=<mốc xếp hạng>: từng marketer từng ngày cho nút "Xuất theo ngày" (29/12/2026), cùng phạm vi và bộ lọc với trang.
  if (p.get('theoNgay') === '1') {
    if (kyQuaDai(start, end)) return Response.json({ error: CAU_QUA_DAI }, { status: 400 });
    return longOrNow(request, user.userId, start, end, async () => {
      const rows = await marketerTheoNgay(p, posIds, start, end, checkedLens, await mktReadSource(env.DB, env, start, end), RANK_STAGES.find((x) => x === p.get('moc')) ?? null);
      return rows ? { status: 200, body: { rows } } : { status: 400, body: { error: 'Team Marketing không còn tồn tại.' } };
    });
  }
  // Kỳ dài hơn 62 ngày: tính nền một lượt, nhớ 30 phút (lib/ops/long-job.ts); kỳ ngắn như cũ.
  return longOrNow(request, user.userId, start, end, async () => {
    const body = await marketingOverview(user, p, posIds, start, end, checkedLens);
    return body ? { status: 200, body } : { status: 400, body: { error: 'Team Marketing không còn tồn tại.' } };
  });
}
