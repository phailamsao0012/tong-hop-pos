// Đợt B "nhanh như Pancake" (anh Vũ duyệt 09/12/2026): JSON gốc của đơn Pancake (~10 KB/đơn, 63% DB) nằm ở bảng riêng
// raw_pos_order_json để mọi câu quét raw_pos_orders không phải đọc qua nó. Cột cũ raw_pos_orders.raw_json giữ lại (đêm
// chuyển sẽ làm rỗng; PC tạo bảng lúc khởi động, pc/server.ts); khi chưa chuyển xong, đọc ưu tiên bảng mới rồi mới tới cột cũ.
export const RAW_JSON_TABLE_SQL = 'CREATE TABLE IF NOT EXISTS raw_pos_order_json (id TEXT PRIMARY KEY NOT NULL, raw_json TEXT)';

/** Biểu thức SQL trả JSON gốc của đơn có bí danh `alias` (cần cột id và raw_json của raw_pos_orders). */
export const rawJsonOf = (alias: string) =>
  `COALESCE((SELECT j.raw_json FROM raw_pos_order_json j WHERE j.id=${alias}.id),${alias}.raw_json)`;

/** JSON đọc được bằng json_extract: chuỗi hỏng hoặc trống coi như không có dữ liệu, không làm lỗi cả câu (31/12/2026). */
export const jsonDuoc = (expr: string) => `CASE WHEN json_valid(${expr}) THEN ${expr} ELSE '{}' END`;

/** Đơn có JSON gốc hay không (ở bảng mới hoặc cột cũ). */
export const hasRawJsonOf = (alias: string) =>
  `(${alias}.raw_json IS NOT NULL OR EXISTS (SELECT 1 FROM raw_pos_order_json j WHERE j.id=${alias}.id))`;

/** Câu ghi JSON gốc của một đơn: có thì ghi đè, null thì xoá. */
export function rawJsonStatement(db: D1Database, id: string, json: string | null) {
  return json === null
    ? db.prepare('DELETE FROM raw_pos_order_json WHERE id=?').bind(id)
    : db.prepare('INSERT INTO raw_pos_order_json (id,raw_json) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET raw_json=excluded.raw_json').bind(id, json);
}

/** Cho câu dùng JSON gốc nhiều lần trên nhiều dòng: nối trái theo khoá chính rồi dùng `expr` (bí danh bảng đơn `alias`). */
export const rawJsonJoin = (alias: string) => ({
  join: `LEFT JOIN raw_pos_order_json rj_${alias} ON rj_${alias}.id=${alias}.id`,
  expr: `COALESCE(rj_${alias}.raw_json,${alias}.raw_json)`,
});
