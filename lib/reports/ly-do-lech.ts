// So tỷ trọng lý do không chốt giữa hai kỳ. File thuần: trang và test dùng chung.
/** Thay đổi tỷ trọng của một nhóm so với kỳ trước, tính bằng điểm phần trăm (anh Vũ 30/12/2026: kỳ trước ít đơn thì so số đơn không nói lên gì). */
export const lechTyTrong = (g: { n: number; prev: number }, r: { total: number; prevTotal: number }) => r.total && r.prevTotal ? (g.n / r.total - g.prev / r.prevTotal) * 100 : null;
/** Đổi dưới mức này thì coi như không đổi: nhãn xám. */
export const LECH_DANG_KE = 3;
