'use client';

// Nút "Thêm" trên thanh trên (khung mới G2, anh Vũ ok 06/12/2026): gom các nút phụ trước đây nằm rải trên thanh
// (Trình chiếu, Cách tính, Sáng/Tối, Sao chép đường dẫn) vào một menu thả, mỗi việc tới được trong ≤ 2 lần bấm.
// Bộ lọc (bộ phận, văn phòng, team, trạng thái đơn) không nằm ở đây mà ở hàng "Đang xem" (app/dang-xem-bar.tsx).
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Calculator, ChevronLeft, ChevronRight, Copy, Ellipsis, MonitorPlay, Tv } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { useMediaQuery } from './use-media';
import { MetricSettingsPanel, useMetricSettingsChanged } from './metric-settings';
import { ThemeSwitch } from './ui-kit';

/** Chấm gợi ý trên nút "Thêm" trong 7 ngày đầu kể từ lần đầu thấy khung mới (người quen chỗ nút cũ). */
const HINT_KEY = 'thp.them.firstSeen';
const HINT_DAYS = 7;
let hintCache: boolean | null = null;
function readHint(): boolean {
  if (hintCache !== null) return hintCache;
  try {
    const now = Date.now();
    const first = Number(window.localStorage.getItem(HINT_KEY) ?? 0) || now;
    if (first === now) window.localStorage.setItem(HINT_KEY, String(now));
    hintCache = now - first < HINT_DAYS * 86_400_000;
  } catch { hintCache = false; /* trình duyệt chặn lưu trữ: không hiện chấm */ }
  return hintCache;
}
const noSub = () => () => {};
function useNewHint(): boolean {
  return useSyncExternalStore(noSub, readHint, () => false);
}

const ROW = 'flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm text-ink hover:bg-surface-2 focus-visible:bg-surface-2';

export function ThemMenu({ onPresent, onCopyPath, onTv, showMetrics = true }: {
  /** Trình chiếu toàn màn hình; không truyền thì không hiện mục này. */ onPresent?: () => void;
  /** Sao chép đường dẫn trang đang mở. */ onCopyPath?: () => void;
  /** Màn hình TV (chỉ trang Điều hành, màn rộng). */ onTv?: () => void;
  /** Mục "Cách tính" (ẩn với tài khoản không xem báo cáo). */ showMetrics?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<'menu' | 'metrics'>('menu');
  const metricsChanged = useMetricSettingsChanged();
  const hint = useNewHint();
  const close = () => setOpen(false);
  // Điện thoại (khung mới G2 bước 7): "Thêm" mở thành ngăn kéo từ dưới lên, nút to dễ bấm; máy tính vẫn là menu thả.
  const phone = useMediaQuery('(max-width: 767px)');
  const onOpenChange = (o: boolean) => { setOpen(o); if (!o) setPanel('menu'); };
  // Ô Tìm mọi thứ (lệnh "Trình chiếu", "Cách tính") gọi tới đây bằng sự kiện cửa sổ, không cần nút nằm sẵn trên thanh.
  useEffect(() => {
    const present = () => onPresent?.();
    const metrics = () => { if (showMetrics) { setPanel('metrics'); setOpen(true); } };
    window.addEventListener('thp-present', present);
    window.addEventListener('thp-cach-tinh', metrics);
    return () => { window.removeEventListener('thp-present', present); window.removeEventListener('thp-cach-tinh', metrics); };
  }, [onPresent, showMetrics]);
  const body = (
    <>
        {panel === 'metrics' ? (
          <>
            <button type="button" className={`${ROW} font-semibold`} onClick={() => setPanel('menu')}><ChevronLeft size={15} aria-hidden="true" />Cách tính</button>
            <div className="space-y-2 border-t pt-1.5"><MetricSettingsPanel /></div>
          </>
        ) : (
          <>
            {onPresent && <button type="button" className={ROW} onClick={() => { close(); onPresent(); }}><MonitorPlay size={15} aria-hidden="true" />Trình chiếu<span className="ml-auto text-[11px] text-ink-3">Esc để thoát</span></button>}
            {onTv && <button type="button" className={ROW} onClick={() => { close(); onTv(); }}><Tv size={15} aria-hidden="true" />Màn hình TV<span className="ml-auto text-[11px] text-ink-3">Esc để thoát</span></button>}
            {showMetrics && <button type="button" className={ROW} onClick={() => setPanel('metrics')}>
              <Calculator size={15} aria-hidden="true" />Cách tính tỷ lệ
              {metricsChanged && <span className="rounded-full bg-warn-bg px-1.5 text-[10.5px] font-bold text-warn">đã đổi</span>}
              <ChevronRight size={14} className="ml-auto text-ink-3" aria-hidden="true" />
            </button>}
            {onCopyPath && <button type="button" className={ROW} onClick={() => { close(); onCopyPath(); }}><Copy size={15} aria-hidden="true" />Sao chép đường dẫn trang</button>}
            <div className="flex items-center justify-between gap-2 border-t px-2 pb-1 pt-2">
              <span className="text-sm text-ink">Giao diện</span>
              <ThemeSwitch />
            </div>
          </>
        )}
    </>
  );
  if (phone) return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerTrigger render={<button type="button" className={`btn sm relative ${metricsChanged ? 'is-warn' : ''}`} aria-label="Thêm: trình chiếu, cách tính, giao diện, sao chép đường dẫn" title="Thêm" />}>
        <Ellipsis size={15} aria-hidden="true" /><span className="hidden sm:inline">Thêm</span>
        {hint && <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-primary" aria-hidden="true" />}
      </DrawerTrigger>
      <DrawerContent className="max-h-[85vh] gap-1 overflow-y-auto px-3 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-2 [&_button]:min-h-11">
        <DrawerTitle className="px-2 pb-1 text-sm font-semibold text-ink">Thêm</DrawerTitle>
        {body}
      </DrawerContent>
    </Drawer>
  );
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger render={<button type="button" className={`btn sm relative ${metricsChanged ? 'is-warn' : ''}`} aria-label="Thêm: trình chiếu, cách tính, giao diện, sao chép đường dẫn" title="Thêm" />}>
        <Ellipsis size={15} aria-hidden="true" /><span className="hidden sm:inline">Thêm</span>
        {hint && <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-primary" aria-hidden="true" />}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 max-h-[75vh] gap-1 overflow-y-auto p-1.5">
        {body}
      </PopoverContent>
    </Popover>
  );
}
