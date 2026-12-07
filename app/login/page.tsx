import { env } from 'cloudflare:workers';
import { redirect } from 'next/navigation';
import { getSessionUser, hasAnyUser } from '@/lib/auth/auth';
import { AuthForm } from '../auth-form';
import { safeNext } from '@/lib/teams/hr-link';
import { DEMO_ACCOUNTS, demoPassword, demoPasswordPublic, ensureDemoSeed, isDemo, isXemThu } from '@/lib/demo/mode';

export const dynamic = 'force-dynamic';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getSessionUser()) redirect(safeNext((await searchParams).next ?? null));
  if (isDemo()) {
    await ensureDemoSeed();
    return <AuthForm mode="login" intro demo={{ password: demoPasswordPublic() ? demoPassword() : null, xemThu: isXemThu(), accounts: DEMO_ACCOUNTS.map(({ email, name, title, note }) => ({ email, name, title, note })) }} />;
  }
  if (!(await hasAnyUser())) redirect('/setup');
  // Màn mở đầu logo + linh vật Megatech: anh Vũ chốt ok 09/10, bật cả web thật.
  return <AuthForm mode="login" intro google={!!env.GOOGLE_CLIENT_ID?.trim()} notice={env.THP_LOGIN_NOTICE?.trim() || undefined} />;
}
