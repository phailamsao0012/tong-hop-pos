// Ảnh tự chọn của gói báo cáo Zalo từng người (anh Vũ duyệt 09/12/2026). Cùng kiểu ảnh sếp (app/zalo-boss-image.tsx): nền sáng, đầu xanh,
// ô số lớn 3 cột, bảng có màu, chân ảnh ghi cách tính. Vẽ bằng next/og (satori): mọi khối nhiều con đều display:flex.
// Chiều cao tính trước ở lib/zalo/goi/trang.ts (ảnh dài đã được chia trang trước khi lưu).
import React from 'react';
import type { GoiBlock, GoiReport, GoiText } from '@/lib/zalo/goi/danh-muc';
import { GH, GOI_IMAGE_WIDTH } from '@/lib/zalo/goi/trang';

const C = { ink: '#14231c', muted: '#5f6f67', line: '#e3ebe6', soft: '#f2f6f3', green: '#2f6b4f', good: '#2e7d32', bad: '#c62828', badSoft: '#fdecea', head: '#d6efe3' };
const PAD = 44;
const Box = ({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) => <div style={{ display: 'flex', ...style }}>{children}</div>;
const Col = ({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) => <div style={{ display: 'flex', flexDirection: 'column', ...style }}>{children}</div>;
const toneColor = (t: GoiText) => (t.red ? C.bad : t.tone === 'good' ? C.good : t.tone === 'bad' ? C.bad : t.tone === 'muted' ? C.muted : undefined);

function Tiles({ b }: { b: Extract<GoiBlock, { kind: 'tiles' }> }) {
  const w = (GOI_IMAGE_WIDTH - PAD * 2 - 32) / 3;
  return (
    <Box style={{ height: GH.tiles, marginBottom: GH.tileGap }}>
      {b.tiles.map((t, i) => (
        <Col key={i} style={{ width: w, height: GH.tiles, background: t.red ? C.badSoft : C.soft, borderRadius: 20, padding: '20px 24px', marginRight: i < 2 ? 16 : 0 }}>
          <Box style={{ fontSize: 20, fontWeight: 600, color: C.muted }}>{t.label}</Box>
          <Box style={{ fontSize: t.value.length > 9 ? 40 : 52, fontWeight: 700, marginTop: 4, color: t.red ? C.bad : C.ink, whiteSpace: 'pre' }}>{t.value}</Box>
          {t.lines.slice(0, 2).map((l, li) => <Box key={li} style={{ fontSize: 19, marginTop: 4, color: toneColor(l) ?? C.muted, fontWeight: l.tone === 'good' || l.tone === 'bad' ? 700 : 400 }}>{l.t}</Box>)}
        </Col>
      ))}
    </Box>
  );
}

function Table({ b }: { b: Extract<GoiBlock, { kind: 'table' }> }) {
  const textCols = b.textCols ?? [0];
  const cell = (i: number) => ({ width: `${b.widths[i]}%`, justifyContent: i === 0 ? 'flex-start' : 'flex-end', paddingLeft: 10, paddingRight: 10, alignItems: 'center', overflow: 'hidden' } as const);
  const clip = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, flexShrink: 1 } as const;
  const rows: GoiText[][] = b.rows.length ? b.rows : [[{ t: 'Chưa có số', tone: 'muted' }, ...b.head.slice(1).map((): GoiText => ({ t: '' }))]];
  return (
    <Col style={{ marginBottom: GH.gap }}>
      <Box style={{ height: GH.secTitle, alignItems: 'flex-end', paddingBottom: 10, fontSize: 24, fontWeight: 700, letterSpacing: 2, color: C.green }}>{b.title}</Box>
      <Box style={{ height: GH.th, borderBottom: `2px solid ${C.line}`, fontSize: 18, fontWeight: 700, color: C.muted }}>{b.head.map((h, i) => <Box key={i} style={cell(i)}>{h}</Box>)}</Box>
      {rows.map((r, ri) => (
        <Box key={ri} style={{ height: GH.tr, borderBottom: `1px solid ${C.line}`, fontSize: 22 }}>
          {r.map((c, i) => (
            <Box key={i} style={{ ...cell(i), fontWeight: i === 0 || (c.tone && c.tone !== 'muted') ? 700 : 400, color: toneColor(c) ?? C.ink, ...(c.red ? { background: C.badSoft, fontWeight: 700 } : {}) }}>
              <span style={textCols.includes(i) ? clip : { whiteSpace: 'pre' }}>{c.t}</span>
            </Box>
          ))}
        </Box>
      ))}
    </Col>
  );
}

function Note({ b }: { b: Extract<GoiBlock, { kind: 'note' }> }) {
  if (b.head) return <Box style={{ height: GH.note, alignItems: 'flex-end', paddingBottom: 10, fontSize: 24, fontWeight: 700, letterSpacing: 2, color: C.green }}>{b.text}</Box>;
  return (
    <Box style={{ height: GH.note - 8, marginBottom: 8, alignItems: 'center', borderRadius: 14, padding: '0 20px', fontSize: 21, background: b.bad ? C.badSoft : C.soft, color: b.bad ? C.bad : C.ink, fontWeight: b.bad ? 700 : 400 }}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{b.text}</span>
    </Box>
  );
}

export function GoiImageView({ r }: { r: GoiReport }) {
  return (
    <Col style={{ width: '100%', height: '100%', background: '#fff', color: C.ink, fontFamily: 'Be Vietnam Pro' }}>
      <Col style={{ height: GH.head, background: C.green, padding: `34px ${PAD}px 0` }}>
        <Box style={{ fontSize: 44, fontWeight: 700, color: '#fff' }}>{r.page ? `${r.title} · ${r.page}` : r.title}</Box>
        <Box style={{ fontSize: 22, color: C.head, marginTop: 8, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{r.sub}</Box>
      </Col>
      <Col style={{ padding: `${GH.gap}px ${PAD}px 0` }}>
        {r.blocks.map((b, i) => (b.kind === 'tiles' ? <Tiles key={i} b={b} /> : b.kind === 'table' ? <Table key={i} b={b} /> : <Note key={i} b={b} />))}
      </Col>
      {r.foot.length > 0 && <Col style={{ padding: `20px ${PAD}px 0`, fontSize: 17, color: C.muted }}>{r.foot.map((f, i) => <Box key={i} style={{ marginTop: i ? 4 : 0 }}>{f}</Box>)}</Col>}
    </Col>
  );
}
