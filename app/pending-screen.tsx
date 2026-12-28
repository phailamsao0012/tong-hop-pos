'use client';

// Màn "Chờ duyệt" trên web (12/12/2026, plan app iOS S1/B4): tài khoản tự tạo trên app, chưa được chủ hệ thống duyệt.
// Không trang số liệu nào; chỉ có Đăng xuất. Xoá tài khoản làm trong app (Thêm → Xoá tài khoản).
import { useState } from 'react';
import { Clock3, LogOut } from 'lucide-react';
import { apiJson } from './api-fetch';

export function PendingScreen({ name, email }: { name: string; email: string }) {
  const [busy, setBusy] = useState(false);
  const logout = async () => {
    setBusy(true);
    await apiJson('/api/auth/logout', 'POST').catch(() => null);
    window.location.href = '/login';
  };
  return (
    <main className="den-page">
      <section className="den-card" aria-labelledby="cho-duyet-title">
        <div className="den-head">
          <span className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-[rgb(125_190_52/.16)] text-[#7dbe34]"><Clock3 size={28} aria-hidden="true" /></span>
          <h1 id="cho-duyet-title" className="den-title" style={{ fontSize: 26 }}>Chờ duyệt</h1>
          <p className="den-sub">Tài khoản đang chờ chủ hệ thống duyệt.</p>
        </div>
        <p className="den-msg ok"><span><b>{name}</b> · {email}<br />Khi được duyệt, đăng nhập lại là thấy đúng các trang được cấp. Trước đó chưa xem được số liệu nào.</span></p>
        <button type="button" className="den-submit" disabled={busy} onClick={() => void logout()}><LogOut size={18} className="mr-2" />{busy ? 'Đang đăng xuất…' : 'Đăng xuất'}</button>
      </section>
    </main>
  );
}
