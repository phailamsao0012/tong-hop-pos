// Ảnh gộp các team gửi sếp ở ca 12h / 17h / 22h (anh Vũ 03/11/2026: "đã là báo cáo phải có ảnh").
// Từ 12/12/2026 vẽ giống hẳn mẫu thẻ ZBS màu xanh lá: mỗi team một dòng, nhãn trái – số phải (bỏ thanh ngang).
import { millions } from '@/lib/kpi/kpi-pace';
import type { BossSlotReport } from '@/lib/zalo/slot-report';
import { theDate, theDocHeight, type TheDoc } from '@/lib/zalo/the-do';
import { TheView } from '@/app/zalo-the';

export const SLOT_IMAGE_WIDTH = 720;
const dm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

export function slotDoc(r: BossSlotReport): TheDoc {
  const hour = `${Number(r.hour.slice(0, 2))}h${r.hour.length > 2 ? r.hour.slice(3, 5) : ''}`;
  return {
    pill: r.slot,
    title: `Báo cáo doanh số các team ngày ${theDate(r.day)}`,
    greet: [{ t: 'Kính gửi ' }, { t: 'Ban giám đốc', b: true }, { t: `, Báo cáo ${hour} · ${r.slot} · ${dm(r.day)}.` }],
    sections: [{
      head: 'Theo team',
      cols: 'Team | doanh số khung · số bên phải: khung / luỹ kế hôm nay', // giữ nguyên chú giải cũ (kể cả khi bỏ luỹ kế, như trước)
      rows: r.teams.length
        ? r.teams.map((t) => ({ label: t.team, value: [{ t: millions(t.total), tone: 'a' as const }, ...(r.hideCumulative ? [] : [{ t: ` / ${millions(t.cumulative)}` }])] }))
        : [{ label: 'Chưa có số', value: [] }],
    }],
    b1: 'Xem chi tiết: posmegatech.com › Xếp hạng',
    b2: `${r.teams.length} team có số`,
    notes: [],
  };
}
export const bossSlotImageHeight = (r: BossSlotReport) => theDocHeight(slotDoc(r), SLOT_IMAGE_WIDTH);
export const BossSlotImage = ({ r }: { r: BossSlotReport }) => <TheView doc={slotDoc(r)} width={SLOT_IMAGE_WIDTH} />;
