'use client';

// Lịch tính nặng (việc 4, plan 14 việc 09/12/2026; lib/ops/lich-nang.ts): việc AI / việc nặng chạy lúc nào, mất bao lâu, RAM trống, nguồn AI.
import { StatusChip } from './ui-kit';
import { useApi } from './use-api';

type Run = { at: string; ms?: number; freeGb: number | null; status: 'ok' | 'error' | 'cho' | 'bo'; note?: string };
type Info = { rows: { job: string; name: string; when: string; last: Run | null; hen: string | null }[]; peak: string; minFreeGb: number; freeGb: number | null;
  ai: { name: string; model: string } | { name: null; reason: string } };
type SurfaceComponent = React.ComponentType<{ title: string; description?: string; children: React.ReactNode; action?: React.ReactNode }>;

const time = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
const dur = (ms?: number) => ms === undefined ? '—' : ms < 60000 ? `${Math.max(1, Math.round(ms / 1000))} giây` : `${Math.round(ms / 6000) / 10} phút`.replace('.', ',');
const gb = (n: number | null) => n === null ? '—' : `${String(n).replace('.', ',')} GB`;
const TONE = { ok: 'green', error: 'red', cho: 'orange', bo: 'gray' } as const;
const LABEL = { ok: 'Xong', error: 'Lỗi', cho: 'Chờ RAM', bo: 'Tắt' } as const;

export function LichNangPanel({ Surface }: { Surface: SurfaceComponent }) {
  const api = useApi<Info>('/api/ai/lich', { refreshMs: 5 * 60000 });
  const d = api.data;
  return (
    <Surface title="Lịch tính nặng" description={d ? `Việc AI và việc nặng chỉ chạy ngoài giờ cao điểm (${d.peak}) và khi RAM trống từ ${gb(d.minFreeGb)}. RAM trống lúc này: ${gb(d.freeGb)}.` : 'Đang tải…'}>
      {d && (
        <div className="grid gap-2">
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
