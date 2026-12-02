export const POS = [
  { id: 'sieu-vo-gao', name: 'Siêu Vô Gạo' },
  { id: 'mgt-apex', name: 'MGT - APEX' },
  { id: 'thuy-san', name: 'THỦY SẢN MEGATECH' },
  { id: 'bio-nano', name: 'BIO NANO' },
  { id: 'megaroot', name: 'MEGAROOT' },
  { id: 'oxytetra', name: 'Oxytetra - Megatech' },
  // Thêm 01/12/2026 (anh Vũ "đưa vào"). Tên đúng như trên Pancake. 02/12/2026 bỏ MGT: là cửa hàng tổng trên Pancake, đưa vào sẽ cộng trùng doanh thu.
  { id: 'ho-hap-combo-2', name: 'HÔ HẤP - COMBO 2' },
] as const;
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
