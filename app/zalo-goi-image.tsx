// Ảnh tự chọn của gói báo cáo Zalo từng người (anh Vũ duyệt 09/12/2026). Cùng kiểu ảnh sếp (app/zalo-boss-image.tsx): kiểu thẻ xanh lá (12/12/2026),
// ô số lớn 3 cột, bảng có màu, chân ảnh ghi cách tính. Vẽ bằng next/og (satori): mọi khối nhiều con đều display:flex.
// Chiều cao tính trước ở lib/zalo/goi/trang.ts (ảnh dài đã được chia trang trước khi lưu).
import React from 'react';
import type { GoiBlock, GoiReport, GoiText } from '@/lib/zalo/goi/danh-muc';
import { GH, GOI_IMAGE_WIDTH } from '@/lib/zalo/goi/trang';
import { T, TheCard, TheFoot, TheHead, theK, thePad, theSide, theSubStyle } from '@/app/zalo-the';

const C = { ink: T.ink, muted: T.mut, line: T.line, soft: T.soft, green: T.a6, good: T.up, bad: T.dn, badSoft: T.dnSoft, badInk: T.dnInk, border: T.border };
const K = theK(GOI_IMAGE_WIDTH);
const PAD = theSide(K);
const tileBox = { background: C.soft, border: `1px solid ${C.border}`, borderRadius: 20 } as const;
const Box = ({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) => <div style={{ display: 'flex', ...style }}>{children}</div>;
const Col = ({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) => <div style={{ display: 'flex', flexDirection: 'column', ...style }}>{children}</div>;
const toneColor = (t: GoiText) => (t.red ? C.bad : t.tone === 'good' ? C.good : t.tone === 'bad' ? C.bad : t.tone === 'muted' ? C.muted : undefined);

function Tiles({ b }: { b: Extract<GoiBlock, { kind: 'tiles' }> }) {
  const w = (GOI_IMAGE_WIDTH - PAD * 2 - 32) / 3;
  return (
    <Box style={{ height: GH.tiles, marginBottom: GH.tileGap }}>
      {b.tiles.map((t, i) => (
        <Col key={i} style={{ width: w, height: GH.tiles, ...tileBox, ...(t.red ? { background: C.badSoft, borderColor: '#fecdd3' } : {}), padding: '20px 24px', marginRight: i < 2 ? 16 : 0 }}>
          <Box style={{ fontSize: 20, fontWeight: 700, color: C.muted, letterSpacing: 0.5 }}>{t.label}</Box>
          <Box style={{ fontSize: t.value.length > 9 ? 40 : 52, fontWeight: 700, marginTop: 4, color: t.red ? C.bad : C.green, whiteSpace: 'pre' }}>{t.value}</Box>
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
      <Box style={{ height: GH.secTitle, alignItems: 'flex-end', paddingBottom: 10, ...theSubStyle(20) }}>{b.title}</Box>
      <Box style={{ height: GH.th, borderBottom: `1px solid ${C.border}`, fontSize: 18, fontWeight: 600, color: T.faint }}>{b.head.map((h, i) => <Box key={i} style={cell(i)}>{h}</Box>)}</Box>
      {rows.map((r, ri) => (
        <Box key={ri} style={{ height: GH.tr, borderBottom: `1px solid ${C.line}`, fontSize: 22 }}>
          {r.map((c, i) => (
            <Box key={i} style={{ ...cell(i), fontWeight: i === 0 || (c.tone && c.tone !== 'muted') ? 700 : 500, color: toneColor(c) ?? C.ink, ...(c.red ? { background: C.badSoft, fontWeight: 700 } : {}) }}>
              <span style={textCols.includes(i) ? clip : { whiteSpace: 'pre' }}>{c.t}</span>
            </Box>
          ))}
        </Box>
      ))}
    </Col>
  );
}

function Note({ b }: { b: Extract<GoiBlock, { kind: 'note' }> }) {
  if (b.head) return <Box style={{ height: GH.note, alignItems: 'flex-end', paddingBottom: 10, ...theSubStyle(20) }}>{b.text}</Box>;
  return (
    <Box style={{ height: GH.note - 8, marginBottom: 8, alignItems: 'center', ...(b.bad ? { background: C.badSoft } : tileBox), borderRadius: 16, padding: '0 20px', fontSize: 21, color: b.bad ? C.badInk : C.ink, fontWeight: b.bad ? 700 : 400 }}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{b.text}</span>
    </Box>
  );
}

export function GoiImageView({ r }: { r: GoiReport }) {
  return (
    <TheCard k={K} head={<TheHead k={K} lines={1} title={(r.page ? `${r.title} · ${r.page}` : r.title).replace(/^MEGATECH · /, '')}
      sub={<span style={{ overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', minWidth: 0, maxWidth: '100%' }}>{r.sub}</span>} />}>
      <Col style={{ padding: `${GH.gap}px ${thePad(K)}px 0`, borderTop: `1px solid ${C.line}` }}>
        {r.blocks.map((b, i) => (b.kind === 'tiles' ? <Tiles key={i} b={b} /> : b.kind === 'table' ? <Table key={i} b={b} /> : <Note key={i} b={b} />))}
      </Col>
      {r.foot.length > 0 && <TheFoot k={K}>{r.foot.map((f, i) => <Box key={i} style={{ marginTop: i ? 4 : 0 }}>{f}</Box>)}</TheFoot>}
    </TheCard>
  );
}
