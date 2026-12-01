# Marketing: cột "DT New đã nhận" (khách đã trả tiền)

## 1. Mục tiêu
Anh Vũ 01/12/2026: "có cột doanh thu new của mkt, mà khách hàng đã trả tiền". Bảng marketer hiện chỉ có cột "Đã nhận" đếm số đơn, chưa có tiền. Thêm cột tiền "DT New đã nhận" cho từng marketer, từng team MKT và dòng tổng, ở trang Marketing và ở ảnh Marketing của báo cáo Zalo.

## 2. Không được đổi
- Các cột đang có và cách tính của chúng (DT chốt, Đơn New, TL chốt, Hủy, Hoàn, Đã nhận).
- Luật số MKT: chỉ đơn New (người bán thuộc Sale), không tính sàn, không tính số marketer tự giữ.
- Không migration, không bảng mới, không tính lại bảng tính sẵn nếu số đã có sẵn (xem mục 3). Nếu phải thêm cột vào bảng tính sẵn thì dừng, báo anh chi phí và xin phép riêng.

## 3. Hiện trạng (nhánh claude/len-trua-3011)
- `app/marketing-view.tsx:275-292`: nhóm cột Chốt (DT chốt...), nhóm cột Đi (Đơn đi, DT chuyển, Hủy, Hoàn, Đã nhận = số đơn).
- `lib/reports/marketing-overview.ts:122,213`: đã đếm `delivered` (trạng thái Đã nhận, Đã thu tiền) và có `stageMetrics.delivered`. PC xác nhận `stageMetrics.delivered` đã có tiền (net) cho từng marketer và cho kỳ dài (bảng gọn) hay chưa.
- `app/zalo-boss-image.tsx:160`: bảng ảnh Marketing có cột Team MKT, Chi phí, DT New, DT so kỳ trước, Số new, TL chốt.

## 4. Thiết kế
- **Định nghĩa**: DT New đã nhận = tiền các đơn New của marketer đang ở trạng thái Đã nhận hoặc Đã thu tiền, cùng nhóm đơn và cùng mốc ngày với cột DT chốt của bảng. Luôn nhỏ hơn hoặc bằng DT chốt.
- **lib**: trả thêm `deliveredNet` cho từng marketer, team, tổng. Có test.
- **Trang Marketing**: nhóm cột Chốt thêm cột "DT New đã nhận" ngay sau "DT chốt", dòng nhỏ ghi % so với DT chốt. Rê chuột hiện số đơn đã nhận và phép chia. Bấm vào số mở danh sách đơn đã nhận, giữ bộ lọc. Không sinh thanh kéo ngang ở 1366–2560.
- **Ảnh Zalo Marketing**: thêm cột "DT đã nhận" sau cột DT New; chỉnh độ rộng cột để không tràn.
- **demo**: dữ liệu ảo có đơn đã nhận để ảnh chụp có số.

## 5. Các bước
1. Nhánh `claude/mkt-dt-da-nhan` từ đầu `claude/len-trua-3011`: lib + test, trang Marketing, ảnh Zalo.
2. Cloud kiểm: typecheck, lint không tăng, test đầy đủ, build, chụp trang Marketing và ảnh Zalo bằng số ảo.
3. Khi anh đã gõ câu cho phép: PC build thư mục mới, khởi động lại web thật, tránh 30 phút quanh 8h, 12h, 17h, 22h. Lên cùng đợt với việc hoa hồng theo team nếu cả hai đã duyệt.

## 6. Kiểm thử
- Test: DT New đã nhận ≤ DT chốt; đơn hủy, hoàn không vào; tổng các marketer = dòng tổng.
- So trên web thật một kỳ: tổng cột mới khớp tiền của danh sách đơn mở ra khi bấm số.

## 7. Rủi ro
- Kỳ dài đọc bảng tính sẵn chưa có tiền đã nhận: khi đó cột hiện "—" kèm lý do, hoặc xin anh phép thêm vào bảng tính sẵn (không tự làm).
- Lùi lại: trỏ `chay-node.ps1` về thư mục bản trước.
