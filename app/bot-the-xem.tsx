// Vẽ thẻ báo cáo (lib/chat/the-bao-cao.ts) trên web để xem trước tin của một bot, cùng bố cục với thẻ trong app.
import { AlertTriangle } from 'lucide-react';
import type { BaoCao, BaoCaoMuc, Sac } from '@/lib/chat/the-bao-cao';

const mauSac = (s?: Sac) => (s === 'xau' ? 'text-bad' : s === 'tot' ? 'text-good' : 'text-ink-3');
/** Dòng hiện sẵn của một bảng trong khung xem trước. */
const HIEN = 4;

function Muc({ m }: { m: BaoCaoMuc }) {
  if (m.kieu === 'o') return (
    <div className="grid grid-cols-2 gap-1.5">
      {m.o.map((o, i) => (
        <div key={o.nhan} className={`min-w-0 rounded-lg bg-surface-2 px-2.5 py-2 ${i === 0 && m.o.length % 2 ? 'col-span-2' : ''}`}>
          <p className="m-0 truncate text-[11px] text-ink-3">{o.nhan}</p>
          <p className="m-0 flex flex-wrap items-baseline gap-x-1.5"><b className={`text-[15px] tabular-nums ${o.do ? 'text-bad' : 'text-ink'}`}>{o.so}</b>{o.lech && <span className={`text-[11px] font-semibold ${mauSac(o.sac)}`}>{o.lech}</span>}</p>
          {o.phu && <p className="m-0 line-clamp-2 text-[11px] leading-snug text-ink-3">{o.phu}</p>}
        </div>
      ))}
    </div>
  );
  if (m.kieu === 'chu-y') return (
    <div className="rounded-lg bg-warn-bg px-2.5 py-2">
      <p className="m-0 mb-1 flex items-center gap-1 text-[12px] font-semibold text-warn"><AlertTriangle size={13} />{m.ten}</p>
      <ul className="m-0 list-none space-y-1 p-0 text-[12px] leading-snug text-ink">{m.dong.slice(0, HIEN).map((d) => <li key={d.t}>{d.t}</li>)}</ul>
      {m.dong.length > HIEN && <p className="m-0 mt-1 text-[11px] text-ink-3">và {m.dong.length - HIEN} dòng nữa</p>}
    </div>
  );
  return (
    <div>
      <p className="m-0 text-[12px] font-semibold text-ink">{m.ten}</p>
      <ul className="m-0 list-none divide-y divide-line p-0">
        {m.dong.slice(0, HIEN).map((d) => (
          <li key={d.ten + (d.phu ?? '')} className="flex items-start justify-between gap-2 py-1.5">
            <span className="min-w-0"><span className="block truncate text-[12.5px] text-ink">{d.ten}</span>{d.phu && <span className="block text-[11px] leading-snug text-ink-3">{d.phu}</span>}</span>
            <span className="shrink-0 text-right">
              {d.so && <b className="block text-[12.5px] tabular-nums text-ink">{d.so}</b>}
              {d.lech && <span className={`block text-[11px] font-semibold ${mauSac(d.sac)}`}>{d.lech}</span>}
              {d.chip && <span className={`text-[11px] font-semibold ${d.chip.xau ? 'text-bad' : 'text-ink-3'}`}>{d.chip.t}</span>}
            </span>
          </li>
        ))}
      </ul>
      {m.dong.length > HIEN && <p className="m-0 pt-1 text-[11px] font-semibold text-primary">Xem hết {m.dong.length} dòng</p>}
    </div>
  );
}

export function BotTheXem({ b }: { b: BaoCao }) {
  return (
    <article className="overflow-hidden rounded-2xl rounded-tl-md border border-line bg-surface shadow-[0_6px_18px_-14px_rgba(12,34,25,.5)]">
      <header className="px-3 pt-2.5 pb-1"><h4 className="m-0 text-[14px] font-bold text-ink">{b.tieuDe}</h4><p className="m-0 text-[11.5px] text-ink-3">{b.phu}</p></header>
      <div className="space-y-3 px-3 pt-1 pb-3">{b.muc.map((m) => <Muc key={m.id} m={m} />)}</div>
      <footer className="flex border-t border-line text-center text-[12.5px] font-semibold text-primary">{b.nut.slice(0, 2).map((n, i) => <span key={n.ten} className={`min-w-0 flex-1 truncate px-2 py-2 ${i ? 'border-l border-line' : ''}`}>{n.ten}</span>)}</footer>
    </article>
  );
}
