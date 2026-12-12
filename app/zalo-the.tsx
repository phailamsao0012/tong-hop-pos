// Vẽ một thẻ báo cáo Zalo giống hẳn mẫu thẻ ZBS, màu xanh lá (anh Vũ chốt 12/12/2026). Dữ liệu và số đo: lib/zalo/the-do.ts.
// Vẽ bằng satori: mọi khối nhiều con đều display:flex; mọi khối có chiều cao cố định đúng số trong theParts() để ảnh không bị cắt.
import React from 'react';
import { M, theInner, theK, theParts, theStacked, type TheDoc, type TheRow, type TheSeg, type TheTone } from '@/lib/zalo/the-do';

/** Màu thẻ (.c.green): a = xanh logo (ô logo, nút), a6 = xanh đậm (MEGATECH, số chính), al = xanh nhạt (nhãn góc). */
export const T = {
  a: '#186932', a6: '#11522a', al: '#e9f3e1',
  ink: '#0f172a', body: '#475569', mut: '#64748b', faint: '#94a3b8', btn2: '#334155',
  line: '#f1f5f9', soft: '#f8fafc', bg: '#eef1f5',
  up: '#059669', dn: '#e11d48', warn: '#c2410c',
};
const toneColor = (t?: TheTone) => (t === 'a' ? T.a6 : t === 'up' ? T.up : t === 'dn' ? T.dn : t === 'warn' ? T.warn : t === 'mut' ? T.mut : undefined);

const Row = ({ children, style }: { children?: React.ReactNode; style?: React.CSSProperties }) => <div style={{ display: 'flex', ...style }}>{children}</div>;
const Col = ({ children, style }: { children?: React.ReactNode; style?: React.CSSProperties }) => <div style={{ display: 'flex', flexDirection: 'column', ...style }}>{children}</div>;
const Segs = ({ segs, bold }: { segs: TheSeg[]; bold?: number }) => (
  <>{segs.map((s, i) => <span key={i} style={{ whiteSpace: 'pre', color: toneColor(s.tone), ...(s.b || bold ? { fontWeight: s.b ? 700 : bold } : {}), ...(s.tone === 'a' ? { fontWeight: 700 } : {}) }}>{s.t}</span>)}</>
);

function Line({ r, k, h, w }: { r: TheRow; k: number; h: number; w: number }) {
  const two = theStacked(r, w);
  const clip = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 } as const;
  return (
    <Col style={{ height: h * k, justifyContent: 'center', borderBottom: `1px solid ${T.line}` }}>
      <Row style={{ height: M.rowLine * k, alignItems: 'center', fontSize: M.rowFont * k, lineHeight: 1.375 }}>
        {r.sp ? (
          <Row style={{ alignItems: 'center', flexShrink: 0, marginRight: 8 * k }}>
            {/* Ảnh Zalo vẽ bằng satori: chỉ hiểu thẻ img, không dùng next/image được. */}
            {/* eslint-disable-next-line next/no-img-element */}
            {r.sp.src ? <img src={r.sp.src} alt="" width={20 * k} height={20 * k} style={{ borderRadius: 5 * k, marginRight: 5 * k }} /> : null}
            <span style={{ fontSize: 11 * k, fontWeight: 700, color: T.a6, background: T.al, borderRadius: 4 * k, padding: `${1 * k}px ${4 * k}px` }}>{r.sp.kh}</span>
          </Row>
        ) : null}
        <span style={{ ...clip, flex: 1, color: toneColor(r.labelTone) ?? T.mut, ...(r.labelTone ? { fontWeight: 600 } : {}) }}>{r.label}</span>
        {two ? null : <Row style={{ flexShrink: 0, marginLeft: 16 * k, fontWeight: 600, color: T.ink }}><Segs segs={r.value} /></Row>}
      </Row>
      {two ? (
        <Row style={{ height: M.rowLine * k, alignItems: 'center', justifyContent: 'flex-end', fontSize: M.rowFont * k, lineHeight: 1.375, fontWeight: 600, color: T.ink }}><Segs segs={r.value} /></Row>
      ) : null}
      {(r.subs ?? []).filter((x) => x.length).map((sub, i) => (
        <Row key={i} style={{ height: (M.subLine + 2) * k, alignItems: 'flex-end', justifyContent: 'flex-end', fontSize: M.subFont * k, lineHeight: 1.4, color: T.faint, fontWeight: 500 }}>
          <span style={{ ...clip, display: 'flex' }}><Segs segs={sub} bold={600} /></span>
        </Row>
      ))}
    </Col>
  );
}

/** Cắt câu thành từng chữ; chữ dính dấu câu ngay sau (", 17h") vẫn đi liền chữ trước. */
function greetWords(segs: TheSeg[]) {
  const out: { t: string; b?: boolean; gap: boolean }[] = [];
  for (const s of segs) {
    const parts = s.t.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) { if (out.length) out[out.length - 1].gap = true; continue; }
      out.push({ t: part, b: s.b, gap: false });
    }
  }
  return out;
}

/** Một ảnh = một thẻ. width = chiều rộng ảnh (1080 hoặc 720). */
export function TheView({ doc, width }: { doc: TheDoc; width: number }) {
  const k = theK(width), p = theParts(doc, width), pad = M.pad * k;
  return (
    <Col style={{ width: '100%', height: '100%', background: T.bg, padding: M.out * k, fontFamily: 'Be Vietnam Pro', color: T.ink }}>
      <Col style={{ flex: 1, background: '#fff', borderRadius: 21 * k, border: '1px solid rgba(226,232,240,.7)', boxShadow: '0 1px 2px rgba(15,23,42,.06)', overflow: 'hidden' }}>
        <Row style={{ height: M.topH * k, alignItems: 'center', padding: `${8 * k}px ${pad}px 0`, flexShrink: 0 }}>
          <Row style={{ width: M.logo * k, height: M.logo * k, borderRadius: 10 * k, background: T.a, color: '#fff', alignItems: 'center', justifyContent: 'center', fontSize: 14 * k, fontWeight: 700, flexShrink: 0 }}>MG</Row>
          <Col style={{ flex: 1, minWidth: 0, marginLeft: 10 * k }}>
            <Row style={{ color: T.a6, fontSize: 14 * k, fontWeight: 700, letterSpacing: 0.35 * k }}>MEGATECH</Row>
            <Row style={{ color: T.faint, fontSize: 12.5 * k, marginTop: 3 * k }}>Hệ thống báo cáo tự động</Row>
          </Col>
          {doc.pill ? <Row style={{ background: T.al, color: T.a6, fontWeight: 600, fontSize: 12.5 * k, borderRadius: 6 * k, padding: `${3 * k}px ${8 * k}px`, whiteSpace: 'pre', flexShrink: 0 }}>{doc.pill}</Row> : null}
        </Row>
        <Row style={{ height: p.titleLines * M.h3Line * k, padding: `0 ${pad}px`, fontSize: M.h3 * k, lineHeight: 1.375, fontWeight: 700, letterSpacing: -0.45 * k, color: T.ink, textTransform: 'uppercase', flexShrink: 0 }}>{doc.title}</Row>
        <Row style={{ height: (M.greetTop + p.greetLines * M.greetLine + M.greetBottom) * k, padding: `${M.greetTop * k}px ${pad}px 0`, fontSize: M.greetFont * k, lineHeight: 1.625, color: T.body, flexWrap: 'wrap', alignContent: 'flex-start', flexShrink: 0 }}>
          {/* satori xếp mỗi span là một mục flex: tách từng chữ (khoảng trắng = lề phải) để câu xuống dòng như chữ thường. */}
          {greetWords(doc.greet).map((x, i) => <span key={i} style={{ marginRight: x.gap ? 0.27 * M.greetFont * k : 0, ...(x.b ? { color: T.ink, fontWeight: 600 } : {}) }}>{x.t}</span>)}
        </Row>
        <Col style={{ margin: `0 ${pad}px`, borderTop: `1px solid ${T.line}`, flexShrink: 0 }}>
          {doc.sections.map((s, si) => (
            <Col key={si} style={{ height: p.sectionH(s) * k }}>
              {s.head ? <Row style={{ height: (M.headTop + M.headLine) * k, alignItems: 'flex-end', fontSize: M.headFont * k, fontWeight: 700, color: T.faint, letterSpacing: 0.48 * k, textTransform: 'uppercase' }}>{s.head}</Row> : null}
              {s.cols ? <Row style={{ height: p.colsLines(s) * M.colsLine * k, fontSize: M.colsFont * k, lineHeight: 1.4, color: T.faint, flexWrap: 'wrap' }}>{s.cols}</Row> : null}
              {s.head || s.cols ? <Row style={{ height: 4 * k }} /> : null}
              {s.rows.map((r, ri) => <Line key={ri} r={r} k={k} h={p.rowH(r)} w={theInner(width)} />)}
            </Col>
          ))}
        </Col>
        {doc.b1 ? (
          <Row style={{ height: M.b1PadY * 2 * k + M.b1Font * M.btnLine * k, margin: `${M.b1Top * k}px ${pad}px 0`, background: T.a, color: '#fff', borderRadius: 16 * k, alignItems: 'center', justifyContent: 'center', fontWeight: 600, fontSize: M.b1Font * k, boxShadow: '0 1px 2px rgba(15,23,42,.05)', flexShrink: 0 }}>{`${doc.b1} ›`}</Row>
        ) : null}
        {doc.b2 ? (
          <Row style={{ height: (M.b2PadY * 2 + M.b2Font * M.btnLine) * k + 2, margin: `${M.b2Top * k}px ${pad}px 0`, background: T.soft, border: '1px solid rgba(226,232,240,.8)', color: T.btn2, borderRadius: 16 * k, alignItems: 'center', justifyContent: 'center', fontWeight: 500, fontSize: M.b2Font * k, flexShrink: 0 }}>{doc.b2}</Row>
        ) : null}
        {doc.notes.length ? (
          <Col style={{ height: p.notesH * k, padding: `${M.noteTop * k}px ${pad}px 0`, fontSize: M.noteFont * k, lineHeight: 1.45, color: T.faint, flexShrink: 0 }}>
            {doc.notes.map((n, i) => <Row key={i} style={{ marginTop: i ? 4 * k : 0 }}>{n}</Row>)}
          </Col>
        ) : null}
      </Col>
    </Col>
  );
}
