// Tên hiển thị giống hệt tên cửa hàng trên Pancake (anh Vũ 07/12/2026 "cho tên giống hệt nhé", ảnh bản mới nhất 15h20); mã id giữ nguyên.
// Tên cũ ở POS_TEN_CU: vẫn dùng để ghép Shop ID theo tên, lệnh bot và tìm Ctrl K.
export const POS = [
  { id: 'sieu-vo-gao', name: 'MGT - GENTADOX' },
  { id: 'mgt-apex', name: 'MGT - APEX' },
  { id: 'thuy-san', name: 'MGT - THUỶ SẢN' },
  { id: 'bio-nano', name: 'MGT - DOXY TYLO' },
  { id: 'megaroot', name: 'MGT - MEGAROOT' },
  { id: 'oxytetra', name: 'MGT - MYCOS SUIS' },
  // Thêm 01/12/2026 (anh Vũ "đưa vào"). Tên đúng như trên Pancake. 02/12/2026 bỏ MGT: là cửa hàng tổng trên Pancake, đưa vào sẽ cộng trùng doanh thu.
  { id: 'ho-hap-combo-2', name: 'MGT - HÔ HẤP & COMBO 2' },
] as const;
/** Tên POS trước khi đổi theo Pancake (07/12/2026): ghép cửa hàng theo tên, lệnh bot, tìm Ctrl K vẫn nhận tên cũ. */
export const POS_TEN_CU: Readonly<Record<string, readonly string[]>> = {
  'sieu-vo-gao': ['Siêu Vô Gạo'], oxytetra: ['Oxytetra - Megatech'], 'ho-hap-combo-2': ['HÔ HẤP - COMBO 2'],
  'bio-nano': ['BIO NANO', 'TEAM GÀ'], 'thuy-san': ['THỦY SẢN MEGATECH', 'MGT- THUỶ SẢN'], megaroot: ['MEGAROOT'],
};
/** Mọi tên của một POS (tên hiện tại, tên cũ) để so khớp chữ. */
export const posTenSo = (p: { id: string; name: string }) => [p.name, ...(POS_TEN_CU[p.id] ?? [])];
/** Thứ tự POS ở MỌI chỗ chọn POS (hàng viên, nút POS, ô chọn, Cài đặt quyền), theo danh sách cửa hàng trên Pancake (anh Vũ 07/12/2026).
 *  Chỉ thứ tự hiển thị ở chỗ chọn: không đổi mảng POS, tên POS hay thứ tự bảng / ảnh Zalo. POS chưa có trong danh sách đứng cuối. */
export const POS_THU_TU: readonly string[] = ['sieu-vo-gao', 'oxytetra', 'ho-hap-combo-2', 'bio-nano', 'thuy-san', 'megaroot', 'mgt-apex'];
export const posTheoThuTu = <T extends { id: string }>(list: readonly T[]): T[] => {
  const rank = (id: string) => { const i = POS_THU_TU.indexOf(id); return i < 0 ? POS_THU_TU.length : i; };
  return [...list].sort((a, b) => rank(a.id) - rank(b.id));
};
/** Mọi POS theo thứ tự chỗ chọn. */
export const POS_CHON = posTheoThuTu(POS);
/** 6 POS gốc (trước 01/12/2026). Đồng bộ tự ghép Shop ID theo tên chỉ cho các POS này; POS thêm về sau chủ hệ thống ghép tay
 *  (Cấu hình → Kết nối) để lịch sử chỉ kéo sau 22h30 (anh Vũ). POS ngoài danh sách này chưa có Shop ID = "chưa kết nối", không phải lỗi. */
export const POS_GOC: readonly string[] = ['sieu-vo-gao', 'mgt-apex', 'thuy-san', 'bio-nano', 'megaroot', 'oxytetra'];
/** POS thêm sau (không thuộc POS_GOC) và chưa đồng bộ lần nào: hiện "chưa kết nối", không báo lỗi / chậm. */
export const isUnconnectedNewPos = (posId: string, lastSyncAt: string | null | undefined, lastError?: string | null) =>
  !POS_GOC.includes(posId) && !lastSyncAt && !lastError;
export const EMPLOYEES = [
  { id: 'anh', name: 'Nguyễn Minh Anh' },
  { id: 'bao', name: 'Trần Quốc Bảo' },
  { id: 'ha', name: 'Lê Thu Hà' },
  { id: 'linh', name: 'Phạm Gia Linh' },
] as const;
export const PRODUCTS = [
  { id: 'apex', name: 'APEX' },
  { id: 'bio', name: 'BIO NANO' },
  { id: 'root', name: 'MEGAROOT' },
  { id: 'oxy', name: 'Oxytetra' },
  { id: 'feed', name: 'Siêu vỏ gạo' },
] as const;

export type Assignment = {
  id: string;
  posId: string;
  phone: string;
  employeeId: string;
  assignedAt: string;
  batchId: string;
};
export type OrderItem = {
  productId: string;
  quantity: number;
  netValue: number;
};
export type OrderStatus = 'confirmed' | 'delivered' | 'returned' | 'cancelled';
export type Order = {
  id: string;
  posId: string;
  phone: string;
  closerId: string;
  createdAt: string;
  confirmedAt: string | null;
  deliveredAt: string | null;
  status: OrderStatus;
  hotValue: number;
  currentValue: number;
  netMerchandise: number;
  returnValue: number;
  items: OrderItem[];
};
export type Customer = {
  posId: string;
  phone: string;
  name: string;
  note: string;
};
export type Dataset = {
  assignments: Assignment[];
  orders: Order[];
  customers: Customer[];
  updatedAt: string | null;
  mode: 'empty' | 'demo' | 'live';
  historyStart: string | null;
  quality?: {
    missingConfirmed: number;
    limitedHistory: boolean;
    connectedPos: number;
    oldestSyncAt: string | null;
  };
};
export type Filters = {
  start: string;
  end: string;
  posIds: string[];
  employeeIds: string[];
  productIds: string[];
};
export function customerKey(posId: string, phone: string) {
  return `${posId}:${phone.replace(/\D/g, '')}`;
}
export function inRange(iso: string | null, start: string, end: string) {
  return !!iso && iso.slice(0, 10) >= start && iso.slice(0, 10) <= end;
}
