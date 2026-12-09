import { isXemThu } from '@/lib/demo/mode';

// Thoát là đường của máy chủ PC (pc/xem-thu.ts), không phải trang Next, nên dùng form GET để trình duyệt tải hẳn trang mới.
/** Dải nhỏ cuối màn hình bản demo. Bản xem thử trên PC (07/12/2026) có nút Thoát về web thật (pc/xem-thu.ts xoá cookie xem thử). */
/** moi: bản demo giao diện mới (THP_UI_MOI=1) thêm lớp 'moi' cho kiểu dáng mới. */
export function DemoRibbon({ moi = false }: { moi?: boolean } = {}) {
  return isXemThu() ? (
    <div className={`demo-ribbon${moi ? ' moi' : ''}`} role="note">
      Bản xem thử · số liệu ảo · <form action="/thoat-xem-thu" method="get" className="inline"><button type="submit" className="demo-ribbon-out">Thoát</button></form>
    </div>
  ) : (
    <div className={`demo-ribbon${moi ? ' moi' : ''}`} role="note">Bản demo · người và số liệu ảo</div>
  );
}
