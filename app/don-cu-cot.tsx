'use client';

// Cột "Chốt đơn cũ" ở các bảng CSKH (anh Vũ 30/12/2026: "Thêm cột, giữ số cũ"). Số ở lib/reports/chot-don-cu.ts, chỉ để so với Pancake.
import { useMemo } from 'react';
import { parseStatus } from '@/lib/pancake/order-status';
import type { ChotDonCu, TraLoiDonCu } from '@/lib/reports/chot-don-cu';
import { useLocParam } from './loc-store';
import { useOrderStatus } from './status-store';
import { StaffName } from './staff-name';
import { Th, Tooltip, money, shortMoney, vi } from './ui-kit';
import { useApi } from './use-api';

export type DonCu = { d: TraLoiDonCu | null; loi: boolean };
const KHONG: ChotDonCu = { cu: { orders: 0, net: 0 }, sau: { orders: 0, net: 0 } };

/** null = không hiện cột: không phải CSKH, hoặc bảng đang lọc trạng thái, sản phẩm, nguồn đơn (Doanh thu khi đó không phải số để so với Pancake). */
export function useDonCu({ bat, start, end, posIds, hrTeam }: { bat: boolean; start: string; end: string; posIds: string[]; hrTeam?: string | null }): DonCu | null {
  const macDinh = parseStatus(useOrderStatus()).isDefault, loc = useLocParam(), hien = bat && macDinh && !loc;
  const url = useMemo(() => hien ? `/api/reports/don-cu?${new URLSearchParams({ start, end, posIds: posIds.join(','), ...(hrTeam ? { hrTeam } : {}) })}` : null, [hien, start, end, posIds, hrTeam]);
  const api = useApi<TraLoiDonCu>(url, { keep: false });
  return hien && !api.denied ? { d: api.data, loi: !!api.error && !api.data } : null;
}

export const DonCuTh = () => <Th className="n" full="Chốt đơn cũ" hint="Tạo hôm trước, kỳ này mới chốt. Pancake tính vào kỳ này.">Chốt đơn cũ</Th>;

/** Cộng nhiều người (dòng team, chi nhánh). */
export const congDonCu = (d: TraLoiDonCu | null, ids: Iterable<string>): ChotDonCu => {
  return congChotCu([...new Set(ids)].map((id) => d?.nguoi[id]));
};
export const congChotCu = (ds: (ChotDonCu | undefined)[]): ChotDonCu => {
  const t: ChotDonCu = { cu: { orders: 0, net: 0 }, sau: { orders: 0, net: 0 } };
  for (const v of ds) for (const k of ['cu', 'sau'] as const) if (v) { t[k].orders += v[k].orders; t[k].net += v[k].net; }
  return t;
};

/** net: Doanh thu cùng dòng, để rê chuột tính ra số Pancake. */
export function DonCuTd({ c, v = KHONG, net }: { c: DonCu; v?: ChotDonCu; net: number }) {
  if (!c.d) return <td className="n text-ink-4" title={c.loi ? 'Không tải được số này' : 'Đang tải'}><span>{c.loi ? '—' : '…'}</span></td>;
  const dong = (ten: string, so: string) => <span className="r"><span>{ten}</span><span className="num">{so}</span></span>;
  return (
    <td className="n">
      <Tooltip content={<><b>So với Pancake</b>{dong('Doanh thu', money(net))}{dong(`+ Chốt đơn cũ, ${vi.format(v.cu.orders)} đơn`, money(v.cu.net))}{dong(`− Tạo kỳ này, chốt sau, ${vi.format(v.sau.orders)} đơn`, money(v.sau.net))}{dong('Theo ngày xác nhận', money(net + v.cu.net - v.sau.net))}</>}>
        <button type="button" aria-label="Chốt đơn cũ" className="cursor-help text-right">{v.cu.orders ? <>{shortMoney(v.cu.net)}<span className="block text-[11px] font-normal text-ink-3">{vi.format(v.cu.orders)} đơn</span></> : <span className="text-ink-4">0</span>}</button>
      </Tooltip>
    </td>
  );
}

/** Người kỳ này chỉ có đơn cũ thì không nằm trong bảng Doanh thu: thêm dòng để cộng các dòng đúng bằng dòng Tổng.
 *  da: người đã có dòng (bảng tách theo POS thì là "pos:người"). truoc, sau: số cột giữa tên và cột này, và sau cột này. */
export function HangDonCu({ c, da, truoc, sau, chi, hang = false, tenPos }: { c: DonCu | null; da: ReadonlySet<string>; truoc: number; sau: number; chi?: readonly string[]; hang?: boolean; tenPos?: (posId: string) => string }) {
  const tat = !c?.d ? [] : tenPos ? Object.entries(c.d.pos).flatMap(([pos, m]) => Object.entries(m).map(([id, v]) => ({ khoa: `${pos}:${id}`, id, pos, v }))) : Object.entries(c.d.nguoi).map(([id, v]) => ({ khoa: id, id, pos: '', v }));
  const them = tat.filter((x) => x.v.cu.orders && !da.has(x.khoa) && (!chi?.length || chi.includes(x.id))).sort((a, b) => b.v.cu.net - a.v.cu.net);
  return them.map(({ khoa, id, pos, v }) => (
    <tr key={`cu-${khoa}`}>
      {hang && <td className="text-xs text-ink-3">chỉ có đơn cũ</td>}
      <td className="text-left font-medium text-ink"><StaffName id={id} name={c!.d!.ten[id] ?? 'Chưa rõ tên'} tenure={!hang} /></td>
      {tenPos && <td>{tenPos(pos)}</td>}
      <td colSpan={truoc} aria-label="Kỳ này chưa có đơn nào khác" />
      <DonCuTd c={c!} v={v} net={0} />
      {sau > 0 && <td colSpan={sau} aria-hidden="true" />}
    </tr>
  ));
}
