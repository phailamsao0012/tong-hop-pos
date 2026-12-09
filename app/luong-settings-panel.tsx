'use client';

// Cài đặt → Cơ chế hoa hồng (mục Lương, anh Vũ duyệt 30/11/2026; theo dự án từ 06/12/2026): POS của từng dự án, bậc 8 cơ chế
// (4 dự án × Sale / CSKH) và gán cơ chế cho từng người. Chỉ chủ hệ thống.
// Bậc thật chỉ nhập ở đây (lưu app_settings luong_co_che_v1), không ghi vào repo.
import { useState } from 'react';
import { ChevronDown, History, Percent, Plus, Save, Trash2, Undo2, UserCog, Wallet } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { POS } from '@/lib/shared/report-model';
import { todayVn } from '@/lib/shared/report-time';
import { BO_PHAN_CO_CHE, DU_AN, DU_AN_CO_CHE, MA_CO_CHE, TEN_BO_PHAN, TEN_CO_CHE, TEN_DU_AN, TONG_CONG_THUC, type CoChe, type DuAn, type MaCoChe, type PosDuAn } from '@/lib/luong/hoa-hong-rules';
import type { GanCoChe, LuongTheoThang } from '@/lib/luong/cai-dat';
import type { TiLeRieng } from '@/lib/luong/phien-ban';
import type { BaoCaoHoaHong } from '@/lib/luong/hoa-hong-report';
import { ChartCard, EmptyState, ErrorBox, SkeletonTable, TableWrap, toast, vi } from './ui-kit';
import { useApi } from './use-api';
import { apiJson } from './api-fetch';

type BacNhap = { tu: string; den: string; tuLoaiTru: boolean; phanTram: string; thuong: string };
type CoCheNhap = { id: MaCoChe; dung: boolean; ten: string; kpi: string; coThuViec: boolean; m1: string; m2: string; ptThuViec: string; bac: BacNhap[] };
type CaiDatTraVe = LuongTheoThang;
const thangChu = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;
const lucChu = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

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

/** thang: mở từ trang Lương (09/12/2026, việc 1): sửa bản áp cho tháng đó, lưu áp từ tháng đó trở đi (tháng trước giữ, trừ khi bật
 *  "Áp cả tháng trước"), có tỉ lệ riêng từng người. Không có thang (Cài đặt): như trước, lưu là áp mọi tháng. */
export function LuongSettingsPanel({ thang = null, onSaved }: { thang?: string | null; onSaved?: () => void } = {}) {
  const { data, error, reload } = useApi<CaiDatTraVe>(`/api/luong/cai-dat${thang ? `?thang=${thang}` : ''}`, { keep: false });
  const [caThangTruoc, setCaThangTruoc] = useState(false);
  const [busy, setBusy] = useState(false);
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <ChartCard title="Đang tải cơ chế hoa hồng"><SkeletonTable rows={4} cols={5} /></ChartCard>;
  const saved = () => { reload(); onSaved?.(); };
  const pham = { thang, caThangTruoc: thang ? caThangTruoc : true };
  const veBanTruoc = async () => {
    setBusy(true);
    try { await apiJson('/api/luong/cai-dat', 'POST', { action: 've-ban-truoc', thang }); toast('Đã về bản cơ chế trước.'); saved(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Chưa quay lại được.', { kind: 'error' }); }
    finally { setBusy(false); }
  };
  const key = `${data.caiDat.capNhat?.luc ?? 'moi'}|${data.apTu ?? ''}|${data.lichSu.length}`;
  return (
    <>
      <PhamViSua thang={thang} apTu={data.apTu} caThangTruoc={caThangTruoc} onCaThangTruoc={setCaThangTruoc} lichSu={data.lichSu} coBanTruoc={data.coBanTruoc} busy={busy} onVeBanTruoc={() => void veBanTruoc()} />
      <CoCheEditor key={key} caiDat={data.caiDat} pham={pham} onSaved={saved} />
      {thang && <RiengEditor key={`r|${key}|${JSON.stringify(data.rieng)}`} thang={thang} rieng={data.rieng} pham={pham} onSaved={saved} />}
      <GanEditor key={JSON.stringify(data.gan)} gan={data.gan} coChe={data.caiDat.coChe} onSaved={saved} />
    </>
  );
}

type PhamVi = { thang: string | null; caThangTruoc: boolean };

/** Đang sửa tháng nào, áp tới đâu; lịch sử ai sửa lúc nào; Về bản trước. */
function PhamViSua({ thang, apTu, caThangTruoc, onCaThangTruoc, lichSu, coBanTruoc, busy, onVeBanTruoc }: { thang: string | null; apTu: string | null; caThangTruoc: boolean; onCaThangTruoc: (v: boolean) => void; lichSu: CaiDatTraVe['lichSu']; coBanTruoc: boolean; busy: boolean; onVeBanTruoc: () => void }) {
  const [mo, setMo] = useState(false);
  return (
    <ChartCard icon={History} title={thang ? `Đang sửa cơ chế tháng ${thangChu(thang)}` : 'Cơ chế hoa hồng áp mọi tháng'}
      subtitle={thang ? (caThangTruoc ? 'Lưu sẽ áp cho MỌI tháng, kể cả các tháng trước.' : `Lưu sẽ áp từ tháng ${thangChu(thang)} trở đi; các tháng trước giữ nguyên.`) + (apTu ? ` Tháng này đang theo bản áp từ ${thangChu(apTu)}.` : ' Tháng này đang theo bản chung.') : 'Lưu ở đây áp cho mọi tháng. Sửa theo tháng ở trang Lương → Sửa cơ chế.'}
      action={<button type="button" className="btn" disabled={busy || !coBanTruoc} onClick={onVeBanTruoc} title="Bỏ lần lưu gần nhất, quay về bản trước đó"><Undo2 size={14} />Về bản trước</button>}>
      <div className="space-y-2">
        {thang && <div className="flex items-center gap-2 text-[13px] text-ink-2"><Switch checked={caThangTruoc} onCheckedChange={onCaThangTruoc} aria-label="Áp cả tháng trước" /><span>Áp cả tháng trước</span></div>}
        {lichSu.length > 0 && <>
          <button type="button" className="text-[12.5px] text-ink-2 underline tap" onClick={() => setMo((v) => !v)} aria-expanded={mo}>Lịch sử sửa ({lichSu.length})</button>
          {mo && <ul className="m-0 list-none space-y-1 p-0 text-[12.5px] text-ink-2">{lichSu.map((l, i) => <li key={i}>{lucChu(l.luc)} · {l.boi} · {l.caThangTruoc || !l.thang ? 'áp mọi tháng' : `áp từ tháng ${thangChu(l.thang)}`}</li>)}</ul>}
        </>}
      </div>
    </ChartCard>
  );
}

/** Tỉ lệ riêng từng người (09/12/2026): % riêng thay % của bậc, thưởng doanh số của bậc giữ nguyên. Trống = theo bậc. */
function RiengEditor({ thang, rieng, pham, onSaved }: { thang: string; rieng: TiLeRieng; pham: PhamVi; onSaved: () => void }) {
  const { data } = useApi<BaoCaoHoaHong>(`/api/luong/hoa-hong?month=${thang}`, { keep: false });
  const [nhap, setNhap] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(rieng).map(([k, v]) => [k, String(v)])));
  const [busy, setBusy] = useState(false);
  const luu = async () => {
    setBusy(true);
    try {
      const out: Record<string, number | null> = {};
      for (const [k, v] of Object.entries(nhap)) out[k] = v.trim() ? docPhanTram(v) : null;
      await apiJson('/api/luong/cai-dat', 'PUT', { rieng: out, ...pham });
      toast('Đã lưu tỉ lệ riêng.');
      onSaved();
    } catch (e) { toast(e instanceof Error ? e.message : 'Chưa lưu được.', { kind: 'error' }); }
    finally { setBusy(false); }
  };
  const rows = data?.rows ?? [];
  return (
    <ChartCard icon={Percent} title="Tỉ lệ riêng từng người" subtitle="Gõ % riêng cho người cần (thay % của bậc, tính trên toàn bộ doanh số giao thành công; thưởng doanh số của bậc giữ). Để trống = theo bậc của cơ chế."
      action={<button type="button" className="btn primary" onClick={() => void luu()} disabled={busy || !rows.length}><Save size={14} />Lưu tỉ lệ riêng</button>}>
      {!data ? <SkeletonTable rows={4} cols={4} /> : !rows.length ? <EmptyState text="Tháng này chưa có ai có số." /> : (
        <TableWrap maxHeight="26rem" sticky>
          <table className="tbl text-[12.5px]">
            <thead><tr><th className="text-left">Nhân viên</th><th className="text-left">Cơ chế</th><th className="text-left">% theo bậc</th><th className="text-left">% riêng</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td className="text-left font-medium">{r.ten}{(nhap[r.id] ?? '').trim() && <span className="ml-1.5 rounded bg-tint-2 px-1 text-[10px] font-semibold text-primary">riêng</span>}</td>
                <td className="text-left">{r.coChe ? TEN_CO_CHE[r.coChe] : 'Chưa xếp dự án'}</td>
                <td className="num text-left">{!r.coChe ? '—' : r.phanTramRieng != null ? 'đang dùng % riêng' : `${vi.format(r.phanTram)}%`}</td>
                <td className="text-left"><Input className="w-24" inputMode="decimal" aria-label={`% riêng của ${r.ten}`} placeholder="theo bậc" value={nhap[r.id] ?? ''} onChange={(e) => setNhap((n) => ({ ...n, [r.id]: e.target.value }))} /></td>
              </tr>
            ))}</tbody>
          </table>
        </TableWrap>
      )}
    </ChartCard>
  );
}

/** Hàng nút chọn POS cho một dự án. POS đang ở dự án khác hiện tên dự án đó; bấm thì chuyển sang dự án này (một POS chỉ một dự án). */
function HangPos({ duAn, posDuAn, posCu, onChange }: { duAn: DuAn; posDuAn: PosDuAn; posCu: string[]; onChange: (next: PosDuAn) => void }) {
  const bam = (p: string) => {
    const on = posDuAn[duAn].includes(p);
    const next = Object.fromEntries(DU_AN.map((d) => [d, posDuAn[d].filter((x) => x !== p)])) as PosDuAn;
    if (!on) next[duAn] = [...next[duAn], p];
    onChange(next);
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <b className="w-full text-[13px] text-ink sm:w-24">{TEN_DU_AN[duAn]}</b>
      {POS.map((p) => {
        const on = posDuAn[duAn].includes(p.id), khac = DU_AN.find((d) => d !== duAn && posDuAn[d].includes(p.id));
        const cu = !on && !khac && posCu.includes(p.id);
        return (
          <button key={p.id} type="button" aria-pressed={on} className={`btn ${on ? 'primary' : ''} ${khac ? 'opacity-60' : ''}`} onClick={() => bam(p.id)}
            title={khac ? `Đang ở dự án ${TEN_DU_AN[khac]}. Bấm để chuyển sang ${TEN_DU_AN[duAn]}.` : cu ? 'POS nhóm Gà và Mycos cũ, chưa chọn dự án' : undefined}>
            {p.name}{khac ? <span className="text-[11px] text-ink-3"> · {TEN_DU_AN[khac]}</span> : cu ? <span className="text-[11px] text-warn"> · Gà/Mycos cũ</span> : null}
          </button>
        );
      })}
    </div>
  );
}

function CoCheEditor({ caiDat, pham, onSaved }: { caiDat: LuongTheoThang['caiDat']; pham: PhamVi; onSaved: () => void }) {
  const [list, setList] = useState<CoCheNhap[]>(() => MA_CO_CHE.map((id) => sangNhap(id, caiDat.coChe.find((c) => c.id === id))));
  const [posDuAn, setPosDuAn] = useState<PosDuAn>(caiDat.posDuAn);
  const [mo, setMo] = useState<Record<DuAn, boolean>>({ mycos: true, ga: false, lon: false, 'thuy-san': false });
  const [busy, setBusy] = useState(false);
  const chepTu = caiDat.chepTu;
  const banCu = Object.keys(chepTu).length > 0;
  const posTrong = POS.filter((p) => !DU_AN.some((d) => posDuAn[d].includes(p.id)));
  const cuChuaChon = caiDat.posGaMycosCu.filter((p) => posTrong.some((x) => x.id === p));
  const sua = (id: MaCoChe, patch: Partial<CoCheNhap>) => setList((l) => l.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const suaBac = (id: MaCoChe, i: number, patch: Partial<BacNhap>) => setList((l) => l.map((c) => (c.id === id ? { ...c, bac: c.bac.map((b, j) => (j === i ? { ...b, ...patch } : b)) } : c)));
  const luu = async () => {
    setBusy(true);
    try {
      await apiJson('/api/luong/cai-dat', 'PUT', { caiDat: { coChe: list.filter((c) => c.dung).map(tuNhap), posDuAn }, ...pham });
      toast('Đã lưu cơ chế hoa hồng.');
      onSaved();
    } catch (e) { toast(e instanceof Error ? e.message : 'Chưa lưu được.', { kind: 'error' }); }
    finally { setBusy(false); }
  };
  return (
    <ChartCard id="co-che-hoa-hong" icon={Wallet} title="Cơ chế hoa hồng theo dự án"
      subtitle={`Hoa hồng = % của bậc đạt được × toàn bộ doanh số giao thành công. ${TONG_CONG_THUC}. Khoảng không có bậc thì 0. Áp từ tháng 11/2026.`}
      action={<button type="button" className="btn primary" onClick={() => void luu()} disabled={busy}><Save size={14} />Lưu cơ chế</button>}>
      <div className="space-y-4">
        {caiDat.capNhat && <p className="text-[12px] text-ink-3">Sửa lần cuối: {caiDat.capNhat.boi} · {new Date(caiDat.capNhat.luc).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>}
        {banCu && <output className="notice warn">Còn {Object.keys(chepTu).length} cơ chế có bậc chép tạm từ cơ chế cũ, chưa sửa (nhãn vàng). Kiểm bậc từng dự án, chọn POS cho 4 dự án rồi bấm Lưu cơ chế. Nhãn chỉ mất khi sửa bậc hoặc KPI của chính cơ chế đó rồi Lưu.</output>}
        <section className="space-y-2 rounded-2xl border border-line p-3.5">
          <b className="block text-[13.5px] text-ink">POS của từng dự án</b>
          <p className="text-[12px] text-ink-3">Mỗi người được xếp vào dự án có doanh số giao thành công lớn nhất của họ trong tháng (cộng các POS của dự án). Một POS chỉ thuộc một dự án; bấm POS đang ở dự án khác thì chuyển sang dự án này.</p>
          {DU_AN.map((d) => <HangPos key={d} duAn={d} posDuAn={posDuAn} posCu={caiDat.posGaMycosCu} onChange={setPosDuAn} />)}
          {cuChuaChon.length > 0 && <output className="notice warn">POS nhóm Gà và Mycos cũ chưa chọn dự án: {cuChuaChon.map((p) => POS.find((x) => x.id === p)?.name ?? p).join(', ')}. Bấm vào hàng Gà hoặc Mycos cho từng POS.</output>}
          <p className="text-[12px] text-ink-3">{posTrong.length ? `Chưa thuộc dự án nào: ${posTrong.map((p) => p.name).join(', ')}. Người có POS chính ở đây vào nhóm "Chưa xếp dự án", hoa hồng chưa tính cho tới khi gán tay.` : 'Mọi POS đã thuộc một dự án.'}</p>
        </section>
        {DU_AN.map((d) => {
          const cua = list.filter((c) => DU_AN_CO_CHE[c.id] === d);
          return (
            <section key={d} className="rounded-2xl border border-line">
              <button type="button" className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-3 text-left" aria-expanded={mo[d]} onClick={() => setMo((m) => ({ ...m, [d]: !m[d] }))}>
                <ChevronDown size={15} className={`shrink-0 transition-transform ${mo[d] ? '' : '-rotate-90'}`} aria-hidden="true" />
                <b className="text-[14px] text-ink">Dự án {TEN_DU_AN[d]}</b>
                <span className="text-[12px] text-ink-3">{cua.map((c) => `${TEN_BO_PHAN[BO_PHAN_CO_CHE[c.id]]}: ${c.dung ? `${c.bac.length} bậc` : 'chưa dùng'}`).join(' · ')}</span>
              </button>
              {mo[d] && <div className="space-y-3 border-t border-line p-3.5">{cua.map((c) => <KhoiCoChe key={c.id} c={c} chepTu={chepTu[c.id]} sua={sua} suaBac={suaBac} />)}</div>}
            </section>
          );
        })}
      </div>
    </ChartCard>
  );
}

function KhoiCoChe({ c, chepTu, sua, suaBac }: { c: CoCheNhap; chepTu: string | undefined; sua: (id: MaCoChe, patch: Partial<CoCheNhap>) => void; suaBac: (id: MaCoChe, i: number, patch: Partial<BacNhap>) => void }) {
  return (
    <section className="rounded-xl border border-line p-3">
      <div className="flex flex-wrap items-center gap-3">
        <Switch checked={c.dung} onCheckedChange={(v) => sua(c.id, { dung: v })} aria-label={`Dùng cơ chế ${TEN_CO_CHE[c.id]}`} />
        <b className="text-[14px] text-ink">{TEN_CO_CHE[c.id]}</b>
        <span className="text-[12px] text-ink-3">{c.dung ? '' : 'chưa dùng (không tính hoa hồng)'}</span>
        {chepTu && <span className="rounded bg-warn-bg px-1.5 py-0.5 text-[11px] text-warn">chép từ {chepTu}, chưa sửa</span>}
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
    <ChartCard id="gan-co-che" icon={UserCog} title="Gán cơ chế từng người"
      subtitle="Mặc định theo gợi ý: bộ phận của người đó + dự án có doanh số giao thành công lớn nhất của họ trong tháng. POS chính ngoài 4 dự án thì chưa xếp, hoa hồng chưa tính. Gán tay khi gợi ý sai hoặc chưa xếp."
      action={<button type="button" className="btn primary" onClick={() => void luu()} disabled={busy || !rows.length}><Save size={14} />Lưu gán</button>}>
      {!coChe.length ? <EmptyState text="Lưu bậc ít nhất một cơ chế trước, rồi gán người ở đây." />
        : !data ? <SkeletonTable rows={4} cols={4} />
        : !rows.length ? <EmptyState text="Tháng này chưa có ai thuộc Sale hoặc CSKH có số trên POS." />
        : (
          <TableWrap maxHeight="32rem" sticky>
            <table className="tbl text-[12.5px]">
              <thead><tr><th className="text-left">Nhân viên</th><th className="text-left">Bộ phận</th><th className="text-left">Dự án gợi ý</th><th className="text-left">Cơ chế</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.id}>
                  <td className="text-left font-medium">{r.ten}{r.daNghi && <span className="ml-1.5 text-[10.5px] font-normal text-ink-3">đã nghỉ</span>}</td>
                  <td className="text-left">{r.boPhan === 'sale' ? 'Sale' : 'CSKH'}</td>
                  <td className="text-left">{r.duAnGoiY ? TEN_DU_AN[r.duAnGoiY] : <span className="text-warn">Chưa xếp dự án</span>}</td>
                  <td className="text-left">
                    <NativeSelect size="sm" aria-label={`Cơ chế của ${r.ten}`} value={nhap[r.id] ?? ''} onChange={(e) => { const v = e.target.value; setNhap((n) => ({ ...n, [r.id]: MA_CO_CHE.find((m) => m === v) ?? '' })); }}>
                      <NativeSelectOption value="">Theo gợi ý ({r.goiY ? TEN_CO_CHE[r.goiY] : 'chưa xếp dự án'})</NativeSelectOption>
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
