import { env } from 'cloudflare:workers';
import { DEMO_ACCOUNTS } from '@/lib/demo/mode';
import { demoQuickUser } from '@/lib/demo/vao-nhanh';
import { startSession } from '@/lib/auth/login-session';
import { audit } from '@/lib/ops/audit';

// Vào nhanh bản demo: POST { email } của một tài khoản demo → tạo phiên luôn. DEMO_MODE tắt hoặc D1 không phải kho demo thì 404 (lib/demo/vao-nhanh.ts).
const notFound = () => new Response('Not found', { status: 404 });

export async function POST(request: Request) {
  if (env.DEMO_MODE !== '1') return notFound();
  let body: { email?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  const r = await demoQuickUser(env.DB, typeof body.email === 'string' ? body.email : '', DEMO_ACCOUNTS.map((a) => a.email));
  if (!r.ok) return r.status === 404 ? notFound() : Response.json({ error: r.error }, { status: r.status });
  await audit({ action: 'login', userId: r.user.id, email: r.user.email, name: r.user.name, detail: 'Bấm vai trò (bản demo)', request, status: 200 });
  return new Response(JSON.stringify({ step: 'done' }), { headers: await startSession(request, r.user, 'demo') });
}

export function GET() { return env.DEMO_MODE === '1' ? Response.json({ error: 'Dùng POST.' }, { status: 405 }) : notFound(); }
