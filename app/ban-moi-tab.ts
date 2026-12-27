'use client';

// Phần chạm trình duyệt của app/ban-moi.ts (27/12/2026, plan docs/plans/2026-12-27-nguoi-xem-truoc, phần C): đi trang bằng lượt tải
// đầy đủ, tự tải lại khi tab để yên, và tải lại khi tệp mã của trang con không còn trên máy chủ.
import { useEffect } from 'react';
import { banMoi, nenTaiDayDu, nenTaiLaiKhiThieuTep, nenTuTaiLai } from './ban-moi';
import { idleMinutes } from './idle-lock';

// Mốc lượt tự tải lại gần nhất của tab này: sessionStorage sống qua lượt tải lại, mất khi đóng tab.
const KEY = 'thp_ban_tai_lai';
const lanTruoc = () => { try { const v = Number(sessionStorage.getItem(KEY)); return Number.isFinite(v) && v > 0 ? v : null; } catch { return null; } };
/** Ghi mốc; trả false khi trình duyệt không cho ghi (sessionStorage bị tắt). */
const ghiLan = () => { try { sessionStorage.setItem(KEY, String(Date.now())); return true; } catch { return false; } };

/** Đổi trang lúc đã có bản mới: đi tới `url` bằng một lượt tải trang đầy đủ. Trả true nếu đã đi (nơi gọi không đổi địa chỉ tại chỗ nữa). */
export function diTrangBangBanMoi(url: URL, trinhChieu: boolean): boolean {
  if (!nenTaiDayDu({ coBanMoi: banMoi.coBanMoi(), trinhChieu, lanTruoc: lanTruoc(), now: Date.now() })) return false;
  ghiLan();
  window.location.assign(url.toString());
  return true;
}

const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;

/** Gắn một lần ở khung trang: theo dõi lúc tab để yên và lỗi thiếu tệp mã. */
export function useBanMoi(trinhChieu: boolean, owner: boolean) {
  useEffect(() => {
    let cham = Date.now();
    const mark = () => { cham = Date.now(); };
    EVENTS.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    const check = () => {
      const a = document.activeElement as HTMLElement | null;
      const dangGo = !!a && (['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName) || a.isContentEditable);
      const khungNoi = !!document.querySelector('[role="dialog"], [role="alertdialog"], dialog[open], [aria-modal="true"]');
      const now = Date.now();
      if (!nenTuTaiLai({ coBanMoi: banMoi.coBanMoi(), trinhChieu, lanTruoc: lanTruoc(), now, nghiMs: now - cham, dangGo, khungNoi, tuKhoa: idleMinutes(owner) > 0 })) return;
      ghiLan();
      window.location.reload();
    };
    const timer = window.setInterval(check, 60000);
    // Vite báo sự kiện này khi một tệp mã tải động không tải được: sau khi lên bản, tệp của bản cũ không còn trên máy chủ.
    // Không ghi được mốc thì không tự tải lại: tệp thiếu hoài (mạng chập chờn, bản dựng hỏng) mà không có mốc sẽ thành tải lại liên tục.
    // Hai đường kia không cần chốt này: tải lại xong là hết "có bản mới".
    const onThieuTep = () => {
      if (!nenTaiLaiKhiThieuTep({ lanTruoc: lanTruoc(), now: Date.now() })) return;
      if (!ghiLan()) return;
      window.location.reload();
    };
    window.addEventListener('vite:preloadError', onThieuTep);
    return () => {
      EVENTS.forEach((e) => window.removeEventListener(e, mark));
      window.clearInterval(timer);
      window.removeEventListener('vite:preloadError', onThieuTep);
    };
  }, [trinhChieu, owner]);
}
