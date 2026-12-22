// Tìm bài sản phẩm theo tên viết trong sheet, để lấy ảnh hộp thuốc và nối sang bài học.
import { danhMuc } from './bai-du-lieu';
import { foldVi } from './types';

const gon = (ten: string) => foldVi(ten).replace(/[^a-z0-9]/g, '');

/** Tên gọi tắt trong kịch bản và bảng giá của công ty. */
const GOI_TAT = [{ khoa: 'mencaotoi', ma: 'SP17' }, { khoa: 'growth', ma: 'SP11' }, { khoa: 'bioclean', ma: 'SP18' }, { khoa: 'glucokc', ma: 'SP14' }];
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
  return [...khoaTen, ...GOI_TAT].find(({ khoa }) => ten.includes(khoa))?.ma;
}
