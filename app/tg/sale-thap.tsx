'use client';

// Khung chi tiết một Sale chốt thấp, mở từ "Cần xem" (anh Vũ 30/12/2026: "chốt thấp ca nào, cho team nào … ấn vào nó phải thể hiện chi tiết").
// Số từ /api/reports/sale-nguon?tach=1: đơn tạo trong kỳ, đã chốt chia số nhận, cùng mẫu với tỷ lệ chốt mặc định của web.
import { useRef } from 'react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import type { ChiTietDong, SaleChiTiet } from '@/lib/reports/sale-nguon';
import { POS } from '@/lib/shared/report-model';
import { ProfileLink } from '../staff-profile-link';
import { ErrorBox, InfoTip, SkeletonTable, pct, vi } from '../ui-kit';
import { useApi } from '../use-api';
import { thapXa } from './so-tong-quan';

/** Ít số hơn mức này thì không tô màu, vì vài đơn đã làm tỷ lệ nhảy mạnh. */
const IT = 5;
const tenPos = new Map<string, string>(POS.map((p) => [p.id, p.name]));

function Khoi({ ten, ds, moc }: { ten: string; ds: ChiTietDong[]; moc: number }) {
  const mau = (r: ChiTietDong) => r.base < IT || r.rate >= moc ? '' : thapXa(r.rate, moc) ? 'do' : 'cam';
  return <section className="tg-tach"><h3>{ten}</h3>{ds.length ? ds.map((r) => (
    <div key={r.ten} className={mau(r)}><span>{r.ten}</span><small className="num">{vi.format(r.closed)}/{vi.format(r.base)}</small><b className="num">{pct(r.rate, 0)}</b>
      <span className="tg-tach-t"><i style={{ width: `${Math.min(100, r.rate)}%` }} /><u style={{ left: `${moc}%` }} /></span></div>)) : <p>Chưa có số.</p>}</section>;
}

export function SaleThap({ nguoi, q, moc, ky, onClose, onNavigate }: { nguoi: { id: string; name: string } | null; /** posIds, start, end đang chọn. */ q: string; moc: number; ky: string; onClose: () => void; onNavigate: (view: string) => void }) {
  const { data, error, reload } = useApi<SaleChiTiet>(nguoi ? `/api/reports/sale-nguon?${q}&tach=1&sellerId=${encodeURIComponent(nguoi.id)}` : null, { keep: false });
  const dau = useRef<HTMLHeadingElement>(null); // không để dấu "i" nhận tiêu điểm rồi tự bật chữ che bảng
  return (
    <Sheet open={!!nguoi} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent initialFocus={dau} className="overflow-y-auto sm:max-w-[440px]">
        <SheetHeader><SheetTitle ref={dau} tabIndex={-1} className="outline-none">{nguoi?.name}</SheetTitle><SheetDescription>Tỷ lệ chốt, {ky}<InfoTip className="ml-1 inline-grid align-middle" text={`Đơn tạo trong kỳ giao cho người này: đơn đã chốt chia số nhận. Ca theo giờ tạo đơn. Mốc ${moc}% lấy ở trang Cảnh báo. Dòng dưới ${IT} số không tô màu.`} /></SheetDescription></SheetHeader>
        {error ? <ErrorBox error={error} onRetry={reload} /> : !data ? <SkeletonTable rows={8} /> : <div className="tg-tach-v">
          <dl><div className={data.rate >= moc ? '' : thapXa(data.rate, moc) ? 'do' : 'cam'}><dt>Tỷ lệ chốt</dt><dd className="num">{pct(data.rate)}</dd></div><div><dt>Mốc</dt><dd className="num">{moc}%</dd></div><div><dt>Số nhận</dt><dd className="num">{vi.format(data.base)}</dd></div><div><dt>Đơn chốt</dt><dd className="num">{vi.format(data.closed)}</dd></div></dl>
          <Khoi ten="Theo ca" ds={data.ca} moc={moc} />
          <Khoi ten="Theo team Marketing" ds={data.nguon} moc={moc} />
          <Khoi ten="Theo cửa hàng" ds={data.pos.map((r) => ({ ...r, ten: tenPos.get(r.posId) ?? r.posId }))} moc={moc} />
          <footer>{nguoi && <ProfileLink id={nguoi.id} name={nguoi.name} className="btn">Hồ sơ</ProfileLink>}<button type="button" className="btn" onClick={() => { onClose(); onNavigate('compare'); }}>So sánh nhân viên</button></footer>
        </div>}
      </SheetContent>
    </Sheet>
  );
}
