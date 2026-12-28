'use client';

// Đính voucher cho khách và lịch sử từng tờ (anh Vũ 28/12/2026, plan docs/plans/2026-12-28-voucher-dinh-don). Dùng ở cửa sổ Kiểm mã (app/quet-ma.tsx) và
// trang Voucher (app/voucher-view.tsx). Quyền, chữ trả lời và số đã che đều do máy chủ quyết.
import { useEffect, useState, type ReactNode } from 'react';
import { ChevronRight, History, Undo2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { LichSuTo, SuXem } from '@/lib/voucher/lich-su';
import type { DongDinhXem } from '@/lib/voucher/so-lieu';
import type { KetQuaKiem } from '@/lib/voucher/thao-tac';
import type { DonChon, KetQuaDinh, KhachXem, TimKhach } from '@/lib/voucher/thao-tac-dinh';
import { apiJson } from './api-fetch';
import { EmptyState, StatusChip, dmy, vi } from './ui-kit';
import { KetQua, O_NHAP, cauLoi } from './voucher-chung';

export const kiemMaApi = (ma: string) => apiJson<KetQuaKiem>('/api/voucher/kiem', 'POST', { ma: ma.trim() });

/** Nút gỡ hỏi lại ngay tại chỗ: bấm lần hai mới gỡ. */
export function NutGo({ to, xong }: { to: string; xong: (r: KetQuaDinh) => void }) {
  const [hoi, setHoi] = useState(false), [dang, setDang] = useState(false);
  const go = async () => {
    setDang(true);
    const r = await apiJson<KetQuaDinh>('/api/voucher/dinh', 'POST', { to, huy: true }).catch((e: unknown): KetQuaDinh => loiDinh(e));
    setDang(false); setHoi(false); xong(r);
  };
  return hoi ? <><Button size="sm" variant="destructive" disabled={dang} onClick={() => void go()}>{dang ? 'Đang gỡ…' : 'Gỡ thật'}</Button><Button size="sm" variant="ghost" disabled={dang} onClick={() => setHoi(false)}>Thôi</Button></>
    : <Button size="sm" variant="outline" onClick={() => setHoi(true)}><Undo2 aria-hidden="true" />Gỡ đính</Button>;
}
const loiDinh = (e: unknown): KetQuaDinh => ({ ok: false, mau: 'xau', tieuDe: 'Chưa nhận được trả lời', dong: [cauLoi(e), 'Bấm lại không bao giờ ghi hai lần.'], to: null, canSua: null, chonDon: null, goDuoc: false, goNhac: null, dinh: null });

const MUC = 'flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-left text-[13.5px] text-ink transition-colors hover:border-ring focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60';
type Chon = { ten: string; phu: string; don: DonChon[]; gui: { ref: string } | { sdt: string; pos: string } };

/** Tìm khách, chọn, chọn đơn hôm nay (nếu có) rồi đính. `xong` gọi khi mã đã đính. */
export function DinhKhach({ ma, xong }: { ma: string; xong: (r: KetQuaDinh) => void }) {
  const [q, setQ] = useState(''), [tim, setTim] = useState<{ q: string; r: TimKhach | null; loi: string } | null>(null), [chon, setChon] = useState<Chon | null>(null), [dang, setDang] = useState(false), [kq, setKq] = useState<KetQuaDinh | null>(null);
  const chu = q.trim(), so = chu.replace(/\D/g, ''), du = /^\+?[\d\s().-]+$/.test(chu) ? so.length >= 3 : chu.length >= 2;
  useEffect(() => {
    if (!du) return;
    let bo = false;
    const hen = setTimeout(() => void apiJson<TimKhach>('/api/voucher/khach', 'POST', { q: chu }).then((r) => { if (!bo) setTim({ q: chu, r, loi: '' }); }, (e: unknown) => { if (!bo) setTim({ q: chu, r: null, loi: cauLoi(e) }); }), 400);
    return () => { bo = true; clearTimeout(hen); };
  }, [chu, du]);
  const kqTim = du && tim?.q === chu ? tim : null;
  const dinh = async (don: string | null) => {
    if (!chon || dang) return;
    setDang(true); setKq(null);
    const r = await apiJson<KetQuaDinh>('/api/voucher/dinh', 'POST', { ma, ...chon.gui, don }).catch(loiDinh);
    setDang(false);
    if (r.ok) { xong(r); return; }
    setKq(r);
    if (r.canSua === 'khach') setChon(null);
    else if (r.chonDon) setChon({ ...chon, don: r.chonDon });
  };
  const cuaKhach = (k: KhachXem): Chon => ({ ten: k.ten, phu: `${k.sdt} · ${k.tenPos}`, don: k.don, gui: { ref: k.ref } });
  return (
    <section aria-label="Đính cho khách" className="grid min-w-0 gap-2.5 rounded-2xl border-[1.5px] border-good/40 p-3">
      <b className="flex items-center gap-1.5 text-[15px] text-ink"><UserPlus size={17} aria-hidden="true" className="text-good" />Đính cho khách</b>
      {!chon ? (
        <>
          <input className={O_NHAP} type="search" aria-label="Tìm khách bằng vài số điện thoại hoặc tên" placeholder="Vài số điện thoại, hoặc tên khách" autoComplete="off" value={q} onChange={(e) => { setQ(e.target.value); setKq(null); }} />
          {du && !kqTim && <output className="block text-[13px] text-ink-3">Đang tìm…</output>}
          {kqTim?.loi && <p role="alert" className="text-[13px] text-bad">{kqTim.loi}</p>}
          {kqTim?.r && kqTim.r.khach.length > 0 && (
            <ul className="grid max-h-64 gap-1.5 overflow-y-auto">
              {kqTim.r.khach.map((k) => <li key={k.ref}><button type="button" className={MUC} onClick={() => setChon(cuaKhach(k))}><span className="min-w-0"><b className="block">{k.ten}</b><span className="text-[12.5px] tabular-nums text-ink-3">{k.sdt} · {k.tenPos}{k.don.length > 0 && ` · ${k.don.length} đơn hôm nay`}</span></span><ChevronRight size={16} aria-hidden="true" className="shrink-0 text-ink-3" /></button></li>)}
            </ul>
          )}
          {kqTim?.r?.goiY && <p className="text-[13px] leading-snug text-ink-3">{kqTim.r.goiY}</p>}
          {kqTim?.r?.soMoi && <div className="flex flex-wrap gap-1.5">{kqTim.r.soMoi.pos.map((p) => { const { sdt } = kqTim.r!.soMoi!; return <Button key={p.pos} size="sm" variant="outline" onClick={() => setChon({ ten: sdt, phu: p.ten, don: [], gui: { sdt, pos: p.pos } })}>{p.ten}</Button>; })}</div>}
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2 text-[13.5px]"><span className="min-w-0"><b className="block text-ink">{chon.ten}</b><span className="text-[12.5px] tabular-nums text-ink-3">{chon.phu}</span></span><Button size="sm" variant="ghost" disabled={dang} onClick={() => { setChon(null); setKq(null); }}>Chọn lại</Button></div>
          {chon.don.length > 0 && <p className="text-[13px] text-ink-2">Khách có đơn hôm nay. Bấm đơn để đính vào luôn:</p>}
          {chon.don.map((d) => <button key={d.id} type="button" className={MUC} disabled={dang} onClick={() => void dinh(d.id)}><span><b className="tabular-nums">Đơn {d.so}</b> <span className="text-ink-3">{d.gio} · {d.trangThai}</span></span><span className="shrink-0 font-semibold text-good">Đính vào đơn</span></button>)}
          <Button className="h-11" variant={chon.don.length ? 'outline' : 'default'} disabled={dang} onClick={() => void dinh(null)}>{dang ? 'Đang đính…' : chon.don.length ? 'Để chờ đơn khác' : 'Đính'}</Button>
          <p className="text-[12.5px] leading-snug text-ink-3">Đính xong là mã đã dùng. Chưa có đơn thì khi đơn của số này về web, web tự gắn vào.</p>
        </>
      )}
      {kq && <KetQua mau={kq.mau} tieuDe={kq.tieuDe} dong={kq.dong} />}
    </section>
  );
}

/** Câu trả lời (`children`) và việc làm tiếp sau khi kiểm một mã: đính cho khách, gỡ, xem lịch sử. Đính hay gỡ xong thì câu cũ hết đúng, nên ẩn. */
export function SauKiem({ kq, ma, xong, children }: { kq: KetQuaKiem; ma: string; xong: () => void; children: ReactNode }) {
  const [r, setR] = useState<KetQuaDinh | null>(null), [su, setSu] = useState(false);
  const bao = (x: KetQuaDinh) => { setR(x); if (x.ok) xong(); };
  const to = r?.to ?? kq.to ?? null, goDuoc = r ? r.goDuoc : kq.goDuoc, goNhac = r ? r.goNhac : kq.goNhac;
  return (
    <>
      {!r?.ok && children}
      {r && <KetQua mau={r.mau} tieuDe={r.tieuDe} dong={r.dong} />}
      {!r && kq.dinhDuoc && <DinhKhach ma={ma} xong={bao} />}
      {to && (
        <div className="flex flex-wrap items-center gap-2">
          {goDuoc && <NutGo key={r ? 'sau' : 'truoc'} to={to} xong={bao} />}
          {goNhac && <span className="text-[13px] text-ink-3">Muốn gỡ: {goNhac.charAt(0).toLowerCase() + goNhac.slice(1)}.</span>}
          <Button size="sm" variant="ghost" aria-expanded={su} onClick={() => setSu(!su)}><History aria-hidden="true" />Lịch sử tờ này</Button>
        </div>
      )}
      {su && to && <LichSu key={r?.tieuDe ?? ''} to={to} />}
    </>
  );
}

const CHAM: Record<string, string> = { tot: 'var(--c-g)', luu_y: 'var(--warn)', xau: 'var(--bad)', thuong: 'var(--line-3)' };
const cauSuXem = (d: SuXem) => [d.khach && [d.khach, d.sdt].filter(Boolean).join(' · '), d.don && `đơn ${d.don.so} ${d.don.pos}`, d.chiTiet].filter(Boolean).join(' · ');
/** Dòng thời gian của một tờ, mới nhất trên cùng. */
export function LichSu({ to }: { to: string }) {
  const [r, setR] = useState<LichSuTo | null>(null), [loi, setLoi] = useState(''), [het, setHet] = useState(false);
  useEffect(() => {
    let bo = false;
    void apiJson<LichSuTo>('/api/voucher/lich-su', 'POST', { to }).then((x) => { if (!bo) setR(x); }, (e: unknown) => { if (!bo) setLoi(cauLoi(e)); });
    return () => { bo = true; };
  }, [to]);
  if (loi) return <p role="alert" className="text-[13px] text-bad">{loi}</p>;
  if (!r) return <output className="block text-[13px] text-ink-3">Đang mở lịch sử…</output>;
  if (!r.dong.length) return <p className="text-[13px] text-ink-3">Tờ này chưa có việc gì.</p>;
  const ds = het ? r.dong : r.dong.slice(0, 8);
  return (
    <section aria-label="Lịch sử tờ" className="min-w-0">
      <ol className="ml-1.5 grid gap-2.5 border-l-2 border-line pl-4">
        {ds.map((d) => (
          <li key={d.id} className="relative text-[13px] leading-snug">
            <i aria-hidden="true" className="absolute -left-[22px] top-1 size-2.5 rounded-full ring-2 ring-surface" style={{ background: CHAM[d.mau] ?? CHAM.thuong }} />
            <p className="text-ink"><b>{d.nhan}</b>{cauSuXem(d) && <span className="text-ink-2"> · {cauSuXem(d)}</span>}</p>
            <p className="text-[12.5px] tabular-nums text-ink-3">{d.gio} · {dmy(d.ngay)}{d.ai && ` · ${d.ai}`}</p>
          </li>
        ))}
      </ol>
      {r.dong.length > ds.length && <Button size="sm" variant="ghost" className="mt-1.5" onClick={() => setHet(true)}>Xem hết {vi.format(r.dong.length)} dòng</Button>}
    </section>
  );
}

const COT = 'lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.1fr)_112px] lg:gap-x-3';
/** Danh sách "Đã đính": mới nhất trước, bấm vào ra dòng thời gian của tờ. */
export function DaDinh({ ds, tai }: { ds: DongDinhXem[]; tai: (r: KetQuaDinh) => void }) {
  const [mo, setMo] = useState(''), [xem, setXem] = useState(15), [cho, setCho] = useState(false), n = ds.filter((d) => d.choDon).length, loc = cho ? ds.filter((d) => d.choDon) : ds;
  if (!ds.length) return <EmptyState text="Chưa đính mã nào. Gõ mã ở đầu trang, thấy chưa dùng thì đính cho khách." />;
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center gap-2"><p className="text-[13px] text-ink-3">{vi.format(ds.length)} mã đã đính. Bấm vào một dòng để xem lịch sử.</p>{n > 0 && <Button size="sm" variant="outline" aria-pressed={cho} onClick={() => setCho(!cho)}>Chờ đơn {vi.format(n)}</Button>}</div>
      <div aria-hidden="true" className={`hidden rounded-lg bg-surface-2 px-3 py-1.5 text-[12.5px] font-semibold text-ink-3 ${COT}`}><span>Khách</span><span>Quà</span><span>Đơn</span><span>Người đính</span><span>Ngày</span></div>
      <ul className="divide-y divide-line">
        {loc.slice(0, xem).map((d) => (
          <li key={d.to}>
            <button type="button" aria-expanded={mo === d.to} onClick={() => setMo(mo === d.to ? '' : d.to)} className={`flex w-full min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-lg px-1 py-2.5 text-left text-[13px] text-ink-2 hover:bg-surface-2 lg:px-3 ${COT}`}>
              <span className="min-w-0 flex-[1_1_60%] lg:truncate"><b className="text-[14px] text-ink">{d.khach ?? 'Khách của người khác'}</b>{d.sdt && <> <span className="whitespace-nowrap tabular-nums">{d.sdt}</span></>}</span>
              <span className="min-w-0 lg:truncate">{d.qua}</span>
              <span className="min-w-0 tabular-nums">{d.choDon ? <StatusChip tone="orange" className="!text-[12px]">Chờ đơn</StatusChip> : d.don ? <>Đơn {d.don.so}</> : 'Đã có đơn'}</span>
              <span className="min-w-0 lg:truncate">{d.ai}</span>
              <span className="tabular-nums text-ink-3">{d.gio} {dmy(d.ngay).slice(0, 5)}</span>
            </button>
            {mo === d.to && (
              <div className="mb-2.5 grid gap-2.5 rounded-xl bg-surface-2 p-3">
                <div className="flex flex-wrap items-center gap-2 text-[13px]"><b className="tracking-[.02em] text-ink">{d.ma}</b>{d.don?.link && <a className="link font-semibold" href={d.don.link} target="_blank" rel="noreferrer">Mở đơn {d.don.so}</a>}{d.goDuoc ? <NutGo to={d.to} xong={tai} /> : d.goNhac && <span className="text-ink-3">Muốn gỡ: {d.goNhac.charAt(0).toLowerCase() + d.goNhac.slice(1)}.</span>}</div>
                <LichSu to={d.to} />
              </div>
            )}
          </li>
        ))}
      </ul>
      {loc.length > xem && <Button variant="outline" className="mt-2 w-full" onClick={() => setXem(xem + 30)}>Xem thêm, còn {vi.format(loc.length - xem)} mã</Button>}
    </div>
  );
}
