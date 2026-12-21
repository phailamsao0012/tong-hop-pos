const assert = require('node:assert/strict');

module.exports = async function phienWeb(context, base) {
  if (base.pathname !== '/hoc/') return false;
  assert.equal(base.hostname, '127.0.0.1', 'Chỉ chạy trên Worker xem thử cục bộ');
  assert.ok(process.env.ADMIN_MAT_KHAU, 'Cần ADMIN_MAT_KHAU thử');
  const response = await context.request.post(new URL('/api/quan-tri/dang-nhap', base).href, {
    data: { matKhau: process.env.ADMIN_MAT_KHAU },
  });
  assert.equal(response.status(), 200, 'Đăng nhập admin thử');
  return true;
};
