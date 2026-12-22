import { env } from 'cloudflare:workers';
import { ImageResponse } from 'next/og';
import { loadMorningImage } from '@/lib/zalo/morning-store';
import {
  MORNING_IMAGE_WIDTH,
  MorningImage,
  morningImageHeight,
} from '@/app/zalo-morning-image';
import { BossSlotImage, SLOT_IMAGE_WIDTH, bossSlotImageHeight } from '@/app/zalo-slot-image';
import { BOSS_IMAGE_WIDTH, BossImageView, bossImageHeight, bossSpCodes } from '@/app/zalo-boss-image';
import { loadSpIcons } from '@/app/zalo-sp-icons';
import type { MorningReport } from '@/lib/zalo/morning-report';
import type { BossSlotReport } from '@/lib/zalo/slot-report';
import type { BossImage } from '@/lib/zalo/boss-report';
import { GoiImageView } from '@/app/zalo-goi-image';
import { GOI_IMAGE_WIDTH, goiHeight } from '@/lib/zalo/goi/trang';
import type { GoiReport } from '@/lib/zalo/goi/danh-muc';
import { veAnhGop, type GopPart } from '@/app/zalo-gop-image';
import { xepGop, type GopImage } from '@/lib/zalo/gop';

// Ảnh báo cáo 8h cho Zalo tải (không đăng nhập; mã ngẫu nhiên, hết hạn sau 3 ngày — xem lib/zalo/morning-store.ts).
// Phông Be Vietnam Pro (giấy phép OFL) tải từ Google Fonts, giữ trong bộ nhớ của tiến trình.
const FONTS = [
  [
    400,
    'https://fonts.gstatic.com/s/bevietnampro/v12/QdVPSTAyLFyeg_IDWvOJmVES_Eww.ttf',
  ],
  [
    600,
    'https://fonts.gstatic.com/s/bevietnampro/v12/QdVMSTAyLFyeg_IDWvOJmVES_HToIV8y.ttf',
  ],
  [
    700,
    'https://fonts.gstatic.com/s/bevietnampro/v12/QdVMSTAyLFyeg_IDWvOJmVES_HSMIF8y.ttf',
  ],
] as const;
let fonts: Promise<
  {
    name: string;
    data: ArrayBuffer;
    weight: 400 | 600 | 700;
    style: 'normal';
  }[]
> | null = null;
const loadFonts = () =>
  (fonts ??= Promise.all(
    FONTS.map(async ([weight, url]) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error('font');
      return {
        name: 'Be Vietnam Pro',
        data: await res.arrayBuffer(),
        weight,
        style: 'normal' as const,
      };
    }),
  ).catch((e: unknown) => {
    fonts = null;
    throw e;
  }));

// Ảnh đã vẽ giữ trong bộ nhớ 30 phút (17/11/2026): lúc 12h / 17h web bận, Zalo tải ảnh quá lâu nên từ chối và chỉ còn tin chữ.
// Bot gọi trước một lần để vẽ sẵn (lib/zalo/zalo.ts sendZaloPhoto), lúc Zalo tải thì trả ngay. Mã ảnh ngẫu nhiên, nội dung không đổi.
// Giữ cả lượt đang vẽ, hai lượt tải cùng lúc thì vẽ một lần. Các phần của ảnh ghép giữ riêng: nhiều người chung một trang thì vẽ một lần.
const PNG_TTL = 30 * 60000, PNG_MAX = 80;
const drawn = new Map<string, { png: Promise<ArrayBuffer>; at: number }>();
function giu(key: string, ve: () => Promise<ArrayBuffer>): Promise<ArrayBuffer> {
  const now = Date.now(), hit = drawn.get(key);
  if (hit && now - hit.at < PNG_TTL) return hit.png;
  for (const [k, v] of drawn) if (now - v.at >= PNG_TTL) drawn.delete(k);
  while (drawn.size >= PNG_MAX) drawn.delete(drawn.keys().next().value!);
  const png = ve().catch((e: unknown) => { if (drawn.get(key)?.png === png) drawn.delete(key); throw e; });
  drawn.set(key, { png, at: now });
  return png;
}
const ve = async (v: GopPart) => new ImageResponse(v.node, { width: v.width, height: v.height, fonts: await loadFonts() }).arrayBuffer();
const png = (body: ArrayBuffer) => new Response(body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=86400' } });

type Report = MorningReport | BossSlotReport | BossImage | GoiReport;
/** Một ảnh báo cáo: khung vẽ và kích thước. gop: đang nằm trong ảnh ghép (chân ảnh sếp bỏ chữ "Ảnh n/5"). */
async function partOf(report: Report, origin: string, gop: boolean): Promise<GopPart> {
  if ('kind' in report && report.kind === 'goi') return { node: <GoiImageView r={report} />, width: GOI_IMAGE_WIDTH, height: goiHeight(report) };
  if ('kind' in report && report.kind === 'bossReport') {
    const img = gop ? { ...report, data: { ...report.data, gop: true } } : report;
    return { node: <BossImageView img={img} spIcons={report.page === 'mkt' ? await loadSpIcons(origin, bossSpCodes(report.data)) : undefined} />, width: BOSS_IMAGE_WIDTH, height: bossImageHeight(report) };
  }
  if ('kind' in report && report.kind === 'bossSlot') return { node: <BossSlotImage r={report} />, width: SLOT_IMAGE_WIDTH, height: bossSlotImageHeight(report) };
  return { node: <MorningImage r={report as MorningReport} />, width: MORNING_IMAGE_WIDTH, height: morningImageHeight(report as MorningReport) };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = (await params).id, san = drawn.get(id);
  if (san && Date.now() - san.at < PNG_TTL) return png(await san.png);
  const report = await loadMorningImage<Report | GopImage>(env.DB, id);
  if (!report) return new Response('Ảnh đã hết hạn.', { status: 404 });
  const origin = new URL(request.url).origin;
  if (!('kind' in report) || report.kind !== 'gop') return png(await giu(id, async () => ve(await partOf(report as Report, origin, false))));
  const con: { id: string; part: GopPart }[] = [];
  for (const x of report.ids) { const r = await loadMorningImage<Report>(env.DB, x); if (r) con.push({ id: x, part: await partOf(r, origin, true) }); }
  if (!con.length) return new Response('Ảnh đã hết hạn.', { status: 404 });
  return png(await giu(id, async () => {
    const at = xepGop(con.map((c) => ({ w: c.part.width, h: c.part.height })), report.cols);
    const out = await veAnhGop(con.map((c) => c.part), at, (p, i, scale) => giu(`${con[i].id}@${scale}`, () => ve(p)));
    return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
  }));
}
