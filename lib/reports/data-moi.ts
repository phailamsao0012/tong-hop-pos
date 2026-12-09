// Data mới mỗi tháng (việc 7, plan 14 việc anh Vũ duyệt 09/12/2026): số SĐT mới chia cho Sale, đếm đúng như "Số new" trang Marketing
// (lib/reports/marketing-overview.ts createdNewPhones: SĐT khác nhau trên đơn tạo trong kỳ, chia cho Sale, marketer có hậu tố MKT, bỏ sàn).
// Sổ đêm: mỗi (POS, khoảng ngày) gọi CHÍNH hàm trang Marketing một lần rồi cất tổng và từng team MKT, nên số khớp trang Marketing.
// Ban ngày chỉ đọc sổ, không đọc đơn gốc. Khoảng ngày cất:
//   - 11 tháng trọn đã qua (tháng vừa qua dựng lại mỗi đêm 10 ngày đầu tháng, vì đơn tạo cuối tháng còn được chia trễ);
//   - tháng này tới hết hôm qua, và tháng trước cùng số ngày (để so).
// Một SĐT về ở 2 POS đếm ở cả 2 (mỗi POS đếm riêng), nên cộng nhiều POS có thể lớn hơn số trang Marketing chọn cùng các POS đó.
// Bảng tạo lúc chạy (chỉ bộ dựng đêm tạo), không thuộc migrations, không thuộc bảng sao lưu.
import { POS } from '@/lib/shared/report-model';
import { addDays, todayVn } from '@/lib/shared/report-time';

export const DATA_MOI_TABLE = 'data_moi_sale';
/** Dòng tổng của một (POS, khoảng ngày); các dòng còn lại là id team MKT (kể cả '__unassigned' = chưa phân nhóm). */
export const ALL_TEAMS = '*';
/** Số tháng trên bảng chi tiết (gồm tháng này). */
export const DATA_MOI_MONTHS = 12;

export type DataMoiRange = { start: string; until: string };
export type DataMoiCount = { total: number; teams: Record<string, number> };
/** Hàm đếm của một (POS, khoảng): bộ dựng đêm truyền hàm trang Marketing; test truyền hàm giả. */
export type DataMoiCounter = (posId: string, start: string, until: string) => Promise<DataMoiCount>;

const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
const monthEnd = (day: string) => addDays(`${addDays(monthStart(day), 32).slice(0, 7)}-01`, -1);
const prevMonthStart = (day: string) => monthStart(addDays(monthStart(day), -1));

/** Các khoảng ngày sổ cần có khi hôm nay là `today` (giờ VN). Mới trước cũ sau. */
export function dataMoiRanges(today: string): { current: DataMoiRange | null; prevSame: DataMoiRange | null; months: DataMoiRange[] } {
  const yesterday = addDays(today, -1);
  const thisStart = monthStart(today);
  // Ngày 1 của tháng: tháng này chưa có ngày nào trọn.
  const current = yesterday >= thisStart ? { start: thisStart, until: yesterday } : null;
  let prevSame: DataMoiRange | null = null;
  if (current) {
    const ps = prevMonthStart(today), pe = monthEnd(ps);
    const until = addDays(ps, Number(yesterday.slice(8, 10)) - 1);
    prevSame = { start: ps, until: until > pe ? pe : until };
  }
  const months: DataMoiRange[] = [];
  let s = prevMonthStart(today);
  for (let i = 1; i < DATA_MOI_MONTHS; i++) { months.push({ start: s, until: monthEnd(s) }); s = prevMonthStart(s); }
  return { current, prevSame, months };
}

const tables = new WeakSet<D1Database>();
export async function ensureDataMoiTable(db: D1Database) {
  if (tables.has(db)) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS ${DATA_MOI_TABLE} (pos_id TEXT NOT NULL, start_day TEXT NOT NULL, until_day TEXT NOT NULL, team_id TEXT NOT NULL,
    phones INTEGER NOT NULL, built_at TEXT NOT NULL, PRIMARY KEY (pos_id, start_day, until_day, team_id)) WITHOUT ROWID`).run();
  tables.add(db);
}

async function hasTable(db: D1Database) {
  if (tables.has(db)) return true;
  const r = await db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type='table' AND name=?").bind(DATA_MOI_TABLE).first();
  if (r) tables.add(db);
  return !!r;
}

/**
 * Dựng sổ đêm: mỗi lượt làm các (POS, khoảng) còn thiếu, dừng khi `more()` trả false. Trả số dòng đã ghi.
 * Tháng vừa qua: 10 ngày đầu tháng dựng lại mỗi đêm (built_at khác ngày hôm nay); sau đó giữ nguyên.
 */
export async function buildDataMoiNightly(db: D1Database, count: DataMoiCounter, more: () => boolean, today = todayVn(), posIds: readonly string[] = POS.map((p) => p.id)) {
  await ensureDataMoiTable(db);
  const { current, prevSame, months } = dataMoiRanges(today);
  const rows = (await db.prepare(`SELECT pos_id, start_day, until_day, MAX(built_at) AS built_at FROM ${DATA_MOI_TABLE} WHERE team_id=? GROUP BY 1,2,3`).bind(ALL_TEAMS)
    .all<{ pos_id: string; start_day: string; until_day: string; built_at: string }>()).results;
  const built = new Map(rows.map((r) => [`${r.pos_id}|${r.start_day}|${r.until_day}`, r.built_at.slice(0, 10)]));
  const freshDay = today; // built_at lưu theo ngày VN của lượt dựng
  const lastMonth = months[0];
  const redoLast = Number(today.slice(8, 10)) <= 10;
  const want: DataMoiRange[] = [current, prevSame, ...months].filter((x): x is DataMoiRange => !!x);
  let writes = 0;
  for (const r of want) for (const posId of posIds) {
    if (!more()) return writes;
    const k = `${posId}|${r.start}|${r.until}`;
    const at = built.get(k);
    if (at && !(redoLast && r === lastMonth && at !== freshDay)) continue;
    const c = await count(posId, r.start, r.until);
    const list: [string, number][] = [[ALL_TEAMS, c.total], ...Object.entries(c.teams).filter(([, n]) => n > 0)];
    await db.batch([
      db.prepare(`DELETE FROM ${DATA_MOI_TABLE} WHERE pos_id=? AND start_day=? AND until_day=?`).bind(posId, r.start, r.until),
      ...list.map(([team, n]) => db.prepare(`INSERT INTO ${DATA_MOI_TABLE} (pos_id,start_day,until_day,team_id,phones,built_at) VALUES (?,?,?,?,?,?)`)
        .bind(posId, r.start, r.until, team, n, freshDay)),
    ]);
    writes += list.length + 1;
  }
  // Bỏ các khoảng cũ không còn dùng (tháng này / cùng kỳ của các hôm trước, tháng quá 12).
  const keep = want.map((r) => `${r.start}|${r.until}`);
  const r = await db.prepare(`DELETE FROM ${DATA_MOI_TABLE} WHERE (start_day || '|' || until_day) NOT IN (${keep.map(() => '?').join(',')})`).bind(...keep).run();
  writes += Number(r.meta?.changes ?? 0);
  return writes;
}

export type DataMoiCell = { total: number; byPos: Record<string, number>; byTeam: Record<string, number>; missingPos: string[] };
export type DataMoiReport = {
  current: (DataMoiRange & DataMoiCell) | null;
  prevSame: (DataMoiRange & DataMoiCell) | null;
  /** Tháng này (tới hết hôm qua) rồi các tháng trọn, mới trước cũ sau. */
  months: (DataMoiRange & DataMoiCell & { month: string; partial: boolean })[];
  builtAt: string | null;
};

/** Đọc sổ cho các POS đang chọn. Khoảng chưa dựng: POS đó nằm trong missingPos (trang ghi "chưa có sổ"). */
export async function readDataMoi(db: D1Database, posIds: string[], today = todayVn()): Promise<DataMoiReport> {
  const { current, prevSame, months } = dataMoiRanges(today);
  const rows = (await hasTable(db)) && posIds.length
    ? (await db.prepare(`SELECT pos_id, start_day, until_day, team_id, phones, built_at FROM ${DATA_MOI_TABLE} WHERE pos_id IN (${posIds.map(() => '?').join(',')})`)
      .bind(...posIds).all<{ pos_id: string; start_day: string; until_day: string; team_id: string; phones: number; built_at: string }>()).results
    : [];
  const cell = (r: DataMoiRange): DataMoiRange & DataMoiCell => {
    const mine = rows.filter((x) => x.start_day === r.start && x.until_day === r.until);
    const byPos: Record<string, number> = {}, byTeam: Record<string, number> = {};
    for (const x of mine) {
      if (x.team_id === ALL_TEAMS) byPos[x.pos_id] = Number(x.phones);
      else byTeam[x.team_id] = (byTeam[x.team_id] ?? 0) + Number(x.phones);
    }
    return { ...r, total: Object.values(byPos).reduce((a, b) => a + b, 0), byPos, byTeam, missingPos: posIds.filter((p) => !(p in byPos)) };
  };
  const builtAt = rows.reduce<string | null>((m, x) => (!m || x.built_at > m ? x.built_at : m), null);
  return {
    current: current ? cell(current) : null,
    prevSame: prevSame ? cell(prevSame) : null,
    months: [current, ...months].filter((x): x is DataMoiRange => !!x).map((r) => ({ ...cell(r), month: r.start.slice(0, 7), partial: r === current })),
    builtAt,
  };
}
