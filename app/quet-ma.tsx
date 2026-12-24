'use client';

// Nút "Quét voucher" (anh Vũ duyệt 24/12/2026: "làm sao để mã qr này vào app quét ra được"): mở camera, đọc QR ở mặt sau tờ, báo ngay dùng được
// hay không. QR in 13 mm, chứa đúng chữ của mã. Android dùng bộ đọc có sẵn của trình duyệt; iPhone dùng ZXing (WebAssembly, tải từ chính web này,
// chỉ khi mở camera). Đã đo trên tờ in thật: chỗ thiếu sáng jsQR đọc trượt hết, ZXing vẫn đọc được.
// Hình camera chỉ nằm trong máy; chỉ chữ đọc được mới gửi lên để kiểm mã. Máy không cho mở camera thì chụp ảnh hoặc gõ 6 ký tự cuối.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Copy, Flashlight, ScanLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { KetQuaKiem } from '@/lib/voucher/thao-tac';
import { chonQr, laQrVoucher, oGiua, type QrThay } from '@/lib/voucher/vung-quet';
import { apiGet } from './api-fetch';
import { KetQua, O_NHAP, cauLoi, chep, usePhat } from './voucher-chung';

type MayDoc = (video: HTMLVideoElement) => Promise<string | null>;
type Detector = { detect: (v: CanvasImageSource) => Promise<{ rawValue: string; boundingBox: DOMRectReadOnly }[]> };
type DetectorClass = { new (o: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> };
const NGHI_MS = 90;
/** Bấm "Quét tờ khác" mà tờ cũ còn trước camera: chờ chừng này rồi mới đọc lại đúng tờ đó. */
const DOI_TO_MS = 2500;
const THIEU_BO_DOC = 'thieu-bo-doc';

let zxing: Promise<(hinh: ImageData) => Promise<QrThay[]>> | null = null;
const boZxing = () => (zxing ??= (async () => {
  const [{ prepareZXingModule, readBarcodes }, { default: tep }] = await Promise.all([import('zxing-wasm/reader'), import('zxing-wasm/reader/zxing_reader.wasm?url')]);
  const r = await fetch(tep);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  await prepareZXingModule({ overrides: { wasmBinary: await r.arrayBuffer() }, fireImmediately: true });
  return async (hinh: ImageData) => (await readBarcodes(hinh, { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 8 }))
    .map(({ text, position: p }) => ({ chu: text, x: (p.topLeft.x + p.bottomRight.x) / 2, y: (p.topLeft.y + p.bottomRight.y) / 2 }));
})().catch((e: unknown) => { zxing = null; console.error('bộ đọc QR', e); throw new Error(THIEU_BO_DOC); }));

async function docBangZxing(): Promise<MayDoc> {
  const doc = await boZxing(), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  return async (video) => {
    if (!ctx || !video.videoWidth) return null;
    const o = oGiua(video.videoWidth, video.videoHeight);
    if (canvas.width !== o.canh) { canvas.width = o.canh; canvas.height = o.canh; }
    ctx.drawImage(video, o.x, o.y, o.canh, o.canh, 0, 0, o.canh, o.canh);
    return chonQr(await doc(ctx.getImageData(0, 0, o.canh, o.canh)), o.canh, o.canh);
  };
}
/** Bộ đọc có sẵn nếu máy có; hỏng giữa chừng thì chuyển sang ZXing. */
async function mayDoc(): Promise<MayDoc> {
  const Cls = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (!Cls || !(await Cls.getSupportedFormats().catch(() => [] as string[])).includes('qr_code')) return docBangZxing();
  const may = new Cls({ formats: ['qr_code'] });
  let thay: MayDoc | null = null;
  return async (video) => {
    if (thay) return thay(video);
    try { return chonQr((await may.detect(video)).map(({ rawValue, boundingBox: b }) => ({ chu: rawValue, x: b.x + b.width / 2, y: b.y + b.height / 2 })), video.videoWidth, video.videoHeight, true); }
    catch { thay = await docBangZxing(); return null; }
  };
}
/** Đọc QR trong một ảnh chụp: ảnh thu vừa trước, không ra thì đọc ở độ nét gốc. */
async function docAnh(tep: File): Promise<string | null> {
  const [doc, anh] = await Promise.all([boZxing(), createImageBitmap(tep)]), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  try {
    for (const toi of [1800, 4000]) {
      const tyLe = Math.min(1, toi / Math.max(anh.width, anh.height)), w = Math.max(1, Math.round(anh.width * tyLe)), h = Math.max(1, Math.round(anh.height * tyLe));
      if (!ctx) return null;
      canvas.width = w; canvas.height = h;
      ctx.drawImage(anh, 0, 0, w, h);
      const chu = chonQr(await doc(ctx.getImageData(0, 0, w, h)), w, h);
      if (chu || tyLe === 1) return chu;
    }
    return null;
  } finally { anh.close(); }
}

const cauCamera = (e: unknown) => {
  const ten = e instanceof DOMException ? e.name : '';
  if (e instanceof Error && e.message === THIEU_BO_DOC) return 'Chưa tải được bộ đọc QR. Xem lại mạng rồi mở lại, hoặc gõ 6 ký tự cuối.';
  if (ten === 'NotAllowedError' || ten === 'SecurityError') return 'Trình duyệt chưa được phép dùng camera. Bật quyền Camera cho trang này, hoặc chụp ảnh tờ voucher.';
  if (ten === 'NotReadableError') return 'Camera đang bận ở ứng dụng khác. Đóng ứng dụng đó rồi mở lại, hoặc chụp ảnh tờ voucher.';
  return 'Không mở được camera ở đây. Chụp ảnh tờ voucher hoặc gõ 6 ký tự cuối.';
};

/** Khung camera đọc QR. `nghi` = đang xem kết quả: vẫn giữ camera, thôi đọc. */
function KhungCamera({ nghi, thay }: { nghi: boolean; thay: (chu: string) => void }) {
  const video = useRef<HTMLVideoElement>(null), luong = useRef<MediaStream | null>(null), nghiRef = useRef(nghi), thayRef = useRef(thay), truoc = useRef({ chu: '', moLai: 0 });
  const [loi, setLoi] = useState<string | null>(null), [san, setSan] = useState(false), [den, setDen] = useState<boolean | null>(null), [lac, setLac] = useState(false);
  useEffect(() => { thayRef.current = thay; });
  useEffect(() => { nghiRef.current = nghi; if (!nghi) truoc.current.moLai = Date.now(); }, [nghi]);
  useEffect(() => {
    let het = false, hen = 0;
    const tat = () => { clearTimeout(hen); luong.current?.getTracks().forEach((t) => t.stop()); luong.current = null; };
    const mo = async () => {
      setLoi(null); setSan(false); setDen(null);
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotSupportedError');
        const [s, doc] = await Promise.all([navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }), mayDoc()]);
        const v = video.current;
        if (het || !v) { s.getTracks().forEach((t) => t.stop()); return; }
        luong.current = s;
        const track = s.getVideoTracks()[0], kha = (track.getCapabilities?.() ?? {}) as { torch?: boolean; zoom?: { max: number } };
        // Phóng 2 lần để không phải dí sát tờ: sát quá thì camera không lấy nét được.
        if ((kha.zoom?.max ?? 1) >= 2) await track.applyConstraints({ advanced: [{ zoom: 2 } as MediaTrackConstraintSet] }).catch(() => undefined);
        v.srcObject = s;
        await v.play().catch(() => undefined);
        if (het) return;
        setSan(true); if (kha.torch) setDen(false);
        let lacLuc = 0;
        const quet = async () => {
          if (het || luong.current !== s) return;
          const chu = nghiRef.current ? null : await doc(v).catch(() => null);
          if (het || luong.current !== s) return;
          const vuaXem = chu === truoc.current.chu && Date.now() - truoc.current.moLai < DOI_TO_MS;
          // QR của thứ khác (bao hàng, phiếu gửi) lướt qua khung: chỉ nhắc, vẫn quét tiếp.
          if (chu && !laQrVoucher(chu)) lacLuc = Date.now();
          else if (chu && !nghiRef.current && !vuaXem) { navigator.vibrate?.(60); nghiRef.current = true; truoc.current.chu = chu; thayRef.current(chu); }
          setLac(Date.now() - lacLuc < 2000);
          hen = window.setTimeout(() => void quet(), NGHI_MS);
        };
        void quet();
      } catch (e) { if (!het) setLoi(cauCamera(e)); }
    };
    // Chuyển sang ứng dụng khác thì tắt camera, quay lại thì mở lại.
    const doi = () => { if (document.visibilityState === 'hidden') { tat(); setSan(false); } else if (!luong.current) void mo(); };
    void mo();
    document.addEventListener('visibilitychange', doi);
    return () => { het = true; document.removeEventListener('visibilitychange', doi); tat(); };
  }, []);
  const batDen = () => {
    const moi = !den;
    void luong.current?.getVideoTracks()[0]?.applyConstraints({ advanced: [{ torch: moi } as MediaTrackConstraintSet] }).then(() => setDen(moi), () => setDen(null));
  };
  if (loi) return <p className="rounded-2xl border border-warn/40 bg-warn-bg p-3.5 text-[13.5px] leading-snug text-warn" role="alert">{loi}</p>;
  return (
    // Có kết quả rồi thì khung hình co lại, nhường chỗ cho kết quả và ô số đơn: điện thoại không phải cuộn.
    <div className={`relative w-full overflow-hidden rounded-2xl bg-[#0B1711] transition-[height] duration-[var(--dur)] ${nghi ? 'h-[20dvh] min-h-28' : 'h-[min(46dvh,86vw)]'}`}>
      <video ref={video} playsInline muted aria-label="Hình từ camera" className={`size-full object-cover transition-opacity duration-300 ${san ? 'opacity-100' : 'opacity-0'}`} />
      <div aria-hidden="true" className={`pointer-events-none absolute left-1/2 top-1/2 aspect-square -translate-x-1/2 -translate-y-1/2 border-[3px] border-[#B7E36F] shadow-[0_0_0_999px_rgba(6,18,12,.42)] ${nghi ? 'h-[72%] rounded-2xl' : 'h-1/2 rounded-[22px]'}`}>
        {san && !nghi && <span className="absolute inset-x-3 top-1/2 h-[3px] rounded-full bg-[#B7E36F] motion-safe:animate-[quet-qr_1.8s_ease-in-out_infinite]" />}
      </div>
      <p className={`absolute inset-x-0 bottom-2.5 px-4 text-center text-[13px] font-medium text-white ${nghi ? 'sr-only' : ''}`}>{!san ? 'Đang mở camera…' : lac ? 'QR này không phải voucher' : 'Lật mặt sau của tờ, đưa ô QR vào khung'}</p>
      {den !== null && (
        <button type="button" aria-pressed={den} onClick={batDen} className={`absolute right-2.5 top-2.5 grid size-11 place-items-center rounded-full ${den ? 'bg-[#B7E36F] text-[#0F2318]' : 'bg-black/45 text-white'}`}>
          <Flashlight size={19} aria-hidden="true" /><span className="sr-only">Đèn pin</span>
        </button>
      )}
    </div>
  );
}

const KHONG_PHAI: KetQuaKiem = { mau: 'luu_y', tieuDe: 'QR này không phải mã voucher', dong: ['Quét ô QR ở mặt sau của tờ voucher.'], ma: null, ghiChu: null, phatDuoc: false };
const KHONG_THAY: KetQuaKiem = { mau: 'luu_y', tieuDe: 'Chưa đọc được QR trong ảnh', dong: ['Chụp mặt sau của tờ, gần hơn, đủ sáng, thấy trọn ô QR. Hoặc gõ 6 ký tự cuối ở mặt trước.'], ma: null, ghiChu: null, phatDuoc: false };

export function QuetVoucher({ dong, xong }: { dong: () => void; xong: () => void }) {
  const [kq, setKq] = useState<KetQuaKiem | null>(null), [dang, setDang] = useState(false), [tay, setTay] = useState(''), [don, setDon] = useState('');
  const p = usePhat(xong), xoaPhat = p.xoa, lan = useRef(0), dau = useRef<HTMLDivElement>(null), tep = useRef<HTMLInputElement>(null);
  const kiem = useCallback(async (chu: string) => {
    const so = ++lan.current;
    setDang(true); xoaPhat(); setDon('');
    const r = laQrVoucher(chu) ? await apiGet<KetQuaKiem>(`/api/voucher/kiem?q=${encodeURIComponent(chu.trim())}`, new AbortController().signal)
      .catch((e): KetQuaKiem => ({ ...KHONG_PHAI, mau: 'xau', tieuDe: 'Chưa kiểm được mã', dong: [cauLoi(e)] })) : KHONG_PHAI;
    if (so === lan.current) { setKq(r); setDang(false); }
  }, [xoaPhat]);
  const lai = () => { lan.current++; setKq(null); setDang(false); setTay(''); setDon(''); xoaPhat(); };
  const chup = async (f: File | undefined) => {
    if (!f) return;
    setDang(true);
    const chu = await docAnh(f).catch((e: unknown) => e as Error);
    if (typeof chu === 'string') await kiem(chu); else { setKq(chu?.message === THIEU_BO_DOC ? { ...KHONG_THAY, dong: [cauCamera(chu)] } : KHONG_THAY); setDang(false); }
  };
  const gui = (pos?: string) => { if (kq?.ma && don.trim()) void p.phat(kq.ma, don, pos); };
  const daPhat = p.kq?.ok;
  return (
    <Dialog open onOpenChange={(o) => { if (!o) dong(); }}>
      <DialogContent initialFocus={dau} className="max-h-[calc(100dvh-1.5rem)] auto-rows-max gap-3 overflow-y-auto sm:max-w-md">
        {/* Con trỏ đứng ở đầu khung, không đứng ở ô gõ mã: trên điện thoại bàn phím bật lên là che mất camera. */}
        <div ref={dau} tabIndex={-1} className="pr-8 outline-none">
          <DialogTitle>Quét voucher</DialogTitle>
          <DialogDescription className="mt-1 text-[13px]">Ô QR ở mặt sau của tờ, mã chữ ở mặt trước.</DialogDescription>
        </div>
        <KhungCamera nghi={!!kq || dang} thay={(chu) => void kiem(chu)} />
        {dang && <output className="block text-[13px] text-ink-3">Đang kiểm mã…</output>}
        {!dang && kq && !daPhat && (
          <KetQua mau={kq.mau} tieuDe={kq.tieuDe} dong={[...(kq.ma ? [kq.ma] : []), ...kq.dong]}>
            {kq.ghiChu && !kq.phatDuoc && <Button size="sm" onClick={() => void chep(kq.ghiChu!, 'Đã chép, dán vào ghi chú đơn Pancake')}><Copy aria-hidden="true" />Chép ghi chú đơn</Button>}
          </KetQua>
        )}
        {!dang && kq?.phatDuoc && kq.ma && !daPhat && (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); gui(); }}>
            <input className={O_NHAP} aria-label="Số đơn của gói hàng" placeholder="Số đơn của gói hàng" inputMode="numeric" autoComplete="off" value={don} onChange={(e) => setDon(e.target.value)} />
            <Button type="submit" className="h-[46px]" disabled={!don.trim() || p.dangGui}>Phát tờ này</Button>
          </form>
        )}
        {p.kq && (
          <KetQua mau={p.kq.mau} tieuDe={p.kq.tieuDe} dong={p.kq.dong}>
            {p.kq.chonPos?.map((x) => <Button key={x.pos} size="sm" variant="outline" disabled={p.dangGui} onClick={() => gui(x.pos)} title={x.khach}>{x.ten}</Button>)}
          </KetQua>
        )}
        {kq ? <Button variant={daPhat ? 'default' : 'outline'} onClick={lai}><ScanLine aria-hidden="true" />Quét tờ khác</Button> : (
          <div className="grid gap-2">
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (tay.trim().length >= 6) void kiem(tay); }}>
              <input className={O_NHAP} aria-label="6 ký tự cuối của mã" placeholder="Hoặc gõ 6 ký tự cuối" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={tay} onChange={(e) => setTay(e.target.value)} />
              <Button type="submit" variant="outline" className="h-[46px]" disabled={dang || tay.trim().length < 6}>Kiểm</Button>
            </form>
            <Button variant="ghost" disabled={dang} onClick={() => tep.current?.click()}><Camera aria-hidden="true" />Chụp ảnh tờ voucher</Button>
            <input ref={tep} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { void chup(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
