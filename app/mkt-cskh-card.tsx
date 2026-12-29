'use client';

// Khối "Đơn MKT do CSKH chốt" (anh duyệt plan 28/12/2026 13h47): trong đơn của marketer, bao nhiêu phần trăm do CSKH chốt; theo từng marketer,
// team MKT, cả bộ phận; theo đơn, doanh thu, sản phẩm. Bấm số ra danh sách đơn (khung MktCellDialog, giữ bộ lọc của trang).
// Không theo nút Tất cả / Sale / CSKH đầu trang: tỉ lệ cần đủ hai bên.
import { useMemo, useState } from 'react';
import { Headset, X } from 'lucide-react';
import { ChartCard, EmptyState, ErrorBox, ProgressBar, SegmentedControl, TableWrap, Th, money, pct, shortMoney, vi } from './ui-kit';
import type { CellPick } from './mkt-cell-dialog';
import { SpBadge } from './sp-badge';
import { TOI_GIAN } from './tg/co';
import { HangSo } from './tg/manh';
import { useApi } from './use-api';
import { SP_BY_KH } from '@/lib/shared/san-pham-chung';
import type { ChotCell } from '@/lib/reports/mkt-cell-orders';
import type { ChotLine, MktCskhChot } from '@/lib/reports/mkt-cskh-chot';

type Tab = 'marketer' | 'team' | 'sp';
const STEP = 15;
const KEYS = ['orders', 'net', 'cskhOrders', 'cskhNet', 'saleOrders', 'saleNet', 'otherOrders', 'otherNet'] as const;
const part = (a: number, b: number) => (b > 0 ? a / b * 100 : null);
const share = (v: number | null) => (v === null ? '–' : pct(v));
const Share = ({ value }: { value: number | null }) => (
  <span className="inline-flex items-center justify-end gap-2"><ProgressBar value={value ?? 0} max={100} width={56} size="sm" className="max-sm:hidden" /><span className="num font-semibold text-ink">{share(value)}</span></span>
);
const Num = ({ children, label, onClick, off, inline }: { children: string; label: string; onClick: () => void; off?: boolean; /** Nằm giữa câu chữ: không nới vùng bấm. */ inline?: boolean }) => (
  off ? <span className="num text-ink-3">{children}</span> : <button type="button" aria-label={label} title="Bấm để xem từng đơn" className={`num underline-offset-2 hover:text-primary hover:underline ${inline ? 'font-semibold text-ink underline decoration-dotted' : 'tap'}`} onClick={onClick}>{children}</button>
);

export function MktCskhCard({ query, basis, scopeLabel, onPos, only, totalLabel, onPick }: {
  /** Tham số của /api/reports/marketing đang mở (kỳ, POS, bộ lọc). */ query: string; basis: 'created' | 'confirmed'; scopeLabel: string;
  /** Trang đang xem một người: chỉ còn bảng sản phẩm của người đó. */ only: { id: string; name: string } | null; /** Tên dòng tổng theo bộ lọc của trang. */ totalLabel: string;
  onPos: ((id: string) => boolean) | null; onPick: (pick: CellPick) => void;
}) {
  const [tabPick, setTab] = useState<Tab>('marketer');
  const [whoPick, setWho] = useState<{ row: string; name: string } | null>(null);
  const tab: Tab = only ? 'sp' : tabPick, who = only ? null : whoPick;
  const [limit, setLimit] = useState(STEP);
  const base = useMemo(() => { const p = new URLSearchParams(query); p.delete('team'); p.delete('stage'); return p.toString(); }, [query]);
  // Chỉ bảng sản phẩm theo dòng đã chọn; tổng, team, marketer không đổi.
  const { data, loading, error } = useApi<MktCskhChot>(`/api/reports/marketing/cskh?${base}${who ? `&row=${encodeURIComponent(who.row)}` : ''}`, { keep: true });
  const lines = useMemo(() => {
    if (!data) return [];
    if (tab === 'team') return data.teams;
    // Như bảng Xếp hạng marketer: người không có tài khoản trên POS đang chọn gom vào một dòng để tổng vẫn khớp.
    const inside = data.marketers.filter((m) => !onPos || onPos(m.id)), out = data.marketers.filter((m) => onPos && !onPos(m.id));
    if (!out.length) return inside;
    const s = Object.fromEntries(KEYS.map((k) => [k, out.reduce((a, m) => a + m[k], 0)])) as Pick<ChotLine, (typeof KEYS)[number]>;
    return [...inside, { ...s, row: '', id: '__out', name: 'Người ngoài POS này', teamName: `${vi.format(out.length)} marketer không có tài khoản trên POS đang chọn`,
      cskhOrderRate: s.orders ? s.cskhOrders / s.orders * 100 : null, cskhNetRate: s.net > 0 ? s.cskhNet / s.net * 100 : null }];
  }, [data, tab, onPos]);
  if (data?.limited) return null;
  const t = data?.total ? { ...data.total, name: totalLabel } : data?.total;
  const open = (l: ChotLine, cell: ChotCell) => onPick({ row: l.row, name: l.name, cell, values: { chot: l.orders, chotCskh: l.cskhOrders, chotSale: l.saleOrders, ...(l.otherOrders ? { chotKhac: l.otherOrders } : {}) } });
  const cells = (l: ChotLine) => <>
    <td className="n"><Num off={!l.row} label={`Đơn MKT đã chốt của ${l.name}`} onClick={() => open(l, 'chot')}>{vi.format(l.orders)}</Num></td>
    <td className="n"><Num off={!l.row || !l.cskhOrders} label={`Đơn do CSKH chốt của ${l.name}`} onClick={() => open(l, 'chotCskh')}>{vi.format(l.cskhOrders)}</Num></td>
    <td className="n"><Share value={l.cskhOrderRate} /></td>
    <td className="n" title={money(l.net)}><Num off={!l.row} label={`Doanh thu đơn MKT đã chốt của ${l.name}`} onClick={() => open(l, 'chot')}>{shortMoney(l.net)}</Num></td>
    <td className="n" title={money(l.cskhNet)}><Num off={!l.row || !l.cskhOrders} label={`Doanh thu do CSKH chốt của ${l.name}`} onClick={() => open(l, 'chotCskh')}>{shortMoney(l.cskhNet)}</Num></td>
    <td className="n"><Share value={l.cskhNetRate} /></td>
  </>;
  const sp = (key: string, name: string, orders: number, cskh: number, cell: ChotCell) => onPick({ row: who?.row ?? 'all', name: `${name} · ${who?.name ?? totalLabel}`, cell, sp: key, values: { chot: orders, chotCskh: cskh } });
  const count = tab === 'sp' ? data?.products.length ?? 0 : lines.length;
  return (
    <ChartCard id="mkt-cskh-chot" icon={Headset} title="Đơn MKT do CSKH chốt" subtitle={TOI_GIAN ? `${basis === 'created' ? 'Theo ngày tạo đơn' : 'Theo ngày xác nhận lần đầu'}, ${totalLabel}, ${scopeLabel}. Không đổi theo nút Sale, CSKH` : undefined} info={data ? Object.entries(data.definitions).map(([k, v]) => `${k}: ${v}`).join('\n') : undefined}
      loading={loading && !data}
      action={only ? undefined : <SegmentedControl<Tab> size="sm" ariaLabel="Xem tỉ lệ theo" value={tab} onChange={(v) => { setTab(v); setLimit(STEP); if (v !== 'sp') setWho(null); }}
        options={[{ value: 'marketer', label: 'Từng marketer' }, { value: 'team', label: 'Từng team' }, { value: 'sp', label: 'Sản phẩm' }]} />}>
      {error && !data ? <ErrorBox error={error} /> : !data || !t ? null : !t.orders ? <EmptyState text="Không có đơn MKT đã chốt trong phạm vi đang chọn." /> : <div className="flex flex-col gap-3">
        {TOI_GIAN ? <HangSo ds={[
          { ten: 'Trên số đơn', so: share(t.cskhOrderRate), phu: `${vi.format(t.cskhOrders)} / ${vi.format(t.orders)}`, onClick: () => open(t, 'chotCskh'), goi: `CSKH chốt ${vi.format(t.cskhOrders)} trên ${vi.format(t.orders)} đơn có Marketer đã chốt.` },
          { ten: 'Trên doanh thu', so: share(t.cskhNetRate), phu: `${shortMoney(t.cskhNet)} / ${shortMoney(t.net)}`, onClick: () => open(t, 'chot'), goi: `CSKH chốt ${money(t.cskhNet)} trên ${money(t.net)}.` },
          { ten: 'Sale chốt', so: vi.format(t.saleOrders), phu: shortMoney(t.saleNet), onClick: () => open(t, 'chotSale'), goi: 'Số đơn và doanh thu do Sale chốt.' },
          ...(t.otherOrders > 0 ? [{ ten: 'Người khác chốt', so: vi.format(t.otherOrders), phu: shortMoney(t.otherNet), onClick: () => open(t, 'chotKhac'), goi: 'Người bán không thuộc Sale lẫn CSKH.' }] : []),
        ]} /> : <>
        <p className="text-xs text-ink-3">Trong đơn MKT đã chốt, bao nhiêu do CSKH chốt · {basis === 'created' ? 'theo ngày tạo đơn' : 'theo ngày xác nhận lần đầu'} · {totalLabel} · {scopeLabel}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {([['Theo số đơn', t.cskhOrderRate, vi.format(t.cskhOrders), vi.format(t.orders), 'đơn MKT đã chốt'], ['Theo doanh thu', t.cskhNetRate, shortMoney(t.cskhNet), shortMoney(t.net), 'của đơn MKT đã chốt']] as const).map(([label, rate, part, whole, unit]) => (
            <div key={label} className="rounded-xl border border-line bg-surface-2 p-4">
              <div className="text-xs font-medium text-ink-3">{label}, CSKH chốt</div>
              <div className="num mt-1 text-2xl text-ink">{share(rate)}</div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true"><i className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, rate ?? 0))}%` }} /></div>
              <div className="mt-2 text-xs text-ink-2"><Num inline off={!t.cskhOrders} label={`${label}: đơn do CSKH chốt`} onClick={() => open(t, 'chotCskh')}>{part}</Num> trên <Num inline label={`${label}: mọi đơn MKT đã chốt`} onClick={() => open(t, 'chot')}>{whole}</Num> {unit}</div>
            </div>
          ))}
        </div>
        <p className="text-xs text-ink-3">Còn lại: Sale chốt <Num inline off={!t.saleOrders} label="Đơn MKT do Sale chốt" onClick={() => open(t, 'chotSale')}>{`${vi.format(t.saleOrders)} đơn`}</Num> · {shortMoney(t.saleNet)}
          {t.otherOrders > 0 && <>; người bán khác (không thuộc Sale lẫn CSKH) <Num inline label="Đơn MKT do người bán khác chốt" onClick={() => open(t, 'chotKhac')}>{`${vi.format(t.otherOrders)} đơn`}</Num> · {shortMoney(t.otherNet)}</>}. Không đổi theo nút Sale / CSKH đầu trang.</p>
        </>}
        {tab === 'sp' ? <>
          {who && <button type="button" onClick={() => setWho(null)} className="tap inline-flex w-fit items-center gap-1.5 rounded-full border border-line px-3 py-1 text-xs font-semibold text-ink-2 hover:bg-surface-2">Sản phẩm của {who.name}<X size={12} aria-label="Bỏ, xem lại mọi người đang lọc" /></button>}
          {data.products.length ? <TableWrap><table className="tbl compact"><thead><tr><Th>Sản phẩm</Th><Th className="n" hint="Đơn MKT đã chốt có sản phẩm này. Đơn nhiều sản phẩm được đếm ở từng sản phẩm.">Số đơn</Th><Th className="n">CSKH chốt</Th><Th className="n">% đơn</Th><Th className="n">SL bán</Th><Th className="n">SL qua CSKH</Th><Th className="n" hint="Số lượng ở đơn CSKH chốt ÷ mọi số lượng bán của sản phẩm.">% SL</Th><Th className="n" hint="Thành tiền các dòng sản phẩm này, chưa trừ giảm giá cả đơn.">Tiền hàng</Th><Th className="n">Qua CSKH</Th><Th className="n" hint="Tiền hàng ở đơn CSKH chốt ÷ mọi tiền hàng của sản phẩm.">% tiền</Th></tr></thead>
            <tbody>{data.products.slice(0, limit).map((r) => <tr key={r.key}>
              <td className="font-medium"><span className="inline-flex items-center gap-1.5">{SP_BY_KH[r.key] && <SpBadge kh={r.key} />}{r.name}</span></td>
              <td className="n"><Num label={`Đơn MKT có ${r.name}`} onClick={() => sp(r.key, r.name, r.orders, r.cskhOrders, 'chot')}>{vi.format(r.orders)}</Num></td>
              <td className="n"><Num off={!r.cskhOrders} label={`Đơn CSKH chốt có ${r.name}`} onClick={() => sp(r.key, r.name, r.orders, r.cskhOrders, 'chotCskh')}>{vi.format(r.cskhOrders)}</Num></td>
              <td className="n"><Share value={r.cskhOrderRate} /></td>
              <td className="n">{vi.format(r.quantity)}</td><td className="n">{vi.format(r.cskhQuantity)}</td><td className="n"><Share value={part(r.cskhQuantity, r.quantity)} /></td>
              <td className="n" title={money(r.lineTotal)}>{shortMoney(r.lineTotal)}</td><td className="n" title={money(r.cskhLineTotal)}>{shortMoney(r.cskhLineTotal)}</td><td className="n"><Share value={part(r.cskhLineTotal, r.lineTotal)} /></td>
            </tr>)}</tbody></table></TableWrap> : <EmptyState text="Không có sản phẩm bán trong phạm vi này." />}
          {data.gifts && <p className="text-xs text-ink-3">{data.gifts.name} để riêng, không tính tiền: <Num inline label="Đơn MKT có quà tặng, phụ kiện" onClick={() => sp('qua', data.gifts!.name, data.gifts!.orders, data.gifts!.cskhOrders, 'chot')}>{`${vi.format(data.gifts.orders)} đơn`}</Num>, trong đó CSKH chốt {vi.format(data.gifts.cskhOrders)} ({share(data.gifts.cskhOrderRate)}).</p>}
        </> : <TableWrap stickyFirst><table className="tbl compact">
          <thead><tr><Th>{tab === 'team' ? 'Team MKT' : 'Marketer'}</Th><Th className="n" hint="Đơn có Marketer, đã xác nhận lần đầu, kể cả hủy / hoàn sau đó.">Đơn MKT chốt</Th><Th className="n" hint="Trong đó người bán thuộc CSKH.">CSKH chốt</Th><Th className="n">% đơn</Th><Th className="n">Doanh thu MKT</Th><Th className="n">Qua CSKH</Th><Th className="n">% doanh thu</Th></tr></thead>
          <tbody>{lines.slice(0, limit).map((l) => <tr key={l.id}>
            <td className="max-w-56 whitespace-normal">{l.row ? <button type="button" className="tap text-left font-medium underline-offset-2 hover:text-primary hover:underline" title="Xem sản phẩm" onClick={() => { setWho({ row: l.row, name: l.name }); setTab('sp'); setLimit(STEP); }}>{l.name}</button> : <span className="italic">{l.name}</span>}{l.teamName && <span className="block text-[11px] text-ink-3">{l.teamName}</span>}</td>
            {cells(l)}
          </tr>)}</tbody>
          <tfoot><tr><td>{totalLabel}</td>{cells(t)}</tr></tfoot>
        </table></TableWrap>}
        {limit < count && <button type="button" onClick={() => setLimit((n) => n + STEP)} className="tap w-fit text-[12.5px] font-semibold text-primary underline decoration-dotted underline-offset-2">Xem thêm {Math.min(STEP, count - limit)} · còn {vi.format(count - limit)}</button>}
      </div>}
    </ChartCard>
  );
}
