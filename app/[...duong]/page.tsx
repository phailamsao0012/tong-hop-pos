import { env } from 'cloudflare:workers';
import { redirect } from 'next/navigation';
import { getSessionUser, hasAnyUser } from '@/lib/auth/auth';
import Dashboard from '../dashboard';
import { ensureDemoSeed, isDemo } from '@/lib/demo/mode';
import { DemoRibbon } from '../demo-ribbon';
import { PendingScreen } from '../pending-screen';
import { napNguong } from '@/lib/canh-bao/kho';
import { nguongNay } from '@/lib/shared/close-rate';
import { isReadOnly } from '@/lib/ops/read-only';

export const dynamic = 'force-dynamic';

// Đường dẫn từng trang như thư mục (anh Vũ 04/12/2026): /giao-viec/cai-dat-bao-cao, /sale/tong-quan, /luong...
// Cùng trang web với '/', máy chủ vẽ thẳng đúng trang theo đường dẫn. Đường lạ thì về Điều hành (dashboard tự xử lý).
// Trang riêng (/login, /setup, /qr, /api...) có thư mục riêng nên luôn được ưu tiên trước file này.
export default async function DuongDan({
  params,
}: {
  params: Promise<{ duong: string[] }>;
}) {
  const demo = isDemo();
  if (demo) await ensureDemoSeed();
  const user = await getSessionUser();
  if (!user) redirect(demo || (await hasAnyUser()) ? '/login' : '/setup');
  // Tài khoản Chờ duyệt (12/12/2026): chỉ màn Chờ duyệt.
  if (user.status === 'cho_duyet') return <PendingScreen name={user.displayName} email={user.email} />;
  const { duong } = await params;
  await napNguong(env.DB);
  const dashboard = (
    <Dashboard nguong={nguongNay()} user={user} initialPath={'/' + duong.join('/')} demo={demo} />
  );
  if (demo)
    return (
      <>
        {dashboard}
        <DemoRibbon />
      </>
    );
  return isReadOnly() ? (
    <>
      {dashboard}
      <div className="demo-ribbon" role="note">
        Bản PC · chỉ xem, sửa ở tonghopposmegatech.io.vn
      </div>
    </>
  ) : (
    dashboard
  );
}
