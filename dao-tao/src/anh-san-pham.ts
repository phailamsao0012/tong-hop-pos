// Ảnh sản phẩm lấy từ sheet là đường dẫn Google, học viên không mở được: thay bằng ảnh studio của bài sản phẩm cùng tên.
import { anhDaiDien, danhMuc } from './bai-du-lieu';
import { foldVi } from './types';

const anh = anhDaiDien as Record<string, { tep: string; loai: string }>;

export function duongDanAnhBai(ma: string): string {
  const { tep } = anh[ma];
  return tep.startsWith('../3d/') ? tep.slice(2) : `/hoc/${tep.slice(2)}`;
}

const gon = (ten: string) => foldVi(ten).replace(/[^a-z0-9]/g, '');

/** "Men cao tỏi ALLZYME (ALL ZYM)" khớp cả tên đầy đủ, phần trong ngoặc và phần viết hoa. */
const khoaTen = danhMuc
  .filter(({ ma }) => ma.startsWith('SP'))
  .flatMap(({ ma, ten }) => {
    const [chinh, phu = ''] = ten.split('(');
    const vietHoa = chinh.split(' ').filter(chu => chu === chu.toUpperCase()).join(' ');
    return [chinh, vietHoa, phu.replace(/^bao bì in /, '')]
      .map(gon)
      .filter(khoa => khoa.length >= 5)
      .map(khoa => ({ khoa, ma }));
  })
  .sort((a, b) => b.khoa.length - a.khoa.length);

export function maBaiSanPham(tenSanPham: string): string | undefined {
  const ten = gon(tenSanPham);
  return khoaTen.find(({ khoa }) => ten.includes(khoa))?.ma;
}

export function anhSanPham(tenSanPham: string, anhSheet?: string): string | undefined {
  if (anhSheet?.startsWith('/anh/')) return anhSheet;
  const ma = maBaiSanPham(tenSanPham);
  return ma && anh[ma].loai === 'studio' ? duongDanAnhBai(ma) : undefined;
}
