// Mốc "Đủ tới HH:MM" ở mục Cuộc gọi (24/12/2026): mọi ghi chú viết trước mốc này trên khách của nhân viên CSKH đã về web.
// Tính từ sổ của bước quét ghi chú theo người (lib/pancake/customers-sync.ts). Phải đọc sổ XONG rồi mới đọc ghi chú:
// đọc ngược thứ tự thì mốc có thể mới hơn số.
import { isDemo } from '@/lib/demo/mode';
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
export type DuToiNguoi = { duToi: string | null; cham: boolean };
export type KetQuaDuToi = { the: DuToi | null; nguoi: Map<string, DuToiNguoi> };

const PHUT = 60000, CHAM_MS = 60 * PHUT;
const VN = 7 * 60 * PHUT;
/** HH:MM giờ VN, làm tròn xuống phút. */
const gio = (ms: number) => new Date(ms + VN).toISOString().slice(11, 16);

/** Mọi câu chữ của mốc nằm ở đây; web và app hiện đúng chữ máy chủ trả. */
const CHU = {
  dangDocDau: (da: number, tong: number) => `Web đang đọc lượt đầu trong ngày, xong ${da}/${tong} người`,
  chuaAi: (tong: number) => `Web chưa đọc được người nào trong ${tong} người hôm nay`,
  duToi: (luc: number) => `Đủ tới ${gio(luc)}`,
  chuaDoc: (n: number) => ` · web chưa đọc được ${n} người`,
  cham: (n: number) => ` · web đọc chậm ${n} người`,
  dangChot: (n: number) => (n ? ` · web đang đọc lại lượt cuối, còn ${n} người` : ' · web đang đọc lại lượt cuối'),
  chuaXongToi: ' · web chưa đọc lại xong buổi tối',
  chuaChotAi: (n: number) => `Web đang đọc lại lượt cuối, còn ${n} người`,
  chuaXongToiAi: 'Web chưa đọc lại xong buổi tối',
  giaiTot: 'Khách của nhân viên CSKH và của người giữ khách đã được đọc lại sau 18:00. Ghi chú viết sau 18:00 và ghi chú trên khách chưa giao cho ai về trong đêm.',
  giaiChuaCo: 'Web chưa đọc xong khách của nhân viên CSKH lần nào trong hôm nay, nên số hôm nay còn thiếu.',
  giaiDangDocDau: 'Web đang đọc khách của từng nhân viên CSKH lần đầu trong ngày, nên số hôm nay còn thiếu.',
  giai: (luc: number, chuaDoc: number, cham: number, giuKhach: number | null | undefined) =>
    `Mọi ghi chú viết trước ${gio(luc)} trên khách của nhân viên CSKH${chuaDoc ? ` (trừ ${chuaDoc} người chưa đọc được)` : ''} đã được đếm. ${
      giuKhach === undefined ? 'Khách' : giuKhach === null ? 'Ghi chú trên khách của người ngoài CSKH chưa đọc hết trong hôm nay; khách' : `Ghi chú trên khách của người ngoài CSKH đủ tới ${gio(giuKhach)}; khách`} chưa giao cho ai thì đủ trong đêm.${cham ? ` Web đọc ${cham} người chậm hơn 60 phút, trang Cuộc gọi ghi giờ dưới tên họ.` : ''}`,
};

export type XetDuToi = {
  now: number;
  /** Nhân viên CSKH theo POS đang xem và đang được đồng bộ. */ staff: ReadonlyMap<string, readonly string[]>;
  state: NotesByStaffData; closeOff: boolean;
  /** Bộ lọc đang là Tất cả: ghi rõ mốc của CSKH. */ tatCa?: boolean;
  /** Kỳ xem nhiều ngày có hôm nay. */ nhieuNgay?: boolean;
};

export function tinhDuToi({ now, staff, state, closeOff, tatCa = false, nhieuNgay = false }: XetDuToi): KetQuaDuToi {
  const rong: KetQuaDuToi = { the: null, nguoi: new Map() };
  const pos = [...staff].filter(([, ids]) => ids.length);
  if (!pos.length) return rong;
  const at = new Date(now), dauNgay = Math.floor((now + VN) / 86400000) * 86400000 - VN, phut = (now - dauNgay) / PHUT;
  const sauGio = Date.parse(notesDayCloseStart(at)), buoiToi = now >= sauGio;
  // Mốc của một người ở một POS: chỉ nhận mốc của hôm nay. Vòng chốt đọc sau 18:00 nhưng chỉ cam kết tới 18:00.
  const moc = (posId: string, u: string) => { const t = Date.parse(state.from?.[`${posId}:${u}`] ?? ''); return t >= dauNgay && t < dauNgay + 86400000 ? Math.min(t, sauGio) : null; };
  // Nhiều POS (hoặc nhiều người): lấy mốc cũ nhất; null khi còn chỗ chưa đọc hôm nay.
  const cuNhat = (list: (number | null)[]) => (list.includes(null) ? null : Math.min(...(list as number[])));
  const theoNguoi = new Map<string, (number | null)[]>();
  for (const [posId, ids] of pos) for (const u of new Set(ids)) theoNguoi.set(u, [...(theoNguoi.get(u) ?? []), moc(posId, u)]);
  const nguoi = new Map<string, DuToiNguoi>(), mocs: number[] = [];
  // Buổi tối so với 18:00: sau đó không ai bị coi là chậm vì web nghỉ đọc.
  let cham = 0, chuaDoc = 0;
  for (const [u, list] of theoNguoi) {
    const m = cuNhat(list), tre = m !== null && Math.min(now, sauGio) - m > CHAM_MS;
    if (m === null) chuaDoc++; else mocs.push(m);
    if (tre) cham++;
    nguoi.set(u, { duToi: m === null ? null : new Date(m).toISOString(), cham: tre });
  }
  const tong = theoNguoi.size, luc = mocs.length ? Math.min(...mocs) : null;
  if (luc === null && phut < 7.5 * 60) return rong;

  const giuKhachs = pos.flatMap(([posId, ids]) => (state.holders[posId]?.ids ?? []).filter((u) => !ids.includes(u)).map((u) => moc(posId, u)));
  const giuKhach = giuKhachs.length ? cuNhat(giuKhachs) : undefined;
  const ra = (chu: string, muc: DuToi['muc'], l = luc, giai = l === null ? CHU.giaiChuaCo : CHU.giai(l, chuaDoc, cham, giuKhach)): KetQuaDuToi => {
    const dau = [nhieuNgay && 'Hôm nay', tatCa && 'CSKH'].filter(Boolean).join(' ');
    return { the: { chu: dau ? `${dau}${chu.startsWith('Web') ? ':' : ''} ${chu[0].toLowerCase()}${chu.slice(1)}` : chu, muc, luc: l === null ? null : new Date(l).toISOString(), giai, nguoi: tong, cham }, nguoi };
  };

  if (buoiToi) {
    if (pos.every(([posId]) => notesClosedAt(posId, state, at))) return ra(CHU.duToi(sauGio), 'tot', sauGio, CHU.giaiTot);
    if (closeOff) return luc === null ? ra(CHU.chuaAi(tong), 'chu-y') : chuaDoc ? ra(CHU.duToi(luc) + CHU.chuaDoc(chuaDoc), 'chu-y') : ra(CHU.duToi(luc), 'thuong');
    if (phut >= 21.5 * 60) return ra(luc === null ? CHU.chuaXongToiAi : CHU.duToi(luc) + CHU.chuaXongToi, 'chu-y');
    // Còn ai chưa đọc lại sau 18:00, gồm cả người giữ khách (POS chỉ chốt khi họ cũng xong).
    const con = new Set(pos.filter(([posId]) => !notesClosedAt(posId, state, at)).flatMap(([posId, ids]) => notesCloseLeft(posId, [...ids, ...(state.holders[posId]?.ids ?? [])], state, at))).size;
    return ra(luc === null ? CHU.chuaChotAi(con) : CHU.duToi(luc) + CHU.dangChot(con), 'thuong');
  }
  if (chuaDoc) {
    if (phut < 9 * 60) return ra(CHU.dangDocDau(tong - chuaDoc, tong), 'thuong', null, CHU.giaiDangDocDau);
    return ra(luc === null ? CHU.chuaAi(tong) : CHU.duToi(luc) + CHU.chuaDoc(chuaDoc), 'chu-y');
  }
  return cham ? ra(CHU.duToi(luc!) + CHU.cham(cham), 'chu-y') : ra(CHU.duToi(luc!), 'thuong');
}

/**
 * Đọc sổ và tính mốc. Gọi và chờ xong TRƯỚC các câu đọc ghi chú. Mốc xét mọi nhân viên CSKH của POS đang xem, kể cả khi bảng đang lọc team
 * con hoặc theo phạm vi Leader: ghi chú của một người có thể nằm trên khách của người khác. Lỗi thì báo cáo vẫn ra số, chỉ không có mốc.
 */
export async function docDuToi(db: D1Database, { posIds, start, end, team, now }: { posIds: readonly string[]; start: string; end: string; team: Team; now: number }): Promise<KetQuaDuToi> {
  const rong: KetQuaDuToi = { the: null, nguoi: new Map() }, today = todayVn(now), lens = lensTeam();
  if (start > today || end < today || team === 'sale' || lens === 'sale' || isDemo()) return rong;
  try {
    const state = await loadNotesByStaff(db, true);
    const staff = await cskhStaffByPos(db, posIds);
    const closeOff = now >= Date.parse(notesDayCloseStart(new Date(now))) && await notesDayCloseOff(db);
    return tinhDuToi({ now, staff, state, closeOff, tatCa: team === 'all' && lens !== 'cskh', nhieuNgay: start !== end });
  } catch (error) {
    console.error('mốc đủ tới của mục Cuộc gọi: không tính được', error);
    return rong;
  }
}
