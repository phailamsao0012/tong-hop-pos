// Gửi ảnh báo cáo đã ghép: gom mọi ảnh của từng người trong một lượt, cuối lượt gửi 1 ảnh mỗi người (plan 2026-12-17-gop-anh-zalo).
import { saveMorningImage } from '@/lib/zalo/morning-store';
import { queuePhoto } from '@/lib/zalo/photo-wait';
import { webOrigin } from '@/lib/notify/origin';
import { logMessage } from '@/lib/zalo/zalo-chat';
import { GOP_KEY, chiaAnh, noiChu, parseGop, tachBot, type GopImage, type GopSettings } from '@/lib/zalo/gop';
import type { BotId } from '@/lib/chat/bot';
import { HAN_MUC, HAN_MUC_BAO, danhDauDaBao, loadHanMuc } from '@/lib/zalo/han-muc';
import { num } from '@/lib/zalo/boss-report';
import type { MorningReport } from '@/lib/zalo/morning-report';
import type { BossSlotReport } from '@/lib/zalo/slot-report';
import type { BossImage } from '@/lib/zalo/boss-report';
import type { GoiReport } from '@/lib/zalo/goi/danh-muc';
import type { BaoCao } from '@/lib/chat/the-bao-cao';
import { locPhan, type BotCaiDatMap, type LanGui } from '@/lib/chat/bot-cai-dat';
import { THE_KEY, theBat, theBaoCao } from '@/lib/zalo/the-bao-cao';
import { theTeam } from '@/lib/zalo/the-team';
import { loadTat } from '@/lib/zalo/tat-bot';
import type { CachToi } from '@/lib/zalo/so-moc';
import type { Contact } from '@/lib/zalo/zalo-work';

export type PhanReport = MorningReport | BossSlotReport | BossImage | GoiReport;
/** Một ảnh con. text: bản chữ đầy đủ (thay ảnh khi Zalo không nhận ảnh); kemChu: người nhận chọn "ảnh + chữ" thì chữ đi kèm chú thích.
 *  roi: chú thích khi tắt ghép (thiếu thì dùng text). the: báo cáo tự chọn dạng thẻ cho người nhận trong app (lib/zalo/the-team.ts), các trang ảnh của
 *  cùng một báo cáo dùng chung một mảng nên chỉ gửi một lần. Báo cáo sếp và báo cáo team tự dựng thẻ từ report.
 *  caCongTy: báo cáo tự chọn của gói xem cả công ty (lib/zalo/goi/danh-muc.ts caCongTy); thẻ của nó trùng số với thẻ báo cáo theo giờ cùng bot.
 *  khoa: tên phần này trong sổ mốc (lib/zalo/so-moc.ts), "<phần>:<mã>"; thiếu = gửi ngay theo lệnh, không ghi sổ. */
export type Phan = { report: PhanReport; text: string; label: string; kemChu?: boolean; roi?: string; the?: BaoCao[]; caCongTy?: boolean; khoa?: string };
/** Bot gửi một ảnh trong app: ảnh sếp theo trang, ảnh team theo bộ phận, ảnh tự chọn theo bộ phận duy nhất của nó (nhiều bộ phận → Tổng quan). */
export function botCua(r: PhanReport): BotId {
  if (!('kind' in r)) return r.dept === 'cskh' ? 'cskh' : 'sale';
  if (r.kind === 'bossReport') return r.page ?? 'tong';
  if (r.kind === 'goi') {
    const depts = new Set(r.blocks.map((b) => b.dept).filter((d) => d && d !== 'canhbao'));
    return depts.size === 1 ? ([...depts][0] as BotId) : 'tong';
  }
  return 'tong';
}
type Photo = (chatId: string, photoUrl: string, caption: string, bot?: BotId) => Promise<boolean>;
/** bots, kieu: bot của từng phần và cách đã gửi, để ghi sổ "đã gửi" của trang cài đặt bot. */
export type KetQua = { contact: Contact; labels: string[]; photo: boolean; bots: BotId[]; kieu: LanGui['kieu'] };

export async function loadGop(db: D1Database): Promise<GopSettings> {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(GOP_KEY).first<{ value: string }>().catch(() => null);
  return parseGop(row?.value);
}
/** "Báo cáo 12h · 17/12" (G2: chú thích đúng 1 dòng). */
export const chuThich = (gio: string, day: string) => `Báo cáo ${gio} · ${day.slice(8, 10)}/${day.slice(5, 7)}`;

/** chuThich: dòng chú thích chung của lượt. Tắt ghép (on=false) thì gửi từng ảnh với chữ đầy đủ như trước. */
export function gomAnh(o: { db: D1Database; now: number; settings: GopSettings; chuThich: string; photo: Photo; sendText: (c: Contact, text: string, bot?: BotId) => Promise<unknown>;
  /** Người chỉ nhận trong app (lib/zalo/kenh.ts chiNhanApp): không ghép, mỗi phần một tin từ bot của phần đó, chú thích 1 dòng, không tính vào trần lượt gửi Zalo. */
  tach?: (c: Contact) => boolean;
  /** Cài đặt từng bot (lib/chat/bot-cai-dat.ts): bot tắt thì bỏ phần của nó, mục tắt không vào thẻ, kiểu 'anh' thì gửi ảnh. Thiếu = như mặc định. */
  bots?: BotCaiDatMap;
  /** Gửi báo cáo sếp dạng thẻ số thay ảnh cho người của `tach` (22/12/2026); false hoặc lỗi thì gửi ảnh như cũ. */ the?: (chatId: string, b: BaoCao) => Promise<boolean>;
  /** Trần số lần gửi của lượt (tick: 30): conLuot = còn được gửi không, dem = vừa gửi được 1 ảnh. */ conLuot?: () => boolean; dem?: () => void;
  /** Sổ mốc (lib/zalo/so-moc.ts), khoá "<chat_id>|<khoa của phần>": đã nhận ở lần trước của cùng giờ thì bỏ, vừa tới tay thì ghi ngay. */
  so?: { da: (khoa: string) => CachToi | undefined; ghi: (khoa: string, cach: CachToi) => Promise<void> };
  /** Một phần chưa gửi được vì lỗi (lưu ảnh, đọc ghi dữ liệu); không gọi khi phần đó đã vào hàng chờ gửi lại. */ loi?: (c: Contact, phan: Phan) => void }) {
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
  /** kq: 'gui' = đã gửi thẻ; 'bo' = trang ảnh sau của báo cáo đã gửi thẻ, hoặc thẻ tự chọn trùng hết với thẻ theo giờ vừa gửi; false = không dựng được thẻ
   *  hay gửi thẻ lỗi, gửi ảnh như cũ. con: các thẻ dựng được mà chưa tới, để dành khi ảnh cũng không tới. daGui: kết quả gửi thẻ của từng mảng `the`, riêng từng người.
   *  chung: các bot vừa gửi thẻ báo cáo theo giờ đủ mọi mục cho người này trong lượt. Gói xem cả công ty thì thẻ tự chọn của bot đó cùng số, khác cách
   *  trình bày, nên không gửi thêm (sếp nhận 2 thẻ mỗi bot cùng phút, 23/12/2026). Bot nào chưa có thẻ theo giờ trong lượt thì thẻ tự chọn vẫn gửi. */
  let the: Promise<boolean> | null = null;
  type KqThe = { kq: 'gui' | 'bo' | false; con: BaoCao[] };
  /** Người này đã có thẻ của phần này. Thẻ theo giờ bị tắt bớt mục ở cài đặt bot thì không còn đủ số của thẻ tự chọn: không tính là trùng. */
  const daCoThe = ({ report: r, the: goi }: Phan, daGui: Map<object, boolean>, chung: Set<BotId>) => {
    if (goi) daGui.set(goi, true);
    else if ('kind' in r && r.kind === 'bossReport' && r.page && (o.bots?.[r.page].phan.every((p) => p.bat) ?? true)) chung.add(r.page);
  };
  const guiThe = async (chatId: string, p: Phan, daGui: Map<object, boolean>, chung: Set<BotId>): Promise<KqThe> => {
    const { report: r, the: goi, caCongTy } = p, khong: KqThe = { kq: false, con: [] };
    if (!o.the) return khong;
    if (goi && daGui.has(goi)) return daGui.get(goi) ? { ...khong, kq: 'bo' } : khong;
    if (o.bots?.[botCua(r)].kieu === 'anh') return khong;
    const ds = () => {
      if (goi) return o.bots ? goi.filter((b) => o.bots![b.loai].bat) : goi;
      if (!('kind' in r)) return [theTeam(r)];
      if (r.kind !== 'bossReport' || !r.page) return [];
      const b = theBaoCao(r.data, r.page), gon = o.bots ? locPhan(b, o.bots[r.page]) : b;
      return gon ? [gon] : [];
    };
    the ??= db.prepare('SELECT value FROM app_settings WHERE key=?').bind(THE_KEY).first<{ value: string }>().then((x) => (x ? theBat(x.value) : true), () => true);
    if (!(await the)) return khong;
    let ok = false, trung = false, con: BaoCao[] = [];
    try {
      let list = ds();
      if (goi && caCongTy && list.length) { const khac = list.filter((b) => !chung.has(b.loai)); trung = !khac.length; list = khac; }
      con = list;
      ok = trung || list.length > 0;
      while (con.length) { if (!(await o.the(chatId, con[0]))) { ok = false; break; } con = con.slice(1); }
    } catch (e) { ok = false; console.error('zalo gop: gửi thẻ báo cáo lỗi, gửi ảnh thay', e instanceof Error ? e.message : e); }
    if (ok) daCoThe(p, daGui, chung);
    else if (goi) daGui.set(goi, false);
    return ok ? { kq: trung ? 'bo' : 'gui', con: [] } : { kq: false, con };
  };
  const khoaCua = (c: Contact, p: Phan) => (o.so && p.khoa ? `${c.chat_id}|${p.khoa}` : null);
  const daCo = (c: Contact, p: Phan) => { const k = khoaCua(c, p); return k ? o.so!.da(k) : undefined; };
  const daToi = async (c: Contact, p: Phan, cach: CachToi) => { const k = khoaCua(c, p); if (k) await o.so!.ghi(k, cach); };
  return {
    them(c: Contact, phan: Phan) {
      if (!c.chat_id) return;
      // Bot tắt: bỏ phần của bot đó. Báo cáo tự chọn nhiều bộ phận thì từng thẻ xét riêng ở guiThe.
      if (o.bots && !(phan.the ? phan.the.some((b) => o.bots![b.loai].bat) : o.bots[botCua(phan.report)].bat)) return;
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
        if (o.tach?.(c)) {
          const daGui = new Map<object, boolean>(), chung = new Set<BotId>();
          // Báo cáo tự chọn của gói xem cả công ty xét sau cùng (tick vốn thêm nó sau cùng), để biết bot nào đã có thẻ theo giờ trong lượt.
          const sau = (x: Phan) => !!x.the && !!x.caCongTy, xep = [...co.filter((x) => !sau(x)), ...co.filter(sau)];
          const ds = tachBot(xep.map((x) => ({ ...x, bot: botCua(x.report), team: 'kind' in x.report ? '' : x.report.team })));
          const chuThich = (p: Phan, duoi: string) => [`${o.chuThich}${duoi}`, ...(p.kemChu ? [p.text] : [])].join('\n').slice(0, 2000);
          for (const { phan: p, duoi } of ds) {
            const cu = daCo(c, p);
            // Đã nhận ở lần trước của cùng giờ. Thẻ đã tới (hoặc đang chờ gửi lại) vẫn tính như vừa gửi: trang ảnh sau và thẻ tự chọn cùng số không gửi thêm.
            if (cu) { if (cu === 'the' || cu === 'cho-the') daCoThe(p, daGui, chung); continue; }
            try {
              const { kq, con } = await guiThe(c.chat_id!, p, daGui, chung);
              if (kq) {
                await daToi(c, p, 'the');
                if (kq === 'bo') continue;
                if (c.kind !== 'boss') await logMessage(db, { contactId: c.id, dir: 'out', kind: 'text', body: `[Thẻ ${p.label}]\n${p.text}`.slice(0, 2000), delivered: true, now });
                out.push({ contact: c, labels: [p.label], photo: true, bots: [p.bot], kieu: 'the' }); continue;
              }
              const id = await save(p.report);
              const caption = chuThich(p, duoi);
              const ok = await photo(c.chat_id!, `${webOrigin()}/api/zalo/anh/${id}`, caption, p.bot), ghi = { contactId: c.id, body: `[Ảnh ${p.label}]\n${caption}` };
              if (ok) { await daToi(c, p, 'anh'); if (c.kind !== 'boss') await logMessage(db, { ...ghi, dir: 'out', kind: 'text', delivered: true, now }); }
              // Cả thẻ lẫn ảnh đều không tới: máy chủ chat đang hỏng. Giữ lại gửi sau (lib/zalo/photo-wait.ts), lúc đó vẫn gửi thẻ trước. Bot Zalo đang tắt thì
              // leader cũng vậy, vì bản chữ không còn đường nào khác để tới.
              else if (c.kind === 'boss' || await loadTat(db)) {
                // Báo cáo tự chọn dài nhiều trang ảnh: các trang sau đi theo trang đầu, để lúc gửi lại mà phải dùng ảnh thì vẫn đủ trang.
                const sau = con.length && p.the ? await Promise.all(ds.filter((x) => x.phan !== p && x.phan.the === p.the).map(async (x) => ({ imageId: await save(x.phan.report), caption: chuThich(x.phan, x.duoi) }))) : [];
                if (!await queuePhoto(db, { imageId: id, chatId: c.chat_id!, caption, label: p.label, first: now, bot: p.bot, ...(con.length ? { the: con } : {}), ...(sau.length ? { sau } : {}), ...(c.kind !== 'boss' ? { ghi } : {}) }, now)) throw new Error('không ghi được hàng chờ');
                if (con.length) daCoThe(p, daGui, chung);
                await daToi(c, p, con.length ? 'cho-the' : 'cho-anh');
              } else { for (const t of noiChu([p.text])) await o.sendText(c, t, p.bot); await daToi(c, p, 'chu'); }
              out.push({ contact: c, labels: [p.label], photo: ok, bots: [p.bot], kieu: 'anh' });
            } catch (e) { console.error('zalo gop: gửi ảnh vào app lỗi', e instanceof Error ? e.message : e); if (!daCo(c, p)) o.loi?.(c, p); }
          }
          continue;
        }
        const thieu = co.filter((p) => !daCo(c, p));
        const nhoms = chiaAnh(settings.on ? [...thieu.filter((p) => !p.nho), ...thieu.filter((p) => p.nho)] : thieu, settings);
        for (const [i, nhom] of nhoms.entries()) {
          // Hết lượt gửi của phút này: phần còn lại để phút sau (có sổ mốc), người nhận trong app vẫn gửi tiếp vì không tính vào trần.
          if (o.conLuot && !o.conLuot()) { for (const p of nhoms.slice(i).flat()) o.loi?.(c, p); break; }
          try {
            const id = await anhCua(nhom), chu = nhom.filter((p) => p.kemChu).map((p) => p.text);
            const caption = (settings.on ? [`${o.chuThich}${nhoms.length > 1 ? ` (${i + 1}/${nhoms.length})` : ''}`, ...chu].join('\n') : nhom[0].roi ?? nhom[0].text).slice(0, 2000);
            const labels = nhom.map((p) => p.label), label = settings.on ? o.chuThich.replace(/^Báo cáo /, '') : labels[0];
            const ok = await photo(c.chat_id!, `${webOrigin()}/api/zalo/anh/${id}`, caption);
            if (ok) { o.dem?.(); for (const p of nhom) await daToi(c, p, 'anh'); if (c.kind !== 'boss') await logMessage(db, { contactId: c.id, dir: 'out', kind: 'text', body: `[Ảnh ${settings.on ? 'báo cáo ' : ''}${label}]\n` + caption, delivered: true, now }); }
            // Sếp: giữ ảnh gửi lại (lib/zalo/photo-wait.ts). Leader / nhân viên: gửi bản chữ như trước.
            else if (c.kind === 'boss') { if (!await queuePhoto(db, { imageId: id, chatId: c.chat_id!, caption, label, first: now }, now)) throw new Error('không ghi được hàng chờ'); }
            else for (const t of noiChu(nhom.map((p) => p.text))) await o.sendText(c, t);
            if (!ok) for (const p of nhom) await daToi(c, p, c.kind === 'boss' ? 'cho-anh' : 'chu');
            out.push({ contact: c, labels, photo: ok, bots: [...new Set(nhom.map((p) => botCua(p.report)))], kieu: 'anh' });
          } catch (e) { console.error('zalo gop: gửi ảnh ghép lỗi', e instanceof Error ? e.message : e); for (const p of nhom) if (!daCo(c, p)) o.loi?.(c, p); }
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
