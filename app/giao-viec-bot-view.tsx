'use client';

// Cài đặt từng bot báo cáo (Giao việc → Cài đặt báo cáo, anh Vũ 23/12/2026: "phải có phần setting, setting con bot nào tên gì, báo cáo gì,
// chứ như này chung chung không quản lý được"). Trái: danh sách bot. Giữa: tên, hình, giờ, mục, người nhận của bot đang chọn. Phải: xem trước,
// đổi theo từng lần bấm. Tên, hình, giờ, mục lưu bằng nút Lưu; người nhận lưu ngay khi bấm (ghi vào gói của người đó).
import { useEffect, useRef, useState } from 'react';
import { BellOff, Bot, GripVertical, Plus, RefreshCw, RotateCcw, Save, Search, Send, X } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { BOTS, type BotId } from '@/lib/chat/bot';
import { BOT_ICONS, BOT_ICON_TEN, BOT_MAUS, BOT_MAU_TEN, IM_VO_HAN, PHAN_BOT, laBotBaoCao, lanToi, locPhan, macDinhBot, phanBat, type BotCaiDat } from '@/lib/chat/bot-cai-dat';
import { TIME_OPTIONS, WEEKDAY_SHORT, timeLabel } from '@/lib/zalo/report-schedule';
import type { BotNguoi, BotTrang, BotXem, NhanQua } from '@/lib/zalo/bot-may-chu';
import type { Goi } from '@/lib/zalo/goi/goi';
import { BotHinh, mauBot } from './bot-hinh';
import { BotTheXem } from './bot-the-xem';
import { baoGoiDoi, baoLichDoi, ngheGoiDoi, ngheLichDoi } from './goi-doi';
import { Avatar, ChartCard, EmptyState, ErrorBox, SegmentedControl, SkeletonTable, StatusChip, toast } from './ui-kit';
import { workApi } from './giao-viec-view';

const THU = [1, 2, 3, 4, 5, 6, 0];
const QUA: Record<NhanQua, string> = { app: 'Nhận trong app', zalo: 'Nhận qua Zalo', 'chua-mo-app': 'Chưa mở nhận trong app', 'chua-tai-khoan': 'Chưa gắn tài khoản web', 'chua-noi': 'Chưa nối, chưa nhận được' };
const nhanDuoc = (p: BotNguoi) => p.qua === 'app' || p.qua === 'zalo';
const NHOM: Record<BotNguoi['nhom'], string> = { boss: 'Sếp', ngoai: 'Ngoài web', leader: 'Leader', staff: 'Nhân viên' };
const NHOM_THU_TU: BotNguoi['nhom'][] = ['boss', 'ngoai', 'leader', 'staff'];
const vn = (iso: string) => new Date(Date.parse(iso) + 7 * 3600000).toISOString();
const ngay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const giong = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
type Lich = { gioViec: string; hopTruoc: number };

function Vien({ on, onClick, children, disabled, label }: { on: boolean; onClick: () => void; children: React.ReactNode; disabled: boolean; label?: string }) {
  return (
    <button type="button" aria-pressed={on} aria-label={label} disabled={disabled} onClick={onClick}
      className={`tap h-8 min-w-10 rounded-full border px-3 text-[13px] transition-[background-color,border-color,color,transform] duration-[var(--dur)] active:scale-[.96] disabled:cursor-default disabled:active:scale-100 ${on ? 'border-primary bg-tint font-semibold text-primary' : 'border-line bg-surface text-ink-2 hover:border-line-3 hover:bg-surface-2 hover:text-ink'}`}>
      {children}
    </button>
  );
}
const Khoi = ({ ten, phu, children }: { ten: string; phu?: string; children: React.ReactNode }) => (
  <section className="flex flex-col gap-2.5 border-t border-line pt-3.5">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3"><h3 className="m-0 text-[13px] font-bold text-ink">{ten}</h3>{phu && <p className="m-0 text-xs text-ink-3">{phu}</p>}</div>
    {children}
  </section>
);

/** Danh sách mục: tick để gửi, kéo hoặc bấm mũi tên để đổi thứ tự. */
function DanhSachMuc({ id, value, onChange, disabled, xep }: { id: BotId; value: BotCaiDat['phan']; onChange: (v: BotCaiDat['phan']) => void; disabled: boolean; /** Bot tin chữ không xếp thứ tự. */ xep: boolean }) {
  const [keo, setKeo] = useState<string | null>(null), khung = useRef<HTMLUListElement>(null);
  const ten = new Map(PHAN_BOT[id].map((p) => [p.id, p])), con = value.filter((p) => p.bat).length;
  const doi = (tu: number, den: number) => { if (den < 0 || den >= value.length || tu === den) return; const v = [...value], [x] = v.splice(tu, 1); v.splice(den, 0, x); onChange(v); };
  return (
    <ul ref={khung} className="m-0 list-none divide-y divide-line overflow-hidden rounded-xl border border-line p-0">
      {value.map((p, i) => {
        const m = ten.get(p.id)!, khoa = disabled || (p.bat && con === 1);
        return (
          <li key={p.id} className={`flex items-center gap-2 px-2.5 py-2 transition-colors ${keo === p.id ? 'bg-tint-2' : 'bg-surface'}`}>
            <label htmlFor={`muc-${id}-${p.id}`} className={`flex min-w-0 flex-1 items-center gap-2.5 ${khoa ? '' : 'cursor-pointer'}`}>
              <Checkbox id={`muc-${id}-${p.id}`} checked={p.bat} disabled={khoa} onCheckedChange={(on) => onChange(value.map((x) => (x.id === p.id ? { ...x, bat: on === true } : x)))} />
              <span className={`min-w-0 text-[13px] leading-snug ${p.bat ? 'text-ink' : 'text-ink-3'}`}>{m.ten}<span className="block text-[11.5px] text-ink-3">{m.moTa}</span></span>
            </label>
            {xep && !disabled && (
              <button type="button" aria-label={`Đổi chỗ ${m.ten}: kéo, hoặc bấm phím mũi tên lên, xuống`} className="tap grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-ink-4 hover:bg-surface-2 hover:text-ink active:cursor-grabbing"
                onKeyDown={(e) => { if (e.key === 'ArrowUp') { e.preventDefault(); doi(i, i - 1); } else if (e.key === 'ArrowDown') { e.preventDefault(); doi(i, i + 1); } }}
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setKeo(p.id); }}
                onPointerMove={(e) => {
                  if (keo !== p.id || !khung.current) return;
                  // Dòng nào đang nằm dưới ngón tay thì đổi chỗ với dòng đó.
                  const den = [...khung.current.children].findIndex((x) => { const h = x.getBoundingClientRect(); return e.clientY >= h.top && e.clientY < h.bottom; });
                  if (den >= 0) doi(i, den);
                }}
                onPointerUp={() => setKeo(null)} onPointerCancel={() => setKeo(null)}><GripVertical size={16} /></button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ChonNguoi({ bot, ten, nguoi, doiNguoi, dong, ban }: { bot: BotId; ten: string; nguoi: BotNguoi[]; doiNguoi: (p: BotNguoi, nhan: boolean) => void; dong: () => void; ban: string }) {
  const [tim, setTim] = useState('');
  const q = tim.trim().toLocaleLowerCase('vi');
  const list = nguoi.filter((p) => (!q || `${p.ten} ${p.phu}`.toLocaleLowerCase('vi').includes(q)) && !(p.nhom === 'ngoai' && (bot === 'viec' || bot === 'hop')));
  return (
    <Dialog open onOpenChange={(o) => { if (!o) dong(); }}>
      <DialogContent className="flex max-h-[86dvh] flex-col gap-3 p-4 sm:max-w-md">
        <DialogTitle className="pr-10 text-base">Ai nhận {ten}</DialogTitle>
        <DialogDescription className="text-[13px] text-ink-3">Bật là nhận từ lượt gửi kế tiếp, lưu ngay. Người chưa nhận trong app thì mở ở Danh bạ Zalo, mục Kênh gửi báo cáo.</DialogDescription>
        <label className="field flex h-9 items-center gap-2 rounded-lg border border-line px-2.5" htmlFor="bot-tim-nguoi"><Search size={15} className="shrink-0 text-ink-3" /><input id="bot-tim-nguoi" value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm tên hoặc team" className="w-full min-w-0 bg-transparent text-sm text-ink outline-none" /></label>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {NHOM_THU_TU.map((n) => {
            const ds = list.filter((p) => p.nhom === n);
            return ds.length > 0 && (
              <div key={n} className="mb-2"><p className="m-0 py-1 text-xs font-semibold text-ink-3">{NHOM[n]}</p>
                {ds.map((p) => (
                  <label key={p.id} htmlFor={`nhan-${p.id}`} className="tap flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1.5 hover:bg-surface-2">
                    <Avatar name={p.ten} />
                    <span className="min-w-0 flex-1 text-[13px] leading-snug text-ink"><span className="block break-words">{p.ten}</span><span className={`block text-[11.5px] ${nhanDuoc(p) ? 'text-ink-3' : 'text-warn'}`}>{[p.phu, QUA[p.qua]].filter(Boolean).join(' · ')}</span></span>
                    <Switch id={`nhan-${p.id}`} checked={p.bots.includes(bot)} disabled={ban === p.id} onCheckedChange={(on) => doiNguoi(p, on)} />
                  </label>
                ))}
              </div>
            );
          })}
          {!list.length && <EmptyState text="Không có ai khớp." />}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Tạm im mọi bot: 1 giờ, tới 7h sáng mai, tới khi bật lại. */
function TamIm({ dat, ban }: { dat: (den: string) => void; ban: boolean }) {
  const [mo, setMo] = useState(false);
  const mai = () => `${new Date(Date.now() + 31 * 3600000).toISOString().slice(0, 10)}T00:00:00.000Z`;
  const chon: [string, string, () => string][] = [
    ['Trong 1 giờ', '', () => new Date(Date.now() + 3600000).toISOString()], ['Tới 7h sáng mai', '', mai], ['Tới khi tôi bật lại', 'Không tự gửi lại', () => IM_VO_HAN],
  ];
  return (
    <Popover open={mo} onOpenChange={setMo}>
      <PopoverTrigger className="btn tap" disabled={ban}><BellOff size={14} />Tạm im tất cả</PopoverTrigger>
      <PopoverContent align="end" className="w-64 gap-1 p-2 text-[13px]">
        <p className="m-0 px-2 pt-1 text-xs text-ink-3">Mọi bot ngừng gửi cho mọi người. Báo cáo bị lỡ không gửi bù.</p>
        {chon.map(([ten, phu, den]) => (
          <button key={ten} type="button" className="tap flex w-full items-baseline justify-between gap-2 rounded-lg px-2 py-2 text-left text-ink hover:bg-surface-2" onClick={() => { setMo(false); dat(den()); }}>
            {ten}{phu && <span className="text-[11.5px] text-ink-3">{phu}</span>}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

export function GiaoViecBot() {
  const [d, setD] = useState<BotTrang | null>(null), [error, setError] = useState('');
  const [sel, setSel] = useState<BotId>('tong');
  /** Bản đang chỉnh của từng bot, chưa lưu. */
  const [nhap, setNhap] = useState<Partial<Record<BotId, BotCaiDat>>>({}), [lich, setLich] = useState<Partial<Lich>>({});
  const [xem, setXem] = useState<Record<string, BotXem | { loi: string }>>({}), [busy, setBusy] = useState(''), [chon, setChon] = useState(false), [ban, setBan] = useState(''), [hoi, setHoi] = useState(false);
  const tai = () => void workApi<BotTrang>('/api/giao-viec/bot').then((x) => { setD(x); setError(''); }, (e: Error) => setError(e.message));
  useEffect(tai, []);
  // Khung Gói từng người vừa lưu: đọc lại ai nhận bot nào, giữ nguyên phần bot đang chỉnh dở.
  useEffect(() => ngheGoiDoi((x) => { if (x.tu === 'goi') tai(); }), []);
  useEffect(() => ngheLichDoi((x) => { if (x.tu === 'chung') { setLich({}); tai(); } }), []);
  const bot = d?.bots.find((b) => b.id === sel), c = nhap[sel] ?? bot?.caiDat, dangAnh = c?.kieu === 'anh' || (d ? !d.the : false);
  const khoaXem = `${sel}${dangAnh && laBotBaoCao(sel) ? ':anh' : ''}`, coXem = !!xem[khoaXem], sanSang = !!d;
  useEffect(() => {
    if (!sanSang || coXem) return;
    void workApi<BotXem>(`/api/giao-viec/bot/xem?id=${sel}${khoaXem.endsWith(':anh') ? '&kieu=anh' : ''}`).then((x) => setXem((o) => ({ ...o, [khoaXem]: x })), (e: Error) => setXem((o) => ({ ...o, [khoaXem]: { loi: e.message } })));
  }, [sel, khoaXem, coXem, sanSang]);
  const dangXem = xem[khoaXem];
  const the = dangXem && 'the' in dangXem && dangXem.the && c ? locPhan(dangXem.the, c) : null;
  if (!d || !bot || !c) return <ChartCard icon={Bot} title="Bot báo cáo">{error ? <ErrorBox error={error} onRetry={tai} /> : <SkeletonTable rows={6} />}</ChartCard>;

  const khoa = !d.owner || busy !== '', baoCao = laBotBaoCao(sel);
  const lichNay: Lich = { gioViec: lich.gioViec ?? d.lich.gioViec, hopTruoc: lich.hopTruoc ?? d.lich.hopTruoc };
  const doiLich = sel === 'viec' ? lichNay.gioViec !== d.lich.gioViec : sel === 'hop' ? lichNay.hopTruoc !== d.lich.hopTruoc : false;
  const doi = !giong(c, bot.caiDat) || doiLich;
  const sua = (p: Partial<BotCaiDat>) => setNhap((x) => ({ ...x, [sel]: { ...c, ...p } }));
  const nguoiCua = (id: BotId) => d.nguoi.filter((p) => p.bots.includes(id));
  const nhan = nguoiCua(sel), toi = nhan.filter(nhanDuoc).length;
  const luc = vn(d.now), gioTin = sel === 'viec' ? [lichNay.gioViec] : bot.gio;
  // Đang tạm im: lần gửi tới tính từ lúc hết im (mốc đúng giờ hết im vẫn gửi nên lùi 1 phút).
  const im = d.imDen, tu = im && im !== IM_VO_HAN ? vn(new Date(Date.parse(im) - 60000).toISOString()) : luc;
  const lan = im !== IM_VO_HAN && (baoCao || sel === 'viec') ? lanToi(baoCao ? c : { ...c, gio: null }, gioTin, tu.slice(0, 10), tu.slice(11, 16)) : null;
  const imChu = im && im !== IM_VO_HAN ? `tới ${timeLabel(vn(im).slice(11, 16))} ${vn(im).slice(0, 10) === luc.slice(0, 10) ? 'hôm nay' : `ngày ${ngay(vn(im))}`}` : 'tới khi bật lại';
  const lanChu = lan && `${timeLabel(lan.time)} ${lan.day === luc.slice(0, 10) ? 'hôm nay' : `ngày ${ngay(lan.day)}`}`;
  const tinhTrang = (id: BotId, x: BotCaiDat): { chu: string; tone: 'green' | 'gray' | 'orange' } => !x.bat ? { chu: 'Đang tắt', tone: 'gray' } : im ? { chu: 'Đang tạm im', tone: 'orange' }
    : laBotBaoCao(id) && !d.lich.guiSep ? { chu: 'Lịch chung đang tắt', tone: 'orange' }
      : !nguoiCua(id).some(nhanDuoc) ? { chu: 'Chưa ai nhận', tone: 'orange' } : { chu: 'Đang chạy', tone: 'green' };
  const tt = tinhTrang(sel, c);
  const gioChu = (id: BotId, x: BotCaiDat, gio: string[]) => id === 'viec' ? timeLabel(d.lich.gioViec) : id === 'hop' ? `trước họp ${d.lich.hopTruoc} phút` : id === 'canh-bao' ? 'khi có người chốt thấp'
    : (x.gio ?? gio).filter((t) => t !== d.lich.homQua).map(timeLabel).join(', ');

  const chay = async (ten: string, viec: () => Promise<string>) => { setBusy(ten); try { toast(await viec()); } catch (e) { toast((e as Error).message, { kind: 'error' }); } finally { setBusy(''); } };
  const luu = () => chay('luu', async () => {
    const r = await workApi<{ caiDat: BotCaiDat; phong: boolean }>('/api/giao-viec/bot', 'PUT', { id: sel, caiDat: c, lich: sel === 'viec' ? { gioViec: lichNay.gioViec } : sel === 'hop' ? { hopTruoc: lichNay.hopTruoc } : undefined });
    setD({ ...d, bots: d.bots.map((b) => (b.id === sel ? { ...b, caiDat: r.caiDat } : b)), lich: { ...d.lich, ...lichNay } });
    setNhap(({ [sel]: _bo, ...x }) => x); setLich({});
    if (doiLich) baoLichDoi({ ...lichNay, tu: 'bot' });
    return `Đã lưu ${r.caiDat.ten}.${r.phong ? '' : ' Tên và hình trong app đổi theo trong khoảng 10 phút.'}`;
  });
  const thu = () => chay('thu', async () => {
    const r = await workApi<{ kieu: 'the' | 'anh' | 'chu' }>('/api/giao-viec/bot/thu', 'POST', { id: sel, caiDat: c });
    return `Đã gửi thử vào app của bạn${r.kieu === 'anh' && c.kieu === 'the' ? ', dạng ảnh vì máy chủ nhắn tin chưa nhận thẻ' : ''}. Không ai khác nhận.`;
  });
  const datIm = (den: string | null) => chay('im', async () => {
    const r = await workApi<{ imDen: string | null }>('/api/giao-viec/bot/im', 'POST', { den });
    setD((x) => x && { ...x, imDen: r.imDen });
    return r.imDen ? 'Đã tạm im mọi bot.' : 'Các bot gửi lại từ mốc kế tiếp.';
  });
  const hoiSo = () => {
    setHoi(true);
    void workApi<{ the: BotXem['the']; luc: string }>(`/api/giao-viec/bot/so?id=${sel}`).then((r) => setXem((o) => ({ ...o, [khoaXem]: { the: r.the, anh: null, tin: [], luc: r.luc } })), (e: Error) => toast(e.message, { kind: 'error' })).finally(() => setHoi(false));
  };
  const doiNguoi = (p: BotNguoi, on: boolean) => {
    setBan(p.id);
    void workApi<{ bots: BotId[]; goi: Goi }>('/api/giao-viec/bot/nguoi', 'POST', { bot: sel, nguoi: p.id, nhan: on })
      .then((r) => { setD((x) => x && { ...x, nguoi: x.nguoi.map((y) => (y.id === p.id ? { ...y, bots: r.bots } : y)) }); baoGoiDoi({ id: p.id, goi: r.goi, tu: 'bot' }); toast(on ? `${p.ten} nhận ${c.ten} từ lượt kế tiếp.` : `${p.ten} không nhận ${c.ten} nữa.`); })
      .catch((e: Error) => toast(e.message, { kind: 'error' })).finally(() => setBan(''));
  };

  return (
    <ChartCard icon={Bot} title="Bot báo cáo" subtitle="Mỗi bot báo một loại: đặt tên, hình, giờ gửi, nội dung và người nhận"
      action={d.owner && !im ? <TamIm ban={khoa} dat={(den) => void datIm(den)} /> : undefined}>
      {im && (
        <output className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-warn-bg px-3 py-2.5 text-[13px] text-ink">
          <BellOff size={16} className="shrink-0 text-warn" /><span className="min-w-0 flex-1"><b>Mọi bot đang tạm im {imChu}.</b> Không ai nhận báo cáo, nhắc việc, cảnh báo.</span>
          {d.owner && <button type="button" className="btn tap" disabled={khoa} onClick={() => void datIm(null)}>Bật lại</button>}
        </output>
      )}
      <div className="grid gap-4 lg:grid-cols-[232px_minmax(0,1fr)] xl:grid-cols-[232px_minmax(0,1fr)_330px]">
        <ul className="m-0 grid list-none grid-cols-2 content-start gap-1 p-0 lg:grid-cols-1" aria-label="Danh sách bot">
          {d.bots.map((b) => {
            const x = nhap[b.id] ?? b.caiDat, t = tinhTrang(b.id, x), on = b.id === sel;
            return (
              <li key={b.id} className="min-w-0">
                <button type="button" aria-current={on ? 'true' : undefined} onClick={() => setSel(b.id)}
                  className={`tap flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors duration-[var(--dur)] ${on ? 'bg-tint' : 'hover:bg-surface-2'}`}>
                  <BotHinh icon={x.icon} mau={x.mau} size={38} tat={!x.bat} />
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className={`block text-[13px] break-words ${on ? 'font-bold text-ink' : 'font-semibold text-ink'}`}>{x.ten}{nhap[b.id] && !giong(nhap[b.id], b.caiDat) && <span className="text-warn" title="Có thay đổi chưa lưu"> •</span>}</span>
                    <span className={`block text-[11.5px] ${t.tone === 'orange' ? 'text-warn' : 'text-ink-3'}`}>{t.tone === 'green' ? gioChu(b.id, x, b.gio) : t.chu}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="min-w-0 space-y-3.5 lg:border-l lg:border-line lg:pl-4">
          <div className="flex flex-wrap items-center gap-3">
            <BotHinh icon={c.icon} mau={c.mau} size={54} tat={!c.bat} />
            <div className="min-w-[180px] flex-1 space-y-1">
              <label htmlFor="bot-ten" className="sr-only">Tên bot</label>
              <Input id="bot-ten" value={c.ten} maxLength={30} disabled={khoa} onChange={(e) => sua({ ten: e.target.value })} className="h-9 max-w-xs text-[15px] font-bold" />
              <p className="m-0 flex flex-wrap items-center gap-1.5 text-xs text-ink-3"><StatusChip tone={tt.tone}>{tt.chu}</StatusChip>{BOTS[sel].title}{c.bat && lanChu ? ` · lần tới ${lanChu}` : ''}</p>
            </div>
            <label htmlFor="bot-bat" className="tap flex cursor-pointer items-center gap-2 text-[13px] text-ink-2">{c.bat ? 'Đang bật' : 'Đang tắt'}<Switch id="bot-bat" checked={c.bat} disabled={khoa} onCheckedChange={(bat) => sua({ bat })} /></label>
          </div>

          <Khoi ten="Hình và màu" phu="Hiện ở phòng chat và thông báo trong app">
            <fieldset className="m-0 flex flex-wrap gap-1.5 border-0 px-0.5 py-0"><legend className="sr-only">Hình của bot</legend>
              {BOT_ICONS.map((i) => (
                <button key={i} type="button" aria-pressed={c.icon === i} aria-label={BOT_ICON_TEN[i]} title={BOT_ICON_TEN[i]} disabled={khoa} onClick={() => sua({ icon: i })}
                  className={`tap rounded-[13px] p-0.5 transition-transform duration-[var(--dur)] active:scale-95 ${c.icon === i ? 'ring-2 ring-primary' : 'opacity-60 hover:opacity-100'}`}><BotHinh icon={i} mau={c.mau} size={34} /></button>
              ))}
            </fieldset>
            <fieldset className="m-0 flex flex-wrap gap-2 border-0 px-1 py-0"><legend className="sr-only">Màu của bot</legend>
              {BOT_MAUS.map((m) => (
                <button key={m} type="button" aria-pressed={c.mau === m} aria-label={BOT_MAU_TEN[m]} title={BOT_MAU_TEN[m]} disabled={khoa} onClick={() => sua({ mau: m })}
                  className={`tap grid size-8 place-items-center rounded-full ${c.mau === m ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface' : ''}`}><span className="block size-6 rounded-full" style={{ background: mauBot(m) }} /></button>
              ))}
            </fieldset>
          </Khoi>

          <Khoi ten="Gửi lúc nào" phu={baoCao && d.owner ? 'Mốc giờ thêm, bớt ở lịch chung bên dưới' : undefined}>
            {baoCao && (
              <fieldset className="m-0 flex flex-wrap gap-1.5 border-0 p-0"><legend className="sr-only">Giờ gửi</legend>
                {bot.gio.map((t) => { const gio = c.gio ?? bot.gio, on = gio.includes(t), hq = t === d.lich.homQua; return <Vien key={t} on={on} disabled={khoa || (on && gio.length === 1)} label={hq ? `${timeLabel(t)}, số trọn ngày hôm qua` : timeLabel(t)} onClick={() => { const v = on ? gio.filter((x) => x !== t) : [...gio, t].sort(); sua({ gio: bot.gio.every((x) => v.includes(x)) ? null : v }); }}>{timeLabel(t)}{hq && <span className="ml-1 text-[11px] font-normal opacity-80">hôm qua</span>}</Vien>; })}
              </fieldset>
            )}
            {sel === 'viec' && <label htmlFor="bot-gio-viec" className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2">Mỗi ngày lúc<NativeSelect id="bot-gio-viec" className="w-28" value={lichNay.gioViec} disabled={khoa} onChange={(e) => setLich({ gioViec: e.target.value })}>{TIME_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}</NativeSelect></label>}
            {sel === 'hop' && <label htmlFor="bot-hop-truoc" className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2">Trước giờ họp<NativeSelect id="bot-hop-truoc" className="w-28" value={String(lichNay.hopTruoc)} disabled={khoa} onChange={(e) => setLich({ hopTruoc: Number(e.target.value) })}>{[...new Set([15, 30, 45, 60, 90, 120, lichNay.hopTruoc])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n} phút</option>)}</NativeSelect></label>}
            {sel === 'canh-bao' && <p className="m-0 text-[13px] text-ink-2">{d.lich.canhTu ? `Xét 15 phút một lần, từ ${d.lich.canhTu} đến ${d.lich.canhToi}.` : 'Báo ngay khi có.'}</p>}
            <fieldset className="m-0 flex flex-wrap gap-1.5 border-0 p-0"><legend className="sr-only">Ngày gửi</legend>
              {THU.map((t) => { const on = c.thu.includes(t); return <Vien key={t} on={on} disabled={khoa || (on && c.thu.length === 1)} onClick={() => sua({ thu: on ? c.thu.filter((x) => x !== t) : [...c.thu, t].sort((a, b) => a - b) })}>{WEEKDAY_SHORT[t]}</Vien>; })}
            </fieldset>
          </Khoi>

          <Khoi ten="Báo cáo những gì" phu={baoCao && d.owner ? 'Kéo để đổi thứ tự trong thẻ' : undefined}>
            <DanhSachMuc id={sel} value={c.phan} onChange={(phan) => sua({ phan })} disabled={khoa} xep={baoCao} />
            {baoCao && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-ink-2">Gửi dạng
                <SegmentedControl size="sm" ariaLabel="Dạng tin" value={c.kieu} options={[{ value: 'the', label: 'Thẻ bấm được' }, { value: 'anh', label: 'Ảnh' }]} onChange={(kieu) => { if (!khoa) sua({ kieu }); }} />
                {c.kieu === 'anh' && <span className="text-xs text-ink-3">Ảnh luôn đủ mọi mục, không chuyển tiếp từng phần được.</span>}
              </div>
            )}
          </Khoi>

          <Khoi ten={`Ai nhận (${nhan.length})`} phu={nhan.length > toi ? `${toi} người nhận được, ${nhan.length - toi} người chưa` : undefined}>
            <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
              {nhan.map((p) => (
                <li key={p.id} title={QUA[p.qua]} className={`flex max-w-full items-center gap-1.5 rounded-full border py-1 pr-1 pl-1 text-[13px] ${nhanDuoc(p) ? 'border-line text-ink' : 'border-dashed border-line-3 text-ink-3'}`}>
                  <Avatar name={p.ten} size="sm" /><span className="min-w-0 break-words">{p.ten}</span>
                  {d.owner ? <button type="button" className="tap grid size-6 place-items-center rounded-full text-ink-3 hover:bg-surface-3 hover:text-ink" aria-label={`Bỏ ${p.ten}`} disabled={ban === p.id} onClick={() => doiNguoi(p, false)}><X size={13} /></button> : <span className="w-1.5" />}
                </li>
              ))}
              {d.owner && <li><button type="button" className="btn tap rounded-full" onClick={() => setChon(true)}><Plus size={14} />Thêm người</button></li>}
            </ul>
            {!nhan.length && <p className="m-0 text-[13px] text-ink-3">Chưa ai nhận bot này.</p>}
            {bot.team > 0 && <p className="m-0 text-xs text-ink-3">{bot.team} người còn nhận báo cáo team từ bot này. Giờ và nội dung báo cáo team chỉnh ở phần dưới trang.</p>}
          </Khoi>

          {bot.lanGui.length > 0 && (
            <Khoi ten="Đã gửi gần đây">
              <ul className="m-0 grid list-none gap-x-4 gap-y-1 p-0 text-[12.5px] text-ink-2 sm:grid-cols-2">
                {bot.lanGui.slice(0, 6).map((l) => { const t = vn(l.at); return <li key={l.at} className="flex justify-between gap-2"><span className="tabular-nums">{ngay(t)} {t.slice(11, 16)}</span><span className={l.loi ? 'text-bad' : ''}>{l.nguoi} người{l.loi ? `, ${l.loi} chưa tới` : ''} · {l.kieu === 'the' ? 'thẻ' : l.kieu === 'anh' ? 'ảnh' : 'tin chữ'}</span></li>; })}
              </ul>
            </Khoi>
          )}

          {d.owner && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3.5">
              <button type="button" className="btn primary" disabled={khoa || !doi} onClick={() => void luu()}><Save size={14} />{busy === 'luu' ? 'Đang lưu…' : 'Lưu'}</button>
              <button type="button" className="btn" disabled={khoa} onClick={() => void thu()}><Send size={14} />{busy === 'thu' ? 'Đang gửi…' : 'Gửi thử cho tôi'}</button>
              {doi && <button type="button" className="btn ghost" disabled={khoa} onClick={() => { setNhap(({ [sel]: _bo, ...x }) => x); setLich({}); }}>Bỏ thay đổi</button>}
              {!giong(c, macDinhBot(sel)) && <button type="button" className="btn ghost" disabled={khoa} onClick={() => sua(macDinhBot(sel))}><RotateCcw size={14} />Về mặc định</button>}
            </div>
          )}
        </div>

        <aside className="min-w-0 lg:col-start-2 lg:pl-4 xl:col-start-3 xl:pl-0" aria-label="Xem trước">
          <div className="rounded-2xl bg-surface-2 p-3">
            <div className="mb-2 flex items-center gap-2"><BotHinh icon={c.icon} mau={c.mau} size={28} tat={!c.bat} /><div className="min-w-0 leading-tight"><b className="block truncate text-[13px] text-ink">{c.ten || 'Chưa đặt tên'}</b><span className="text-[11.5px] text-ink-3">Xem trước{dangXem && 'luc' in dangXem && dangXem.luc ? `, số lúc ${vn(dangXem.luc).slice(11, 16)} ngày ${ngay(vn(dangXem.luc))}` : baoCao ? '' : ', số mẫu'}</span></div>
              {baoCao && !dangAnh && <button type="button" className={`btn sm tap ml-auto shrink-0 ${hoi ? 'is-busy' : ''}`} disabled={hoi} title="Tính số từ 0h tới lúc này, không gửi cho ai" onClick={hoiSo}><RefreshCw size={13} />{hoi ? 'Đang tính…' : 'Số lúc này'}</button>}
            </div>
            {!dangXem ? <SkeletonTable rows={5} cols={2} /> : 'loi' in dangXem ? <ErrorBox error={dangXem.loi} />
              // Ảnh PNG vẽ sẵn của web theo mã, không qua next/image.
              // eslint-disable-next-line next/no-img-element
              : dangXem.anh ? <img src={`/api/zalo/anh/${dangXem.anh}`} alt={`Ảnh báo cáo của ${c.ten}`} className="block w-full rounded-xl border border-line" />
                : the ? <BotTheXem b={the} />
                  : dangXem.tin.length ? <div className="space-y-2">{dangXem.tin.filter((t) => phanBat(c, t.phan)).map((t) => <pre key={t.phan} className="m-0 rounded-2xl rounded-tl-md border border-line bg-surface p-3 font-sans text-[12.5px] leading-relaxed break-words whitespace-pre-wrap text-ink">{t.tin}</pre>)}</div>
                    : <EmptyState text="Chưa có số báo cáo nào trong 3 ngày qua để xem trước." />}
          </div>
        </aside>
      </div>
      {chon && <ChonNguoi bot={sel} ten={c.ten} nguoi={d.nguoi} doiNguoi={doiNguoi} dong={() => setChon(false)} ban={ban} />}
    </ChartCard>
  );
}
