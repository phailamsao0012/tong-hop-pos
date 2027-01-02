'use client';

// Trang Voucher: phần Điện tử ở app/voucher-dien-tu.tsx, ở đây là voucher giấy tặng quà (anh Vũ duyệt 24/12/2026, plan docs/plans/2026-12-24-voucher-giay). Ba phần: Quản lý (còn bao nhiêu tờ, việc cần xem,
// khách nên gọi), Phát cho khách (lúc gói hàng), Đổi quà (cách ghi đơn, kiểm mã). Ô nhập mã ở đầu trang kiểm mã gõ tay, nút bên cạnh mở camera (app/quet-ma.tsx).
// Mọi số tính ở máy chủ theo quyền người xem (lib/voucher/so-lieu.ts); trang chỉ hiện và gửi nút bấm.
import { TOI_GIAN } from './tg/co';
import { DsThanh, ONho, The, TheLon, type DongXep } from './tg/manh';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { AlertTriangle, CalendarClock, ChevronDown, Copy, ExternalLink, Link2, Pencil, PhoneCall, RotateCw, ScanLine, Ticket, Undo2, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { DonXem, GuiQuyet, NenGoi, ToXem, TrangVoucher, ViecXem } from '@/lib/voucher/so-lieu';
import type { KetQuaKiem, KetQuaPhat } from '@/lib/voucher/thao-tac';
import type { KetQuaDinh } from '@/lib/voucher/thao-tac-dinh';
import type { TinhTrang, Tong } from '@/lib/voucher/trang-thai';
import { duGo, laSoDon, mucGo, tachMa } from '@/lib/voucher/vung-quet';
import { apiJson } from './api-fetch';
import { QuetVoucher } from './quet-ma';
import { CountUp, EmptyState, ErrorBox, PageHeader, SkeletonKpis, StatusChip, dmy, scrollToEl, short, toast, vi, type Tone } from './ui-kit';
import { useApi } from './use-api';
import { useMediaQuery } from './use-media';
import { coDienTu, DienTu, NutTao, useDienTu } from './voucher-dien-tu';
import { DaDinh, kiemMaApi, LichSu, SauKiem } from './voucher-dinh';
import { ChonPos, KHOI, KetQua, O_NHAP, cauLoi, chep, keu, useHangPhat, type HangPhat, type KetGoi } from './voucher-chung';

const ngayDu = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const phanTram = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const chuan = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toUpperCase().replace(/[^A-Z0-9]/g, '');
const TT: Record<TinhTrang, { ten: string; mau: Tone }> = {
  chua: { ten: 'Chưa phát', mau: 'gray' }, giu: { ten: 'Khách đang giữ', mau: 'lime' }, doi: { ten: 'Đã đổi quà', mau: 'green' }, qua_han: { ten: 'Quá hạn', mau: 'orange' }, bo: { ten: 'Đã bỏ', mau: 'red' },
};
/** Phát ngẫu nhiên (28/12/2026): tờ nào cũng coi như khách đang giữ, nên chỉ còn chưa dùng và đã dùng. */
const tenTT = (t: TrangVoucher, k: TinhTrang) => (!t.ngauNhien ? TT[k].ten : k === 'giu' ? 'Chưa dùng' : k === 'doi' ? 'Đã dùng' : TT[k].ten);
const NEN_XANH = 'radial-gradient(120% 150% at 100% 0,rgba(160,215,90,.42),transparent 52%),linear-gradient(118deg,#0D4D27,#186932 48%,#26803B)';

type Phan = 'dt' | 'ql' | 'phat' | 'doi';
type Gui = (path: '/api/voucher/quyet' | '/api/voucher/dinh' | '/api/voucher/phat' | '/api/voucher/bo', body: unknown, bao?: string) => Promise<boolean>;
/** Tài khoản giới hạn theo bộ phận hoặc team không thấy khách và tiền: nói rõ, đừng để số 0 đọc thành "không có việc gì". */
const KHONG_HIEN = 'Tài khoản này chỉ xem được số tờ, không xem khách. Cần xem thì hỏi chủ hệ thống.';

function HangTab<T extends string>({ ds, chon, doi, nhan, lon = false, className = '' }: { ds: { id: T; nhan: ReactNode }[]; chon: T; doi: (t: T) => void; nhan: string; lon?: boolean; className?: string }) {
  const phim = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = ds.findIndex((x) => x.id === chon), moi = e.key === 'ArrowRight' ? (i + 1) % ds.length : e.key === 'ArrowLeft' ? (i - 1 + ds.length) % ds.length : -1;
    if (moi < 0) return;
    e.preventDefault(); doi(ds[moi].id);
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')[moi]?.focus();
  };
  return (
    <div role="tablist" tabIndex={-1} aria-label={nhan} onKeyDown={phim} className={TOI_GIAN ? 'tg-cong-tac' : `flex min-w-0 gap-1 rounded-[14px] p-1 ${lon ? 'bg-surface-3' : 'bg-surface-2'} ${className}`}>
      {ds.map((x) => (
        <button key={x.id} type="button" role="tab" aria-selected={x.id === chon} tabIndex={x.id === chon ? 0 : -1} onClick={() => doi(x.id)}
          className={TOI_GIAN ? undefined : `min-w-0 flex-1 rounded-[11px] px-0.5 font-semibold leading-tight transition-colors duration-[var(--dur)] sm:px-1.5 ${lon ? 'min-h-11 text-[13.5px] sm:text-sm' : 'min-h-10 text-[13.5px]'} ${x.id === chon ? 'bg-surface text-ink shadow-[0_1px_3px_rgba(20,50,30,.18)]' : 'text-ink-2 hover:text-ink'}`}>{x.nhan}</button>
      ))}
    </div>
  );
}
const Dem = ({ n, do: xau = false }: { n: number; do?: boolean }) => <span className={`ml-1.5 inline-block min-w-[22px] rounded-full px-1.5 text-[12.5px] font-bold tabular-nums ${xau ? 'bg-bad text-white dark:text-[#2a0f0d]' : 'bg-line-2 text-ink'}`}>{vi.format(n)}</span>;

/** Ba phần của một chồng tờ: đã đổi, khách giữ, chưa phát (tờ quá hạn, tờ bỏ là phần còn trống). */
function Thanh({ t, xanh = false }: { t: Tong; xanh?: boolean }) {
  const mau = xanh ? { doi: '#fff', giu: '#B7E36F', chua: 'rgba(255,255,255,.3)' } : { doi: 'var(--c-g)', giu: '#8CC94A', chua: 'transparent' };
  return (
    <div aria-hidden="true" className={`flex gap-0.5 overflow-hidden rounded-full ${xanh ? 'h-3 bg-white/15' : 'h-[9px] bg-line-3'}`}>
      {(['doi', 'giu', 'chua'] as const).map((k) => t[k] > 0 && <i key={k} className="h-full transition-[width] duration-500" style={{ width: `${(t[k] / Math.max(1, t.tong)) * 100}%`, background: mau[k] }} />)}
    </div>
  );
}

// ----- Quản lý -----

const DonDong = ({ d, nhan }: { d: DonXem; nhan: string }) => 'an' in d
  ? <p><span className="text-ink-3">{nhan}: </span>đơn của cửa hàng ngoài phạm vi của bạn</p>
  : <p><span className="text-ink-3">{nhan}: </span>đơn <b className="tabular-nums">{d.so}</b> · {d.pos} · {dmy(d.ngay)} · {d.khach}{d.sdt && ` · ${d.sdt}`}{d.nguoi && ` · ${d.nguoi}`}{d.link && <> · <MoDon link={d.link} nhan="Mở đơn" /></>}</p>;
const MoDon = ({ link, nhan }: { link: string; nhan: string }) => <a className="link inline-flex items-center gap-1 font-semibold" href={link} target="_blank" rel="noreferrer">{nhan}<ExternalLink size={12} aria-hidden="true" /></a>;
const VACH = 'vach-trai relative pl-3 before:absolute before:inset-y-3 before:left-0 before:w-1 before:rounded-full before:bg-[var(--v)]';

function CanXem({ t, gui }: { t: TrangVoucher; gui: Gui }) {
  const [dang, setDang] = useState(''), [vua, setVua] = useState<{ cau: string; gui: GuiQuyet } | null>(null);
  const bam = async (v: ViecXem, n: ViecXem['nut'][number]) => {
    setDang(v.khoa);
    // Gỡ đính có đường riêng, và gỡ rồi thì đính lại chứ không hoàn tác.
    if (n.gui.loai === 'cho_don' && n.gui.chon === 'go') { await gui('/api/voucher/dinh', { to: n.gui.to, huy: true }); setDang(''); return; }
    if (await gui('/api/voucher/quyet', n.gui)) setVua({ cau: `${v.tieuDe}: ${n.nhan}`, gui: n.gui });
    setDang('');
  };
  const hoanTac = async (g: Omit<GuiQuyet, 'chon'>) => { if (await gui('/api/voucher/quyet', { ...g, chon: null }, 'Đã hoàn tác')) setVua(null); };
  return (
    <div>
      {vua && (
        <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-good-bg px-3 py-1.5 text-[13px] text-good">
          <output className="min-w-0"><b>Đã ghi.</b> {vua.cau}</output><Button size="sm" variant="ghost" onClick={() => void hoanTac(vua.gui)}><Undo2 aria-hidden="true" />Hoàn tác</Button>
        </div>
      )}
      {!t.can.length && <EmptyState text={t.quyen.tien ? 'Không có việc nào phải xem. Có mã ghi trùng, ghi sai hay đơn đổi quà bị huỷ thì hiện ở đây.' : KHONG_HIEN} />}
      <ul className="divide-y divide-line">
        {t.can.map((v) => (
          <li key={v.khoa} className={`grid gap-x-4 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center ${VACH}`} style={{ '--v': v.muc === 'do' ? 'var(--bad)' : 'var(--warn)' } as React.CSSProperties}>
            <div className="min-w-0">
              <b className="text-[14.5px] text-ink">{v.tieuDe}</b>
              {v.dong.map((d) => <p key={d} className="text-[13px] leading-snug text-ink-3">{d}</p>)}
              {(v.mo.length > 0 || v.nhac) && (
                <p className="mt-1 flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px]">
                  {v.mo.map((m) => <MoDon key={m.link} {...m} />)}
                  {v.nhac && <button type="button" className="link inline-flex items-center gap-1 font-semibold" onClick={() => void chep(v.nhac!, 'Đã chép câu nhắc, dán gửi cho nhân viên')}>Chép câu nhắc<Copy size={12} aria-hidden="true" /></button>}
                </p>
              )}
            </div>
            {v.nut.length > 0 && <div className="flex flex-wrap gap-1.5 sm:max-w-80 sm:justify-end">{v.nut.map((n) => <Button key={n.nhan} size="sm" variant={n.phu ? 'outline' : 'default'} disabled={!!dang} onClick={() => void bam(v, n)}>{n.nhan}</Button>)}</div>}
          </li>
        ))}
      </ul>
      {t.daQuyet.length > 0 && (
        <details className="group mt-1 border-t border-line pt-1">
          <summary className="flex min-h-10 list-none items-center gap-1.5 text-[13px] font-semibold text-ink-2"><ChevronDown size={15} className="transition-transform group-open:rotate-180" aria-hidden="true" />Đã xử lý gần đây ({t.daQuyet.length})</summary>
          <ul className="divide-y divide-line text-[13px]">
            {t.daQuyet.map((d) => (
              <li key={d.khoa} className="flex flex-wrap items-center justify-between gap-x-3 py-1.5"><span className="min-w-0"><b className="text-ink">{d.nhan}</b> <span className="text-ink-3">{d.dong}</span></span><Button size="sm" variant="ghost" onClick={() => void hoanTac(d.gui)}><Undo2 aria-hidden="true" />Hoàn tác</Button></li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

const MOT_LUOT = 10;
function NenGoiDs({ ds, hien, gui }: { ds: NenGoi[]; hien: boolean; gui: Gui }) {
  const [xem, setXem] = useState(MOT_LUOT);
  return (
    <div>
      <p className="text-[13px] leading-snug text-ink-3">Khách nhận hàng từ 14 ngày trước mà chưa đổi quà. CSKH gọi nhắc còn quà, khách sắp hết hạn xếp trước.</p>
      {!ds.length && <EmptyState className="mt-3" text={hien ? 'Chưa có khách nào giữ voucher quá 14 ngày.' : KHONG_HIEN} />}
      <ul className="divide-y divide-line">
        {ds.slice(0, xem).map((g) => (
          <li key={g.khoa} className={`grid gap-x-4 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center ${VACH}`} style={{ '--v': g.daGoi ? 'var(--line-3)' : '#8CC94A' } as React.CSSProperties}>
            <div className="min-w-0">
              <b className="text-[14.5px] text-ink">{g.khach}</b>{g.sdt && <> · {/^\d+$/.test(g.sdt) ? <a className="link font-semibold tabular-nums" href={`tel:${g.sdt}`}>{g.sdt}</a> : <span className="tabular-nums">{g.sdt}</span>}</>}
              <p className="text-[13px] leading-snug text-ink-3">{g.qua} · {g.to.join(', ')}</p>
              <p className="text-[13px] leading-snug text-ink-3">Nhận hàng {dmy(g.nhanNgay)}{g.nguoi && ` · ${g.nguoi}`} · {g.conNgay >= 0 ? `còn ${g.conNgay} ngày` : 'hết hạn'}</p>
              {g.donMoi && <p className="mt-0.5 text-[13px] leading-snug text-warn">Khách đã mua lại {g.donMoi.so ? `ở đơn ${g.donMoi.so}` : 'ở cửa hàng khác'} ngày {dmy(g.donMoi.ngay)} mà đơn chưa ghi mã. {g.donMoi.link && <MoDon link={g.donMoi.link} nhan="Mở đơn" />}</p>}
            </div>
            <div><Button size="sm" variant="outline" aria-pressed={g.daGoi} onClick={() => void gui('/api/voucher/quyet', { to: g.khoa, loai: 'goi', chon: g.daGoi ? null : 'roi' })}>{g.daGoi ? 'Đã gọi' : 'Đánh dấu đã gọi'}</Button></div>
          </li>
        ))}
      </ul>
      {ds.length > xem && <Button variant="outline" className="mt-2 w-full" onClick={() => setXem(xem + 30)}>Xem thêm, còn {vi.format(ds.length - xem)} khách</Button>}
    </div>
  );
}

const COT = 'lg:grid lg:grid-cols-[150px_128px_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-x-3';
type Loc = { tt: TinhTrang | ''; bo: number; q: string };
function TatCaMa({ t, loc, setLoc, gui }: { t: TrangVoucher; loc: Loc; setLoc: (l: Loc) => void; gui: Gui }) {
  const hep = useMediaQuery('(max-width: 639px)'), dau = hep ? 8 : 12, [them, setThem] = useState(0), [mo, setMo] = useState('');
  const q = chuan(loc.q), bo = t.bo.find((b) => b.id === loc.bo);
  const ds = useMemo(() => t.to.filter((x) => (!loc.tt || x.tt === loc.tt) && (!loc.bo || x.bo === loc.bo)
    && (!q || [x.ma, x.dinh?.khach ?? '', x.dinh?.sdt ?? '', x.dinh?.ai ?? '', ...[x.phat, x.doi].flatMap((d) => (d && !('an' in d) ? [d.so, d.khach, d.sdt, d.nguoi] : []))].some((s) => chuan(s).includes(q)))), [t.to, loc.tt, loc.bo, q]);
  const doi = (l: Partial<Loc>) => { setThem(0); setMo(''); setLoc({ ...loc, ...l }); };
  const co = (Object.keys(TT) as TinhTrang[]).filter((k) => k === loc.tt || t.to.some((x) => x.tt === k));
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <input className={`${O_NHAP} flex-[1_1_240px]`} type="search" aria-label="Tìm trong các tờ" autoComplete="off" placeholder={t.quyen.quyet ? 'Tìm mã, số đơn, khách' : 'Tìm 3 ký tự cuối, số đơn, khách'} value={loc.q} onChange={(e) => doi({ q: e.target.value })} />
        {co.map((k) => <Button key={k} size="sm" variant="outline" className="h-10" aria-pressed={loc.tt === k} onClick={() => doi({ tt: loc.tt === k ? '' : k })}>{tenTT(t, k)}</Button>)}
        {bo && <Button size="sm" variant="outline" className="h-10" aria-pressed onClick={() => doi({ bo: 0 })}>{bo.ten} ✕</Button>}
      </div>
      <p className="text-[13px] text-ink-3">{vi.format(ds.length)} tờ{loc.tt && ` · ${tenTT(t, loc.tt).toLowerCase()}`}. Bấm vào một tờ để xem {t.ngauNhien ? 'lịch sử' : 'đơn'}.</p>
      {!ds.length ? <EmptyState className="mt-2" text="Không có tờ nào khớp." /> : (
        <>
          <div aria-hidden="true" className={`mt-2 hidden rounded-lg bg-surface-2 px-3 py-1.5 text-[12.5px] font-semibold text-ink-3 ${COT}`}><span>Mã</span><span>Trạng thái</span>{(t.ngauNhien ? ['Khách', 'Đơn', 'Ngày', 'Nhân viên'] : ['Phát cho', 'Đơn phát', 'Đơn đổi', 'Người lên đơn']).map((c) => <span key={c}>{c}</span>)}</div>
          <ul className="divide-y divide-line">{ds.slice(0, dau + them).map((x) => <Dong key={x.khoa} x={x} t={t} mo={mo === x.khoa} doi={() => setMo(mo === x.khoa ? '' : x.khoa)} gui={gui} />)}</ul>
          {ds.length > dau + them && <Button variant="outline" className="mt-2 w-full" onClick={() => setThem(them + 24)}>Xem thêm, còn {vi.format(ds.length - dau - them)} tờ</Button>}
        </>
      )}
    </div>
  );
}
/** Bốn ô khách, đơn, ngày, nhân viên của một tờ phát ngẫu nhiên: theo chỗ đính, không có thì theo đơn ghi mã. */
function OTo({ x }: { x: ToXem }) {
  const xem = (d: DonXem | null) => (d && !('an' in d) ? d : null), h = x.dinh, d = xem(x.doi) ?? xem(x.phat), khach = h ? h.khach : d?.khach, sdt = h ? h.sdt : d?.sdt;
  return (
    <>
      <span className="min-w-0 lg:truncate">{khach ? `${khach}${sdt ? ` · ${sdt}` : ''}` : h || x.doi ? 'Ngoài phạm vi của bạn' : ''}</span>
      <span className="min-w-0 tabular-nums lg:truncate">{h?.choDon ? 'Chờ đơn' : h?.don?.so ?? d?.so ?? ''}</span>
      <span className="min-w-0 tabular-nums lg:truncate">{h ? dmy(h.ngay) : d ? dmy(d.ngay) : ''}</span>
      <span className="hidden min-w-0 lg:block lg:truncate">{h ? h.ai : d?.nguoi}</span>
    </>
  );
}
function Dong({ x, t, mo, doi, gui }: { x: ToXem; t: TrangVoucher; mo: boolean; doi: () => void; gui: Gui }) {
  const [lyDo, setLyDo] = useState(''), [dang, setDang] = useState(false), p = x.phat && !('an' in x.phat) ? x.phat : null, d = x.doi && !('an' in x.doi) ? x.doi : null;
  /** Bấm đúp thì chỉ gửi một lần. */
  const lam: Gui = async (...v) => { setDang(true); const r = await gui(...v); setDang(false); return r; };
  return (
    <li>
      <button type="button" aria-expanded={mo} onClick={doi} className={`flex w-full flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-lg px-1 py-2.5 text-left text-[13px] text-ink-2 hover:bg-surface-2 lg:px-3 ${COT}`}>
        <span className="flex-[1_1_45%] whitespace-nowrap text-[14.5px] font-bold tracking-[.02em] text-ink lg:text-[13.5px]">{x.ma}</span>
        <span><StatusChip tone={TT[x.tt].mau} className="!text-[12px]">{tenTT(t, x.tt)}</StatusChip></span>
        {t.ngauNhien ? <OTo x={x} /> : <>
        <span className="min-w-0 lg:truncate">{p ? `${p.khach}${p.sdt ? ` · ${p.sdt}` : ''}` : x.phat ? 'Ngoài phạm vi của bạn' : ''}</span>
        <span className="min-w-0 tabular-nums lg:truncate">{p && <><span className="text-ink-3 lg:hidden">Phát: </span>{p.so} · {dmy(p.ngay)}</>}</span>
        <span className="min-w-0 tabular-nums lg:truncate">{d && <><span className="text-ink-3 lg:hidden">Đổi: </span>{d.so} · {dmy(d.ngay)}</>}</span>
        <span className="hidden min-w-0 lg:block lg:truncate">{(d ?? p)?.nguoi}</span></>}
      </button>
      {mo && (
        <div className="mb-2.5 grid gap-1.5 rounded-xl bg-surface-2 p-3 text-[13px] leading-snug text-ink-2">
          <p><span className="text-ink-3">Quà: </span>{t.bo.find((b) => b.id === x.bo)?.ten} · tờ số {x.stt}</p>
          {x.phat ? <DonDong d={x.phat} nhan="Phát" /> : !t.ngauNhien && <p>Tờ còn ở kho, chưa ghi là đã phát.</p>}
          {x.tu && <p className="text-ink-3">{x.tu === 'trang' ? 'Phát ở trang này, lúc kiểm mã hoặc quét bằng camera.' : 'Web nhận ra từ ghi chú của đơn.'}</p>}
          {x.doi && <DonDong d={x.doi} nhan="Đổi quà" />}
          {x.dinh && <p><span className="text-ink-3">Đính: </span>{[x.dinh.khach, x.dinh.sdt, `${x.dinh.gio} ngày ${dmy(x.dinh.ngay)}`, x.dinh.ai, x.dinh.choDon && 'đang chờ đơn'].filter(Boolean).join(' · ')}</p>}
          {x.lyDo && <p><span className="text-ink-3">Lý do bỏ: </span>{x.lyDo}</p>}
          {(x.huyDuoc || x.moLai || (t.quyen.sua && x.tt !== 'doi')) && (
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {x.moLai && <Button size="sm" variant="outline" disabled={dang} onClick={() => void lam('/api/voucher/quyet', x.moLai, 'Đã mở lại mã. Bấm nhầm thì hoàn tác ở Cần xem, mục Đã xử lý gần đây.')}><Undo2 aria-hidden="true" />Gói này không có quà, mở lại mã</Button>}
              {x.huyDuoc && <Button size="sm" variant="outline" disabled={dang} onClick={() => void lam('/api/voucher/phat', { to: x.khoa, huy: true })}><Undo2 aria-hidden="true" />Gỡ khỏi đơn này</Button>}
              {t.quyen.sua && x.tt === 'bo' && <Button size="sm" variant="outline" disabled={dang} onClick={() => void lam('/api/voucher/bo', { action: 'mo_to', to: x.khoa }, `Đã mở lại tờ số ${x.stt}`)}>Mở lại tờ này</Button>}
              {t.quyen.sua && x.tt !== 'bo' && x.tt !== 'doi' && (
                <form className="flex min-w-0 flex-1 basis-60 gap-2" onSubmit={(e) => { e.preventDefault(); void lam('/api/voucher/bo', { action: 'bo_to', to: x.khoa, lyDo }, `Đã bỏ tờ số ${x.stt}`); }}>
                  <input className="field !h-8" aria-label="Lý do bỏ tờ" placeholder="Lý do: in hỏng, mất tờ" value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
                  <Button type="submit" size="sm" variant="destructive" disabled={dang}>Bỏ tờ</Button>
                </form>
              )}
            </div>
          )}
          <p className="mt-1 text-[13px] font-semibold text-ink">Lịch sử</p>
          <LichSu to={x.khoa} />
        </div>
      )}
    </li>
  );
}

const NHAN = 'grid gap-1 text-[13px] font-semibold text-ink-2';
/** Ô chọn ngày hiện theo ngôn ngữ của trình duyệt (có máy là tháng/ngày/năm), nên in lại ngày vừa chọn theo kiểu ngày/tháng/năm ngay dưới ô. */
function HanMoi({ han, cu, homNay }: { han: string; cu: string | null; homNay: string }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(han) || han === cu) return null;
  const con = Math.round((Date.parse(han) - Date.parse(homNay)) / 86400000);
  return <p aria-live="polite" className="text-[13.5px] font-semibold leading-snug text-ink">Hạn mới: đến hết ngày {ngayDu(han)}{con >= 0 ? `, còn ${con} ngày` : ', đã qua'}.</p>;
}

function SuaBo({ b, homNay, dong, gui }: { b: TrangVoucher['bo'][number]; homNay: string; dong: () => void; gui: Gui }) {
  const [ten, setTen] = useState(b.ten), [han, setHan] = useState(b.han), [tuKhoa, setTuKhoa] = useState((b.tuKhoa ?? []).join(', '));
  const luu = async () => { if (await gui('/api/voucher/bo', { action: 'sua', bo: b.id, ten, han, tuKhoa: tuKhoa.split(',').map((s) => s.trim()).filter(Boolean) }, 'Đã lưu')) dong(); };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) dong(); }}>
      <DialogContent className="sm:max-w-md">
        <div className="pr-8"><DialogTitle>Sửa loại quà</DialogTitle><DialogDescription className="mt-1 text-[13px]">Tên quà nên giống chữ in trên tờ. Hạn đổi ở đây tính ngay cho loại quà này, chữ in trên tờ không đổi theo.</DialogDescription></div>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void luu(); }}>
          <label className={NHAN}>Tên quà<input className={O_NHAP} value={ten} onChange={(e) => setTen(e.target.value)} required /></label>
          <label className={NHAN}>Hạn dùng đến hết ngày<input className={O_NHAP} type="date" value={han} onChange={(e) => setHan(e.target.value)} required /></label>
          <HanMoi han={han} cu={b.han} homNay={homNay} />
          <label className={NHAN}>Chữ nhận ra quà trong đơn, cách nhau dấu phẩy<input className={O_NHAP} value={tuKhoa} onChange={(e) => setTuKhoa(e.target.value)} /></label>
          <p className="text-[12.5px] leading-snug text-ink-3">Đơn có mã mà không thấy các chữ này trong ghi chú hay tên món thì vào mục Cần xem. Để trống là không kiểm.</p>
          <Button type="submit">Lưu</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Đổi hạn dùng cho mọi loại quà một lần (anh Vũ 26/12/2026). Tệp in và chữ trên tờ giữ nguyên; web và app tính theo hạn mới ngay. */
function DoiHan({ t, dong, gui }: { t: TrangVoucher; dong: () => void; gui: Gui }) {
  const [han, setHan] = useState(t.han ?? t.bo.map((b) => b.han).sort().at(-1) ?? t.homNay), [dang, setDang] = useState(false);
  const nhac = !han ? '' : han < t.homNay ? 'Ngày này đã qua: mọi tờ chưa đổi quà thành hết hạn ngay.'
    : t.bo.some((b) => han < b.han) ? 'Sớm hơn hạn đang dùng: tờ khách đang giữ ghi hạn muộn hơn sẽ bị báo hết hạn.' : '';
  const luu = async () => { setDang(true); const ok = await gui('/api/voucher/bo', { action: 'doi_han', han }, `Đã đổi hạn dùng: đến hết ${ngayDu(han)}`); setDang(false); if (ok) dong(); };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) dong(); }}>
      <DialogContent className="sm:max-w-md">
        <div className="pr-8"><DialogTitle>Đổi hạn dùng voucher</DialogTitle><DialogDescription className="mt-1 text-[13px]">Áp dụng cho cả {t.bo.length} loại quà, tính ngay trên web và app. Chữ in trên tờ không đổi theo.</DialogDescription></div>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void luu(); }}>
          <label className={NHAN}>Hạn dùng mới, đến hết ngày<input className={O_NHAP} type="date" value={han} onChange={(e) => setHan(e.target.value)} required /></label>
          <HanMoi han={han} cu={t.han} homNay={t.homNay} />
          <p className="text-[13px] leading-snug text-ink-3">Đang dùng: {t.han ? `đến hết ${ngayDu(t.han)}` : t.bo.map((b) => `${b.ten} đến hết ${ngayDu(b.han)}`).join('; ')}. Muốn đổi riêng một loại quà thì bấm cây bút ở ô của loại quà đó.</p>
          {nhac && <p role="alert" className="rounded-xl border border-warn/40 bg-warn-bg px-3 py-2 text-[13px] leading-snug text-warn">{nhac}</p>}
          <Button type="submit" disabled={dang || !han || han === t.han}>{dang ? 'Đang lưu…' : 'Lưu hạn mới'}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const ID_DS = 'voucher-danh-sach';
function QuanLy({ t, gui, tai }: { t: TrangVoucher; gui: Gui; tai: (r: KetQuaDinh) => void }) {
  const [muc, setMuc] = useState<'can' | 'goi' | 'dinh' | 'ma'>('can'), [loc, setLoc] = useState<Loc>({ tt: '', bo: 0, q: '' }), [sua, setSua] = useState(0), [doiHan, setDoiHan] = useState(false);
  const { tong } = t, mo = (m: typeof muc, l?: Partial<Loc>) => { setMuc(m); setLoc({ tt: '', bo: 0, q: '', ...l }); scrollToEl(document.getElementById(ID_DS)); };
  const goi = t.goi.filter((g) => !g.daGoi).length, boSua = t.bo.find((b) => b.id === sua);
  const nn = t.ngauNhien, choDon = t.dinh.filter((d) => d.choDon).length;
  const O: { nhan: string; so: string; phu: string; bam: () => void; xau?: boolean }[] = [
    ...(nn ? [{ nhan: 'Chưa dùng', so: vi.format(tong.giu), phu: 'tờ còn đính được cho khách', bam: () => mo('ma', { tt: 'giu' }) }, { nhan: 'Đã đính', so: vi.format(t.dinh.length), phu: choDon ? `${vi.format(choDon)} mã đang chờ đơn` : 'mã nhân viên đính cho khách', bam: () => mo('dinh') }]
      : [{ nhan: 'Chưa phát', so: vi.format(tong.chua), phu: 'tờ còn ở kho', bam: () => mo('ma', { tt: 'chua' }) }, { nhan: 'Khách đang giữ', so: vi.format(tong.giu), phu: 'tờ đã phát, chưa đổi', bam: () => mo('ma', { tt: 'giu' }) }]),
    tong.doanhThu === null ? { nhan: tenTT(t, 'doi'), so: vi.format(tong.doi), phu: 'tờ khách đã dùng', bam: () => mo('ma', { tt: 'doi' }) }
      : { nhan: 'Doanh thu đơn đổi voucher', so: short(tong.doanhThu), phu: `${vi.format(tong.soDonDoi)} đơn, không tính đơn huỷ, hoàn`, bam: () => mo('ma', { tt: 'doi' }) },
    { nhan: 'Cần xem', so: t.quyen.tien ? vi.format(t.can.length) : '–', phu: !t.quyen.tien ? 'tài khoản này không xem được' : t.can.length ? 'bấm để xử lý' : 'không có gì phải xem', bam: () => mo('can'), xau: t.can.length > 0 },
  ];
  const hop = <>{boSua && <SuaBo key={boSua.id} b={boSua} homNay={t.homNay} dong={() => setSua(0)} gui={gui} />}{doiHan && <DoiHan t={t} dong={() => setDoiHan(false)} gui={gui} />}</>;
  const danhSach = (
    <section id={ID_DS} aria-label="Danh sách" className={TOI_GIAN ? 'tg-the tg-tab scroll-mt-20' : `min-w-0 scroll-mt-20 p-3 sm:p-3.5 ${KHOI}`}>
      <HangTab nhan="Danh sách" className="mb-2.5" chon={muc} doi={(m) => { setMuc(m); setLoc({ tt: '', bo: 0, q: '' }); }}
        ds={[{ id: 'can', nhan: <>Cần xem<Dem n={t.can.length} do={t.can.length > 0} /></> }, nn ? { id: 'dinh', nhan: <>Đã đính<Dem n={t.dinh.length} /></> } : { id: 'goi', nhan: <>Nên gọi<Dem n={goi} /></> }, { id: 'ma', nhan: 'Tất cả mã' }]} />
      {muc === 'can' && <CanXem t={t} gui={gui} />}
      {muc === 'dinh' && <DaDinh ds={t.dinh} tai={tai} />}
      {muc === 'goi' && <NenGoiDs ds={t.goi} hien={t.quyen.tien} gui={gui} />}
      {muc === 'ma' && <TatCaMa t={t} loc={loc} setLoc={setLoc} gui={gui} />}
    </section>
  );
  if (TOI_GIAN) {
    const dong = ([['doi', tong.doi], ['giu', tong.giu], ...(nn ? [] : [['chua', tong.chua]]), ['quaHan', tong.quaHan], ['bo', tong.bo]] as ['doi' | 'giu' | 'chua' | 'quaHan' | 'bo', number][]).filter(([k, n]) => n > 0 || ['doi', 'giu', 'chua'].includes(k)).slice(0, 4);
    const ten = { doi: tenTT(t, 'doi'), giu: tenTT(t, 'giu'), chua: 'Chưa phát', quaHan: 'Quá hạn', bo: 'Đã bỏ' }, mau = nn ? tong.tong - tong.bo : tong.phat;
    return (
      <>
        <div className="tg-luoi tg-hs-luoi"><div className="tg-hang1">
          <TheLon icon={Ticket} ten="Khách đổi quà" so={vi.format(tong.khachDoi)} kem={`${vi.format(tong.tong)} tờ`} i={`Khách đã quay lại mua và đổi quà. Tỷ lệ đã dùng tính trên ${vi.format(mau)} tờ ${nn ? 'không tính tờ đã bỏ' : 'đã phát'}.`}>
            <div className="tg-mot rong mt-auto"><DsThanh ds={dong.map(([k, n]): DongXep => ({ key: k, ten: ten[k], so: vi.format(n), ti: tong.tong ? n / tong.tong * 100 : 0, dam: true, phu: `${phanTram(n, k === 'doi' ? mau : tong.tong)}%`, onClick: k === 'doi' || k === 'giu' || k === 'chua' ? () => mo('ma', { tt: k }) : undefined }))} /></div>
          </TheLon>
          <ONho icon={CalendarClock} ten="Hạn dùng" so={t.han && t.conNgay !== null ? t.conNgay >= 0 ? `${t.conNgay} ngày` : 'Đã hết' : 'Theo quà'} phu={t.han ? ngayDu(t.han) : undefined} lop={t.han && t.conNgay !== null && t.conNgay < 0 ? 'text-bad' : ''} goi={t.quyen.sua ? 'Bấm để đổi hạn.' : 'Số ngày còn lại, tính cả hôm nay.'} onClick={t.quyen.sua ? () => setDoiHan(true) : undefined} />
          {nn ? <ONho icon={Link2} ten="Đã đính" so={vi.format(t.dinh.length)} phu={choDon ? `${vi.format(choDon)} chờ đơn` : undefined} goi="Mã nhân viên đính cho khách." onClick={() => mo('dinh')} />
            : <ONho icon={PhoneCall} ten="Nên gọi" so={vi.format(goi)} phu="khách" goi="Khách đang giữ voucher nên gọi lại." onClick={() => mo('goi')} />}
          {tong.doanhThu !== null ? <ONho icon={Wallet} ten="Doanh thu" so={short(tong.doanhThu)} phu={`${vi.format(tong.soDonDoi)} đơn`} goi="Doanh thu đơn đổi voucher, không tính đơn huỷ, hoàn." onClick={() => mo('ma', { tt: 'doi' })} />
            : <ONho icon={Wallet} ten={tenTT(t, 'doi')} so={vi.format(tong.doi)} phu="tờ" onClick={() => mo('ma', { tt: 'doi' })} />}
          <ONho icon={AlertTriangle} ten="Cần xem" so={t.quyen.tien ? vi.format(t.can.length) : '–'} lop={t.can.length ? 'text-bad' : ''} goi={t.quyen.tien ? 'Mã ghi trùng, ghi sai, đơn bị huỷ. Bấm để xử lý.' : KHONG_HIEN} onClick={() => mo('can')} />
          <The lop="tg-viec" ten="Theo quà" i="Số tờ đã dùng trên tổng số tờ của mỗi loại quà. Bấm tên để xem mã."><div className="tg-dss">{t.bo.map((b) => (
            <div key={b.id}><button type="button" className="min-w-0 flex-1 text-left hover:underline" title={`Đã dùng ${b.tong.doi}, ${nn ? 'chưa dùng' : 'khách giữ'} ${b.tong.giu}${nn ? '' : `, chưa phát ${b.tong.chua}`}${b.tong.quaHan ? `, quá hạn ${b.tong.quaHan}` : ''}${b.tong.bo ? `, bỏ ${b.tong.bo}` : ''}. Hạn đến hết ${ngayDu(b.han)}.`} onClick={() => mo('ma', { bo: b.id })}>{b.ten}</button>
              <span className="p"><b className="num">{vi.format(b.tong.doi)}/{vi.format(b.tong.tong)}</b></span>
              {t.quyen.sua && <Button size="icon-sm" variant="ghost" aria-label={`Sửa ${b.ten}`} onClick={() => setSua(b.id)}><Pencil aria-hidden="true" /></Button>}</div>))}</div></The>
        </div></div>
        {danhSach}{hop}
      </>
    );
  }
  return (
    <div className="grid min-w-0 gap-3">
      <section aria-label="Kết quả chung" className="relative grid gap-3.5 overflow-hidden rounded-[20px] p-4 text-white sm:p-[18px]" style={{ background: NEN_XANH }}>
        <div className="flex flex-wrap items-end gap-x-3.5 gap-y-1">
          <CountUp value={tong.khachDoi} className="num !text-[40px] !font-extrabold !leading-none tracking-[-.02em] sm:!text-[46px]" />
          <p className="min-w-0 flex-[1_1_200px] text-[14.5px] leading-snug text-white/90">
            khách đã quay lại mua và đổi quà. {nn ? `Đã dùng ${vi.format(tong.doi)} trên ${vi.format(tong.tong - tong.bo)} tờ, bằng ${phanTram(tong.doi, tong.tong - tong.bo)}%.` : tong.phat ? `Đổi ${vi.format(tong.doi)} trên ${vi.format(tong.phat)} tờ đã phát, bằng ${phanTram(tong.doi, tong.phat)}%.` : 'Chưa phát tờ nào.'}
            {t.han && t.conNgay !== null ? ` Hạn dùng đến hết ${ngayDu(t.han)}, ${t.conNgay >= 0 ? `còn ${t.conNgay} ngày` : 'đã hết hạn'}.` : ' Mỗi loại quà một hạn dùng, ghi ở từng ô bên dưới.'}
          </p>
          {t.quyen.sua && (
            <button type="button" onClick={() => setDoiHan(true)} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-white/45 bg-white/10 px-3 text-[13.5px] font-semibold text-white transition-colors duration-[var(--dur)] hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              <CalendarClock size={16} aria-hidden="true" />Đổi hạn
            </button>
          )}
        </div>
        <Thanh t={tong} xanh />
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-white/90">
          {([[tenTT(t, 'doi'), tong.doi, '#fff'], [tenTT(t, 'giu'), tong.giu, '#B7E36F'], ['Chưa phát', tong.chua, 'rgba(255,255,255,.4)'], ['Quá hạn', tong.quaHan, 'transparent'], ['Đã bỏ', tong.bo, 'transparent']] as const)
            .map(([nhan, so, m], i) => (i < (nn ? 2 : 3) || so > 0) && <span key={nhan} className="whitespace-nowrap"><i aria-hidden="true" className="mr-1.5 inline-block size-[9px] rounded-[3px] ring-1 ring-white/30" style={{ background: m }} />{nhan} <b className="tabular-nums">{vi.format(so)}</b></span>)}
          <span className="whitespace-nowrap">Tổng <b className="tabular-nums">{vi.format(tong.tong)}</b> tờ</span>
        </p>
      </section>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {O.map((o) => (
          <button key={o.nhan} type="button" onClick={o.bam} className={`grid min-w-0 content-start gap-0.5 p-3.5 text-left transition-transform duration-[var(--dur)] motion-safe:hover:-translate-y-px ${KHOI} ${o.xau && !TOI_GIAN ? '!border-bad/45 !bg-bad-bg !shadow-none' : ''}`}>
            <span className="text-[13px] leading-snug text-ink-3">{o.nhan}</span><span className={`num text-[26px] !font-extrabold leading-tight ${o.xau ? 'text-bad' : 'text-ink'}`}>{o.so}</span><span className="text-[13px] leading-snug text-ink-3">{o.phu}</span>
          </button>
        ))}
      </div>
      <div className="grid gap-2.5 md:grid-cols-3">
        {t.bo.map((b) => (
          <div key={b.id} className={`relative ${KHOI}`}>
            <button type="button" onClick={() => mo('ma', { bo: b.id })} className="grid size-full content-between gap-2 rounded-2xl p-3.5 text-left">
              <span className={`text-[14.5px] font-bold leading-snug text-ink ${t.quyen.sua ? 'pr-8' : ''}`}>{b.ten}</span>
              <span className="grid gap-1.5"><Thanh t={b.tong} />{!t.han && <span className="text-[13px] text-ink-3">Hạn đến hết <b className="text-ink-2">{ngayDu(b.han)}</b></span>}
                <span className="text-[13px] text-ink-3">{nn ? 'Đã dùng' : 'Đổi'} <b className="text-ink-2">{b.tong.doi}</b> · {nn ? 'chưa dùng' : 'giữ'} <b className="text-ink-2">{b.tong.giu}</b>{!nn && <> · chưa phát <b className="text-ink-2">{b.tong.chua}</b></>}{b.tong.quaHan > 0 && <> · quá hạn <b className="text-ink-2">{b.tong.quaHan}</b></>}{b.tong.bo > 0 && <> · bỏ <b className="text-ink-2">{b.tong.bo}</b></>}{!t.han && ` · hạn ${ngayDu(b.han)}`}</span>
              </span>
            </button>
            {t.quyen.sua && <Button size="icon-sm" variant="ghost" className="!absolute right-2 top-2" aria-label={`Sửa ${b.ten}`} onClick={() => setSua(b.id)}><Pencil aria-hidden="true" /></Button>}
          </div>
        ))}
      </div>
      {danhSach}
      {hop}
    </div>
  );
}

// ----- Phát cho khách -----

/** Hình một tờ voucher: mã chữ ở mặt trước, ô QR ở mặt sau. */
function HinhTo() {
  return (
    <svg viewBox="0 0 500 200" className="block h-auto w-full rounded-xl border border-line" aria-hidden="true">
      <rect width="500" height="200" fill="#F3FAEC" /><rect width="112" height="200" fill="#E3F2D5" /><line x1="112" y1="8" x2="112" y2="192" stroke="#186932" strokeWidth="1.5" strokeDasharray="5 5" />
      <rect x="14" y="16" width="84" height="16" rx="8" fill="#186932" /><rect x="14" y="44" width="58" height="6" rx="3" fill="#9BB79E" /><rect x="14" y="56" width="76" height="9" rx="3" fill="#C62828" />
      {[84, 106, 128, 150].map((y) => <g key={y}><rect x="14" y={y} width="44" height="5" rx="2.5" fill="#9BB79E" /><line x1="14" y1={y + 12} x2="98" y2={y + 12} stroke="#B9CDB8" strokeDasharray="3 3" /></g>)}
      <rect x="130" y="22" width="176" height="30" rx="8" fill="#C62828" /><rect x="152" y="33" width="132" height="8" rx="4" fill="#fff" opacity=".9" /><rect x="130" y="64" width="138" height="20" rx="6" fill="#186932" />
      <rect x="130" y="96" width="176" height="13" rx="5" fill="#186932" opacity=".75" /><rect x="130" y="117" width="146" height="13" rx="5" fill="#186932" opacity=".55" />
      <rect x="128" y="150" width="190" height="34" rx="8" fill="#fff" stroke="#FF7A1A" strokeWidth="3" className="motion-safe:animate-pulse" /><text x="138" y="172" fontSize="13" fontWeight="700" fill="#4A6153">Mã:</text><text x="165" y="172.5" fontSize="14.5" fontWeight="800" fill="#C62828">•• 6 KÝ TỰ CUỐI</text>
      <g transform="rotate(4 412 104)">
        <rect x="342" y="26" width="142" height="156" rx="10" fill="#fff" stroke="#B9CDB8" strokeWidth="1.5" /><path d="M342 36a10 10 0 0 1 10-10h122a10 10 0 0 1 10 10v20H342z" fill="#186932" /><text x="413" y="46.5" fontSize="14.5" fontWeight="800" fill="#fff" textAnchor="middle">MẶT SAU</text>
        <rect x="367" y="66" width="92" height="92" rx="9" fill="#fff" stroke="#FF7A1A" strokeWidth="3" className="motion-safe:animate-pulse" />
        <g transform="translate(-318.2 -174) scale(1.8)">{[[389, 141], [417, 141], [389, 169]].map(([x, y]) => <g key={`${x}-${y}`}><rect x={x} y={y} width="12" height="12" fill="#0F2318" /><rect x={x + 3} y={y + 3} width="6" height="6" fill="#fff" /></g>)}<path d="M405 143h4v4h-4zm0 9h8v4h-8zm-14 6h6v4h-6zm14 6h4v8h-4zm9-4h6v4h-6zm8 6h6v6h-6zm-8 7h5v5h-5zm-9 3h4v5h-4z" fill="#0F2318" /></g>
        <rect x="380" y="166" width="66" height="7" rx="3.5" fill="#9BB79E" />
      </g>
    </svg>
  );
}

/** Ô mã của phần Phát: đóng cửa sổ quét thì con trỏ về đây, súng quét tiếp được luôn. */
const ID_O_MA = 'voucher-o-ma', ID_O_NHAP = 'voucher-o-nhap';
function PhatCho({ t, dau, hang, gui, maSan, quet }: { t: TrangVoucher; dau: readonly string[]; hang: HangPhat; gui: Gui; maSan: string; quet: () => void }) {
  const [ma, setMa] = useState(maSan), [don, setDon] = useState(''), oMa = useRef<HTMLInputElement>(null), oDon = useRef<HTMLInputElement>(null), tay = useRef(false);
  /** Súng đang quét thứ nào trước, theo gói vừa xong; `dang` = gói đang quét. `don` = số đơn vừa gửi. */
  const nhip = useRef<{ vua: 'to' | 'don' | null; dang: 'to' | 'don' | null; don: string }>({ vua: null, dang: null, don: '' });
  /** Sót nhịp: số đơn tới mà chưa có tờ, hay ngược lại. Khoá ô quét tới khi người gói bấm, không thì mọi gói sau lệch một đơn. */
  const [sot, setSot] = useState<{ la: 'to' | 'don'; chu: string } | null>(null);
  const may = useMediaQuery('(pointer: fine)'), { chuaGhi, vua: ketVua, con, datNhanLai } = hang;
  /** Bấm một nút xong thì con trỏ về ô mã, gói quét tiếp không rơi mất. Điện thoại thì thôi, kẻo bàn phím bật lên. */
  const veO = () => { if (may) setTimeout(() => oMa.current?.focus({ preventScroll: true })); };
  useEffect(() => { if (maSan) oDon.current?.focus(); else if (may) oMa.current?.focus({ preventScroll: true }); }, [may, maSan]);
  /** Đưa một cặp chưa ghi được về hai ô và bôi đen ô phải sửa: lần quét sau đè lên, không nối đuôi vào chữ cũ. Đang gõ gói khác thì không đụng vào. */
  const suaLai = (k: KetGoi) => {
    if (oMa.current?.value.trim() || oDon.current?.value.trim() || !oMa.current) return false;
    flushSync(() => { setMa(k.goi.ma); setDon(k.goi.don); });
    (k.kq.canSua === 'don' || k.kq.chonPos ? oDon : oMa).current?.select();
    return true;
  };
  // Câu trả lời chỉ ra ô phải gõ lại thì đưa cặp đó về sẵn; rớt mạng thì đã có nút Gửi lại ở khung bên cạnh.
  useEffect(() => { datNhanLai((k) => Boolean(k.kq.canSua || k.kq.chonPos) && suaLai(k)); return () => datNhanLai(null); });
  // Bấm Phát là cặp này vào hàng đợi và hai ô trống ngay: quét gói sau không phải chờ, câu trả lời về muộn không lẫn sang gói khác.
  const phat = () => {
    if (sot) return;
    if (!ma.trim()) { oMa.current?.focus(); return; }
    if (!don.trim()) { oDon.current?.focus(); return; }
    hang.phat({ ma, don, tay: tay.current });
    nhip.current = { vua: tay.current ? null : nhip.current.dang, dang: null, don: don.trim() };
    setMa(''); setDon(''); oMa.current?.focus({ preventScroll: true });
  };
  /** Súng quét tờ khác khi con trỏ còn ở ô số đơn: chuyển mã về ô mã. Tờ trước đó chưa có số đơn thì báo, đừng để mất im lặng. */
  const nhapDon = (v: string) => {
    const x = tachMa(v, dau);
    if (!x) { setDon(v); return; }
    if (ma.trim() && ma.trim().toUpperCase() !== x.ma.toUpperCase() && !x.don) { keu(); toast(`Tờ ${ma.trim()} chưa có số đơn. Quét lại gói đó sau.`, { kind: 'error', duration: 12000 }); }
    setMa(x.ma); setDon(x.don);
  };
  /** Enter ở ô mã, là lúc súng quét xong một thứ. */
  const xongMa = () => {
    const chu = ma.trim(), co = don.trim(), n = nhip.current;
    if (!laSoDon(ma)) {
      if (n.vua === 'don' && chu) { keu(); setMa(''); setSot({ la: 'to', chu }); return; }
      n.dang = 'to'; oDon.current?.focus();
      return;
    }
    setMa('');
    // Quét tờ trước, đơn sau mà số đơn lại tới khi chưa có tờ: súng đọc một số đơn hai lần thì bỏ qua, còn lại là sót một tờ.
    if (n.vua === 'to' && !co) { if (chu !== n.don) { keu(); setSot({ la: 'don', chu }); } return; }
    if (co && co !== chu) { keu(); toast(`Đơn ${co} chưa có tờ nào. Quét lại gói đó sau.`, { kind: 'error', duration: 12000 }); }
    // Quét đơn trước tờ: số đơn sang ô của nó, con trỏ đợi mã.
    n.dang = 'don'; setDon(chu);
  };
  const hetSot = (quetNot: boolean) => {
    if (!sot) return;
    // Quét nốt gói sót rồi thì chưa biết gói sau quét thứ nào trước: cho cả hai cách.
    nhip.current = { ...nhip.current, dang: null, vua: quetNot ? null : nhip.current.vua };
    if (quetNot) flushSync(() => { setSot(null); setMa(sot.la === 'to' ? sot.chu : ''); setDon(sot.la === 'don' ? sot.chu : ''); });
    else flushSync(() => setSot(null));
    (quetNot && sot.la === 'to' ? oDon : oMa).current?.focus({ preventScroll: true });
  };
  /** Bỏ thẻ chưa ghi; hai ô còn giữ đúng cặp đó thì xoá luôn. */
  const boCap = (k: KetGoi) => { if (oMa.current?.value === k.goi.ma && oDon.current?.value === k.goi.don) { setMa(''); setDon(''); } };
  const vua = useMemo(() => { const m = new Map(t.to.map((x) => [x.khoa, x])); return t.vua.flatMap((k) => m.get(k) ?? []); }, [t]);
  return (
    <div className="grid min-w-0 gap-3 lg:grid-cols-2 lg:items-start">
      <section className={`min-w-0 p-3.5 ${KHOI}`}>
        <h2 className="mb-2.5 text-[17px] font-bold text-ink">Bỏ voucher vào gói hàng</h2>
        <HinhTo />
        {sot && (
          <div className="mt-3">
            <KetQua mau="xau" tieuDe={sot.la === 'don' ? `Đơn ${sot.chu} chưa có tờ nào` : `Tờ ${sot.chu} chưa có số đơn`} dong={[`Súng bỏ sót ${sot.la === 'don' ? 'tờ' : 'số đơn'} của gói này. Hai ô quét đang khoá để các gói sau không bị ghi lệch đơn.`]}>
              <Button size="sm" onClick={() => hetSot(true)}>{sot.la === 'don' ? 'Quét tờ cho đơn này' : 'Quét số đơn cho tờ này'}</Button>
              <Button size="sm" variant="outline" onClick={() => hetSot(false)}>Bỏ qua, quét gói sau</Button>
            </KetQua>
          </div>
        )}
        <form className="mt-3 grid gap-3" onSubmit={(e) => { e.preventDefault(); phat(); }}>
          <label className="grid gap-1 text-sm font-semibold text-ink">Mã voucher, gõ 6 ký tự cuối là đủ
            <input ref={oMa} id={ID_O_MA} readOnly={!!sot} className={O_NHAP} value={ma} onChange={(e) => setMa(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="next" placeholder="6 ký tự cuối, in ở mặt trước"
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                if (sot) { e.preventDefault(); keu(); return; }
                if (don.trim() && !laSoDon(ma)) return;
                e.preventDefault();
                xongMa();
              }} />
          </label>
          <label className="grid gap-1 text-sm font-semibold text-ink">Số đơn Pancake của gói hàng
            <input ref={oDon} readOnly={!!sot} className={O_NHAP} value={don} onChange={(e) => nhapDon(e.target.value)} inputMode="numeric" autoComplete="off" enterKeyHint="send" placeholder="Số đơn in trên phiếu" />
          </label>
          <div className="flex flex-wrap gap-2"><Button type="submit" className="h-11" onClick={(e) => { tay.current = e.detail > 0; }}>Phát tờ này</Button><Button type="button" variant="outline" className="h-11" onClick={quet}><ScanLine aria-hidden="true" />Quét bằng camera</Button></div>
        </form>
        <p className="mt-3 text-[13px] leading-snug text-ink-3">Tên, số điện thoại khách web tự lấy từ đơn, không phải ghi tay cuống lưu. Có súng quét thì quét QR ở mặt sau rồi quét mã đơn, sang gói sau quét tiếp luôn.</p>
        <p className="mt-1.5 text-[13px] leading-snug text-ink-3">Người gói không có tài khoản web thì ghi <b className="text-ink-2">KÈM + mã</b> vào ghi chú đơn trên Pancake, khoảng 5 phút sau web tự nhận.</p>
      </section>
      <div className="grid min-w-0 gap-3">
        {chuaGhi.map((k) => (
          <KetQua key={k.id} mau={k.kq.mau === 'thuong' ? 'luu_y' : k.kq.mau} tieuDe={k.kq.tieuDe} dong={[`${k.kq.chuaRo ? 'Chưa rõ đã ghi hay chưa' : 'Chưa ghi'}: tờ ${k.goi.ma.trim()}, đơn ${k.goi.don.trim()}`, ...(k.kq.chuaRo ? ['Bấm Gửi lại, web không ghi hai lần.'] : k.kq.dong)]}>
            {k.kq.chonPos && <ChonPos ds={k.kq.chonPos} khoa={con > 0} chon={(pos) => { boCap(k); hang.phat({ ...k.goi, pos }); veO(); }} />}
            {!k.kq.chonPos && !k.kq.canSua && <Button size="sm" variant="outline" disabled={con > 0} onClick={() => { boCap(k); hang.phat(k.goi); veO(); }}>Gửi lại</Button>}
            <Button size="sm" variant="outline" onClick={() => { if (!suaLai(k) && !(oMa.current?.value === k.goi.ma && oDon.current?.value === k.goi.don)) toast('Ghi xong gói đang gõ đã, rồi bấm Sửa lại.'); }}>Sửa lại</Button>
            <Button size="sm" variant="ghost" onClick={() => { boCap(k); hang.boQua(k.id); veO(); }}>Bỏ qua</Button>
          </KetQua>
        ))}
        {con > 0 ? <KetQua mau="thuong" tieuDe={con > 1 ? `Đang ghi ${vi.format(con)} tờ…` : 'Đang ghi…'} dong={['Quét gói sau luôn cũng được, web ghi lần lượt.']} />
          : ketVua ? <KetQua mau={ketVua.kq.mau} tieuDe={ketVua.kq.tieuDe} dong={ketVua.kq.dong} />
          : !chuaGhi.length && <KetQua mau="thuong" tieuDe="Mỗi gói hàng bỏ một tờ" dong={['Phát xong web báo ở đây. Gõ nhầm thì bấm Hoàn tác ở danh sách dưới.']} />}
        <section className={`min-w-0 p-3.5 ${KHOI}`}>
          <h2 className="mb-1 text-[17px] font-bold text-ink">Vừa phát <span className="text-[13px] font-normal text-ink-3">hôm qua và hôm nay, {vi.format(vua.length)} tờ</span></h2>
          {!vua.length && <EmptyState className="mt-2" text="Chưa phát tờ nào từ hôm qua tới giờ." />}
          <ul className="-mx-1 max-h-[420px] divide-y divide-line overflow-y-auto px-1">
            {vua.map((x) => (
              <li key={x.khoa} className={`flex items-center justify-between gap-3 py-2.5 ${VACH}`} style={{ '--v': '#8CC94A' } as React.CSSProperties}>
                <div className="min-w-0"><b className="tracking-[.02em] text-ink">{x.ma}</b><p className="text-[13px] leading-snug text-ink-3">{x.phat && !('an' in x.phat) ? `Đơn ${x.phat.so} · ${x.phat.khach}${x.phat.sdt ? ` · ${x.phat.sdt}` : ''}` : 'Đơn ngoài phạm vi của bạn'}</p></div>
                {x.huyDuoc && <Button size="sm" variant="outline" onClick={() => { hang.xoaVua(); void gui('/api/voucher/phat', { to: x.khoa, huy: true }); veO(); }}>Hoàn tác</Button>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

// ----- Đổi quà -----

function KiemMa({ dau, phat, xong }: { dau: readonly string[]; phat: (ma: string) => void; xong: () => void }) {
  const [q, setQ] = useState(''), [lan, setLan] = useState(0), [bam, setBam] = useState(''), [ket, setKet] = useState<{ q: string; lan: number; kq: KetQuaKiem; hong: boolean } | null>(null);
  // Câu trả lời của chữ đang gõ; gõ tiếp là câu cũ tự biến mất.
  // Chữ có dấu là bộ gõ tiếng Việt đang gộp phím: chỉ người gõ biết đã đủ mã chưa, nên đợi bấm Enter hoặc nút Kiểm.
  const kq = ket?.q === q && ket.lan === lan ? ket.kq : null, muc = mucGo(q, dau), du = muc === 2 || (muc === 1 && bam === q);
  useEffect(() => {
    if (!du) return;
    const c = new AbortController(), tra = (kq: KetQuaKiem, hong = false) => { if (!c.signal.aborted) setKet({ q, lan, kq, hong }); };
    const hen = setTimeout(() => {
      void kiemMaApi(q).then((r) => tra(r), (e: unknown) => tra({ mau: 'xau', tieuDe: 'Chưa kiểm được', dong: [cauLoi(e)], ma: null, ghiChu: null, phatDuoc: false }, true));
    }, 450);
    return () => { clearTimeout(hen); c.abort(); };
  }, [q, lan, du]);
  return (
    <section className={`min-w-0 p-3.5 ${KHOI}`}>
      <h2 className="text-[17px] font-bold text-ink">Kiểm mã trước khi hứa với khách</h2>
      <input className={`${O_NHAP} my-2.5`} aria-label="Mã voucher hoặc số điện thoại khách" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="6 ký tự cuối, hoặc số điện thoại khách" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') setBam(q); }} enterKeyHint="search" />
      {kq ? (<div className="grid gap-2.5"><SauKiem key={`${q}|${lan}`} kq={kq} ma={kq.ma ?? ''} xong={xong}>
        <KetQua mau={kq.mau} tieuDe={kq.tieuDe} dong={kq.dong}>
          {kq.ghiChu && !kq.dinhDuoc && <Button size="sm" variant={kq.phatDuoc ? 'outline' : 'default'} onClick={() => void chep(kq.ghiChu!, 'Đã chép, dán vào ghi chú đơn Pancake')}><Copy aria-hidden="true" />Chép ghi chú đơn</Button>}
          {kq.phatDuoc && kq.ma && <Button size="sm" variant="outline" onClick={() => phat(kq.ma!)}>Đang gói hàng, phát tờ này</Button>}
          {ket?.hong && <Button size="sm" onClick={() => setLan(lan + 1)}><RotateCw aria-hidden="true" />Kiểm lại</Button>}
        </KetQua>
      </SauKiem></div>) : muc === 1 && !du ? <KetQua mau="thuong" tieuDe="Gõ xong thì bấm Kiểm" dong={['Bộ gõ tiếng Việt đang bật nên chữ có dấu, web vẫn đọc được mã.']}><Button size="sm" onClick={() => setBam(q)}>Kiểm</Button></KetQua>
        : <output className="block rounded-2xl bg-surface-2 p-3.5 text-[13px] leading-snug text-ink-3">{du ? 'Đang kiểm…' : 'Gõ đủ 6 ký tự là web tự kiểm.'}</output>}
    </section>
  );
}
function DoiQua({ dau, phat, ngauNhien, xong }: { dau: readonly string[]; phat: (ma: string) => void; ngauNhien: boolean; xong: () => void }) {
  const BUOC: [string, ReactNode][] = ngauNhien ? [
    ['Khách đọc mã, kiểm lại', <>Gõ 6 ký tự cuối. Báo <b className="text-good">Chưa dùng</b> là đính được.</>],
    ['Đính cho khách', 'Gõ vài số điện thoại hoặc tên, chọn khách, bấm Đính. Mã thành đã dùng ngay, người khác không dùng lại được.'],
    ['Lên đơn trên Pancake như thường, thêm quà vào đơn', 'Đơn của đúng số điện thoại đó về web thì web tự gắn vào mã, khoảng 5 phút. Đơn huỷ hoặc hoàn thì mã tự mở lại.'],
  ] : [
    ['Khách đọc mã, kiểm lại trước', <>Gõ 6 ký tự cuối vào ô nhập mã ở đầu trang, hoặc ô Kiểm mã bên cạnh. Báo <b className="text-good">Dùng được</b> thì mới hứa quà.</>],
    ['Lên đơn trên Pancake, thêm quà vào đơn', <>Ghi vào <b className="text-ink-2">ghi chú đơn</b> chữ <b className="text-ink-2">ĐỔI + mã</b>, thêm tên quà. Bấm Chép ghi chú đơn là có sẵn câu để dán.</>],
    ['Web tự khoá mã', 'Khoảng 5 phút sau khi lưu đơn. Đơn huỷ hoặc hoàn thì mã tự mở lại cho khách, không phải làm gì thêm.'],
  ];
  return (
    <div className="grid min-w-0 gap-3 lg:grid-cols-2 lg:items-start">
      <section className={`min-w-0 p-3.5 ${KHOI}`}>
        <h2 className="mb-2.5 text-[17px] font-bold text-ink">Sale, CSKH làm 3 bước</h2>
        <ol className="grid gap-3">
          {BUOC.map(([ten, chu], i) => <li key={ten} className="grid grid-cols-[28px_minmax(0,1fr)] gap-2.5"><span className="grid size-7 place-items-center rounded-full bg-tint text-[13.5px] font-bold text-[var(--c-g)]">{i + 1}</span><div><b className="text-[14.5px] text-ink">{ten}</b><p className="text-[13px] leading-snug text-ink-3">{chu}</p></div></li>)}
        </ol>
        {!ngauNhien && <><div className="mt-3.5 overflow-hidden rounded-[14px] border-[1.5px] border-[#C9D7EE] dark:border-[#33486B]">
          <p className="bg-[#2B6BD8] px-3 py-2 text-[13px] font-bold text-white dark:bg-[#1F4E9E]">Pancake · Ghi chú nội bộ của đơn</p>
          <p className="px-3 py-2.5 text-[14px] text-ink"><b>ĐỔI</b> <span className="rounded bg-tint px-1.5 py-0.5 font-semibold">mã trên tờ</span>, tặng <span className="rounded bg-tint px-1.5 py-0.5 font-semibold">tên quà</span></p>
        </div>
        <p className="mt-2.5 text-[13px] leading-snug text-ink-3">Mỗi mã đổi một lần. Khách chưa đổi thì đừng ghi mã vào đơn: đơn nào có mã là web coi như đã đổi quà. Nhân viên không cần tài khoản web.</p></>}
        {ngauNhien && <p className="mt-3 text-[13px] leading-snug text-ink-3">Nhân viên không có tài khoản web thì ghi mã vào ghi chú đơn trên Pancake, web cũng tự nhận là đã dùng.</p>}
      </section>
      <KiemMa dau={dau} phat={phat} xong={xong} />
    </div>
  );
}

// ----- Trang -----

/** Ô nhập mã ở đầu trang. Trên web gõ mã là thao tác chính, quét bằng camera là nút phụ bên cạnh (anh Vũ 26/12/2026: ít ai quét bằng máy tính). */
function NhapMa({ dau, kiem, quet }: { dau: readonly string[]; kiem: (ma: string) => void; quet: () => void }) {
  const [ma, setMa] = useState(''), du = duGo(ma, dau), rong = useMediaQuery('(min-width: 640px)');
  return (
    <div className="flex min-w-0 gap-2">
      <form className="flex min-w-0 flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); if (!du) return; kiem(ma.trim()); setMa(''); }}>
        <input id={ID_O_NHAP} className={`${O_NHAP} ${TOI_GIAN ? '!h-9 !rounded-full !text-[13.5px]' : '!h-12'} lg:w-[240px]`} aria-label="Mã voucher: 6 ký tự cuối, hoặc số điện thoại khách" placeholder={rong ? 'Nhập 6 ký tự cuối của mã' : '6 ký tự cuối của mã'} autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="search" value={ma} onChange={(e) => setMa(e.target.value)} />
        <Button type="submit" className="h-12 shrink-0" disabled={!du}>Kiểm mã</Button>
      </form>
      <Button type="button" variant="outline" className="h-12 w-12 shrink-0 !px-0" aria-label="Quét bằng camera" title="Quét bằng camera" onClick={quet}><ScanLine aria-hidden="true" /></Button>
    </div>
  );
}

export function VoucherView() {
  const { data, error, loading, reload } = useApi<TrangVoucher | { bat: false }>('/api/voucher', { refreshMs: 60000 });
  const dt = useDienTu(), coDt = coDienTu(dt.data), taiDt = dt.reload, taiHet = useCallback(() => { reload(); taiDt(); }, [reload, taiDt]);
  const [phan, setPhan] = useState<Phan | null>(null), [quet, setQuet] = useState<string | null>(null), [maSan, setMaSan] = useState(''), hang = useHangPhat(reload);
  const gui = useCallback<Gui>(async (path, body, bao) => {
    try {
      const r = await apiJson<{ ok?: boolean; tieuDe?: string; dong?: string[] } | KetQuaPhat>(path, 'POST', body);
      // Không có câu riêng thì hiện câu của máy chủ (gỡ tờ mà ghi chú đơn còn mã thì phải nói).
      const cau = [r.tieuDe, ...(r.dong ?? [])].filter(Boolean).join('. ');
      if (r.ok === false) toast(cau, { kind: 'error' }); else if (bao ?? cau) toast(bao ?? cau);
      reload();
      return r.ok !== false;
    } catch (e) { toast(cauLoi(e), { kind: 'error' }); reload(); return false; }
  }, [reload]);
  // Danh sách phần đầu chỉ đổi khi chữ đổi, không đổi theo mỗi lần trang tự tải lại số.
  const dauNoi = [...(data?.bat ? data.bo : []), ...(dt.data?.loai ?? [])].map((b) => b.dau).join('|'), dau = useMemo(() => dauNoi.split('|').filter(Boolean), [dauNoi]);
  if (!data) return (<><PageHeader title="Voucher" />{error && !loading ? <ErrorBox error={error} onRetry={reload} /> : <SkeletonKpis count={4} />}</>);
  if (!data.bat) return (<><PageHeader title="Voucher" /><EmptyState text="Chưa nạp mã voucher nào, hoặc phần voucher đang tắt." /></>);
  const nn = data.ngauNhien, chon = phan === 'phat' && nn ? 'doi' : phan ?? (coDt ? 'dt' : data.quyen.quyet ? 'ql' : nn ? 'doi' : 'phat'), tai = (r: KetQuaDinh) => { toast([r.tieuDe, ...r.dong].join('. '), r.ok ? undefined : { kind: 'error' }); reload(); }, moPhat = (ma: string) => { setMaSan(ma); setPhan('phat'); };
  return (
    <div className={TOI_GIAN ? 'tg-kpi tg-voucher' : 'mx-auto w-full max-w-[1120px]'}>
      <PageHeader title="Voucher" />
      <div className={`flex flex-col gap-2.5 lg:flex-row lg:items-center ${TOI_GIAN ? 'justify-between' : 'mb-3'}`}>
        <HangTab lon nhan="Phần của trang" className="lg:flex-1" chon={chon} doi={(p) => { setMaSan(''); setPhan(p); }} ds={[...(coDt ? [{ id: 'dt' as const, nhan: 'Điện tử' }] : []), { id: 'ql', nhan: coDt ? 'Giấy' : 'Quản lý' }, ...(nn ? [] : [{ id: 'phat' as const, nhan: <>Phát cho khách{chon !== 'phat' && hang.chuaGhi.length > 0 && <Dem n={hang.chuaGhi.length} do />}</> }]), { id: 'doi', nhan: nn ? 'Kiểm và đính' : 'Đổi quà' }]} />
        <div className="flex min-w-0 flex-col gap-2.5 sm:flex-row">{chon === 'dt' && dt.data && <NutTao t={dt.data} xong={taiHet} />}<NhapMa dau={dau} kiem={setQuet} quet={() => setQuet('')} /></div>
      </div>
      {error && !loading && <ErrorBox className="mb-3" error={error} onRetry={reload} />}
      {chon === 'dt' && <DienTu t={dt.data} error={dt.error} reload={taiHet} />}
      {chon === 'ql' && <QuanLy t={data} gui={gui} tai={tai} />}
      {chon === 'phat' && <PhatCho key={maSan} t={data} dau={dau} hang={hang} gui={gui} maSan={maSan} quet={() => setQuet('')} />}
      {chon === 'doi' && <DoiQua dau={dau} phat={moPhat} ngauNhien={nn} xong={taiHet} />}
      {quet !== null && <QuetVoucher key={quet} ma={quet} dau={dau} dong={() => setQuet(null)} xong={taiHet} veO={chon === 'phat' ? ID_O_MA : ID_O_NHAP} />}
    </div>
  );
}
