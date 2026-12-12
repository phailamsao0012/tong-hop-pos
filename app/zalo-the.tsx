// Khung ảnh báo cáo Zalo kiểu thẻ, màu xanh lá logo (anh Vũ chốt 12/12/2026: "Ok t chốt màu xanh lá", "bỏ link đi").
// Số đo chép từ mẫu thẻ (docs/plans/2026-12-12-anh-zalo-kieu-the/mau-the.html, lớp .c.green), nhân hệ số k theo chiều rộng ảnh.
// Ảnh không có nút bấm: chân thẻ là ô xám ghi cách tính (thay nút xám của mẫu). Vẽ bằng satori: mọi khối nhiều con đều display:flex.
import React from 'react';
import { theGreetLine as greetLine, theOut, thePad, theTitleH, theTopH } from '@/lib/zalo/the-do';

/** Màu thẻ: a = xanh logo (ô logo), a6 = xanh đậm (chữ MEGATECH, số chính), al = xanh nhạt (nhãn góc). */
export const T = {
  a: '#186932', a6: '#11522a', al: '#e9f3e1',
  ink: '#0f172a', body: '#475569', mut: '#64748b', faint: '#94a3b8', foot: '#334155',
  line: '#f1f5f9', border: '#e2e8f0', soft: '#f8fafc', bg: '#eef1f5',
  up: '#059669', dn: '#e11d48', dnSoft: '#fff1f2', dnInk: '#9f1239', warn: '#b45309',
};

export { theFootPad, theHeadH, theK, theOut, thePad, theSide } from '@/lib/zalo/the-do';

const Row = ({ children, style }: { children?: React.ReactNode; style?: React.CSSProperties }) => <div style={{ display: 'flex', ...style }}>{children}</div>;
const Col = ({ children, style }: { children?: React.ReactNode; style?: React.CSSProperties }) => <div style={{ display: 'flex', flexDirection: 'column', ...style }}>{children}</div>;

/** Đầu thẻ: ô logo "MG", MEGATECH + "Hệ thống báo cáo tự động", nhãn góc phải; tiêu đề in hoa; câu dưới tiêu đề (số gì, giờ nào). */
export function TheHead({ k, pill, title, sub, lines = 2 }: { k: number; pill?: string; title: string; sub: React.ReactNode; lines?: number }) {
  const p = thePad(k);
  return (
    <Col>
      <Row style={{ height: theTopH(k), alignItems: 'center', padding: `${Math.round(8 * k)}px ${p}px 0` }}>
        <Row style={{ width: Math.round(36 * k), height: Math.round(36 * k), borderRadius: Math.round(10 * k), background: T.a, color: '#fff', alignItems: 'center', justifyContent: 'center', fontSize: Math.round(14 * k), fontWeight: 700, flexShrink: 0 }}>MG</Row>
        <Col style={{ flex: 1, minWidth: 0, marginLeft: Math.round(10 * k) }}>
          <Row style={{ color: T.a6, fontSize: Math.round(14 * k), fontWeight: 700, letterSpacing: 0.35 * k }}>MEGATECH</Row>
          <Row style={{ color: T.faint, fontSize: Math.round(12.5 * k), marginTop: Math.round(3 * k) }}>Hệ thống báo cáo tự động</Row>
        </Col>
        {pill ? <Row style={{ background: T.al, color: T.a6, fontWeight: 600, fontSize: Math.round(12.5 * k), borderRadius: Math.round(6 * k), padding: `${Math.round(3 * k)}px ${Math.round(8 * k)}px`, whiteSpace: 'pre', flexShrink: 0 }}>{pill}</Row> : null}
      </Row>
      <Row style={{ height: theTitleH(k), padding: `0 ${p}px`, fontSize: Math.round(18 * k), fontWeight: 700, letterSpacing: -0.45 * k, color: T.ink, textTransform: 'uppercase', alignItems: 'center', overflow: 'hidden', whiteSpace: 'nowrap' }}>{title}</Row>
      <Row style={{ height: Math.round(8 * k) + lines * greetLine(k) + Math.round(16 * k), padding: `${Math.round(8 * k)}px ${p}px ${Math.round(16 * k)}px`, fontSize: Math.round(15.5 * k), lineHeight: 1.625, color: T.body, flexWrap: 'wrap', overflow: 'hidden' }}>{sub}</Row>
    </Col>
  );
}

/** Ô xám cuối thẻ (thay nút xám của mẫu): ghi chú cách tính / chân ảnh cũ. */
export function TheFoot({ k, children, fontSize = 17 }: { k: number; children: React.ReactNode; fontSize?: number }) {
  return (
    <Col style={{ margin: `${Math.round(12 * k)}px ${thePad(k)}px 0`, background: T.soft, border: '1px solid rgba(226,232,240,.8)', borderRadius: Math.round(16 * k), padding: `${Math.round(10 * k)}px ${Math.round(16 * k) - 6}px`, fontSize, lineHeight: 1.4, color: T.foot }}>{children}</Col>
  );
}

/** Nền xám + thẻ trắng bo góc; children nằm dưới đầu thẻ. */
export function TheCard({ k, head, children }: { k: number; head: React.ReactNode; children: React.ReactNode }) {
  const out = theOut(k);
  return (
    <Col style={{ width: '100%', height: '100%', background: T.bg, padding: out, fontFamily: 'Be Vietnam Pro', color: T.ink }}>
      <Col style={{ flex: 1, background: '#fff', borderRadius: Math.round(21 * k), border: '1px solid rgba(226,232,240,.7)', boxShadow: '0 1px 2px rgba(15,23,42,.06)', overflow: 'hidden' }}>
        {head}
        {children}
      </Col>
    </Col>
  );
}

/** Tiêu đề mục (lớp .sub của mẫu): chữ in hoa nhỏ, xám, giãn chữ. */
export const theSubStyle = (fontSize: number): React.CSSProperties => ({ fontSize, fontWeight: 700, color: T.faint, letterSpacing: fontSize * 0.08, textTransform: 'uppercase' });
