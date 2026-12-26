'use client';

// Nút "Quét voucher" (anh Vũ duyệt 24/12/2026: "làm sao để mã qr này vào app quét ra được"): mở camera, đọc QR ở mặt sau tờ, báo ngay dùng được
// hay không. QR in 13 mm, chứa đúng chữ của mã. Android dùng bộ đọc có sẵn của trình duyệt; iPhone dùng ZXing (WebAssembly, tải từ chính web này,
// chỉ khi mở camera). Đã đo trên tờ in thật: chỗ thiếu sáng jsQR đọc trượt hết, ZXing vẫn đọc được.
// Hình camera chỉ nằm trong máy; chỉ chữ đọc được mới gửi lên để kiểm mã. Máy không cho mở camera thì chụp ảnh hoặc gõ 6 ký tự cuối.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Copy, Flashlight, RotateCw, ScanLine, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { KetQuaKiem } from '@/lib/voucher/thao-tac';
import { chonQr, duGo, laQrVoucher, oGiua, type QrThay } from '@/lib/voucher/vung-quet';
import { apiGet } from './api-fetch';
import { ChonPos, KetQua, O_NHAP, cauLoi, chep, usePhat } from './voucher-chung';

/** `dau` = phần đầu của các bộ mã, để chọn đúng QR voucher khi trong khung có nhiều QR. */
type MayDoc = (video: HTMLVideoElement, dau: readonly string[]) => Promise<string | null>;
type Detector = { detect: (v: CanvasImageSource) => Promise<{ rawValue: string; boundingBox: DOMRectReadOnly }[]> };
type DetectorClass = { new (o: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> };
const NGHI_MS = 90;
/** Bấm "Quét tờ khác" mà tờ vừa xem còn trước camera: không đọc lại tờ đó cho tới khi nó rời khung chừng này. */
const ROI_KHUNG_MS = 2000;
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
  return async (video, dau) => {
    if (!ctx || !video.videoWidth) return null;
    const o = oGiua(video.videoWidth, video.videoHeight);
    if (canvas.width !== o.canh) { canvas.width = o.canh; canvas.height = o.canh; }
    ctx.drawImage(video, o.x, o.y, o.canh, o.canh, 0, 0, o.canh, o.canh);
    return chonQr(await doc(ctx.getImageData(0, 0, o.canh, o.canh)), o.canh, o.canh, dau);
  };
}
/** Bộ đọc có sẵn nếu máy có; hỏng giữa chừng thì chuyển sang ZXing. */
async function mayDoc(): Promise<MayDoc> {
  const Cls = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (!Cls || !(await Cls.getSupportedFormats().catch(() => [] as string[])).includes('qr_code')) return docBangZxing();
  const may = new Cls({ formats: ['qr_code'] });
  let thay: MayDoc | null = null;
  return async (video, dau) => {
    if (thay) return thay(video, dau);
    try { return chonQr((await may.detect(video)).map(({ rawValue, boundingBox: b }) => ({ chu: rawValue, x: b.x + b.width / 2, y: b.y + b.height / 2 })), video.videoWidth, video.videoHeight, dau, true); }
    catch { thay = await docBangZxing(); return null; }
  };
}
/** Đọc QR trong một ảnh chụp: ảnh thu vừa trước, không ra thì đọc ở độ nét gốc. */
async function docAnh(tep: File, dau: readonly string[]): Promise<string | null> {
  const [doc, anh] = await Promise.all([boZxing(), createImageBitmap(tep)]), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  try {
    for (const toi of [1800, 4000]) {
      const tyLe = Math.min(1, toi / Math.max(anh.width, anh.height)), w = Math.max(1, Math.round(anh.width * tyLe)), h = Math.max(1, Math.round(anh.height * tyLe));
      if (!ctx) return null;
      canvas.width = w; canvas.height = h;
      ctx.drawImage(anh, 0, 0, w, h);
      const chu = chonQr(await doc(ctx.getImageData(0, 0, w, h)), w, h, dau);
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

const CHU_KHUNG = { camera: 'Đang mở camera…', bo_doc: 'Đang tải bộ đọc QR…', quet: 'Lật mặt sau của tờ, đưa ô QR vào khung', lac: 'QR này không phải voucher', cu: 'Tờ này vừa xem, đưa tờ khác vào khung' };
/** Khung camera đọc QR. `nghi` = đang xem kết quả: vẫn giữ camera, thôi đọc. */
function KhungCamera({ nghi, dau, thay }: { nghi: boolean; dau: readonly string[]; thay: (chu: string) => void }) {
  const video = useRef<HTMLVideoElement>(null), luong = useRef<MediaStream | null>(null), nghiRef = useRef(nghi), thayRef = useRef(thay), dauRef = useRef(dau), truoc = useRef({ chu: '', luc: 0 });
  const [loi, setLoi] = useState<string | null>(null), [buoc, setBuoc] = useState<keyof typeof CHU_KHUNG>('camera'), [den, setDen] = useState<boolean | null>(null), san = buoc !== 'camera';
  useEffect(() => { thayRef.current = thay; dauRef.current = dau; });
  useEffect(() => { nghiRef.current = nghi; if (!nghi) truoc.current.luc = Date.now(); }, [nghi]);
  useEffect(() => {
    // Mỗi lần mở camera là một lượt có số. Tắt hoặc mở lại là lượt cũ hết hạn: luồng camera về muộn của lượt cũ thì tắt ngay, không để đèn camera sáng mãi.
    let het = false, hen = 0, luot = 0, dangMo = false;
    const tat = () => { luot++; dangMo = false; clearTimeout(hen); luong.current?.getTracks().forEach((t) => t.stop()); luong.current = null; };
    const mo = async () => {
      const so = ++luot, cu = () => het || so !== luot;
      dangMo = true; setLoi(null); setBuoc('camera'); setDen(null);
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotSupportedError');
        // Bộ đọc tải song song, nhưng luồng camera được cất ngay khi có: bộ đọc tải hỏng thì vẫn tắt được camera.
        const boDoc = mayDoc(); boDoc.catch(() => undefined);
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        const v = video.current;
        if (cu() || !v) { s.getTracks().forEach((t) => t.stop()); return; }
        luong.current = s;
        const track = s.getVideoTracks()[0], kha = (track.getCapabilities?.() ?? {}) as { torch?: boolean; zoom?: { max: number } };
        // Phóng 2 lần để không phải dí sát tờ: sát quá thì camera không lấy nét được.
        if ((kha.zoom?.max ?? 1) >= 2) await track.applyConstraints({ advanced: [{ zoom: 2 } as MediaTrackConstraintSet] }).catch(() => undefined);
        v.srcObject = s;
        await v.play().catch(() => undefined);
        if (cu()) return;
        setBuoc('bo_doc'); if (kha.torch) setDen(false);
        const doc = await boDoc;
        if (cu()) return;
        let lacLuc = 0, cuLuc = 0;
        const hong = (e: unknown) => { tat(); setLoi(cauCamera(e)); };
        const quet = async () => {
          if (cu()) return;
          let loiDoc: Error | null = null;
          const chu = nghiRef.current ? null : await doc(v, dauRef.current).catch((e: unknown) => { if (e instanceof Error && e.message === THIEU_BO_DOC) loiDoc = e; return null; });
          if (cu()) return;
          if (loiDoc) { hong(loiDoc); return; }
          const luc = Date.now();
          if (chu && !nghiRef.current) {
            // QR của thứ khác (phiếu gửi, bao hàng) lướt qua khung: chỉ nhắc, vẫn quét tiếp.
            if (!laQrVoucher(chu, dauRef.current)) lacLuc = luc;
            else if (chu === truoc.current.chu && luc - truoc.current.luc < ROI_KHUNG_MS) { truoc.current.luc = luc; cuLuc = luc; }
            else { navigator.vibrate?.(60); nghiRef.current = true; truoc.current = { chu, luc }; thayRef.current(chu); }
          }
          setBuoc(luc - lacLuc < 2000 ? 'lac' : luc - cuLuc < 1000 ? 'cu' : 'quet');
          hen = window.setTimeout(() => void quet(), NGHI_MS);
        };
        void quet();
      } catch (e) { if (!cu()) { tat(); setLoi(cauCamera(e)); } }
      finally { if (so === luot) dangMo = false; }
    };
    // Chuyển sang ứng dụng khác thì tắt camera, quay lại thì mở lại.
    const doi = () => { if (document.visibilityState === 'hidden') { tat(); setBuoc('camera'); } else if (!luong.current && !dangMo) void mo(); };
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
        {san && buoc !== 'bo_doc' && !nghi && <span className="absolute inset-x-3 top-1/2 h-[3px] rounded-full bg-[#B7E36F] motion-safe:animate-[quet-qr_1.8s_ease-in-out_infinite]" />}
      </div>
      <p className={`absolute inset-x-0 bottom-2.5 px-4 text-center text-[13px] font-medium text-white ${nghi ? 'sr-only' : ''}`}>{CHU_KHUNG[buoc]}</p>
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

/**
 * `veO` = ô nhận con trỏ khi đóng cửa sổ, trên máy có chuột: súng quét gõ vào nút vừa bấm thì phím Enter lại mở camera.
 * `ma` = chữ đã gõ ở ô nhập mã đầu trang (26/12/2026): mở ra là kiểm luôn, không bật camera; muốn quét thì bấm "Quét bằng camera". Rỗng = mở camera.
 */
export function QuetVoucher({ dau, dong, xong, veO, ma = '' }: { dau: readonly string[]; dong: () => void; xong: () => void; veO: string; ma?: string }) {
  const [kq, setKq] = useState<KetQuaKiem | null>(null), [dang, setDang] = useState(!!ma), [hong, setHong] = useState(''), [tay, setTay] = useState(''), [don, setDon] = useState('');
  const [che, setChe] = useState<'nhap' | 'quet'>(ma ? 'nhap' : 'quet'), nhap = che === 'nhap', oTay = useRef<HTMLInputElement>(null), daKiem = useRef(false);
  const p = usePhat(xong), xoaPhat = p.xoa, lan = useRef(0), dinh = useRef<HTMLDivElement>(null), tep = useRef<HTMLInputElement>(null), oDon = useRef<HTMLInputElement>(null);
  const kiem = useCallback(async (chu: string) => {
    const so = ++lan.current;
    setDang(true); setHong(''); xoaPhat(); setDon('');
    try {
      const r = await apiGet<KetQuaKiem>(`/api/voucher/kiem?q=${encodeURIComponent(chu.trim())}`, new AbortController().signal);
      if (so === lan.current) setKq(r);
    } catch (e) { if (so === lan.current) { setKq({ ...KHONG_PHAI, mau: 'xau', tieuDe: 'Chưa kiểm được mã', dong: [cauLoi(e)] }); setHong(chu); } }
    if (so === lan.current) setDang(false);
  }, [xoaPhat]);
  const lai = () => { lan.current++; setKq(null); setDang(false); setHong(''); setTay(''); setDon(''); xoaPhat(); };
  // Mở từ ô nhập mã đầu trang: kiểm chữ đã gõ, đúng một lần.
  useEffect(() => { if (ma && !daKiem.current) { daKiem.current = true; void kiem(ma); } }, [ma, kiem]);
  // Đang ở kiểu gõ mã mà ô gõ hiện ra (bấm "Kiểm mã khác") thì con trỏ vào ô luôn.
  useEffect(() => { if (nhap && !kq && !dang) oTay.current?.focus(); }, [nhap, kq, dang]);
  const chup = async (f: File | undefined) => {
    if (!f) return;
    const so = ++lan.current;
    setDang(true);
    const chu = await docAnh(f, dau).catch((e: unknown) => e as Error);
    if (so !== lan.current) return;
    if (typeof chu === 'string' && laQrVoucher(chu, dau)) { await kiem(chu); return; }
    setKq(typeof chu === 'string' ? KHONG_PHAI : chu?.message === THIEU_BO_DOC ? { ...KHONG_THAY, dong: [cauCamera(chu)] } : KHONG_THAY); setDang(false);
  };
  const gui = async (pos?: string) => {
    if (!kq?.ma || !don.trim()) return;
    const r = await p.phat(kq.ma, don, pos);
    if (r?.canSua === 'don') oDon.current?.select();
  };
  const daPhat = p.kq?.ok;
  return (
    <Dialog open onOpenChange={(o) => { if (!o) dong(); }}>
      <DialogContent initialFocus={dinh} finalFocus={() => (window.matchMedia('(pointer: fine)').matches && document.getElementById(veO)) || true} className="max-h-[calc(100dvh-1.5rem)] auto-rows-max gap-3 overflow-y-auto sm:max-w-md">
        {/* Con trỏ đứng ở đầu khung, không đứng ở ô gõ mã: trên điện thoại bàn phím bật lên là che mất camera. */}
        <div ref={dinh} tabIndex={-1} className="pr-8 outline-none">
          <DialogTitle>{nhap ? 'Kiểm mã voucher' : 'Quét voucher'}</DialogTitle>
          <DialogDescription className="mt-1 text-[13px]">{nhap ? 'Gõ 6 ký tự cuối của mã, in ở mặt trước tờ voucher.' : 'Ô QR ở mặt sau của tờ, mã chữ ở mặt trước.'}</DialogDescription>
        </div>
        {!nhap && <KhungCamera nghi={!!kq || dang} dau={dau} thay={(chu) => void kiem(chu)} />}
        {dang && <output className="block text-[13px] text-ink-3">Đang kiểm mã…</output>}
        {!dang && kq && !daPhat && (
          <KetQua mau={kq.mau} tieuDe={kq.tieuDe} dong={[...(kq.ma ? [kq.ma] : []), ...kq.dong]}>
            {hong ? <Button size="sm" onClick={() => void kiem(hong)}><RotateCw aria-hidden="true" />Kiểm lại</Button>
              : kq.ghiChu && !kq.phatDuoc && <Button size="sm" onClick={() => void chep(kq.ghiChu!, 'Đã chép, dán vào ghi chú đơn Pancake')}><Copy aria-hidden="true" />Chép ghi chú đơn</Button>}
          </KetQua>
        )}
        {!dang && kq?.phatDuoc && kq.ma && !daPhat && (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void gui(); }}>
            <input ref={oDon} className={O_NHAP} aria-label="Số đơn của gói hàng" placeholder="Số đơn của gói hàng" inputMode="numeric" autoComplete="off" value={don} readOnly={p.dangGui} onChange={(e) => { setDon(e.target.value); xoaPhat(); }} />
            <Button type="submit" className="h-[46px]" disabled={!don.trim() || p.dangGui}>Phát tờ này</Button>
          </form>
        )}
        {p.kq && (
          <KetQua mau={p.kq.mau} tieuDe={p.kq.tieuDe} dong={p.kq.dong}>
            {p.kq.chonPos && <ChonPos ds={p.kq.chonPos} khoa={p.dangGui} chon={(pos) => void gui(pos)} />}
          </KetQua>
        )}
        {kq ? <Button variant={daPhat ? 'default' : 'outline'} disabled={p.dangGui} onClick={lai}>{nhap ? <Search aria-hidden="true" /> : <ScanLine aria-hidden="true" />}{p.dangGui ? 'Đang ghi…' : nhap ? 'Kiểm mã khác' : 'Quét tờ khác'}</Button> : !(nhap && dang) && (
          <div className="grid gap-2">
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (duGo(tay, dau)) void kiem(tay); }}>
              <input ref={oTay} className={O_NHAP} aria-label="6 ký tự cuối của mã" placeholder={nhap ? '6 ký tự cuối của mã' : 'Hoặc gõ 6 ký tự cuối'} autoComplete="off" autoCapitalize="characters" spellCheck={false} value={tay} onChange={(e) => setTay(e.target.value)} />
              <Button type="submit" variant={nhap ? 'default' : 'outline'} className="h-[46px]" disabled={dang || !duGo(tay, dau)}>Kiểm</Button>
            </form>
            {nhap ? <Button variant="ghost" onClick={() => setChe('quet')}><ScanLine aria-hidden="true" />Quét bằng camera</Button> : (
              <>
                <Button variant="ghost" disabled={dang} onClick={() => tep.current?.click()}><Camera aria-hidden="true" />Chụp ảnh tờ voucher</Button>
                <input ref={tep} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { void chup(e.target.files?.[0]); e.target.value = ''; }} />
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
