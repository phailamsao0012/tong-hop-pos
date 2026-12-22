// Gửi ảnh báo cáo đã ghép: gom mọi ảnh của từng người trong một lượt, cuối lượt gửi 1 ảnh mỗi người (plan 2026-12-17-gop-anh-zalo).
import { saveMorningImage } from '@/lib/zalo/morning-store';
import { queuePhoto } from '@/lib/zalo/photo-wait';
import { webOrigin } from '@/lib/notify/origin';
import { logMessage } from '@/lib/zalo/zalo-chat';
import { GOP_KEY, chiaAnh, noiChu, parseGop, type GopImage, type GopSettings } from '@/lib/zalo/gop';
import { HAN_MUC, HAN_MUC_BAO, danhDauDaBao, loadHanMuc } from '@/lib/zalo/han-muc';
import { num } from '@/lib/zalo/boss-report';
import type { MorningReport } from '@/lib/zalo/morning-report';
import type { BossSlotReport } from '@/lib/zalo/slot-report';
import type { BossImage } from '@/lib/zalo/boss-report';
import type { GoiReport } from '@/lib/zalo/goi/danh-muc';
import type { Contact } from '@/lib/zalo/zalo-work';

export type PhanReport = MorningReport | BossSlotReport | BossImage | GoiReport;
/** Một ảnh con. text: bản chữ đầy đủ (thay ảnh khi Zalo không nhận ảnh); kemChu: người nhận chọn "ảnh + chữ" thì chữ đi kèm chú thích.
 *  roi: chú thích khi tắt ghép (thiếu thì dùng text). */
export type Phan = { report: PhanReport; text: string; label: string; kemChu?: boolean; roi?: string };
type Photo = (chatId: string, photoUrl: string, caption: string) => Promise<boolean>;
export type KetQua = { contact: Contact; labels: string[]; photo: boolean };

export async function loadGop(db: D1Database): Promise<GopSettings> {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(GOP_KEY).first<{ value: string }>().catch(() => null);
  return parseGop(row?.value);
}
/** "Báo cáo 12h · 17/12" (G2: chú thích đúng 1 dòng). */
export const chuThich = (gio: string, day: string) => `Báo cáo ${gio} · ${day.slice(8, 10)}/${day.slice(5, 7)}`;

/** chuThich: dòng chú thích chung của lượt. Tắt ghép (on=false) thì gửi từng ảnh với chữ đầy đủ như trước. */
export function gomAnh(o: { db: D1Database; now: number; settings: GopSettings; chuThich: string; photo: Photo; sendText: (c: Contact, text: string) => Promise<unknown>;
  /** Trần số lần gửi của lượt (tick: 30): conLuot = còn được gửi không, dem = vừa gửi được 1 ảnh. */ conLuot?: () => boolean; dem?: () => void }) {
  const { db, now, settings, photo } = o;
  const list = new Map<string, { c: Contact; phan: Phan[] }>();
  // Ảnh con và ảnh ghép dùng chung giữa nhiều người thì chỉ lưu một lần (vẽ cũng một lần).
  const saved = new Map<object, string>(), gops = new Map<string, string>();
  const save = async (r: PhanReport) => { let id = saved.get(r); if (!id) { id = await saveMorningImage(db, r, now); saved.set(r, id); } return id; };
  const anhCua = async (nhom: Phan[]) => {
    const ids: string[] = [];
    for (const p of nhom) ids.push(await save(p.report));
    if (ids.length === 1) return ids[0];
    const key = ids.join(',');
    let id = gops.get(key);
    if (!id) { id = await saveMorningImage(db, { kind: 'gop', cols: settings.cols, ids } satisfies GopImage, now); gops.set(key, id); }
    return id;
  };
  return {
    them(c: Contact, phan: Phan) {
      if (!c.chat_id) return;
      const x = list.get(c.chat_id) ?? { c, phan: [] };
      // Hai dòng danh bạ chung một Zalo: gộp một ảnh, có dòng sếp thì tính là sếp.
      if (c.kind === 'boss') x.c = c;
      x.phan.push(phan); list.set(c.chat_id, x);
    },
    async gui(): Promise<KetQua[]> {
      const out: KetQua[] = [];
      for (const { c, phan } of list.values()) {
        // Ảnh lớn (sếp, tự chọn) lên trước, ảnh team nằm dưới như ảnh mẫu.
        const co = phan.map((p) => ({ ...p, nho: !('kind' in p.report) }));
        const nhoms = chiaAnh(settings.on ? [...co.filter((p) => !p.nho), ...co.filter((p) => p.nho)] : co, settings);
        for (const [i, nhom] of nhoms.entries()) {
          if (o.conLuot && !o.conLuot()) return out;
          try {
            const id = await anhCua(nhom), chu = nhom.filter((p) => p.kemChu).map((p) => p.text);
            const caption = (settings.on ? [`${o.chuThich}${nhoms.length > 1 ? ` (${i + 1}/${nhoms.length})` : ''}`, ...chu].join('\n') : nhom[0].roi ?? nhom[0].text).slice(0, 2000);
            const labels = nhom.map((p) => p.label), label = settings.on ? o.chuThich.replace(/^Báo cáo /, '') : labels[0];
            const ok = await photo(c.chat_id!, `${webOrigin()}/api/zalo/anh/${id}`, caption);
            if (ok) { o.dem?.(); if (c.kind !== 'boss') await logMessage(db, { contactId: c.id, dir: 'out', kind: 'text', body: `[Ảnh ${settings.on ? 'báo cáo ' : ''}${label}]\n` + caption, delivered: true, now }); }
            // Sếp: giữ ảnh gửi lại (lib/zalo/photo-wait.ts). Leader / nhân viên: gửi bản chữ như trước.
            else if (c.kind === 'boss') await queuePhoto(db, { imageId: id, chatId: c.chat_id!, caption, label, first: now }, now);
            else for (const t of noiChu(nhom.map((p) => p.text))) await o.sendText(c, t);
            out.push({ contact: c, labels, photo: ok });
          } catch (e) { console.error('zalo gop: gửi ảnh ghép lỗi', e instanceof Error ? e.message : e); }
        }
      }
      list.clear();
      return out;
    },
  };
}

/** Sắp hết hoặc đã hết hạn mức tháng: báo người trong baoCho một tin trên app, mỗi mức một lần mỗi tháng. */
export async function baoHanMuc(db: D1Database, now: number, settings: GopSettings, app: (userId: string, msg: { text: string; tomTat: string }) => Promise<boolean>) {
  if (!settings.baoCho.length) return;
  const q = await loadHanMuc(db, now);
  const muc = q.until ? 'het' : q.sent >= HAN_MUC_BAO ? 'bao' : null;
  if (!muc || q.told?.includes(muc)) return;
  await danhDauDaBao(db, now, muc);
  const text = muc === 'het'
    ? `Bot Zalo đã hết hạn mức tin tháng này (${num(HAN_MUC)} tin). Báo cáo Zalo tạm dừng tới đầu tháng sau, trong thời gian này xem trên app hoặc web.`
    : `Bot Zalo đã gửi ${num(q.sent)} / ${num(HAN_MUC)} tin tháng này. Gần hết thì chỉ còn gửi ảnh cho sếp, leader tạm dừng.`;
  for (const id of settings.baoCho) await app(id, { text, tomTat: 'Hạn mức tin Zalo' }).catch(() => false);
}
