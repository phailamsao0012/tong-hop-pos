// Hàng đợi của ô "Bỏ voucher vào gói hàng" (24/12/2026). Người gói quét liền tay: tờ, đơn, tờ, đơn... trong lúc web còn đang ghi gói trước.
// Mỗi cặp tờ + đơn đi nguyên một khối, gửi lần lượt. Trả lời chậm, rớt mạng hay bị từ chối cũng không bao giờ ghép tờ của gói này với đơn của gói kia.

/** `tay` = bấm nút trên màn hình bằng chuột hay ngón tay, không phải Enter của súng quét. */
export type Goi = { ma: string; don: string; pos?: string; tay?: boolean };
/** Rớt mạng thì tự gửi lại sau chừng này; máy chủ nhận trùng một cặp thì không ghi hai lần. */
export const NGHI_THU_LAI = [1000, 3000];

export function taoHang<R>(o: {
  gui: (g: Goi) => Promise<R>;
  /** Lỗi này gửi lại được (rớt mạng, máy chủ bận), hay hết cách rồi. */
  thuLai: (e: unknown) => boolean;
  xong: (g: Goi, r: R) => void;
  hong: (g: Goi, e: unknown) => void;
  /** Còn mấy cặp chưa có câu trả lời. */
  doi: (con: number) => void;
  nghi?: (ms: number) => Promise<void>;
}) {
  const ds: Goi[] = [], nghi = o.nghi ?? ((ms: number) => new Promise<void>((r) => { setTimeout(r, ms); }));
  let chay = false;
  const guiMot = async (g: Goi): Promise<() => void> => {
    for (let lan = 0; ; lan++) {
      try { const r = await o.gui(g); return () => o.xong(g, r); }
      catch (e) { if (lan >= NGHI_THU_LAI.length || !o.thuLai(e)) return () => o.hong(g, e); }
      await nghi(NGHI_THU_LAI[lan]);
    }
  };
  const lam = async () => {
    if (chay) return;
    chay = true;
    try { while (ds.length) { const bao = await guiMot(ds[0]); ds.shift(); o.doi(ds.length); bao(); } }
    finally { chay = false; }
  };
  return { them: (g: Goi) => { ds.push(g); o.doi(ds.length); void lam(); } };
}
