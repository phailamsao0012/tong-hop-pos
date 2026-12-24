// Mốc "Đã đếm tới HH:MM" ở mục Cuộc gọi (24/12/2026): mọi ghi chú viết trước mốc này trên khách của nhân viên CSKH đã về web. Không ghi "đủ":
// bảng đếm theo người viết, còn vài ghi chú họ viết trên khách của người ngoài CSKH hoặc khách chưa giao thì về muộn hơn.
// Tính từ sổ của bước quét ghi chú theo người (lib/pancake/customers-sync.ts). Phải đọc sổ XONG rồi mới đọc ghi chú:
// đọc ngược thứ tự thì mốc có thể mới hơn số.
import { isDemo } from '@/lib/demo/mode';
import { lightQuery } from '@/lib/shared/heavy-query';
import { cskhStaffByPos, loadNotesByStaff, notesClosedAt, notesCloseLeft, notesDayCloseOff, notesDayCloseStart, type NotesByStaffData } from '@/lib/pancake/customers-sync';
import { todayVn } from '@/lib/shared/report-time';
import { lensTeam, type Team } from '@/lib/teams/team';

export type DuToi = {
  /** Câu hiện nguyên văn trên web và app. */ chu: string;
  /** Xám, màu theo dõi, xanh. */ muc: 'thuong' | 'chu-y' | 'tot';
  /** Mốc trong câu (ISO UTC). */ luc: string | null;
  /** Câu giải thích khi rê chuột hoặc chạm. */ giai: string;
  /** Số nhân viên CSKH đang xét. */ nguoi: number;
  /** Số người chậm hơn 60 phút. */ cham: number;
};
export type DuToiNguoi = {
  /** Mốc của riêng người này (ISO UTC); null: chưa đọc được hôm nay, hoặc không phải nhân viên CSKH. */ duToi: string | null;
  /** Chậm hơn 60 phút. */ cham: boolean;
  /** Chữ nhỏ hiện nguyên văn dưới tên khi số của người này còn thiếu; null thì không hiện gì. */ duToiNhan: string | null;
};
/** ngung: người bị khoá tài khoản giữa ngày, mốc không xét họ nhưng dòng của họ còn trong bảng. */
export type KetQuaDuToi = { the: DuToi | null; nguoi: Map<string, DuToiNguoi>; ngung: Map<string, DuToiNguoi> };
const khongCo = (): KetQuaDuToi => ({ the: null, nguoi: new Map(), ngung: new Map() });

const PHUT = 60000, CHAM_MS = 60 * PHUT;
/** Mốc muộn hơn giờ đang xem quá chừng này là do đồng hồ máy từng chạy nhanh: không tin, coi như chưa đọc. */
const LECH_MS = 5 * PHUT;
const VN = 7 * 60 * PHUT;
/** HH:MM giờ VN, làm tròn xuống phút. */
const gio = (ms: number) => new Date(ms + VN).toISOString().slice(11, 16);

/** Mọi câu chữ của mốc nằm ở đây; web và app hiện đúng chữ máy chủ trả. */
const CHU = {
  dangDocDau: (da: number, tong: number) => `Số còn thiếu · web mới lấy xong ${da}/${tong} người`,
  // Không nói "chưa lấy được" cạnh con số: vài ghi chú vẫn về qua bước khách mới và đơn nên số hôm nay thường lớn hơn 0. Câu nào cũng nói rõ là
  // web thiếu, không thì dễ hiểu là nhân viên gọi chưa đủ.
  chuaAi: (nhieuNgay: boolean) => (nhieuNgay ? 'Web chưa lấy đủ số' : 'Web chưa lấy đủ số hôm nay'),
  duToi: (luc: number) => `Đã đếm tới ${gio(luc)}`,
  xong: (luc: number) => `Đã đếm xong tới ${gio(luc)}`,
  tru: (n: number) => (n ? `, trừ ${n} người web chưa lấy được` : ''),
  tre: ' · web đang lấy trễ',
  layNot: ' · web đang lấy nốt',
  chuaXongToi: ' · tối nay web chưa lấy xong',
  nhanCham: (luc: number) => `web mới lấy tới ${gio(luc)}`,
  nhanChuaDoc: 'web chưa lấy đủ số',
  nhanNgung: (luc: number) => `web ngừng lấy từ ${gio(luc)}`,
  giaiChuaCo: 'Hôm nay web chưa lấy xong ghi chú trên khách của nhân viên CSKH nào, nên số hôm nay còn thiếu.',
  giaiDangDocDau: 'Mỗi sáng web lấy lại ghi chú trên khách của mọi nhân viên CSKH ở các POS đang xem, kể cả ngoài team đang xem. Lượt đầu chưa xong nên số hôm nay còn thiếu.',
  // Mốc xét mọi nhân viên CSKH của POS, nên người chậm có khi không nằm trong bảng đang xem (Leader, lọc team, xem riêng một người).
  giai: (luc: number, { chuaDoc = 0, cham = 0, con = 0 } = {}) => [
    `Muốn đếm lại trên Pancake thì chỉ đếm ghi chú viết trước ${gio(luc)}. Số trên web có thể nhiều hơn, vì web đã lấy thêm ghi chú viết sau giờ đó.`,
    chuaDoc && `Web chưa lấy được phần khách của ${chuaDoc} nhân viên CSKH, có thể ngoài team đang xem.`,
    cham && `Web lấy trễ hơn 60 phút phần khách của ${cham} nhân viên CSKH, có thể ngoài team đang xem.`,
    con && `Web còn lấy nốt phần khách của ${con} người.`,
    'Một số ghi chú viết trên khách của người ngoài CSKH, người đã nghỉ, khách chưa giao hoặc khách mới đổi người hôm nay có thể tới đêm mới về.',
  ].filter(Boolean).join(' '),
};

export type XetDuToi = {
  now: number;
  /** Nhân viên CSKH theo POS đang xem và đang được đồng bộ. */ staff: ReadonlyMap<string, readonly string[]>;
  /** Nhân viên CSKH đã bị khoá tài khoản, theo POS: web thôi lấy phần khách của họ. */ khoa?: ReadonlyMap<string, readonly string[]>;
  state: NotesByStaffData; closeOff: boolean;
  /** Bộ lọc đang là Tất cả: ghi rõ mốc của CSKH. */ tatCa?: boolean;
  /** Kỳ xem nhiều ngày có hôm nay. */ nhieuNgay?: boolean;
};

export function tinhDuToi({ now, staff, khoa = new Map(), state, closeOff, tatCa = false, nhieuNgay = false }: XetDuToi): KetQuaDuToi {
  const rong = khongCo();
  const pos = [...staff].filter(([, ids]) => ids.length);
  if (!pos.length) return rong;
  const at = new Date(now), dauNgay = Math.floor((now + VN) / 86400000) * 86400000 - VN, phut = (now - dauNgay) / PHUT;
  const sauGio = Date.parse(notesDayCloseStart(at)), buoiToi = now >= sauGio;
  // Mốc của một người ở một POS: chỉ nhận mốc của hôm nay, không hứa quá giờ đang xem. Vòng chốt đọc sau 18:00 nhưng chỉ cam kết tới 18:00.
  const moc = (posId: string, u: string) => { const t = Date.parse(state.from?.[`${posId}:${u}`] ?? ''); return t >= dauNgay && t <= now + LECH_MS ? Math.min(t, now, sauGio) : null; };
  // Nhiều POS (hoặc nhiều người): lấy mốc cũ nhất; null khi còn chỗ chưa đọc hôm nay.
  const cuNhat = (list: (number | null)[]) => (list.includes(null) ? null : Math.min(...(list as number[])));
  const theoNguoi = new Map<string, (number | null)[]>();
  for (const [posId, ids] of pos) for (const u of new Set(ids)) theoNguoi.set(u, [...(theoNguoi.get(u) ?? []), moc(posId, u)]);
  const nguoi = new Map<string, DuToiNguoi>(), ngung = new Map<string, DuToiNguoi>(), mocs: number[] = [];
  // Buổi tối so với 18:00: sau đó không ai bị coi là chậm vì web nghỉ đọc.
  let cham = 0, chuaDoc = 0;
  for (const [u, list] of theoNguoi) {
    const m = cuNhat(list), tre = m !== null && Math.min(now, sauGio) - m > CHAM_MS;
    if (m === null) chuaDoc++; else mocs.push(m);
    if (tre) cham++;
    // Trước 9:00 lượt đầu trong ngày còn chạy, dấu trên đầu đã nói số còn thiếu: chưa ghi dưới tên từng người.
    nguoi.set(u, { duToi: m === null ? null : new Date(m).toISOString(), cham: tre, duToiNhan: m === null ? (phut >= 9 * 60 ? CHU.nhanChuaDoc : null) : tre ? CHU.nhanCham(m) : null });
  }
  const nghi = new Map<string, number>();
  for (const [posId, ids] of khoa) for (const u of ids) { const m = theoNguoi.has(u) ? null : moc(posId, u); if (m !== null && m < sauGio) nghi.set(u, Math.min(m, nghi.get(u) ?? m)); }
  for (const [u, m] of nghi) ngung.set(u, { duToi: new Date(m).toISOString(), cham: false, duToiNhan: CHU.nhanNgung(m) });
  const tong = theoNguoi.size, luc = mocs.length ? Math.min(...mocs) : null;
  if (luc === null && phut < 7.5 * 60) return rong;

  const dau = tatCa ? (nhieuNgay ? 'CSKH hôm nay:' : 'CSKH:') : nhieuNgay ? 'Hôm nay' : '';
  const ra = (chu: string, muc: DuToi['muc'], l = luc, giai = l === null ? CHU.giaiChuaCo : CHU.giai(l, { chuaDoc, cham })): KetQuaDuToi =>
    ({ the: { chu: dau ? `${dau} ${chu[0].toLowerCase()}${chu.slice(1)}` : chu, muc, luc: l === null ? null : new Date(l).toISOString(), giai, nguoi: tong, cham }, nguoi, ngung });

  if (chuaDoc && phut < 9 * 60) return ra(CHU.dangDocDau(tong - chuaDoc, tong), 'thuong', null, CHU.giaiDangDocDau);
  if (luc === null) return ra(CHU.chuaAi(nhieuNgay), 'chu-y');
  // Người cả ngày chưa đọc được thì mốc không tính họ: lúc nào cũng phải nói ra.
  const chu = CHU.duToi(luc) + CHU.tru(chuaDoc);
  if (!buoiToi) return ra(chu + (cham && !chuaDoc ? CHU.tre : ''), chuaDoc || cham ? 'chu-y' : 'thuong');

  // Xanh chỉ khi mọi POS đã chốt VÀ mọi người trong danh sách lúc này đều được đọc lại sau 18:00: người vào CSKH sau giờ chốt thì chưa.
  const daChot = pos.every(([posId]) => notesClosedAt(posId, state, at));
  if (daChot && !chuaDoc && luc === sauGio) return ra(CHU.xong(luc), 'tot');
  if (daChot || closeOff) return ra(chu, chuaDoc ? 'chu-y' : 'thuong');
  if (phut >= 21.5 * 60) return ra(chu + CHU.chuaXongToi, 'chu-y');
  // Còn ai chưa đọc lại sau 18:00, gồm cả người giữ khách (POS chỉ chốt khi họ cũng xong).
  const con = new Set(pos.filter(([posId]) => !notesClosedAt(posId, state, at)).flatMap(([posId, ids]) => notesCloseLeft(posId, [...ids, ...(state.holders[posId]?.ids ?? [])], state, at))).size;
  return ra(chu + CHU.layNot, chuaDoc ? 'chu-y' : 'thuong', luc, CHU.giai(luc, { chuaDoc, cham, con }));
}

/**
 * Đọc sổ và tính mốc. Gọi và chờ xong TRƯỚC các câu đọc ghi chú. Mốc xét mọi nhân viên CSKH của POS đang xem, kể cả khi bảng đang lọc team
 * con hoặc theo phạm vi Leader: ghi chú của một người có thể nằm trên khách của người khác. Lỗi thì báo cáo vẫn ra số, chỉ không có mốc.
 */
export async function docDuToi(db: D1Database, { posIds, start, end, team, now }: { posIds: readonly string[]; start: string; end: string; team: Team; now: number }): Promise<KetQuaDuToi> {
  const rong = khongCo(), today = todayVn(now), lens = lensTeam();
  if (start > today || end < today || team === 'sale' || lens === 'sale' || isDemo()) return rong;
  try {
    const toi = now >= Date.parse(notesDayCloseStart(new Date(now))), khoa = new Map<string, string[]>();
    const [state, staff, closeOff] = await lightQuery(() => Promise.all([loadNotesByStaff(db, true), cskhStaffByPos(db, posIds, khoa), toi ? notesDayCloseOff(db) : false]));
    return tinhDuToi({ now, staff, khoa, state, closeOff, tatCa: team === 'all' && lens !== 'cskh', nhieuNgay: start !== end });
  } catch (error) {
    console.error('mốc giờ của mục Cuộc gọi: không tính được', error);
    return rong;
  }
}
