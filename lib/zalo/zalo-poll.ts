import { env } from 'cloudflare:workers';
import { createZaloSender, pollZaloUpdates, type ZaloPollStats } from '@/lib/zalo/zalo';
import { handleZaloUpdate } from '@/lib/zalo/zalo-work';
import { bossKpiCommand } from '@/lib/zalo/kpi-bot';
import { decodeBackoff, encodeBackoff } from '@/lib/zalo/poll-backoff';

/** Dòng tóm tắt lượt (ghi vào zalo_poll_v1). Cuối dòng kèm mức chờ 429 "[b429=…]" để lượt cron sau nối tiếp. */
export function zaloPollSummary(stats: ZaloPollStats, started: number, now = Date.now()) {
  const at = new Date(started + 7 * 3600000).toISOString().slice(11, 19);
  return `lượt ${at} (giờ VN), ${Math.round((now - started) / 1000)} giây, ${stats.webhook}, hỏi ${stats.calls} lần, nhận ${stats.got} tin, xử lý ${stats.handled}, 408 ${stats.n408 ?? 0} lần, 429 ${stats.n429 ?? 0} lần${stats.rate ? `, đang chờ 429 mức ${Math.round(stats.rate / 1000)} giây` : ''}${stats.shape ? `, ${stats.shape}` : ''}${stats.err ? `, lỗi: ${stats.err}` : ''}; lần cuối: ${stats.last || '-'}${encodeBackoff(stats.rate ?? 0, stats.until ?? 0)}`;
}

/** Cron mỗi phút: lấy tin Zalo bằng getUpdates, hỏi liền tay ~64 giây để luôn có lượt đang chờ (Zalo không giữ tin). Không có mã bot thì không làm gì.
 *  Ghi tóm tắt lượt vào app_settings zalo_poll_v1 (một dòng, ghi đè) để nút "Bật nhận tin Zalo" hiện ra.
 *  Mức chờ 429 đọc từ dòng cũ khi bắt đầu, ghi lại ngay mỗi lần gặp 429 và khi hết lượt. */
export async function maybeZaloPoll() {
  const token = env.ZALO_BOT_TOKEN?.trim();
  if (env.DEMO_MODE === '1' || !token) return;
  const save = (text: string) => env.DB.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('zalo_poll_v1',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(text, new Date().toISOString()).run();
  const prev = await env.DB.prepare("SELECT value FROM app_settings WHERE key='zalo_poll_v1'").first<{ value: string }>().catch(() => null);
  const carry = decodeBackoff(prev?.value);
  const started = Date.now(), stats: ZaloPollStats = { calls: 0, got: 0, handled: 0, webhook: '', last: '', err: '', shape: '', n408: 0, n429: 0, rate: carry.level, until: carry.until };
  await pollZaloUpdates(token, async update => {
    const now = Date.now();
    await handleZaloUpdate(env.DB, update, createZaloSender(env.DB, now), now, bossKpiCommand);
  }, undefined, undefined, stats, async s => { await save(zaloPollSummary(s, started)); });
  await save(zaloPollSummary(stats, started));
}
