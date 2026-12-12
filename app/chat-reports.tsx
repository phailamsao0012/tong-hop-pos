'use client';

// Cài đặt → Tài khoản → Báo cáo tin nhắn (12/12/2026, plan 2026-12-12-nhan-tin-trong-app C9; luật Apple 1.2). Chỉ chủ hệ thống.
// Đây là chỗ duy nhất chủ hệ thống thấy nội dung tin của người khác, và chỉ phần bị báo cáo (tin đó + 5 tin trước/sau); mỗi lần mở có nhật ký.
// Bỏ qua / Xoá tin / Xoá tin + khoá nhắn tin người gửi N ngày. Từ cấm: tin có từ này bị chặn khi gửi.
import { useEffect, useState } from 'react';
import { Ban, Check, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusChip, dt, toast } from './ui-kit';
import { apiJson } from './api-fetch';

type Line = { id: string; from: { uid: string; name: string }; at: string; text: string | null; fileName: string | null };
type Report = { id: string; reporter: { name: string }; reason: string; at: string; snapshot: { target?: Line; before: Line[]; after: Line[] } };

function Lines({ lines, target }: { lines: Line[]; target?: string }) {
  return (
    <ol className="mt-2 space-y-1 rounded-md border border-line bg-surface p-2 text-[12.5px]">
      {lines.map((l) => (
        <li key={l.id} className={l.id === target ? 'rounded bg-tint-2 px-1.5 py-1 font-medium text-ink shadow-[inset_2px_0_0_var(--primary)]' : 'px-1.5 text-ink-2'}>
          <span className="text-ink-3">{dt(l.at, true)} · {l.from.name}: </span>
          <span className="break-words">{l.text ?? (l.fileName ? `[tệp] ${l.fileName}` : '[tin đã thu hồi]')}</span>
        </li>
      ))}
    </ol>
  );
}

export function ChatReports() {
  const [rows, setRows] = useState<Report[] | null>(null);
  const [down, setDown] = useState<string | null>(null);
  const [words, setWords] = useState('');
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const fetchAll = () => Promise.all([
    apiJson<{ reports: Report[] }>('/api/chat/bao-cao').then((d) => ({ reports: d.reports, error: null as string | null }), (e: unknown) => ({ reports: null, error: e instanceof Error ? e.message : 'Không tải được.' })),
    apiJson<{ words: string[] }>('/api/chat/tu-cam').catch(() => ({ words: [] as string[] })),
  ]);
  const apply = ([r, w]: Awaited<ReturnType<typeof fetchAll>>) => { setRows(r.reports); setDown(r.error); setWords(w.words.join(', ')); };
  useEffect(() => {
    let alive = true;
    void fetchAll().then((d) => { if (alive) apply(d); });
    return () => { alive = false; };
  }, []);
  const act = async (r: Report, action: 'bo-qua' | 'xoa-tin' | 'khoa') => {
    if (action !== 'bo-qua' && !window.confirm(action === 'khoa' ? `Xoá tin và khoá nhắn tin của ${r.snapshot.target?.from.name ?? 'người gửi'} ${days} ngày?` : 'Xoá tin bị báo cáo khỏi cuộc trò chuyện?')) return;
    setBusy(true);
    try { await apiJson('/api/chat/bao-cao', 'POST', { id: r.id, action, days }); toast('Đã xử lý báo cáo.'); apply(await fetchAll()); }
    catch (e) { toast(e instanceof Error ? e.message : 'Không gửi được.', { kind: 'error' }); }
    finally { setBusy(false); }
  };
  const saveWords = async () => {
    setBusy(true);
    try { const d = await apiJson<{ words: string[] }>('/api/chat/tu-cam', 'PUT', { words: words.split(/[,\n]/) }); setWords(d.words.join(', ')); toast(`Đã lưu ${d.words.length} từ cấm.`); }
    catch (e) { toast(e instanceof Error ? e.message : 'Không lưu được.', { kind: 'error' }); }
    finally { setBusy(false); }
  };
  return (
    <section className="mt-5 rounded-xl border border-line bg-surface-2 p-4" aria-labelledby="bao-cao-tin">
      <h3 id="bao-cao-tin" className="flex items-center gap-2 text-[13px] font-semibold text-ink">Báo cáo tin nhắn {rows && rows.length > 0 && <StatusChip tone="red">{rows.length}</StatusChip>}</h3>
      <p className="mt-1 text-xs text-ink-3">Tin nhân viên báo cáo trong app. Chỉ thấy tin bị báo cáo và 5 tin trước, sau; mỗi lần mở đều ghi nhật ký.</p>
      {down && <p className="mt-2 text-xs text-warn">{down}</p>}
      {rows && rows.length === 0 && <p className="mt-2 text-xs text-ink-2">Không có báo cáo nào đang chờ.</p>}
      {rows && rows.length > 0 && (
        <>
          <label className="mt-3 inline-flex items-center gap-2 text-xs text-ink-2">Khoá nhắn tin
            <input type="number" min={1} max={365} value={days} onChange={(e) => setDays(Math.min(365, Math.max(1, Number(e.target.value) || 1)))} className="w-16 rounded-md border border-line bg-surface p-1 text-[12.5px] tabular-nums" /> ngày
          </label>
          <ul className="mt-2 divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="py-3">
                <div className="text-[12.5px] text-ink-2"><span className="font-medium text-ink">{r.reporter.name}</span> báo cáo {dt(r.at, true)}: “{r.reason}”</div>
                <Lines lines={[...r.snapshot.before, ...(r.snapshot.target ? [r.snapshot.target] : []), ...r.snapshot.after]} target={r.snapshot.target?.id} />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(r, 'bo-qua')}><Check size={12} />Bỏ qua</Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(r, 'xoa-tin')}><Trash2 size={12} />Xoá tin</Button>
                  <Button size="sm" disabled={busy} onClick={() => void act(r, 'khoa')}><Ban size={12} />Xoá tin + khoá {days} ngày</Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <label className="mt-3 block text-xs text-ink-2">Từ cấm (cách nhau dấu phẩy; không phân biệt dấu, hoa thường)
        <textarea value={words} onChange={(e) => setWords(e.target.value)} rows={2} className="mt-1 block w-full min-w-0 rounded-md border border-line bg-surface p-1.5 text-[12.5px]" />
      </label>
      <Button size="sm" className="mt-2" disabled={busy} onClick={() => void saveWords()}>Lưu từ cấm</Button>
    </section>
  );
}
