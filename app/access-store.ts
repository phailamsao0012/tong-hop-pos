'use client';

// Phạm vi được xem của tài khoản đang đăng nhập (POS, nhóm) dùng chung cho mọi trang; do Dashboard đặt lúc mở.
import { useSyncExternalStore } from 'react';
import { POS, posTheoThuTu } from '@/lib/shared/report-model';
import type { Team } from '@/lib/teams/team';

type Scope = { posIds: string[] | null; team: Team };
let current: Scope = { posIds: null, team: 'all' };
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export function setScope(scope: Scope) { current = scope; for (const l of listeners) l(); }
export function useScope(): Scope { return useSyncExternalStore(subscribe, () => current, () => current); }
/** POS người này được xem, theo thứ tự chỗ chọn POS (POS_THU_TU, anh Vũ 07/12/2026). */
export const scopedPos = (scope: Scope) => posTheoThuTu(scope.posIds ? POS.filter((p) => scope.posIds!.includes(p.id)) : POS);
