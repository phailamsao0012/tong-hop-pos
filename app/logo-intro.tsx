'use client';

// Màn mở đầu logo MEGATECH. Bản 09/10/2026 nền tối, ngòi bút sáng vẽ hơn 6 giây; anh Vũ 22/12/2026 chê "không thân thiện, sét cứ sợ"
// và chọn mẫu nông trại buổi sáng: logo hiện lên giữa cảnh đồng (app/login-farm.tsx) khoảng 2 giây rồi nhường chỗ cho thẻ đăng nhập.
// Bấm chuột hoặc phím bất kỳ để bỏ qua.
import { useEffect, useRef, useState } from 'react';
import { MegatechMascot } from './megatech-mascot';
import './logo-intro.css';

/** Thẻ đăng nhập bắt đầu hiện / màn mở đầu gỡ hẳn (ms). Khớp với li-out trong logo-intro.css. */
const REVEAL_MS = 1500, DONE_MS = 1900;
/** Chỉ chạy một lần trong 12 giờ trên mỗi máy, mọi tab chung (QA 09/10: đăng xuất ra lại hay mở tab mới không phải chờ). */
const SEEN_KEY = 'mg-logo-intro';
const SEEN_FOR_MS = 12 * 3600_000;

export function LogoIntro({ onReveal, onDone }: { onReveal: () => void; onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const cbs = useRef({ onReveal, onDone });
  useEffect(() => { cbs.current = { onReveal, onDone }; });

  useEffect(() => {
    let seen = false;
    try { const at = Number(localStorage.getItem(SEEN_KEY)); seen = at > 0 && Date.now() - at < SEEN_FOR_MS; if (!seen) localStorage.setItem(SEEN_KEY, String(Date.now())); } catch { /* trình duyệt chặn lưu: cứ chạy */ }
    if (seen || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { cbs.current.onReveal(); cbs.current.onDone(); return; }
    let left = false, end = 0;
    const leave = () => {
      if (left) return;
      left = true;
      setLeaving(true);
      cbs.current.onReveal();
      end = window.setTimeout(() => cbs.current.onDone(), DONE_MS - REVEAL_MS);
    };
    const timer = window.setTimeout(leave, REVEAL_MS);
    window.addEventListener('keydown', leave); window.addEventListener('pointerdown', leave);
    return () => { clearTimeout(timer); clearTimeout(end); window.removeEventListener('keydown', leave); window.removeEventListener('pointerdown', leave); };
  }, []);

  return (
    <div className={`li-root ${leaving ? 'is-leaving' : ''}`} aria-hidden="true">
      <div className="li-stage">
        <div className="li-mark"><MegatechMascot mood="idle" gaze={{ x: 0, y: 0 }} /></div>
        <p className="li-word">MEGATECH</p>
        <p className="li-tag">Nông nghiệp Megatech Việt Nam</p>
      </div>
    </div>
  );
}
