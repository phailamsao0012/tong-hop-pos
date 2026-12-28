declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    SEARCH_LIMIT?: RateLimit;
    SYNC_SCHEDULER: DurableObjectNamespace<import('../lib/ops/scheduler').SyncScheduler>;
    PANCAKE_POS_API_KEY?: string;
    // Bí mật ký phiên đăng nhập và băm mật khẩu (wrangler secret put AUTH_SECRET).
    AUTH_SECRET?: string;
    // Bí mật cho Telegram bot (bước sau).
    TELEGRAM_BOT_TOKEN?: string;
    ZALO_BOT_TOKEN?: string;
    // Bí mật xác thực webhook Telegram (header X-Telegram-Bot-Api-Secret-Token).
    TELEGRAM_WEBHOOK_SECRET?: string;
    /** Khóa API Brevo để gửi mã OTP; MAIL_FROM là địa chỉ gửi đã xác minh trên Brevo. */
    BREVO_API_KEY?: string;
    MAIL_FROM?: string;
    REPORT_TIMEZONE?: string;
    /** Bí mật Apps Script gửi kèm (header X-Recruit-Secret) khi đẩy dữ liệu tuyển dụng từ Google Sheets. */
    RECRUIT_WEBHOOK_SECRET?: string;
    /** Bí mật chung với web nhân sự (header X-HR-Secret), đặt giống nhau ở cả hai web. */
    HR_SHARED_SECRET?: string;
    /** Khoá chung web tổng ↔ máy chủ nhắn tin (12/12/2026): ký vé chat + header x-chat-secret ở đường nội bộ. Cất C:\thp\bi-mat + Drive. */
    CHAT_SHARED_SECRET?: string;
    /** Địa chỉ máy chủ nhắn tin trên cùng PC, mặc định http://127.0.0.1:8795. */
    CHAT_INTERNAL_URL?: string;
    /** Địa chỉ web nhân sự, vd. https://crm.tonghopposmegatech.io.vn. */
    CRM_URL?: string;
    /** Service Binding tới Worker megatech-crm (web nhân sự); không có thì gọi qua CRM_URL. */
    HR?: Fetcher;
    /** Chỉ có khi chạy wrangler dev --var LOCAL_DEV:1: bỏ ép https để thử qua http://localhost. */
    LOCAL_DEV?: string;
    /** Cloudflare Workers AI (tóm tắt sáng, giai đoạn 6b). */
    AI?: Ai;
    /** Nguồn AI cho tóm tắt sáng / xu hướng (việc 4, 09/12/2026, lib/ai/ai-provider.ts): workers | claude | ollama. Trống = tự chọn Workers AI nếu có. */
    THP_AI_SOURCE?: string;
    /** Workers AI gọi qua mạng (bản PC): mã tài khoản Cloudflare và token chỉ quyền Workers AI (biến bí mật). */
    CF_AI_ACCOUNT_ID?: string;
    CF_AI_TOKEN?: string;
    /** Mô hình chạy trên PC (Ollama), vd. http://127.0.0.1:11434 và tên mô hình. */
    OLLAMA_URL?: string;
    OLLAMA_MODEL?: string;
    /** Khoá Claude API (biến bí mật, đặt trên trang Cloudflare). Không bao giờ ghi ra log hay trả về trình duyệt. */
    ANTHROPIC_API_KEY?: string;
    /** "1" ở Worker bản demo (tong-hop-pos-demo): Pancake và web nhân sự giả, tài khoản demo, xem lib/demo/mode.ts. */
    DEMO_MODE?: string;
    /** Bản xem thử trên PC (07/12/2026): mật khẩu tài khoản demo riêng, trang đăng nhập không in ra. */
    THP_DEMO_PASSWORD?: string;
    /** "1" = tiến trình xem thử trên PC (dải "Bản xem thử · Thoát"). */
    THP_XEM_THU?: string;
    /** "1": sau đồng bộ trả ngay bản báo cáo gần nhất, tính lại ngầm một lượt (worker.ts cachedReport). Hiện chỉ bật ở bản demo. */
    THP_SWR?: string;
    /** "1" chỉ ở bản PC chạy song song (lib/ops/read-only.ts): chặn mọi lệnh sửa, không nhắn tin ra ngoài. Cloudflare không đặt. */
    THP_READ_ONLY?: string;
    /** "1": ghi kèm bảng gọn Marketing khi đồng bộ đơn (lib/reports/mkt-slim.ts, plan Marketing kỳ dài nhanh bước 1). Mặc định tắt. */
    THP_MKT_SLIM_WRITE?: string;
    /** "0": tắt bảng nhớ Hồ sơ nhân sự (lib/reports/staff-profile-cache.ts): không chạy việc đêm, không đọc bản tính sẵn, tính như cũ. Mặc định bật. */
    THP_PROFILE_CACHE?: string;
    /** "1": bốn báo cáo Marketing kỳ dài (> 62 ngày) đọc bảng gọn khi đã điền đủ (lib/reports/mkt-source.ts, bước 3). Mặc định tắt. */
    THP_MKT_SLIM?: string;
    /** "1": bỏ mọi bước xác thực 2 lớp khi đăng nhập (lib/auth/mfa.ts noMfa). Anh Vũ 10/11/2026. */
    THP_NO_MFA?: string;
    /** Thông báo hiện ở trang đăng nhập (trống thì không hiện). Anh Vũ 10/11/2026: báo web cũ bảo trì. */
    THP_LOGIN_NOTICE?: string;
    /** OAuth client ID (loại Web) trên Google Cloud cho nút Đăng nhập bằng Google; trống thì ẩn nút. Không phải bí mật. */
    GOOGLE_CLIENT_ID?: string;
    /** Client ID Android được nhận thêm khi đăng nhập Google trong app, cách nhau dấu phẩy (28/12/2026). Không phải bí mật. */
    GOOGLE_ANDROID_CLIENT_IDS?: string;
    /** Bản cài Android trên PC (pc/apk.ts); nơi khác không có. */
    APK?: import('../lib/shared/ban-android').KhoApk;
    /** Đăng nhập Apple trên app (12/12/2026): client ID thêm ngoài bundle vn.megatech.tonghoppos, cách nhau dấu phẩy. Không phải bí mật. */
    APPLE_CLIENT_IDS?: string;
    /** Khoá Sign in with Apple để thu hồi token khi xoá tài khoản: Team ID, Key ID (không bí mật) và nội dung file .p8 (BÍ MẬT). */
    APPLE_TEAM_ID?: string;
    APPLE_KEY_ID?: string;
    APPLE_PRIVATE_KEY?: string;
    /** Tài khoản dùng thử cho người duyệt Apple (users.is_demo): địa chỉ tiến trình số ảo trên PC (vd http://127.0.0.1:8790),
     *  email + mật khẩu tài khoản demo trên tiến trình đó (mật khẩu là BÍ MẬT, cùng giá trị THP_DEMO_PASSWORD của tiến trình số ảo). */
    THP_DEMO_UPSTREAM?: string;
    THP_DEMO_UPSTREAM_EMAIL?: string;
    THP_DEMO_UPSTREAM_PASSWORD?: string;
    /** Kho R2 riêng tư cho sao lưu đêm (lib/backup.ts). Hiện chỉ bản demo có; web thật chưa gắn thì sao lưu ghi "chưa cấu hình". */
    BACKUP?: R2Bucket;
  }
}
