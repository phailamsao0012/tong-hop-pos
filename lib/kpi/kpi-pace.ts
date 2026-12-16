// KPI tháng chia theo ngày (anh Vũ 31/10/2026: "300tr → 10tr/ngày, hiện −2tr / +3tr", "cập nhật từng tiếng một").
// KPI ngày = mục tiêu tháng ÷ số ngày làm (bỏ trống = số ngày của tháng). Tiến độ đến hôm nay = KPI ngày × số ngày tính cả hôm nay (paceDays, anh Vũ 07/12/2026).
export type KpiPace = { daily: number; todayDiff: number; paceTarget: number; paceDiff: number };

export function kpiPace(p: { goal: number; workingDays: number | null; daysInMonth: number; daysElapsed: number; monthNet: number; todayNet: number }): KpiPace | null {
  if (!(p.goal > 0)) return null;
  // 12/11/2026: luôn chia đúng số ngày của tháng (anh Vũ: "Chủ nhật hay lễ cũng làm"); workingDays cũ giữ trong DB nhưng không dùng.
  const days = p.daysInMonth;
  const daily = p.goal / days;
  const paceTarget = daily * Math.max(0, Math.min(p.daysElapsed, days));
  return { daily, todayDiff: p.todayNet - daily, paceTarget, paceDiff: p.monthNet - paceTarget };
}

/** Số ngày tính tiến độ KPI của `month` (YYYY-MM) tại `today` (YYYY-MM-DD giờ VN): tháng này = ngày hôm nay, TÍNH CẢ HÔM NAY
 *  (anh Vũ 07/12/2026 theo sếp: "mùng 7 nhân 7", thay quyết định 12/11 "tới hết hôm qua"); tháng đã qua = cả tháng; tháng sau = 0. */
export function paceDays(month: string, today: string, daysInMonth: number) {
  const cur = today.slice(0, 7);
  return month === cur ? Number(today.slice(8, 10)) : month < cur ? daysInMonth : 0;
}

/** KPI thực tế (sếp đề nghị, anh Vũ chọn 16/12/2026): phần KPI tháng phải có đến hôm nay = KPI tháng × số ngày đã qua (tính cả hôm nay) ÷ số ngày
 *  của tháng. Đúng bằng paceTarget của kpiPace, nên So tiến độ = Đã đạt − KPI thực tế. Chưa đặt KPI (0 / null) thì null. */
export function kpiActual(goal: number | null | undefined, month: string, today: string, daysInMonth: number): number | null {
  if (!goal || !(goal > 0)) return null;
  return goal / daysInMonth * Math.max(0, Math.min(paceDays(month, today, daysInMonth), daysInMonth));
}

/** Triệu, một số lẻ: 527.692 → "0,5 tr", 3.000.000 → "3 tr". */
export const millions = (n: number) => n >= 1e9 ? `${(n / 1e9).toFixed(2).replace('.', ',')} tỷ` : `${(Math.round(n / 1e5) / 10).toLocaleString('vi-VN')} tr`;
/** "+3 tr" / "−2 tr" / "0": chênh lệch ngắn gọn, dấu trừ là dấu trừ thật. */
export function signedShort(value: number, short: (n: number) => string = millions): string {
  const r = Math.round(value);
  if (!r) return '0';
  return `${r > 0 ? '+' : '−'}${short(Math.abs(r))}`;
}

/** Ô nhập KPI tỉ lệ chốt: "35", "35%", "35,5" → 35.5; rỗng, 0 hay chữ → null (chưa đặt); trên 100 → 100 (anh Vũ 02/11/2026). */
export function parseRate(v: string): number | null {
  const n = Number(v.replace('%', '').replace(',', '.').trim());
  return v.trim() && Number.isFinite(n) && n > 0 ? Math.min(100, Math.round(n * 10) / 10) : null;
}
