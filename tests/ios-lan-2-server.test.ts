import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createChatApp } from '../chat/app';
import { validateCardPayload } from '../chat/lib/kho';
import { CHAT_SECRET_HEADER } from '../lib/chat/ve';

void test('S15 /api/demo-app mở thêm các đường chỉ đọc của app (khach-tim, van-don-s3, cuoc-goi-nv, cskh-s2), giữ khoá đường hệ thống', async () => {
  const { demoAppTarget, demoReadOnly } = await import('../lib/auth/demo-account');
  for (const [p, expected] of [
    ['/api/demo-app/app/khach-tim', '/api/app/khach-tim'],
    ['/api/demo-app/app/van-don-s3', '/api/app/van-don-s3'],
    ['/api/demo-app/app/cskh-s2', '/api/app/cskh-s2'],
    ['/api/demo-app/app/cuoc-goi-nv', '/api/app/cuoc-goi-nv'],
    ['/api/demo-app/app/don-chi-tiet', '/api/app/don-chi-tiet'],
    ['/api/demo-app/marketing/trend', '/api/marketing/trend'],
  ]) {
    assert.equal(demoAppTarget(p), expected, p);
    assert.equal(demoReadOnly('GET', expected), null);
    assert.ok(demoReadOnly('POST', expected), `POST ${expected} phải bị khoá ở chế độ Demo`);
  }
  assert.equal(demoAppTarget('/api/demo-app/auth/me'), null);
  assert.equal(demoAppTarget('/api/demo-app/users'), null);
});

void test('S6.1–S6.2 validateCardPayload thẻ thông báo ZBS: tối đa 5 dòng, chặn số điện thoại chưa che', () => {
  const valid = validateCardPayload('zbs', {
    senderTag: 'gửi báo cáo 17h',
    title: 'BÁO CÁO BỘ PHẬN VẬN ĐƠN 17H',
    intro: 'Số tính từ 0h đến 17h hôm nay, theo ngày chuyển đi.',
    rows: [
      { label: 'Đơn chuyển đi', value: '102 đơn' },
      { label: 'Doanh số chuyển đi', value: '238,4 tr' },
      { label: 'Hoàn / Hủy', value: '7 / 4', alert: true },
      { label: 'Tháng này', value: '1.544 đơn · 3,59 tỷ' },
    ],
    primaryTitle: 'Mở tab Vận đơn',
    primaryAction: 'app://van-don?period=today',
    secondaryTitle: 'Xem chi tiết',
    secondaryAction: 'app://van-don?period=month',
  });
  assert.equal(valid.kind, 'zbs');

  // Quá 5 dòng → lỗi 400
  assert.throws(() =>
    validateCardPayload('zbs', {
      senderTag: 'gửi báo cáo',
      title: 'QUÁ DÀI',
      intro: 'Mô tả',
      rows: Array.from({ length: 6 }, (_, i) => ({ label: `Dòng ${i}`, value: '10' })),
      primaryTitle: 'Mở',
      primaryAction: 'app://overview',
    }),
  );

  // Chứa SĐT thật chưa che giữa → lỗi 400
  assert.throws(() =>
    validateCardPayload('zbs', {
      senderTag: 'nhắc hẹn gọi lại',
      title: 'ĐẾN GIỜ GỌI LẠI KHÁCH',
      intro: 'Hẹn 15:30 hôm nay',
      rows: [{ label: 'Số điện thoại', value: '0901234567' }],
      primaryTitle: 'Gọi khách',
      primaryAction: 'app://cskh',
    }),
  );
});

void test('S6.3 thông báo đẩy APNs của thẻ ZBS hẹn gọi lại & thẻ khách tuyệt đối không lộ tên khách hay SĐT', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chat-zbs-'));
  const sentPayloads: unknown[] = [];
  const fakeApns = {
    send: async (_dev: unknown, payload: unknown) => {
      sentPayloads.push(payload);
      return { status: 200, dead: false };
    },
    close: () => {},
  };
  const secret = 'khoa-noi-bo-kiem-thu-s6-1234567890';
  const app = createChatApp({
    dbFile: join(dir, 'chat.sqlite'),
    filesDir: join(dir, 'files'),
    secret,
    timers: false,
    apns: fakeApns as never,
  });

  try {
    app.applyDirectory({
      people: [
        { uid: 'nv-cskh-01', name: 'NV901 - Lê Thị Mẫu', title: 'CSKH', team: 'cskh' },
        { uid: 'nv-sale-02', name: 'NV902 - Trần Thu Mẫu', title: 'Sale', team: 'sale' },
      ],
    });
    app.kho.addDevice('nv-cskh-01', 'a'.repeat(64), 'sandbox', 'vn.megatech.tonghoppos');

    await new Promise<void>((resolve) => app.server.listen(0, '127.0.0.1', resolve));
    const port = (app.server.address() as { port: number }).port;

    const r = await fetch(`http://127.0.0.1:${port}/noi-bo/gui`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [CHAT_SECRET_HEADER]: secret,
      },
      body: JSON.stringify({
        uid: 'nv-cskh-01',
        zbs: {
          senderTag: 'nhắc hẹn gọi lại',
          title: 'ĐẾN GIỜ GỌI LẠI KHÁCH',
          intro: 'Lịch hẹn 15:30 hôm nay',
          rows: [
            { label: 'Khách', value: 'Khách Mẫu Đồng Tháp 01', sensitive: true },
            { label: 'Số điện thoại', value: '090•••1101', sensitive: true },
            { label: 'Đơn gần nhất', value: '12/12 · 1,45 tr' },
          ],
          primaryTitle: 'Gọi khách',
          primaryAction: 'app://cskh/callback/cb-1',
          secondaryTitle: 'Ghi cuộc gọi',
        },
      }),
    });
    assert.equal(r.status, 200);
    await new Promise((res) => setTimeout(res, 60));
    assert.equal(sentPayloads.length, 1);
    const rawPush = JSON.stringify(sentPayloads[0]);
    assert.ok(rawPush.includes('ĐẾN GIỜ GỌI LẠI KHÁCH'), 'Tiêu đề màn khoá phải là tiêu đề thẻ');
    assert.ok(rawPush.includes('1,45 tr'), 'Nội dung màn khoá chứa dòng số chính');
    assert.ok(!rawPush.includes('Khách Mẫu Đồng Tháp 01'), 'Không được lộ tên khách trên màn khoá');
    assert.ok(!rawPush.includes('090'), 'Không được lộ SĐT (kể cả che giữa) trên màn khoá');
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
