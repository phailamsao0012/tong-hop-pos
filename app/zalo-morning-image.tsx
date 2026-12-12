// Ảnh báo cáo 8h gửi leader qua Zalo (mẫu anh Vũ chốt 02/11/2026; kiểu thẻ xanh lá từ 12/12/2026, giữ nguyên mọi thông tin). Vẽ bằng next/og (satori): mọi khối nhiều con phải display:flex.
// Nội dung giống morningSvg trong lib/zalo/morning-report.ts; số và chữ lấy từ cùng một MorningReport.
import { millions } from '@/lib/kpi/kpi-pace';
import {
  morningDeltaLabel,
  type MorningReport,
} from '@/lib/zalo/morning-report';
import type { ReportSection } from '@/lib/zalo/report-schedule';
import { kpi2RowText } from '@/lib/zalo/kpi2-report';
import { T, TheCard, TheFoot, TheHead, theK, thePad } from '@/app/zalo-the';
import { theFootPad, theHeadH } from '@/lib/zalo/the-do';

// Xuống giữ màu cam (chữ KPI2 ghi "xanh kịp tiến độ, cam chậm").
const C = {
  ink: T.ink,
  muted: T.mut,
  line: T.border,
  soft: T.soft,
  green: T.a,
  up: T.up,
  down: '#c2410c',
  warn: T.warn,
  dash: T.faint,
};
const tone = (v: number | null) =>
  v === null || Math.round(v) === 0 ? C.muted : v > 0 ? C.up : C.down;
export const MORNING_IMAGE_WIDTH = 720;
const K = theK(MORNING_IMAGE_WIDTH);
/** Phần thẻ thêm so với ảnh cũ: đầu thẻ (cũ 112) và ô chân + lề đáy (cũ 20). */
export const THE_EXTRA_720 = theHeadH(K, 1) - 112 + theFootPad(K) - 20 + 10;
/** Chỉ tiêu KPI mới (lib/zalo/kpi2-report.ts): hai cột, mỗi hàng 30px. */
const kpi2Height = (r: MorningReport) => (r.kpi2?.length ? 50 + Math.ceil(r.kpi2.length / 2) * 30 : 0);

function Kpi2Block({ r }: { r: MorningReport }) {
  const rows = r.kpi2 ?? [];
  if (!rows.length) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: 20, fontSize: 18 }}>
      <div style={{ display: 'flex', width: '100%', height: 30, fontWeight: 600, fontSize: 20 }}>Chỉ tiêu tháng · xanh kịp tiến độ, cam chậm</div>
      {rows.map((row) => (
        <div key={row.label} style={{ display: 'flex', width: '50%', height: 30, alignItems: 'center', color: row.ahead === null ? C.muted : row.ahead ? C.up : C.down }}>
          {kpi2RowText(row, false)}
        </div>
      ))}
    </div>
  );
}
/** Chiều cao ảnh; mục bị bỏ ở Cài đặt báo cáo (r.hidden) thì trừ phần của mục đó (không bỏ mục nào = đúng như trước). */
export const morningImageHeight = (r: MorningReport) => {
  const hide = (s: ReportSection) => !!r.hidden?.includes(s);
  return THE_EXTRA_720 + 720 + Math.max(1, r.best.length) * 36 + (r.kpi ? 0 : -64) + (hide('kpi') ? 0 : kpi2Height(r))
    - (hide('tiles') ? 104 : 0) - (hide('kpi') ? (r.kpi ? 100 : 40) : 0)
    - (hide('best') ? Math.max(1, r.best.length) * 36 : 0) - (hide('coach') ? 36 : 0) - (hide('tasks') ? 36 : 0);
};

function Spark({ r }: { r: MorningReport }) {
  const w = 300,
    h = 120,
    max = Math.max(1, ...r.week.map((d) => d.net), ...r.weekBefore);
  const pts = (vals: number[]) =>
    vals
      .map(
        (v, i) =>
          `${((i * w) / 6).toFixed(1)},${(6 + h - (v / max) * h).toFixed(1)}`,
      )
      .join(' ');
  const lx = w,
    ly = 6 + h - (r.week[6].net / max) * h;
  return (
    <svg width={w + 8} height={h + 12} viewBox={`-4 0 ${w + 8} ${h + 12}`}>
      <line
        x1="0"
        y1={h + 6}
        x2={w}
        y2={h + 6}
        stroke={C.line}
        strokeWidth="2"
      />
      <polyline
        points={pts(r.weekBefore)}
        fill="none"
        stroke={C.dash}
        strokeWidth="2"
        strokeDasharray="6 6"
      />
      <polyline
        points={pts(r.week.map((d) => d.net))}
        fill="none"
        stroke={C.green}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle
        cx={lx}
        cy={ly}
        r="6"
        fill={C.green}
        stroke="#fff"
        strokeWidth="2"
      />
    </svg>
  );
}

// Phông không có ký tự ▲▼ nên vẽ tam giác bằng SVG.
function Delta({
  label,
  v,
  size,
}: {
  label: string;
  v: number | null;
  size: number;
}) {
  const up = label.startsWith('▲'),
    down = label.startsWith('▼');
  const color = tone(v),
    t = Math.round(size * 0.6);
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        fontSize: size,
        fontWeight: 600,
        color,
      }}
    >
      {up || down ? (
        <svg
          width={t}
          height={t}
          viewBox="0 0 10 10"
          style={{ marginRight: 6 }}
        >
          <polygon
            points={up ? '5,1 9.5,9 0.5,9' : '0.5,1 9.5,1 5,9'}
            fill={color}
          />
        </svg>
      ) : null}
      <span>{up || down ? label.slice(2) : label}</span>
    </div>
  );
}

const Row = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) => (
  <div style={{ display: 'flex', alignItems: 'flex-start', minHeight: 36 }}>
    <div
      style={{
        display: 'flex',
        width: 140,
        fontSize: 18,
        color: C.muted,
        paddingTop: 2,
      }}
    >
      {label}
    </div>
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
      {children}
    </div>
  </div>
);

export function MorningImage({ r }: { r: MorningReport }) {
  const hide = (s: ReportSection) => !!r.hidden?.includes(s);
  const dm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
  return (
    <TheCard k={K} head={<TheHead k={K} lines={1} pill={r.dept === 'cskh' ? 'CSKH' : 'Sale'} title={r.team.slice(0, 44)} sub={r.title} />}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          padding: `22px ${thePad(K)}px 0`,
          borderTop: `1px solid ${T.line}`,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          {/* Cột chữ co lại, xuống dòng khi dài; biểu đồ giữ đủ rộng (trước 12/12/2026 câu so tuần trước dài đẩy biểu đồ tràn mép). */}
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, marginRight: 12 }}>
            <div style={{ fontSize: 20, color: C.muted }}>{r.headline}</div>
            <div style={{ fontSize: 56, fontWeight: 700, lineHeight: 1.15, color: T.a6 }}>
              {millions(r.yesterday)}
            </div>
            <div style={{ display: 'flex', marginTop: 6 }}>
              <Delta
                size={20}
                v={r.vsPrev}
                label={`${morningDeltaLabel(r.vsPrev)} so ${r.prevLabel}`}
              />
            </div>
            <div style={{ display: 'flex', marginTop: 4 }}>
              <Delta
                size={20}
                v={r.vsLastWeek}
                label={`${morningDeltaLabel(r.vsLastWeek)} so ${r.lastWeekLabel}`}
              />
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              flexShrink: 0,
            }}
          >
            {hide('chart') ? null : r.chart ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-end',
                }}
              >
                <div style={{ fontSize: 15, color: C.muted, marginBottom: 4 }}>
                  {r.chartLabel}
                </div>
                <Spark r={r} />
                <div
                  style={{
                    display: 'flex',
                    width: 300,
                    justifyContent: 'space-between',
                    fontSize: 16,
                    color: C.muted,
                  }}
                >
                  <span>{dm(r.week[0].day)}</span>
                  <span>{dm(r.week[6].day)}</span>
                </div>
              </div>
            ) : (
              <div
                style={{
                  display: 'flex',
                  width: 300,
                  height: 150,
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  fontSize: 16,
                  color: C.muted,
                  background: C.soft,
                  borderRadius: 14,
                  padding: 16,
                }}
              >
                Biểu đồ cùng giờ các ngày sẽ hiện sau vài ngày có số.
              </div>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 16, marginTop: 22 }}>
          {(hide('tiles') ? [] : r.tiles).map((t) => (
            <div
              key={t.label}
              style={{
                display: 'flex',
                flexDirection: 'column',
                flex: 1,
                background: C.soft,
                border: `1px solid ${T.border}`,
                borderRadius: 16,
                padding: '13px 18px',
                height: 104,
              }}
            >
              <div style={{ fontSize: 18, color: C.muted }}>{t.label}</div>
              <div style={{ fontSize: 30, fontWeight: 700, color: T.a6 }}>{t.value}</div>
              <Delta size={16} v={t.delta} label={t.deltaLabel} />
            </div>
          ))}
        </div>
        {hide('kpi') ? null : r.kpi ? (
          <div
            style={{ display: 'flex', flexDirection: 'column', marginTop: 24 }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 20,
                fontWeight: 600,
              }}
            >
              <span>{`KPI tháng ${r.kpi.month}`}</span>
              <span>{`${millions(r.kpi.done)} / ${millions(r.kpi.goal)} · ${Math.round(r.kpi.percent)}%`}</span>
            </div>
            <div
              style={{
                display: 'flex',
                position: 'relative',
                height: 34,
                marginTop: 4,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: 8,
                  height: 18,
                  borderRadius: 9,
                  background: C.line,
                }}
              />
              <div
                style={{
                  display: 'flex',
                  position: 'absolute',
                  left: 0,
                  top: 8,
                  height: 18,
                  borderRadius: 9,
                  background: C.green,
                  width: `${Math.max(2, Math.min(100, r.kpi.percent))}%`,
                }}
              />
              <div
                style={{
                  display: 'flex',
                  position: 'absolute',
                  top: 0,
                  width: 4,
                  height: 34,
                  borderRadius: 2,
                  background: C.ink,
                  left: `${(r.kpi.paceMark * 100).toFixed(1)}%`,
                }}
              />
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 18,
                marginTop: 10,
              }}
            >
              <span
                style={{ color: r.kpi.paceDiff >= 0 ? C.up : C.down }}
              >{`${r.kpi.paceDiff >= 0 ? 'Vượt' : 'Chậm'} ${millions(Math.abs(r.kpi.paceDiff))} so tiến độ tới hôm qua (vạch đen)`}</span>
              <span style={{ fontWeight: 600 }}>
                {r.kpi.needPerDay === null
                  ? ''
                  : `Cần ${millions(r.kpi.needPerDay)}/ngày`}
              </span>
            </div>
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              fontSize: 20,
              color: C.muted,
              marginTop: 24,
            }}
          >
            KPI tháng: chưa đặt cho team
          </div>
        )}
        {hide('kpi') ? null : <Kpi2Block r={r} />}
        <div
          style={{
            display: 'flex',
            height: 2,
            background: C.line,
            marginTop: 22,
            marginBottom: 18,
          }}
        />
        {!hide('best') && (
        <Row label="Tốt nhất">
          {r.best.length ? (
            r.best.map((p, i) => (
              <div
                key={i}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 20,
                  fontWeight: 600,
                  height: 36,
                }}
              >
                <span>{`${i + 1}. ${p.name.slice(0, 28)}`}</span>
                <span
                  style={{ color: C.green }}
                >{`${millions(p.net)} · ${p.orders} đơn`}</span>
              </div>
            ))
          ) : (
            <div
              style={{
                display: 'flex',
                fontSize: 20,
                fontWeight: 600,
                height: 36,
              }}
            >
              Chưa ai có đơn
            </div>
          )}
        </Row>
        )}
        {!hide('coach') && (
        <Row label="Cần kèm">
          <div
            style={{
              display: 'flex',
              fontSize: 20,
              fontWeight: 600,
              color: r.coach.length ? C.down : C.up,
            }}
          >
            {r.coach.length
              ? `${r.coach.length} người 0 đơn: ${r.coach.join(', ')}`.slice(
                  0,
                  52,
                )
              : 'Ai cũng có đơn'}
          </div>
        </Row>
        )}
        {!hide('tasks') && (
        <Row label="Việc">
          <div
            style={{
              display: 'flex',
              fontSize: 20,
              fontWeight: 600,
              color: r.overdue.length ? C.warn : C.ink,
            }}
          >
            {r.overdue.length || r.dueToday.length
              ? `${r.overdue.length} quá hạn · ${r.dueToday.length} tới hạn hôm nay`
              : 'Không có việc quá hạn'}
          </div>
        </Row>
        )}
      </div>
      <TheFoot k={K} fontSize={15}>{r.footer}</TheFoot>
    </TheCard>
  );
}
