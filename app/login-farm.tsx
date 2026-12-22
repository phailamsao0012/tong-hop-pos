// Cảnh nông trại buổi sáng sau thẻ đăng nhập (anh Vũ chọn mẫu 1, 22/12/2026): trời, mặt trời, chuồng đỏ, đồng lúa; bò, lợn, gà lấy
// đúng nét của logo (logo-megatech-hinh.ts). Một cảnh cho máy tính, một cảnh cho điện thoại, CSS (logo-intro.css) chọn cảnh hiện.
import { LOGO } from './logo-megatech-hinh';

const Use = ({ id, x, y, w, h, className }: { id: string; x: number; y: number; w: number; h: number; className?: string }) =>
  <use href={`#farm-${id}`} x={x} y={y} width={w} height={h} className={className} />;

/** Hàng lúa: n khóm trải đều trên chiều rộng `span`. */
const Rice = ({ n, span, y, h }: { n: number; span: number; y: number; h: number }) => (
  <>{Array.from({ length: n }, (_, i) => <Use key={i} id="rice" x={(i * span) / n - 20} y={y + ((i * 37) % 11)} w={h * 0.67} h={h} />)}</>
);

const Animals = ({ x, y, k }: { x: number; y: number; k: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`} fillRule="evenodd">
    {/* Logo có khe hở ở cổ bò và cổ gà (nét cắt của bản in): lấp lại để con vật liền thân. */}
    <path fill="#8a5232" d="M520 44h36v98l-8 19h-28z" /><path fill="#f0a21c" d="M320 222h30l4 32h-38z" />
    <path fill="#8a5232" d={LOGO.cowBody + LOGO.cowHead} />
    <path fill="#f59db0" d={LOGO.pig} /><path fill="none" stroke="#f59db0" strokeWidth="7" d={LOGO.pigTail} />
    <path fill="#f0a21c" d={LOGO.chickBody + LOGO.chickHead} />
    <circle cx="602" cy="92" r="9" fill="#fff" /><circle cx="604" cy="93" r="5" fill="#2b1a10" />
    <circle cx="474" cy="236" r="5" fill="#5a2430" /><circle cx="352" cy="222" r="4.5" fill="#4a2c05" />
  </g>
);

const FAR = 'M0 600c220-90 420-70 640-20s520 40 800-50v470H0z';
const NEAR = 'M0 690c260-110 520-60 760-30s460 20 680-50v390H0z';

export function LoginFarm() {
  return (
    <div className="farm" aria-hidden="true">
      {/* Màu và hình dùng chung cho hai cảnh: để ngoài hai cảnh vì cảnh bị ẩn thì trình duyệt không vẽ được màu chuyển bên trong. */}
      <svg style={{ position: 'absolute', width: 0, height: 0 }}>
        <defs>
          <linearGradient id="farm-sky" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#8fd3f0" /><stop offset=".62" stopColor="#e6f6e9" /></linearGradient>
          <linearGradient id="farm-near" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#a9d86a" /><stop offset="1" stopColor="#6fb43a" /></linearGradient>
          <linearGradient id="farm-front" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#7cc142" /><stop offset="1" stopColor="#3f8f36" /></linearGradient>
          <symbol id="farm-cloud" viewBox="0 -14 220 94">
            <path fill="#fff" d="M30 74a26 26 0 0 1 4-52 40 40 0 0 1 72-8 34 34 0 0 1 56 16 23 23 0 0 1 30 44z" />
            <path fill="#dceff5" d="M30 74a26 26 0 0 1-20-14c40 8 120 6 192-6a23 23 0 0 1-10 20z" />
          </symbol>
          <symbol id="farm-barn" viewBox="0 0 240 200">
            <path fill="#d9482f" d="M20 90 60 40 120 12l60 28 40 50v110H20z" /><path fill="#b83420" d="M150 26l30 14 40 50v110h-70z" />
            <path fill="none" stroke="#fff" strokeWidth="9" strokeLinejoin="round" d="M12 98 56 38l64-30 64 30 44 60" />
            <path fill="#fff" d="M78 112h84v88H78z" /><path fill="#c23c26" d="M86 120h68v80H86z" /><path stroke="#fff" strokeWidth="7" d="m86 120 68 80m0-80-68 80" />
            <circle cx="120" cy="66" r="17" fill="#fff" /><circle cx="120" cy="66" r="10" fill="#7a2415" />
          </symbol>
          <symbol id="farm-tree" viewBox="0 0 100 150">
            <path fill="#8a5a30" d="M44 90h12v60H44z" /><circle cx="50" cy="55" r="44" fill="#4ea03c" /><path fill="#3b8434" d="M50 99a44 44 0 0 0 40-62c-6 30-34 44-72 48a44 44 0 0 0 32 14z" />
          </symbol>
          <symbol id="farm-rice" viewBox="0 0 60 90">
            <path fill="none" stroke="#5a9c2c" strokeWidth="5" strokeLinecap="round" d="M30 90C30 60 24 40 8 26M30 90c0-34 4-52 20-66M30 90V18" />
            <g fill="#f4c33c"><ellipse cx="8" cy="22" rx="5" ry="10" transform="rotate(-35 8 22)" /><ellipse cx="30" cy="12" rx="5" ry="11" /><ellipse cx="51" cy="20" rx="5" ry="10" transform="rotate(35 51 20)" /></g>
          </symbol>
        </defs>
      </svg>
      <svg className="farm-desk" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice">
        <rect width="1440" height="900" fill="url(#farm-sky)" />
        <circle cx="1130" cy="230" r="120" fill="#fff3b8" opacity=".6" /><circle cx="1130" cy="230" r="74" fill="#ffd23f" />
        <Use id="cloud" x={90} y={170} w={250} h={107} className="farm-cloud" /><Use id="cloud" x={1190} y={290} w={170} h={73} className="farm-cloud is-slow" /><Use id="cloud" x={330} y={320} w={150} h={64} className="farm-cloud is-slow" />
        <path fill="#c9e9a4" d={FAR} />
        <Use id="tree" x={1000} y={520} w={110} h={165} /><Use id="tree" x={60} y={480} w={110} h={165} /><Use id="tree" x={165} y={530} w={80} h={120} />
        <path fill="url(#farm-near)" d={NEAR} />
        <Use id="barn" x={1090} y={452} w={270} h={225} />
        <path fill="url(#farm-front)" d="M0 830c300-60 560-40 800-25s420 5 640-30v225H0z" />
        <Animals x={-10} y={560} k={0.72} />
        <Rice n={20} span={1500} y={825} h={85} />
      </svg>
      <svg className="farm-phone" viewBox="94 0 412 1000" preserveAspectRatio="xMidYMax meet">
        <rect x="-600" width="1800" height="1000" fill="url(#farm-sky)" />
        <g transform="translate(-420 100)"><path fill="#c9e9a4" d={FAR} /><path fill="url(#farm-near)" d={NEAR} /></g>
        <path fill="url(#farm-front)" d="M-600 930h600c200-40 400-30 600-10h600v80H-600z" />
        <Animals x={75} y={808} k={0.4} />
        <Use id="barn" x={374} y={836} w={126} h={105} />
        <g transform="translate(-450)"><Rice n={12} span={1500} y={945} h={55} /></g>
      </svg>
    </div>
  );
}
