'use client';

// Cài đặt báo cáo Zalo (Giao việc, anh Vũ 28/10/2026: "báo cáo lúc nào, báo cáo lặp lại hay k, báo cáo tùy chỉnh, báo cáo những gì").
// Chỉnh lịch và nội dung của hai báo cáo đang chạy: báo cáo sáng và báo cáo ca (lib/zalo/zalo-tick.ts). Mở phần tổng quan trước,
// chữ giải thích để cuối trang. Lưu ở app_settings (lib/zalo/report-schedule.ts), không gửi tin khi lưu.
import { TOI_GIAN } from './tg/co';
import { ONho, TheTab } from './tg/manh';
import { useEffect, useState } from 'react';
import { AlarmClock, CalendarClock, Plus, Save, Sunrise, UserRound, Users, UserX, X } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { NativeSelect } from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';
import {
  DEFAULT_REPORT_SCHEDULE, MAX_BOSS_TIMES, MAX_SLOTS, REPORT_SECTIONS, SECTION_KEYS, TIME_OPTIONS, WEEKDAY_SHORT, previousTime, repeatLabel, timeLabel,
  type Repeat, type ReportSchedule, type ReportSection,
} from '@/lib/zalo/report-schedule';
import { ChartCard, Definitions, ErrorBox, SegmentedControl, SkeletonTable, StatusChip, toast } from './ui-kit';
import { workApi } from './giao-viec-view';
import { GiaoViecGoi } from './giao-viec-goi-view';
import { GiaoViecBot } from './giao-viec-bot-view';
import { baoLichDoi, ngheLichDoi } from './goi-doi';

type Data = { schedule: ReportSchedule; customized: boolean; morningBrief: boolean; slotReports: boolean; remindBeforeMeetingMin: number; owner: boolean };
/** Phút nhắc trước giờ họp; giá trị đang lưu lạ (đặt ở Danh bạ Zalo) vẫn hiện được. */
const REMIND_OPTIONS = [15, 30, 45, 60, 90, 120];
const DEFAULT_REMIND = 60;
type Part = 'morning' | 'slots';
const REPEAT_MODES: { value: Repeat['mode']; label: string }[] = [
  { value: 'daily', label: 'Hằng ngày' }, { value: 'days', label: 'Chọn thứ' }, { value: 'once', label: 'Một lần' },
];
/** Thứ Hai đứng đầu như lịch Việt Nam. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const vnToday = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
const switchRepeat = (mode: Repeat['mode'], current: Repeat): Repeat =>
  mode === 'daily' ? { mode } : mode === 'days' ? { mode, days: current.mode === 'days' ? current.days : [1, 2, 3, 4, 5, 6] } : { mode, date: current.mode === 'once' ? current.date : vnToday() };

function RepeatPicker({ id, value, onChange }: { id: string; value: Repeat; onChange: (r: Repeat) => void }) {
  return (
    <div className="space-y-2">
      <SegmentedControl<Repeat['mode']> size="sm" ariaLabel="Lặp lại" value={value.mode} options={REPEAT_MODES} onChange={(mode) => onChange(switchRepeat(mode, value))} />
      {value.mode === 'days' && (
        <fieldset className="flex flex-wrap gap-1.5">
          <legend className="sr-only">Các thứ gửi</legend>
          {WEEK_ORDER.map((d) => {
            const on = value.days.includes(d);
            return (
              <button key={d} type="button" aria-pressed={on} className={`btn sm tap min-w-10 ${on ? 'primary' : ''}`}
                onClick={() => onChange({ mode: 'days', days: on ? value.days.filter((x) => x !== d) : [...value.days, d].sort((a, b) => a - b) })}>
                {WEEKDAY_SHORT[d]}
              </button>
            );
          })}
        </fieldset>
      )}
      {value.mode === 'once' && (
        <label htmlFor={`${id}-date`} className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
          Gửi vào ngày
          <Input id={`${id}-date`} type="date" className="h-9 w-44" value={value.date} onChange={(e) => onChange({ mode: 'once', date: e.target.value })} />
        </label>
      )}
    </div>
  );
}

function Sections({ part, value, onChange }: { part: Part; value: ReportSection[]; onChange: (v: ReportSection[]) => void }) {
  return (
    <fieldset className="space-y-1">
      <legend className="mb-1 text-sm text-ink-2">Mục trong báo cáo</legend>
      {SECTION_KEYS.map((k) => (
        <label key={k} htmlFor={`${part}-sec-${k}`} className="tap flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-[13px] text-ink hover:bg-surface-2">
          <Checkbox id={`${part}-sec-${k}`} checked={value.includes(k)} onCheckedChange={(on) => onChange(on ? SECTION_KEYS.filter((s) => s === k || value.includes(s)) : value.filter((s) => s !== k))} />
          {REPORT_SECTIONS[k]}
        </label>
      ))}
    </fieldset>
  );
}

type KbcRow = { code: string; name: string; note: string };
type KbcData = { list: KbcRow[]; suggest: { code: string; name: string; accounts: number }[] };
/** Người đã nghỉ, không đưa vào báo cáo (anh Vũ duyệt 11/12/2026): danh sách mã nhân viên lưu riêng, bản chép nhân sự không ghi đè. Chỉ chủ hệ thống. */
function KhongBaoCao() {
  const [d, setD] = useState<KbcData | null>(null), [error, setError] = useState(''), [code, setCode] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { void workApi<KbcData>('/api/giao-viec/khong-bao-cao').then(setD).catch((e: Error) => setError(e.message)); }, []);
  const run = async (method: 'POST' | 'DELETE', c: string) => {
    setBusy(true);
    try {
      const next = await workApi<KbcData>(method === 'DELETE' ? `/api/giao-viec/khong-bao-cao?code=${encodeURIComponent(c)}` : '/api/giao-viec/khong-bao-cao', method, method === 'POST' ? { code: c } : undefined);
      setD(next); if (method === 'POST') setCode('');
      toast(method === 'POST' ? `Đã thêm ${c.trim().toUpperCase()}: không đưa vào báo cáo từ lượt gửi kế tiếp.` : `Đã bỏ ${c}: người này vào lại báo cáo.`);
    } catch (e) { toast((e as Error).message, { kind: 'error' }); } finally { setBusy(false); }
  };
  return (
    <ChartCard icon={UserX} title="Người đã nghỉ, không đưa vào báo cáo" subtitle="Bỏ khỏi danh sách theo người ở ảnh và tin chữ báo cáo team; doanh số team giữ nguyên">
      {!d ? (error ? <ErrorBox error={error} /> : <SkeletonTable rows={3} />) : (
        <div className="space-y-3">
          <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (code.trim()) void run('POST', code); }}>
            <label htmlFor="kbc-code" className="text-sm text-ink-2">Mã nhân viên</label>
            <Input id="kbc-code" className="w-36" value={code} maxLength={30} placeholder="VD: NV001" onChange={(e) => setCode(e.target.value)} />
            <button type="submit" className="btn sm tap" disabled={busy || !code.trim()}><Plus size={14} />Thêm</button>
          </form>
          {d.list.length === 0 ? <p className="text-[13px] text-ink-3">Chưa có ai trong danh sách.</p> : (
            <ul className="flex flex-wrap gap-2">
              {d.list.map((r) => (
                <li key={r.code} className="inline-flex items-center gap-1.5 rounded-lg bg-surface-2 py-1 pr-1 pl-2.5 text-[13px]" title={r.note}>
                  <span className="font-semibold text-ink">{r.code}</span>
                  <span className="text-ink-2">{r.name || '—'}</span>
                  <button type="button" className="btn sm icon tap" aria-label={`Bỏ ${r.code} khỏi danh sách`} disabled={busy} onClick={() => void run('DELETE', r.code)}><X size={14} /></button>
                </li>
              ))}
            </ul>
          )}
          {d.suggest.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[13px] text-ink-2">Gợi ý: web nhân sự còn ghi đang làm nhưng mọi tài khoản Pancake đã khoá ({d.suggest.length} người). Những người này đã tự ra khỏi báo cáo; thêm vào danh sách để giữ chắc.</p>
              <ul className="flex flex-wrap gap-2">
                {d.suggest.slice(0, 30).map((r) => (
                  <li key={r.code}>
                    <button type="button" className="btn sm tap" disabled={busy} onClick={() => void run('POST', r.code)}><Plus size={14} />{r.code} · {r.name}</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </ChartCard>
  );
}

export function GiaoViecBaoCaoView() {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState('');
  const [schedule, setSchedule] = useState<ReportSchedule>(DEFAULT_REPORT_SCHEDULE);
  const [on, setOn] = useState({ morning: true, slots: true }), [busy, setBusy] = useState(false);
  const [remind, setRemind] = useState(DEFAULT_REMIND);
  useEffect(() => {
    void workApi<Data>('/api/giao-viec/bao-cao').then((d) => { setData(d); setSchedule(d.schedule); setOn({ morning: d.morningBrief, slots: d.slotReports }); setRemind(d.remindBeforeMeetingMin); }).catch((e: Error) => setError(e.message));
  }, []);
  // Khung Bot báo cáo vừa đổi giờ nhắc việc / phút nhắc họp: chép sang, giữ các ô đang sửa dở.
  useEffect(() => ngheLichDoi((x) => {
    if (x.tu === 'chung') return;
    setRemind(x.hopTruoc); setSchedule((v) => ({ ...v, overdue: { ...v.overdue, time: x.gioViec } }));
    setData((d) => d && ({ ...d, remindBeforeMeetingMin: x.hopTruoc, schedule: { ...d.schedule, overdue: { ...d.schedule.overdue, time: x.gioViec } } }));
  }), []);
  if (!data) return error ? <ErrorBox error={error} /> : <SkeletonTable rows={6} />;

  const m = schedule.morning, s = schedule.slots;
  const setMorning = (patch: Partial<ReportSchedule['morning']>) => setSchedule((x) => ({ ...x, morning: { ...x.morning, ...patch } }));
  const setSlots = (patch: Partial<ReportSchedule['slots']>) => setSchedule((x) => ({ ...x, slots: { ...x.slots, ...patch } }));
  const setBoss = (patch: Partial<ReportSchedule['boss']>) => setSchedule((x) => ({ ...x, boss: { ...x.boss, ...patch } }));
  const b = schedule.boss, od = schedule.overdue;
  const bossFree = TIME_OPTIONS.filter((t) => !b.times.includes(t) && t !== b.yesterdayTime);
  const freeTimes = TIME_OPTIONS.filter((t) => t !== m.time && !s.times.includes(t));
  const save = async () => {
    setBusy(true);
    try {
      const saved = await workApi<{ schedule: ReportSchedule }>('/api/giao-viec/bao-cao', 'PUT', { schedule: { morning: m, slots: { ...s, times: [...s.times].sort() }, boss: b, overdue: od }, morningBrief: on.morning, slotReports: on.slots, remindBeforeMeetingMin: remind });
      setSchedule(saved.schedule); setData({ ...data, schedule: saved.schedule, customized: true, morningBrief: on.morning, slotReports: on.slots, remindBeforeMeetingMin: remind });
      baoLichDoi({ gioViec: saved.schedule.overdue.time, hopTruoc: remind, tu: 'chung' });
      toast('Đã lưu cài đặt báo cáo. Lượt gửi kế tiếp dùng lịch mới.');
    } catch (e) { toast((e as Error).message, { kind: 'error' }); } finally { setBusy(false); }
  };
  const sortedSlots = [...s.times].sort();
  const windows = sortedSlots.map((t) => { const p = previousTime(schedule, t); return `${p ? timeLabel(p) : '0h'}–${timeLabel(t)}`; });

  const haiBao = (
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Báo cáo sáng" subtitle="Số của hôm qua, gửi leader từng team">
          <div className="space-y-4">
            <label htmlFor="bc-morning-on" className="tap flex cursor-pointer items-center justify-between gap-3 text-sm text-ink">
              Gửi báo cáo sáng
              <Switch id="bc-morning-on" checked={on.morning} onCheckedChange={(v) => setOn((x) => ({ ...x, morning: v }))} />
            </label>
            <label htmlFor="bc-morning-time" className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
              Giờ gửi
              <NativeSelect id="bc-morning-time" className="w-28" value={m.time} onChange={(e) => setMorning({ time: e.target.value })}>
                {TIME_OPTIONS.filter((t) => t === m.time || !s.times.includes(t)).map((t) => <option key={t} value={t}>{t}</option>)}
              </NativeSelect>
            </label>
            <RepeatPicker id="bc-morning" value={m.repeat} onChange={(repeat) => setMorning({ repeat })} />
            <Sections part="morning" value={m.sections} onChange={(sections) => setMorning({ sections })} />
          </div>
        </ChartCard>

        <ChartCard title="Báo cáo theo ca" subtitle="Số từ 0h tới giờ gửi; sếp nhận bản gộp các team">
          <div className="space-y-4">
            <label htmlFor="bc-slots-on" className="tap flex cursor-pointer items-center justify-between gap-3 text-sm text-ink">
              Gửi báo cáo ca
              <Switch id="bc-slots-on" checked={on.slots} onCheckedChange={(v) => setOn((x) => ({ ...x, slots: v }))} />
            </label>
            <div className="space-y-2">
              <p className="text-sm text-ink-2">Giờ gửi</p>
              <div className="flex flex-wrap items-center gap-2">
                {s.times.map((t, i) => (
                  <span key={`${i}-${t}`} className="inline-flex items-center gap-1">
                    <NativeSelect aria-label={`Giờ ca ${i + 1}`} className="w-28" value={t}
                      onChange={(e) => setSlots({ times: s.times.map((x, j) => (j === i ? e.target.value : x)) })}>
                      {[t, ...freeTimes].sort().map((o) => <option key={o} value={o}>{o}</option>)}
                    </NativeSelect>
                    {s.times.length > 1 && (
                      <button type="button" className="btn sm icon tap" aria-label={`Bỏ giờ ${t}`} onClick={() => setSlots({ times: s.times.filter((_, j) => j !== i) })}><X size={14} /></button>
                    )}
                  </span>
                ))}
                {s.times.length < MAX_SLOTS && freeTimes.length > 0 && (
                  <button type="button" className="btn sm tap" onClick={() => setSlots({ times: [...s.times, freeTimes.find((t) => t > (sortedSlots.at(-1) ?? m.time)) ?? freeTimes[0]] })}>
                    <Plus size={14} />Thêm giờ
                  </button>
                )}
              </div>
              {windows.length > 0 && <p className="text-xs text-ink-3">Khung giờ báo cáo ca: {windows.join(' · ')}</p>}
            </div>
            <RepeatPicker id="bc-slots" value={s.repeat} onChange={(repeat) => setSlots({ repeat })} />
            <Sections part="slots" value={s.sections} onChange={(sections) => setSlots({ sections })} />
          </div>
        </ChartCard>
      </div>
  );
  const theSep = (
      <ChartCard title="Báo cáo cho sếp và nhắc nhở" subtitle="Lịch riêng của sếp, không theo giờ báo cáo leader">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-3">
            <label htmlFor="bc-boss-on" className="tap flex cursor-pointer items-center justify-between gap-3 text-sm text-ink">
              Gửi báo cáo cho sếp
              <Switch id="bc-boss-on" checked={b.send} onCheckedChange={(v) => setBoss({ send: v })} />
            </label>
            {/* Lịch sếp (anh Vũ 04/12/2026): mỗi giờ gửi đủ ảnh, số từ 0h tới giờ đó so cùng giờ hôm qua. */}
            <div className="space-y-2">
              <p className="text-sm text-ink-2">Giờ gửi (số từ 0h tới giờ gửi, so cùng giờ hôm qua)</p>
              <div className="flex flex-wrap items-center gap-2">
                {b.times.map((t, i) => (
                  <span key={`${i}-${t}`} className="inline-flex items-center gap-1">
                    <NativeSelect aria-label={`Giờ báo cáo sếp ${i + 1}`} className="w-28" value={t} disabled={!b.send}
                      onChange={(e) => setBoss({ times: b.times.map((x, j) => (j === i ? e.target.value : x)).sort() })}>
                      {[t, ...bossFree].sort().map((o) => <option key={o} value={o}>{o}</option>)}
                    </NativeSelect>
                    {b.times.length > 1 && (
                      <button type="button" className="btn sm icon tap" aria-label={`Bỏ giờ sếp ${t}`} disabled={!b.send} onClick={() => setBoss({ times: b.times.filter((_, j) => j !== i) })}><X size={14} /></button>
                    )}
                  </span>
                ))}
                {b.times.length < MAX_BOSS_TIMES && bossFree.length > 0 && (
                  <button type="button" className="btn sm tap" disabled={!b.send} onClick={() => setBoss({ times: [...b.times, bossFree.find((t) => t > (b.times.at(-1) ?? '')) ?? bossFree[0]].sort() })}>
                    <Plus size={14} />Thêm giờ
                  </button>
                )}
              </div>
            </div>
            <label htmlFor="bc-boss-y" className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
              Số Sale và MKT trọn ngày hôm qua lúc
              <NativeSelect id="bc-boss-y" className="w-28" value={b.yesterdayTime ?? ''} disabled={!b.send}
                onChange={(e) => setBoss({ yesterdayTime: e.target.value || null })}>
                <option value="">Không gửi</option>
                {TIME_OPTIONS.filter((t) => t === b.yesterdayTime || !b.times.includes(t)).map((t) => <option key={t} value={t}>{t}</option>)}
              </NativeSelect>
            </label>
            <label htmlFor="bc-boss-cum" className="tap flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-[13px] text-ink hover:bg-surface-2">
              <Checkbox id="bc-boss-cum" checked={b.cumulative} disabled={!b.send} onCheckedChange={(v) => setBoss({ cumulative: v === true })} />
              Có số luỹ kế từ 0h của từng team
            </label>
          </div>
          <div className="space-y-3">
            <label htmlFor="bc-overdue-time" className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
              Nhắc việc quá hạn, tới hạn hôm nay lúc
              <NativeSelect id="bc-overdue-time" className="w-28" value={od.time} onChange={(e) => setSchedule((x) => ({ ...x, overdue: { time: e.target.value } }))}>
                {TIME_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
              </NativeSelect>
            </label>
            <label htmlFor="bc-remind" className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
              Nhắc họp trước
              <NativeSelect id="bc-remind" className="w-28" value={String(remind)} onChange={(e) => setRemind(Number(e.target.value))}>
                {[...new Set([...REMIND_OPTIONS, remind])].sort((x, y) => x - y).map((n) => <option key={n} value={n}>{n} phút</option>)}
              </NativeSelect>
            </label>
          </div>
        </div>
      </ChartCard>
  );
  const nutLuu = (
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn primary" disabled={busy} onClick={() => void save()}><Save size={14} />{busy ? 'Đang lưu…' : 'Lưu cài đặt'}</button>
        <button type="button" className="btn" disabled={busy} onClick={() => { setSchedule(DEFAULT_REPORT_SCHEDULE); setOn({ morning: true, slots: true }); setRemind(DEFAULT_REMIND); }}>Về lịch mặc định</button>
      </div>
  );
  if (TOI_GIAN) {
    const tt = (bat: boolean) => ({ chu: bat ? 'Đang bật' : 'Đang tắt', xau: !bat });
    return (
      <section className="tg-kpi min-w-0">
        <div className="tg-o5">
          <ONho icon={Sunrise} ten="Báo cáo sáng" so={m.time} nhan={tt(on.morning)} phu={repeatLabel(m.repeat)} goi={`${m.sections.length}/${SECTION_KEYS.length} mục. Số của hôm qua, gửi leader từng team.`} />
          <ONho icon={CalendarClock} ten="Báo cáo ca" so={`${sortedSlots.length} lần`} nhan={tt(on.slots)} phu={sortedSlots.map(timeLabel).join(', ')} goi={`${repeatLabel(s.repeat)}, ${s.sections.length}/${SECTION_KEYS.length} mục. Số từ 0h tới giờ gửi.`} />
          <ONho icon={UserRound} ten="Báo cáo sếp" so={`${b.times.length} lần`} nhan={tt(b.send)} phu={b.times.length > 3 ? `${timeLabel(b.times[0])} đến ${timeLabel(b.times.at(-1)!)}` : b.times.map(timeLabel).join(', ')} goi={`Giờ gửi: ${b.times.map(timeLabel).join(', ')}.${b.yesterdayTime ? ` Số hôm qua lúc ${timeLabel(b.yesterdayTime)}.` : ''}`} />
          <ONho icon={AlarmClock} ten="Nhắc việc" so={od.time} phu="quá hạn, tới hạn" />
          <ONho icon={Users} ten="Nhắc họp" so={`${remind} phút`} phu="trước giờ họp" />
        </div>
        <TheTab tabs={[
          { id: 'bot', ten: 'Bot báo cáo', noi: <GiaoViecBot /> },
          { id: 'gio', ten: 'Giờ gửi', noi: <div className="space-y-4">{haiBao}{theSep}{nutLuu}</div> },
          { id: 'goi', ten: 'Từng người', noi: <GiaoViecGoi /> },
          data.owner && { id: 'nghi', ten: 'Không báo cáo', noi: <KhongBaoCao /> },
        ]} />
      </section>
    );
  }

  return (
    <section className="min-w-0 space-y-4">
      <GiaoViecBot />

      <ChartCard icon={CalendarClock} title="Tổng quan lịch gửi" subtitle={data.customized ? 'Theo cài đặt đã lưu' : 'Chưa chỉnh: đang dùng lịch mặc định'}>
        <dl className="grid gap-2 text-[13px] sm:grid-cols-2">
          <div className="rounded-lg bg-surface-2 p-3">
            <dt className="flex flex-wrap items-center gap-2 font-semibold text-ink">Báo cáo sáng <StatusChip tone={on.morning ? 'green' : 'gray'}>{on.morning ? 'Đang bật' : 'Đang tắt'}</StatusChip></dt>
            <dd className="mt-1 text-ink-2">{m.time} · {repeatLabel(m.repeat)} · {m.sections.length}/{SECTION_KEYS.length} mục</dd>
          </div>
          <div className="rounded-lg bg-surface-2 p-3">
            <dt className="flex flex-wrap items-center gap-2 font-semibold text-ink">Báo cáo ca <StatusChip tone={on.slots ? 'green' : 'gray'}>{on.slots ? 'Đang bật' : 'Đang tắt'}</StatusChip></dt>
            <dd className="mt-1 text-ink-2">{sortedSlots.join(', ')} · {repeatLabel(s.repeat)} · {s.sections.length}/{SECTION_KEYS.length} mục</dd>
          </div>
          <div className="rounded-lg bg-surface-2 p-3 sm:col-span-2">
            <dt className="flex flex-wrap items-center gap-2 font-semibold text-ink">Báo cáo cho sếp và nhắc nhở <StatusChip tone={b.send ? 'green' : 'gray'}>{b.send ? 'Sếp: đang bật' : 'Sếp: đang tắt'}</StatusChip></dt>
            <dd className="mt-1 text-ink-2">{b.send ? `Sếp: ${b.times.map(timeLabel).join(', ')}${b.yesterdayTime ? ` · hôm qua lúc ${timeLabel(b.yesterdayTime)}` : ''}` : 'Không gửi sếp'} · Nhắc việc quá hạn {od.time} · Nhắc họp trước {remind} phút</dd>
          </div>
        </dl>
      </ChartCard>

      {haiBao}

      {theSep}

      {nutLuu}

      {/* Gói báo cáo từng người (09/12/2026, thay bảng "Ai nhận báo cáo nào"): ai nhận gì chỉ theo gói anh tick. */}
      <GiaoViecGoi />

      {data.owner && <KhongBaoCao />}

      <Definitions items={[
        'Bot báo cáo (23/12/2026): mỗi bot có tên, hình, giờ gửi, nội dung và người nhận riêng, là một phòng riêng trong app. Người nhận ở khung bot và ở "Gói báo cáo từng người" là một: sửa một nơi, nơi kia đổi theo. Ai nhận lúc nào = giờ của bot và giờ trong gói của người đó. Bot tắt thì không gửi ai, kể cả khi có trong gói.',
        'Mặc định (chưa chỉnh): báo cáo sáng 08:00, báo cáo ca 12:00, 17:00, 22:00, hằng ngày, đủ mọi mục; sếp nhận bản gộp có luỹ kế; nhắc việc quá hạn 08:00; nhắc họp trước 60 phút — đúng như trước khi có trang này.',
        'Máy chủ xét lịch mỗi phút và gửi đúng phút đã chọn; mỗi báo cáo gửi tối đa một lần mỗi ngày. Đổi giờ có hiệu lực từ lượt gửi kế tiếp.',
        'Báo cáo sáng: số của ngày hôm qua. Báo cáo ca: số từ 0h tới giờ gửi, so với cùng giờ hôm qua và cùng giờ tuần trước. Bản gộp cho sếp tính khung từ giờ báo cáo liền trước (báo cáo sáng hoặc ca trước).',
        'Giờ báo cáo sáng luôn chụp số của team để làm mốc cho ca đầu tiên, kể cả khi tắt báo cáo sáng hoặc hôm đó không gửi.',
        'Mục bỏ chọn không hiện ở cả ảnh và bản chữ gửi leader. Dòng doanh số đầu báo cáo luôn có. Báo cáo gộp cho sếp: doanh số từng team trong khung, kèm luỹ kế từ 0h nếu chọn.',
        'Công tắc bật / tắt và số phút nhắc họp dùng chung với "Cài đặt thông báo" ở Danh bạ Zalo: sửa một nơi, nơi kia đổi theo. Nhắc việc quá hạn gửi người nhận việc và người giao việc. Báo thiếu số giữ như cũ.',
        'Lưu cài đặt không gửi tin nào. Bản demo không gửi Zalo thật, chỉ ghi vào hộp thư demo.',
        'Ai nhận gì chỉ theo gói từng người ở thẻ "Gói báo cáo từng người" (anh Vũ 09/12/2026). Lịch bên trên là các mốc chung và công tắc tắt cả hệ thống; giờ mới thêm vào lịch không tự vào gói của ai.',
        'Người đã nghỉ (11/12/2026): người có mọi tài khoản Pancake đã khoá tự ra khỏi danh sách theo người của báo cáo team (đếm "Người có đơn", "Cần kèm (0 đơn)", xếp hạng, cảnh báo tỉ lệ chốt). Người trong danh sách "Không báo cáo" cũng vậy. Doanh số, đơn của team giữ nguyên. Chỉ chủ hệ thống sửa danh sách; mỗi lần sửa ghi nhật ký.',
      ]} />
    </section>
  );
}
