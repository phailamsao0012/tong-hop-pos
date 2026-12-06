'use client';

// Ai nhận báo cáo nào (anh Vũ 04/12/2026: "chọn người nào nhận được báo cáo nào nhé"). Bảng tick trong Giao việc → Cài đặt báo cáo:
// hàng = sếp và leader đã nối Zalo, cột = 6 loại tin. Ô chưa chỉnh hiện theo mặc định cũ (lib/zalo/report-recipients.ts).
// Chỉ chủ hệ thống lưu được; người khác chỉ xem. Lưu không gửi tin nào.
import { useEffect, useState } from 'react';
import { Save, UsersRound } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { RECIPIENT_KINDS, RECIPIENT_LABELS, receives, type RecipientKind, type RecipientMap } from '@/lib/zalo/report-recipients';
import { Avatar, ChartCard, EmptyState, ErrorBox, SkeletonTable, StatusChip, TableWrap, Th, toast } from './ui-kit';
import { workApi } from './giao-viec-view';

type Person = { id: string; name: string; kind: 'boss' | 'leader'; team: string; director: boolean };
type Data = { people: Person[]; recipients: RecipientMap; owner: boolean };

export function GiaoViecNguoiNhan() {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState('');
  const [map, setMap] = useState<RecipientMap>({}), [busy, setBusy] = useState(false);
  useEffect(() => {
    void workApi<Data>('/api/giao-viec/nguoi-nhan').then((d) => { setData(d); setMap(d.recipients); }).catch((e: Error) => setError(e.message));
  }, []);
  if (!data) return error ? <ErrorBox error={error} /> : <SkeletonTable rows={4} />;

  const people = [...data.people].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, 'vi') : a.kind === 'boss' ? -1 : 1));
  const set = (p: Person, k: RecipientKind, on: boolean) => setMap((m) => ({ ...m, [p.id]: { ...m[p.id], [k]: on } }));
  const changed = JSON.stringify(map) !== JSON.stringify(data.recipients);
  const save = async () => {
    setBusy(true);
    try {
      const saved = await workApi<{ recipients: RecipientMap }>('/api/giao-viec/nguoi-nhan', 'PUT', { recipients: map });
      setMap(saved.recipients); setData({ ...data, recipients: saved.recipients });
      toast('Đã lưu người nhận. Lượt gửi kế tiếp dùng cài đặt mới.');
    } catch (e) { toast((e as Error).message, { kind: 'error' }); } finally { setBusy(false); }
  };

  return (
    <ChartCard icon={UsersRound} title="Ai nhận báo cáo nào" subtitle={data.owner ? 'Tick để chọn người nhận từng loại tin' : 'Chỉ chủ hệ thống sửa được, anh/chị đang xem'}>
      {!people.length ? <EmptyState text="Chưa có sếp hay leader nào nối Zalo" /> : (
        <div className="space-y-3">
          <TableWrap>
            <table className="tbl w-full">
              <thead>
                <tr>
                  <Th>Người nhận</Th>
                  {RECIPIENT_KINDS.map((k) => <Th key={k} className="text-center">{RECIPIENT_LABELS[k]}</Th>)}
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="flex items-center gap-2">
                        <Avatar size="sm" name={p.name} />
                        <span className="min-w-0">
                          <span className="break-words">{p.name}</span>
                          <small className="flex flex-wrap items-center gap-1 text-ink-3">
                            <StatusChip tone={p.kind === 'boss' ? 'green' : 'gray'}>{p.kind === 'boss' ? (p.director ? 'Sếp · Giám đốc' : 'Sếp') : 'Leader'}</StatusChip>
                            {p.kind === 'leader' && p.team ? p.team : null}
                          </small>
                        </span>
                      </div>
                    </td>
                    {RECIPIENT_KINDS.map((k) => {
                      const id = `nn-${p.id}-${k}`;
                      return (
                        <td key={k} className="text-center">
                          <label htmlFor={id} className="tap inline-flex cursor-pointer items-center justify-center p-1">
                            <span className="sr-only">{`${p.name}: ${RECIPIENT_LABELS[k]}`}</span>
                            <Checkbox id={id} disabled={!data.owner || busy} checked={receives(map, p, k, p.director)} onCheckedChange={(v) => set(p, k, v === true)} />
                          </label>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          {data.owner && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn primary" disabled={busy || !changed} onClick={() => void save()}><Save size={14} />{busy ? 'Đang lưu…' : 'Lưu người nhận'}</button>
              <button type="button" className="btn" disabled={busy} onClick={() => setMap({})}>Về mặc định</button>
            </div>
          )}
          <p className="text-xs text-ink-3">
            Mặc định: leader nhận báo cáo sáng và báo cáo ca của team mình; sếp nhận ảnh báo cáo sếp theo giờ và ảnh hôm qua; sếp có tài khoản Giám đốc nhận
            thêm báo cáo sáng, báo cáo ca của từng team; ai cũng nhận nhắc việc quá hạn và nhắc họp. Giờ gửi chỉnh ở các thẻ bên trên. Nhân viên chưa có trong bảng, vẫn nhận nhắc việc, nhắc họp như cũ.
          </p>
        </div>
      )}
    </ChartCard>
  );
}
