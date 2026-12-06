// Đường dẫn cho từng trang, như thư mục trên máy (anh Vũ 04/12/2026: "các trang trên web đồng bộ như tệp ở trên PC, có đường dẫn").
// Trang thuộc bộ phận: /<bộ phận>/<tab>, ví dụ /giao-viec/cai-dat-bao-cao; trang lẻ: /<tên trang>, ví dụ /luong.
// Tên lấy theo đúng menu (DEPT_LAYOUT + PAGE_LIST), viết thường, bỏ dấu, nối bằng gạch ngang. Một nơi duy nhất, có test.
import { DEPT_LAYOUT } from './nav-structure';
import { PAGE_LIST } from './page-list';

export type PageRoute = {
  view: string;
  dept?: string;
  path: string;
  trail: string[];
};

const DEPT_SLUG: Record<string, string> = { khach: 'khach-hang' };
/** Trang mở mặc định khi vào '/': Điều hành. */
export const HOME_VIEW = 'center';

/** Bỏ dấu tiếng Việt, viết thường, chỉ giữ chữ và số, nối bằng gạch ngang. */
export function slugVi(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/&/g, ' va ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildRoutes(
  pages: readonly { id: string; label: string }[] = PAGE_LIST,
): PageRoute[] {
  const out: PageRoute[] = [],
    inDept = new Set<string>();
  for (const d of DEPT_LAYOUT) {
    const base = DEPT_SLUG[d.key] ?? d.key;
    for (const s of d.sections)
      for (const [id, label] of s.tabs) {
        inDept.add(id);
        out.push({
          view: id,
          dept: d.key,
          path: `/${base}/${slugVi(label)}`,
          trail: [d.label, label],
        });
      }
  }
  for (const p of pages)
    if (!inDept.has(p.id))
      out.push({ view: p.id, path: `/${slugVi(p.label)}`, trail: [p.label] });
  return out;
}

export const ROUTES = buildRoutes();
const BY_PATH = new Map(ROUTES.map((r) => [r.path, r]));

/** Đường dẫn của trang; trang có ở nhiều bộ phận (Tăng trưởng, Hồ sơ...) lấy theo bộ phận đang mở. */
export function routeOf(view: string, dept?: string): PageRoute | undefined {
  return (
    ROUTES.find((r) => r.view === view && (!dept || r.dept === dept)) ??
    ROUTES.find((r) => r.view === view)
  );
}

/** Trang ứng với đường dẫn ('/' hay đường lạ: undefined). Bỏ gạch chéo cuối, không phân biệt hoa thường. */
export function routeOfPath(pathname: string): PageRoute | undefined {
  let p = pathname;
  try {
    p = decodeURIComponent(p);
  } catch {
    /* giữ nguyên */
  }
  p = '/' + p.toLowerCase().split('/').filter(Boolean).join('/');
  return BY_PATH.get(p);
}

/** Đường dẫn của bộ phận (bấm chặng đầu trong dòng đường dẫn): tab đầu tiên người đó được xem. */
export function deptHome(
  dept: string,
  can: (id: string) => boolean,
): PageRoute | undefined {
  return ROUTES.find((r) => r.dept === dept && can(r.view));
}
