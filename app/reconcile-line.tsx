'use client';

// Đối chiếu hai đường tính "Đơn chốt / Doanh thu" (yêu cầu 22/09/2026): bảng tổng hợp theo ngày (stats_daily) so với đếm lại thẳng
// từ đơn gốc. Sổ đêm (06/12/2026): việc đếm lại chạy mỗi đêm (lib/reports/so-dem-doi-chieu.ts) thay vì mỗi lần mở trang; dòng này
// hiện kết quả lần chạy gần nhất kèm giờ chạy. Lệch là hiện cảnh báo vàng thay vì im lặng.
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { TOI_GIAN } from './tg/co';
import { VaoKhe } from './tg/khe';
import { Tooltip, money, posName, vi } from './ui-kit';

export type NightCheck = {
  at: string; from: string; to: string; ok: boolean; days: number;
  raw: { orders: number; net: number }; stats: { orders: number; net: number };
  lech: { posId: string; day: string; raw: { orders: number; net: number }; stats: { orders: number; net: number } }[];
  /** Số khách tuần / tháng đang chạy tính sẵn so với đếm đơn gốc (sổ đêm 06/12/2026); null = chưa dựng. */
  khach?: { ok: boolean; off?: string; checked: string[]; lech: { kind: string; scope: string; posId: string; so: [number, number]; goc: [number, number] }[] } | null;
};
/** Một câu về số khách kỳ đang chạy, hoặc null khi chưa có gì để nói. */
function khachText(k: NightCheck['khach']) {
  if (!k) return null;
  if (k.off) return 'Số khách tuần / tháng đang chạy: đếm thẳng đơn gốc (đường tính sẵn đã tắt sau khi đối chiếu lệch).';
  if (!k.checked.length) return null;
  if (k.ok) return 'Số khách tuần / tháng đang chạy khớp đơn gốc.';
  const l = k.lech[0];
  return `Số khách lệch đơn gốc ở ${k.lech.length} ô (${posName(l.posId)}: tính sẵn ${l.so[0]} khách, đơn gốc ${l.goc[0]}).`;
}

const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** Giờ chạy theo giờ VN, dạng 03:05 06/12. */
export function ranAt(iso: string) {
  const v = new Date(new Date(iso).getTime() + 7 * 3600000).toISOString();
  return `${v.slice(11, 16)} ${dm(v.slice(0, 10))}`;
}

export function ReconcileLine({ check, className = '', goc = false }: { check: NightCheck | null | undefined; className?: string; /** Câu đầy đủ (giao diện tối giản để trong khung rê chuột). */ goc?: boolean }) {
  if (check === undefined) return null;
  // Giao diện tối giản: một viên nhỏ cạnh trạng thái đồng bộ, câu đầy đủ hiện khi rê chuột.
  if (TOI_GIAN && !goc) {
    const tot = !!check?.ok && check.khach?.ok !== false;
    return <VaoKhe ten="cuoi"><Tooltip content={<ReconcileLine check={check} goc />}><button type="button" className={`tg-vien-nho ${!check ? '' : tot ? 'ok' : 'xau'}`}>{!check ? 'Chưa đối chiếu' : tot ? `Khớp ${ranAt(check.at).slice(0, 5)}` : `Lệch ${vi.format(check.lech.length + (check.khach?.lech.length ?? 0))} chỗ`}</button></Tooltip></VaoKhe>;
  }
  const muted = `flex items-start gap-1.5 text-[11.5px] leading-relaxed text-ink-3 ${className}`;
  if (!check) return <p className={muted} aria-live="polite"><span>Đối chiếu đêm với đơn gốc chưa chạy lần nào.</span></p>;
  const range = `${dm(check.from)}–${dm(check.to)}`;
  const khach = khachText(check.khach);
  if (check.ok && check.khach?.ok !== false) {
    return (
      <p className={muted} aria-live="polite">
        <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-good" aria-hidden="true" />
        <span>Đối chiếu đêm {ranAt(check.at)}: đơn chốt {range}, mọi POS, đếm lại từ đơn gốc khớp bảng tổng hợp (<b className="num">{vi.format(check.raw.orders)}</b> đơn · <span className="num">{money(check.raw.net)}</span>).{khach ? ` ${khach}` : ''}</span>
      </p>
    );
  }
  return (
    <p className={`notice warn ${className}`} role="alert">
      <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span><b>Đối chiếu đêm {ranAt(check.at)} thấy lệch</b>{check.ok ? '.' : <> ở {vi.format(check.lech.length)} ngày POS (đơn chốt {range}):{' '}</>}
        {check.lech.slice(0, 3).map((l, i) => (
          <span key={`${l.posId}${l.day}`}>{i ? '; ' : ''}{posName(l.posId)} {dm(l.day)}: đơn gốc <span className="num">{vi.format(l.raw.orders)}</span> đơn · {money(l.raw.net)}, bảng tổng hợp <span className="num">{vi.format(l.stats.orders)}</span> đơn · {money(l.stats.net)}</span>
        ))}
        {check.lech.length > 3 ? '; …' : ''}{check.ok ? '' : '. Số trên trang đọc bảng tổng hợp.'}{khach ? ` ${khach}` : ''} Nếu đêm sau vẫn lệch, báo người quản trị.</span>
    </p>
  );
}
