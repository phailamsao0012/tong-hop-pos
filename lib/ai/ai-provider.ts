// Nguồn AI cắm được cho tóm tắt sáng và nhận xét xu hướng (việc 4, plan 14 việc 09/12/2026).
// Từ khi web chuyển sang PC (13/11/2026) không còn binding Workers AI nên hai việc này tắt. Nay chọn nguồn qua THP_AI_SOURCE:
//   workers: Workers AI (binding AI trên Cloudflare, hoặc gọi qua mạng bằng CF_AI_ACCOUNT_ID + CF_AI_TOKEN trên PC), gói miễn phí.
//   claude:  Claude API (ANTHROPIC_API_KEY), tốn tiền, tính vào trần tháng ở lib/ai/claude.ts.
//   ollama:  mô hình chạy ngay trên PC (OLLAMA_URL + OLLAMA_MODEL), cần nhiều RAM.
// Không đặt THP_AI_SOURCE thì chỉ dùng Workers AI nếu có (giữ như trước, không tự tiêu tiền Claude). Thiếu khoá thì tắt êm:
// trả lý do để ghi vào bảng việc ở Cài đặt, không ném lỗi ra trang.
import { env } from 'cloudflare:workers';
import { CLAUDE_MODEL, addSpend, budgetLeft, claudeClient, usageOf } from '@/lib/ai/claude';
import { cachedAiCred, loadAiCred, type AiCred } from '@/lib/ai/ai-cred';
import { isDemo } from '@/lib/demo/mode';

export const WORKERS_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export type AiSource = 'workers' | 'claude' | 'ollama';
export const AI_SOURCE_NAMES: Record<AiSource, string> = { workers: 'Workers AI (Cloudflare, miễn phí)', claude: 'Claude API (tính tiền)', ollama: 'Mô hình trên PC (Ollama)' };
export type AiChat = { system: string; user: string; maxTokens: number };
export type AiPick = { source: AiSource; model: string; run: (chat: AiChat) => Promise<string> } | { source: null; reason: string };

type Env = { AI?: Ai; THP_AI_SOURCE?: string; CF_AI_ACCOUNT_ID?: string; CF_AI_TOKEN?: string; OLLAMA_URL?: string; OLLAMA_MODEL?: string; ANTHROPIC_API_KEY?: string };

/** Biến môi trường ưu tiên; thiếu cả hai thì lấy khoá nhập trên web (Cài đặt > Hệ thống, lib/ai/ai-cred.ts, 09/12/2026). */
export function withSavedCred(e: Env, cred: Pick<AiCred, 'accountId' | 'token'> | null): Env {
  return e.CF_AI_ACCOUNT_ID && e.CF_AI_TOKEN || !cred ? e : { ...e, CF_AI_ACCOUNT_ID: cred.accountId, CF_AI_TOKEN: cred.token };
}

/** Chọn nguồn theo cấu hình (thuần, để test): trả nguồn sẽ dùng hoặc lý do tắt. */
export function chooseAiSource(e: Env): { source: AiSource; via?: 'binding' | 'rest' } | { source: null; reason: string } {
  const want = (e.THP_AI_SOURCE ?? '').trim().toLowerCase();
  if (want && want !== 'workers' && want !== 'claude' && want !== 'ollama') return { source: null, reason: `THP_AI_SOURCE "${want}" không hợp lệ (workers | claude | ollama)` };
  if (!want || want === 'workers') {
    if (e.AI) return { source: 'workers', via: 'binding' };
    if (e.CF_AI_ACCOUNT_ID && e.CF_AI_TOKEN) return { source: 'workers', via: 'rest' };
    return { source: null, reason: 'thiếu khoá Workers AI (nhập ở ô ngay trên)' };
  }
  if (want === 'claude') return e.ANTHROPIC_API_KEY ? { source: 'claude' } : { source: null, reason: 'chưa có khoá Claude API (ANTHROPIC_API_KEY)' };
  return e.OLLAMA_URL && e.OLLAMA_MODEL ? { source: 'ollama' } : { source: null, reason: 'chưa cấu hình mô hình trên PC (OLLAMA_URL, OLLAMA_MODEL)' };
}

const TIMEOUT = 120_000;
async function postJson(url: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT) });
  if (!res.ok) throw new Error(`AI trả lỗi ${res.status}`);
  return res.json() as Promise<Record<string, unknown>>;
}
const text = (v: unknown): string => typeof v === 'string' ? v : v === null || v === undefined ? '' : JSON.stringify(v);

/** Đọc khoá đã lưu (nhớ 5 phút) rồi chọn nguồn. Các việc AI gọi hàm này. */
export async function pickAiReady(db: D1Database = env.DB): Promise<AiPick> {
  await loadAiCred(db).catch(() => null);
  return pickAi();
}

export function pickAi(base: Env = env as unknown as Env): AiPick {
  // Bản demo không dùng khoá nhập trên web (ô chỉ để xem thử, khoá giả), nên không bao giờ gọi AI thật.
  const e = isDemo() ? base : withSavedCred(base, cachedAiCred());
  const c = chooseAiSource(e);
  if (!c.source) return c;
  if (c.source === 'workers') {
    const messages = (chat: AiChat) => [{ role: 'system', content: chat.system }, { role: 'user', content: chat.user }];
    if (c.via === 'binding') {
      return { source: 'workers', model: WORKERS_MODEL, run: async (chat) => text(((await e.AI!.run(WORKERS_MODEL as Parameters<Ai['run']>[0], { messages: messages(chat), max_tokens: chat.maxTokens, temperature: 0.2 } as never)) as { response?: unknown })?.response) };
    }
    return { source: 'workers', model: WORKERS_MODEL, run: async (chat) => {
      const out = await postJson(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(e.CF_AI_ACCOUNT_ID!)}/ai/run/${WORKERS_MODEL}`,
        { messages: messages(chat), max_tokens: chat.maxTokens, temperature: 0.2 }, { authorization: `Bearer ${e.CF_AI_TOKEN}` });
      return text((out.result as { response?: unknown } | undefined)?.response);
    } };
  }
  if (c.source === 'ollama') {
    return { source: 'ollama', model: e.OLLAMA_MODEL!, run: async (chat) => {
      const out = await postJson(`${e.OLLAMA_URL!.replace(/\/+$/, '')}/api/chat`, { model: e.OLLAMA_MODEL, stream: false, options: { temperature: 0.2, num_predict: chat.maxTokens },
        messages: [{ role: 'system', content: chat.system }, { role: 'user', content: chat.user }] });
      return text((out.message as { content?: unknown } | undefined)?.content);
    } };
  }
  return { source: 'claude', model: CLAUDE_MODEL, run: async (chat) => {
    const client = claudeClient();
    if (!client) throw new Error('Chưa có khoá Claude API');
    const budget = await budgetLeft(env.DB, 'ask');
    if (!budget.ok) throw new Error(`Đã chạm trần Claude tháng này (${budget.cap} USD)`);
    const msg = await client.messages.create({ model: CLAUDE_MODEL, max_tokens: chat.maxTokens, system: chat.system, messages: [{ role: 'user', content: chat.user }] });
    await addSpend(env.DB, usageOf(msg.usage));
    return msg.content.map((b) => b.type === 'text' ? b.text : '').join('');
  } };
}
