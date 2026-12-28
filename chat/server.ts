// Điểm chạy máy chủ nhắn tin trên PC (plan 2026-12-12-nhan-tin-trong-app, C10): `node dist/chat/server.js` (build: pnpm build:chat).
// Biến môi trường (không ghi giá trị khoá vào đây):
//   CHAT_SHARED_SECRET (bắt buộc, ≥16 ký tự, giống web tổng)   CHAT_PORT (mặc định 8795, chỉ nghe 127.0.0.1; ra ngoài qua đường hầm chat.posmegatech.com)
//   CHAT_DB (mặc định C:\thp\chat\chat.sqlite)   CHAT_FILES_DIR (mặc định C:\thp\chat\tep)   CHAT_BACKUP_DIR (mặc định C:\thp\chat\sao-luu)
//   CHAT_WEB_URL (web tổng cùng PC, mặc định http://127.0.0.1:8787)
//   APNS_KEY_ID, APNS_TEAM_ID, APNS_KEY_FILE (file .p8 trong C:\thp\bi-mat): thiếu thì chat vẫn chạy, chỉ không có thông báo màn khoá.
//   FCM_KEY_FILE (tệp JSON tài khoản dịch vụ Firebase trong C:\thp\bi-mat): thiếu hoặc hỏng thì chat vẫn chạy, chỉ máy Android không có thông báo.
//   CHAT_SCANNER_URL (máy quét ảnh trên PC, mặc định http://127.0.0.1:8797; tắt thì mọi ảnh vào hàng chờ kiểm)   CHAT_SCAN_THRESHOLDS ("0.85,0.4")
//   CHAT_STOP_FLAG (mặc định C:\thp\chat\dung.co: tạo file này thì máy chủ tự đóng gọn và thoát, vòng lặp chay-chat.ps1 mở lại bản mới)
//   CHAT_LINK_ALLOW (trang quen thêm, cách nhau dấu phẩy)   SAFE_BROWSING_API_KEY (khoá Google Safe Browsing; chưa có thì bỏ bước kiểm link độc)
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createChatApp } from './app';
import { Apns } from './lib/apns';
import { docKhoaFcm, Fcm } from './lib/fcm';
import { canhCoDung } from './lib/co-dung';
import { httpScanner, parseThresholds } from './lib/kiem-duyet';

const env = process.env;
const secret = env.CHAT_SHARED_SECRET?.trim() ?? '';
if (secret.length < 16) {
  console.error('Thiếu CHAT_SHARED_SECRET (≥16 ký tự).');
  process.exit(1);
}
const root = process.platform === 'win32' ? 'C:\\thp\\chat' : `${env.HOME ?? '.'}/thp-chat`;
const sep = process.platform === 'win32' ? '\\' : '/';
const dbFile = env.CHAT_DB || `${root}${sep}chat.sqlite`;
const filesDir = env.CHAT_FILES_DIR || `${root}${sep}tep`;
const backupDir = env.CHAT_BACKUP_DIR || `${root}${sep}sao-luu`;
mkdirSync(dirname(dbFile), { recursive: true });
mkdirSync(filesDir, { recursive: true });

let apns: Apns | null = null;
if (env.APNS_KEY_ID && env.APNS_TEAM_ID && env.APNS_KEY_FILE) {
  try { apns = new Apns({ keyPem: readFileSync(env.APNS_KEY_FILE, 'utf8'), keyId: env.APNS_KEY_ID, teamId: env.APNS_TEAM_ID }); }
  catch (e) { console.error('Không đọc được khoá APNs, chạy không thông báo:', e instanceof Error ? e.message : e); }
}
let fcm: Fcm | null = null;
if (env.FCM_KEY_FILE) {
  try { fcm = new Fcm(docKhoaFcm(readFileSync(env.FCM_KEY_FILE, 'utf8'))); }
  catch (e) { console.error('Không đọc được khoá FCM, máy Android không có thông báo:', e instanceof Error ? e.message : e); }
}

const app = createChatApp({
  dbFile, filesDir, backupDir, secret, webUrl: env.CHAT_WEB_URL, apns, fcm,
  scanner: httpScanner(env.CHAT_SCANNER_URL || 'http://127.0.0.1:8797'), thresholds: parseThresholds(env.CHAT_SCAN_THRESHOLDS),
  linkAllow: (env.CHAT_LINK_ALLOW ?? '').split(',').map((d) => d.trim().toLowerCase()).filter(Boolean), safeBrowsingKey: env.SAFE_BROWSING_API_KEY?.trim() || undefined,
});
const port = Number(env.CHAT_PORT || 8795);
const stop = () => { void app.close().then(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref(); };
app.server.listen(port, '127.0.0.1', () => {
  console.log(`Máy chủ nhắn tin chạy ở 127.0.0.1:${port} · thông báo màn khoá: ${apns ? 'bật' : 'tắt (chưa có khoá APNs)'} · Android: ${fcm ? 'bật' : 'tắt (chưa có khoá FCM)'}`);
  // Chỉ canh sau khi giữ được cổng: bản mới đang chờ cổng không được xoá mất cờ dành cho bản cũ.
  canhCoDung(env.CHAT_STOP_FLAG || `${root}${sep}dung.co`, () => { console.log('Thấy file cờ, máy chủ nhắn tin dừng để đổi bản.'); stop(); });
});
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
