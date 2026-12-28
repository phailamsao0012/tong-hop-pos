// Khối số tháng của chính tài khoản đang đăng nhập (28/12/2026), cho mục "Của tôi" trên app: GET /api/app/ca-nhan?so=1&thang=YYYY-MM.
// Mỗi số lấy đúng báo cáo của trang bộ phận đó, không viết câu tính riêng, để app và web luôn cùng một số.
import type { PhamVi } from '@/lib/auth/pham-vi';
import { kpiActual } from '@/lib/kpi/kpi-pace';
import { KPI2_KEY, parseKpi2 } from '@/lib/kpi/kpi2';
import { listTargets, readTargetSetting } from '@/lib/kpi/targets';
import { mktTotal } from '@/lib/ops/ad-costs';
import { demCuocNhanh } from '@/lib/reports/calls-daily';
import { marketingOverview } from '@/lib/reports/marketing-overview';
import { companyMetrics } from '@/lib/reports/metric-prefs';
import { cancelRateOf, closeRateOf, returnRateOf } from '@/lib/reports/metrics';
import { mktAnalytics } from '@/lib/reports/mkt-analytics';
import { mktCskhChot } from '@/lib/reports/mkt-cskh-chot';
import { overviewReport } from '@/lib/reports/overview-report';
import { heavyQuery } from '@/lib/shared/heavy-query';
import { vnRangeUtc } from '@/lib/shared/report-time';
import { ngoaiPhamVi } from '@/lib/shared/seg-lens';
import { nameSuffixDept } from '@/lib/teams/team';

type Kpi = { mucTieu: number | null; denNay: number | null; phanTram: number | null };
type BanHang = {
  doanhThu: number; donChot: number; giaTriDon: number | null;
  donHoan: number; tiLeHoan: number | null; donHuy: number; tiLeHuy: number | null; kpi: Kpi;
};
export type SoSale = BanHang & { boPhan: 'sale'; soDuocChia: number; tiLeChot: number | null; kpiTiLeChot: number | null };
export type SoCskh = BanHang & { boPhan: 'cskh'; cuocGoi: number; khongNgheMay: number; ghiChu: number; khachDangCam: number; khachChuaGhiChu: number; khachQua20Ngay: number; khachCanGoiLai: number };
export type SoMkt = {
  boPhan: 'mkt'; dtNew: number; donNew: number; soVe: number; chiPhi: number; roas: number | null; chiPhiMoiSo: number | null;
  donMkt: number; donCskhChot: number; tiLeCskhChotDon: number | null; tiLeCskhChotDoanhThu: number | null; kpi: Kpi; kpiSoVe: number | null;
};
type Chung = { thang: string; start: string; end: string; cach: Record<string, string> };
export type SoCuaToi = (SoSale | SoCskh | SoMkt) & Chung;

export const THANG_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const MA_RE = /^[\w-]{1,64}$/;
/** Khách cần gọi lại: cùng mốc 20 ngày với cột cần chăm ở trang Khách theo nhân viên (care-report.ts). */
const NGAY_CAN_GOI = 20;

const CACH_BAN = {
  doanhThu: 'Doanh thu đơn chốt đứng tên bạn, tính theo ngày tạo đơn trong tháng.',
  donHoan: 'Đơn tạo trong tháng, nay ở trạng thái hoàn.', donHuy: 'Đơn tạo trong tháng, nay đã hủy (không tính đơn xóa).',
  kpi: 'KPI doanh thu tháng. denNay = phần phải có đến hôm nay, phanTram = đã đạt so với cả tháng.',
};
const CACH = {
  sale: { ...CACH_BAN, soDuocChia: 'Số Pancake chia cho bạn trong tháng.', tiLeChot: 'Tỉ lệ chốt theo cách tính chung của công ty, như trang Tổng quan Sale.' },
  cskh: {
    ...CACH_BAN, cuocGoi: 'Đếm theo ghi chú Pancake, không phải nhật ký cuộc gọi. Các ghi chú liền nhau dưới 30 phút cho cùng một khách là một cuộc.', ghiChu: 'Số ghi chú bạn viết trong tháng.',
    khachCanGoiLai: `Khách đang phân công cho bạn chưa có ghi chú nào, hoặc quá ${NGAY_CAN_GOI} ngày chưa có ghi chú. Tính ở thời điểm này, không theo tháng.`,
  },
  mkt: {
    dtNew: 'Doanh thu đơn MKT của bạn do Sale chốt, tính theo ngày tạo đơn trong tháng.', soVe: 'Số điện thoại về của bạn chia cho Sale trong tháng.', chiPhi: 'Chi phí quảng cáo ghi cho bạn trong tháng.',
    roas: 'DT New chia chi phí.', donCskhChot: 'Đơn MKT của bạn do CSKH chốt.', tiLeCskhChotDon: 'Đơn do CSKH chốt chia mọi đơn MKT của bạn.', kpi: CACH_BAN.kpi,
  },
};

const cong = (ds: (number | null | undefined)[]) => ds.reduce<number>((t, x) => t + (x ?? 0), 0);
const phan = (a: number, b: number) => (b > 0 ? a / b * 100 : null);

/** Tháng → khoảng ngày tới hôm nay. Tháng chưa tới: null. */
export function kyThang(thang: string, today: string) {
  const soNgay = new Date(Date.UTC(Number(thang.slice(0, 4)), Number(thang.slice(5, 7)), 0)).getUTCDate();
  const start = `${thang}-01`, cuoi = `${thang}-${String(soNgay).padStart(2, '0')}`;
  return start > today ? null : { start, end: cuoi < today ? cuoi : today, soNgay };
}

async function tinh(db: D1Database, dept: 'sale' | 'cskh' | 'mkt', ids: string[], posIds: string[], thang: string, today: string, ky: NonNullable<ReturnType<typeof kyThang>>, now: number): Promise<SoCuaToi> {
  const { start, end, soNgay } = ky, chung = { thang, start, end, cach: CACH[dept] };
  const [targets, kpi2Raw] = await Promise.all([listTargets(thang), readTargetSetting(KPI2_KEY(thang))]);
  const cua = targets.filter((t) => t.scope === 'employee' && ids.includes(t.refId)), kpi2 = parseKpi2(kpi2Raw?.value);
  const kpiCua = (dat: number): Kpi => { const m = cong(cua.map((t) => t.revenue)) || null; return { mucTieu: m, denNay: kpiActual(m, thang, today, soNgay), phanTram: m ? dat / m * 100 : null }; };

  if (dept === 'mkt') {
    const [trang, qc, chot] = await Promise.all([
      marketingOverview({ role: 'owner' }, new URLSearchParams({ basis: 'created', stage: 'confirmed' }), posIds, start, end, null),
      mktAnalytics({ posIds, start, end }),
      mktCskhChot({ team: 'all', teamScope: null }, new URLSearchParams(), posIds, start, end, null),
    ]);
    const toi = (trang?.byMarketer ?? []).filter((r) => ids.includes(r.marketerId));
    const chi = mktTotal(qc.people.filter((r) => ids.includes(r.id)));
    const dong = (chot?.marketers ?? []).filter((r) => ids.includes(r.id));
    const dtNew = cong(toi.map((r) => r.newNet)), donMkt = cong(dong.map((r) => r.orders)), donCskhChot = cong(dong.map((r) => r.cskhOrders));
    return {
      ...chung, boPhan: dept, dtNew, donNew: cong(toi.map((r) => r.newConfirmed)), soVe: cong(toi.map((r) => r.createdNewPhones)),
      chiPhi: chi.cost, roas: chi.roas, chiPhiMoiSo: chi.costPerLead, donMkt, donCskhChot, tiLeCskhChotDon: phan(donCskhChot, donMkt),
      tiLeCskhChotDoanhThu: phan(cong(dong.map((r) => r.cskhNet)), cong(dong.map((r) => r.net))),
      kpi: kpiCua(dtNew), kpiSoVe: cong(ids.map((id) => kpi2[`employee:${id}`]?.leads)) || null,
    };
  }

  const [bao, ms] = await Promise.all([overviewReport({ posIds, start, end, team: dept, employeeIds: ids, noCustomers: true }), companyMetrics()]);
  const t = bao.current.total;
  const ban: BanHang = {
    doanhThu: t.closedNet, donChot: t.closedOrders, giaTriDon: t.averageOrder, donHoan: t.groups.returned.orders, tiLeHoan: returnRateOf(t, ms.returnBase),
    donHuy: Math.max(0, t.groups.cancelled.orders - t.deletedOrders), tiLeHuy: cancelRateOf(t), kpi: kpiCua(t.closedNet),
  };
  if (dept === 'sale') return { ...chung, boPhan: dept, ...ban, soDuocChia: t.assignedOrders, tiLeChot: closeRateOf(t, ms.rateBase), kpiTiLeChot: cua.find((x) => x.closeRate)?.closeRate ?? null };

  const trongMa = (cot: string) => ` AND ${cot} IN (${ids.map((id) => `'${id}'`).join(',')})`;
  const [goi, khach] = await Promise.all([
    demCuocNhanh(db, { posIds, start, end, authorSql: trongMa('n.author_id'), now }),
    db.prepare(`SELECT COUNT(*) AS n, SUM(last_note_at IS NULL) AS chua, SUM(last_note_at IS NOT NULL AND last_note_at<?) AS lau FROM pos_customers WHERE pos_id IN (${posIds.map(() => '?').join(',')})${trongMa('assigned_user_id')}`)
      .bind(new Date(now - NGAY_CAN_GOI * 86400000).toISOString().slice(0, 19), ...posIds).first<{ n: number; chua: number | null; lau: number | null }>(),
  ]);
  const chua = Number(khach?.chua ?? 0), lau = Number(khach?.lau ?? 0);
  return {
    ...chung, boPhan: dept, ...ban, cuocGoi: cong(goi.map((r) => r.tong.cuoc)), khongNgheMay: cong(goi.map((r) => r.tong.khongNgheMay)), ghiChu: cong(goi.map((r) => r.notes)),
    khachDangCam: Number(khach?.n ?? 0), khachChuaGhiChu: chua, khachQua20Ngay: lau, khachCanGoiLai: chua + lau,
  };
}

const NHO_MS = 60_000;
const nho = new WeakMap<object, Map<string, { at: number; value: Promise<SoCuaToi> }>>();
/** Số tháng của chính người đăng nhập; null khi tài khoản không gắn người nào trên POS (chủ, giám đốc, chưa nối), chưa được cấp quyền, hoặc tháng chưa tới. */
export async function soCuaToi(db: D1Database, phamVi: Omit<PhamVi, 'muc'> | null | undefined, posIds: string[], thang: string, today: string, now = Date.now()): Promise<SoCuaToi | null> {
  const ids = [...new Set(phamVi?.nguoi.map((x) => x.id) ?? [])].filter((id) => MA_RE.test(id)).sort(), ky = kyThang(thang, today);
  if (!phamVi || phamVi.trangThai !== 'ok' || !ids.length || !posIds.length || !ky) return null;
  let dept = phamVi.boPhan;
  // Leader có team ở nhiều bộ phận: số của chính mình theo hậu tố tên trên POS.
  if (dept === 'tat_ca' || !dept) dept = (await db.prepare(`SELECT MAX(${nameSuffixDept()}) AS d FROM pos_users WHERE user_id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(ids)).first<{ d: 'sale' | 'cskh' | 'mkt' | null }>())?.d ?? null;
  if (dept !== 'sale' && dept !== 'cskh' && dept !== 'mkt') return null;
  const boPhan = dept, key = JSON.stringify([boPhan, ids, [...posIds].sort(), thang, today]);
  let kho = nho.get(db);
  if (!kho) nho.set(db, kho = new Map());
  for (const [k, v] of kho) if (now - v.at > NHO_MS) kho.delete(k);
  const co = kho.get(key);
  if (co) return co.value;
  const value = heavyQuery(() => ngoaiPhamVi(() => tinh(db, boPhan, ids, posIds, thang, today, ky, now)));
  kho.set(key, { at: now, value });
  value.catch(() => kho.delete(key));
  return value;
}
