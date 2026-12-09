'use client';

// Sổ lượt xem phía trình duyệt (sổ đêm bước 2, anh Vũ 06/12/2026): báo máy chủ lượt mở trang kèm bộ lọc và thời gian tải xong,
// lượt đổi bộ lọc (gom 2 giây), thông số được bấm hoặc nằm trên màn quá 5 giây. Chỉ gửi mã trang, mã thông số, mã kỳ / POS / team.
import { useEffect, useRef } from 'react';
import { apiSend } from './api-fetch';

export type ViewFilters = { period: string; posIds: string[]; team: string; dept: string };
const REPORT_API = /^\/api\/(reports\/|marketing\/|calls(\/|\?|$))/;
const SETTLE_MS = 600;
const OPEN_MAX_WAIT_MS = 60000;
const FILTER_DEBOUNCE_MS = 2000;
const SEEN_MS = 5000;
const METRIC_FLUSH_MS = 3000;

// ---- Đếm báo cáo đang tải (api-fetch gọi) ----
let pending = 0;
let lastEnd = 0;
let lastStart = 0;
const idleWaiters = new Set<() => void>();
export const isReportApi = (url: string) => REPORT_API.test(url);
export function reportStart() { pending++; lastStart = Date.now(); }
export function reportEnd() {
  pending = Math.max(0, pending - 1);
  lastEnd = Date.now();
  if (!pending) for (const w of idleWaiters) w();
}

function post(body: Record<string, unknown>) {
  apiSend('/api/activity', body);
}

/** Mã thông số từ tên thẻ: không dấu, chữ thường, nối gạch ngang (≤ 60 ký tự). */
export function metricCode(label: string): string {
  return label.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

/** Gắn vào dashboard: ghi lượt mở (kèm thời gian tải xong), đổi bộ lọc, thông số bấm / nhìn. enabled=false thì không gửi gì. */
export function useViewLog(view: string, filters: ViewFilters, enabled: boolean) {
  const key = `${filters.period}|${filters.posIds.join(',')}|${filters.team}|${filters.dept}`;
  const filtersRef = useRef(filters);
  const keyRef = useRef(key);
  // Giữ bộ lọc mới nhất cho các lời báo gửi sau (đặt trước các effect dưới để chạy trước).
  useEffect(() => { filtersRef.current = filters; keyRef.current = key; });
  const openedKey = useRef<string | null>(null);

  // Lượt mở: chờ các báo cáo của trang trả về (lặng 0,6 giây), tối đa 60 giây; rời trang trước thì gửi không kèm thời gian.
  useEffect(() => {
    if (!enabled) return;
    const t0 = Date.now();
    let done = false, settle = 0;
    openedKey.current = keyRef.current;
    const send = (ms: number | null) => { if (done) return; done = true; post({ kind: 'open', view, filters: filtersRef.current, ms }); };
    const check = () => {
      window.clearTimeout(settle);
      settle = window.setTimeout(() => { if (!pending) send(lastStart >= t0 ? Math.max(0, lastEnd - t0) : null); }, SETTLE_MS);
    };
    idleWaiters.add(check);
    check();
    const cap = window.setTimeout(() => send(null), OPEN_MAX_WAIT_MS);
    return () => { idleWaiters.delete(check); window.clearTimeout(settle); window.clearTimeout(cap); send(null); };
    // Không theo key: đổi bộ lọc là lượt 'filter', không phải lượt mở mới.
  }, [view, enabled]);

  // Đổi bộ lọc khi đang ở cùng trang: gom 2 giây, chỉ gửi bộ lọc cuối.
  useEffect(() => {
    if (!enabled || openedKey.current === null || openedKey.current === key) return;
    const t = window.setTimeout(() => { openedKey.current = key; post({ kind: 'filter', view, filters: filtersRef.current }); }, FILTER_DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [key, view, enabled]);

  // Thông số: bấm vào phần tử có data-metric, hoặc phần tử đó nằm trên màn quá 5 giây (mỗi thẻ một lần mỗi lượt mở trang).
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const queue = new Set<string>(), seen = new Set<string>(), timers = new Map<Element, number>(), names = new Map<string, string>();
    const flush = () => {
      if (!queue.size) return;
      const metrics = [...queue].slice(0, 30);
      const labels = Object.fromEntries(metrics.map((m) => m.split('#')[0]).filter((c) => names.has(c)).map((c) => [c, names.get(c)!]));
      post({ kind: 'metric', view, metrics, labels, filters: filtersRef.current }); queue.clear();
    };
    const every = window.setInterval(flush, METRIC_FLUSH_MS);
    // Mã để gom, tên tiếng Việt (chữ trên thẻ) để trang Thói quen xem hiện cho dễ đọc.
    const codeOf = (el: Element) => {
      const c = metricCode(el.getAttribute('data-metric') ?? '');
      const name = el.getAttribute('data-metric-label');
      if (c && name) names.set(c, name);
      return c;
    };
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.('[data-metric]');
      const c = el && codeOf(el);
      if (c) queue.add(`${c}#click`);
    };
    document.addEventListener('click', onClick, true);
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
      for (const en of entries) {
        const c = codeOf(en.target);
        if (!c || seen.has(c)) continue;
        if (en.isIntersecting) { if (!timers.has(en.target)) timers.set(en.target, window.setTimeout(() => { seen.add(c); queue.add(`${c}#seen`); timers.delete(en.target); }, SEEN_MS)); }
        else { window.clearTimeout(timers.get(en.target)); timers.delete(en.target); }
      }
    }, { threshold: 0.6 });
    const watched = new WeakSet<Element>();
    const scan = () => { if (!io) return; for (const el of document.querySelectorAll('[data-metric]')) if (!watched.has(el)) { watched.add(el); io.observe(el); } };
    scan();
    const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => scan());
    mo?.observe(document.body, { childList: true, subtree: true });
    return () => {
      flush();
      window.clearInterval(every);
      document.removeEventListener('click', onClick, true);
      io?.disconnect(); mo?.disconnect();
      for (const t of timers.values()) window.clearTimeout(t);
    };
  }, [view, enabled]);
}
