'use client';
import { useEffect, useState, type SyntheticEvent } from 'react';
import { UsersRound, UserRound, Link2 } from 'lucide-react';
import { NativeSelect } from '@/components/ui/native-select';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Th, PageHeader, MiniStat, ChartCard, TableWrap, Avatar, StatusChip, SegmentedControl, SkeletonTable, toast, timeOnly, ErrorBox } from './ui-kit';
import { ConfirmRemove, ConfirmWork, hours } from './giao-viec-ui';
import { Input } from '@/components/ui/input';
import { DEFAULT_ZALO_SETTINGS, type Contact } from '@/lib/zalo/zalo-work';
import { workApi, WorkMessage } from './giao-viec-view';
import { PageHeadMoi } from './trang-moi';
type Directory = { contacts: Contact[]; settings: typeof DEFAULT_ZALO_SETTINGS; owner: boolean; demo: boolean; hasToken: boolean; bosses: string[]; users: { id: string; name: string; role: string }[]; outbox: { to: string; name: string; text: string; at: string }[] };
type Team = { id: string; name: string; dept: string; members: string[] };
type MemberTeam = { id: string; members: { posUserId: string; name: string }[] };
export function GiaoViecZaloView({ uiMoi = false }: { /** Cờ THP_UI_MOI: bật thì bố cục kiểu mới, tắt thì y như cũ. */ uiMoi?: boolean } = {}) {
  const [data, setData] = useState<Directory | null>(null), [settings, setSettings] = useState(DEFAULT_ZALO_SETTINGS), [bosses, setBosses] = useState<string[]>([]);
  const [teams, setTeams] = useState<Team[]>([]), [memberTeams, setMemberTeams] = useState<MemberTeam[]>([]), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<'leader' | 'staff' | 'ngoai'>('leader'), [note, setNote] = useState(''), [name, setName] = useState(''), [team, setTeam] = useState(''), [leader, setLeader] = useState(''), [sellers, setSellers] = useState<string[]>([]);
  const [as, setAs] = useState(''), [text, setText] = useState(''), [pair, setPair] = useState(''), [pairName, setPairName] = useState(''), [editId, setEditId] = useState('');
  const [show, setShow] = useState(false), [stopId, setStopId] = useState(''), [loadError, setLoadError] = useState(''), [removeId, setRemoveId] = useState(''), [typed, setTyped] = useState('');
  const load = async () => { const d = await workApi<Directory>('/api/giao-viec/zalo'); setData(d); setSettings(d.settings); setBosses(d.bosses ?? []); };
  useEffect(() => { void workApi<Directory>('/api/giao-viec/zalo').then(d => { setData(d); setSettings(d.settings); setBosses(d.bosses ?? []); }).catch(e => setLoadError(e.message)); void workApi<{ teams: Team[] }>('/api/teams?list=1').then(d => setTeams(d.teams.filter(t => ['sale', 'cskh'].includes(t.dept)))).catch(e => setMessage(e.message)); void Promise.all(['sale', 'cskh'].map(dept => workApi<{ teams: MemberTeam[] }>(`/api/teams?team=${dept}`))).then(rows => setMemberTeams(rows.flatMap(r => r.teams))).catch(e => setMessage(e.message)); }, []);
  const run = async (action: () => Promise<void>) => { if (busy) return; setBusy(true); try { await action(); await load(); } catch (e) { setMessage((e as Error).message); } finally { setBusy(false); } };
  const add = (e: SyntheticEvent<HTMLFormElement>) => { e.preventDefault(); void run(async () => { const t = teams.find(t => t.id === team); await workApi('/api/giao-viec/zalo', editId ? 'PATCH' : 'POST', kind === 'ngoai' ? { id: editId || undefined, kind, name, team_name: note } : { id: editId || undefined, kind, name, team_id: t?.id, team_name: t?.name, dept: t?.dept, leader_id: kind === 'staff' ? leader : null, pos_seller_ids: JSON.stringify(sellers) }); setName(''); setEditId(''); setSellers([]); setShow(false); setMessage('Đã lưu danh bạ.'); }); };
  const leaderTeam = data?.contacts.find(c => c.id === leader)?.team_id;
  if (!data) return <>{loadError ? <ErrorBox error={loadError} /> : <SkeletonTable />}<WorkMessage text={message} /></>;
  const contacts = data.contacts.filter(c => c.kind !== 'boss');
  const leaders = contacts.filter(c => c.kind === 'leader');
  const ordered = leaders.flatMap(l => [l, ...contacts.filter(c => c.kind === 'staff' && c.leader_id === l.id)]);
  ordered.push(...contacts.filter(c => c.kind === 'staff' && !leaders.some(l => l.id === c.leader_id)));
  // Người nhận ngoài (10/12/2026): chỉ nhận báo cáo, cuối danh sách; API chỉ trả cho chủ hệ thống.
  ordered.push(...contacts.filter(c => c.kind === 'ngoai'));
  // [khối chung] Các khối dùng chung cho bố cục cũ và bố cục kiểu mới (cờ THP_UI_MOI): cùng JSX, chỉ chỗ đặt khác nhau.
  // fold: chỉ bố cục mới truyền (thu gọn thẻ); bố cục cũ không truyền nên thẻ y như trước.
  const addBtn = () => (
    <button className="btn primary" onClick={() => { setEditId(''); setKind('leader'); setNote(''); setName(''); setTeam(''); setLeader(''); setSellers([]); setShow(true); }}>+ Thêm người</button>
  );
  const statsEl = () => (
    <div className="grid gap-3 sm:grid-cols-3">{(['leader', 'staff'] as const).map(k => <MiniStat key={k} icon={k === 'leader' ? UsersRound : UserRound} label={k === 'leader' ? 'Leader' : 'Nhân viên'} value={String(contacts.filter(c => c.active && c.kind === k).length)} note={`${contacts.filter(c => c.active && c.kind === k && c.chat_id).length} đã nối Zalo`} />)}<MiniStat icon={Link2} tone="orange" label="Chưa nối Zalo" note="Leader và nhân viên đang hoạt động" value={String(contacts.filter(c => c.active && !c.chat_id).length)} /></div>
  );
  const teamCard = () => (
    <ChartCard title="Theo team"><TableWrap><table className="tbl"><thead><tr><Th>Người nhận việc</Th><Th>Zalo</Th><Th>Thao tác</Th></tr></thead><tbody>{ordered.map(c => <tr key={c.id}><td className={c.kind === 'staff' ? 'pl-8' : ''}><div className="flex items-center gap-2"><Avatar size="sm" name={c.name} /><span className={c.kind === 'leader' ? 'font-semibold' : ''}>{c.name}<small className="block font-normal text-ink-3">{c.team_name}</small></span>{c.kind === 'leader' && <StatusChip tone="blue">{c.dept === 'sale' ? 'Sale' : 'CSKH'}</StatusChip>}{c.kind === 'ngoai' && <StatusChip tone="purple">Chỉ nhận báo cáo</StatusChip>}</div></td><td><StatusChip tone={!c.active ? 'gray' : c.chat_id ? 'green' : 'orange'}>{!c.active ? 'Ngừng' : c.chat_id ? 'Đã nối' : 'Chưa nối'}</StatusChip></td><td><div className="flex flex-wrap gap-2"><button className="btn sm" disabled={busy || !c.active} onClick={() => void run(async () => { const r = await workApi<{ code: string }>('/api/giao-viec/zalo', 'POST', { action: 'pair', contactId: c.id }); setPair(r.code); setPairName(c.id); })}>Mã nối</button><button className="btn sm" disabled={busy} onClick={() => { setEditId(c.id); setKind(c.kind as 'leader' | 'staff' | 'ngoai'); setNote(c.kind === 'ngoai' ? c.team_name : ''); setName(c.name); setTeam(c.team_id ?? ''); setLeader(c.leader_id ?? ''); setSellers(JSON.parse(c.pos_seller_ids) as string[]); setShow(true); }}>Sửa</button>{!!c.active && <button className="btn sm text-red-600" disabled={busy} onClick={() => setStopId(c.id)}>Ngừng</button>}{!c.active && data.owner && <button className="btn sm text-red-600" disabled={busy} onClick={() => { setTyped(''); setRemoveId(c.id); }}>Xoá hẳn</button>}</div>{pair && pairName === c.id && <output className="mt-2 block rounded-lg bg-primary/10 p-3"><strong className="num text-2xl">{pair}</strong><p className="text-xs text-ink-3">Nhắn mã cho bot · hết hạn sau 24 giờ</p><button className="btn sm" onClick={() => void navigator.clipboard.writeText(pair).then(() => toast('Đã chép mã nối.')).catch(() => setMessage('Không chép được mã nối.'))}>Chép</button></output>}</td></tr>)}</tbody></table></TableWrap></ChartCard>
  );
  const settingsCard = (fold?: { storageKey: string; summary?: string }) => (
    <ChartCard collapse={fold} title="Cài đặt thông báo"><form className="space-y-3" onSubmit={e => { e.preventDefault(); void run(async () => { await workApi('/api/giao-viec/zalo', 'PUT', settings); setMessage('Đã lưu cài đặt.'); }); }}>{(['morningBrief', 'slotReports', 'alertTrial'] as const).map(k => <label className="flex items-center gap-2" key={k}><Switch checked={settings[k] !== false} onCheckedChange={checked => setSettings({ ...settings, [k]: checked })} />{k === 'morningBrief' ? 'Bản tin 8h' : k === 'slotReports' ? 'Tổng hợp doanh số 12h/17h/22h' : 'Chạy thử cảnh báo tỷ lệ chốt: chỉ gửi người nhận tin thử, ghi [Thử]'}</label>)}{settings.alertTrial !== false && <fieldset className="space-y-1 rounded-lg border border-line p-2"><legend className="px-1 text-sm">Người nhận tin thử</legend>{(data.users ?? []).filter(u => u.role === 'owner').map(u => <label className="flex items-center gap-2 text-sm" key={u.id}><Checkbox checked={(settings.alertTrialUsers ?? []).includes(u.id)} onCheckedChange={checked => setSettings({ ...settings, alertTrialUsers: checked ? [...(settings.alertTrialUsers ?? []), u.id] : (settings.alertTrialUsers ?? []).filter(x => x !== u.id) })} />{u.name}</label>)}<p className="text-xs text-ink-3">{(settings.alertTrialUsers ?? []).length ? 'Chỉ người đã chọn nhận tin thử (cần đã gắn Zalo).' : 'Chưa chọn ai: tin thử không gửi cho ai.'}</p></fieldset>}<label htmlFor="giao-viec-zalo-view-2" className="block">Báo thiếu số sau (phút)<Input id="giao-viec-zalo-view-2" type="number" min={15} max={1440} value={settings.idleMinutes} onChange={e => setSettings({ ...settings, idleMinutes: Number(e.target.value) })} /></label><p className="text-sm">Khung giờ báo thiếu số và cảnh báo tỷ lệ chốt</p><div className="grid grid-cols-2 gap-2"><label htmlFor="giao-viec-zalo-view-3" className="block">Từ<NativeSelect id="giao-viec-zalo-view-3" value={settings.idleFrom} onChange={e => setSettings({ ...settings, idleFrom: e.target.value })}>{hours(0, 23.5, 30).map(h => <option key={h}>{h}</option>)}</NativeSelect></label><label htmlFor="giao-viec-zalo-view-4" className="block">Đến<NativeSelect id="giao-viec-zalo-view-4" value={settings.idleTo} onChange={e => setSettings({ ...settings, idleTo: e.target.value })}>{hours(0, 23.5, 30).map(h => <option key={h}>{h}</option>)}</NativeSelect></label></div><label htmlFor="giao-viec-zalo-view-5" className="block">Nhắc trước họp (phút)<Input id="giao-viec-zalo-view-5" type="number" min={1} max={1440} value={settings.remindBeforeMeetingMin} onChange={e => setSettings({ ...settings, remindBeforeMeetingMin: Number(e.target.value) })} /></label><button className="btn primary sm" type="submit" disabled={busy}>Lưu cài đặt</button></form></ChartCard>
  );
  const ownerCard = (data: Directory, fold?: { storageKey: string; summary?: string }) => (
    <ChartCard collapse={fold} title="Người được giao việc"><div className="space-y-3">{data.users.map(u => <label key={u.id} className="flex items-center gap-2"><Checkbox checked={u.role === 'owner' || bosses.includes(u.id)} disabled={u.role === 'owner'} onCheckedChange={checked => setBosses(checked ? [...bosses, u.id] : bosses.filter(id => id !== u.id))} />{u.name}</label>)}<button className="btn sm" disabled={busy} onClick={() => void run(async () => { await workApi('/api/giao-viec/zalo', 'PUT', { bosses }); setMessage('Đã lưu người được giao việc.'); })}>Lưu</button><StatusChip tone={data.hasToken ? 'green' : 'orange'}>{data.hasToken ? 'Đã có mã bot' : 'Chưa có mã bot'}</StatusChip><button className="btn sm" disabled={busy} onClick={() => void run(async () => { const r = await workApi<{ ok?: boolean; skipped?: boolean; steps?: string[] }>('/api/giao-viec/zalo/webhook-setup', 'POST', {}); setMessage((r.ok ? 'Đã bật nhận tin Zalo. Leader nhắn bot, khoảng 1 phút sau bot trả lời.' : r.skipped ? 'Demo hoặc chưa có mã bot: chưa bật nhận tin.' : 'Chưa bật được nhận tin Zalo.') + (r.steps?.length ? ' — ' + r.steps.join(' | ') : '')); })}>Bật nhận tin Zalo</button></div></ChartCard>
  );
  const demoCard = (data: Directory, fold?: { storageKey: string; summary?: string }) => (
    <ChartCard collapse={fold} title="Hộp thư Zalo (demo)"><div className="space-y-3"><div className="max-h-[420px] space-y-3 overflow-y-auto">{[...data.outbox].sort((a, b) => b.at.localeCompare(a.at)).map((m, i) => <article key={`${m.at}-${i}`} className="rounded-lg bg-primary/5 p-3 break-words"><strong>Gửi {m.name}</strong><p className="text-sm">{timeOnly(m.at)}</p><p className="whitespace-pre-wrap">{m.text}</p></article>)}</div><button className="btn sm" disabled={busy} onClick={() => void run(async () => { await workApi('/api/giao-viec/zalo/thu', 'POST', { action: 'tick12' }); setMessage('Đã chạy thử mốc 12h (mỗi ngày một lần).'); })}>Chạy thử mốc 12h</button><form className="space-y-3" onSubmit={e => { e.preventDefault(); void run(async () => { await workApi('/api/giao-viec/zalo/thu', 'POST', { contactId: as, text }); setText(''); setMessage('Đã xử lý tin demo.'); }); }}><label className="block">Thử nhắn như<NativeSelect required className="w-full" value={as} onChange={e => setAs(e.target.value)}><option value="">Chọn người</option>{data.contacts.filter(c => c.active && c.chat_id).map(c => <option key={c.id} value={c.id}>{c.name} · {c.kind === 'leader' ? 'Leader' : c.kind === 'staff' ? 'Nhân viên' : c.kind === 'ngoai' ? 'Chỉ nhận báo cáo' : 'Sếp'}</option>)}</NativeSelect></label><label htmlFor="giao-viec-zalo-view-6" className="block">Tin nhắn<Input id="giao-viec-zalo-view-6" required value={text} onChange={e => setText(e.target.value)} placeholder="nhận việc 12 · không đi họp 5: ốm · giao việc: 1, thử, hạn 31/10" /></label><button className="btn sm" disabled={busy} type="submit">Gửi thử</button></form><button className="btn sm" disabled={busy} onClick={() => void run(load)}>Làm mới</button></div></ChartCard>
  );
  const sheetEl = () => (
    <Sheet open={show} onOpenChange={setShow}><SheetContent className="overflow-y-auto p-4 sm:max-w-lg"><SheetHeader><SheetTitle>{editId ? 'Sửa người' : 'Thêm người'}</SheetTitle></SheetHeader><form id="contact-form" className="space-y-3" onSubmit={add}><p className="text-sm">Vai trò</p><SegmentedControl size="sm" value={kind} onChange={v => { if (!editId) { setKind(v); setSellers([]); } }} options={[{ value: 'leader', label: 'Leader' }, { value: 'staff', label: 'Nhân viên' }, ...(data.owner || kind === 'ngoai' ? [{ value: 'ngoai' as const, label: 'Chỉ nhận báo cáo' }] : [])]} /><label htmlFor="giao-viec-zalo-view-1" className="block">Tên<Input id="giao-viec-zalo-view-1" required maxLength={60} value={name} onChange={e => setName(e.target.value)} /></label>{kind === 'ngoai' ? <><label htmlFor="giao-viec-zalo-view-7" className="block">Ghi chú ngắn<Input id="giao-viec-zalo-view-7" maxLength={40} value={note} onChange={e => setNote(e.target.value)} placeholder="Ví dụ: Kế toán" /></label><p className="rounded-lg bg-surface-2 p-2 text-xs text-ink-3">Người ngoài web: không team, không tài khoản web, không nhận việc, nhắc việc hay họp. Chỉ nhận báo cáo Zalo theo gói tick ở Cài đặt báo cáo (nhóm Ngoài web). Nhắn lệnh cho bot sẽ được trả lời &quot;Bạn chỉ được nhận báo cáo&quot;.</p></> : kind === 'leader' ? <label className="block">Team<NativeSelect required className="w-full" value={team} onChange={e => setTeam(e.target.value)}><option value="">Chọn team Sale/CSKH</option>{teams.map(t => <option key={t.id} value={t.id}>{t.name} · {t.dept.toUpperCase()}</option>)}</NativeSelect></label> : <><label className="block">Leader<NativeSelect required className="w-full" value={leader} onChange={e => { setLeader(e.target.value); setSellers([]); }}><option value="">Chọn leader</option>{data.contacts.filter(c => c.kind === 'leader' && c.active).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect></label><p>Người bán POS tương ứng (báo thiếu số)</p>{memberTeams.find(t => t.id === leaderTeam)?.members.map(m => <label key={m.posUserId} className="flex items-center gap-2"><Checkbox checked={sellers.includes(m.posUserId)} onCheckedChange={checked => setSellers(checked ? [...sellers, m.posUserId] : sellers.filter(id => id !== m.posUserId))} />{m.name}</label>)}</>}<button className="btn primary sm" type="submit" disabled={busy}>Lưu</button>{editId && <button className="btn sm" type="button" onClick={() => { setEditId(''); setName(''); setSellers([]); }}>Bỏ sửa</button>}</form></SheetContent></Sheet>
  );
  const confirmEl = () => (
    <ConfirmWork title="Ngừng hoạt động người này?" open={!!stopId} onClose={() => setStopId('')} busy={busy} onConfirm={() => void run(async () => { await workApi('/api/giao-viec/zalo', 'PATCH', { id: stopId, active: 0 }); setStopId(''); })} />
  );
  const removeEl = () => (
    <ConfirmRemove name={contacts.find(c => c.id === removeId)?.name ?? ''} open={!!removeId} onClose={() => setRemoveId('')} busy={busy} typed={typed} onType={setTyped} onConfirm={() => void run(async () => { const r = await workApi<{ name: string; cancelledTasks: number }>('/api/giao-viec/zalo', 'DELETE', { id: removeId, confirmName: typed }); setRemoveId(''); toast(`Đã xoá hẳn ${r.name}${r.cancelledTasks ? `, huỷ ${r.cancelledTasks} việc chưa xong` : ''}.`); })} />
  );
  // [hết khối chung]

  // ===== Bố cục kiểu mới (cờ THP_UI_MOI; plan "giao diện mới cả trang trong" 27/11/2026). Cờ tắt thì nhánh này không chạy. =====
  // Trang cài đặt: đầu trang (PageHeadMoi: + Thêm người) → 3 ô đếm → khối chính Theo team (danh bạ) → khối phụ thu gọn:
  // Cài đặt thông báo, Người được giao việc (chủ hệ thống), Hộp thư Zalo (demo). Sửa / thêm người vẫn mở khung giữa màn như cũ.
  if (uiMoi) {
    const k = (s: string) => `ui-moi:giao-viec-zalo:${s}`;
    return <section className="min-w-0 space-y-4">
      <PageHeadMoi title="Danh bạ Zalo" scope="Leader và nhân viên nhận việc qua Zalo · cài đặt tin báo sáng và báo theo mốc giờ" right={addBtn()} />
      <WorkMessage text={message} />
      {statsEl()}
      {teamCard()}
      <div className="grid min-w-0 gap-3">
        {settingsCard({ storageKey: k('settings') })}
        {data.owner && ownerCard(data, { storageKey: k('bosses') })}
        {data.demo && demoCard(data, { storageKey: k('outbox') })}
      </div>
      {sheetEl()}
      {confirmEl()}
      {removeEl()}
    </section>;
  }

  return <section className="min-w-0 space-y-4"><PageHeader title="Danh bạ Zalo" eyebrow="Leader và nhân viên nhận việc qua Zalo" actions={addBtn()} /><WorkMessage text={message} />
    {statsEl()}
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">{teamCard()}<div className="min-w-0 space-y-4">
    {settingsCard()}
    {data.owner && ownerCard(data)}
    {data.demo && demoCard(data)}
    </div></div>
    {sheetEl()}
    {confirmEl()}
    {removeEl()}
  </section>;
}
