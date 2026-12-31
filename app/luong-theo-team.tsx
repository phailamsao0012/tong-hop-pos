'use client';

// Tab "Mức theo team" của mục Lương (anh Vũ duyệt mẫu 30/12/2026): đặt lương cơ bản và mốc doanh số cho một hay nhiều team một lần.
import { useState } from 'react';
import { officeLabel } from '@/lib/teams/web-teams';
import type { BaoCaoHoaHong, TeamLuong } from '@/lib/luong/hoa-hong-report';
import { sanCua, type SuaLuong } from '@/lib/luong/muc-luong';
import { chuTien, chuTrieu } from '@/lib/luong/nhap-moc';
import { KhungMoc, type NoiDat } from './luong-khung-moc';
import { EmptyState, vi } from './ui-kit';

const VP: Record<string, string> = { 'Hà Nội': 'HN', 'Thái Nguyên': 'TN' };
const phuTeam = (t: TeamLuong) => [officeLabel(t.vanPhong).split(' · ').map((o) => VP[o] ?? o).join(', '), `${vi.format(t.nguoi)} người`].filter(Boolean).join(' · ');
const pt = (n: number) => `${n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })}%`;
/** Lương cơ bản đang áp cho team; null = mỗi người trong team một khác. */
const coBanTeam = (t: TeamLuong) => t.muc?.luongCoBan ?? (t.chung && t.chung[0] === t.chung[1] ? t.chung[0] : null);
const giong = <T,>(l: T[]): T | null => (l.every((x) => JSON.stringify(x) === JSON.stringify(l[0])) ? l[0] ?? null : null);

export function MucTheoTeam({ data, khoa, onSua }: { data: BaoCaoHoaHong; khoa: boolean; onSua: (s: SuaLuong) => void }) {
  const [chon, setChon] = useState<string[]>([]), [mo, setMo] = useState<string[] | null>(null);
  const ds = data.teams, dangChon = chon.filter((id) => ds.some((t) => t.id === id)), dat = (ids: string[], d: Extract<SuaLuong, { loai: 'team' }>['dat']) => onSua({ loai: 'team', ids, dat: d, ten: {} });
  const l = ds.filter((t) => mo?.includes(t.id)), nhieu = l.length > 1;
  const noi: NoiDat | null = l.length ? {
    ten: nhieu ? `${l.length} team` : l[0].ten, phu: nhieu ? `${l.map((t) => t.ten).join(', ')} · ${vi.format(l.reduce((s, t) => s + t.nguoi, 0))} người` : phuTeam(l[0]),
    coBan: giong(l.map((t) => t.muc?.luongCoBan ?? null)), kpi: giong(l.map((t) => t.muc?.kpiLuong ?? null)), dangAp: giong(l.map(coBanTeam)),
    goi: nhieu ? 'Giữ từng team' : coBanTeam(l[0]) !== null ? chuTien(coBanTeam(l[0])!) : 'Theo mức chung', nhieu: nhieu ? l.length : undefined,
  } : null;
  if (!ds.length && !data.teamMat.length) return <section className="tg-the card p-4"><EmptyState text="Chưa chia team Sale, CSKH" /></section>;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <output className="text-[13px] text-ink-3">{dangChon.length ? `Đã chọn ${vi.format(dangChon.length)} team` : 'Chưa chọn team'}</output>
        {!khoa && <button type="button" className="btn primary" disabled={!dangChon.length} onClick={() => setMo(dangChon)}>Đặt cho các team đã chọn</button>}
      </div>
      <section className="tg-the card luong-team" aria-label="Mức theo team">
        <div className="luong-team-dong dau"><span /><span>Team</span><span>Lương cơ bản</span><span>Đủ lương từ</span><span>Dưới mốc</span><span /></div>
        {ds.map((t) => {
          const k = t.muc?.kpiLuong, moc = k?.xet === 'tien' ? [...k.moc].reverse() : null, cb = coBanTeam(t);
          return (
            <div key={t.id} className="luong-team-dong">
              <input type="checkbox" disabled={khoa} aria-label={`Chọn ${t.ten}`} checked={dangChon.includes(t.id)} onChange={(e) => setChon(e.target.checked ? [...dangChon, t.id] : dangChon.filter((x) => x !== t.id))} />
              <span><b>{t.ten}</b><small>{phuTeam(t)}</small></span>
              <span className="num" data-n="Lương cơ bản">{cb !== null ? `${chuTien(cb)}đ` : t.chung ? `${chuTien(t.chung[0])} đến ${chuTien(t.chung[1])}đ` : '–'}</span>
              <span className="num" data-n="Đủ lương từ">{moc ? `${chuTrieu(moc[0].tu)} triệu` : k?.xet === 'khong' ? 'Luôn nhận đủ' : 'Theo mức chung'}</span>
              <span className="num" data-n="Dưới mốc">{sanCua(k) ? <>Theo tỷ lệ đạt{k?.toiThieu && <small>tối thiểu {chuTien(k.toiThieu)}đ</small>}</> : moc && moc.length > 1 ? moc.slice(1).map((m) => (m.tien === undefined ? pt(m.nhan) : `${chuTrieu(m.tien)} triệu`)).join(' / ') : '–'}</span>
              <span className="nut">{!khoa && <button type="button" className="btn" aria-label={`Sửa ${t.ten}`} onClick={() => setMo([t.id])}>Sửa</button>}</span>
            </div>
          );
        })}
        {data.teamMat.map((t) => (
          <div key={t.id} className="luong-team-dong mat"><span /><span><b>{t.ten}</b><small className="text-warn">Team đã xoá, không áp cho ai</small></span><span /><span /><span />
            <span className="nut">{!khoa && <button type="button" className="btn" aria-label={`Bỏ mức của ${t.ten}`} onClick={() => dat([t.id], { luongCoBan: null, kpi: null })}>Bỏ</button>}</span></div>
        ))}
      </section>
      <p className="mx-0.5 mt-3 text-[12px] text-ink-3">Mốc tính theo doanh số của từng người trong team.</p>
      {noi && mo && <KhungMoc key={mo.join()} noi={noi} onDong={() => setMo(null)} onLuu={(d) => { dat(mo, d); setChon([]); }}
        veChung={l.some((t) => t.muc?.luongCoBan !== undefined || t.muc?.kpiLuong) ? () => { dat(mo, { luongCoBan: null, kpi: null }); setChon([]); } : undefined} />}
    </div>
  );
}
