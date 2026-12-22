import { env } from 'cloudflare:workers';
import { bossRoute } from '../me/route';
import { audit } from '@/lib/ops/audit';
import { removeContact } from '@/lib/zalo/xoa-han';
import { HAN_MUC, HAN_MUC_SEP, loadHanMuc } from '@/lib/zalo/han-muc';
import { KENH_KEY, loadKenh, validateKenhMap } from '@/lib/zalo/kenh';
import { loadTat } from '@/lib/zalo/tat-bot';
import { auditNgoai, bossUserOptions, listContacts, saveContact, deactivateContact, createPairCode, readZaloSetting, saveZaloSettings, saveBosses, writeZaloSetting, DEFAULT_ZALO_SETTINGS, type Contact } from '@/lib/zalo/zalo-work';
export async function GET(request: Request) {
  return bossRoute(request, async (db, _actor, user) => ({
    // Người nhận ngoài (10/12/2026): chỉ chủ hệ thống thấy.
    contacts: (await listContacts(db)).filter((c) => user.role === 'owner' || c.kind !== 'ngoai'), settings: { ...DEFAULT_ZALO_SETTINGS, ...await readZaloSetting(db, 'zalo_settings_v1', {}) },
    owner: user.role === 'owner', demo: env.DEMO_MODE === '1', hasToken: user.role === 'owner' ? !!env.ZALO_BOT_TOKEN?.trim() : undefined,
    bosses: user.role === 'owner' ? await readZaloSetting(db, 'zalo_bosses_v1', []) : undefined,
    users: user.role === 'owner' ? await bossUserOptions(db) : undefined,
    // Kênh gửi báo cáo từng người (Zalo / App / Cả hai, 13/12/2026): chỉ chủ hệ thống xem và đổi.
    kenh: user.role === 'owner' ? await loadKenh(db) : undefined,
    // Bot Zalo đang tắt (lib/zalo/tat-bot.ts): chỉ người chọn kênh App nhận.
    tat: await loadTat(db),
    // Số lần bot gửi Zalo trong tháng (hạn mức gói miễn phí, plan 2026-12-17-gop-anh-zalo).
    hanMuc: await loadHanMuc(db).then((q) => ({ thang: q.month, sent: q.sent, tran: HAN_MUC, sep: HAN_MUC_SEP, until: q.until ?? null })),
    outbox: env.DEMO_MODE === '1' ? (await readZaloSetting<unknown[]>(db, 'demo_zalo_outbox', [])).slice(-30).reverse() : [],
  }));
}
const OWNER_ONLY = 'Chỉ chủ hệ thống quản lý người nhận ngoài.';
export async function POST(request: Request) {
  return bossRoute(request, async (db, _actor, user) => {
    const input = await request.json() as Partial<Contact> & Pick<Contact, 'kind' | 'name'> & { action?: string; contactId: string };
    if (input.action === 'pair') {
      const target = (await listContacts(db)).find((c) => c.id === input.contactId);
      if (target?.kind === 'ngoai' && user.role !== 'owner') throw new Error(OWNER_ONLY);
      const code = await createPairCode(db, input.contactId);
      if (target?.kind === 'ngoai') await auditNgoai(db, { action: 'giao-viec.ngoai.ma-noi', target: target.id, detail: `Tạo mã nối Zalo cho người nhận ngoài: ${target.name}`, userId: user.userId });
      return { code };
    }
    if (input.kind === 'boss') throw new Error('Thêm sếp qua danh sách Người được giao việc.');
    if (input.kind === 'ngoai' && user.role !== 'owner') throw new Error(OWNER_ONLY);
    const saved = await saveContact(db, { ...input, id: undefined, user_id: null, active: 1 });
    if (saved.kind === 'ngoai') await auditNgoai(db, { action: 'giao-viec.ngoai.them', target: saved.id, detail: `Thêm người nhận ngoài: ${saved.name}${saved.team_name ? ` (${saved.team_name})` : ''}`, userId: user.userId });
    return saved;
  });
}
export async function PATCH(request: Request) {
  return bossRoute(request, async (db, _actor, user) => {
    const input = await request.json() as Partial<Contact> & Pick<Contact, 'kind' | 'name'> & { action?: string; contactId: string };
    const current = (await listContacts(db)).find(c => c.id === input.id);
    if (!current || current.kind === 'boss' || input.kind && input.kind !== current.kind) throw new Error('Danh bạ không hợp lệ.');
    const ngoai = current.kind === 'ngoai';
    if (ngoai && user.role !== 'owner') throw new Error(OWNER_ONLY);
    if (input.active === 0) {
      await deactivateContact(db, current.id);
      if (ngoai) await auditNgoai(db, { action: 'giao-viec.ngoai.tam-dung', target: current.id, detail: `Tạm dừng người nhận ngoài: ${current.name}`, userId: user.userId });
      return;
    }
    const saved = await saveContact(db, { ...current, ...input, user_id: current.user_id, kind: current.kind });
    if (ngoai) await auditNgoai(db, { action: 'giao-viec.ngoai.sua', target: current.id, detail: `Sửa người nhận ngoài: ${current.name}${current.team_name ? ` (${current.team_name})` : ''} → ${saved.name}${saved.team_name ? ` (${saved.team_name})` : ''}`, userId: user.userId });
    return saved;
  });
}
/** Xoá hẳn người đã Ngừng (09/12/2026, việc 6): chỉ chủ hệ thống, gõ đúng tên. */
export async function DELETE(request: Request) {
  return bossRoute(request, async (db, actor, user) => {
    const input = await request.json() as { id?: string; confirmName?: string };
    const r = await removeContact(db, { id: String(input.id ?? ''), confirmName: String(input.confirmName ?? ''), by: actor.id });
    await audit({ request, userId: user.userId, action: 'giao-viec.zalo.xoa-han', target: r.id, detail: `Xoá hẳn khỏi danh bạ Zalo: ${r.name} · huỷ ${r.cancelledTasks} việc chưa xong${r.hadGoi ? ' · xoá gói báo cáo' : ''}${r.hadPairCode ? ' · huỷ mã nối' : ''}` });
    return r;
  }, true);
}
export async function PUT(request: Request) {
  return bossRoute(request, async (db, _actor, user) => {
    const input = await request.json() as typeof DEFAULT_ZALO_SETTINGS & { bosses?: string[]; kenh?: unknown };
    if (input.kenh !== undefined) {
      if (user.role !== 'owner') throw new Error('Chỉ chủ hệ thống đổi kênh gửi.');
      await writeZaloSetting(db, KENH_KEY, validateKenhMap(input.kenh, new Set((await listContacts(db)).map((c) => c.id))));
    } else if (input.bosses !== undefined) { if (user.role !== 'owner') throw new Error('Chỉ chủ hệ thống được cấp quyền.'); await saveBosses(db, input.bosses); }
    else await saveZaloSettings(db, input);
  });
}
