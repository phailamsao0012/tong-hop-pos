// Phép xếp số cho trang Tổng thể (giao diện tối giản): chỉ sắp lại số các API cũ đã trả, không đổi cách tính.
export type NgaySo = { day: string; orders: number; net: number };
export type ThangSo = { month: string; day: number; daysInMonth: number; daily: NgaySo[]; total: { orders: number; net: number } };

/** Doanh thu từng ngày từ mồng 1 tới hôm nay (ngày không có đơn = 0). */
export function theoNgay(t: ThangSo): { n: number; net: number }[] {
  const m = new Map(t.daily.map((r) => [Number(r.day.slice(8, 10)), r.net]));
  return Array.from({ length: t.day }, (_, i) => ({ n: i + 1, net: m.get(i + 1) ?? 0 }));
}
/** Doanh thu cộng dồn từng ngày, cùng phép cộng với khối "Tiến độ tháng". */
export function congDon(t: ThangSo): number[] {
  let c = 0;
  return theoNgay(t).map((r) => (c += r.net));
}
/** Gom theo tuần thứ Hai tới Chủ nhật trong tháng; `ngay` là số ngày của cột, để vạch mục tiêu không so tuần thiếu với tuần đủ. */
export function theoTuan(t: ThangSo): { tu: number; den: number; ngay: number; net: number }[] {
  const out: { tu: number; den: number; ngay: number; net: number }[] = [];
  for (const { n, net } of theoNgay(t)) {
    const thu = new Date(`${t.month}-${String(n).padStart(2, '0')}T00:00:00Z`).getUTCDay();
    if (!out.length || thu === 1) out.push({ tu: n, den: n, ngay: 1, net });
    else { const c = out[out.length - 1]; c.den = n; c.ngay += 1; c.net += net; }
  }
  return out;
}
/** Gom chuỗi ngày bất kỳ theo tuần thứ Hai tới Chủ nhật (tuần đầu, tuần cuối có thể thiếu ngày). */
export function tuanCua(day: { day: string; v: number }[]): { tu: string; den: string; ngay: number; v: number }[] {
  const out: { tu: string; den: string; ngay: number; v: number }[] = [];
  let tuanCu = NaN;
  for (const r of day) {
    const so = Math.floor((Date.parse(`${r.day}T00:00:00Z`) / 86400000 + 3) / 7);
    const c = out[out.length - 1];
    if (!c || so !== tuanCu) out.push({ tu: r.day, den: r.day, ngay: 1, v: r.v });
    else { c.den = r.day; c.ngay += 1; c.v += r.v; }
    tuanCu = so;
  }
  return out;
}
/** Ngày cao nhất và số ngày đạt mức mục tiêu chia đều mỗi ngày. */
export function tomTat(t: ThangSo, mucTieu: number) {
  const ngay = theoNgay(t);
  const cao = ngay.reduce<{ n: number; net: number } | null>((a, r) => (r.net > (a?.net ?? 0) ? r : a), null);
  const moi = mucTieu / t.daysInMonth;
  const conNgay = t.daysInMonth - t.day;
  return {
    cao, trungBinh: t.day ? t.total.net / t.day : 0,
    dat: mucTieu ? ngay.filter((r) => r.net >= moi).length : null,
    con: Math.max(0, mucTieu - t.total.net), conNgay,
    canMoiNgay: mucTieu && conNgay > 0 ? Math.max(0, mucTieu - t.total.net) / conNgay : null,
  };
}
/** Mốc trục đứng: 4 khoảng tròn số, bao được số lớn nhất. */
export function mocTruc(max: number): number[] {
  if (!(max > 0)) return [0];
  const tho = max / 4, mu = 10 ** Math.floor(Math.log10(tho));
  const buoc = [1, 1.5, 2, 2.5, 3, 4, 5, 10].map((k) => k * mu).find((b) => b * 4 >= max) ?? 10 * mu;
  return [0, 1, 2, 3, 4].map((i) => i * buoc);
}

/* Mọi mốc đánh giá của giao diện tối giản nằm ở đây. */
export type Muc = 'tot' | 'on' | 'xem';
export const TEN_MUC: Record<Muc, string> = { tot: 'Tốt', on: 'Ổn', xem: 'Cần xem' };
/** Mốc chữ Tốt / Ổn / Cần xem (anh Vũ 30/12/2026: "đánh giá khách quan về thông số"). Số đếm so cùng kỳ trước, tính bằng %. */
export const MOC_SO = { tot: 5, xem: -10 };
/** Tỷ lệ chốt so mốc ở trang Cảnh báo, tính bằng điểm. */
export const MOC_CHOT = 10;
/** Số đếm: tăng từ 5% là tốt, giảm từ 10% là cần xem. Kỳ trước không có số thì không chấm. */
export const mucSo = (d: number | null): Muc | null => d === null || !Number.isFinite(d) ? null : d >= MOC_SO.tot ? 'tot' : d <= MOC_SO.xem ? 'xem' : 'on';
/** Tỷ lệ chốt: dưới mốc là cần xem, hơn mốc từ 10 điểm là tốt. */
export const mucChot = (ti: number | null, moc: number): Muc | null => ti === null ? null : ti < moc ? 'xem' : ti >= moc + MOC_CHOT ? 'tot' : 'on';
/** Doanh thu tháng: dự báo cuối tháng đạt từ 100% KPI là tốt, dưới là cần xem, cùng phép với dòng "Dự báo cuối tháng" ở Cần xem. */
export const mucDuBao = (net: number, ngay: number, soNgay: number, kpi: number): Muc | null => !(kpi > 0) || !ngay ? null : net / ngay * soNgay >= kpi ? 'tot' : 'xem';
/** Khung Sale chốt thấp: dòng ít số hơn mức này không tô màu, vì vài đơn đã làm tỷ lệ nhảy mạnh. */
export const IT_SO = 20;
/** Thấp hơn mốc từ 10 điểm là đỏ, thấp nhẹ là cam. */
export const thapXa = (ti: number, moc: number) => ti <= moc - MOC_CHOT;
