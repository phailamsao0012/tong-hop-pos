import { env } from 'cloudflare:workers';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { isOwner } from '@/lib/auth/access';
import { aiCredView, checkAiCredInput, deleteAiCred, loadAiCred, saveAiCred, testAiCred } from '@/lib/ai/ai-cred';
import { WORKERS_MODEL, withSavedCred } from '@/lib/ai/ai-provider';
import { isDemo } from '@/lib/demo/mode';

// Ô "Khoá Workers AI" ở Cài đặt > Hệ thống (09/12/2026). Chỉ chủ hệ thống. Không bao giờ trả Account ID hay token về trình duyệt.
const NO_STORE = { 'Cache-Control': 'private, no-store' };
const envKeys = () => !!(env.CF_AI_ACCOUNT_ID && env.CF_AI_TOKEN);

async function owner() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user)) return forbidden('Chỉ chủ hệ thống đặt khoá AI.');
  return null;
}

export async function GET() {
  const deny = await owner();
  if (deny) return deny;
  return Response.json({ cred: aiCredView(await loadAiCred(env.DB, Date.now(), true)), envKeys: envKeys(), demo: isDemo() }, { headers: NO_STORE });
}

/** Lưu khoá: { accountId, token }. */
export async function PUT(request: Request) {
  const deny = await owner();
  if (deny) return deny;
  const body = await request.json().catch(() => null) as { accountId?: unknown; token?: unknown } | null;
  const err = checkAiCredInput(body?.accountId, body?.token);
  if (err) return Response.json({ error: err }, { status: 400, headers: NO_STORE });
  const cred = await saveAiCred(env.DB, String(body!.accountId), String(body!.token));
  return Response.json({ cred: aiCredView(cred), envKeys: envKeys(), demo: isDemo() }, { headers: NO_STORE });
}

export async function DELETE() {
  const deny = await owner();
  if (deny) return deny;
  await deleteAiCred(env.DB);
  return Response.json({ cred: aiCredView(null), envKeys: envKeys(), demo: isDemo() }, { headers: NO_STORE });
}

/** Nút Thử: gọi một câu ngắn bằng đúng khoá nguồn AI sẽ dùng (biến môi trường trước, không có thì khoá đã lưu). */
export async function POST() {
  const deny = await owner();
  if (deny) return deny;
  if (isDemo()) return Response.json({ ok: false, message: 'Bản demo không gọi AI.' }, { headers: NO_STORE });
  const e = withSavedCred(env as never, await loadAiCred(env.DB, Date.now(), true));
  if (!e.CF_AI_ACCOUNT_ID || !e.CF_AI_TOKEN) return Response.json({ ok: false, message: 'Chưa có khoá để thử.' }, { headers: NO_STORE });
  return Response.json(await testAiCred({ accountId: e.CF_AI_ACCOUNT_ID, token: e.CF_AI_TOKEN }, WORKERS_MODEL), { headers: NO_STORE });
}
