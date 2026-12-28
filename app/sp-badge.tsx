// Ký hiệu C cho sản phẩm (anh Vũ ok 09/12/2026 16h19): ảnh sản phẩm + mã 3 chữ, màu theo nhóm lớn; combo là viên đậm có ảnh các món.
// Bảng mã: lib/shared/san-pham-chung.ts. Rê chuột hiện tên đầy đủ.
import { SEGMENT_KY_HIEU, SP_ANH, SP_BY_KH, SP_COMBO, spKhOf, type SpNhomLon } from '@/lib/shared/san-pham-chung';

const NHOM_CLASS: Record<SpNhomLon, string> = {
  'Thuốc chính': 'sp-c1', 'Hỗ trợ hô hấp': 'sp-c2', 'Sát trùng': 'sp-c3', 'Dinh dưỡng': 'sp-c4', 'Vỗ béo': 'sp-c5', 'Men, vi sinh': 'sp-c6',
  Gan: 'sp-c10', 'Diệt ruồi': 'sp-c8', 'Phân bón': 'sp-c7', 'Thuỷ sản': 'sp-c9', 'Không tính là hàng bán': 'sp-c8',
};
const Anh = ({ kh }: { kh: string }) => SP_ANH.has(kh) ? <span aria-hidden="true" className="sp-img" style={{ backgroundImage: `url(/sp/${kh}.png)` }} /> : null;

/** Viên một sản phẩm hoặc combo theo mã. */
export function SpBadge({ kh }: { kh: string }) {
  const combo = SP_COMBO[kh];
  if (combo) {
    return (
      <span className="sp-badge sp-combo" title={combo.ten}>
        <span className="sp-in">{SP_ANH.has(kh) ? <Anh kh={kh} /> : combo.mon.map((m) => <Anh key={m} kh={m} />)}</span>{kh}
      </span>
    );
  }
  const sp = SP_BY_KH[kh];
  if (!sp) return null;
  return <span className={`sp-badge ${NHOM_CLASS[sp.nhom]}`} title={`${sp.ten} · ${sp.nhom}`}><Anh kh={kh} />{kh}</span>;
}

/** Viên theo tên món trên Pancake (bảng sản phẩm): tên chưa xếp nhóm thì không hiện gì. */
export function SpOfName({ name }: { name: string }) {
  const kh = spKhOf(name);
  return kh ? <SpBadge kh={kh} /> : null;
}

/** Viên theo thẻ đơn (gentadox, oxy, ho-hap...). */
export function SegBadge({ seg }: { seg: string }) {
  const kh = SEGMENT_KY_HIEU[seg];
  return kh ? <SpBadge kh={kh} /> : null;
}
