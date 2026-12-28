// Danh mục khối trong trang cho ô Tìm mọi thứ (Ctrl K đợt 2, anh Vũ ok 06/12/2026). Mỗi dòng là một khối có id DOM ổn định trên trang:
// gõ tên khối (hoặc từ hay gọi) thì ô tìm mở đúng trang, mở mục Cài đặt nếu cần, cuộn tới khối và nháy viền. Địa chỉ /duong-dan-trang#ma-khoi.
// Thuần dữ liệu, không React. Test chống sót ở tests/khoi-trang.test.ts: id ở đây phải có thật trong file của trang, và mọi id cố định
// trong các file đó phải có ở đây.

/** Mục Cài đặt (trùng SettingsSection ở app/settings-hub.tsx). */
export type CaiDatMuc = 'team' | 'kpi' | 'data' | 'alert' | 'sys';

export type PageBlock = {
  /** Trang chứa khối (id trong PAGE_LIST). */
  view: string;
  /** id DOM của khối, cũng là phần #ma-khoi trên địa chỉ: chữ thường, số, gạch ngang. */
  id: string;
  /** Tên hiện trên màn (tiêu đề khối). */
  label: string;
  /** Từ hay gọi (gõ có dấu hay không dấu đều được). */
  words: string[];
  /** Khối nằm trong mục Cài đặt nào (mở mục đó trước khi cuộn). */
  section?: CaiDatMuc;
  /** Tab con: gợi ý trang đích đọc lúc mở (takeNavHint) để mở đúng tab, ví dụ { 'ai-tab': 'day' }. */
  hint?: Record<string, string>;
  /** id DOM để cuộn tới khi khác `id` (nhiều tab cùng hiện trong một khối). */
  target?: string;
};

const b = (view: string, id: string, label: string, words: string[] = [], section?: CaiDatMuc): PageBlock => ({ view, id, label, words, section });
const tab = (view: string, id: string, label: string, words: string[], hint: Record<string, string>, target?: string): PageBlock => ({ view, id, label, words, hint, target });

export const PAGE_BLOCKS: PageBlock[] = [
  // Điều hành
  b('center', 'can-xu-ly', 'Cần xử lý', ['việc cần làm ngay', 'cần làm ngay', 'việc gấp']),
  b('center', 'tien-do-thang', 'Tiến độ tháng · doanh thu cộng dồn', ['tiến độ tháng', 'doanh thu cộng dồn', 'cộng dồn', 'mục tiêu tháng', 'đạt mục tiêu', '% mục tiêu']), // thẻ Mục tiêu tháng gộp vào đây (đợt S, 06/12/2026)
  b('center', 'ba-bo-phan', 'Ba bộ phận · từ đầu tháng', ['ba bộ phận', '3 bộ phận', 'so ba bộ phận']),
  b('center', 'du-bao-doanh-thu', 'Dự báo doanh thu', ['dự báo', 'dự báo cuối tháng', 'dự báo tuần']),
  b('center', 'doi-chieu-pancake', 'Đơn chốt theo Pancake', ['đối chiếu pancake', 'số tham chiếu pancake', 'so với pancake']),
  b('center', 'xu-huong-30-ngay', 'Xu hướng 30 ngày', ['xu hướng', 'biểu đồ 30 ngày']),
  b('center', 'trang-thai-don', 'Trạng thái đơn', ['vòng trạng thái']),
  b('center', 'xep-hang-pos', 'Xếp hạng POS', ['pos nào cao nhất']),
  b('center', 'van-hanh-don-tom-tat', 'Vận hành đơn', ['chốt xuất đi đã nhận']),
  b('center', 'canh-bao-dong-bo', 'Cảnh báo & đồng bộ', ['cảnh báo ca', 'đồng bộ pos']),
  b('center', 'nhan-vien-dieu-hanh', 'Nhân viên', ['top nhân viên', 'cần hỗ trợ', 'nhân viên cần hỗ trợ']),
  // Tổng quan MKT, Chi phí & ROAS
  b('marketing', 'mkt-orders', 'Đơn New', ['số đơn new']),
  b('marketing', 'mkt-rate', 'Tỉ lệ chốt MKT', ['tl chốt mkt']),
  b('marketing', 'mkt-revenue', 'Doanh thu New', ['dt new']),
  b('marketing', 'top-mkt', 'Top 1-2-3 MKT', ['top mkt', 'top marketer', 'xếp hạng mkt']),
  b('marketing', 'pheu-mkt', 'Phễu đơn Marketing', ['phễu mkt', 'phễu marketing', 'phễu']),
  b('marketing', 'xep-hang-marketer', 'Xếp hạng marketer', ['bảng marketer', 'xếp hạng team marketing', 'dt new đã nhận', 'doanh thu new đã nhận']),
  b('marketing', 'mkt-cskh-chot', 'Đơn MKT do CSKH chốt', ['tỉ lệ mkt qua cskh', 'mkt dính cskh', 'cskh chốt đơn mkt']),
  b('mkt-roas', 'nhap-chi-phi', 'Nhập chi phí', ['nhập chi phí quảng cáo', 'tải file chi phí']),
  b('mkt-roas', 'chi-phi-theo-ngay', 'Chi phí theo ngày', ['chi phí ngày']),
  b('mkt-roas', 'roas-theo-marketer', 'ROAS theo marketer', ['roas marketer', 'bảng roas']),
  // So sánh nhân viên, Tổng quan Sale / CSKH
  b('compare', 'hieu-suat-doi-ngu', 'Hiệu suất đội ngũ', ['biểu đồ tỉ lệ chốt']),
  b('compare', 'don-chia-ty-le-chot', 'Đơn chia vs. tỷ lệ chốt', ['đơn chia và tỉ lệ chốt', 'biểu đồ chấm']),
  b('compare', 'so-sanh-chi-tiet', 'So sánh chi tiết nhân viên', ['bảng nhân viên sale', 'bảng nhân viên', 'xếp hạng sale', 'bảng so sánh']),
  b('sale-overview', 'sale-packed', 'DT đóng hàng trở đi', ['doanh thu đóng hàng', 'đóng hàng trở đi']),
  b('sale-overview', 'top-sale', 'Top 1-2-3 Sale', ['top sale', 'xếp hạng sale']),
  b('sale-overview', 'du-doan-khuyen-nghi', 'Dự đoán & khuyến nghị', ['dự đoán khuyến nghị', 'khuyến nghị', 'sức chứa sale', 'sức chứa', 'lý do không mua']),
  b('sale-overview', 'chot-theo-nhom-san-pham', 'Chốt theo nhóm sản phẩm', ['nhóm sản phẩm sale', 'theo nhóm sản phẩm', 'bảng nhân viên sale theo nhóm']),
  b('cskh-overview', 'cskh-origin', 'Tự ups & từ MKT', ['tự ups cskh', 'nguồn đơn cskh']),
  b('cskh-overview', 'top-cskh', 'Top 1-2-3 CSKH', ['top cskh', 'xếp hạng cskh']),
  // Trong ngày
  b('shift', 'theo-gio', 'Theo giờ', ['chốt nóng theo giờ', 'chốt nóng ca sáng', 'chốt nóng ca chiều', 'số nhận theo giờ']),
  b('shift', 'nhan-vien-trong-ca', 'Nhân viên trong ca', ['chốt nóng từng người', 'nhân viên ca']),
  b('shift', 'xac-nhan-moi-nhat', 'Xác nhận mới nhất', ['đơn vừa xác nhận']),
  b('shift', 'canh-bao-ca', 'Cảnh báo', ['cảnh báo trong ca', 'chốt thấp', 'quá tải']),
  // Lý do hoàn, Vận đơn, Vận hành đơn
  b('returns', 'bang-ly-do-hoan', 'Lý do hoàn', ['lý do hoàn theo sản phẩm', 'lý do hoàn theo pos', 'bảng lý do hoàn']),
  b('van-don', 'theo-don-vi-van-chuyen', 'Theo đơn vị vận chuyển', ['đơn vị vận chuyển', 'hãng vận chuyển', 'nhà xe', 'ghn', 'ghtk', 'viettel post']),
  b('van-don', 'vd-chi-tiet', 'Chi tiết theo người', ['vận đơn chi tiết', 'bảng của sếp', 'đơn xuất đi theo người', 'tỉ lệ thành công']),
  b('van-don', 'vd-cho-xac-nhan', 'Thời gian chờ Vận đơn xác nhận', ['chờ vận đơn', 'thời gian chờ', 'chờ xác nhận bao lâu', 'đơn đang chờ']),
  b('van-don', 'vd-return', 'Hoàn trong kỳ', ['đơn hoàn vận đơn', 'hoàn trong kỳ', 'tỉ lệ hoàn vận đơn']),
  b('van-don', 'vd-sellers', 'Phía lên đơn (Sale, CSKH)', ['người lên đơn']),
  b('van-don', 'vd-xac-nhan', 'Phía xác nhận (Vận đơn)', ['người xác nhận', 'phía xác nhận']),
  // Tab "Xem theo" của Vận đơn: cùng bảng Phía lên đơn, đổi cấp người / team / bộ phận (đợt 3, 06/12/2026).
  tab('van-don', 'theo-tung-nguoi', 'Xem theo từng người', ['vận đơn từng người', 'người lên đơn từng người'], { 'van-don.level': 'person' }, 'vd-sellers'),
  tab('van-don', 'theo-tung-team', 'Xem theo từng team', ['vận đơn từng team', 'vận đơn theo team'], { 'van-don.level': 'team' }, 'vd-sellers'),
  tab('van-don', 'theo-tung-bo-phan', 'Xem theo từng bộ phận', ['vận đơn từng bộ phận', 'vận đơn theo bộ phận'], { 'van-don.level': 'dept' }, 'vd-sellers'),
  b('van-don', 'vd-ly-do-khong-xac-nhan', 'Lý do không xác nhận được', ['không xác nhận được', 'lý do hủy chờ xác nhận']),
  b('pipeline', 'hanh-trinh-don', 'Hành trình đơn trong kỳ', ['hành trình đơn', 'đơn kẹt lâu', 'đơn đi tới đâu']),
  b('pipeline', 'van-hanh-theo-pos', 'Theo POS', ['vận hành theo pos']),
  b('pipeline', 'van-hanh-theo-nhan-vien', 'Theo nhân viên', ['vận hành theo nhân viên', 'tỉ lệ xuất đi từng người']),
  // Lương
  b('luong', 'tong-theo-co-che', 'Tổng theo nhóm', ['tổng theo cơ chế', 'tổng hoa hồng theo cơ chế', 'tổng lương theo cơ chế']),
  b('luong', 'cach-tinh-luong', 'Cách tính và nguồn số liệu', ['cách tính lương', 'cách tính hoa hồng', 'nguồn số liệu lương']),
  tab('luong', 'muc-chung-nhom', 'Mức chung của 8 nhóm', ['cơ chế hoa hồng', 'bậc hoa hồng sale', 'sửa bậc hoa hồng', 'lương cơ bản', 'lương cơ bản theo kpi', 'thử việc'], { 'luong.tab': 'chung' }),
  tab('luong', 'pos-theo-du-an', 'POS thuộc dự án nào', ['pos của dự án', 'pos theo dự án'], { 'luong.tab': 'chung' }),
  tab('luong', 'lich-su-luong', 'Lịch sử sửa lương', ['lịch sử lương', 'ai sửa lương'], { 'luong.tab': 'lich-su' }),
  // Thói quen xem
  b('thoi-quen-xem', 'trang-hay-mo', 'Trang hay mở', ['trang hay xem nhất']),
  b('thoi-quen-xem', 'bo-loc-hay-chon', 'Bộ lọc hay chọn', ['kỳ hay chọn', 'pos hay chọn']),
  b('thoi-quen-xem', 'thong-so-duoc-xem', 'Thông số được xem', ['thẻ số hay xem', 'số hay bấm']),
  b('thoi-quen-xem', 'bao-cao-cham', 'Báo cáo chậm', ['trang chậm', 'tải chậm']),
  b('thoi-quen-xem', 'gio-hay-xem', 'Giờ hay xem', ['giờ sếp xem', 'giờ xem', 'xem lúc mấy giờ']),
  // Cài đặt: Team & tài khoản
  b('config', 'chia-team', 'Chia team', ['chia team', 'mentor', 'leader', 'gắn zalo'], 'team'),
  b('config', 'trang-thai-nhan-vien', 'Trạng thái nhân viên', ['tạm nghỉ', 'đã nghỉ', 'người nghỉ'], 'team'),
  b('config', 'so-do-quyen', 'Sơ đồ quyền', ['phân quyền', 'ai xem được gì', 'quyền xem'], 'team'),
  b('config', 'team-marketing', 'Team Marketing', ['team mkt', 'chia team mkt'], 'team'),
  b('config', 'doi-bo-phan', 'Đổi bộ phận, dự án', ['đổi bộ phận', 'dự án chính', 'chuyển bộ phận'], 'team'),
  b('config', 'tai-khoan', 'Tài khoản & phân quyền', ['tài khoản', 'thêm tài khoản', 'tạo tài khoản', 'người dùng', 'đặt lại mật khẩu'], 'team'),
  b('config', 'noi-web-nhan-su', 'Liên kết web nhân sự', ['nối web nhân sự', 'web nhân sự', 'đồng bộ nhân sự'], 'team'),
  // Cài đặt: Mục tiêu & chỉ số
  b('config', 'kpi-bo-phan-pos', 'KPI bộ phận × POS', ['kpi bộ phận', 'kpi pos'], 'kpi'),
  b('config', 'muc-tieu', 'Mục tiêu tháng', ['mục tiêu doanh thu', 'đặt mục tiêu', 'ca làm việc'], 'kpi'),
  b('config', 'top-bo-phan', 'Top 1-2-3 từng bộ phận', ['đặt top', 'chỉ số xếp hạng', 'cài top'], 'kpi'),
  b('config', 'ngay-le', 'Ngày lễ cố định trong năm', ['ngày nghỉ', 'ngày lễ', 'nghỉ lễ'], 'kpi'),
  // Cài đặt: Dữ liệu Pancake
  b('config', 'ket-noi-pos', 'Kết nối POS', ['thêm pos', 'nối pos', 'api key', 'shop id', 'kết nối pancake'], 'data'),
  b('config', 'lich-dong-bo', 'Đồng bộ nền', ['lịch đồng bộ', 'đồng bộ ngay', 'đồng bộ pancake'], 'data'),
  b('config', 'danh-muc-pancake', 'Danh mục dữ liệu Pancake có thể kéo về', ['danh mục pancake', 'endpoint pancake'], 'data'),
  // Cài đặt: Cảnh báo, Hệ thống
  b('config', 'canh-bao-dat-tay', 'Cảnh báo gửi vào app', ['đặt cảnh báo', 'ngưỡng đỏ', 'ngưỡng tỉ lệ chốt', 'ngưỡng hoàn hủy'], 'alert'),
  b('config', 'canh-bao-telegram', 'Cảnh báo Telegram', ['cảnh báo', 'telegram', 'ngưỡng chốt nóng'], 'alert'),
  b('config', 'canh-gac', 'Canh gác 24/7', ['canh gác', 'canh máy', 'báo khi đồng bộ ngừng'], 'alert'),
  b('config', 'sao-luu', 'Sao lưu đêm', ['sao lưu', 'khôi phục', 'backup'], 'sys'),
  // Tab của Hỏi AI (đợt 3, 06/12/2026).
  tab('ai-ask', 'ai-chat', 'Chat với AI', ['chat ai', 'hỏi đáp ai', 'trò chuyện ai'], { 'ai-tab': 'chat' }),
  tab('ai-ask', 'ai-hom-qua-lech', 'Hôm qua dự báo lệch', ['dự báo lệch', 'hôm qua lệch', 'dự báo hôm qua'], { 'ai-tab': 'day' }),
  tab('ai-ask', 'ai-tuan-truoc-lech', 'Tuần trước dự báo lệch', ['tuần trước lệch', 'dự báo tuần trước'], { 'ai-tab': 'week' }),
];

const BY_ID = new Map(PAGE_BLOCKS.map((x) => [`${x.view}#${x.id}`, x]));

/** Khối của trang theo phần #ma-khoi trên địa chỉ (không có: undefined). */
export function blockOf(view: string, hash: string): PageBlock | undefined {
  return BY_ID.get(`${view}#${hash.replace(/^#/, '')}`);
}
