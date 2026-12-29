'use client';

// Top 1-2-3 từng bộ phận (anh Vũ 28/12/2026). Khối ở Tổng quan Sale, CSKH, MKT và ô đặt chỉ số ở Cài đặt (chỉ chủ hệ thống).
// Máy chủ quyết ai nhận bao nhiêu dòng (app/api/top): nhân viên chỉ có ba dòng đầu và dòng của mình.
import { useEffect, useMemo, useState } from 'react';
import { TOI_GIAN } from './tg/co';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Crown, Medal, Save, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BO_PHAN_TOP, CHI_SO, TEN_BO_PHAN, moTaChiSo, type BoPhanTop, type CaiDatTop, type ChiSoTop, type DongTop, type TraLoiTop } from '@/lib/reports/top-xep';
import { apiJson } from './api-fetch';
import { StaffName } from './staff-name';
import { ChartCard, EmptyState, ErrorBox, InfoTip, SegmentedControl, SkeletonTable, TableWrap, Th, dmy, money, pct, short, shortMoney, toast, vi } from './ui-kit';
import { useApi } from './use-api';

const COT: Record<ChiSoTop, (d: DongTop) => number | null> = {
  doanh_thu: (d) => d.so.doanhThu, so_don: (d) => d.so.don, gia_tri_don: (d) => d.so.giaTriDon, ti_le_chot: (d) => d.so.tiLeChot, so_ve: (d) => d.so.soVe,
};
const hien = (dept: BoPhanTop, chiSo: ChiSoTop, d: DongTop, gon = false) => {
  const v = COT[chiSo](d);
  if (v === null) return '—';
  const { donVi } = moTaChiSo(dept, chiSo);
  return donVi === 'tien' ? (gon ? shortMoney(v) : money(v)) : donVi === 'phan_tram' ? pct(v) : donVi === 'don' ? `${vi.format(v)} đơn` : vi.format(v);
};
const LY_DO = (d: DongTop, toiThieu: number) => (d.lyDo === 'chua_du_mau' ? `chưa đủ ${toiThieu} để xếp` : 'chưa có số trong kỳ');
const HUY_CHUONG = ['var(--t-orange)', 'var(--t-gray)', 'var(--t-lime)'];

export function TopBoPhan({ dept, id, start, end, posIds }: { dept: BoPhanTop; id: string; start: string; end: string; posIds: string[] }) {
  const url = useMemo(() => `/api/top?${new URLSearchParams({ boPhan: dept, start, end, posIds: posIds.join(',') })}`, [dept, start, end, posIds]);
  const api = useApi<TraLoiTop>(url), d = api.data;
  const [moBang, setMoBang] = useState(false);
  const ky = start === end ? dmy(start) : `${dmy(start)} – ${dmy(end)}`;
  const top = d?.dong.filter((r) => r.hang !== null && r.hang <= 3) ?? [];
  // Các chỉ số còn lại của ba người đầu, để biết vì sao đứng Top.
  const phu = d ? (Object.keys(CHI_SO[dept]) as ChiSoTop[]).filter((k) => k !== d.chiSo).slice(0, 2) : [];
  const minhNgoaiTop = d?.minh && (d.minh.hang === null || d.minh.hang > 3) ? d.minh : null;
  const kBang = d?.caBang ? (
        <TableWrap>
          <table className="tbl compact">
            <thead><tr><Th>Hạng</Th><Th>Người</Th>{(Object.keys(CHI_SO[dept]) as ChiSoTop[]).map((k) => <Th key={k} className="n">{moTaChiSo(dept, k).ten}</Th>)}</tr></thead>
            <tbody>{d.dong.map((r) => (
              <tr key={r.id ?? r.ten} className={r.minh ? 'bg-tint' : ''}>
                <td className="num">{r.hang ?? <span className="text-xs text-ink-3">{LY_DO(r, d.toiThieu)}</span>}</td>
                <td><StaffName id={r.id} name={r.ten} tenure={false} /></td>
                {(Object.keys(CHI_SO[dept]) as ChiSoTop[]).map((k) => <td key={k} className={`n ${k === d.chiSo ? 'font-semibold' : ''}`}>{hien(dept, k, r)}</td>)}
              </tr>
            ))}</tbody>
          </table>
        </TableWrap>
  ) : null;
  if (TOI_GIAN) {
    const xep = d?.dong.filter((r) => r.hang !== null).slice(0, 5) ?? [], lon = d && xep[0] ? COT[d.chiSo](xep[0]) || 1 : 1;
    const ngan = (r: DongTop) => { const v = d && COT[d.chiSo](r); return v !== null && d?.donVi === 'tien' ? short(v) : d ? hien(dept, d.chiSo, r, true) : ''; };
    const gonTen = (ten: string) => ten.replace(/[\s-]+(CSKH|SALE|MKT)\s*$/i, ''), chuCai = (ten: string) => gonTen(ten).replace(/\s*[-(].*$/, '').trim().split(/\s+/).slice(-2).map((x) => x[0] ?? '').join('').toUpperCase();
    const goi = (r: DongTop) => `${r.ten}. ` + phu.map((k) => `${moTaChiSo(dept, k).ten}: ${hien(dept, k, r, true)}`).join(', ');
    return (
      <section id={id} className="tg-the tg-top tg-viec thap" aria-label="Top nhân viên">
        <h2>Top nhân viên{d && <InfoTip text={`Xếp theo ${d.ten.toLowerCase()}, cả bộ phận ${TEN_BO_PHAN[dept]} trên cửa hàng đang chọn. ${d.cach}.${d.donVi === 'phan_tram' || d.chiSo === 'gia_tri_don' ? ` Dưới ${d.toiThieu} thì chưa xếp hạng.` : ''}`} />}</h2>
        {api.error && !d ? <ErrorBox error={api.error} onRetry={api.reload} /> : !d ? <SkeletonTable rows={5} cols={2} /> : !xep[0] ? <p>Chưa có số.</p> : <>
          <div className="tg-nhat" title={goi(xep[0])}><span className="tg-av">{chuCai(xep[0].ten)}<i><Crown size={11} aria-hidden="true" /></i></span>
            <span><span className="tg-ten"><StaffName id={xep[0].id} name={gonTen(xep[0].ten)} tenure={false} /></span><b className="num">{ngan(xep[0])}</b></span></div>
          <ol>{xep.slice(1).map((r) => (
            <li key={r.id ?? r.ten} title={goi(r)}><em className="num">{r.hang}</em><span className="tg-av nho">{chuCai(r.ten)}</span>
              <span className="t"><span className="tg-ten"><StaffName id={r.id} name={gonTen(r.ten)} tenure={false} /></span><span className="tg-thanh dam mong"><i style={{ width: `${Math.max(0, (COT[d.chiSo](r) ?? 0) / lon * 100)}%` }} /></span></span><b className="num">{ngan(r)}</b></li>
          ))}</ol>
          {minhNgoaiTop && !xep.some((r) => r.minh) && <p className="tg-cuoi-top"><span>{minhNgoaiTop.hang === null ? `Bạn: ${LY_DO(minhNgoaiTop, d.toiThieu)}` : `Bạn hạng ${minhNgoaiTop.hang}/${d.soNguoi}`}</span><b className="num">{hien(dept, d.chiSo, minhNgoaiTop, true)}</b></p>}
          {d.caBang && d.dong.length > xep.length && <button type="button" className="tg-cuoi-top" onClick={() => setMoBang(true)}><span>Xem cả bảng</span><b className="num">{d.soNguoi} người</b></button>}
          <Dialog open={moBang} onOpenChange={setMoBang}><DialogContent className="max-h-[85vh] overflow-auto sm:max-w-3xl"><DialogHeader><DialogTitle>Xếp hạng {TEN_BO_PHAN[dept]}, {ky}</DialogTitle></DialogHeader>{moBang && kBang}</DialogContent></Dialog>
        </>}
      </section>
    );
  }
  return (
    <ChartCard id={id} icon={Trophy} title={`Top 1-2-3 ${TEN_BO_PHAN[dept]}${d ? ` · ${d.ten}` : ''}`} subtitle={`Cả bộ phận ${TEN_BO_PHAN[dept]} trên POS đang chọn · ${ky}`}
      info={d ? `${d.cach}.${d.donVi === 'phan_tram' || d.chiSo === 'gia_tri_don' ? ` Dưới ${d.toiThieu} thì chưa xếp hạng.` : ''} Chủ hệ thống đổi chỉ số ở Cài đặt, Mục tiêu & chỉ số.` : undefined}
      loading={api.loading && !d}
      action={d?.caBang && d.dong.length > 3 ? <Button size="sm" variant="outline" onClick={() => setMoBang((v) => !v)} aria-expanded={moBang}>{moBang ? 'Thu gọn' : `Xem cả ${d.soNguoi} người`}</Button> : undefined}>
      {api.error && !d && <ErrorBox error={api.error} onRetry={api.reload} />}
      {!d && !api.error && <SkeletonTable rows={3} cols={3} />}
      {d && !top.length && <EmptyState text="Chưa ai có số để xếp hạng trong kỳ này" />}
      {d && top.length > 0 && (
        <ol className="grid gap-3 sm:grid-cols-3">
          {top.map((r) => (
            <li key={`${r.hang}-${r.ten}`} className={`flex min-w-0 items-start gap-3 rounded-xl border p-3 ${r.minh ? 'border-primary/50 bg-tint' : 'border-line bg-surface-2'}`}>
              <span className="num grid size-9 shrink-0 place-items-center rounded-full border-2 bg-surface text-base font-semibold text-ink" style={{ borderColor: HUY_CHUONG[r.hang! - 1] }}><span className="sr-only">Hạng </span>{r.hang}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold break-words text-ink"><StaffName id={r.id} name={r.ten} tenure={!!r.id} />{r.minh && <span className="ml-1 text-xs font-medium text-primary">(bạn)</span>}</span>
                <span className="num mt-0.5 block text-xl text-ink">{hien(dept, d.chiSo, r, true)}</span>
                <span className="block text-xs text-ink-3">{phu.map((k) => `${moTaChiSo(dept, k).ten}: ${hien(dept, k, r, true)}`).join(' · ')}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
      {d && minhNgoaiTop && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-primary/40 bg-tint px-3 py-2 text-sm text-ink">
          <Medal size={16} className="text-primary" aria-hidden="true" />
          <b>Bạn {minhNgoaiTop.hang === null ? LY_DO(minhNgoaiTop, d.toiThieu) : `đứng hạng ${minhNgoaiTop.hang} trên ${d.soNguoi}`}</b>
          <span>{d.ten}: {hien(dept, d.chiSo, minhNgoaiTop)}</span>
        </p>
      )}
      {moBang && kBang}
    </ChartCard>
  );
}

/** Cài đặt › Mục tiêu & chỉ số: mỗi bộ phận xếp Top theo chỉ số nào. */
export function TopCaiDatPanel({ canEdit }: { canEdit: boolean }) {
  const [cai, setCai] = useState<CaiDatTop | null>(null);
  const [daLuu, setDaLuu] = useState('');
  const [loi, setLoi] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (canEdit) void apiJson<CaiDatTop>('/api/top-cai-dat').then((r) => { setCai(r); setDaLuu(JSON.stringify(r)); }).catch((e: Error) => setLoi(e.message)); }, [canEdit]);
  if (!canEdit) return null;
  const dat = (d: BoPhanTop, v: Partial<CaiDatTop[BoPhanTop]>) => setCai((c) => c && { ...c, [d]: { ...c[d], ...v } });
  const luu = async () => {
    setBusy(true);
    try {
      const r = await apiJson<CaiDatTop>('/api/top-cai-dat', 'PUT', cai);
      setCai(r); setDaLuu(JSON.stringify(r)); setLoi(null);
      toast('Đã lưu cách xếp Top 1-2-3.');
    } catch (e) { setLoi((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <ChartCard id="top-bo-phan" icon={Trophy} title="Top 1-2-3 từng bộ phận" subtitle="Mỗi bộ phận xếp hạng theo một chỉ số. Nhân viên thấy ba người đầu và hạng của mình; Leader, Mentor, sếp thấy cả bảng."
      action={<Button size="sm" onClick={() => void luu()} disabled={busy || !cai || JSON.stringify(cai) === daLuu}><Save size={14} />{busy ? 'Đang lưu…' : 'Lưu'}</Button>}>
      {loi && <ErrorBox error={loi} />}
      {!cai && !loi && <SkeletonTable rows={3} cols={2} />}
      {cai && <ul className="divide-y divide-line">
        {BO_PHAN_TOP.map((d) => {
          const chiSo = cai[d].chiSo, canMau = chiSo === 'ti_le_chot' || chiSo === 'gia_tri_don';
          return (
            <li key={d} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <b className="w-14 text-sm text-ink">{TEN_BO_PHAN[d]}</b>
              <SegmentedControl size="sm" ariaLabel={`Xếp Top ${TEN_BO_PHAN[d]} theo`} value={chiSo} onChange={(v) => dat(d, { chiSo: v })} options={(Object.keys(CHI_SO[d]) as ChiSoTop[]).map((k) => ({ value: k, label: moTaChiSo(d, k).ten }))} />
              {canMau && <label className="flex items-center gap-2 text-sm text-ink-2">Chỉ xếp người có từ
                <Input type="number" min={1} max={1000} value={cai[d].toiThieu} onChange={(e) => dat(d, { toiThieu: Math.max(1, Math.min(1000, Math.round(Number(e.target.value)) || 1)) })} className="h-8 w-20" aria-label={`Mức tối thiểu ${TEN_BO_PHAN[d]}`} />
                {chiSo === 'gia_tri_don' ? 'đơn chốt' : d === 'mkt' ? 'số về' : 'đơn lên'}</label>}
              <span className="basis-full text-xs text-ink-3">{moTaChiSo(d, chiSo).cach}.</span>
            </li>
          );
        })}
      </ul>}
    </ChartCard>
  );
}
