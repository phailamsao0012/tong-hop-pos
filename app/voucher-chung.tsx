'use client';

// Mảnh dùng chung của trang Voucher giấy (app/voucher-view.tsx) và cửa sổ quét (app/quet-ma.tsx).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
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
export const cauLoi = (e: unknown) => (e instanceof TypeError || (e instanceof DOMException && e.name === 'TimeoutError') ? 'Mạng chập chờn, chưa nhận được trả lời. Bấm lại sau vài giây.' : e instanceof Error ? e.message : 'Không gửi được, thử lại.');

/** Trùng số đơn giữa các cửa hàng, hoặc đơn cũ: chọn theo tên khách và ngày, không chỉ theo tên cửa hàng. */
export const ChonPos = ({ ds, khoa, chon }: { ds: KetQuaPhat['chonPos']; khoa: boolean; chon: (pos: string) => void }) => ds?.map((x) => (
  <Button key={x.pos} variant="outline" className="!h-auto min-h-11 max-w-full !whitespace-normal py-1.5 text-left" disabled={khoa} onClick={() => chon(x.pos)}><span className="grid"><b>{x.ten}</b><span className="text-[12.5px] font-normal text-ink-3">{x.khach}</span></span></Button>
));

const chuaGui = (e: unknown): KetQuaPhat => ({ ok: false, mau: 'xau', tieuDe: 'Chưa gửi được', dong: [cauLoi(e)], chonPos: null, to: null });
async function guiGoi(g: Goi): Promise<KetQuaPhat> {
  const r = await apiJson<KetQuaPhat>('/api/voucher/phat', 'POST', g);
  if (typeof r.tieuDe !== 'string') throw new TypeError('Câu trả lời bị cắt giữa chừng');
  return r;
}
/** Rớt mạng, chờ quá lâu, máy chủ bận: gửi lại được. Máy chủ đã trả lời "không" (4xx) thì gửi lại cũng vậy. */
const thuLai = (e: unknown) => (e instanceof LoiApi ? e.status >= 500 : e instanceof TypeError || (e instanceof DOMException && e.name === 'TimeoutError'));

/** Câu trả lời của một gói, kèm đúng cặp tờ + đơn đã gửi: nút chọn cửa hàng gửi lại cặp đó, không lấy chữ đang có trong ô. */
export type KetGoi = { id: number; goi: Goi; kq: KetQuaPhat };
/**
 * Phát liền tay: mỗi cặp tờ + đơn vào hàng đợi và gửi lần lượt, người gói quét tiếp gói sau ngay, không phải chờ (lib/voucher/hang-phat.ts).
 * Gói bị từ chối nằm lại ở `chuaGhi` tới khi ghi được hoặc bấm Bỏ qua. `nhanLai` trả true khi đã đưa cặp đó về hai ô để sửa; người gói đã
 * sang gói khác thì trả false, web báo thêm một câu nổi.
 */
export function useHangPhat(xong: () => void) {
  const [vua, setVua] = useState<KetGoi | null>(null), [con, setCon] = useState(0), [chuaGhi, setChuaGhi] = useState<KetGoi[]>([]);
  const xongRef = useRef(xong), nhanLai = useRef<((k: KetGoi) => boolean) | null>(null), hang = useRef<ReturnType<typeof taoHang<KetQuaPhat>> | null>(null);
  useEffect(() => { xongRef.current = xong; });
  const phat = useCallback((g: Goi) => {
    let so = 0;
    /** Ghi được (tờ, đơn) thì cặp hỏng cũ của tờ đó hoặc của đơn đó hết cần. Đang hỏi cửa hàng thì cùng số đơn vẫn là gói khác. */
    const cung = (cu: KetGoi, g: Goi) => cu.goi.ma === g.ma || (cu.goi.don === g.don && !cu.kq.chonPos);
    const bao = (goi: Goi, kq: KetQuaPhat) => {
      const k = { id: ++so, goi, kq };
      if (kq.ok) { setVua(k); setChuaGhi((x) => x.filter((y) => !cung(y, goi))); xongRef.current(); return; }
      setChuaGhi((x) => [k, ...x.filter((y) => !(y.goi.ma === goi.ma && y.goi.don === goi.don))]);
      if (!nhanLai.current?.(k)) toast(`Chưa ghi đơn ${goi.don}: ${kq.tieuDe}`, { kind: 'error', duration: 12000 });
    };
    hang.current ??= taoHang<KetQuaPhat>({ gui: guiGoi, thuLai, xong: bao, hong: (x, e) => bao(x, chuaGui(e)), doi: setCon });
    hang.current.them(g);
  }, []);
  // Còn cặp chưa ghi mà đóng trang thì trình duyệt hỏi lại.
  useEffect(() => {
    if (!con) return;
    const giu = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', giu);
    return () => window.removeEventListener('beforeunload', giu);
  }, [con]);
  const boQua = useCallback((id: number) => setChuaGhi((x) => x.filter((k) => k.id !== id)), []), xoaVua = useCallback(() => setVua(null), []);
  return { vua, con, chuaGhi, phat, boQua, xoaVua, datNhanLai: useCallback((f: ((k: KetGoi) => boolean) | null) => { nhanLai.current = f; }, []) };
}
export type HangPhat = ReturnType<typeof useHangPhat>;

/** Phát một tờ: gửi mã + số đơn, giữ câu trả lời. Đang gửi thì bấm nữa không gửi hai lần; đã sang tờ khác thì câu trả lời của tờ trước không hiện đè lên. */
export function usePhat(xong: () => void) {
  const [kq, setKq] = useState<KetQuaPhat | null>(null), [dangGui, setDangGui] = useState(false), ban = useRef(false), luot = useRef(0);
  const phat = useCallback(async (ma: string, don: string, pos?: string) => {
    if (ban.current) return null;
    const so = ++luot.current;
    ban.current = true; setDangGui(true);
    try {
      const r = await apiJson<KetQuaPhat>('/api/voucher/phat', 'POST', { ma, don, ...(pos ? { pos } : {}) });
      if (r.ok) xong();
      if (so !== luot.current) return null;
      setKq(r);
      return r;
    } catch (e) { if (so === luot.current) setKq(chuaGui(e)); return null; }
    finally { ban.current = false; setDangGui(false); }
  }, [xong]);
  return { kq, dangGui, phat, xoa: useCallback(() => { luot.current++; setKq(null); }, []) };
}
