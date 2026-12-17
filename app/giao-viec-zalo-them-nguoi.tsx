'use client';
// Thêm người vào Danh bạ Zalo, phần "Người trong POS" (anh Vũ 17/12/2026, plan chung E6):
// gõ từng chữ là hiện gợi ý người còn làm việc; người đã có trong danh bạ thì mở Sửa, không thêm trùng.
import { useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Avatar, StatusChip, type Tone } from './ui-kit';
import {
  contactOfGoiY,
  foldVi,
  matchGoiY,
  type GoiYNguoi,
} from '@/lib/zalo/goi-y-nguoi';
import type { Contact } from '@/lib/zalo/zalo-work';

const DEPT: Record<string, { label: string; tone: Tone }> = {
  sale: { label: 'Sale', tone: 'blue' },
  cskh: { label: 'CSKH', tone: 'teal' },
  mkt: { label: 'MKT', tone: 'orange' },
};

/** Tô đậm đoạn khớp chữ gõ (so không dấu, giữ nguyên chữ có dấu khi hiện). */
function Highlight({
  text,
  query,
}: {
  text: string;
  query: string;
}): ReactNode {
  const q = foldVi(query);
  // Tên tiếng Việt dựng sẵn (NFC): mỗi chữ có dấu là 1 ký tự, bỏ dấu từng ký tự thì vị trí vẫn trùng.
  const chars = Array.from(text.normalize('NFC'));
  const folded = chars.map((ch) => foldVi(ch) || ' ').join('');
  // Ưu tiên tô đầu một từ (gõ "n" thì tô chữ N của Ngọc, không tô n giữa Dương).
  const start = folded.startsWith(q) ? 0 : folded.indexOf(' ' + q);
  const at = !q
    ? -1
    : start >= 0
      ? start === 0
        ? 0
        : start + 1
      : folded.indexOf(q);
  if (at < 0) return text;
  return (
    <>
      {chars.slice(0, at).join('')}
      <mark className="rounded bg-primary/15 px-0.5 font-semibold text-ink">
        {chars.slice(at, at + q.length).join('')}
      </mark>
      {chars.slice(at + q.length).join('')}
    </>
  );
}

export function ThemNguoiPos({
  list,
  contacts,
  onPick,
  onExisting,
}: {
  list: GoiYNguoi[] | null;
  contacts: Contact[];
  onPick: (g: GoiYNguoi) => void;
  onExisting: (c: Contact) => void;
}) {
  const [q, setQ] = useState('');
  const found = list ? matchGoiY(list, q) : [];
  const choose = (g: GoiYNguoi) => {
    const c = contactOfGoiY(g, contacts);
    if (c) onExisting(c);
    else onPick(g);
  };
  return (
    <div className="space-y-2">
      <label htmlFor="them-nguoi-tim" className="block text-sm">
        Tìm người trong POS
        <span className="relative mt-1 block">
          <Search
            size={15}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3"
          />
          <Input
            id="them-nguoi-tim"
            autoComplete="off"
            className="pl-8"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (found[0]) choose(found[0]);
              }
            }}
            placeholder="Gõ tên hoặc mã nhân viên, ví dụ: ng, NV01"
          />
        </span>
      </label>
      {list === null ? (
        <p className="text-xs text-ink-3">Đang tải danh sách nhân sự…</p>
      ) : !q.trim() ? (
        <p className="text-xs text-ink-3">
          Gõ 1 chữ là hiện gợi ý. Chỉ hiện người còn làm việc ({list.length}{' '}
          người).
        </p>
      ) : !found.length ? (
        <p className="rounded-lg bg-surface-2 p-2 text-xs text-ink-3">
          Không thấy ai khớp &quot;{q}&quot;. Người không có trong POS thì chọn
          &quot;Người ngoài web&quot;.
        </p>
      ) : (
        <ul
          aria-label="Gợi ý người trong POS"
          className="divide-y divide-line overflow-hidden rounded-lg border border-line"
        >
          {found.map((g, i) => {
            const had = contactOfGoiY(g, contacts);
            const d = DEPT[g.dept];
            return (
              <li key={g.key}>
                <button
                  type="button"
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-primary/5 ${i === 0 ? 'bg-primary/5' : ''}`}
                  onClick={() => choose(g)}
                >
                  <Avatar size="sm" name={g.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">
                      <Highlight text={g.name} query={q} />
                    </span>
                    <small className="block truncate text-ink-3">
                      {[
                        g.code ? (
                          <Highlight key="c" text={g.code} query={q} />
                        ) : null,
                      ].filter(Boolean)}
                      {g.code ? ' · ' : ''}
                      {[g.posNames.join(', '), g.unit]
                        .filter(Boolean)
                        .join(' · ') || 'Chưa có team'}
                    </small>
                  </span>
                  {d && <StatusChip tone={d.tone}>{d.label}</StatusChip>}
                  {had && <StatusChip tone="gray">Đã có · Sửa</StatusChip>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
