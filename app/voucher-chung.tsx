'use client';

// Mảnh dùng chung của trang Voucher giấy (app/voucher-view.tsx) và cửa sổ quét (app/quet-ma.tsx).
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import type { KetQuaPhat, Mau } from '@/lib/voucher/thao-tac';
import { apiJson } from './api-fetch';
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
    } catch (e) { if (so === luot.current) setKq({ ok: false, mau: 'xau', tieuDe: 'Chưa gửi được', dong: [cauLoi(e)], chonPos: null, to: null }); return null; }
    finally { ban.current = false; setDangGui(false); }
  }, [xong]);
  return { kq, dangGui, phat, xoa: useCallback(() => { luot.current++; setKq(null); }, []) };
}
