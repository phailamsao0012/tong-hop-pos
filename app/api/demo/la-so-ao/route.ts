import { isDemo } from '@/lib/demo/mode';

// Tiến trình số ảo tự báo mình là số ảo (16/12/2026, plan sửa app iPhone lần 2, S15). Web thật chuyển request của tài khoản dùng thử và
// nút Demo của app (lib/auth/demo-account.ts) chỉ khi đầu kia trả { soAo: true }; web thật trả false nên không bao giờ bị nhận nhầm.
export function GET() {
  return Response.json({ soAo: isDemo() }, { headers: { 'Cache-Control': 'no-store' } });
}
