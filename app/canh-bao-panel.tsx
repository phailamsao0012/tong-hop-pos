'use client';

// Cài đặt › Cảnh báo (anh Vũ 28/12/2026: "cái này cũng nên cho set thủ công"): đặt ngưỡng, phạm vi, người nhận, giờ gửi.
// Danh sách "ai đang bị báo" và tin xem trước dùng đúng hàm máy chủ dùng để gửi (lib/canh-bao/luat.ts).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BellRing, Plus, Save, Send, Trash2, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { biBao, canhBaoMoi, CHI_SO_CB, CHI_SO_IDS, GIO_CB, giaTri, laChung, mucBao, nguongCua, soanTin, TEN_BO_PHAN, tenCb, TOI_DA_CB, trongPhamVi, type BoPhanCb, type CanhBao, type CauHinhCb, type ChiSoCb, type DongSu, type NguoiNhan, type SoNguoi } from '@/lib/canh-bao/luat';
import { datNguong } from '@/lib/shared/close-rate';
import { apiGet, apiJson, LoiApi } from './api-fetch';
import { ChartCard, dt, ErrorBox, SkeletonTable, StatusChip, toast } from './ui-kit';

type Kho = { ban: number; cauHinh: CauHinhCb; lichSu: DongSu[]; coLui: boolean; team: { id: string; ten: string; boPhan: BoPhanCb }[]; pos: { id: string; ten: string }[] };
type So = { ds: SoNguoi[]; nhan: NguoiNhan[]; luc: string };
const NHAN = 'text-xs font-semibold text-ink-2', chipCls = (on: boolean) => `btn sm ${on ? 'primary' : ''}`;
const TEN_VAI = { nhan_vien: 'Nhân viên', leader: 'Leader, mentor', sep: 'Sếp' } as const;
const donVi = (c: ChiSoCb) => (CHI_SO_CB[c].donVi === 'nghìn' ? 'nghìn đồng' : CHI_SO_CB[c].donVi);

function Chon({ nhan, tatCa, ds, chon, onChange }: { nhan: string; tatCa: string; ds: { id: string; ten: string }[]; chon: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset aria-label={nhan} className="flex flex-wrap items-center gap-1.5">
      <span className={`${NHAN} w-20`}>{nhan}</span>
      <button type="button" className={chipCls(!chon.length)} aria-pressed={!chon.length} onClick={() => onChange([])}>{tatCa}</button>
      {ds.map((x) => { const on = chon.includes(x.id); return <button key={x.id} type="button" className={chipCls(on)} aria-pressed={on} onClick={() => onChange((on ? chon.filter((c) => c !== x.id) : [...chon, x.id]).sort())}>{x.ten}</button>; })}
    </fieldset>
  );
}

export function CanhBaoPanel() {
  const [kho, setKho] = useState<Kho | null>(null);
  const [nhap, setNhap] = useState<CauHinhCb | null>(null);
  const [dangXem, setDangXem] = useState('');
  const [so, setSo] = useState<{ khoa: string; so: So | null; loi: string | null } | null>(null);
  const [loi, setLoi] = useState<string | null>(null);
  const [ban, setBan] = useState('');
  const nhanKho = useCallback((k: Kho) => { setKho(k); setNhap(k.cauHinh); datNguong(k.cauHinh.nguong); setLoi(null); }, []);
  const tai = useCallback(() => apiJson<Kho>('/api/canh-bao').then(nhanKho).catch((e: Error) => setLoi(e.message)), [nhanKho]);
  useEffect(() => { void tai(); }, [tai]);

  const a = nhap?.ds.find((x) => x.id === dangXem) ?? nhap?.ds[0];
  const khoa = a ? new URLSearchParams({ chiSo: a.chiSo, boPhan: a.boPhan, pos: a.pos.join(',') }).toString() : '';
  useEffect(() => {
    if (!khoa) return;
    const c = new AbortController();
    apiGet<So>(`/api/canh-bao/so?${khoa}`, c.signal).then((x) => setSo({ khoa, so: x, loi: null })).catch((e: Error) => { if (!c.signal.aborted) setSo({ khoa, so: null, loi: e.message }); });
    return () => c.abort();
  }, [khoa]);
  const nay = so?.khoa === khoa ? so : null;
  const tinh = useMemo(() => {
    if (!a || !nhap || !nay?.so) return null;
    const n = nguongCua(nhap, a), bao = biBao(a, n, nay.so.ds);
    return { bao, tong: trongPhamVi(a, nay.so.ds).length, tin: soanTin(a, n, nay.so.ds, nay.so.nhan) };
  }, [a, nhap, nay]);

  if (!kho || !nhap) return <ChartCard id="canh-bao-dat-tay" icon={BellRing} title="Cảnh báo gửi vào app">{loi ? <ErrorBox error={loi} onRetry={() => void tai()} /> : <SkeletonTable rows={5} cols={2} />}</ChartCard>;
  const doi = JSON.stringify(nhap) !== JSON.stringify(kho.cauHinh);
  const suaMot = (id: string, v: Partial<CanhBao>) => setNhap((c) => c && { ...c, ds: c.ds.map((x) => (x.id === id ? { ...x, ...v } : x)) });
  const sua = (v: Partial<CanhBao>) => { if (a) suaMot(a.id, v); };
  const lam = async (ten: string, viec: () => Promise<void>) => {
    setBan(ten);
    try { await viec(); } catch (e) { setLoi((e as Error).message); if (e instanceof LoiApi && e.status === 409) toast('Trang này vừa được sửa ở máy khác.', { kind: 'error' }); } finally { setBan(''); }
  };
  const luu = () => lam('luu', async () => { nhanKho(await apiJson<Kho>('/api/canh-bao', 'PUT', { ban: kho.ban, cauHinh: nhap })); toast('Đã lưu cảnh báo.'); });
  const lui = () => lam('lui', async () => { nhanKho(await apiJson<Kho>('/api/canh-bao', 'POST', { viec: 'lui', ban: kho.ban })); toast('Đã hoàn tác lần sửa trước.'); });
  const thu = (id: string) => lam('thu', async () => {
    const r = await apiJson<{ gui: number; hong: number; khongCoTin: boolean }>('/api/canh-bao', 'POST', { viec: 'thu', id });
    if (r.khongCoTin) toast('Lúc này không ai bị báo nên không có tin để gửi thử.');
    else if (r.gui) toast(`Đã gửi ${r.gui} tin thử vào app của bạn.`);
    else toast('Chưa gửi được: tài khoản này cần mở app và đăng nhập một lần.', { kind: 'error' });
  });
  const them = () => { const id = `cb-${Date.now().toString(36)}`; setNhap({ ...nhap, ds: [...nhap.ds, canhBaoMoi(id)] }); setDangXem(id); };
  const mt = a && CHI_SO_CB[a.chiSo], nguong = a ? nguongCua(nhap, a) : 0;
  const doiNguong = (n: number) => { if (a && mt) { const v = Math.max(0, Math.min(mt.toiDa, Math.round(n * 10) / 10)); if (laChung(a.chiSo) && !a.rieng) setNhap({ ...nhap, nguong: { ...nhap.nguong, [a.chiSo]: v } }); else sua({ nguong: v }); } };
  const mauTin = tinh ? (['nhan_vien', 'leader', 'sep'] as const).flatMap((v) => tinh.tin.find((t) => t.vai === v) ?? []) : [];

  return (
    <ChartCard id="canh-bao-dat-tay" icon={BellRing} title="Cảnh báo gửi vào app" subtitle="Tin gửi vào app Megatech theo giờ đã chọn, không gửi Zalo. Chỉ chủ hệ thống thấy và sửa trang này."
      action={<div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => void lui()} disabled={!!ban || doi || !kho.coLui} title={doi ? 'Lưu hoặc bỏ phần đang sửa trước' : undefined}><Undo2 size={14} />Hoàn tác</Button>
        {doi && <Button size="sm" variant="outline" onClick={() => setNhap(kho.cauHinh)} disabled={!!ban}>Bỏ sửa</Button>}
        <Button size="sm" onClick={() => void luu()} disabled={!!ban || !doi}><Save size={14} />{ban === 'luu' ? 'Đang lưu…' : 'Lưu'}</Button>
      </div>}>
      {loi && <ErrorBox error={loi} onRetry={() => void tai()} className="mb-3" />}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
        <div>
          <ul className="space-y-1.5">
            {nhap.ds.map((x) => (
              <li key={x.id} className={`flex items-center gap-2 rounded-xl border p-2.5 ${x.id === a?.id ? 'border-primary bg-primary/5' : 'border-line'}`}>
                <button type="button" className="min-w-0 flex-1 text-left" aria-current={x.id === a?.id} onClick={() => setDangXem(x.id)}>
                  <b className="block text-[13px] text-ink">{tenCb(x)}</b>
                  <span className="text-xs text-ink-3">{mucBao(x, nguongCua(nhap, x))} · {x.gio.length ? x.gio.join(', ') : 'chưa chọn giờ'}</span>
                </button>
                <Switch checked={x.bat} onCheckedChange={(v) => suaMot(x.id, { bat: v })} aria-label={`Bật ${tenCb(x)}`} />
              </li>
            ))}
          </ul>
          <Button size="sm" variant="outline" className="mt-2 w-full" onClick={them} disabled={nhap.ds.length >= TOI_DA_CB}><Plus size={14} />Thêm cảnh báo</Button>
        </div>
        {!a || !mt ? <p className="text-sm text-ink-3">Chưa có cảnh báo nào.</p> : (
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
              Báo khi
              <select className="field h-8 w-auto rounded-lg" aria-label="Chỉ số" value={a.chiSo} onChange={(e) => { const c = e.target.value as ChiSoCb, m = CHI_SO_CB[c], bp = m.boPhan.includes(a.boPhan) ? a.boPhan : m.boPhan[0]; sua({ chiSo: c, boPhan: bp, rieng: undefined, ...m.macDinh, team: bp === a.boPhan ? a.team : [] }); }}>
                {CHI_SO_IDS.map((c) => <option key={c} value={c}>{CHI_SO_CB[c].ten}</option>)}
              </select>
              của
              <select className="field h-8 w-auto rounded-lg" aria-label="Bộ phận" value={a.boPhan} onChange={(e) => sua({ boPhan: e.target.value as BoPhanCb, team: [] })}>
                {mt.boPhan.map((b) => <option key={b} value={b}>{TEN_BO_PHAN[b]}</option>)}
              </select>
              {mt.duoi ? 'dưới' : 'từ'}
              <Input type="number" inputMode="decimal" min={0} max={mt.toiDa} step={mt.donVi === '%' ? 0.5 : 1} className="h-8 w-20 num" aria-label="Ngưỡng" value={nguong} onChange={(e) => doiNguong(Number(e.target.value) || 0)} />
              {donVi(a.chiSo)}
              {mt.mau && <>, chỉ xét người có từ <Input type="number" inputMode="numeric" min={1} max={10000} className="h-8 w-20 num" aria-label="Số tối thiểu" value={a.mau} onChange={(e) => sua({ mau: Math.max(0, Math.min(10000, Math.round(Number(e.target.value)) || 0)) })} /> {mt.mau}</>}
            </div>
            <p className="text-xs text-ink-3">{mt.cach}.{laChung(a.chiSo) && !a.rieng && ' Ngưỡng này dùng chung: màu đỏ trên web và báo cáo gửi sếp đổi theo.'}</p>
            {laChung(a.chiSo) && <label className="flex items-center gap-2 text-sm text-ink-2"><Checkbox checked={!!a.rieng} onCheckedChange={(v) => sua(v === true ? { rieng: true, nguong } : { rieng: undefined })} />Ngưỡng riêng, màu đỏ trên web giữ {giaTri(a.chiSo, nhap.nguong[a.chiSo])}</label>}

            <div className="rounded-xl border border-line p-3">
              {nay?.loi ? <ErrorBox error={nay.loi} /> : !tinh ? <SkeletonTable rows={2} cols={2} /> : <>
                <p className="text-sm text-ink"><b className={tinh.bao.length ? 'text-bad' : ''}>Lúc này {tinh.bao.length} trên {tinh.tong} người bị báo</b> <span className="text-xs text-ink-3">số lúc {dt(nay?.so?.luc, true)}</span></p>
                {!!tinh.bao.length && <ul className="mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">{tinh.bao.map((n) => <li key={n.id}><StatusChip tone="red">{n.ten}: {giaTri(a.chiSo, n.v)}{mt.mau ? ` (${n.mau ?? 0} ${mt.mau})` : ''}</StatusChip></li>)}</ul>}
              </>}
            </div>

            <Chon nhan="Team" tatCa="Tất cả team" ds={kho.team.filter((t) => t.boPhan === a.boPhan)} chon={a.team} onChange={(team) => sua({ team })} />
            <Chon nhan="POS" tatCa="Tất cả POS" ds={kho.pos} chon={a.pos} onChange={(pos) => sua({ pos })} />
            <fieldset aria-label="Gửi cho ai" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-2">
              <span className={`${NHAN} w-20`}>Gửi cho</span>
              {([['nhanVien', 'Chính nhân viên đó'], ['leader', 'Leader, mentor của team'], ['sep', 'Sếp']] as const).map(([k, chu]) => <label key={k} className="flex items-center gap-2"><Checkbox checked={a[k]} onCheckedChange={(v) => sua({ [k]: v === true })} />{chu}</label>)}
            </fieldset>
            <fieldset aria-label="Giờ gửi" className="flex flex-wrap items-center gap-1.5">
              <span className={`${NHAN} w-20`}>Giờ gửi</span>
              {GIO_CB.map((g) => { const on = a.gio.includes(g); return <button key={g} type="button" className={chipCls(on)} aria-pressed={on} onClick={() => sua({ gio: (on ? a.gio.filter((x) => x !== g) : [...a.gio, g]).sort() })}>{g}</button>; })}
            </fieldset>

            <div>
              <p className={NHAN}>Tin sẽ gửi{tinh ? `, lúc này tới ${new Set(tinh.tin.map((t) => t.uid)).size} tài khoản` : ''}</p>
              {tinh && !mauTin.length && <p className="mt-1 text-sm text-ink-3">{tinh.bao.length ? 'Chưa có tài khoản nào nhận: chọn người nhận, hoặc tài khoản của họ chưa nối đúng tên trên Pancake.' : 'Không ai bị báo nên không gửi tin nào.'}</p>}
              <div className="mt-1.5 grid gap-2 sm:grid-cols-2">{mauTin.map((t) => <div key={t.vai} className="rounded-xl bg-surface-2 p-3 text-[13px] text-ink"><p className="mb-1 text-xs text-ink-3">{TEN_VAI[t.vai]} · ví dụ {t.ten}</p><p className="whitespace-pre-line">{t.text}</p></div>)}</div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => void thu(a.id)} disabled={!!ban || doi}><Send size={14} />{ban === 'thu' ? 'Đang gửi…' : 'Gửi thử cho tôi'}</Button>
              <Button size="sm" variant="outline" onClick={() => setNhap({ ...nhap, ds: nhap.ds.filter((x) => x.id !== a.id) })} disabled={!!ban}><Trash2 size={14} />Xoá cảnh báo này</Button>
              <span className="text-xs text-ink-3">{doi ? 'Có chỗ chưa lưu. Lưu rồi mới gửi thử được.' : 'Gửi thử chỉ tới app của bạn, không ai khác nhận.'}</span>
            </div>
          </div>
        )}
      </div>
      {!!kho.lichSu.length && <details className="mt-4 border-t border-line pt-3 text-sm text-ink-2"><summary className="cursor-pointer font-semibold text-ink">Lịch sử sửa</summary>
        <ul className="mt-2 space-y-1.5">{kho.lichSu.map((l, i) => <li key={`${l.luc}-${i}`}><span className="text-xs text-ink-3">{dt(l.luc, true)} · {l.boi}</span><br />{l.chu}</li>)}</ul></details>}
    </ChartCard>
  );
}
