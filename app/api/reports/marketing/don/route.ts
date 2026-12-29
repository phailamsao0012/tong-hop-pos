import { resolveMktLens } from '@/lib/shared/scope-filter';
import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { longOrNow } from '@/lib/ops/long-response';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE } from '@/lib/shared/report-time';
import { isChotCell, MKT_CELLS, mktCellOrders, type DonCell, type MktCell } from '@/lib/reports/mkt-cell-orders';
import { isSpKey, seesOneSide } from '@/lib/reports/mkt-cskh-chot';
import type { MarketingStage } from '@/lib/reports/marketing-report';

// Bấm ô ở Xếp hạng marketer (11/12/2026): danh sách đơn / số của ô. Cùng tham số, cùng phạm vi quyền với /api/reports/marketing
// (đường dẫn nằm dưới /api/reports/marketing nên worker áp đúng giới hạn team / POS như bảng). Tải khi bấm; kỳ dài tính nền như bảng.
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const start = p.get('start') ?? '', end = p.get('end') ?? '';
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) return Response.json({ error: 'Khoảng ngày không hợp lệ.' }, { status: 400 });
  const cell = (p.get('cell') ?? '') as DonCell;
  if (!isChotCell(cell) && !MKT_CELLS.includes(cell as MktCell)) return Response.json({ error: 'Ô không hợp lệ.' }, { status: 400 });
  const row = p.get('row') ?? 'all';
  if (row !== 'all' && !/^[mt]:[\w.:-]{1,100}$/.test(row)) return Response.json({ error: 'Dòng không hợp lệ.' }, { status: 400 });
  // Ô của khối "Đơn MKT do CSKH chốt": cần thấy đủ Sale và CSKH, như chính khối đó.
  const sp = p.get('sp') ?? '';
  if (sp && !isSpKey(sp)) return Response.json({ error: 'Sản phẩm không hợp lệ.' }, { status: 400 });
  if (isChotCell(cell) && seesOneSide(user)) return Response.json({ error: 'Tài khoản chỉ xem được một bộ phận nên không có danh sách này.' }, { status: 403 });
  // nguoi: chỉ thu hẹp thêm trong phạm vi được xem, không mở rộng.
  const nguoi = (p.get('nguoi') ?? '').split(',').filter(Boolean);
  if (nguoi.length > 300 || nguoi.some((id) => !/^[\w.:-]{1,100}$/.test(id))) return Response.json({ error: 'Danh sách marketer không hợp lệ.' }, { status: 400 });
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  const validPos = new Set<string>(POS.map((x) => x.id));
  if (requested.some((id) => !validPos.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const posIds = requested.length ? requested : POS.map((x) => x.id);
  const lens = await resolveMktLens(env.DB, p);
  if (lens instanceof Response) return lens;
  const stage = (p.get('cellStage') ?? 'confirmed') as MarketingStage;
  return longOrNow(request, user.userId, start, end, async () => {
    const body = await mktCellOrders(p, posIds, start, end, lens, cell, row, stage, sp, nguoi);
    return body ? { status: 200, body } : { status: 400, body: { error: 'Team Marketing không còn tồn tại.' } };
  });
}
