'use client';

// Gói báo cáo Zalo từng người (anh Vũ duyệt 09/12/2026 15h20: "t chọn từng người một, t sẽ cho họ xem được báo cáo gì ... sửa cứng phần này cho t").
// Giao việc → Cài đặt báo cáo. Chọn một người, tick từng thứ họ nhận: báo cáo team nào, ảnh sếp giờ nào, nhắc việc / họp / cảnh báo,
// và ảnh tự chọn (phạm vi bộ phận, POS, team, người × từng con số × giờ × thứ). Không có trong gói = không nhận gì.
// Mọi lựa chọn là viên bấm thẳng (không có ô thả xuống). Chỉ chủ hệ thống lưu / gửi thử; người khác chỉ xem.
import { useEffect, useMemo, useState } from 'react';
import { Copy, Eye, PackageCheck, Save, Search, Send } from 'lucide-react';
import { GOI_GROUPS, GOI_METRICS, GOI_TEMPLATES } from '@/lib/zalo/goi/danh-muc';
import { ALL_DAYS, emptyGoi, gioTrungChung, goiSummary, nhanBot, sendsAny, type Goi, type GoiCustom, type GoiDept, type GoiKind, type GoiSched, type GoiStore } from '@/lib/zalo/goi/goi';
import { Avatar, ChartCard, EmptyState, ErrorBox, SegmentedControl, SkeletonTable, StatusChip, toast } from './ui-kit';
import { workApi } from './giao-viec-view';
import { baoGoiDoi, ngheGoiDoi } from './goi-doi';
import { BOT_BAO_CAO } from '@/lib/chat/bot-cai-dat';
import { BOTS } from '@/lib/chat/bot';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { XemKind } from '@/lib/zalo/goi/may-chu';

type Person = { id: string; name: string; kind: 'boss' | 'leader' | 'staff' | 'ngoai'; dept: string; team: string; zalo: boolean };
type Data = {
  people: Person[]; store: GoiStore; owner: boolean; dataAt: string | null;
  times: { morning: string[]; slots: string[]; boss: string[]; bossYesterday: string[]; custom: string[] };
  teams: { id: string; name: string; dept: string }[]; pos: { id: string; name: string }[];
  staff: { id: string; name: string; dept: 'sale' | 'cskh' | 'mkt'; team: string }[];
};
const DAY_LABEL = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DEPT_LABEL: Record<GoiDept, string> = { sale: 'Sale', cskh: 'CSKH', mkt: 'Marketing', vandon: 'Vận đơn', all: 'Nhiều bộ phận' };
const KIND_LABEL: Record<Person['kind'], string> = { boss: 'Sếp', leader: 'Leader', staff: 'Nhân viên', ngoai: 'Ngoài web' };
// Ngoài web (10/12/2026): người nhận ngoài chỉ nhận báo cáo, ngay dưới nhóm Sếp.
const GROUP_LABEL: Record<Person['kind'], string> = { boss: 'Sếp', ngoai: 'Ngoài web', leader: 'Leader / Mentor', staff: 'Nhân viên' };
const hourLabel = (t: string) => `${Number(t.slice(0, 2))}h${t.endsWith(':00') ? '' : t.slice(3)}`;
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
const newCustom = (): GoiCustom => ({ scope: { dept: 'sale', pos: [], teams: [], people: [] }, metrics: [], times: [], days: [...ALL_DAYS], kind: 'anh' });

/** Viên bấm: bật = viền xanh, nền xanh nhạt. */
function Pill({ on, onClick, children, disabled, title }: { on: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean; title?: string }) {
  return (
    <button type="button" aria-pressed={on} disabled={disabled} title={title} onClick={onClick}
      className={`tap max-w-full rounded-full border px-3 py-1.5 text-sm transition-colors duration-[var(--dur)] ease-[var(--ease)] disabled:cursor-default ${on ? 'border-primary bg-tint font-semibold text-primary' : 'border-line bg-surface text-ink-2 hover:border-line-3 hover:bg-surface-2 hover:text-ink'}`}>
      <span className="break-words">{children}</span>
    </button>
  );
}
const Row = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) => (
  <div className="grid gap-1.5 sm:grid-cols-[150px_minmax(0,1fr)] sm:items-start">
    <div className="pt-1.5 text-sm font-semibold text-ink-2">{label}{hint && <small className="block font-normal text-ink-3">{hint}</small>}</div>
    <div className="flex min-w-0 flex-wrap gap-1.5">{children}</div>
  </div>
);
const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-2.5 rounded-xl border border-line bg-surface p-3 sm:p-4">
    <h3 className="text-sm font-bold uppercase tracking-wide text-primary">{title}</h3>
    {children}
  </section>
);

/** Nút "Xem" cạnh từng mục (anh Vũ 09/12/2026: "có demo xem trước khi tích vào luôn"): mục chưa tick cũng xem được. */
function XemBtn({ onClick, on, busy }: { onClick: () => void; on: boolean; busy: boolean }) {
  return (
    <button type="button" aria-pressed={on} disabled={busy} onClick={onClick}
      className={`tap inline-flex items-center gap-1 rounded-full border border-dashed px-2.5 py-1.5 text-sm ${on ? 'border-primary text-primary' : 'border-line-3 text-ink-2 hover:text-ink'}`}>
      <Eye size={14} />Xem
    </button>
  );
}

function Sched({ value, options, onChange, disabled, label, xem }: { value: GoiSched; options: string[]; onChange: (s: GoiSched) => void; disabled: boolean; label: string; xem?: React.ReactNode }) {
  if (!options.length) return <Row label={label}><span className="text-sm text-ink-3">Lịch chung chưa có mốc giờ này</span>{xem}</Row>;
  return (
    <>
      <Row label={label} hint="giờ nhận">
        {options.map((t) => <Pill key={t} disabled={disabled} on={value.times.includes(t)} onClick={() => onChange({ ...value, times: toggle(value.times, t).sort() })}>{hourLabel(t)}</Pill>)}
        {xem}
      </Row>
      {value.times.length > 0 && (
        <Row label="" hint="thứ trong tuần">
          {DAY_ORDER.map((d) => <Pill key={d} disabled={disabled} on={value.days.includes(d)} onClick={() => onChange({ ...value, days: toggle(value.days, d).sort((a, b) => a - b) })}>{DAY_LABEL[d]}</Pill>)}
        </Row>
      )}
    </>
  );
}

/** Khung xem trước: ảnh (đúng ảnh Zalo) và chữ kèm, chưa gửi cho ai. */
/** Khung xem trước (anh Vũ 10/12/2026: ảnh to quá, không bao quát được): ảnh nhỏ ~300 px, 3–4 ảnh mỗi hàng trên màn 2K, thấy trọn ảnh;
 *  dưới ảnh ghi tên mục; bấm ảnh thì mở to (Đóng hoặc Esc). Màn hẹp tự xuống 2 rồi 1 cột. */
function XemPanel({ p, onClose }: { p: { pages: string[]; labels?: string[]; texts: string[]; note: string }; onClose: () => void }) {
  const [big, setBig] = useState<number | null>(null);
  const label = (i: number) => p.labels?.[i] || `Ảnh ${i + 1}`;
  const src = (id: string) => `/api/zalo/anh/${id}`;
  return (
    <div className="space-y-2 rounded-lg border border-primary/40 bg-surface-2 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="m-0 min-w-0 flex-1 text-xs text-ink-2"><b>Xem trước, chưa gửi cho ai.</b> {p.note}{p.pages.length ? ' Bấm ảnh để xem to.' : ''}</p>
        <button type="button" className="btn" onClick={onClose}>Đóng</button>
      </div>
      {p.pages.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(260px,100%),300px))] gap-3">
          {p.pages.map((id, i) => (
            <figure key={id} className="m-0 min-w-0">
              <button type="button" className="block w-full cursor-zoom-in rounded-lg border border-line bg-surface p-1 hover:border-primary" onClick={() => setBig(i)} aria-label={`Xem to: ${label(i)}`}>
                {/* Ảnh PNG vẽ sẵn của web (không qua next/image: ảnh động theo mã, không tối ưu được). */}
                {/* eslint-disable-next-line next/no-img-element */}
                <img src={src(id)} alt={label(i)} loading="lazy" className="h-[380px] w-full object-contain object-top" />
              </button>
              <figcaption className="mt-1 truncate text-xs font-medium text-ink-2" title={label(i)}>{label(i)}</figcaption>
            </figure>
          ))}
        </div>
      )}
      {p.texts.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {p.texts.map((t, i) => <pre key={i} className="m-0 whitespace-pre-wrap break-words rounded-lg border border-line bg-surface p-2.5 font-sans text-[13px] text-ink">{t}</pre>)}
        </div>
      )}
      <Dialog open={big !== null} onOpenChange={(o) => { if (!o) setBig(null); }}>
        {big !== null && p.pages[big] && (
          <DialogContent className="flex max-h-[94dvh] w-full max-w-[min(1100px,calc(100%-2rem))] flex-col gap-2 p-3 sm:max-w-[min(1100px,calc(100%-2rem))]">
            <div className="flex items-center justify-between gap-2 pr-10">
              <DialogTitle className="truncate text-base">{label(big)}</DialogTitle>
              <button type="button" className="btn" onClick={() => setBig(null)}>Đóng</button>
            </div>
            <DialogDescription className="sr-only">Ảnh xem trước cỡ lớn, chưa gửi cho ai.</DialogDescription>
            <div className="min-h-0 overflow-auto rounded-lg border border-line bg-surface">
              {/* eslint-disable-next-line next/no-img-element */}
              <img src={src(p.pages[big])} alt={label(big)} className="mx-auto block h-auto max-w-full" />
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

export function GiaoViecGoi() {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState('');
  const [sel, setSel] = useState(''), [goi, setGoi] = useState<Goi>(emptyGoi()), [busy, setBusy] = useState(false);
  const [find, setFind] = useState(''), [metricFind, setMetricFind] = useState(''), [staffFind, setStaffFind] = useState('');
  const [preview, setPreview] = useState<{ kind: XemKind; pages: string[]; labels?: string[]; texts: string[]; note: string } | null>(null), [copyTo, setCopyTo] = useState<string[] | null>(null);
  useEffect(() => {
    void workApi<Data>('/api/giao-viec/goi').then((d) => {
      setData(d);
      // Mở trang: chọn sẵn sếp đầu tiên đã nối Zalo (nhóm Sếp ở đầu danh sách).
      const first = d.people.find((p) => p.kind === 'boss' && p.zalo) ?? d.people.find((p) => p.zalo) ?? d.people[0];
      if (first) { setSel(first.id); setGoi(d.store.people[first.id] ?? emptyGoi()); }
    }).catch((e: Error) => setError(e.message));
  }, []);
  // Khung Bot báo cáo vừa thêm / bớt người: chép phần bot sang, giữ nguyên các ô khác đang sửa dở.
  useEffect(() => ngheGoiDoi((x) => {
    if (x.tu === 'goi') return;
    setData((d) => d && ({ ...d, store: { ...d.store, people: { ...d.store.people, [x.id]: x.goi } } }));
    const { bossBots, boss, bossYesterday, overdue, meeting, alerts, idle } = x.goi;
    if (x.id === sel) setGoi((g) => ({ ...g, bossBots, boss, bossYesterday, overdue, meeting, alerts, idle }));
  }), [sel]);
  const saved = data && sel ? data.store.people[sel] ?? emptyGoi() : null;
  const changed = !!saved && JSON.stringify(saved) !== JSON.stringify(goi);
  const people = useMemo(() => {
    const q = find.trim().toLowerCase(), rank = { boss: 0, ngoai: 1, leader: 2, staff: 3 };
    const gets = (id: string) => goiSummary(data?.store.people[id] ?? emptyGoi()) !== 'Không nhận gì';
    return [...(data?.people ?? [])].filter((p) => !q || p.name.toLowerCase().includes(q) || p.team.toLowerCase().includes(q))
      // Trong nhóm: người đang nhận báo cáo lên trước.
      .sort((a, b) => rank[a.kind] - rank[b.kind] || Number(gets(b.id)) - Number(gets(a.id)) || a.name.localeCompare(b.name, 'vi'));
  }, [data, find]);
  if (!data) return error ? <ErrorBox error={error} /> : <SkeletonTable rows={4} />;

  const ro = !data.owner || busy;
  const person = data.people.find((p) => p.id === sel);
  const pick = (id: string) => {
    if (changed && id !== sel) { toast('Bấm Lưu gói hoặc Bỏ thay đổi trước khi chọn người khác.', { kind: 'error' }); return; }
    setSel(id); setGoi(data.store.people[id] ?? emptyGoi()); setPreview(null); setCopyTo(null);
  };
  const set = (patch: Partial<Goi>) => setGoi((g) => ({ ...g, ...patch }));
  const custom = goi.custom ?? newCustom();
  const trungGio = gioTrungChung(goi);
  const setCustom = (patch: Partial<GoiCustom>) => { setPreview(null); setGoi((g) => ({ ...g, custom: { ...(g.custom ?? newCustom()), ...patch } })); };
  const setScope = (patch: Partial<GoiCustom['scope']>) => setCustom({ scope: { ...custom.scope, ...patch } });
  const reportTeams = data.teams.filter((t) => t.dept === 'sale' || t.dept === 'cskh');
  const scopeTeams = data.teams.filter((t) => custom.scope.dept === 'all' || t.dept === custom.scope.dept);
  const sq = staffFind.trim().toLowerCase();
  const scopeStaff = data.staff.filter((s) => (custom.scope.dept === 'all' || s.dept === custom.scope.dept) && (!sq || s.name.toLowerCase().includes(sq) || s.team.toLowerCase().includes(sq)));
  const mq = metricFind.trim().toLowerCase();
  const groups = GOI_GROUPS.filter((g) => custom.scope.dept === 'all' || g.dept === custom.scope.dept || g.dept === 'canhbao' || (custom.scope.dept === 'vandon' && g.dept === 'vandon'))
    .map((g) => ({ ...g, metrics: GOI_METRICS.filter((m) => m.group === g.key && (!mq || m.label.toLowerCase().includes(mq) || g.label.toLowerCase().includes(mq))) }))
    .filter((g) => g.metrics.length);

  const save = async (id = sel, value = goi) => {
    const out = await workApi<{ goi: Goi }>('/api/giao-viec/goi', 'PUT', { id, goi: value });
    setData((d) => d && ({ ...d, store: { ...d.store, people: { ...d.store.people, [id]: out.goi } } }));
    baoGoiDoi({ id, goi: out.goi, tu: 'goi' });
    return out.goi;
  };
  const run = async (fn: () => Promise<void>) => { setBusy(true); try { await fn(); } catch (e) { toast((e as Error).message, { kind: 'error' }); } finally { setBusy(false); } };
  const onSave = () => run(async () => { setGoi(await save()); toast(`Đã lưu gói của ${person?.name ?? ''}. Lượt gửi kế tiếp dùng gói mới.`); });
  const xem = (kind: XemKind) => run(async () => {
    if (preview?.kind === kind) { setPreview(null); return; }
    // Báo cáo team: xem các team đã tick; chưa tick team nào thì xem team đầu danh sách để biết mẫu.
    const teams = goi.teams.length ? goi.teams : reportTeams.slice(0, 1);
    const r = await workApi<{ pages: string[]; labels?: string[]; texts: string[]; note: string }>('/api/giao-viec/goi/xem', 'POST', { kind, teams, custom });
    setPreview({ kind, ...r });
  });
  const xemBtn = (kind: XemKind) => <XemBtn on={preview?.kind === kind} busy={busy || (kind === 'custom' && !custom.metrics.length)} onClick={() => void xem(kind)} />;
  const shown = (kinds: XemKind[]) => preview && kinds.includes(preview.kind) ? <XemPanel p={preview} onClose={() => setPreview(null)} /> : null;
  const onTest = () => run(async () => { const r = await workApi<{ to: string[] }>('/api/giao-viec/goi/thu', 'POST', { custom }); toast(`Đã gửi thử cho ${r.to.join(', ')}.`); });
  const onCopy = () => run(async () => {
    for (const id of copyTo ?? []) await save(id, goi);
    toast(`Đã chép gói sang ${copyTo?.length ?? 0} người.`); setCopyTo(null);
  });

  return (
    <ChartCard icon={PackageCheck} title="Gói báo cáo từng người" subtitle={data.owner ? 'Chọn một người, tick đúng thứ người đó nhận. Không có trong gói thì không nhận gì.' : 'Chỉ chủ hệ thống sửa được, anh/chị đang xem'}>
      {!data.people.length ? <EmptyState text="Chưa có ai trong danh bạ Zalo" /> : (
        <div className="grid min-w-0 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
          {/* Danh sách người: tìm theo tên / team, mỗi người một dòng tóm tắt gói. */}
          <div className="min-w-0 space-y-2">
            <label className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5">
              <Search size={14} className="shrink-0 text-ink-3" />
              <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Tìm người, team" className="w-full min-w-0 bg-transparent text-sm outline-none" />
            </label>
            <ul className="max-h-[520px] space-y-1 overflow-y-auto pr-1">
              {people.map((p, i) => {
                const g = data.store.people[p.id] ?? emptyGoi(), active = p.id === sel;
                // Nhóm: Sếp (người nhận báo cáo Zalo như ảnh sếp) lên đầu, rồi Leader / Mentor, rồi nhân viên.
                const head = i === 0 || people[i - 1].kind !== p.kind ? GROUP_LABEL[p.kind] : null;
                return (
                  <li key={p.id}>
                    {head && <div className={`px-1 pb-1 text-xs font-bold uppercase tracking-wide text-primary ${i ? 'pt-3' : ''}`}>{head}</div>}
                    <button type="button" aria-pressed={active} onClick={() => pick(p.id)}
                      className={`tap flex w-full min-w-0 items-start gap-2 rounded-lg border px-2.5 py-2 text-left ${active ? 'border-primary bg-tint' : 'border-transparent hover:bg-surface-2'}`}>
                      <Avatar size="sm" name={p.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm font-semibold">{p.name}</span>
                        <small className="flex flex-wrap items-center gap-1 text-ink-3">
                          <StatusChip tone={p.kind === 'boss' ? 'green' : p.kind === 'ngoai' ? 'purple' : 'gray'}>{KIND_LABEL[p.kind]}</StatusChip>
                          {!p.zalo && <StatusChip tone="orange">Chưa nối Zalo</StatusChip>}
                        </small>
                        <small className="mt-0.5 block break-words text-xs text-ink-3">{goiSummary(g, hourLabel)}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {person && (
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Avatar name={person.name} />
                <div className="min-w-0">
                  <div className="break-words text-base font-bold">{person.name}</div>
                  <div className="text-xs text-ink-3">{KIND_LABEL[person.kind]}{person.team ? ` · ${person.team}` : ''}</div>
                </div>
              </div>
              <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm"><b>Nhận:</b> {goiSummary(goi, hourLabel)}</p>

              <Section title="Báo cáo team (ảnh sáng và ảnh ca như leader)">
                <Row label="Team" hint="báo cáo của team nào">
                  {reportTeams.length ? reportTeams.map((t) => (
                    <Pill key={t.id} disabled={ro} on={goi.teams.some((x) => x.id === t.id)}
                      onClick={() => set({ teams: goi.teams.some((x) => x.id === t.id) ? goi.teams.filter((x) => x.id !== t.id) : [...goi.teams, { id: t.id, name: t.name, dept: t.dept }] })}>
                      {t.name} · {t.dept === 'sale' ? 'Sale' : 'CSKH'}
                    </Pill>
                  )) : <span className="text-sm text-ink-3">Chưa có team Sale / CSKH ở trang Chia team</span>}
                </Row>
                <Sched label="Báo cáo sáng" value={goi.morning} options={data.times.morning} disabled={ro} onChange={(morning) => set({ morning })} xem={xemBtn('morning')} />
                <Sched label="Báo cáo ca" value={goi.slots} options={data.times.slots} disabled={ro} onChange={(slots) => set({ slots })} xem={xemBtn('slots')} />
                {shown(['morning', 'slots'])}
                {!goi.teams.length && (goi.morning.times.length > 0 || goi.slots.times.length > 0) && <p className="text-xs text-bad">Chưa chọn team nào nên chưa có báo cáo team để gửi.</p>}
              </Section>

              <Section title="Báo cáo sếp">
                {(sendsAny(goi.boss) || sendsAny(goi.bossYesterday)) && (
                  <Row label="Bot" hint="mỗi bot một loại">
                    {BOT_BAO_CAO.map((b) => (
                      <Pill key={b} disabled={ro} on={nhanBot(goi, b)} onClick={() => {
                        const sau = BOT_BAO_CAO.filter((x) => nhanBot(goi, x) !== (x === b));
                        // Bỏ hết bot = không nhận báo cáo sếp nữa.
                        set(sau.length ? { bossBots: sau.length < BOT_BAO_CAO.length ? sau : undefined } : { bossBots: undefined, boss: { ...goi.boss, times: [] }, bossYesterday: { ...goi.bossYesterday, times: [] } });
                      }}>{BOTS[b].name.replace(/^Bot /, '')}</Pill>
                    ))}
                  </Row>
                )}
                <Sched label="Theo giờ" value={goi.boss} options={data.times.boss} disabled={ro} onChange={(boss) => set({ boss })} xem={xemBtn('boss')} />
                <Sched label="Trọn ngày hôm qua" value={goi.bossYesterday} options={data.times.bossYesterday} disabled={ro} onChange={(bossYesterday) => set({ bossYesterday })} xem={xemBtn('bossYesterday')} />
                {shown(['boss', 'bossYesterday'])}
              </Section>

              <Section title="Nhắc và cảnh báo">
                {([['overdue', 'Nhắc việc quá hạn', ''], ['meeting', 'Nhắc họp', ''], ['idle', 'Nhân viên lâu không nhận số', 'Leader Sale'], ['alerts', 'Cảnh báo chốt thấp', 'chốt thấp, chốt theo nguồn']] as const)
                  // Người ngoài web không nhận việc / họp: ẩn nhắc việc quá hạn và nhắc họp (máy chủ cũng bỏ khi lưu).
                  .filter(([k]) => person.kind !== 'ngoai' || (k !== 'overdue' && k !== 'meeting')).map(([k, label, hint]) => (
                  <Row key={k} label={label} hint={hint || undefined}>
                    <Pill disabled={ro} on={goi[k]} onClick={() => set({ [k]: !goi[k] })}>{goi[k] ? 'Có nhận' : 'Không nhận'}</Pill>
                    {xemBtn(k)}
                  </Row>
                ))}
                {shown(['overdue', 'meeting', 'idle', 'alerts'])}
              </Section>

              <Section title="Ảnh tự chọn từng con số">
                <Row label="Mẫu nhanh" hint="bấm rồi sửa">
                  {GOI_TEMPLATES.map((t) => <Pill key={t.key} disabled={ro} on={false} onClick={() => setCustom({ metrics: [...t.metrics], scope: { ...custom.scope, dept: t.dept, teams: [], people: [] } })}>{t.label}</Pill>)}
                  {goi.custom && <Pill disabled={ro} on={false} onClick={() => { setPreview(null); set({ custom: null }); }}>Bỏ ảnh tự chọn</Pill>}
                </Row>
                <Row label="Bộ phận">
                  {(Object.keys(DEPT_LABEL) as GoiDept[]).map((d) => <Pill key={d} disabled={ro} on={custom.scope.dept === d} onClick={() => setScope({ dept: d, teams: [], people: [] })}>{DEPT_LABEL[d]}</Pill>)}
                </Row>
                <Row label="POS" hint="không chọn = mọi POS">
                  {data.pos.map((p) => <Pill key={p.id} disabled={ro} on={custom.scope.pos.includes(p.id)} onClick={() => setScope({ pos: toggle(custom.scope.pos, p.id) })}>{p.name}</Pill>)}
                </Row>
                {custom.scope.dept !== 'vandon' && (
                  <>
                    <Row label="Team" hint="không chọn team, người = cả bộ phận">
                      {scopeTeams.length ? scopeTeams.map((t) => (
                        <Pill key={t.id} disabled={ro} on={custom.scope.teams.some((x) => x.id === t.id)}
                          onClick={() => setScope({ teams: custom.scope.teams.some((x) => x.id === t.id) ? custom.scope.teams.filter((x) => x.id !== t.id) : [...custom.scope.teams, { id: t.id, name: t.name, dept: t.dept }] })}>{t.name}</Pill>
                      )) : <span className="text-sm text-ink-3">Không có team</span>}
                    </Row>
                    <Row label="Người" hint="nhân viên trong số gần nhất">
                      <label className="flex w-full items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 sm:max-w-xs">
                        <Search size={14} className="shrink-0 text-ink-3" />
                        <input value={staffFind} onChange={(e) => setStaffFind(e.target.value)} placeholder="Tìm nhân viên" className="w-full min-w-0 bg-transparent text-sm outline-none" />
                      </label>
                      {custom.scope.people.map((p) => <Pill key={p.id} disabled={ro} on onClick={() => setScope({ people: custom.scope.people.filter((x) => x.id !== p.id) })}>{p.name} ✕</Pill>)}
                      {sq && scopeStaff.filter((s) => !custom.scope.people.some((x) => x.id === s.id)).slice(0, 12).map((s) => (
                        <Pill key={`${s.dept}:${s.id}`} disabled={ro} on={false} onClick={() => setScope({ people: [...custom.scope.people, { id: s.id, name: s.name }] })}>{s.name} · {s.team}</Pill>
                      ))}
                    </Row>
                  </>
                )}
                <Row label="Con số" hint={`${custom.metrics.length} đã chọn`}>
                  <label className="flex w-full items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 sm:max-w-xs">
                    <Search size={14} className="shrink-0 text-ink-3" />
                    <input value={metricFind} onChange={(e) => setMetricFind(e.target.value)} placeholder="Tìm con số" className="w-full min-w-0 bg-transparent text-sm outline-none" />
                  </label>
                </Row>
                {groups.map((g) => {
                  const all = g.metrics.every((m) => custom.metrics.includes(m.code));
                  return (
                    <Row key={g.key} label={g.label}>
                      <Pill disabled={ro} on={all} onClick={() => setCustom({ metrics: all ? custom.metrics.filter((c) => !g.metrics.some((m) => m.code === c)) : [...new Set([...custom.metrics, ...g.metrics.map((m) => m.code)])] })}>Cả nhóm</Pill>
                      {g.metrics.map((m) => <Pill key={m.code} disabled={ro} on={custom.metrics.includes(m.code)} onClick={() => setCustom({ metrics: toggle(custom.metrics, m.code) })}>{m.label}</Pill>)}
                    </Row>
                  );
                })}
                <Sched label="Giờ nhận ảnh" value={custom} options={data.times.custom} disabled={ro} onChange={(s) => setCustom({ times: s.times, days: s.days })} />
                {trungGio.length > 0 && (
                  <p className="text-xs text-ink-3">
                    Mốc {trungGio.map(hourLabel).join(', ')}: người nhận trong app đã có thẻ báo cáo sếp đủ mục của bot nào thì không nhận thêm ảnh tự chọn của
                    bot đó, vì trùng số.{custom.metrics.includes('sale.don') && ' Riêng ô tổng Đơn chốt của Sale chỉ có ở ảnh tự chọn; ở các mốc này số đó là cột Đơn trong bảng nhân viên của thẻ Sale.'}
                  </p>
                )}
                <Row label="Kiểu gửi">
                  <SegmentedControl<GoiKind> size="sm" ariaLabel="Kiểu gửi" value={custom.kind} onChange={(kind) => !ro && setCustom({ kind })}
                    options={[{ value: 'anh', label: 'Ảnh' }, { value: 'chu', label: 'Chữ' }, { value: 'ca-hai', label: 'Cả hai' }]} />
                </Row>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn" disabled={busy || !custom.metrics.length} onClick={() => void xem('custom')}><Eye size={14} />Xem trước</button>
                  {data.owner && <button type="button" className="btn" disabled={busy || !custom.metrics.length} onClick={() => void onTest()}><Send size={14} />Gửi thử cho Admin</button>}
                </div>
                {shown(['custom'])}
              </Section>

              {data.owner && (
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="btn primary" disabled={busy || !changed} onClick={() => void onSave()}><Save size={14} />{busy ? 'Đang lưu…' : 'Lưu gói'}</button>
                  <button type="button" className="btn" disabled={busy || !changed} onClick={() => setGoi(saved ?? emptyGoi())}>Bỏ thay đổi</button>
                  <button type="button" className="btn" disabled={busy} onClick={() => setCopyTo(copyTo ? null : [])}><Copy size={14} />Chép sang người khác</button>
                </div>
              )}
              {copyTo && (
                <Section title="Chép gói này sang">
                  <div className="flex flex-wrap gap-1.5">
                    {data.people.filter((p) => p.id !== sel).map((p) => <Pill key={p.id} disabled={busy} on={copyTo.includes(p.id)} onClick={() => setCopyTo(toggle(copyTo, p.id))}>{p.name}</Pill>)}
                  </div>
                  <button type="button" className="btn primary" disabled={busy || !copyTo.length} onClick={() => void onCopy()}><Copy size={14} />Chép sang {copyTo.length} người</button>
                </Section>
              )}
              <p className="text-xs text-ink-3">
                Giờ chọn được là các mốc đang có ở thẻ lịch bên trên. Ảnh tự chọn lấy số từ ảnh sếp cùng mốc (không đọc thêm đơn). Lọc theo POS thì KPI tháng không có
                (KPI đặt theo người / team); số Marketing (trừ Số new) và số Vận đơn trong ngày tính mọi POS. Tin thử chỉ gửi người nhận tin thử đã chọn ở Danh bạ Zalo.
              </p>
            </div>
          )}
        </div>
      )}
    </ChartCard>
  );
}
