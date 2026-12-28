'use client';

// Cài đặt → Tài khoản → Chờ duyệt (12/12/2026, plan app iOS S5). Tài khoản tự tạo trên app (email, Apple, Google) nằm đây, chưa thấy số liệu nào.
// Duyệt = chọn đúng người bên nhân sự + vai trò (trang được xem theo bộ quyền gợi ý của vai trò, chỉnh thêm ở bảng dưới sau khi duyệt);
// Từ chối = xoá hẳn tài khoản. Máy chủ: app/api/users/pending (chỉ chủ hệ thống, có nhật ký).
import { useEffect, useState } from 'react';
import { Check, UserX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ROLE_LABELS, type Role } from '@/lib/auth/access';
import { StatusChip, dt, toast } from './ui-kit';
import { apiJson } from './api-fetch';

type Pending = { id: string; email: string; name: string; via: string; createdAt: string; lastLoginAt: string | null };
type Choice = { employeeId: string; role: Role; demo: boolean };
const VIA: Record<string, string> = { email: 'Email', apple: 'Apple', google: 'Google' };
const ROLES: Role[] = ['staff', 'mentor', 'lead', 'director'];
const SELECT = 'block w-full min-w-0 rounded-md border border-line bg-surface p-1.5 text-[12.5px]';

export function PendingUsers({ employees, presetViews, busy: parentBusy, onDone }: { employees: { id: string; code: string; name: string }[]; presetViews: (role: Role) => string[]; busy: boolean; onDone: () => Promise<void> | void }) {
  const [rows, setRows] = useState<Pending[] | null>(null);
  const [choice, setChoice] = useState<Record<string, Choice>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const fetchRows = () => apiJson<Pending[]>('/api/users/pending').catch(() => null);
  const load = async () => { const d = await fetchRows(); if (d) setRows(d); };
  useEffect(() => {
    let alive = true;
    void fetchRows().then((d) => { if (alive && d) setRows(d); });
    return () => { alive = false; };
  }, []);
  if (!rows?.length) return null;
  const pick = (id: string) => choice[id] ?? { employeeId: '', role: 'staff', demo: false };
  const set = (id: string, patch: Partial<Choice>) => setChoice((c) => ({ ...c, [id]: { ...pick(id), ...patch } }));
  const act = async (p: Pending, action: 'approve' | 'reject') => {
    const c = pick(p.id);
    if (action === 'approve' && !c.demo && !c.employeeId) { toast('Chọn người bên nhân sự trước khi duyệt.', { kind: 'error' }); return; }
    if (action === 'reject' && !window.confirm(`Từ chối và xoá tài khoản ${p.email}?`)) return;
    setBusy(p.id);
    try {
      const body = action === 'reject' ? { id: p.id, action } : { id: p.id, action, employeeId: c.demo ? undefined : c.employeeId, role: c.role, views: presetViews(c.role), posIds: [], team: 'all', demo: c.demo };
      await apiJson('/api/users/pending', 'POST', body);
      toast(action === 'approve' ? `Đã duyệt ${p.name}. Chỉnh thêm trang, POS ở bảng tài khoản bên dưới nếu cần.` : `Đã từ chối và xoá ${p.email}.`);
      await load(); await onDone();
    } catch (e) { toast(e instanceof Error ? e.message : 'Không gửi được yêu cầu.', { kind: 'error' }); }
    finally { setBusy(null); }
  };
  return (
    <section className="mt-5 rounded-xl border border-line bg-surface-2 p-4" aria-labelledby="cho-duyet">
      <h3 id="cho-duyet" className="flex items-center gap-2 text-[13px] font-semibold text-ink">Chờ duyệt <StatusChip tone="orange">{rows.length}</StatusChip></h3>
      <p className="mt-1 text-xs text-ink-3">Tài khoản tự tạo trên app. Chưa duyệt thì không xem được số liệu nào. Duyệt: chọn đúng người bên nhân sự và vai trò.</p>
      <ul className="mt-3 divide-y divide-line">
        {rows.map((p) => {
          const c = pick(p.id);
          const off = parentBusy || busy === p.id;
          return (
            <li key={p.id} className="grid grid-cols-1 items-center gap-2 py-2.5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_auto]">
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium text-ink">{p.name} <StatusChip tone="gray" className="ml-1">{VIA[p.via] ?? p.via}</StatusChip></div>
                <div className="truncate text-xs text-ink-3">{p.email} · tạo {dt(p.createdAt, true)}</div>
              </div>
              <label className="min-w-0"><span className="sr-only">Người bên nhân sự cho {p.name}</span>
                <select className={SELECT} value={c.employeeId} disabled={c.demo || off} onChange={(e) => set(p.id, { employeeId: e.target.value })}>
                  <option value="">{c.demo ? 'Dùng thử: không nối người' : 'Chọn người bên nhân sự…'}</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.name}{e.code ? ` · ${e.code}` : ''}</option>)}
                </select>
              </label>
              <label className="min-w-0"><span className="sr-only">Vai trò cho {p.name}</span>
                <select className={SELECT} value={c.role} disabled={off} onChange={(e) => set(p.id, { role: e.target.value as Role })}>
                  {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </select>
              </label>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <label className="mr-1 inline-flex items-center gap-1.5 text-xs text-ink-2" title="Cho người duyệt Apple: chỉ thấy số ảo">
                  <input type="checkbox" className="size-3.5 accent-primary" checked={c.demo} disabled={off} onChange={(e) => set(p.id, { demo: e.target.checked })} />Dùng thử
                </label>
                <Button size="sm" disabled={off} onClick={() => void act(p, 'approve')} aria-label={`Duyệt ${p.name}`}><Check size={12} />Duyệt</Button>
                <Button size="sm" variant="outline" disabled={off} onClick={() => void act(p, 'reject')} aria-label={`Từ chối ${p.name}`}><UserX size={12} />Từ chối</Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
