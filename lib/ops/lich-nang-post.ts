// Nút "Tạo ngay" / "Tạo lại" của việc nặng (việc 4, 09/12/2026): ngoài cao điểm và đủ RAM thì chạy ngay;
// không thì trả 409 kèm giờ hẹn để trang hỏi "Chạy lúc 12h hay 18h?", gửi lại kèm slot thì hẹn giờ.
import { env } from 'cloudflare:workers';
import { DEFER_SLOTS, deferHeavy, heavyGate, runHeavy, type DeferSlot, type HeavyJob } from '@/lib/ops/lich-nang';

export async function heavyPost(request: Request, job: HeavyJob, run: () => Promise<unknown>): Promise<Response> {
  const body = await request.json().catch(() => ({})) as { slot?: unknown };
  const now = new Date();
  if (typeof body.slot === 'string') {
    if (!(DEFER_SLOTS as readonly string[]).includes(body.slot)) return Response.json({ error: 'Giờ hẹn không hợp lệ.' }, { status: 400 });
    return Response.json({ deferred: await deferHeavy(env.DB, job, body.slot as DeferSlot, now) });
  }
  const gate = heavyGate(now);
  if (!gate.ok) return Response.json({ busy: gate.text, slots: DEFER_SLOTS }, { status: 409 });
  return Response.json(await runHeavy(env.DB, job, now, run));
}
