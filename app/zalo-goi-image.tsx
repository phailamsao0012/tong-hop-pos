// Ảnh tự chọn của gói báo cáo Zalo từng người (anh Vũ duyệt 09/12/2026). Từ 12/12/2026 giống hẳn mẫu thẻ ZBS màu xanh lá:
// thẻ dựng ở lib/zalo/goi/trang.ts (cùng chỗ tính chiều cao và chia trang), vẽ ở app/zalo-the.tsx.
import type { GoiReport } from '@/lib/zalo/goi/danh-muc';
import { GOI_IMAGE_WIDTH, goiDoc } from '@/lib/zalo/goi/trang';
import { TheView } from '@/app/zalo-the';

export const GoiImageView = ({ r }: { r: GoiReport }) => <TheView doc={goiDoc(r)} width={GOI_IMAGE_WIDTH} />;
