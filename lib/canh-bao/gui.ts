// Bộ xét và gửi cảnh báo theo giờ (28/12/2026). Chỉ gửi vào app qua Bot Cảnh báo, không gửi Zalo.
import { botGuiNgay } from '@/lib/chat/bot-cai-dat';
import { docCanhBao, docNguoiNhan } from '@/lib/canh-bao/kho';
import { DA_GUI_KEY, gopTin, khungCua, phutTre, nguongCua, soanTin, type CanhBao, type CauHinhCb, type TinCb } from '@/lib/canh-bao/luat';
import { soNguoi } from '@/lib/canh-bao/so';
import { theCanhBao } from '@/lib/canh-bao/the';
import { theCua, type BaoCao } from '@/lib/chat/the-bao-cao';
import { loadBotCaiDat, loadBotChay } from '@/lib/zalo/bot-kho';
import { sendToApp, type AppSend } from '@/lib/zalo/kenh';
import { tomTatOf } from '@/lib/zalo/kenh-ten';
import { THE_KEY, theBat } from '@/lib/zalo/the-bao-cao';

/** da: `cảnh báo|giờ|tài khoản` đã gửi trong ngày. */
type SoGui = { ngay: string; da: string[] };
function docSo(value: string | null | undefined, ngay: string): SoGui {
  try { const v = JSON.parse(value ?? 'null') as SoGui | null; if (v?.ngay === ngay && Array.isArray(v.da)) return { ngay, da: v.da.filter((x) => typeof x === 'string') }; } catch { /* hỏng: coi như chưa gửi gì hôm nay */ }
  return { ngay, da: [] };
}
const ghiSo = (db: D1Database, so: SoGui, luc: string) => db.prepare('INSERT INTO app_settings(key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at').bind(DA_GUI_KEY, JSON.stringify(so), luc).run();

export const tinCuaCanhBao = async (db: D1Database, c: CauHinhCb, a: CanhBao, today: string, now: number): Promise<TinCb[]> => {
  const [ds, nhan] = await Promise.all([soNguoi(db, a.chiSo, a.boPhan, a.pos, today, now), docNguoiNhan(db)]);
  return soanTin(a, nguongCua(c, a), ds, nhan);
};

const docTheBat = async (db: D1Database) => theBat((await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(THE_KEY).first<{ value: string }>())?.value);
/** Gửi thẻ khi cảnh báo có thẻ; máy chủ chat không nhận thẻ thì gửi chữ, để không mất cảnh báo. Thông báo màn khoá không có tên ai. */
async function guiMot(gui: AppSend, uid: string, text: string, the: BaoCao | null, tenBot: string): Promise<boolean> {
  // Máy lấy tiêu đề thẻ làm tiêu đề thông báo, nên thân chỉ còn số: "Dưới 38%: 6 người".
  const o = the?.muc[0].kieu === 'o' ? the.muc[0].o : [];
  if (the && await gui(uid, { zbs: theCua(the, tenBot), tomTat: o.map((x) => `${x.nhan}: ${x.so}`).join(' · '), bot: 'canh-bao' }).catch(() => false)) return true;
  return gui(uid, { text: text.slice(0, 2000), tomTat: tomTatOf(text), bot: 'canh-bao' }).catch(() => false);
}

const THU_LAI_PHUT = 3;
let dangChay = false;
/** Gọi mỗi phút từ cron. Mỗi người nhận tối đa một tin cho một cảnh báo ở một giờ; gửi chưa tới thì phút sau thử lại, sau 3 phút thì bỏ. */
export async function luotCanhBao(db: D1Database, now = Date.now(), gui: AppSend = sendToApp): Promise<number> {
  if (dangChay) return 0;
  dangChay = true;
  try {
    const vn = new Date(now + 7 * 3600_000).toISOString(), ngay = vn.slice(0, 10), gio = vn.slice(11, 16);
    const { cauHinh } = await docCanhBao(db);
    const toi = cauHinh.ds.flatMap((a) => { const khung = khungCua(a, gio); return khung ? [{ a, khung }] : []; });
    if (!toi.length) return 0;
    const bot = (await loadBotChay(db, now))['canh-bao'];
    if (!botGuiNgay(bot, ngay)) return 0;
    const coThe = await docTheBat(db);
    const so = docSo((await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(DA_GUI_KEY).first<{ value: string }>())?.value, ngay), da = new Set(so.da);
    let dem = 0;
    for (const { a, khung } of toi) {
      const xong = `${a.id}|${khung}|*`;
      if (da.has(xong)) continue;
      let du = true;
      for (const t of gopTin(await tinCuaCanhBao(db, cauHinh, a, ngay, now))) {
        const khoa = `${a.id}|${khung}|${t.uid}`;
        if (da.has(khoa)) continue;
        // Ghi sổ trước khi gửi: web tắt giữa chừng thì thà thiếu một tin còn hơn gửi trùng.
        da.add(khoa); await ghiSo(db, { ngay, da: [...da] }, new Date(now).toISOString());
        const ok = await guiMot(gui, t.uid, t.text, coThe ? theCanhBao(a, nguongCua(cauHinh, a), t, ngay, khung) : null, bot.ten);
        if (ok) dem++; else { du = false; da.delete(khoa); }
      }
      // Người chưa mở app lần nào thì gửi luôn hỏng: thử vài phút rồi thôi, không tính lại số suốt cả khung.
      if (du || phutTre(khung, gio) >= THU_LAI_PHUT) da.add(xong);
      await ghiSo(db, { ngay, da: [...da] }, new Date(now).toISOString());
    }
    return dem;
  } finally { dangChay = false; }
}
/** "Gửi thử cho tôi": đúng tin của lượt này nhưng chỉ tới người bấm, đầu tin [Thử]. Mỗi loại người nhận một tin mẫu. */
export async function guiThu(db: D1Database, c: CauHinhCb, a: CanhBao, tin: readonly TinCb[], uid: string, now = Date.now(), gui: AppSend = sendToApp): Promise<{ gui: number; hong: number }> {
  const mau = (['nhan_vien', 'leader', 'sep'] as const).flatMap((v) => tin.find((t) => t.vai === v) ?? []), ten = { nhan_vien: 'nhân viên', leader: 'leader, mentor', sep: 'sếp' };
  const vn = new Date(now + 7 * 3600_000).toISOString(), [coThe, bots] = await Promise.all([docTheBat(db), loadBotCaiDat(db)]);
  let gui_ = 0;
  for (const t of mau) {
    const the = coThe ? theCanhBao(a, nguongCua(c, a), t, vn.slice(0, 10), vn.slice(11, 16)) : null;
    if (await guiMot(gui, uid, `[Thử] Tin gửi ${ten[t.vai]}\n${t.text}`, the && { ...the, tieuDe: `[Thử] ${the.tieuDe}`, phu: `Gửi ${ten[t.vai]}, ${the.phu}` }, bots['canh-bao'].ten)) gui_++;
  }
  return { gui: gui_, hong: mau.length - gui_ };
}
