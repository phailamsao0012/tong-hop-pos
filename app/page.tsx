import { env } from 'cloudflare:workers';
import { redirect } from 'next/navigation';
import { getSessionUser, hasAnyUser } from '@/lib/auth/auth';
import Dashboard from './dashboard';
import { ensureDemoSeed, isDemo } from '@/lib/demo/mode';
import { isOwner } from '@/lib/auth/access';
import { napNguong } from '@/lib/canh-bao/kho';
import { nguongNay } from '@/lib/shared/close-rate';
import { isReadOnly } from '@/lib/ops/read-only';
import { CritterPreview } from './loading-critter/preview';
import { StickPreview } from './stickman/preview';
import { DemoRibbon } from './demo-ribbon';
import { PendingScreen } from './pending-screen';

export const dynamic = 'force-dynamic';

export default async function Home({ searchParams }: { searchParams: Promise<{ view?: string | string[]; 'xem-thu'?: string | string[] }> }) {
  const demo = isDemo();
  if (demo) await ensureDemoSeed();
  const user = await getSessionUser();
  if (!user) redirect(demo || (await hasAnyUser()) ? '/login' : '/setup');
  // Tài khoản tự tạo trên app, chưa được duyệt (12/12/2026): chỉ màn Chờ duyệt, không dựng bảng số liệu.
  if (user.status === 'cho_duyet') return <PendingScreen name={user.displayName} email={user.email} />;
  const sp = await searchParams;
  // Trang xem thử con vật chờ tải: chỉ bản demo và chủ hệ thống; web thật bỏ qua tham số này (QA A7).
  if (demo && sp['xem-thu'] === 'con-vat' && isOwner(user)) return <><CritterPreview /><DemoRibbon /></>;
  if (demo && sp['xem-thu'] === 'nguoi-que' && isOwner(user)) return <><StickPreview /><DemoRibbon /></>;
  // Trang mở thẳng bằng ?view=: máy chủ vẽ đúng trang đó để HTML khớp với trình duyệt (menu, thanh tab bộ phận).
  const view = sp.view;
  await napNguong(env.DB);
  const dashboard = <Dashboard nguong={nguongNay()} user={user} initialView={typeof view === 'string' ? view : undefined} demo={demo} />;
  if (demo) return <>{dashboard}<DemoRibbon /></>;
  // Bản PC chạy song song (04/11/2026): nhãn nhỏ để không nhầm với web chính.
  return isReadOnly() ? <>{dashboard}<div className="demo-ribbon" role="note">Bản PC · chỉ xem, sửa ở tonghopposmegatech.io.vn</div></> : dashboard;
}
