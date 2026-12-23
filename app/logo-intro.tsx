'use client';

// Màn mở đầu logo MEGATECH (09/10/2026, làm theo video mẫu anh Vũ gửi, dùng logo chính thức của công ty anh gửi cùng ngày):
// nền bản vẽ kỹ thuật, ngòi bút sáng lần lượt vẽ viền cánh đồng, con bò, con lợn, con gà, hai cây thông (có điểm neo như phần mềm
// vẽ); rồi màu xanh lá dâng lên như nước, vệt sáng lướt qua; logo thu nhỏ lên trên, chữ MEGATECH hiện từ mờ sang rõ cùng dòng
// mô tả; cuối cùng logo bay lên đậu đúng chỗ linh vật trên thẻ đăng nhập đang trồi lên, rồi sống dậy (megatech-mascot.tsx).
// 23/12/2026: nền sáng, 3,4 giây thay cho nền đêm 6,35 giây, cùng nhịp và màu với app iPhone (LogoIntro.swift, anh Vũ chọn kiểu B).
// Chạy bằng một dòng thời gian (requestAnimationFrame) để mọi bước ăn khớp; bấm chuột hoặc phím bất kỳ để bỏ qua.
import { useEffect, useRef, useState } from 'react';
import { EMBLEM_H, EMBLEM_W, LOGO } from './logo-megatech-hinh';
import { LogoGradient } from './megatech-mascot';
import './logo-intro.css';

// Các nét vẽ lần lượt: [tên lớp, đoạn thời gian vẽ (giây), màu nét].
const STROKES = [
  { key: 'field', d: LOGO.field, win: [0.08, 0.58], color: '#5f9642' },
  { key: 'cow', d: LOGO.cowBody + LOGO.cowHead, win: [0.23, 0.78], color: '#186932' },
  { key: 'pig', d: LOGO.pig, win: [0.43, 0.88], color: '#2e6a37' },
  { key: 'chick', d: LOGO.chickBody + LOGO.chickHead, win: [0.58, 0.955], color: '#6fa03c' },
  { key: 'tree', d: LOGO.tree1 + LOGO.tree2, win: [0.73, 0.98], color: '#6fa03c' },
] as const;
const ANCHORS = 22;
/** Các phần màu xanh của logo (lợn là phần trắng, tô riêng). */
const ART = [LOGO.field, LOGO.cowBody, LOGO.cowHead, LOGO.chickBody, LOGO.chickHead, LOGO.tree1, LOGO.tree2];

// Dòng thời gian (giây).
const T = {
  grid: [0, 0.25], liquid: [0.85, 1.4], pig: [0.95, 1.35], guidesOut: [1.15, 1.45], shine: [1.35, 1.8], pop: [1.3, 1.65],
  lift: [1.75, 2.3], word: [1.85, 2.4], tag: [2.15, 2.55], wordOut: [2.75, 3.0], leave: [2.75, 3.35], reveal: 2.8, end: 3.4,
} as const;
const WORD = 'MEGATECH';
const SVGNS = 'http://www.w3.org/2000/svg';

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const span = (t: number, [a, b]: readonly [number, number]) => clamp((t - a) / (b - a));
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const backOut = (x: number) => { const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

type Stage = 'play' | 'reveal' | 'done';

/** onDone(true): logo vừa bay vào chỗ linh vật, trang chỉ việc hiện linh vật lên. false: bỏ qua màn mở đầu.
    Màn mở đầu chỉ chạy một lần trong 12 giờ trên mỗi máy, mọi tab chung (QA 09/10: đăng xuất ra lại hay mở tab mới phải chờ 6 giây). */
const SEEN_KEY = 'mg-logo-intro';
const SEEN_FOR_MS = 12 * 3600_000;

export function LogoIntro({ onReveal, onDone }: { onReveal: () => void; onDone: (daBay: boolean) => void }) {
  const [stage, setStage] = useState<Stage>('play');
  const root = useRef<HTMLDivElement>(null);
  const cbs = useRef({ onReveal, onDone });
  useEffect(() => { cbs.current = { onReveal, onDone }; });

  useEffect(() => {
    const el = root.current; if (!el) return;
    const $ = <E extends Element>(s: string) => el.querySelector(s) as E;
    const $$ = <E extends Element>(s: string) => Array.from(el.querySelectorAll(s)) as E[];
    // Không thích chuyển động, hoặc đã xem trong lần mở trình duyệt này (vd vừa đăng xuất): bỏ qua, vào thẳng trang đăng nhập.
    let seen = false;
    try { const at = Number(localStorage.getItem(SEEN_KEY)); seen = at > 0 && Date.now() - at < SEEN_FOR_MS; if (!seen) localStorage.setItem(SEEN_KEY, String(Date.now())); } catch { /* trình duyệt chặn lưu: cứ chạy */ }
    if (seen || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { cbs.current.onReveal(); cbs.current.onDone(false); setStage('done'); return; }

    // Mỗi nét: độ dài, ngòi bút, các điểm neo rải đều trên nét (tạo bằng JS vì cần độ dài thật của đường).
    const anchorLayer = $<SVGGElement>('.li-anchors');
    const draws = STROKES.map((s) => {
      const path = $<SVGPathElement>(`.li-o-${s.key}`); const len = path.getTotalLength();
      path.style.strokeDasharray = String(len);
      const dots = Array.from({ length: ANCHORS }, (_, i) => {
        const at = (i + 0.5) / ANCHORS, p = path.getPointAtLength(len * at);
        const r = document.createElementNS(SVGNS, 'rect');
        r.setAttribute('x', String(p.x - 4)); r.setAttribute('y', String(p.y - 4)); r.setAttribute('width', '8'); r.setAttribute('height', '8');
        r.setAttribute('class', 'li-a'); r.style.stroke = s.color; r.style.transformOrigin = `${p.x}px ${p.y}px`;
        anchorLayer.appendChild(r);
        return { r, at };
      });
      return { path, len, win: s.win, pen: $<SVGGElement>(`.li-pen-${s.key}`), dots };
    });
    const grid = $<HTMLDivElement>('.li-grid'), guides = $<SVGGElement>('.li-guides'), outlines = $<SVGGElement>('.li-outlines');
    const liquid = $<SVGGElement>('.li-liquid'), wave = $<SVGPathElement>('.li-wave'), mau = $<SVGLinearGradientElement>('#li-g'), pigFill = $<SVGGElement>('.li-pigfill');
    const shine = $<SVGRectElement>('.li-shine'), glow = $<HTMLDivElement>('.li-glow'), mark = $<HTMLDivElement>('.li-mark'), art = $<SVGGElement>('.li-art');
    const letters = $$<HTMLSpanElement>('.li-word span'), rule = $<HTMLDivElement>('.li-rule'), tag = $<HTMLParagraphElement>('.li-tag'), lockup = $<HTMLDivElement>('.li-lockup');

    let raf = 0, t0 = 0, revealed = false, finished = false, skipAt = -1;
    // Chỗ đậu: linh vật trên thẻ đăng nhập (đang ẩn). Hai hình cùng một logo, khung vẽ khác lề nên quy về cùng tỉ lệ.
    let dich: { x: number; y: number; k: number } | null = null;
    const doDich = () => {
      const linhVat = document.querySelector('.den-mascot svg'); if (!linhVat) return { x: 0, y: -30 - window.innerHeight * 0.17, k: 0.45 };
      mark.style.transform = 'none';
      const a = mark.getBoundingClientRect(), b = linhVat.getBoundingClientRect(), tl = b.width / (EMBLEM_W + 40);
      return { x: b.x + b.width / 2 - (a.x + a.width / 2), y: b.y + b.height / 2 + 5 * tl - (a.y + a.height / 2), k: tl / (a.width / (EMBLEM_W + 120)) };
    };
    const finish = () => { if (finished) return; finished = true; cancelAnimationFrame(raf); setStage('done'); cbs.current.onDone(true); };
    const reveal = () => { if (revealed) return; revealed = true; setStage('reveal'); cbs.current.onReveal(); };

    const frame = (now: number) => {
      if (!t0) t0 = now;
      let t = (now - t0) / 1000;
      // Bỏ qua: nhảy tới đoạn logo trượt lên cuối.
      if (skipAt >= 0) t = Math.max(t, T.wordOut[0] + (now - skipAt) / 1000);

      grid.style.opacity = String(easeOut(span(t, T.grid)) * (1 - span(t, T.guidesOut)));
      guides.style.opacity = String(0.9 * easeOut(span(t, T.grid)) * (1 - easeOut(span(t, T.guidesOut))));
      outlines.style.opacity = String(1 - easeOut(span(t, T.guidesOut)));

      // Ngòi bút sáng chạy theo từng nét; điểm neo bật ra khi bút đi qua.
      for (const d of draws) {
        const p = easeInOut(span(t, d.win));
        d.path.style.strokeDashoffset = String(d.len * (1 - p));
        const on = p > 0 && p < 1;
        if (on) { const pt = d.path.getPointAtLength(d.len * p); d.pen.setAttribute('transform', `translate(${pt.x} ${pt.y})`); }
        d.pen.style.opacity = on ? '1' : '0';
        for (const { r, at } of d.dots) { const k = clamp((p - at) / 0.05); r.style.opacity = String(k); r.style.transform = `scale(${0.3 + 0.7 * backOut(k)})`; }
      }

      // Màu xanh dâng lên như nước (sóng chạy ngang), lợn trắng hiện dần, rồi cả logo nảy nhẹ.
      const lq = easeInOut(span(t, T.liquid));
      liquid.style.opacity = lq > 0 ? '1' : '0';
      const songX = -700 + ((t * 760) % 700);
      wave.setAttribute('transform', `translate(${songX} ${EMBLEM_H + 60 - (EMBLEM_H + 140) * lq})`);
      mau.setAttribute('gradientTransform', `translate(${-songX} 0)`); // sóng chạy nhưng màu đứng yên, đúng màu linh vật khi đậu xuống
      pigFill.style.opacity = String(easeOut(span(t, T.pig)));
      const pop = span(t, T.pop);
      art.style.transform = `scale(${1 + 0.05 * Math.sin(Math.PI * pop)})`;
      // Vệt sáng lướt chéo qua logo.
      const sh = easeInOut(span(t, T.shine));
      shine.setAttribute('x', String(-500 + 1400 * sh)); shine.style.opacity = sh > 0 && sh < 1 ? '1' : '0';
      glow.style.opacity = String(0.8 * easeOut(span(t, [T.liquid[1] - 0.3, T.shine[1]])) * (1 - span(t, T.leave)));

      // Logo thu nhỏ, đi lên; chữ MEGATECH hiện từng chữ từ mờ sang rõ; vạch nhỏ và dòng mô tả theo sau.
      const lift = easeInOut(span(t, T.lift)), leave = easeInOut(span(t, T.leave));
      if (t >= T.leave[0]) dich ??= doDich();
      const tuY = -30 * lift, tuK = 1 - 0.36 * lift, d = dich ?? { x: 0, y: tuY, k: tuK };
      mark.style.transform = `translate(${d.x * leave}px, ${tuY + (d.y - tuY) * leave}px) scale(${tuK + (d.k - tuK) * leave})`;
      const wo = easeOut(span(t, T.wordOut));
      letters.forEach((s, i) => {
        const k = easeOut(span(t, [T.word[0] + i * 0.03, T.word[0] + i * 0.03 + 0.34]));
        s.style.opacity = String(k * (1 - wo)); s.style.filter = `blur(${(1 - k) * 10 + wo * 8}px)`; s.style.transform = `translateY(${(1 - k) * 10}px)`;
      });
      const tg = easeOut(span(t, T.tag));
      rule.style.transform = `scaleX(${easeOut(span(t, [T.word[1] - 0.25, T.word[1] + 0.2]))})`; rule.style.opacity = String(1 - wo);
      tag.style.opacity = String(tg * (1 - wo)); tag.style.transform = `translateY(${(1 - tg) * 6}px)`;
      lockup.style.transform = `translateY(${(1 - lift) * 40}px)`;
      el.style.setProperty('--li-fade', String(1 - wo));

      if (t >= T.reveal) reveal();
      if (t >= T.end) { finish(); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const skip = () => { if (skipAt < 0) skipAt = performance.now(); };
    window.addEventListener('keydown', skip); el.addEventListener('pointerdown', skip);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', skip); el.removeEventListener('pointerdown', skip); anchorLayer.replaceChildren(); };
  }, []);

  if (stage === 'done') return null;
  return (
    <div ref={root} className={`li-root ${stage === 'reveal' ? 'is-reveal' : ''}`} aria-hidden="true" title="Bấm để bỏ qua">
      <div className="li-grid" />
      <div className="li-stage">
        <div className="li-mark">
          <div className="li-glow" />
          <svg viewBox={`-60 -70 ${EMBLEM_W + 120} ${EMBLEM_H + 140}`} className="li-svg" aria-hidden="true">
            <defs>
              <LogoGradient id="li-g" />
              <linearGradient id="li-shine-g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".5" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
              <clipPath id="li-art-clip">{ART.map((d, i) => <path key={i} d={d} clipRule="evenodd" />)}</clipPath>
              <filter id="li-pen-glow" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="14" /></filter>
            </defs>
            {/* Đường dựng hình mờ như bản vẽ: trục canh, vòng tròn, đường mặt đất. */}
            <g className="li-guides">
              {[16, 120, 335, 548, 650].map((x) => <line key={`x${x}`} x1={x} y1={-70} x2={x} y2={EMBLEM_H + 70} />)}
              {[20, 160, 330, 630].map((y) => <line key={`y${y}`} x1={-60} y1={y} x2={EMBLEM_W + 60} y2={y} />)}
              <circle cx="335" cy="330" r="300" /><circle cx="335" cy="330" r="200" /><circle cx="602" cy="92" r="40" />
              <path d="M0 300Q300 360 670 320" />
            </g>
            <g className="li-art">
              {/* Lớp màu (đổ dần như nước dâng). */}
              <g className="li-liquid" clipPath="url(#li-art-clip)">
                <path className="li-wave" d="M0 60Q87.5 0 175 60T350 60T525 60T700 60T875 60T1050 60T1225 60T1400 60V1000H0Z" fill="url(#li-g)" />
                <rect className="li-shine" x="-500" y="-80" width="260" height="820" fill="url(#li-shine-g)" transform="skewX(-22)" />
              </g>
              <g className="li-pigfill"><path d={LOGO.pig + LOGO.pigTail} fill="#f4f9ef" fillRule="evenodd" /></g>
              {/* Nét viền đang vẽ + điểm neo + ngòi bút sáng. */}
              <g className="li-outlines">
                {STROKES.map((s) => <path key={s.key} className={`li-o li-o-${s.key}`} d={s.d} style={{ stroke: s.color }} />)}
                <g className="li-anchors" />
                {STROKES.map((s) => (
                  <g key={s.key} className={`li-pen li-pen-${s.key}`}><circle r="26" filter="url(#li-pen-glow)" style={{ fill: s.color }} /><circle r="8" className="li-pen-core" /></g>
                ))}
              </g>
            </g>
          </svg>
        </div>
        <div className="li-lockup">
          <div className="li-word" aria-hidden="true">{WORD.split('').map((c, i) => <span key={i}>{c}</span>)}</div>
          <div className="li-rule" />
          <p className="li-tag">Nông nghiệp Megatech Việt Nam</p>
        </div>
      </div>
      <p className="li-skip">Bấm để bỏ qua</p>
    </div>
  );
}
