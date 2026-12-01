'use client';

// Cài đặt → Cơ chế hoa hồng (mục Lương, anh Vũ duyệt 30/11/2026): sửa bậc từng cơ chế và gán cơ chế cho từng người. Chỉ chủ hệ thống.
// Bậc thật chỉ nhập ở đây (lưu app_settings luong_co_che_v1), không ghi vào repo.
import { useState } from 'react';
import { Plus, Save, Trash2, UserCog, Wallet } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { POS } from '@/lib/shared/report-model';
import { todayVn } from '@/lib/shared/report-time';
import { BO_PHAN_CO_CHE, MA_CO_CHE, TEN_CO_CHE, TONG_CONG_THUC, type CoChe, type MaCoChe } from '@/lib/luong/hoa-hong-rules';
import type { CaiDatLuong, GanCoChe, TeamCskh } from '@/lib/luong/cai-dat';
import type { BaoCaoHoaHong } from '@/lib/luong/hoa-hong-report';
import { ChartCard, EmptyState, ErrorBox, SkeletonTable, TableWrap, toast, vi } from './ui-kit';
import { useApi } from './use-api';
import { apiJson } from './api-fetch';

type BacNhap = { tu: string; den: string; tuLoaiTru: boolean; phanTram: string; thuong: string };
type CoCheNhap = { id: MaCoChe; dung: boolean; ten: string; kpi: string; coThuViec: boolean; m1: string; m2: string; ptThuViec: string; bac: BacNhap[] };
type CaiDatTraVe = { caiDat: CaiDatLuong; gan: GanCoChe; teamCskh: TeamCskh[] };

const soChu = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));
/** Tiền gõ có dấu chấm, phẩy, khoảng trắng ("1.000.000") → số đồng; trống → null. */
const docTien = (s: string) => { const d = s.replace(/\D/g, ''); return d ? Number(d) : null; };
const docPhanTram = (s: string) => { const t = s.trim().replace(',', '.'); return t ? Number(t) : null; };
/** Mã ô nhập (cho nhãn htmlFor). */
const fid = (id: MaCoChe, f: string) => `luong-${id}-${f}`;
const BAC_TRONG: BacNhap = { tu: '', den: '', tuLoaiTru: false, phanTram: '', thuong: '' };

function sangNhap(id: MaCoChe, c: CoChe | undefined): CoCheNhap {
  return {
    id, dung: !!c, ten: c?.ten ?? TEN_CO_CHE[id], kpi: soChu(c?.kpi || null), coThuViec: !!c?.thuViec,
    m1: soChu(c?.thuViec?.[0]), m2: soChu(c?.thuViec?.[1]), ptThuViec: soChu(c?.thuViec ? c.phanTramThuViec : null),
    bac: c?.bac.map((b) => ({ tu: soChu(b.tu), den: soChu(b.den), tuLoaiTru: !!b.tuLoaiTru, phanTram: soChu(b.phanTram), thuong: soChu(b.thuong || null) })) ?? [],
  };
}
/** Bản nhập → dữ liệu gửi máy chủ (máy chủ kiểm lại và báo lỗi tiếng Việt). Ô trống bắt buộc gửi null để máy chủ báo. */
function tuNhap(c: CoCheNhap) {
  return {
    id: c.id, ten: c.ten, boPhan: BO_PHAN_CO_CHE[c.id], kpi: docTien(c.kpi) ?? 0,
    thuViec: c.coThuViec ? [docTien(c.m1), docTien(c.m2)] : null, phanTramThuViec: c.coThuViec ? docPhanTram(c.ptThuViec) : 0,
    bac: c.bac.map((b) => ({ tu: docTien(b.tu), den: docTien(b.den), tuLoaiTru: b.tuLoaiTru, phanTram: docPhanTram(b.phanTram), thuong: docTien(b.thuong) ?? 0 })),
  };
}

export function LuongSettingsPanel() {
  const { data, error, reload } = useApi<CaiDatTraVe>('/api/luong/cai-dat', { keep: false });
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <ChartCard title="Đang tải cơ chế hoa hồng"><SkeletonTable rows={4} cols={5} /></ChartCard>;
  return (
    <>
      <CoCheEditor key={data.caiDat.capNhat?.luc ?? 'moi'} caiDat={data.caiDat} teamCskh={data.teamCskh} onSaved={reload} />
      <GanEditor key={JSON.stringify(data.gan)} gan={data.gan} coChe={data.caiDat.coChe} onSaved={reload} />
    </>
  );
}

function CoCheEditor({ caiDat, teamCskh, onSaved }: { caiDat: CaiDatLuong; teamCskh: TeamCskh[]; onSaved: () => void }) {
  const [list, setList] = useState<CoCheNhap[]>(() => MA_CO_CHE.map((id) => sangNhap(id, caiDat.coChe.find((c) => c.id === id))));
  const [nhom, setNhom] = useState<string[]>(caiDat.posNhomGaMycos);
  const [nhomTeam, setNhomTeam] = useState<string[]>(caiDat.teamNhomGaMycos);
  // Mã team đã chọn mà Chia team không còn: hiện "team đã xoá" để bỏ chọn; khi lưu máy chủ cũng tự bỏ.
  const teamDaXoa = nhomTeam.filter((t) => !teamCskh.some((x) => x.id === t));
  const theoTeam = nhomTeam.some((t) => teamCskh.some((x) => x.id === t));
  const [busy, setBusy] = useState(false);
  const sua = (id: MaCoChe, patch: Partial<CoCheNhap>) => setList((l) => l.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const suaBac = (id: MaCoChe, i: number, patch: Partial<BacNhap>) => setList((l) => l.map((c) => (c.id === id ? { ...c, bac: c.bac.map((b, j) => (j === i ? { ...b, ...patch } : b)) } : c)));
  const luu = async () => {
    setBusy(true);
    try {
      await apiJson('/api/luong/cai-dat', 'PUT', { caiDat: { coChe: list.filter((c) => c.dung).map(tuNhap), posNhomGaMycos: nhom, teamNhomGaMycos: nhomTeam } });
      toast('Đã lưu cơ chế hoa hồng.');
      onSaved();
    } catch (e) { toast(e instanceof Error ? e.message : 'Chưa lưu được.', { kind: 'error' }); }
    finally { setBusy(false); }
  };
  return (
    <ChartCard icon={Wallet} title="Cơ chế hoa hồng"
      subtitle={`Hoa hồng = % của bậc đạt được × toàn bộ doanh số giao thành công. ${TONG_CONG_THUC}. Khoảng không có bậc thì 0.`}
      action={<button type="button" className="btn primary" onClick={() => void luu()} disabled={busy}><Save size={14} />Lưu cơ chế</button>}>
      <div className="space-y-4">
        {caiDat.capNhat && <p className="text-[12px] text-ink-3">Sửa lần cuối: {caiDat.capNhat.boi} · {new Date(caiDat.capNhat.luc).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[12.5px] font-semibold text-ink-2">Team nhóm Gà và Mycos (CSKH trong các team này theo cơ chế CSKH Gà và Mycos, CSKH còn lại theo CSKH Thái Nguyên):</span>
          {teamCskh.map((t) => {
            const on = nhomTeam.includes(t.id);
            return <button key={t.id} type="button" aria-pressed={on} className={`btn ${on ? 'primary' : ''}`} onClick={() => setNhomTeam((n) => (on ? n.filter((x) => x !== t.id) : [...n, t.id]))}>{t.ten}</button>;
          })}
          {teamDaXoa.map((id) => (
            <button key={id} type="button" aria-pressed className="btn" title="Team này không còn ở Cài đặt → Chia team. Bấm để bỏ chọn." onClick={() => setNhomTeam((n) => n.filter((x) => x !== id))}>Team đã xoá · bỏ chọn</button>
          ))}
          {!teamCskh.length && <span className="text-[12px] text-ink-3">Chưa có team CSKH nào ở Cài đặt → Chia team.</span>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[12.5px] font-semibold text-ink-2">POS nhóm Gà và Mycos (chỉ dùng khi chưa chọn team: CSKH có POS chính thuộc các POS này theo cơ chế CSKH Gà và Mycos){theoTeam ? ' · đang theo team, hàng này không dùng' : ''}:</span>
          {POS.map((p) => {
            const on = nhom.includes(p.id);
            return <button key={p.id} type="button" aria-pressed={on} className={`btn ${on ? 'primary' : ''}`} onClick={() => setNhom((n) => (on ? n.filter((x) => x !== p.id) : [...n, p.id]))}>{p.name}</button>;
          })}
        </div>
        {list.map((c) => (
          <section key={c.id} className="rounded-2xl border border-line p-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <Switch checked={c.dung} onCheckedChange={(v) => sua(c.id, { dung: v })} aria-label={`Dùng cơ chế ${TEN_CO_CHE[c.id]}`} />
              <b className="text-[14px] text-ink">{TEN_CO_CHE[c.id]}</b>
              <span className="text-[12px] text-ink-3">{BO_PHAN_CO_CHE[c.id] === 'sale' ? 'Sale' : 'CSKH'}{c.dung ? '' : ' · chưa dùng (không tính hoa hồng)'}</span>
            </div>
            {c.dung && (
              <div className="mt-3 space-y-3">
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="text-[12px] text-ink-2"><label htmlFor={fid(c.id, 'ten')}>Tên hiện trên bảng</label><Input id={fid(c.id, 'ten')} value={c.ten} onChange={(e) => sua(c.id, { ten: e.target.value })} /></div>
                  <div className="text-[12px] text-ink-2"><label htmlFor={fid(c.id, 'kpi')}>KPI doanh số tháng (đ)</label><Input id={fid(c.id, 'kpi')} inputMode="numeric" value={c.kpi} onChange={(e) => sua(c.id, { kpi: e.target.value })} /></div>
                  <div className="flex items-center gap-2 self-end text-[12px] text-ink-2"><Switch checked={c.coThuViec} onCheckedChange={(v) => sua(c.id, { coThuViec: v })} aria-label={`${TEN_CO_CHE[c.id]}: có mức thử việc riêng`} /><span>Có mức thử việc riêng</span></div>
                </div>
                {c.coThuViec && (
                  <div className="grid gap-2 sm:grid-cols-3">
                    <div className="text-[12px] text-ink-2"><label htmlFor={fid(c.id, 'm1')}>Mốc thử việc tháng 1 (đ)</label><Input id={fid(c.id, 'm1')} inputMode="numeric" value={c.m1} onChange={(e) => sua(c.id, { m1: e.target.value })} /></div>
                    <div className="text-[12px] text-ink-2"><label htmlFor={fid(c.id, 'm2')}>Mốc thử việc tháng 2 (đ)</label><Input id={fid(c.id, 'm2')} inputMode="numeric" value={c.m2} onChange={(e) => sua(c.id, { m2: e.target.value })} /></div>
                    <div className="text-[12px] text-ink-2"><label htmlFor={fid(c.id, 'pt')}>% hoa hồng khi đạt mốc thử việc</label><Input id={fid(c.id, 'pt')} inputMode="decimal" value={c.ptThuViec} onChange={(e) => sua(c.id, { ptThuViec: e.target.value })} /></div>
                  </div>
                )}
                <TableWrap>
                  <table className="tbl text-[12.5px]">
                    <thead><tr>
                      <th className="text-left">Bậc</th><th className="text-left">Từ (đ)</th><th className="text-left">Đúng mốc chưa tính</th>
                      <th className="text-left">Đến dưới (đ, trống = không giới hạn)</th><th className="text-left">% hoa hồng</th><th className="text-left">Thưởng doanh số (đ)</th><th className="text-left">Xoá</th>
                    </tr></thead>
                    <tbody>{c.bac.map((b, i) => (
                      <tr key={i}>
                        <td className="num text-left">{i + 1}</td>
                        <td><Input inputMode="numeric" aria-label={`Bậc ${i + 1} từ`} value={b.tu} onChange={(e) => suaBac(c.id, i, { tu: e.target.value })} /></td>
                        <td><label className="flex items-center gap-1.5 text-[12px]" title="Bật khi cơ chế ghi “trên X”: đúng X chưa vào bậc"><input type="checkbox" checked={b.tuLoaiTru} onChange={(e) => suaBac(c.id, i, { tuLoaiTru: e.target.checked })} />Trên mốc</label></td>
                        <td><Input inputMode="numeric" aria-label={`Bậc ${i + 1} đến dưới`} value={b.den} onChange={(e) => suaBac(c.id, i, { den: e.target.value })} /></td>
                        <td><Input inputMode="decimal" aria-label={`Bậc ${i + 1} phần trăm`} value={b.phanTram} onChange={(e) => suaBac(c.id, i, { phanTram: e.target.value })} /></td>
                        <td><Input inputMode="numeric" aria-label={`Bậc ${i + 1} thưởng`} value={b.thuong} onChange={(e) => suaBac(c.id, i, { thuong: e.target.value })} /></td>
                        <td><button type="button" className="btn icon" aria-label={`Xoá bậc ${i + 1}`} title="Xoá bậc" onClick={() => sua(c.id, { bac: c.bac.filter((_, j) => j !== i) })}><Trash2 size={14} /></button></td>
                      </tr>
                    ))}</tbody>
                  </table>
                </TableWrap>
                <button type="button" className="btn" onClick={() => sua(c.id, { bac: [...c.bac, BAC_TRONG] })}><Plus size={14} />Thêm bậc</button>
              </div>
            )}
          </section>
        ))}
      </div>
    </ChartCard>
  );
}

function GanEditor({ gan, coChe, onSaved }: { gan: GanCoChe; coChe: CoChe[]; onSaved: () => void }) {
  const thang = todayVn().slice(0, 7);
  const { data } = useApi<BaoCaoHoaHong>(coChe.length ? `/api/luong/hoa-hong?month=${thang}` : null, { keep: false });
  const [nhap, setNhap] = useState<Record<string, MaCoChe | ''>>(gan);
  const [busy, setBusy] = useState(false);
  const luu = async () => {
    setBusy(true);
    try {
      await apiJson('/api/luong/cai-dat', 'PUT', { gan: Object.fromEntries(Object.entries(nhap).filter(([, v]) => v)) });
      toast('Đã lưu gán cơ chế.');
      onSaved();
    } catch (e) { toast(e instanceof Error ? e.message : 'Chưa lưu được.', { kind: 'error' }); }
    finally { setBusy(false); }
  };
  const rows = data?.rows ?? [];
  return (
    <ChartCard icon={UserCog} title="Gán cơ chế từng người"
      subtitle="Mặc định theo gợi ý: Sale văn phòng Thái Nguyên → Sale Thái Nguyên, Sale khác → Sale; CSKH trong team nhóm Gà và Mycos (chưa chọn team thì theo POS chính) → CSKH Gà và Mycos, CSKH khác → CSKH Thái Nguyên. Gán tay khi gợi ý sai."
      action={<button type="button" className="btn primary" onClick={() => void luu()} disabled={busy || !rows.length}><Save size={14} />Lưu gán</button>}>
      {!coChe.length ? <EmptyState text="Lưu bậc ít nhất một cơ chế trước, rồi gán người ở đây." />
        : !data ? <SkeletonTable rows={4} cols={4} />
        : !rows.length ? <EmptyState text="Tháng này chưa có ai thuộc Sale hoặc CSKH có số trên POS." />
        : (
          <TableWrap maxHeight="32rem" sticky>
            <table className="tbl text-[12.5px]">
              <thead><tr><th className="text-left">Nhân viên</th><th className="text-left">Bộ phận</th><th className="text-left">Văn phòng</th><th className="text-left">Cơ chế</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.id}>
                  <td className="text-left font-medium">{r.ten}{r.daNghi && <span className="ml-1.5 text-[10.5px] font-normal text-ink-3">đã nghỉ</span>}</td>
                  <td className="text-left">{r.boPhan === 'sale' ? 'Sale' : 'CSKH'}</td>
                  <td className="text-left">{r.vanPhong ?? '—'}</td>
                  <td className="text-left">
                    <NativeSelect size="sm" aria-label={`Cơ chế của ${r.ten}`} value={nhap[r.id] ?? ''} onChange={(e) => { const v = e.target.value; setNhap((n) => ({ ...n, [r.id]: MA_CO_CHE.find((m) => m === v) ?? '' })); }}>
                      <NativeSelectOption value="">Theo gợi ý ({TEN_CO_CHE[r.goiY]})</NativeSelectOption>
                      {MA_CO_CHE.filter((m) => BO_PHAN_CO_CHE[m] === r.boPhan).map((m) => <NativeSelectOption key={m} value={m}>{TEN_CO_CHE[m]}</NativeSelectOption>)}
                    </NativeSelect>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </TableWrap>
        )}
      {rows.length > 0 && <p className="mt-2 text-[11.5px] text-ink-3">Danh sách là người Sale, CSKH có số tháng này trên mọi POS · {vi.format(rows.length)} người.</p>}
    </ChartCard>
  );
}
