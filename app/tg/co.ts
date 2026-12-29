// Cờ giao diện tối giản theo Bản A (plan 2026-12-29-giao-dien-toi-gian, anh Vũ duyệt 29/12/2026).
// Đặt THP_TOI_GIAN=1 lúc dựng thì web lên giao diện mới; không đặt thì web y như trước (vite.config.ts thay giá trị lúc dựng).
export const TOI_GIAN = process.env.THP_TOI_GIAN === '1';
