'use client';

// Khối "KPI công ty" ở trang KPI Sale, KPI CSKH (anh Vũ 29/12/2026): một số cho mỗi nhóm (bộ phận × dự án chính), người trong nhóm tự nhận;
// sếp đặt riêng ai thì số riêng thắng. Kèm nhóm của từng người và lịch sử đặt KPI. Chỉ chủ hệ thống. Cách tính: lib/kpi/kpi-ap-dung.ts.
import { useCallback, useEffect, useState } from 'react';
import { Building2, Save, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { TrangKpiCongTy } from '@/lib/kpi/kpi-cong-ty';
import type { SuaKpiCongTy } from '@/lib/kpi/kpi-ap-dung';
import { parseRate } from '@/lib/kpi/kpi-pace';
import { DU_AN, TEN_DU_AN, maCoChe, type MaCoChe } from '@/lib/luong/hoa-hong-rules';
import { apiJson } from './api-fetch';
import { moneyChange, parseMoney } from './targets-panel';
import { ChartCard, dt, ErrorBox, SkeletonTable, toast, vi } from './ui-kit';

/** Dữ liệu KPI công ty của tháng, dùng chung cho khối này và nút "Không tính KPI" trong bảng người. */
export function useKpiCongTy(month: string, bat: boolean, sauLuu: () => void) {
  const [kho, setData] = useState<TrangKpiCongTy | null>(null), [loi, setLoi] = useState<string | null>(null), [dangLuu, setDangLuu] = useState(false);
  // Đổi tháng thì bản của tháng cũ không còn hiện, chờ bản tháng mới.
  const data = kho?.thang === month ? kho : null;
  const tai = useCallback(() => (bat ? apiJson<TrangKpiCongTy>(`/api/kpi-cong-ty?month=${month}`).then((d) => { setData(d); setLoi(null); }, (e: Error) => setLoi(e.message)) : Promise.resolve()), [month, bat]);
  useEffect(() => { void tai(); }, [tai]);
  const gui = async (body: { sua: SuaKpiCongTy } | { viec: 'lui' }, xong: string) => {
    setDangLuu(true);
    try { setData(await apiJson<TrangKpiCongTy>('/api/kpi-cong-ty', 'PUT', { month, ban: data?.ban, ...body })); setLoi(null); toast(xong); sauLuu(); return true; }
    catch (e) { setLoi((e as Error).message); return false; } finally { setDangLuu(false); }
  };
  return { data, loi, dangLuu, tai, gui };
}

const O = 'field h-9 rounded-lg text-[13px]';
const mmyyyy = (m: string) => `${m.slice(5)}/${m.slice(0, 4)}`;

export function KpiCongTyPanel({ team, month, kho, khoa }: { team: 'sale' | 'cskh'; month: string; kho: ReturnType<typeof useKpiCongTy>; /** Bảng người đang có ô chưa lưu: chưa cho lưu ở đây, vì lưu xong bảng tải lại. */ khoa: boolean }) {
  const { data, loi, dangLuu, tai, gui } = kho, label = team === 'sale' ? 'Sale' : 'CSKH';
  type O = Record<string, { so?: string; chot?: string }>;
  const [oThang, setOThang] = useState<{ thang: string; o: O }>({ thang: month, o: {} });
  const nhap = oThang.thang === month ? oThang.o : {};
  const setNhap = (f: O | ((x: O) => O)) => setOThang((c) => ({ thang: month, o: typeof f === 'function' ? f(c.thang === month ? c.o : {}) : f }));
  const nhom = DU_AN.map((d) => ({ ma: maCoChe(team, d), ten: TEN_DU_AN[d], muc: data?.muc.find((m) => m.cap === null && m.boPhan === team && m.duAn === d) }));
  const nguoi = (data?.nguoi ?? []).filter((n) => n.boPhan === team), khong = new Set(data?.khong ?? []);
  const chua = nguoi.filter((n) => !n.nhom && !khong.has(n.id));
  const so = (ma: MaCoChe) => nhap[ma]?.so ?? (nhom.find((n) => n.ma === ma)?.muc?.doanhThu ? vi.format(nhom.find((n) => n.ma === ma)!.muc!.doanhThu) : '');
  const chot = (ma: MaCoChe) => nhap[ma]?.chot ?? String(nhom.find((n) => n.ma === ma)?.muc?.tiLeChot ?? '').replace('.', ',');
  const luu = async () => {
    const muc = Object.fromEntries(Object.keys(nhap).map((ma) => [ma, { doanhThu: parseMoney(so(ma as MaCoChe)), tiLeChot: parseRate(chot(ma as MaCoChe)) }]));
    if (await gui({ sua: { muc } }, `Đã lưu KPI công ty ${label} từ tháng ${mmyyyy(month)}`)) setNhap({});
  };
  const xep = (id: string, ma: string) => void gui({ sua: { tay: { [id]: (ma || null) as MaCoChe | null } } }, 'Đã đổi nhóm KPI.');
  const tat = dangLuu || khoa;
  const chon = (n: TrangKpiCongTy['nguoi'][number]) => (
    <select id={`nhom-kpi-${n.id}`} aria-label={`Nhóm KPI của ${n.ten}`} className={`${O} w-40`} disabled={tat} value={n.tay ? n.nhom ?? '' : ''} onChange={(e) => xep(n.id, e.target.value)}>
      <option value="">{n.tay ? 'Tự xếp lại' : n.nhom ? `${nhom.find((x) => x.ma === n.nhom)?.ten} (tự xếp)` : 'Chọn nhóm'}</option>
      {nhom.map((x) => <option key={x.ma} value={x.ma}>{x.ten}</option>)}
    </select>);
  return (
    <ChartCard id="kpi-cong-ty" icon={Building2} title={`KPI công ty ${label} · ${mmyyyy(month)}`} info="Ai có mốc nhận đủ lương cơ bản ở trang Lương thì KPI công ty là mốc đó; người còn lại nhận số đặt ở đây theo nhóm. Ai có KPI sếp đặt thì tính theo số riêng đó. Nhóm = dự án có doanh số lớn nhất của người đó trong tháng trước, giữ nguyên cả tháng. Tháng sau tự dùng tiếp số này cho tới khi đổi."
      subtitle="Để trống ô KPI sếp đặt thì người đó theo số ở đây"
      action={data && <div className="flex flex-wrap gap-2">
        {data.coLui && <Button size="sm" variant="outline" disabled={tat || Object.keys(nhap).length > 0} title={`Lần sửa lúc ${dt(data.coLui.luc, true)} của ${data.coLui.boi}`} onClick={() => void gui({ viec: 'lui' }, 'Đã hoàn tác lần sửa KPI công ty.')}><Undo2 size={14} />Hoàn tác</Button>}
        <Button size="sm" disabled={tat || !Object.keys(nhap).length} title={khoa ? 'Lưu hoặc hủy phần đang sửa ở bảng dưới trước' : undefined} onClick={() => void luu()}><Save size={14} />{dangLuu ? 'Đang lưu…' : 'Lưu KPI công ty'}</Button>
      </div>}>
      {loi && <ErrorBox error={loi} onRetry={() => { setNhap({}); void tai(); }} className="mb-3" />}
      {!data ? !loi && <SkeletonTable rows={2} cols={4} /> : <>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{nhom.map((n) => (
          <div key={n.ma} className="rounded-xl border border-line bg-surface p-3">
            <p className="flex items-baseline justify-between gap-2 text-sm font-semibold text-ink">{n.ten}<span className="text-xs font-normal text-ink-3">{nguoi.filter((x) => x.nhom === n.ma && !khong.has(x.id)).length} người</span></p>
            <div className="mt-2 flex items-end gap-2">
              <label htmlFor={`kct-${n.ma}`} className="grid min-w-0 flex-1 gap-1 text-xs text-ink-2">Doanh thu tháng (₫)
                <Input id={`kct-${n.ma}`} inputMode="numeric" className="num h-9 text-right" placeholder="Chưa đặt" value={so(n.ma)} onChange={(e) => { const v = moneyChange(e); setNhap((x) => ({ ...x, [n.ma]: { ...x[n.ma], so: v } })); }} /></label>
              {team === 'sale' && <label htmlFor={`kct-chot-${n.ma}`} className="grid w-20 gap-1 text-xs text-ink-2">Chốt (%)
                <Input id={`kct-chot-${n.ma}`} inputMode="decimal" className="num h-9 text-right" placeholder="–" value={chot(n.ma)} onChange={(e) => { const v = e.target.value; setNhap((x) => ({ ...x, [n.ma]: { ...x[n.ma], chot: v } })); }} /></label>}
            </div>
          </div>))}</div>
        {!!chua.length && <div className="mt-4 rounded-xl border border-line bg-surface-2 p-3">
          <p className="text-sm font-semibold text-ink">Chưa có nhóm · {chua.length} người</p>
          <p className="mt-0.5 text-xs text-ink-3">Tháng trước chưa có doanh số ở dự án nào nên web không tự xếp. Chọn nhóm để nhận KPI công ty.</p>
          <ul className="mt-2 grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2 xl:grid-cols-3">{chua.map((n) => <li key={n.id} className="flex items-center justify-between gap-2 text-sm text-ink"><span className="min-w-0 break-words">{n.ten}</span>{chon(n)}</li>)}</ul>
        </div>}
        <details className="mt-4 text-sm"><summary className="cursor-pointer font-semibold text-ink">Nhóm của từng người ({nguoi.length - chua.length})</summary>
          <p className="mt-1 text-xs text-ink-3">Nhóm chọn tay giữ cho cả các tháng sau, tới khi chọn Tự xếp lại.</p>
          <ul className="mt-2 grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2 xl:grid-cols-3">{nguoi.filter((n) => n.nhom || khong.has(n.id)).map((n) => <li key={n.id} className="flex items-center justify-between gap-2 text-ink"><span className="min-w-0 break-words">{n.ten}{n.tay && <span className="ml-1.5 text-xs text-ink-3">chọn tay</span>}</span>{khong.has(n.id) ? <span className="text-xs text-ink-3">Không tính KPI</span> : chon(n)}</li>)}</ul></details>
        <details className="mt-3 text-sm"><summary className="cursor-pointer font-semibold text-ink">Lịch sử đặt KPI</summary>
          {data.lichSu.length ? <ul className="mt-2 max-h-80 space-y-2 overflow-y-auto">{data.lichSu.map((l, i) => <li key={`${l.luc}-${i}`} className="text-ink-2"><span className="text-xs text-ink-3">{dt(l.luc, true)} · {l.boi} · KPI tháng {mmyyyy(l.thang)}</span>{l.chu.map((c, j) => <span key={j} className="block">{c}</span>)}</li>)}</ul> : <p className="mt-2 text-xs text-ink-3">Chưa có lần đổi nào từ khi có mục này.</p>}</details>
      </>}
    </ChartCard>
  );
}
