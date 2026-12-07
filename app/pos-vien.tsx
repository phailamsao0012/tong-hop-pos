'use client';

// Hàng viên POS bấm thẳng (mỗi POS một viên, bấm 1 lần bật/tắt, có "Tất cả").
// Dùng chung cho PosChips trong trang (overview-view) và hàng "Đang xem" trên máy tính (anh Vũ 07/12/2026:
// "các pos cho về như cũ đi cho dễ bấm", bỏ menu thả "7 POS").
import type React from 'react';
import { isUnconnectedNewPos } from '@/lib/shared/report-model';
import { posIcon } from '@/lib/shared/pos-icons';
import { scopedPos, useScope } from './access-store';
import { Tooltip, dt, posVar } from './ui-kit';

export type PosInfo = { id: string; name: string; status: string; syncedAt: string | null; backfillDone: boolean; backfillMonth: string | null; lastError: string | null };

export function PosVien({ posIds, onChange, info, wrap = false, label = 'POS:' }: {
  posIds: string[];
  onChange: (v: string[]) => void;
  /** Trạng thái kết nối từng POS (trang có số liệu POS), hiện trong tooltip. */ info?: PosInfo[];
  /** Nhiều POS thì xuống dòng (hàng Đang xem trên máy tính); mặc định một dòng, màn hẹp vuốt ngang. */ wrap?: boolean;
  label?: string;
}) {
  const visible = scopedPos(useScope());
  if (visible.length <= 1) return null;
  return (
    // Một dòng duy nhất (anh Vũ 21/10/2026 "đừng chia 2 dòng"): màn hẹp thì vuốt ngang.
    // 8 POS (01/12/2026): khung hẹp hơn 90rem thì nút hiện tên ngắn (lib/shared/pos-icons.ts), tên đủ khi rê chuột và cho trình đọc màn hình (.poschips trong globals.css).
    <div className="poschips flex w-full min-w-0 flex-col gap-1">
      <div className={`posrow flex min-w-0 items-center ${wrap ? 'flex-wrap' : 'flex-nowrap overflow-x-auto'}`}>
        <span className="shrink-0 text-[12.5px] font-semibold text-ink-2">{label}</span>
        {visible.map((p) => {
          const on = posIds.includes(p.id);
          const i = info?.find((x) => x.id === p.id);
          // Trạng thái kết nối / đồng bộ / lịch sử hiện trong tooltip (rê chuột, focus, chạm) thay vì title chỉ hiện khi rê chuột.
          const tip = i ? (
            <>
              <b>{p.name}</b>
              <span className="r"><span>Trạng thái</span><span>{i.lastError ? 'Lỗi đồng bộ' : i.status === 'connected' ? 'Đã kết nối' : isUnconnectedNewPos(p.id, i.syncedAt) ? 'Chưa kết nối' : i.status}</span></span>
              <span className="r"><span>Đồng bộ</span><span className="num">{dt(i.syncedAt, true)}</span></span>
              <span className="r"><span>Lịch sử</span><span>{i.backfillDone ? 'Đã lấy đủ' : i.backfillMonth ? `đang lấy tháng ${i.backfillMonth.slice(5)}/${i.backfillMonth.slice(0, 4)}` : 'chưa lấy'}</span></span>
              {i.lastError && <span className="how block whitespace-normal">Lỗi: {i.lastError}</span>}
            </>
          ) : <b>{p.name}</b>;
          return (
            <Tooltip key={p.id} content={tip}>
              <button type="button" aria-pressed={on}
                onClick={() => onChange(on ? (posIds.length > 1 ? posIds.filter((id) => id !== p.id) : posIds) : [...posIds, p.id])}
                className={`poschip ${on ? '' : 'is-off'}`} style={{ '--c': posVar(p.id) } as React.CSSProperties}>
                <span className="pdot" aria-hidden="true" />
                <span className="pn-f">{p.name}</span><span className="pn-s" aria-hidden="true">{posIcon(p.id)?.short ?? p.name}</span>
                {i?.lastError ? <span className="rounded-full bg-bad-bg px-1.5 text-[10.5px] font-bold text-bad">lỗi</span> : i && !i.backfillDone && on && !isUnconnectedNewPos(p.id, i.syncedAt) ? <span className="pc-wait rounded-full bg-warn-bg px-1.5 text-[10.5px] font-bold text-warn" title="Đang lấy lịch sử cũ">…</span> : null}
                <span className="ck" aria-hidden="true"><svg viewBox="0 0 12 12" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m2.5 6.2 2.3 2.3 4.7-5" /></svg></span>
              </button>
            </Tooltip>
          );
        })}
        <button type="button" className="link shrink-0 text-[12.5px]" onClick={() => onChange(visible.map((p) => p.id))}>Tất cả</button>
        {/* Lựa chọn POS dùng chung mọi trang và nhớ qua lần mở sau (app/pos-store.ts). */}
        {wrap && visible.some((p) => !posIds.includes(p.id)) && <span className="text-[11.5px] text-ink-3">Đang lọc {posIds.filter((id) => visible.some((p) => p.id === id)).length}/{visible.length} POS, giữ nguyên khi sang trang khác</span>}
      </div>
      {!wrap && visible.some((p) => !posIds.includes(p.id)) && <span className="text-[11.5px] text-ink-3">Đang lọc {posIds.filter((id) => visible.some((p) => p.id === id)).length}/{visible.length} POS, giữ nguyên khi sang trang khác</span>}
    </div>
  );
}
