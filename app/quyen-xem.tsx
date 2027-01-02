'use client';

// Phạm vi xem ở giao diện (28/12/2026). Luật nằm ở máy chủ (lib/auth/access.ts scopeApi); ở đây hỏi đúng hàm đó để không dựng khối
// và không gọi đường mà tài khoản này chắc chắn bị từ chối. Ẩn ở đây chỉ để trang gọn, không thay cho phần máy chủ chặn.
import { createContext, useContext, useState, type ReactNode } from 'react';
import { Eye, Phone, UserRoundX } from 'lucide-react';
import { canView, scopeApi } from '@/lib/auth/access';
import type { SessionUser } from '@/lib/auth/auth';
import { apiJson } from './api-fetch';

type Nguoi = Pick<SessionUser, 'role' | 'phamVi'> & Parameters<typeof scopeApi>[0];
const Ctx = createContext<Nguoi | null>(null);
export const QuyenXem = Ctx.Provider;
/** Tài khoản nhân viên: chỉ có số của chính mình, không có gì để chọn người hay so người. */
export const useLaNhanVien = () => useContext(Ctx)?.role === 'staff';
const URL_GOC = 'https://web.invalid';
/** Câu từ chối máy chủ sẽ trả cho một đường đọc; null = được mở. Chủ hệ thống, giám đốc (không có phạm vi) không cần hỏi. */
export function biDong(u: Nguoi | null, duong: string): string | null {
  return u?.phamVi ? scopeApi(u, 'GET', new URL(duong, URL_GOC)).blocked ?? null : null;
}
/** Chỉ dựng khối khi đường số liệu của khối mở cho tài khoản này. */
export function KhiMo({ duong, children }: { duong: `/api/${string}`; children: ReactNode }) {
  return biDong(useContext(Ctx), duong) === null ? <>{children}</> : null;
}

/** Như KhiMo, cho chỗ cần biết trước khi dựng (tab của một thẻ). */
export const useMo = () => { const u = useContext(Ctx); return (duong: `/api/${string}`) => biDong(u, duong) === null; };

/** Tài khoản này mở được trang nào: nút ở trang khác chỉ hiện khi trang đó mở được. */
export const useXemTrang = (trang: string) => { const u = useContext(Ctx); return !!u && canView(u, trang); };

/** Leader, Mentor chỉ có người của một bộ phận: bảng theo người của bộ phận khác không có dòng nào, nên không dựng (31/12/2026). */
export const useCoNguoi = () => {
  const p = useContext(Ctx)?.phamVi;
  return (boPhan: 'sale' | 'cskh' | 'mkt') => p?.xem !== 'team' || p.boPhan === 'tat_ca' || p.boPhan === boPhan;
};
/** Leader, Mentor đang xem trong phạm vi team: khối chỉ có số cả công ty thì không dựng. */
export const useXemTeam = () => useContext(Ctx)?.phamVi?.xem === 'team';

/** Dòng đầu trang cho tài khoản có phạm vi: số đang xem là của ai. Chưa được cấp thì nói phải nhờ ai làm gì. */
export function DongPhamVi() {
  const u = useContext(Ctx), p = u?.phamVi;
  if (!p) return null;
  if (p.trangThai !== 'ok') return (
    <div className="card mb-4 flex items-start gap-3 p-5">
      <UserRoundX size={22} className="mt-0.5 shrink-0 text-warn" aria-hidden="true" />
      <div className="min-w-0"><b className="block text-base text-ink">{p.ly_do === 'chua_gan_team' ? 'Chưa gán team' : 'Chưa xem được số'}</b><p className="mt-1 text-sm text-ink-2">{p.loiNhac}</p></div>
    </div>
  );
  const team = p.team.map((t) => t.ten).join(', ');
  return (
    <p className="mb-4 flex items-start gap-2 rounded-xl border border-primary/30 bg-tint px-3 py-2 text-[13px] text-ink">
      <Eye size={15} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
      {p.xem === 'minh'
        ? <span><b>Số của bạn</b> ({p.nguoi.map((x) => x.ten).join(', ')}). Trang chỉ tính đơn và khách của bạn; Top 1-2-3 xếp trong team.</span>
        : <span><b>Số của team {team}</b>{p.nguoi.length ? ' và của bạn' : ''}. Không tính người ngoài team.</span>}
    </p>
  );
}

/** Nhân viên thấy số khách đã che; bấm Gọi thì máy chủ kiểm người đang cầm khách, ghi nhật ký rồi mới trả số. Vai trò thấy đủ số thì không hiện nút. */
export function GoiKhach({ khach }: { khach: object | null | undefined }) {
  const laNv = useLaNhanVien(), ref = (khach as { phoneRef?: unknown } | null | undefined)?.phoneRef;
  const [so, setSo] = useState<{ ref: string; dialPhone: string } | null>(null);
  const [loi, setLoi] = useState<string | null>(null);
  const [cho, setCho] = useState(false);
  if (!laNv || typeof ref !== 'string' || !ref) return null;
  if (so?.ref === ref) return <a href={`tel:${so.dialPhone}`} className="num link text-xs font-semibold" onClick={(e) => e.stopPropagation()}>{so.dialPhone}</a>;
  const goi = async () => {
    setCho(true); setLoi(null);
    try {
      const r = await apiJson<{ dialPhone: string }>(`/api/app/khach-goi?ref=${encodeURIComponent(ref)}`);
      setSo({ ref, dialPhone: r.dialPhone });
      window.location.href = `tel:${r.dialPhone}`;
    } catch (e) { setLoi((e as Error).message); } finally { setCho(false); }
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <button type="button" className="btn sm" disabled={cho} onKeyDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); void goi(); }}><Phone size={12} aria-hidden="true" />{cho ? 'Đang lấy số…' : 'Gọi'}</button>
      {loi && <span role="alert" className="text-xs whitespace-normal text-bad">{loi}</span>}
    </span>
  );
}
