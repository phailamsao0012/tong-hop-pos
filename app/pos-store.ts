'use client';

// POS đang chọn, dùng chung cho mọi trang và nhớ qua lần mở sau (yêu cầu 29/09/2026: chọn POS nào thì sang trang khác vẫn giữ,
// khỏi phải bỏ chọn lại từng trang). Lưu trong trình duyệt (localStorage); máy chủ vẫn lọc theo phạm vi POS của tài khoản.
import { useMemo, useSyncExternalStore } from 'react';
import { useApi } from './use-api';
import { POS } from '@/lib/shared/report-model';
import { posStaffFilter, staffInPos } from '@/lib/teams/pos-staff';
import { restoreSavedPos, savedPosValue } from '@/lib/shared/pos-saved';

// Khoá mới từ 01/12/2026 (8 POS): lưu 'all' khi chọn đủ. Khoá cũ chỉ đọc một lần khi chưa có khoá mới (lib/shared/pos-saved.ts).
const KEY = 'thp.posIds.v2';
const OLD_KEY = 'thp.posIds';
const ALL: string[] = POS.map((p) => p.id);
const valid = new Set(ALL);
let current: string[] = ALL;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try {
    // 'all' = mọi POS (kể cả POS thêm về sau); khoá cũ lưu đủ 6 POS của bản trước 01/12/2026 cũng là "Tất cả".
    const saved = window.localStorage.getItem(KEY);
    current = saved !== null
      ? restoreSavedPos(JSON.parse(saved) as unknown, ALL)
      : restoreSavedPos(JSON.parse(window.localStorage.getItem(OLD_KEY) ?? 'null') as unknown, ALL, true);
  } catch { /* trình duyệt chặn lưu trữ: dùng mặc định */ }
}
const subscribe = (l: () => void) => { load(); listeners.add(l); return () => { listeners.delete(l); }; };

export function setPosIds(ids: string[]) {
  const next = ids.filter((x) => valid.has(x));
  current = next.length ? ALL.filter((x) => next.includes(x)) : ALL;
  try { window.localStorage.setItem(KEY, JSON.stringify(savedPosValue(current, ALL))); } catch { /* bỏ qua */ }
  for (const l of listeners) l();
}
/** [POS đang chọn, đổi POS] — thay cho useState riêng của từng trang. */
export function usePosIds(): [string[], (ids: string[]) => void] {
  const ids = useSyncExternalStore(subscribe, () => { load(); return current; }, () => ALL);
  return [ids, setPosIds];
}

/** Danh sách nhân viên chỉ còn người có tài khoản trên POS đang chọn (anh Vũ 31/10/2026). */
export function useStaffInPos<T extends { posIds?: string[] | null }>(list: T[]): T[] {
  const [ids] = usePosIds();
  return useMemo(() => staffInPos(list, ids, ALL), [list, ids]);
}

// Danh sách tài khoản POS của mọi người (useApi giữ bộ nhớ đệm chung), để lọc các bảng không có sẵn posIds.
type StaffPos = { id: string; posIds?: string[] };
/** Hàm giữ người thuộc POS đang chọn, dùng ở mọi bảng có người (team, KPI, tăng trưởng…); null = đang chọn đủ POS, không lọc. */
export function usePosStaffFilter(): ((id: string) => boolean) | null {
  const [ids] = usePosIds();
  const list = useApi<StaffPos[]>('/api/employees').data;
  return useMemo(() => list ? posStaffFilter(list, ids, ALL) : null, [list, ids]);
}
/** "POS: …" theo lựa chọn hiện tại, ghi ở dòng đầu file Excel. */
export function locPos(ids: string[] = (load(), current)): string {
  return `POS: ${!ids.length || ids.length >= ALL.length ? 'tất cả' : POS.filter((p) => ids.includes(p.id)).map((p) => p.name).join(', ')}`;
}
