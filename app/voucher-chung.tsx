'use client';

// Mảnh dùng chung của trang Voucher giấy (app/voucher-view.tsx) và cửa sổ quét (app/quet-ma.tsx).
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { taoHang, type Goi } from '@/lib/voucher/hang-phat';
import type { KetQuaPhat, Mau } from '@/lib/voucher/thao-tac';
import { apiJson, LoiApi } from './api-fetch';
import { toast } from './ui-kit';

/** Khối nổi, tách khỏi nền. */
export const KHOI = 'rounded-2xl border border-card-line bg-surface shadow-[0_1px_2px_rgba(20,50,30,.08),0_8px_18px_rgba(20,50,30,.07)] dark:shadow-none';
export const O_NHAP = 'h-[46px] w-full min-w-0 rounded-xl border-[1.5px] border-line-2 bg-surface px-3 text-base text-ink outline-none transition-colors placeholder:text-ink-4 focus:border-ring focus:ring-3 focus:ring-ring/25';

const MAU: Record<Mau, { nen: string; chu: string }> = {
  tot: { nen: 'border-good/40 bg-good-bg', chu: 'text-good' },
  luu_y: { nen: 'border-warn/40 bg-warn-bg', chu: 'text-warn' },
  xau: { nen: 'border-bad/40 bg-bad-bg', chu: 'text-bad' },
  thuong: { nen: 'border-line bg-surface-2', chu: 'text-ink' },
};
/** Khung trả lời: màu theo kết quả, câu chính trên cùng. */
export function KetQua({ mau, tieuDe, dong, children }: { mau: Mau; tieuDe: string; dong: string[]; children?: ReactNode }) {
  return (
    <output className={`grid gap-1 rounded-2xl border-[1.5px] p-3.5 ${MAU[mau].nen}`}>
      <b className={`text-[16.5px] leading-snug ${MAU[mau].chu}`}>{tieuDe}</b>
      {dong.map((d) => <span key={d} className="text-[13px] leading-snug text-ink-2">{d}</span>)}
      {children && <div className="mt-1.5 flex flex-wrap gap-2">{children}</div>}
    </output>
  );
}

export async function chep(chu: string, bao: string) {
  try { await navigator.clipboard.writeText(chu); toast(bao); } catch { toast(`Máy không cho chép. Gõ tay: ${chu}`, { kind: 'error', duration: 12000 }); }
}
/** Rớt mạng, chờ quá lâu: câu của trình duyệt là tiếng Anh và không nói phải làm gì. Bấm lại không bao giờ ghi hai lần. */
export const cauLoi = (e: unknown) => (e instanceof TypeError || (e instanceof DOMException && e.name === 'TimeoutError') ? 'Mạng chập chờn. Bấm lại sau vài giây.' : e instanceof Error ? e.message : 'Không gửi được, thử lại.');

/** Trùng số đơn giữa các cửa hàng, hoặc đơn cũ: chọn theo tên khách và ngày, không chỉ theo tên cửa hàng. */
export const ChonPos = ({ ds, khoa, chon }: { ds: KetQuaPhat['chonPos']; khoa: boolean; chon: (pos: string) => void }) => ds?.map((x) => (
  <Button key={x.pos} variant="outline" className="!h-auto min-h-11 max-w-full !whitespace-normal py-1.5 text-left" disabled={khoa} onClick={() => chon(x.pos)}><span className="grid"><b>{x.ten}</b><span className="text-[12.5px] font-normal text-ink-3">{x.khach}</span></span></Button>
));

/** `chuaRo` = rớt mạng sau khi đã gửi: không biết máy chủ đã ghi hay chưa. */
type TraPhat = KetQuaPhat & { chuaRo?: true };
/** Rớt mạng, chờ quá lâu, máy chủ bận: gửi lại được. Máy chủ đã trả lời "không" (4xx) thì gửi lại cũng vậy. */
const thuLai = (e: unknown) => (e instanceof LoiApi ? e.status >= 500 : e instanceof TypeError || (e instanceof DOMException && e.name === 'TimeoutError'));
const chuaGui = (e: unknown): TraPhat => ({ ok: false, mau: 'xau', tieuDe: thuLai(e) ? 'Chưa nhận được trả lời' : 'Chưa gửi được', dong: [cauLoi(e)], chonPos: null, to: null, ...(thuLai(e) ? { chuaRo: true as const } : {}) });
async function guiGoi(g: Goi): Promise<TraPhat> {
  const r = await apiJson<KetQuaPhat>('/api/voucher/phat', 'POST', { ma: g.ma, don: g.don, ...(g.pos ? { pos: g.pos } : {}) });
  if (typeof r.tieuDe !== 'string') throw new TypeError('Câu trả lời bị cắt giữa chừng');
  return r;
}

let loa: AudioContext | null = null;
/** Người cầm súng quét không nhìn màn hình: gói nào chưa ghi được thì máy kêu một tiếng. */
export function keu() {
  try {
    loa ??= new AudioContext();
    void loa.resume();
    const o = loa.createOscillator(), g = loa.createGain();
    o.type = 'square'; o.frequency.value = 320; g.gain.value = 0.08;
    o.connect(g).connect(loa.destination); o.start(); o.stop(loa.currentTime + 0.35);
  } catch { /* máy không có loa */ }
}

/** Câu trả lời của một gói, kèm đúng cặp tờ + đơn đã gửi: nút chọn cửa hàng gửi lại cặp đó, không lấy chữ đang có trong ô. */
export type KetGoi = { id: number; goi: Goi; kq: TraPhat };
const cauChuaGhi = (don: string, kq: TraPhat) => toast(`${kq.chuaRo ? 'Chưa rõ đã ghi' : 'Chưa ghi'} đơn ${don.trim()}: ${kq.tieuDe}`, { kind: 'error', duration: 12000 });

// Hàng đợi và các gói chưa ghi sống ngoài trang Voucher: web bảo đợi 5 phút rồi bấm lại, trong lúc đó người gói mở trang khác thì quay lại vẫn còn.
type KhoPhat = { vua: KetGoi | null; con: number; chuaGhi: KetGoi[] };
const TRONG: KhoPhat = { vua: null, con: 0, chuaGhi: [] };
let khoPhat = TRONG, soGoi = 0;
const nghe = new Set<() => void>(), trang: { xong: () => void; nhanLai: ((k: KetGoi) => boolean) | null } = { xong: () => undefined, nhanLai: null };
const hoiTruoc = (e: BeforeUnloadEvent) => e.preventDefault();
function doiKho(x: Partial<KhoPhat>) {
  khoPhat = { ...khoPhat, ...x };
  // Còn cặp chưa ghi mà đóng hay tải lại trang thì trình duyệt hỏi lại.
  if (khoPhat.con || khoPhat.chuaGhi.length) window.addEventListener('beforeunload', hoiTruoc); else window.removeEventListener('beforeunload', hoiTruoc);
  for (const f of nghe) f();
}
/** Ghi được (tờ, đơn) thì cặp hỏng cũ của tờ đó hoặc của đơn đó hết cần. Đang hỏi cửa hàng thì cùng số đơn vẫn là gói khác. */
const cung = (cu: KetGoi, g: Goi) => cu.goi.ma === g.ma || (cu.goi.don === g.don && !cu.kq.chonPos);
function baoGoi(goi: Goi, kq: TraPhat) {
  const k = { id: ++soGoi, goi, kq };
  if (kq.ok) { doiKho({ vua: k, chuaGhi: khoPhat.chuaGhi.filter((y) => !cung(y, goi)) }); trang.xong(); return; }
  doiKho({ chuaGhi: [k, ...khoPhat.chuaGhi.filter((y) => !(y.goi.ma === goi.ma && y.goi.don === goi.don))] });
  if (kq.chuaRo) trang.xong();
  if (goi.tay && trang.nhanLai?.(k)) return;
  keu(); cauChuaGhi(goi.don, kq);
}
const hangPhat = taoHang<TraPhat>({ gui: guiGoi, thuLai, xong: baoGoi, hong: (x, e) => baoGoi(x, chuaGui(e)), doi: (con) => doiKho({ con }) });
const phatGoi = (g: Goi) => hangPhat.them(g), boQua = (id: number) => doiKho({ chuaGhi: khoPhat.chuaGhi.filter((k) => k.id !== id) }), xoaVua = () => doiKho({ vua: null });
const datNhanLai = (f: ((k: KetGoi) => boolean) | null) => { trang.nhanLai = f; }, dangNghe = (f: () => void) => { nghe.add(f); return () => { nghe.delete(f); }; };
/**
 * Phát liền tay: mỗi cặp tờ + đơn vào hàng đợi và gửi lần lượt, người gói quét tiếp gói sau ngay, không phải chờ (lib/voucher/hang-phat.ts).
 * Gói bị từ chối nằm lại ở `chuaGhi` tới khi ghi được hoặc bấm Bỏ qua. Bấm nút bằng tay thì `nhanLai` đưa cặp đó về hai ô để sửa (trả true).
 * Súng quét thì không bao giờ: người gói đang quét gói sau, chữ cũ nằm trong ô là tờ của gói sau ghép với đơn của gói trước.
 */
export function useHangPhat(xong: () => void) {
  const kho = useSyncExternalStore(dangNghe, () => khoPhat, () => TRONG);
  useEffect(() => { trang.xong = xong; return () => { trang.xong = () => undefined; }; }, [xong]);
  useEffect(() => xoaVua, []);
  return { ...kho, phat: phatGoi, boQua, xoaVua, datNhanLai };
}
export type HangPhat = ReturnType<typeof useHangPhat>;

/** Phát một tờ: gửi mã + số đơn, giữ câu trả lời. Đang gửi thì bấm nữa không gửi hai lần; đã sang tờ khác thì câu trả lời của tờ trước không hiện đè lên. */
export function usePhat(xong: () => void) {
  const [kq, setKq] = useState<KetQuaPhat | null>(null), [dangGui, setDangGui] = useState(false), ban = useRef(false), luot = useRef(0), dong = useRef(false);
  useEffect(() => { dong.current = false; return () => { dong.current = true; }; }, []);
  const phat = useCallback(async (ma: string, don: string, pos?: string) => {
    if (ban.current) return null;
    const so = ++luot.current;
    ban.current = true; setDangGui(true);
    const r = await guiGoi({ ma, don, ...(pos ? { pos } : {}) }).catch(chuaGui);
    ban.current = false; setDangGui(false);
    if (r.ok) xong();
    // Đã đóng cửa sổ quét trước khi có câu trả lời: chưa ghi được thì phải báo, không thì người gói tưởng đã phát.
    else if (dong.current) { keu(); cauChuaGhi(don, r); }
    if (dong.current || so !== luot.current) return null;
    setKq(r);
    return r;
  }, [xong]);
  return { kq, dangGui, phat, xoa: useCallback(() => { luot.current++; setKq(null); }, []) };
}
