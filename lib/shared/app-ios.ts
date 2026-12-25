/** Lời gọi từ app iPhone (API.swift luôn gửi X-Megatech-Client: ios). Chỉ để chọn cách trả lời cho app đọc được, không bao giờ dùng để cho thêm quyền. */
export const laAppIos = (request: Request) => (request.headers.get('x-megatech-client') ?? '').toLowerCase() === 'ios';
