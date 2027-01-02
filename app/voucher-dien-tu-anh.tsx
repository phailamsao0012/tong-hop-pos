// Ảnh voucher điện tử gửi khách (docs/plans/2027-01-02-voucher-dien-tu): hình của chủ hệ thống làm nền, máy chủ chỉ viết tên khách, mã và QR vào chỗ trống.
// Hình nền nằm trong kho dữ liệu, không nằm trong mã nguồn. Vẽ bằng next/og (satori): khối nhiều con phải display:flex.
import { ImageResponse } from 'next/og';
import QRCode from 'qrcode';
import { loadZaloFonts } from '@/app/zalo-fonts';
import { CAO, RONG, tenGon } from '@/lib/voucher/khuon-anh';

const LE = 55, VANG = '#ffe08a', KEM = '#fcead4', CO = 38;
/** Mã viết từng chữ trong ô đều nhau: dễ đọc, dễ gõ lại, và luôn biết trước bề rộng. */
const o = (c: string) => (/[MW]/.test(c) ? 33 : 25);
const Ma = ({ ma }: { ma: string }) => <div style={{ display: 'flex' }}>{Array.from(ma).map((c, i) => <div key={i} style={{ display: 'flex', justifyContent: 'center', width: o(c) }}>{c}</div>)}</div>;
/** QR chỉ chứa mã. Mức Q để còn đọc được sau khi Zalo nén ảnh; chừa lề trắng gần 4 ô. */
function Qr({ ma, canh }: { ma: string; canh: number }) {
  const { size, data } = QRCode.create(ma, { errorCorrectionLevel: 'Q' }).modules, n = Math.floor(canh / (size + 7)), lech = Math.floor((canh - n * size) / 2);
  let d = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[y * size + x]) d += `M${lech + x * n} ${lech + y * n}h${n}v${n}h-${n}z`;
  return <svg width={canh} height={canh} viewBox={`0 0 ${canh} ${canh}`}><path d={d} fill="#000" shapeRendering="crispEdges" /></svg>;
}

export async function veVoucher(mat: 'truoc' | 'sau', a: { nen: string; ma: string; ten: string }, headers: Record<string, string>) {
  const ten = tenGon(a.ten || 'Quý khách', (RONG - LE * 2 - Array.from(a.ma).reduce((t, c) => t + o(c), 0) - 40) / CO), goc = { position: 'absolute' as const, display: 'flex', lineHeight: 1 }, hang = { ...goc, left: LE, width: RONG - LE * 2, justifyContent: 'space-between' as const };
  return new ImageResponse(
    <div style={{ display: 'flex', width: RONG, height: CAO, fontFamily: 'Be Vietnam Pro', color: VANG, fontSize: CO, fontWeight: 700 }}>
      {/* eslint-disable-next-line next/no-img-element, jsx-a11y/alt-text */}
      <img src={a.nen} width={RONG} height={CAO} style={{ position: 'absolute', left: 0, top: 0 }} />
      {mat === 'truoc' ? <>
        <div style={{ ...hang, top: 1409, fontSize: 26, fontWeight: 400, color: KEM }}><div>Tặng khách hàng</div><div>Mã phiếu</div></div>
        <div style={{ ...hang, top: 1447 }}><div>{ten}</div><Ma ma={a.ma} /></div>
      </> : <>
        <div style={{ ...goc, left: 55, top: 1435 }}><Qr ma={a.ma} canh={231} /></div>
        <div style={{ ...goc, left: 311, top: 1556 }}><Ma ma={a.ma} /></div>
      </>}
    </div>,
    { width: RONG, height: CAO, fonts: await loadZaloFonts(), headers },
  );
}
