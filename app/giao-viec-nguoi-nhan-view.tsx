'use client';

// Ai nhận báo cáo nào (anh Vũ 04/12/2026: "chọn người nào nhận được báo cáo nào nhé"). Trong Giao việc → Cài đặt báo cáo:
// mỗi sếp / leader đã nối Zalo một thẻ, bấm viên để chọn loại tin. Từ 07/12/2026 chọn thêm ảnh nào, mốc giờ nào cho từng người
// (anh Vũ: "cùng một khung giờ, gửi báo cáo x cho người a, báo cáo y cho người b"). Viên bấm thẳng, không menu thả (anh dặn 2 lần).
// Ô chưa chỉnh hiện theo mặc định cũ (lib/zalo/report-recipients.ts). Chỉ chủ hệ thống lưu được; người khác chỉ xem. Lưu không gửi tin nào.
import { useEffect, useState, type ReactNode } from 'react';
import { Copy, Save, UsersRound } from 'lucide-react';
import { PICK_PAGES, PICK_YESTERDAY_PAGES, RECIPIENT_KINDS, RECIPIENT_LABELS, picksSummary, receives, yesterdayPagesOf, type RecipientChoice, type RecipientKind, type RecipientMap } from '@/lib/zalo/report-recipients';
import type { BossPage } from '@/lib/zalo/boss-report';
import { timeLabel } from '@/lib/zalo/report-schedule';
import { Avatar, ChartCard, EmptyState, ErrorBox, SkeletonTable, StatusChip, toast } from './ui-kit';
import { workApi } from './giao-viec-view';

type Person = { id: string; name: string; kind: 'boss' | 'leader'; team: string; director: boolean };
type Data = { people: Person[]; recipients: RecipientMap; owner: boolean; bossTimes: string[]; yesterdayTime: string | null };

/** Viên bấm bật / tắt (cùng kiểu viên POS). */
function Vien({ on, disabled, onClick, children, label }: { on: boolean; disabled: boolean; onClick: () => void; children: ReactNode; label: string }) {
  return (
    <button type="button" aria-pressed={on} aria-label={label} disabled={disabled} onClick={onClick}
      className={`poschip ${on ? '' : 'is-off'} disabled:cursor-default disabled:opacity-70`}>
      {children}
      <span className="ck" aria-hidden="true"><svg viewBox="0 0 12 12" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m2.5 6.2 2.3 2.3 4.7-5" /></svg></span>
    </button>
  );
}
function Hang({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      <span className="w-full shrink-0 text-[12px] font-semibold text-ink-3 sm:w-28">{title}</span>
      {children}
    </div>
  );
}
const toggle = <T,>(list: readonly T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export function GiaoViecNguoiNhan() {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState('');
  const [map, setMap] = useState<RecipientMap>({}), [busy, setBusy] = useState(false);
  useEffect(() => {
    void workApi<Data>('/api/giao-viec/nguoi-nhan').then((d) => { setData(d); setMap(d.recipients); }).catch((e: Error) => setError(e.message));
  }, []);
  if (!data) return error ? <ErrorBox error={error} /> : <SkeletonTable rows={4} />;

  const people = [...data.people].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, 'vi') : a.kind === 'boss' ? -1 : 1));
  const times = data.bossTimes ?? [];
  const edit = (p: Person, patch: RecipientChoice) => setMap((m) => ({ ...m, [p.id]: { ...m[p.id], ...patch } }));
  const set = (p: Person, k: RecipientKind, on: boolean) => edit(p, { [k]: on });
  // Ảnh / giờ đang chọn (chưa chọn = đủ bộ, mọi mốc như cũ).
  const pagesOf = (p: Person): BossPage[] => map[p.id]?.bossPages ?? PICK_PAGES.map((x) => x.page);
  const hoursOf = (p: Person): string[] => (map[p.id]?.bossHours ?? times).filter((t) => times.includes(t));
  // "Giống người trên": chép đủ loại tin (theo giá trị đang hiện) và ảnh, giờ của người ngay trên.
  const copyFrom = (prev: Person, p: Person) => {
    const row: RecipientChoice = {};
    for (const k of RECIPIENT_KINDS) row[k] = receives(map, prev, k, prev.director);
    row.bossPages = pagesOf(prev); row.bossHours = hoursOf(prev); row.yesterdayPages = yesterdayPagesOf({ [prev.id]: { ...map[prev.id], bossYesterday: true } }, prev);
    setMap((m) => ({ ...m, [p.id]: row }));
  };
  const changed = JSON.stringify(map) !== JSON.stringify(data.recipients);
  const save = async () => {
    setBusy(true);
    try {
      const saved = await workApi<{ recipients: RecipientMap }>('/api/giao-viec/nguoi-nhan', 'PUT', { recipients: map });
      setMap(saved.recipients); setData({ ...data, recipients: saved.recipients });
      toast('Đã lưu người nhận. Lượt gửi kế tiếp dùng cài đặt mới.');
    } catch (e) { toast((e as Error).message, { kind: 'error' }); } finally { setBusy(false); }
  };
  const off = !data.owner || busy;

  return (
    <ChartCard icon={UsersRound} title="Ai nhận báo cáo nào" subtitle={data.owner ? 'Bấm viên để chọn từng người nhận tin nào, ảnh nào, lúc mấy giờ' : 'Chỉ chủ hệ thống sửa được, anh/chị đang xem'}>
      {!people.length ? <EmptyState text="Chưa có sếp hay leader nào nối Zalo" /> : (
        <div className="space-y-3">
          <ul className="divide-y rounded-lg border">
            {people.map((p, i) => {
              const r = (k: RecipientKind) => receives(map, p, k, p.director);
              const pages = pagesOf(p), hours = hoursOf(p);
              return (
                <li key={p.id} className="min-w-0 space-y-2 p-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <Avatar size="sm" name={p.name} />
                    <span className="min-w-0 flex-1">
                      <span className="break-words font-semibold">{p.name}</span>
                      <small className="flex flex-wrap items-center gap-1 text-ink-3">
                        <StatusChip tone={p.kind === 'boss' ? 'green' : 'gray'}>{p.kind === 'boss' ? (p.director ? 'Sếp · Giám đốc' : 'Sếp') : 'Leader'}</StatusChip>
                        {p.kind === 'leader' && p.team ? p.team : null}
                      </small>
                    </span>
                    {data.owner && i > 0 && (
                      <button type="button" className="btn sm" disabled={busy} onClick={() => copyFrom(people[i - 1], p)} title={`Chép lựa chọn của ${people[i - 1].name}`}>
                        <Copy size={13} aria-hidden="true" />Giống người trên
                      </button>
                    )}
                  </div>
                  <Hang title="Loại tin">
                    {RECIPIENT_KINDS.map((k) => <Vien key={k} on={r(k)} disabled={off} label={`${p.name}: ${RECIPIENT_LABELS[k]}`} onClick={() => set(p, k, !r(k))}>{RECIPIENT_LABELS[k]}</Vien>)}
                  </Hang>
                  {r('bossTimes') && (
                    <>
                      <Hang title="Ảnh theo giờ">
                        {PICK_PAGES.map(({ page, label }) => (
                          <Vien key={page} on={pages.includes(page)} disabled={off} label={`${p.name}: ảnh ${label}`} onClick={() => edit(p, { bossPages: toggle(pages, page) })}>
                            {label}{page === 'vandon' && <span className="text-[11px] font-normal text-ink-3">chỉ 17h</span>}
                          </Vien>
                        ))}
                      </Hang>
                      <Hang title="Giờ gửi">
                        {times.map((t) => (
                          <Vien key={t} on={hours.includes(t)} disabled={off} label={`${p.name}: lúc ${timeLabel(t)}`} onClick={() => edit(p, { bossHours: toggle(hours, t).sort() })}>{timeLabel(t)}</Vien>
                        ))}
                      </Hang>
                    </>
                  )}
                  {r('bossYesterday') && data.yesterdayTime && (
                    <Hang title={`Ảnh hôm qua (${timeLabel(data.yesterdayTime)})`}>
                      {PICK_YESTERDAY_PAGES.map((page) => {
                        const y = yesterdayPagesOf(map, p, p.director), label = PICK_PAGES.find((x) => x.page === page)?.label ?? page;
                        return <Vien key={page} on={y.includes(page)} disabled={off} label={`${p.name}: ảnh hôm qua ${label}`} onClick={() => edit(p, { yesterdayPages: toggle(y, page) })}>{label}</Vien>;
                      })}
                    </Hang>
                  )}
                  <p className="text-[12px] text-ink-2">{picksSummary(map, p, times, data.yesterdayTime, p.director)}</p>
                </li>
              );
            })}
          </ul>
          {data.owner && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn primary" disabled={busy || !changed} onClick={() => void save()}><Save size={14} />{busy ? 'Đang lưu…' : 'Lưu người nhận'}</button>
              <button type="button" className="btn" disabled={busy} onClick={() => setMap({})}>Về mặc định</button>
            </div>
          )}
          <p className="text-xs text-ink-3">
            Mặc định: leader nhận báo cáo sáng và báo cáo ca của team mình; sếp nhận ảnh báo cáo sếp theo giờ (đủ ảnh, mọi mốc) và ảnh hôm qua; sếp có tài khoản Giám đốc nhận
            thêm báo cáo sáng, báo cáo ca của từng team; ai cũng nhận nhắc việc quá hạn và nhắc họp. Ảnh Vận đơn chỉ gửi lúc 17h. Bỏ hết ảnh hoặc hết giờ thì người đó không nhận ảnh theo giờ.
            Giờ gửi chỉnh ở các thẻ bên trên. Nhân viên chưa có trong bảng, vẫn nhận nhắc việc, nhắc họp như cũ.
          </p>
        </div>
      )}
    </ChartCard>
  );
}
