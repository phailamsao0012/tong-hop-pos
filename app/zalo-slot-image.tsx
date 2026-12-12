// Ảnh gộp các team gửi sếp ở ca 12h / 17h / 22h (anh Vũ 03/11/2026: "đã là báo cáo phải có ảnh"). Cùng kiểu với ảnh 8h
// (app/zalo-morning-image.tsx); kiểu thẻ xanh lá từ 12/12/2026. Vẽ bằng next/og (satori): mọi khối nhiều con phải display:flex.
import { millions } from '@/lib/kpi/kpi-pace';
import type { BossSlotReport } from '@/lib/zalo/slot-report';
import { T, TheCard, TheHead, theK, thePad } from '@/app/zalo-the';
import { theBottom, theHeadH } from '@/lib/zalo/the-do';

const C = { ink: T.ink, muted: T.mut, line: T.line, soft: T.line, green: T.a };
export const SLOT_IMAGE_WIDTH = 720;
const K = theK(SLOT_IMAGE_WIDTH);
const dm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
export const bossSlotImageHeight = (r: BossSlotReport) =>
  // Đầu thẻ thay đầu xanh cũ (112) và lề đáy thẻ thay lề 20 cũ.
  theHeadH(K, 1) - 112 + theBottom(K) - 20 + 200 + Math.max(1, r.teams.length) * 58;

function Frame({ title, sub, pill, children }: { title: string; sub: string; pill: string; children: React.ReactNode }) {
  return (
    <TheCard k={K} head={<TheHead k={K} lines={1} pill={pill} title={title.slice(0, 44)} sub={sub} />}>
      <div style={{ display: 'flex', flexDirection: 'column', padding: `22px ${thePad(K)}px 0`, borderTop: `1px solid ${T.line}` }}>{children}</div>
    </TheCard>
  );
}

export function BossSlotImage({ r }: { r: BossSlotReport }) {
  const max = Math.max(1, ...r.teams.map((t) => t.total));
  return (
    <Frame
      title="Doanh số các team"
      pill={r.slot}
      sub={`Báo cáo ${Number(r.hour.slice(0, 2))}h${r.hour.length > 2 ? r.hour.slice(3, 5) : ''} · ${r.slot} · ${dm(r.day)}`}
    >
      <div
        style={{
          display: 'flex',
          fontSize: 16,
          color: C.muted,
          marginBottom: 6,
        }}
      >
        Thanh: doanh số khung · số bên phải: khung / luỹ kế hôm nay
      </div>
      {r.teams.map((t) => (
        <div
          key={t.team}
          style={{
            display: 'flex',
            alignItems: 'center',
            height: 58,
            borderBottom: `1px solid ${C.line}`,
          }}
        >
          <div
            style={{
              display: 'flex',
              width: 210,
              fontSize: 19,
              fontWeight: 600,
            }}
          >
            {t.team.slice(0, 22)}
          </div>
          <div
            style={{
              display: 'flex',
              flex: 1,
              height: 22,
              position: 'relative',
            }}
          >
            <div
              style={{
                display: 'flex',
                position: 'absolute',
                left: 0,
                right: 0,
                top: 0,
                bottom: 0,
                borderRadius: 6,
                background: C.soft,
              }}
            />
            <div
              style={{
                display: 'flex',
                position: 'absolute',
                left: 0,
                top: 0,
                bottom: 0,
                borderRadius: 6,
                background: C.green,
                width: `${Math.max(2, (t.total / max) * 100)}%`,
              }}
            />
          </div>
          <div
            style={{
              display: 'flex',
              width: 170,
              justifyContent: 'flex-end',
              fontSize: 19,
            }}
          >
            <b>{millions(t.total)}</b>
            {r.hideCumulative ? null : (
              <span
                style={{ color: C.muted, marginLeft: 6 }}
              >{`/ ${millions(t.cumulative)}`}</span>
            )}
          </div>
        </div>
      ))}
    </Frame>
  );
}
