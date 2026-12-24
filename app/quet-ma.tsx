'use client';

// Nút "Quét voucher" (anh Vũ duyệt 24/12/2026: "làm sao để mã qr này vào app quét ra được"): mở camera, đọc QR trên tờ, báo ngay dùng được hay không.
// QR in 13 mm, chứa đúng chữ của mã. Android dùng bộ đọc có sẵn của trình duyệt, iPhone dùng jsQR (chỉ tải khi mở camera).
// Hình camera chỉ nằm trong máy; chỉ chữ đọc được mới gửi lên để kiểm mã. Máy không cho mở camera thì chụp ảnh hoặc gõ 6 ký tự cuối.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Copy, Flashlight, ScanLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { KetQuaKiem } from '@/lib/voucher/thao-tac';
import { laQrVoucher, vungAnh, vungDoc } from '@/lib/voucher/vung-quet';
import { apiGet } from './api-fetch';
import { KetQua, O_NHAP, cauLoi, chep, usePhat } from './voucher-chung';

type MayDoc = (video: HTMLVideoElement, luot: number) => Promise<string | null>;
type Detector = { detect: (v: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type DetectorClass = { new (o: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> };
const NGHI_MS = 90;
/** Bấm "Quét tờ khác" mà tờ cũ còn trước camera: chờ chừng này rồi mới đọc lại đúng tờ đó. */
const DOI_TO_MS = 2500;

async function docBangJsQr(): Promise<MayDoc> {
  const { default: jsQR } = await import('jsqr');
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  return async (video, luot) => {
    if (!ctx || !video.videoWidth) return null;
    const v = vungDoc(video.videoWidth, video.videoHeight, luot);
    if (canvas.width !== v.ra) { canvas.width = v.ra; canvas.height = v.ra; }
    ctx.drawImage(video, v.x, v.y, v.canh, v.canh, 0, 0, v.ra, v.ra);
    return jsQR(ctx.getImageData(0, 0, v.ra, v.ra).data, v.ra, v.ra, { inversionAttempts: 'dontInvert' })?.data || null;
  };
}
/** Bộ đọc có sẵn nếu máy có; hỏng giữa chừng thì chuyển sang jsQR. */
async function mayDoc(): Promise<MayDoc> {
  const Cls = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (!Cls || !(await Cls.getSupportedFormats().catch(() => [] as string[])).includes('qr_code')) return docBangJsQr();
  const may = new Cls({ formats: ['qr_code'] });
  let thay: MayDoc | null = null;
  return async (video, luot) => {
    if (thay) return thay(video, luot);
    try { return (await may.detect(video))[0]?.rawValue || null; } catch { thay = await docBangJsQr(); return null; }
  };
}
/** Đọc QR trong một ảnh chụp. */
async function docAnh(tep: File): Promise<string | null> {
  const { default: jsQR } = await import('jsqr'), anh = await createImageBitmap(tep), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  try {
    for (const v of ctx ? vungAnh(anh.width, anh.height) : []) {
      canvas.width = Math.max(1, Math.round(v.rong * v.tyLe)); canvas.height = Math.max(1, Math.round(v.cao * v.tyLe));
      ctx!.drawImage(anh, v.x, v.y, v.rong, v.cao, 0, 0, canvas.width, canvas.height);
      const r = jsQR(ctx!.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' })?.data;
      if (r) return r;
    }
    return null;
  } finally { anh.close(); }
}

const cauCamera = (e: unknown) => {
  const ten = e instanceof DOMException ? e.name : '';
  if (ten === 'NotAllowedError' || ten === 'SecurityError') return 'Trình duyệt chưa được phép dùng camera. Bật quyền Camera cho trang này, hoặc chụp ảnh tờ voucher.';
  if (ten === 'NotReadableError') return 'Camera đang bận ở ứng dụng khác. Đóng ứng dụng đó rồi mở lại, hoặc chụp ảnh tờ voucher.';
  return 'Không mở được camera ở đây. Chụp ảnh tờ voucher hoặc gõ 6 ký tự cuối.';
};

/** Khung camera đọc QR. `nghi` = đang xem kết quả: vẫn giữ camera, thôi đọc. */
function KhungCamera({ nghi, thay }: { nghi: boolean; thay: (chu: string) => void }) {
  const video = useRef<HTMLVideoElement>(null), luong = useRef<MediaStream | null>(null), nghiRef = useRef(nghi), thayRef = useRef(thay), truoc = useRef({ chu: '', moLai: 0 });
  const [loi, setLoi] = useState<string | null>(null), [san, setSan] = useState(false), [den, setDen] = useState<boolean | null>(null);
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
        let luot = 0;
        const quet = async () => {
          if (het || luong.current !== s) return;
          const chu = nghiRef.current ? null : await doc(v, luot++).catch(() => null);
          if (het || luong.current !== s) return;
          const vuaXem = chu === truoc.current.chu && Date.now() - truoc.current.moLai < DOI_TO_MS;
          if (chu && !nghiRef.current && !vuaXem) { navigator.vibrate?.(60); nghiRef.current = true; truoc.current.chu = chu; thayRef.current(chu); }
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
    <div className="relative aspect-square max-h-[46vh] w-full overflow-hidden rounded-2xl bg-[#0B1711]">
      <video ref={video} playsInline muted aria-label="Hình từ camera" className={`size-full object-cover transition-opacity duration-300 ${san ? 'opacity-100' : 'opacity-0'}`} />
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 size-[46%] -translate-x-1/2 -translate-y-1/2 rounded-[22px] border-[3px] border-[#B7E36F] shadow-[0_0_0_999px_rgba(6,18,12,.42)]">
        {san && !nghi && <span className="absolute inset-x-3 top-1/2 h-[3px] rounded-full bg-[#B7E36F] motion-safe:animate-[quet-qr_1.8s_ease-in-out_infinite]" />}
      </div>
      <p className="absolute inset-x-0 bottom-2.5 px-4 text-center text-[13px] font-medium text-white">{san ? 'Đưa ô QR vào khung, cách tờ khoảng một gang tay' : 'Đang mở camera…'}</p>
      {den !== null && (
        <button type="button" aria-pressed={den} onClick={batDen} className={`absolute right-2.5 top-2.5 grid size-11 place-items-center rounded-full ${den ? 'bg-[#B7E36F] text-[#0F2318]' : 'bg-black/45 text-white'}`}>
          <Flashlight size={19} aria-hidden="true" /><span className="sr-only">Đèn pin</span>
        </button>
      )}
    </div>
  );
}

const KHONG_PHAI: KetQuaKiem = { mau: 'luu_y', tieuDe: 'QR này không phải mã voucher', dong: ['Quét ô QR nằm cạnh chữ "Mã voucher" trên tờ.'], ma: null, ghiChu: null, phatDuoc: false };
const KHONG_THAY: KetQuaKiem = { mau: 'luu_y', tieuDe: 'Chưa đọc được QR trong ảnh', dong: ['Chụp gần hơn, đủ sáng, ô QR nằm gọn trong ảnh. Hoặc gõ 6 ký tự cuối.'], ma: null, ghiChu: null, phatDuoc: false };

export function QuetVoucher({ dong, xong }: { dong: () => void; xong: () => void }) {
  const [kq, setKq] = useState<KetQuaKiem | null>(null), [dang, setDang] = useState(false), [tay, setTay] = useState(''), [don, setDon] = useState('');
  const p = usePhat(xong), xoaPhat = p.xoa, lan = useRef(0), oDon = useRef<HTMLInputElement>(null), tep = useRef<HTMLInputElement>(null);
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
    const chu = await docAnh(f).catch(() => null);
    if (chu) await kiem(chu); else { setKq(KHONG_THAY); setDang(false); }
  };
  const gui = (pos?: string) => { if (kq?.ma && don.trim()) void p.phat(kq.ma, don, pos); };
  const daPhat = p.kq?.ok;
  return (
    <Dialog open onOpenChange={(o) => { if (!o) dong(); }}>
      <DialogContent className="max-h-[calc(100dvh-1.5rem)] gap-3 overflow-y-auto sm:max-w-md">
        <div className="pr-8">
          <DialogTitle>Quét voucher</DialogTitle>
          <DialogDescription className="mt-1 text-[13px]">Quét ô QR trên tờ là biết tờ còn dùng được không.</DialogDescription>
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
            <input ref={oDon} className={O_NHAP} aria-label="Số đơn của gói hàng" placeholder="Số đơn của gói hàng" inputMode="numeric" autoComplete="off" value={don} onChange={(e) => setDon(e.target.value)} />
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
