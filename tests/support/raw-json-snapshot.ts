// Đợt B (09/12/2026): JSON gốc đơn nằm ở raw_pos_order_json. Ảnh chụp bảng đơn đọc JSON như web đọc (bảng mới trước, cột cũ sau),
// để so đường ghi cũ (JSON trong cột) với đường ghi mới (JSON ở bảng riêng).
export const snapshotSelect = (table: string, order: string) => table === 'raw_pos_orders'
  ? `SELECT o.*, COALESCE((SELECT j.raw_json FROM raw_pos_order_json j WHERE j.id=o.id), o.raw_json) AS json_now FROM raw_pos_orders o ORDER BY ${order}`
  : `SELECT * FROM ${table} ORDER BY ${order}`;
export function foldJson<T extends Record<string, unknown>>(row: T): T {
  if ('json_now' in row) { (row as Record<string, unknown>).raw_json = row.json_now; delete (row as Record<string, unknown>).json_now; }
  return row;
}
