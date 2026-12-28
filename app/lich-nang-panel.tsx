'use client';

// Lịch tính nặng (việc 4, plan 14 việc 09/12/2026; lib/ops/lich-nang.ts): việc AI / việc nặng chạy lúc nào, mất bao lâu, RAM trống, nguồn AI.
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { apiJson } from './api-fetch';
import { StatusChip, toast } from './ui-kit';
import { useApi } from './use-api';

type Run = { at: string; ms?: number; freeGb: number | null; status: 'ok' | 'error' | 'cho' | 'bo'; note?: string };
type Info = { rows: { job: string; name: string; when: string; last: Run | null; hen: string | null }[]; peak: string; minFreeGb: number; freeGb: number | null;
  ai: { name: string; model: string } | { name: null; reason: string } };
type SurfaceComponent = React.ComponentType<{ title: string; description?: string; children: React.ReactNode; action?: React.ReactNode }>;

const time = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
const dur = (ms?: number) => ms === undefined ? '—' : ms < 60000 ? `${Math.max(1, Math.round(ms / 1000))} giây` : `${Math.round(ms / 6000) / 10} phút`.replace('.', ',');
const gb = (n: number | null) => n === null ? '—' : `${String(n).replace('.', ',')} GB`;
type KeyInfo = { cred: { has: false } | { has: true; tail: string; savedAt: string }; envKeys: boolean; demo: boolean };
type TestOut = { ok: true; reply: string } | { ok: false; status?: number; message: string };

/** Ô "Khoá Workers AI" (09/12/2026): nhập Account ID + token, Lưu, Thử, Xoá. Máy chủ không bao giờ trả khoá về, chỉ 4 ký tự cuối của token. */
function AiKeyBox({ onChanged }: { onChanged: () => void }) {
  const api = useApi<KeyInfo>('/api/ai/khoa');
  const [accountId, setAccountId] = useState(''), [token, setToken] = useState('');
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const d = api.data;
  const act = async (fn: () => Promise<void>) => {
    setBusy(true); setMsg(null);
    try { await fn(); } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Lỗi không rõ.' }); } finally { setBusy(false); }
  };
  const save = () => act(async () => {
    await apiJson('/api/ai/khoa', 'PUT', { accountId, token });
    setAccountId(''); setToken(''); api.reload(); onChanged(); toast('Đã lưu khoá Workers AI.');
  });
  const remove = () => act(async () => { await apiJson('/api/ai/khoa', 'DELETE'); api.reload(); onChanged(); toast('Đã xoá khoá Workers AI.'); });
  const test = () => act(async () => {
    const r = await apiJson<TestOut>('/api/ai/khoa', 'POST');
    setMsg(r.ok ? { ok: true, text: `Được: Workers AI trả lời${r.reply ? ` "${r.reply}"` : ''}.` } : { ok: false, text: r.message });
  });
  return (
    <div className="grid gap-2 rounded-lg border border-line p-3">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-[13px]">Khoá Workers AI</b>
        {d && (d.cred.has ? <StatusChip tone="green">Đã có · …{d.cred.tail} · lưu lúc {d.cred.savedAt ? time(d.cred.savedAt) : '—'}</StatusChip> : <StatusChip tone="gray">Chưa có</StatusChip>)}
        {d?.envKeys && <span className="text-[11.5px] text-ink-3">PC đã có khoá trong biến môi trường, khoá đó được dùng trước.</span>}
      </div>
      <form className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label htmlFor="ai-khoa-acc" className="grid gap-1 text-[12px] text-ink-2">Account ID<Input id="ai-khoa-acc" value={accountId} onChange={(e) => setAccountId(e.target.value)} autoComplete="off" spellCheck={false} placeholder="32 ký tự" /></label>
        <label htmlFor="ai-khoa-tok" className="grid gap-1 text-[12px] text-ink-2">Token<Input id="ai-khoa-tok" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="new-password" spellCheck={false} placeholder="Token quyền Workers AI" /></label>
        <div className="flex items-end gap-2"><button className="btn primary sm" type="submit" disabled={busy || !accountId || !token}>Lưu</button></div>
      </form>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn sm" type="button" disabled={busy || !d || !d.cred.has && !d.envKeys} onClick={() => void test()}>Thử</button>
        {d?.cred.has && <button className="btn sm text-red-600" type="button" disabled={busy} onClick={() => void remove()}>Xoá khoá</button>}
        {busy && <span className="text-[12px] text-ink-3">Đang làm…</span>}
        {msg && <output className={`text-[12px] ${msg.ok ? 'text-t-green' : 'text-t-red'}`}>{msg.text}</output>}
      </div>
      <p className="m-0 text-[11.5px] text-ink-3">{d?.demo ? 'Bản demo: lưu được khoá giả, nút Thử không gọi AI.' : 'Khoá chỉ lưu trên PC, trang này không hiện lại khoá. Lấy Account ID và token ở Cloudflare > AI > Workers AI > Use REST API.'}</p>
    </div>
  );
}

const TONE = { ok: 'green', error: 'red', cho: 'orange', bo: 'gray' } as const;
const LABEL = { ok: 'Xong', error: 'Lỗi', cho: 'Chờ RAM', bo: 'Tắt' } as const;

export function LichNangPanel({ Surface }: { Surface: SurfaceComponent }) {
  const api = useApi<Info>('/api/ai/lich', { refreshMs: 5 * 60000 });
  const d = api.data;
  return (
    <Surface title="Lịch tính nặng" description={d ? `Việc AI và việc nặng chỉ chạy ngoài giờ cao điểm (${d.peak}) và khi RAM trống từ ${gb(d.minFreeGb)}. RAM trống lúc này: ${gb(d.freeGb)}.` : 'Đang tải…'}>
      {d && (
        <div className="grid gap-2">
          <AiKeyBox onChanged={api.reload} />
          <p className="m-0 text-[12.5px] text-ink-2">Nguồn AI: {'reason' in d.ai ? <span className="text-t-orange">chưa có, {d.ai.reason}. Tóm tắt sáng tạm tắt, xu hướng dùng nhận xét tự tính.</span> : <b>{d.ai.name}</b>}</p>
          <div className="overflow-x-auto">
            <table className="tbl w-full text-[12.5px]">
              <thead><tr><th>Việc</th><th>Chạy lúc</th><th>Lần gần nhất</th><th className="num">Mất</th><th className="num">RAM trống</th><th>Kết quả</th></tr></thead>
              <tbody>
                {d.rows.map((r) => (
                  <tr key={r.job}>
                    <td data-label=""><b>{r.name}</b></td>
                    <td data-label="Chạy lúc">{r.when}{r.hen ? <div className="text-[11.5px] text-ink-3">Hẹn chạy {time(r.hen)}</div> : null}</td>
                    <td data-label="Lần gần nhất" className="num">{r.last ? time(r.last.at) : '—'}</td>
                    <td data-label="Mất" className="num">{dur(r.last?.ms)}</td>
                    <td data-label="RAM trống" className="num">{gb(r.last?.freeGb ?? null)}</td>
                    <td data-label="Kết quả">{r.last ? <><StatusChip tone={TONE[r.last.status]}>{LABEL[r.last.status]}</StatusChip>{r.last.note ? <div className="text-[11.5px] text-ink-3">{r.last.note}</div> : null}</> : <span className="text-ink-3">Chưa chạy</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Surface>
  );
}
