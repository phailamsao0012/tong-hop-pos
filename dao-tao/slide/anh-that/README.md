# Ảnh ca thật

Đặt ảnh do Đầu não cấp vào `anh-that/<mã bài>/` cùng file `NGUON.md`. Ghi rõ tên tệp, dấu hiệu trong ảnh, nguồn, giấy phép và tình trạng duyệt. Ưu tiên ảnh trại hoặc bác sĩ công ty. Ảnh nguồn mở có thể dùng khi có giấy phép Public Domain, CC0, CC BY hoặc CC BY-SA và ghi công đúng điều kiện.

Thêm mảng `anh` vào slide tương ứng trong JSON bài:

```json
{
  "anh": [
    {
      "tep": "<tên tệp JPEG, PNG hoặc WebP>",
      "dau_hieu": "<chú thích do Đầu não cấp>",
      "nguon": "<nguồn và tên tác giả hoặc đơn vị>",
      "giay_phep": "<tên hoặc điều kiện giấy phép>",
      "duyet": false,
      "benh_tich": false
    }
  ]
}
```

Với slide dấu hiệu theo vùng, thêm `vung` cùng mã hotspot (ví dụ `mat`) hoặc `the` cùng tên mục (ví dụ `Cấp tính`). Có thể ghi cả hai trường để ảnh xuất hiện ở cả hai chế độ. `benh_tich: true` che ảnh bệnh tích mổ khám cho đến khi học viên bấm “Xem ảnh”. Thiếu chú thích, nguồn hoặc giấy phép thì ảnh bị loại khỏi giao diện.

Mỗi ảnh tối đa 1.600 px cạnh dài và dưới 300 KB. Kiểm bằng `python3 dao-tao/slide/kiem/anh-that.py` với Python có Pillow nếu có file ảnh.
