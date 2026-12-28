'use client';

// Cài đặt → Tài khoản → Báo cáo tin nhắn (12/12/2026, plan 2026-12-12-nhan-tin-trong-app C9; luật Apple 1.2). Chỉ chủ hệ thống.
// Đây là chỗ duy nhất chủ hệ thống thấy nội dung tin của người khác, và chỉ phần bị báo cáo (tin đó + 5 tin trước/sau); mỗi lần mở có nhật ký.
// Bỏ qua / Xoá tin / Xoá tin + khoá nhắn tin người gửi N ngày. Chữ không lọc (anh 22h23); ảnh máy quét không chắc vào mục Ảnh chờ kiểm (mục 9a).
import { useEffect, useState } from 'react';
import { Ban, Check, ImageOff, Trash2, Unlock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusChip, dt, toast } from './ui-kit';
import { apiJson } from './api-fetch';

type Line = { id: string; from: { uid: string; name: string }; at: string; text: string | null; fileName: string | null };
type Pending = { msgId: string; from: { name: string }; at: string; file: { name: string; mime: string }; scanned: boolean; scores: Record<string, number> | null };
type Moderation = { images: Pending[]; locked: { uid: string; name: string }[]; scanner: boolean };
const LABEL: Record<string, string> = { khieu_dam: 'khiêu dâm', mau_me: 'máu me', bao_luc: 'bạo lực', vu_khi: 'vũ khí' };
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
  const [mod, setMod] = useState<Moderation | null>(null);
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const fetchAll = () => Promise.all([
    apiJson<{ reports: Report[] }>('/api/chat/bao-cao').then((d) => ({ reports: d.reports, error: null as string | null }), (e: unknown) => ({ reports: null, error: e instanceof Error ? e.message : 'Không tải được.' })),
    apiJson<Moderation>('/api/chat/kiem-duyet').catch(() => null),
  ]);
  const apply = ([r, w]: Awaited<ReturnType<typeof fetchAll>>) => { setRows(r.reports); setDown(r.error); setMod(w); };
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
  const decide = async (body: Record<string, string>, done: string) => {
    if (body.action === 'chan' && !window.confirm('Chặn ảnh này? Người nhận không thấy nữa, người gửi bị tính 1 lần (3 lần/ngày tự khoá gửi ảnh).')) return;
    setBusy(true);
    try { await apiJson('/api/chat/kiem-duyet', 'POST', body); toast(done); apply(await fetchAll()); }
    catch (e) { toast(e instanceof Error ? e.message : 'Không gửi được.', { kind: 'error' }); }
    finally { setBusy(false); }
  };
  return (
    <section className="mt-5 rounded-xl border border-line bg-surface-2 p-4" aria-labelledby="bao-cao-tin">
      <h3 id="bao-cao-tin" className="flex items-center gap-2 text-[13px] font-semibold text-ink">Báo cáo tin nhắn {rows && rows.length > 0 && <StatusChip tone="red">{rows.length}</StatusChip>}</h3>
      <p className="mt-1 text-xs text-ink-3">Tin nhân viên báo cáo và ảnh máy quét chưa chắc. Chỉ thấy phần bị báo cáo / ảnh chờ kiểm; mỗi lần mở đều ghi nhật ký.</p>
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
      {mod && !mod.scanner && <p className="mt-3 rounded-md border border-line bg-surface px-2 py-1.5 text-xs font-medium text-warn"><ImageOff size={12} className="mr-1 inline" />Máy quét ảnh đang tắt: mọi ảnh mới vào hàng chờ kiểm, người nhận thấy ô mờ tới khi duyệt.</p>}
      {mod && mod.images.length > 0 && (
        <div className="mt-3">
          <h4 className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">Ảnh chờ kiểm <StatusChip tone="orange">{mod.images.length}</StatusChip></h4>
          <ul className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mod.images.map((p) => (
              <li key={p.msgId} className="min-w-0 rounded-md border border-line bg-surface p-2">
                {/* Ảnh chỉ mở cho chủ hệ thống, qua máy chủ (có nhật ký). */}
                {/* eslint-disable-next-line next/no-img-element */}
                <img src={`/api/chat/kiem-duyet/anh?msg=${encodeURIComponent(p.msgId)}`} alt={`Ảnh chờ kiểm của ${p.from.name}`} loading="lazy" className="h-40 w-full rounded object-contain bg-surface-2" />
                <div className="mt-1.5 truncate text-xs text-ink-2">{p.from.name} · {dt(p.at, true)}</div>
                <div className="text-xs text-ink-3">{p.scanned && p.scores ? Object.entries(p.scores).filter(([, v]) => v >= 0.2).map(([k, v]) => `${LABEL[k] ?? k} ${Math.round(v * 100)}%`).join(' · ') || 'Điểm thấp' : 'Chưa quét được (máy quét tắt)'}</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void decide({ kind: 'anh', msgId: p.msgId, action: 'cho-qua' }, 'Đã cho qua ảnh.')}><Check size={12} />Cho qua</Button>
                  <Button size="sm" disabled={busy} onClick={() => void decide({ kind: 'anh', msgId: p.msgId, action: 'chan' }, 'Đã chặn ảnh.')}><Ban size={12} />Chặn</Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {mod && mod.locked.length > 0 && (
        <div className="mt-3">
          <h4 className="text-[12.5px] font-semibold text-ink">Đang bị khoá gửi ảnh (bị chặn 3 lần trong ngày)</h4>
          <ul className="mt-1 divide-y divide-line">
            {mod.locked.map((p) => (
              <li key={p.uid} className="flex items-center justify-between gap-2 py-1.5 text-[12.5px] text-ink">{p.name}
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void decide({ kind: 'mo-khoa', uid: p.uid }, `Đã mở khoá gửi ảnh cho ${p.name}.`)}><Unlock size={12} />Mở khoá</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
