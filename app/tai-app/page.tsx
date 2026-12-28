import { env } from 'cloudflare:workers';
import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Download } from 'lucide-react';
import { getSessionUser } from '@/lib/auth/auth';
import { sessionGate } from '@/lib/auth/mfa-gate';
import { banDangPhat, DUONG_TAI } from '@/lib/shared/ban-android';
import { PendingScreen } from '../pending-screen';

// Trang tải app Android (28/12/2026, plan android-du-nhu-iphone): chỉ sau khi đăng nhập. Tệp cài nằm trên PC, xem pc/apk.ts.
export const dynamic = 'force-dynamic';

const BUOC = [
  ['Bấm Tải bản cài', 'Trình duyệt có thể hỏi "Tệp này có thể gây hại", chọn Vẫn tải xuống.'],
  ['Mở tệp vừa tải', 'Máy hỏi quyền cài từ nguồn này thì bật "Cho phép từ nguồn này" rồi quay lại bấm Cài đặt.'],
  ['Mở app MEGATECH và đăng nhập', 'Dùng đúng tài khoản đang vào web này.'],
];

export default async function TaiApp() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/tai-app');
  if (user.status === 'cho_duyet') return <PendingScreen name={user.displayName} email={user.email} />;
  const b = sessionGate(user) ? null : await banDangPhat(env.APK);
  return (
    <main className="flex min-h-screen items-start justify-center bg-canvas p-4 sm:items-center">
      <div className="card w-full max-w-md space-y-5 p-6">
        <div className="flex items-center gap-3">
          <Image src="/logo.svg" alt="" width={48} height={48} unoptimized className="size-12 shrink-0 rounded-xl" />
          <div className="min-w-0">
            <h1 className="display text-[22px] leading-tight font-semibold text-ink">App MEGATECH cho Android</h1>
            {b && <p className="num text-[13px] text-ink-2">Bản {b.tenBan}{b.ngay && `, ngày ${b.ngay.split('-').reverse().join('/')}`}, {(b.dungLuong / 1048576).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB</p>}
          </div>
        </div>
        {b ? <>
          <a href={DUONG_TAI} className="bn bn-p flex min-h-12 w-full items-center justify-center gap-2 text-[15px]"><Download size={18} aria-hidden="true" />Tải bản cài</a>
          {b.ghiChu.length > 0 && <section><h2 className="text-[13px] font-semibold text-ink">Có gì mới</h2><ul className="mt-1 list-disc space-y-1 pl-5 text-[13.5px] text-ink-2">{b.ghiChu.map((g) => <li key={g}>{g}</li>)}</ul></section>}
          <section><h2 className="text-[13px] font-semibold text-ink">Cách cài</h2>
            <ol className="mt-2 space-y-3">{BUOC.map(([t, p], i) => <li key={t} className="flex gap-3"><span className="num flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[12px] font-semibold text-ink">{i + 1}</span><span className="min-w-0 text-[13.5px] text-ink-2"><b className="block font-semibold text-ink">{t}</b>{p}</span></li>)}</ol></section>
          <p className="text-[12.5px] text-ink-3">Chỉ dùng nội bộ, đừng gửi tệp cho người ngoài. Đã cài rồi thì app tự báo khi có bản mới.</p>
        </> : <p className="text-[14px] text-ink-2">Chưa có bản cài. Khi có bản mới, nút tải sẽ hiện ở trang này.</p>}
        <Link href="/" className="tap inline-flex min-h-11 items-center text-[13.5px] font-semibold text-primary underline-offset-2 hover:underline">Về web tổng</Link>
      </div>
    </main>
  );
}
