# Bổ sung câu hỏi đợt 3: đổi câu gõ chữ thành trắc nghiệm, bù bài thiếu câu

Ngày viết: 21/12/2026. Người soạn: Đầu não. Người làm: Codex. Nhánh: `codex/dao-tao-bai-hoc` (cùng nhánh với việc gắn web), phần này chỉ sửa `dao-tao/slide/du-lieu/*.json`, `dao-tao/slide/khung/cau-hoi.js` và `dao-tao/slide/kiem/`.

## Vì sao

- 222 trên 313 câu đang bắt người học gõ câu trả lời trùng từng chữ với đáp án (`dap_an_chu`). Người học thật không qua nổi.
- 16 bài thiếu 1 đến 3 câu chấm điểm nên chưa có bài kiểm tra.

Lỗi nằm ở bản nháp bài của Đầu não (chỉ ghi câu hỏi và đáp án, chưa ghi lựa chọn), không phải lỗi của Codex.

## Việc 1. Đổi 222 câu gõ chữ thành câu chọn một đáp án

Với mỗi câu trong khối JSON ở Phụ lục A (tìm theo mã bài và đúng chuỗi `de`):

1. Bỏ `dap_an_chu`. Thêm `lua_chon` gồm 4 ý: ý `dung` (giữ nguyên từng chữ) và 3 ý `sai`.
2. `dap_an` là vị trí của ý đúng trong `lua_chon`. Trong file, xoay vị trí ý đúng đều giữa 4 chỗ (không để ý đúng luôn đứng đầu). Lúc hiện ra vẫn trộn thứ tự như các câu chọn đáp án đang có.
3. `kieu` giữ nguyên (`tinh-huong` hoặc `tinh-lieu`). Câu `tinh-lieu` đã có `lua_chon` thì hiện như câu chọn đáp án, không hiện ô nhập số.
4. Giữ nguyên `giai_thich`, `slide_lien_quan`, `cho_duyet`, `on_tap`.
5. Không sửa chữ của `de`, `dung`, `sai`. Thấy chỗ nào ý sai lại trùng nghĩa với ý đúng thì **không tự sửa**, ghi vào BAN-GIAO để Đầu não xem.
6. Sau khi xong không còn câu nào dùng `dap_an_chu`. Xoá hàm `dienTheoNguon` trong `khung/cau-hoi.js`.
7. `kiem/doi-chieu.py`: ý sai không có trong bài nguồn, nên bộ kiểm lấy file này làm nguồn cho `lua_chon` (đọc bằng `git show` như các file nguồn khác).

## Việc 2. Thêm câu cho 16 bài thiếu

Thêm các câu ở Phụ lục B vào cuối `cau_hoi` của bài tương ứng: `kieu` = `tinh-huong`, `cho_duyet` = false, `lua_chon` 4 ý, `giai_thich` = ý đúng, `slide_lien_quan` = slide có nội dung đó. Các câu này lấy từ nhãn sản phẩm và lịch trong sheet đã có sẵn trong bài.

Hai bài giữ nguyên "Bài này chưa có bài kiểm tra", không thêm câu:

- **N1**: cả bài là kiến thức chung chờ sếp duyệt.
- **SP09 GANMAX PRO**: sheet ghi "chưa chốt", chưa bán.

## Nghiệm thu

| Mã | Phải đạt |
| --- | --- |
| C1 | Không còn `dap_an_chu` trong `du-lieu/*.json` |
| C2 | 222 câu ở Phụ lục A đều có đúng 4 `lua_chon`, ý đúng trùng từng chữ với `dung` |
| C3 | 54 bài (trừ N1, SP09) có từ 5 câu chấm điểm trở lên |
| C4 | Ý đúng không dồn một vị trí: mỗi vị trí chiếm 15% đến 35% số câu |
| C5 | Mở thử 5 bài bất kỳ, làm bài kiểm tra bằng chuột: không còn ô gõ chữ |
| C6 | `doi-chieu.py`, `anh-that.py`, `trinh-duyet.cjs` đều đạt |

## Phụ lục A. Lựa chọn cho 222 câu

```json
{
 "N2": [
  {
   "de": "E. coli, Newcastle, cầu trùng, aflatoxin thuộc nhóm nào?",
   "dung": "Vi khuẩn, virus, ký sinh trùng, độc tố nấm mốc.",
   "sai": [
    "Đều là vi khuẩn",
    "Virus, vi khuẩn, nấm mốc, ký sinh trùng",
    "Ký sinh trùng, vi khuẩn, virus, độc tố nấm mốc"
   ]
  },
  {
   "de": "Bệnh virus phòng bằng gì là chính?",
   "dung": "Vắc xin, sát trùng, nâng đề kháng.",
   "sai": [
    "Kháng sinh liều cao",
    "Men tiêu hoá",
    "Thuốc giải độc gan"
   ]
  },
  {
   "de": "Khách: \"uống 2 bữa chưa thấy đỡ, thuốc dỏm à?\" Trả lời theo sheet?",
   "dung": "Bệnh đã ủ từ trước, đề kháng đang yếu, cần duy trì đủ liệu trình.",
   "sai": [
    "Thuốc hợp với đàn khác, anh chị đổi thuốc đi",
    "Anh chị tăng gấp đôi liều là đỡ ngay",
    "Chắc anh chị pha sai, bên em không chịu trách nhiệm"
   ]
  },
  {
   "de": "Vì sao không bỏ dở kháng sinh khi con vật vừa đỡ?",
   "dung": "Vì vi khuẩn còn sót sẽ lờn thuốc và bệnh quay lại.",
   "sai": [
    "Vì thuốc còn thừa thì phí",
    "Vì dừng sớm làm con vật chậm lớn",
    "Vì nhãn bắt dùng hết cả hộp"
   ]
  }
 ],
 "N3": [
  {
   "de": "20 heo × 50 kg, FLODOXY 1 g/10–15 kg.",
   "dung": "67–100 g/ngày.",
   "sai": [
    "40–50 g/ngày",
    "100–150 g/ngày",
    "670–1.000 g/ngày"
   ]
  },
  {
   "de": "2.000 gà × 1,5 kg, GENTADOX MAX 1 g/8–10 kg.",
   "dung": "300–375 g/ngày.",
   "sai": [
    "200–250 g/ngày",
    "240–300 g/ngày",
    "3.000–3.750 g/ngày"
   ]
  },
  {
   "de": "\"Ngưng thuốc 21 ngày\" nghĩa là gì?",
   "dung": "Dừng thuốc ít nhất 21 ngày trước khi giết mổ.",
   "sai": [
    "Nghỉ 21 ngày rồi dùng lại đợt hai",
    "Dùng thuốc đủ 21 ngày mới dừng",
    "Sau 21 ngày thuốc mới có tác dụng"
   ]
  },
  {
   "de": "Theo sheet, nái chửa giai đoạn nào không nên dùng kháng sinh?",
   "dung": "20 ngày gần đẻ.",
   "sai": [
    "20 ngày đầu sau phối",
    "Giữa kỳ chửa",
    "Lúc nào cũng dùng bình thường"
   ]
  },
  {
   "de": "Khách muốn dùng gấp đôi liều cho nhanh khỏi. Việc đúng?",
   "dung": "Không tư vấn vượt nhãn; chuyển bác sĩ thú y.",
   "sai": [
    "Đồng ý vì nhanh khỏi là tốt cho khách",
    "Bảo khách dùng gấp rưỡi cho an toàn",
    "Bảo khách gộp thêm một kháng sinh khác"
   ]
  }
 ],
 "N4": [
  {
   "de": "Xếp đúng thứ tự sáu câu hỏi.",
   "dung": "Con gì; bao nhiêu con, bao nhiêu kg; bao nhiêu con bị; mấy ngày, biểu hiện; đã dùng gì; sốt, xuất bán, chửa đẻ.",
   "sai": [
    "Bao giờ xuất bán; con gì; đã dùng thuốc gì; bao nhiêu con bị; mấy ngày, biểu hiện; bao nhiêu con, bao nhiêu kg",
    "Đã dùng thuốc gì; con gì; bao giờ xuất bán; mấy ngày, biểu hiện; bao nhiêu con bị; bao nhiêu con, bao nhiêu kg",
    "Mấy ngày, biểu hiện; bao giờ xuất bán; con gì; bao nhiêu con bị; đã dùng thuốc gì; bao nhiêu con, bao nhiêu kg"
   ]
  },
  {
   "de": "Đâu là đèn đỏ?",
   "dung": "Chết nhiều, co giật, phân máu, nái chửa, dùng 3 ngày không đỡ.",
   "sai": [
    "Ăn chậm hơn một bữa, vẫn nhanh nhẹn",
    "Một con ho nhẹ khi đổi thời tiết, vẫn ăn hết cữ",
    "Heo thịt ăn khoẻ, khách muốn vỗ béo"
   ]
  },
  {
   "de": "Vì sao phải hỏi \"bao giờ xuất bán\"?",
   "dung": "Để tính thời gian ngưng thuốc.",
   "sai": [
    "Để biết khách có tiền mua thêm không",
    "Để tính số gói bán được",
    "Để hẹn ngày gọi chăm sóc lại"
   ]
  },
  {
   "de": "Khách: \"lợn sốt, tai tím, chết 3 con từ hôm qua\". Việc đúng?",
   "dung": "Đèn đỏ: chuyển bác sĩ ngay, dặn không bán chạy, sát trùng, cách ly.",
   "sai": [
    "Bán ngay kháng sinh liều cao nhất",
    "Bảo khách theo dõi thêm vài ngày rồi tính",
    "Khuyên bán gấp đàn còn lại"
   ]
  }
 ],
 "L02": [
  {
   "de": "Khách: \"heo 9 kg mới tách mẹ 5 ngày, đi phân vàng\". Bốn câu cần hỏi ngay là gì?",
   "dung": "Còn bú không, phân gì, thời tiết, có đổi cám hoặc tách đàn và có tập ăn trước không.",
   "sai": [
    "Giá bán heo, số nái, loại vắc xin, tên trại",
    "Đã tiêm sắt chưa, nái đẻ lứa mấy, chuồng mấy ô, cám hãng nào",
    "Heo giống gì, mua ở đâu, bao giờ bán, nuôi mấy lứa"
   ]
  },
  {
   "de": "Sản phẩm vai trò hỗ trợ (H) trong bài?",
   "dung": "ALLZYME, GLUCO K C, Bio-Nano Growth",
   "sai": [
    "GENTADOX, FLODOXY, MONOCOX",
    "BENCID 100, SUPER BIO-100, GOOD KILL",
    "NUTRIMAX, AN THAI BỔ NÁI, CANXI KHOÁNG"
   ]
  },
  {
   "de": "Ô 20 con, mỗi con 10 kg, dùng GENTADOX theo nhãn 1 g/10 kg. Cần bao nhiêu gam mỗi ngày?",
   "dung": "20 g.",
   "sai": [
    "2 g",
    "100 g",
    "200 g"
   ]
  }
 ],
 "L03": [
  {
   "de": "Con nào trong ô hay bị trước?",
   "dung": "Con to, ăn khoẻ nhất.",
   "sai": [
    "Con nhỏ, còi nhất",
    "Con nái già",
    "Con mới sinh trong 3 ngày"
   ]
  },
  {
   "de": "Mí mắt sưng húp ở heo 15 kg sau cai sữa gợi ý bệnh nào?",
   "dung": "Sưng phù đầu.",
   "sai": [
    "Tai xanh",
    "Lở mồm long móng",
    "Suyễn lợn"
   ]
  },
  {
   "de": "Triệu chứng của sưng phù đầu?",
   "dung": "Mí mắt sưng, kêu khàn, đi loạng choạng, chết đột ngột",
   "sai": [
    "Ho kéo dài, thở thể bụng, chậm lớn",
    "Mụn nước ở mõm và kẽ móng",
    "Dấu đỏ hình vuông, hình thoi trên da"
   ]
  },
  {
   "de": "Khách: \"heo 15 kg tiêu chảy, dùng kháng sinh đỡ rồi bị lại, mặt sưng, xù lông\". Trả lời phù hợp?",
   "dung": "Khả năng E. coli sưng phù đầu; cắt cám cho ăn rau lang, trộn toàn đàn men cao tỏi + GENTADOX; phần thuốc tiêm chuyển bác sĩ.",
   "sai": [
    "Khả năng tai xanh; không cần làm gì, bệnh tự khỏi",
    "Khả năng giun sán; chỉ cần tẩy giun",
    "Khả năng thiếu sắt; tiêm sắt là đủ"
   ]
  },
  {
   "de": "Ô 30 con × 15 kg dùng FLODOXY 1 g/10–15 kg. Khoảng liều mỗi ngày?",
   "dung": "30–45 g.",
   "sai": [
    "3–4,5 g",
    "300–450 g",
    "45–60 g"
   ]
  }
 ],
 "L04": [
  {
   "de": "Dấu hiệu phân biệt phó thương hàn với tiêu chảy E. coli?",
   "dung": "Sốt và tím tai, bụng.",
   "sai": [
    "Mí mắt sưng húp",
    "Ho về sáng sớm",
    "Mụn nước ở kẽ móng"
   ]
  },
  {
   "de": "Sản phẩm có ghi Salmonella hoặc phó thương hàn trên nhãn?",
   "dung": "FLODOXY, MONOCOX, GENTADOX MAX.",
   "sai": [
    "BOGARU, DETOX POWER, NUTRIMAX",
    "CANXI KHOÁNG, AN THAI BỔ NÁI, BỔ ĐẬM ĐẶC",
    "SUPER BIO-100, GOOD KILL, GLUCAN IMMUNO"
   ]
  },
  {
   "de": "Tên quốc tế của bệnh?",
   "dung": "Salmonellosis.",
   "sai": [
    "Colibacillosis",
    "Swine erysipelas",
    "Classical Swine Fever"
   ]
  },
  {
   "de": "Khách: \"heo 30 kg sốt, tai tím, phân vàng thối, đã chết 3 con trong 2 ngày\". Việc đúng?",
   "dung": "Chuyển bác sĩ thú y ngay, nhắc tách đàn và sát trùng.",
   "sai": [
    "Bán kháng sinh liều gấp đôi cho nhanh",
    "Khuyên khách bán chạy số heo còn lại",
    "Bảo khách chờ thêm vài ngày xem sao"
   ]
  },
  {
   "de": "10 con × 30 kg, MONOCOX 5 g/10 kg. Mỗi ngày?",
   "dung": "150 g.",
   "sai": [
    "15 g",
    "50 g",
    "300 g"
   ]
  }
 ],
 "L05": [
  {
   "de": "Thời điểm ho rõ nhất?",
   "dung": "Sáng sớm, chiều tối, khi bị đuổi chạy.",
   "sai": [
    "Giữa trưa nắng",
    "Ngay sau khi ăn no",
    "Lúc nằm ngủ yên ban đêm"
   ]
  },
  {
   "de": "Khách: \"heo thở giật bụng\". Việc cần làm theo tài liệu?",
   "dung": "Hỏi thở bao nhiêu hôm, xin video gửi bác sĩ thú y.",
   "sai": [
    "Bán ngay kháng sinh mạnh nhất, không cần hỏi thêm",
    "Bảo khách tự tiêm theo liều trên mạng",
    "Khuyên khách bán đàn"
   ]
  },
  {
   "de": "Khách: \"uống 2 bữa chưa thấy hiệu quả\". Giải thích đúng?",
   "dung": "Mầm bệnh đã ủ từ trước, đề kháng yếu, cần duy trì 5–7 ngày.",
   "sai": [
    "Thuốc không hợp, đổi ngay loại khác",
    "Liều còn thấp, tăng gấp đôi",
    "Thuốc chỉ có tác dụng sau 1 tháng"
   ]
  },
  {
   "de": "Bể 1.000 lít nước uống, DOXY TYLO 1 kg/2.000–3.000 lít. Cần bao nhiêu?",
   "dung": "Khoảng 330–500 g.",
   "sai": [
    "33–50 g",
    "Khoảng 100–150 g",
    "2–3 kg"
   ]
  }
 ],
 "L06": [
  {
   "de": "Vì sao gọi là \"viêm phổi dính sườn\"?",
   "dung": "Màng phổi viêm tơ huyết làm phổi dính vào thành ngực.",
   "sai": [
    "Xương sườn bị gãy dính vào nhau",
    "Heo nằm ép sườn xuống nền",
    "Da vùng sườn dính ghẻ"
   ]
  },
  {
   "de": "Dấu hiệu gợi ý APP thể quá cấp?",
   "dung": "Chết đột ngột, bọt lẫn máu ở mũi miệng.",
   "sai": [
    "Tiêu chảy phân vàng kéo dài",
    "Mụn nước ở mõm",
    "Da nổi dấu hình vuông"
   ]
  },
  {
   "de": "Tên tác nhân? *",
   "dung": "Actinobacillus pleuropneumoniae.",
   "sai": [
    "Pasteurella multocida",
    "Streptococcus suis",
    "Mycoplasma hyopneumoniae"
   ]
  },
  {
   "de": "Khách hỏi \"viêm phổi dính sườn dùng thuốc nhà mình được không\". Trả lời an toàn?",
   "dung": "Dùng được theo liều nhãn cho đàn còn ăn; con bệnh nặng cần bác sĩ thú y tư vấn thêm.",
   "sai": [
    "Dùng gấp đôi liều nhãn là khỏi chắc chắn",
    "Không cần thuốc, bệnh tự khỏi",
    "Chỉ cần phun sát trùng là đủ"
   ]
  },
  {
   "de": "Yếu tố làm bệnh nổ ra?",
   "dung": "Vận chuyển, ghép đàn, đổi thời tiết, chuồng bí.",
   "sai": [
    "Tiêm sắt cho heo con",
    "Đổi màu máng ăn",
    "Cho ăn thêm rau xanh"
   ]
  }
 ],
 "L07": [
  {
   "de": "Dấu hiệu đặc trưng thể cấp?",
   "dung": "Sưng phù vùng hầu, cổ, thở khò khè.",
   "sai": [
    "Mụn nước ở kẽ móng",
    "Tiêu chảy phân trắng",
    "Mí mắt sưng húp, kêu khàn"
   ]
  },
  {
   "de": "Tác nhân? *",
   "dung": "Pasteurella multocida.",
   "sai": [
    "Actinobacillus pleuropneumoniae",
    "Salmonella",
    "Porcine circovirus typ 2"
   ]
  },
  {
   "de": "Sản phẩm có ghi tụ huyết trùng hoặc Pasteurella trên nhãn?",
   "dung": "FLODOXY, GENTADOX MAX, BENCID 100 (sát trùng).",
   "sai": [
    "NUTRIMAX, AN THAI BỔ NÁI",
    "BOGARU, DETOX POWER",
    "CANXI KHOÁNG, SUPER BIO-100"
   ]
  },
  {
   "de": "Mùa hay gặp?",
   "dung": "Giao mùa, nóng ẩm, mưa nhiều.",
   "sai": [
    "Giữa mùa khô, trời mát",
    "Chỉ gặp vào mùa đông rét",
    "Không liên quan thời tiết"
   ]
  },
  {
   "de": "Khách: \"heo 50 kg sốt cao, cổ sưng, thở khò khè\". Việc đúng?",
   "dung": "Chuyển bác sĩ thú y ngay; nhắc tách đàn, sát trùng.",
   "sai": [
    "Bán kháng sinh gấp đôi liều nhãn",
    "Bảo khách chờ 3 ngày rồi báo lại",
    "Chỉ tư vấn thuốc bổ"
   ]
  }
 ],
 "L08": [
  {
   "de": "Dấu hiệu thần kinh điển hình của liên cầu?",
   "dung": "Nằm nghiêng bơi chèo, co giật, nghiêng đầu.",
   "sai": [
    "Ho khan về sáng",
    "Tiêu chảy phân vàng",
    "Mụn nước ở mõm"
   ]
  },
  {
   "de": "Việc về cho ăn theo tài liệu công ty?",
   "dung": "Bắt buộc giảm hoặc cắt ăn.",
   "sai": [
    "Cho ăn tăng gấp đôi",
    "Cho ăn như thường",
    "Đổi sang cám đậm đặc hơn"
   ]
  },
  {
   "de": "Nghe khách tả \"heo co giật bơi chèo, sốt cao\", nhân viên làm gì trước?",
   "dung": "Chuyển bác sĩ thú y ngay.",
   "sai": [
    "Tư vấn thuốc bột trộn cám",
    "Bảo khách theo dõi thêm",
    "Tư vấn thuốc bổ vỗ béo"
   ]
  },
  {
   "de": "Việc nhân viên tự hướng dẫn được?",
   "dung": "Phun sát trùng mỗi sáng, làm mát, cho uống GLUCO K C, giảm ăn",
   "sai": [
    "Tự tính liều thuốc tiêm cho khách",
    "Cắt tai lấy máu",
    "Tăng gấp đôi cám"
   ]
  },
  {
   "de": "Vì sao không xếp thuốc bột nào vai trò T trong bài này?",
   "dung": "Nhãn không ghi liên cầu và heo co giật không tự ăn uống được.",
   "sai": [
    "Vì thuốc bột đắt hơn thuốc tiêm",
    "Vì heo co giật vẫn ăn rất khoẻ",
    "Vì công ty không có thuốc bột nào"
   ]
  }
 ],
 "L09": [
  {
   "de": "Biểu hiện của khớp viêm?",
   "dung": "Sưng, nóng, đau, què.",
   "sai": [
    "Lạnh, mềm, không đau",
    "Nổi mụn nước",
    "Da tróc vảy trắng"
   ]
  },
  {
   "de": "Heo yếu chân cả đàn, nái sau đẻ, không sốt, khớp không nóng nghĩ tới gì trước?",
   "dung": "Thiếu khoáng, tư vấn CANXI KHOÁNG và hỏi bác sĩ.",
   "sai": [
    "Liên cầu, bán ngay kháng sinh liều cao",
    "Lở mồm long móng, báo dịch",
    "Dịch tả Châu Phi"
   ]
  },
  {
   "de": "Lịch trong ngày của bác sĩ công ty cho viêm khớp (phần nhân viên hướng dẫn được)?",
   "dung": "Trưa uống kháng sinh công ty, tối ăn men tỏi.",
   "sai": [
    "Sáng uống kháng sinh, trưa nhịn ăn",
    "Tối uống kháng sinh, sáng tiêm",
    "Trộn men tỏi và kháng sinh chung một bữa sáng"
   ]
  },
  {
   "de": "Khách: \"heo 55 kg bỏ ăn, nổi ban, đau khớp, táo\". Việc đúng?",
   "dung": "Chuyển bác sĩ tư vấn thuốc tiêm; hướng dẫn trộn thuốc công ty toàn đàn theo liều nhãn.",
   "sai": [
    "Bảo khách tự tiêm gấp đôi liều",
    "Chỉ bán men tiêu hoá",
    "Bảo khách chờ thêm một tuần"
   ]
  },
  {
   "de": "Việc phòng bệnh ở chuồng đẻ?",
   "dung": "Sát trùng dụng cụ bấm nanh, cắt đuôi, sát trùng rốn, nền khô có lót.",
   "sai": [
    "Tăng cám cho nái",
    "Tắm heo con bằng nước lạnh",
    "Không cần làm gì ở chuồng đẻ"
   ]
  }
 ],
 "L10": [
  {
   "de": "PRRS viết đầy đủ là gì?",
   "dung": "Porcine Reproductive and Respiratory Syndrome.",
   "sai": [
    "Pig Rapid Respiratory Sickness",
    "Porcine Red Rash Syndrome",
    "Postweaning Respiratory and Rash Syndrome"
   ]
  },
  {
   "de": "Biểu hiện trên nái?",
   "dung": "Sảy thai giai đoạn cuối, đẻ non, thai chết, mất sữa.",
   "sai": [
    "Mí mắt sưng húp, kêu khàn",
    "Khớp sưng nóng, què",
    "Mụn nước ở núm vú"
   ]
  },
  {
   "de": "Theo tài liệu công ty, tiêm phòng tai xanh cho heo con từ khi nào?",
   "dung": "Từ 6 tuần tuổi trở lên.",
   "sai": [
    "Ngay ngày đầu mới sinh",
    "Từ 6 tháng tuổi",
    "Chỉ tiêm cho nái"
   ]
  },
  {
   "de": "Sản phẩm vai trò hỗ trợ đề kháng, hồi phục?",
   "dung": "GLUCAN IMMUNO, GLUCO K C, BỔ ĐẬM ĐẶC.",
   "sai": [
    "GENTADOX, FLODOXY, DOXY TYLO",
    "BENCID 100, GOOD KILL, SUPER BIO-100",
    "MONOCOX, OXYTETRA 50, GENTADOX MAX"
   ]
  },
  {
   "de": "Khách: \"tai xanh uống Gentadox có khỏi không?\" Trả lời đúng?",
   "dung": "Không có thuốc chữa virus; kháng sinh chỉ chống bội nhiễm theo chỉ định bác sĩ; cần sát trùng, nâng đề kháng, tiêm phòng đàn chưa bệnh.",
   "sai": [
    "Có, uống 5 ngày là khỏi",
    "Có, nhưng phải gấp đôi liều",
    "Không, phải dùng FLODOXY mới khỏi"
   ]
  }
 ],
 "L11": [
  {
   "de": "\"Sai cô\" là cách gọi của bệnh do tác nhân nào?",
   "dung": "Porcine circovirus typ 2 (PCV2).",
   "sai": [
    "Salmonella",
    "Mycoplasma hyopneumoniae",
    "Virus dịch tả lợn"
   ]
  },
  {
   "de": "Theo tài liệu công ty, cách phòng circo?",
   "dung": "Tiêm vắc xin từ nhỏ.",
   "sai": [
    "Trộn kháng sinh quanh năm",
    "Tẩy giun định kỳ",
    "Chỉ cần phun sát trùng"
   ]
  },
  {
   "de": "Khách: \"heo nổi mẩn đỏ, bỏ ăn\". Câu hỏi phải hỏi trước theo tài liệu?",
   "dung": "Mới đây có phun thuốc muỗi không.",
   "sai": [
    "Heo nặng bao nhiêu kg",
    "Bao giờ xuất bán",
    "Cám hãng nào"
   ]
  },
  {
   "de": "Sản phẩm hỗ trợ heo còi cọc?",
   "dung": "Bio-Nano Growth, ALLZYME, BỔ ĐẬM ĐẶC.",
   "sai": [
    "GENTADOX, FLODOXY, MONOCOX",
    "BENCID 100, GOOD KILL, SUPER BIO-100",
    "AN THAI BỔ NÁI, CANXI KHOÁNG, GLUCO K C"
   ]
  },
  {
   "de": "Dấu đỏ hình vuông, hình thoi nổi gờ là bệnh nào, khác circo ra sao?",
   "dung": "Đóng dấu lợn; circo là mảng tròn, loang lổ ở mông, đùi sau.",
   "sai": [
    "Tai xanh; circo là mụn nước ở móng",
    "Lở mồm long móng; circo là dấu hình vuông",
    "Ghẻ; circo là dấu hình thoi nổi gờ"
   ]
  }
 ],
 "L12": [
  {
   "de": "Tên quốc tế của dịch tả lợn Châu Phi?",
   "dung": "African Swine Fever (ASF).",
   "sai": [
    "Classical Swine Fever (CSF)",
    "Foot-and-Mouth Disease (FMD)",
    "Swine erysipelas"
   ]
  },
  {
   "de": "Bệnh tích điển hình nhất?",
   "dung": "Lách sưng rất to, đen, mủn.",
   "sai": [
    "Phổi dính sườn",
    "Mí mắt sưng húp",
    "Khớp sưng có mủ"
   ]
  },
  {
   "de": "Bình 20 lít, phun khi có dịch theo nhãn BENCID 100 (33–40 ml/10 lít). Cần bao nhiêu?",
   "dung": "66–80 ml.",
   "sai": [
    "33–40 ml",
    "20–25 ml",
    "132–160 ml"
   ]
  },
  {
   "de": "Khách: \"xóm em có dịch tả Châu Phi, mua thuốc gì chữa?\" Trả lời đúng?",
   "dung": "Không có thuốc chữa; tập trung sát trùng, cách ly, nâng đề kháng, hỏi thú y về vắc xin; nghi bệnh thì báo thú y địa phương.",
   "sai": [
    "Dùng GENTADOX 5 ngày",
    "Tiêm vắc xin là khỏi ngay",
    "Dùng men tiêu hoá liều cao"
   ]
  },
  {
   "de": "Việc tuyệt đối không làm khi nghi dịch?",
   "dung": "Bán chạy, mổ thịt, vứt xác ra kênh mương.",
   "sai": [
    "Phun sát trùng hằng ngày",
    "Cách ly ô có heo bệnh",
    "Báo thú y địa phương"
   ]
  }
 ],
 "L13": [
  {
   "de": "Tên quốc tế?",
   "dung": "Classical Swine Fever (CSF), còn gọi Hog cholera.",
   "sai": [
    "African Swine Fever (ASF)",
    "Foot-and-Mouth Disease (FMD)",
    "Porcine Reproductive and Respiratory Syndrome"
   ]
  },
  {
   "de": "Thứ tự rối loạn tiêu hoá điển hình?",
   "dung": "Táo bón trước, tiêu chảy sau.",
   "sai": [
    "Tiêu chảy trước, táo bón sau",
    "Chỉ táo bón, không tiêu chảy",
    "Không rối loạn tiêu hoá"
   ]
  },
  {
   "de": "Biện pháp phòng chính theo tài liệu công ty?",
   "dung": "Tiêm vắc xin từ ban đầu.",
   "sai": [
    "Trộn kháng sinh định kỳ",
    "Tẩy giun hằng tháng",
    "Cho uống thuốc giải độc gan"
   ]
  },
  {
   "de": "Dấu hiệu ngoài da và mắt?",
   "dung": "Xuất huyết lấm tấm như muỗi đốt, dử dính mí.",
   "sai": [
    "Mụn nước ở mõm, kẽ móng",
    "Dấu đỏ hình vuông nổi gờ",
    "Mí mắt sưng húp, kêu khàn"
   ]
  },
  {
   "de": "Khách hỏi mua kháng sinh trị dịch tả. Trả lời đúng?",
   "dung": "Kháng sinh không chữa virus; tư vấn sát trùng, cách ly, vắc xin cho đàn chưa bệnh, báo thú y.",
   "sai": [
    "Bán kháng sinh mạnh nhất",
    "Bán men tiêu hoá là khỏi",
    "Bảo khách bán chạy đàn"
   ]
  }
 ],
 "L14": [
  {
   "de": "Tên quốc tế?",
   "dung": "Foot-and-Mouth Disease (FMD).",
   "sai": [
    "Swine erysipelas",
    "African Swine Fever (ASF)",
    "Classical Swine Fever (CSF)"
   ]
  },
  {
   "de": "Vị trí mụn nước?",
   "dung": "Mõm, lưỡi, kẽ móng, vành móng, núm vú.",
   "sai": [
    "Mông, đùi sau",
    "Phổi, màng phổi",
    "Hạch bẹn"
   ]
  },
  {
   "de": "Theo tài liệu công ty, bôi gì lên vết loét?",
   "dung": "Xanh methylen hoặc thuốc đỏ.",
   "sai": [
    "Dầu ăn",
    "Thuốc trừ sâu pha loãng",
    "Vôi bột"
   ]
  },
  {
   "de": "Sản phẩm công ty có ghi F.M.D trên nhãn?",
   "dung": "BENCID 100 (sát trùng).",
   "sai": [
    "GENTADOX",
    "NUTRIMAX",
    "ALLZYME"
   ]
  },
  {
   "de": "Khách: \"3 con bỏ ăn, chảy dãi, móng loét\". Việc đúng?",
   "dung": "Chuyển bác sĩ thú y, nhắc cách ly, sát trùng, báo thú y địa phương.",
   "sai": [
    "Bán kháng sinh trộn cám rồi thôi",
    "Khuyên bán chạy 3 con bệnh",
    "Bảo khách chờ tự khỏi, không cần báo ai"
   ]
  }
 ],
 "L15": [
  {
   "de": "Heo nổi mẩn đỏ, bỏ ăn: câu phải hỏi trước theo tài liệu?",
   "dung": "Mới đây có phun thuốc muỗi không.",
   "sai": [
    "Heo ăn cám hãng nào",
    "Bao giờ xuất bán",
    "Nái đẻ lứa thứ mấy"
   ]
  },
  {
   "de": "Tên quốc tế của đóng dấu lợn?",
   "dung": "Swine erysipelas.",
   "sai": [
    "Swine pox",
    "Salmonellosis",
    "Foot-and-Mouth Disease"
   ]
  },
  {
   "de": "Sau khi lợn đậu lành, tài liệu khuyên bổ sung gì?",
   "dung": "Kẽm, vitamin A.",
   "sai": [
    "Sắt, vitamin B12",
    "Kháng sinh thêm 2 tuần",
    "Đường glucose"
   ]
  },
  {
   "de": "Sản phẩm công ty có kẽm và vitamin A?",
   "dung": "CANXI KHOÁNG, NUTRIMAX.",
   "sai": [
    "GENTADOX, FLODOXY",
    "BENCID 100, GOOD KILL",
    "BOGARU, DETOX POWER"
   ]
  },
  {
   "de": "Nái chửa 1 tháng nổi ban đen ở mông, ăn bình thường. Tư vấn theo tài liệu?",
   "dung": "Bổ sung điện giải, vitamin C; theo dõi, có sốt hoặc bỏ ăn thì chuyển bác sĩ.",
   "sai": [
    "Bán kháng sinh liều cao ngay",
    "Khuyên loại thải nái",
    "Không cần theo dõi gì"
   ]
  }
 ],
 "L16": [
  {
   "de": "MMA là viết tắt của?",
   "dung": "Mastitis, Metritis, Agalactia (viêm vú, viêm tử cung, mất sữa).",
   "sai": [
    "Mycoplasma, Myositis, Anemia",
    "Mất sữa, Mụn nước, Áp xe",
    "Mastitis, Mycotoxin, Arthritis"
   ]
  },
  {
   "de": "Dấu hiệu sớm nhất thường thấy ở đâu?",
   "dung": "Ở đàn con: kêu đói, bụng lép, tranh vú.",
   "sai": [
    "Ở móng nái",
    "Ở máng ăn",
    "Ở màu nước tiểu"
   ]
  },
  {
   "de": "Theo tài liệu công ty, giai đoạn nào của nái chửa không nên dùng kháng sinh?",
   "dung": "20 ngày gần đẻ.",
   "sai": [
    "20 ngày đầu sau phối",
    "Giữa kỳ chửa",
    "Không có giai đoạn nào"
   ]
  },
  {
   "de": "Sản phẩm có công dụng liên quan tiết sữa, phục hồi nái trên nhãn?",
   "dung": "CANXI KHOÁNG, AN THAI BỔ NÁI, BỔ ĐẬM ĐẶC, Bio-Nano Growth.",
   "sai": [
    "GENTADOX, FLODOXY, MONOCOX",
    "BENCID 100, GOOD KILL, SUPER BIO-100",
    "BOGARU, DETOX POWER, GLUCO K C"
   ]
  },
  {
   "de": "4 nái dùng BỔ ĐẬM ĐẶC 5–8 g/con/ngày trong 10 ngày. Tổng cần?",
   "dung": "200–320 g.",
   "sai": [
    "20–32 g",
    "50–80 g",
    "2.000–3.200 g"
   ]
  },
  {
   "de": "Khách: \"nái vừa đẻ bỏ ăn, không có sữa\". Hai việc nói ngay?",
   "dung": "Cứu đàn con (bú nhờ, sữa thay thế, giữ ấm) và chuyển bác sĩ thú y tư vấn thuốc tiêm.",
   "sai": [
    "Bán thuốc bổ và chờ 1 tuần",
    "Tách bỏ đàn con và bán nái",
    "Tăng cám cho nái và không làm gì thêm"
   ]
  }
 ],
 "K01": [
  {
   "de": "Lợn cái tơ âm hộ sưng đỏ hàng loạt gợi ý độc tố nào?",
   "dung": "Zearalenone.",
   "sai": [
    "Aflatoxin",
    "Vitamin K3",
    "Sorbitol"
   ]
  },
  {
   "de": "20 heo × 50 kg, BOGARU liều thường.",
   "dung": "50 ml/ngày.",
   "sai": [
    "5 ml/ngày",
    "100 ml/ngày",
    "500 ml/ngày"
   ]
  },
  {
   "de": "Theo lịch chăm gà của sheet, sau đợt kháng sinh cho gà uống gì?",
   "dung": "Giải độc gan thận (BOGARU).",
   "sai": [
    "Thêm một đợt kháng sinh khác",
    "Thuốc xổ giun",
    "Không cho uống gì"
   ]
  },
  {
   "de": "Khác nhau chính giữa BOGARU và DETOX POWER?",
   "dung": "BOGARU dạng nước, DETOX POWER dạng bột có thêm choline, vitamin C.",
   "sai": [
    "BOGARU dạng bột, DETOX POWER dạng nước",
    "Hai sản phẩm giống hệt nhau",
    "BOGARU là kháng sinh, DETOX POWER là men"
   ]
  }
 ],
 "K02": [
  {
   "de": "Vì sao lợn và gà chịu nóng kém?",
   "dung": "Không thoát mồ hôi, chỉ thoát nhiệt bằng thở.",
   "sai": [
    "Vì lông quá mỏng",
    "Vì ăn quá ít",
    "Vì uống quá nhiều nước"
   ]
  },
  {
   "de": "Bồn 200 lít, GLUCO K C theo nhãn.",
   "dung": "200 g.",
   "sai": [
    "20 g",
    "100 g",
    "2.000 g"
   ]
  },
  {
   "de": "Việc nên làm khi nắng gắt?",
   "dung": "Nước mát, thông thoáng, cho ăn lúc mát, pha điện giải.",
   "sai": [
    "Tăng cám vào giữa trưa",
    "Che kín chuồng cho đỡ nắng",
    "Ngừng cho uống nước"
   ]
  },
  {
   "de": "Theo sheet, gà con mới về trại cho gì trước?",
   "dung": "GLUCO K C 1 g/1 lít nước, 2 tiếng sau mới cho ăn.",
   "sai": [
    "Cho ăn ngay, 2 tiếng sau mới cho uống",
    "Kháng sinh liều cao ngay",
    "Nhịn ăn uống 1 ngày"
   ]
  }
 ],
 "K03": [
  {
   "de": "Theo tab Bệnh, heo teo lườn ăn khoẻ thì phải hỏi gì trước?",
   "dung": "Đã tẩy giun chưa.",
   "sai": [
    "Bao giờ xuất bán",
    "Cám hãng nào",
    "Heo giống gì"
   ]
  },
  {
   "de": "Nguyên nhân lợn cắn nhau?",
   "dung": "Chật, nóng, thiếu khoáng, thiếu muối, buồn chán.",
   "sai": [
    "Vì ăn quá no",
    "Vì chuồng quá rộng",
    "Vì uống nước quá sạch"
   ]
  },
  {
   "de": "Ô heo thịt ăn 40 kg cám/ngày, BỔ ĐẬM ĐẶC theo nhãn.",
   "dung": "80 g/ngày.",
   "sai": [
    "8 g/ngày",
    "40 g/ngày",
    "800 g/ngày"
   ]
  },
  {
   "de": "20 heo × 50 kg, Bio-Nano Growth theo nhãn.",
   "dung": "50–67 ml/ngày.",
   "sai": [
    "5–6,7 ml/ngày",
    "20–25 ml/ngày",
    "500–670 ml/ngày"
   ]
  },
  {
   "de": "Sản phẩm nào dành cho vỗ béo 3–4 tuần trước xuất bán?",
   "dung": "NUTRIMAX.",
   "sai": [
    "AN THAI BỔ NÁI",
    "GLUCAN IMMUNO",
    "ALLZYME"
   ]
  }
 ],
 "K04": [
  {
   "de": "Thứ tự sát trùng đúng?",
   "dung": "Dọn sạch, rửa, để khô, phun sát trùng, để khô.",
   "sai": [
    "Phun sát trùng, dọn, rửa",
    "Rửa, phun sát trùng ngay khi còn ướt, dọn",
    "Dọn sạch rồi phun luôn, không cần rửa"
   ]
  },
  {
   "de": "Bình 20 lít, không có dịch, BENCID 100 theo nhãn.",
   "dung": "40–50 ml.",
   "sai": [
    "20–25 ml",
    "66–80 ml",
    "140 ml"
   ]
  },
  {
   "de": "Bình 20 lít, đang có dịch.",
   "dung": "66–80 ml.",
   "sai": [
    "40–50 ml",
    "33–40 ml",
    "140 ml"
   ]
  },
  {
   "de": "Chuồng 500 m², SUPER BIO-100 mỗi lần rắc?",
   "dung": "2 kg.",
   "sai": [
    "200 g",
    "5 kg",
    "20 kg"
   ]
  }
 ],
 "G01": [
  {
   "de": "CRD viết đầy đủ là gì?",
   "dung": "Chronic Respiratory Disease.",
   "sai": [
    "Coryza Respiratory Disease",
    "Chicken Rapid Death",
    "Coccidia Related Disease"
   ]
  },
  {
   "de": "Đàn uống 300 lít nước/ngày, DOXY TYLO theo nhãn.",
   "dung": "100–150 g/ngày.",
   "sai": [
    "10–15 g/ngày",
    "300–450 g/ngày",
    "600–900 g/ngày"
   ]
  },
  {
   "de": "Khách nói gà khẹc về đêm, chuồng ẩm, mùi khai. Việc đầu tiên nên tư vấn?",
   "dung": "Xử lý độn chuồng và thông thoáng, sát trùng, rồi mới nói tới thuốc.",
   "sai": [
    "Bán ngay kháng sinh mạnh nhất",
    "Tăng cám và che kín chuồng",
    "Tiêm vắc xin ngay trong đêm"
   ]
  }
 ],
 "G02": [
  {
   "de": "CCRD khác CRD ở điểm nào?",
   "dung": "Có thêm E. coli ghép, bệnh nặng hơn, chết nhiều hơn.",
   "sai": [
    "Là bệnh do virus",
    "Nhẹ hơn, không chết",
    "Chỉ gặp ở gà con 1 ngày tuổi"
   ]
  },
  {
   "de": "Bệnh tích gợi ý hen ghép?",
   "dung": "Màng fibrin trắng vàng phủ tim, gan, túi khí đục.",
   "sai": [
    "Manh tràng chứa máu đông",
    "Gan có ổ hoại tử hình hoa cúc",
    "Túi Fabricius sưng, xuất huyết"
   ]
  },
  {
   "de": "Sản phẩm nào nhãn ghi đúng cụm \"hen CRD ghép E. coli\"?",
   "dung": "FLODOXY.",
   "sai": [
    "DOXY TYLO",
    "BOGARU",
    "GLUCO K C"
   ]
  },
  {
   "de": "1.000 gà × 1,5 kg, FLODOXY theo nhãn (1 g/8–10 kg).",
   "dung": "150–188 g/ngày.",
   "sai": [
    "15–19 g/ngày",
    "100–125 g/ngày",
    "1.500–1.880 g/ngày"
   ]
  }
 ],
 "G03": [
  {
   "de": "Vì sao gọi là \"kéo màng\"?",
   "dung": "Vì có màng fibrin trắng vàng phủ tim, gan, túi khí.",
   "sai": [
    "Vì gà kéo lê chân",
    "Vì mắt có màng trắng",
    "Vì phân có màng nhầy"
   ]
  },
  {
   "de": "1.000 gà × 1,5 kg, GENTADOX theo nhãn (1 g/5 kg).",
   "dung": "300 g/ngày.",
   "sai": [
    "30 g/ngày",
    "150 g/ngày",
    "750 g/ngày"
   ]
  },
  {
   "de": "Theo tab Bệnh dòng 40, gà đi ỉa tư vấn gì trước?",
   "dung": "C sủi + men cao tỏi.",
   "sai": [
    "Kháng sinh liều gấp đôi",
    "Thuốc xổ giun",
    "Vắc xin Newcastle"
   ]
  },
  {
   "de": "Ngưng thuốc GENTADOX với gia cầm theo nhãn?",
   "dung": "7 ngày.",
   "sai": [
    "Không cần ngưng",
    "3 ngày",
    "21 ngày"
   ]
  }
 ],
 "G04": [
  {
   "de": "Triệu chứng đặc trưng của ORT?",
   "dung": "Rướn cổ há mỏ ngáp, chết nhanh.",
   "sai": [
    "Phân vàng lưu huỳnh",
    "Phân trắng bết hậu môn",
    "Mào thâm đen, rúc đầu vào cánh"
   ]
  },
  {
   "de": "Bệnh tích đặc trưng?",
   "dung": "Bã đậu hình ống trong phế quản, phổi viêm mủ.",
   "sai": [
    "Manh tràng chứa máu đông",
    "Gan hoại tử hình hoa cúc",
    "Túi Fabricius sưng"
   ]
  },
  {
   "de": "Sản phẩm nào nhãn ghi tên ORT?",
   "dung": "FLODOXY.",
   "sai": [
    "BOGARU",
    "NUTRIMAX",
    "SUPER BIO-100"
   ]
  },
  {
   "de": "Khách: \"gà ngáp, ho khạc ra máu\". Việc đúng?",
   "dung": "Chuyển bác sĩ thú y ngay, vì có thể là bệnh virus (ILT).",
   "sai": [
    "Bán thêm FLODOXY và chờ 5 ngày",
    "Bảo khách tăng cám",
    "Tư vấn thuốc xổ giun"
   ]
  }
 ],
 "G05": [
  {
   "de": "Tên quốc tế của Coryza?",
   "dung": "Infectious coryza.",
   "sai": [
    "Fowl cholera",
    "Coccidiosis",
    "Newcastle disease"
   ]
  },
  {
   "de": "Dấu hiệu điển hình?",
   "dung": "Sưng phù mặt, nước mũi hôi, lây nhanh.",
   "sai": [
    "Phân máu tươi",
    "Nghẹo cổ, liệt chân",
    "Phân vàng lưu huỳnh"
   ]
  },
  {
   "de": "Sản phẩm nào nhãn có ghi Coryza?",
   "dung": "FLODOXY, MONOCOX.",
   "sai": [
    "BOGARU, DETOX POWER",
    "GLUCO K C, NUTRIMAX",
    "SUPER BIO-100, GOOD KILL"
   ]
  },
  {
   "de": "800 gà × 1 kg, MONOCOX theo nhãn (2,5 g/10 kg).",
   "dung": "200 g/ngày.",
   "sai": [
    "20 g/ngày",
    "80 g/ngày",
    "2.000 g/ngày"
   ]
  }
 ],
 "G06": [
  {
   "de": "Tên quốc tế?",
   "dung": "Fowl cholera.",
   "sai": [
    "Infectious coryza",
    "Fowl typhoid",
    "Histomonosis"
   ]
  },
  {
   "de": "Theo tab PHÁC ĐỒ GÀ, dấu hiệu tụ huyết trùng?",
   "dung": "Chết đột tử, chảy dịch nhầy, mào tím tái, bại liệt chân.",
   "sai": [
    "Phân vàng lưu huỳnh, mào thâm đen",
    "Phân trắng bết hậu môn ở gà con",
    "Rướn cổ ngáp, khạc bã đậu"
   ]
  },
  {
   "de": "Bệnh tích gan đặc trưng?",
   "dung": "Điểm hoại tử trắng li ti như đầu đinh ghim.",
   "sai": [
    "Ổ hoại tử lõm hình hoa cúc",
    "Gan màu đồng xanh",
    "Gan bình thường"
   ]
  },
  {
   "de": "Sheet xếp tụ huyết trùng vào phác đồ nào?",
   "dung": "Phác đồ hô hấp, dùng FLO-DOXY.",
   "sai": [
    "Phác đồ tiêu hoá, dùng GENTADOX",
    "Phác đồ ký sinh trùng",
    "Không xếp vào phác đồ nào"
   ]
  },
  {
   "de": "Khách báo sáng nay chết 20 con, mào tím. Việc đúng?",
   "dung": "Chuyển bác sĩ ngay, dặn nhặt xác, sát trùng, không bán chạy.",
   "sai": [
    "Bán kháng sinh và hẹn 1 tuần gọi lại",
    "Khuyên bán chạy đàn còn lại",
    "Bảo khách mổ gà chết để ăn"
   ]
  }
 ],
 "G07": [
  {
   "de": "Bạch lỵ lây chủ yếu theo đường nào?",
   "dung": "Truyền dọc qua trứng từ đàn bố mẹ.",
   "sai": [
    "Qua muỗi đốt",
    "Qua giun kim",
    "Chỉ qua không khí"
   ]
  },
  {
   "de": "Dấu hiệu gà con bạch lỵ?",
   "dung": "Phân trắng như vôi bết hậu môn, tụm đống.",
   "sai": [
    "Phân máu tươi, mào nhợt",
    "Rướn cổ há mỏ ngáp",
    "Nghẹo cổ, phân xanh"
   ]
  },
  {
   "de": "Nhiệt độ úm tuần đầu theo sheet?",
   "dung": "30–34 °C.",
   "sai": [
    "20–24 °C",
    "25–28 °C",
    "38–40 °C"
   ]
  },
  {
   "de": "Máng 50 lít nước cho gà mới về, GLUCO K C theo sheet.",
   "dung": "50 g.",
   "sai": [
    "5 g",
    "25 g",
    "500 g"
   ]
  }
 ],
 "G08": [
  {
   "de": "Theo sheet, cầu trùng ruột có dấu hiệu gì?",
   "dung": "Phân đi kèm có máu.",
   "sai": [
    "Phân vàng lưu huỳnh",
    "Phân trắng như vôi",
    "Không thay đổi phân"
   ]
  },
  {
   "de": "Sản phẩm công ty có nhãn ghi cầu trùng?",
   "dung": "MONOCOX.",
   "sai": [
    "GENTADOX",
    "DOXY TYLO",
    "BOGARU"
   ]
  },
  {
   "de": "Vì sao GLUCO K C hay đi kèm khi gà cầu trùng?",
   "dung": "Có vitamin K3 giúp đông máu và bù điện giải.",
   "sai": [
    "Vì có kháng sinh diệt cầu trùng",
    "Vì có men tiêu hoá",
    "Vì có thuốc xổ giun"
   ]
  },
  {
   "de": "2.000 gà × 1,5 kg, MONOCOX theo nhãn.",
   "dung": "750 g/ngày.",
   "sai": [
    "75 g/ngày",
    "300 g/ngày",
    "1.500 g/ngày"
   ]
  }
 ],
 "G09": [
  {
   "de": "Bệnh lây qua đâu?",
   "dung": "Côn trùng hút máu (dĩn, muỗi, ruồi đen).",
   "sai": [
    "Qua trứng từ gà mẹ",
    "Qua nước uống bẩn",
    "Qua giun kim"
   ]
  },
  {
   "de": "Dấu hiệu gợi ý?",
   "dung": "Mào nhợt, phân xanh lá, teo lườn, khô chân.",
   "sai": [
    "Sưng mặt, nước mũi hôi",
    "Phân máu tươi, manh tràng sưng",
    "Rướn cổ ngáp, khạc bã đậu"
   ]
  },
  {
   "de": "Theo tab Bệnh dòng 10, phải dùng thuốc có thành phần gì?",
   "dung": "Sunfamono (sulfamonomethoxine).",
   "sai": [
    "Tylosin",
    "Gentamicin",
    "Beta-glucan"
   ]
  },
  {
   "de": "Khách dùng kháng sinh 5 ngày, gà vẫn khô chân teo lườn. Việc đúng?",
   "dung": "Không bán thêm kháng sinh cùng loại; nói khả năng ký sinh trùng đường máu hoặc đầu đen, chuyển bác sĩ thú y.",
   "sai": [
    "Bán thêm kháng sinh cùng loại 5 ngày nữa",
    "Tăng gấp đôi liều kháng sinh đang dùng",
    "Bảo khách không cần làm gì"
   ]
  }
 ],
 "G10": [
  {
   "de": "Tên quốc tế bệnh đầu đen?",
   "dung": "Histomonosis (Blackhead disease).",
   "sai": [
    "Coccidiosis",
    "Fowl cholera",
    "Infectious coryza"
   ]
  },
  {
   "de": "Phân điển hình?",
   "dung": "Vàng lưu huỳnh.",
   "sai": [
    "Trắng như vôi",
    "Đỏ máu tươi",
    "Xanh đen"
   ]
  },
  {
   "de": "Bệnh tích gan?",
   "dung": "Ổ hoại tử lõm hình hoa cúc.",
   "sai": [
    "Điểm trắng li ti như đầu đinh ghim",
    "Gan màu đồng xanh",
    "Gan phủ màng fibrin"
   ]
  },
  {
   "de": "Vì sao lịch chăm gà có xổ giun trước ngày phòng đầu đen?",
   "dung": "Vì mầm bệnh lây qua trứng giun kim.",
   "sai": [
    "Vì giun làm gà biếng ăn",
    "Vì thuốc giun diệt luôn virus",
    "Vì lịch xếp ngẫu nhiên"
   ]
  }
 ],
 "G11": [
  {
   "de": "Tên quốc tế của Gumboro?",
   "dung": "Infectious Bursal Disease (IBD).",
   "sai": [
    "Newcastle disease (ND)",
    "Infectious coryza",
    "Avian influenza (AI)"
   ]
  },
  {
   "de": "Theo lịch của sheet, vắc xin Gumboro làm vào ngày tuổi nào?",
   "dung": "10 và 18 ngày tuổi.",
   "sai": [
    "1 và 7 ngày tuổi",
    "21 và 28 ngày tuổi",
    "45 và 65 ngày tuổi"
   ]
  },
  {
   "de": "Bệnh tích đặc trưng?",
   "dung": "Túi Fabricius sưng, xuất huyết; xuất huyết cơ đùi, cơ ngực.",
   "sai": [
    "Bã đậu hình ống trong phế quản",
    "Gan hoại tử hình hoa cúc",
    "Màng fibrin phủ tim, gan"
   ]
  },
  {
   "de": "Bình 20 lít phun khi có dịch theo nhãn BENCID 100.",
   "dung": "66–80 ml.",
   "sai": [
    "33–40 ml",
    "40–50 ml",
    "140 ml"
   ]
  }
 ],
 "G12": [
  {
   "de": "\"Gà rù\" là tên thường gọi của bệnh nào?",
   "dung": "Newcastle.",
   "sai": [
    "Gumboro",
    "Cầu trùng",
    "Coryza"
   ]
  },
  {
   "de": "Theo sheet, dấu hiệu Newcastle?",
   "dung": "Ủ rũ, xù lông, chảy dãi, nghẹo đầu, khô chân, phân xanh vàng.",
   "sai": [
    "Sưng mặt, nước mũi hôi",
    "Phân máu tươi, mào nhợt",
    "Phân trắng bết hậu môn ở gà con"
   ]
  },
  {
   "de": "Theo lịch của sheet, vắc xin H5N1 làm lúc mấy ngày tuổi?",
   "dung": "28 ngày tuổi.",
   "sai": [
    "3 ngày tuổi",
    "10 ngày tuổi",
    "45 ngày tuổi"
   ]
  },
  {
   "de": "Khách: \"gà em chết nửa đàn trong 2 ngày, đầu sưng tím, bán thuốc gì?\" Trả lời đúng?",
   "dung": "Không có thuốc chữa; không mổ, không bán chạy, báo thú y địa phương ngay; chuyển bác sĩ thú y công ty.",
   "sai": [
    "Bán FLODOXY liều gấp đôi",
    "Khuyên bán gấp số gà còn sống",
    "Bảo mổ gà chết xem bệnh tích rồi báo lại"
   ]
  }
 ],
 "SP01": [
  {
   "de": "Hai hoạt chất của GENTADOX?",
   "dung": "Gentamicin và Doxycycline.",
   "sai": [
    "Doxycycline và Florfenicol",
    "Doxycycline và Tylosin",
    "Sulfadimethoxine và Trimethoprim"
   ]
  },
  {
   "de": "30 heo × 40 kg. Mỗi ngày?",
   "dung": "120 g.",
   "sai": [
    "12 g",
    "60 g",
    "240 g"
   ]
  },
  {
   "de": "Ngưng thuốc trước giết mổ với lợn theo nhãn?",
   "dung": "14 ngày.",
   "sai": [
    "Không cần ngưng",
    "7 ngày",
    "21 ngày"
   ]
  },
  {
   "de": "Khách còn 10 ngày nữa xuất chuồng heo, muốn dùng GENTADOX. Nói gì?",
   "dung": "Nhãn ghi ngưng 14 ngày, không kịp; chuyển bác sĩ tư vấn phương án khác.",
   "sai": [
    "Dùng được, ngưng 3 ngày là đủ",
    "Dùng nửa liều thì không cần ngưng",
    "Cứ dùng, bán trước rồi tính"
   ]
  }
 ],
 "SP02": [
  {
   "de": "GENTADOX MAX khác GENTADOX chủ yếu ở?",
   "dung": "Gentamicin 100 mg/g thay vì 20 mg/g.",
   "sai": [
    "Có thêm Florfenicol",
    "Là dạng nước",
    "Không có Doxycycline"
   ]
  },
  {
   "de": "2.000 gà × 1,5 kg. Mỗi ngày?",
   "dung": "300–375 g.",
   "sai": [
    "30–38 g",
    "200–250 g",
    "600–750 g"
   ]
  },
  {
   "de": "Số ngày điều trị theo nhãn?",
   "dung": "3–5 ngày.",
   "sai": [
    "1–2 ngày",
    "7–10 ngày",
    "Liên tục suốt thời gian nuôi"
   ]
  },
  {
   "de": "Vi khuẩn có tên trên nhãn?",
   "dung": "E. coli, Salmonella, Mycoplasma, Pasteurella, Haemophilus.",
   "sai": [
    "Virus tai xanh, virus dịch tả",
    "Cầu trùng, giun đũa",
    "Nấm mốc, Aflatoxin"
   ]
  }
 ],
 "SP03": [
  {
   "de": "Hai hoạt chất?",
   "dung": "Doxycycline và Florfenicol.",
   "sai": [
    "Gentamicin và Doxycycline",
    "Doxycycline và Tylosin",
    "Sulfadimethoxine và Trimethoprim"
   ]
  },
  {
   "de": "Bệnh có tên trên nhãn?",
   "dung": "CRD ghép E. coli, ORT, Coryza, sưng phù đầu, phó thương hàn.",
   "sai": [
    "Tai xanh, dịch tả Châu Phi, lở mồm long móng",
    "Cầu trùng, giun sán, ghẻ",
    "Ngộ độc nấm mốc, stress nhiệt"
   ]
  },
  {
   "de": "40 heo × 30 kg. Mỗi ngày?",
   "dung": "80–120 g.",
   "sai": [
    "8–12 g",
    "40–60 g",
    "800–1.200 g"
   ]
  },
  {
   "de": "Một đợt dùng bao lâu?",
   "dung": "3–5 ngày.",
   "sai": [
    "1 ngày",
    "10–14 ngày",
    "Liên tục suốt thời gian nuôi"
   ]
  },
  {
   "de": "Khách nuôi gà đẻ trứng bán hỏi dùng FLODOXY. Việc đúng?",
   "dung": "Chuyển bác sĩ thú y, vì nhãn chưa ghi rõ cho gà đẻ.",
   "sai": [
    "Dùng liều như gà thịt, không sao",
    "Dùng nửa liều là an toàn",
    "Bảo khách bán trứng bình thường trong lúc dùng"
   ]
  }
 ],
 "SP04": [
  {
   "de": "DOXY TYLO mạnh nhất với nhóm bệnh nào?",
   "dung": "Hô hấp, đặc biệt do Mycoplasma.",
   "sai": [
    "Tiêu hoá do cầu trùng",
    "Bệnh do virus",
    "Ký sinh trùng đường máu"
   ]
  },
  {
   "de": "Đàn uống 150 lít nước/ngày. Cần?",
   "dung": "50–75 g.",
   "sai": [
    "5–7,5 g",
    "150–225 g",
    "300–450 g"
   ]
  },
  {
   "de": "Ngưng thuốc với gia cầm?",
   "dung": "7 ngày.",
   "sai": [
    "Không cần ngưng",
    "3 ngày",
    "21 ngày"
   ]
  }
 ],
 "SP06": [
  {
   "de": "MONOCOX thuộc nhóm nào?",
   "dung": "Sulfamid phối hợp trimethoprim.",
   "sai": [
    "Tetracycline",
    "Aminoglycoside phối hợp doxycycline",
    "Men vi sinh"
   ]
  },
  {
   "de": "Công dụng có trên nhãn?",
   "dung": "E. coli, Salmonella, Coryza, cầu trùng.",
   "sai": [
    "Tai xanh, dịch tả lợn",
    "Giải độc gan thận",
    "Vỗ béo, tăng trọng"
   ]
  },
  {
   "de": "2.000 gà × 1,5 kg. Mỗi ngày?",
   "dung": "750 g.",
   "sai": [
    "75 g",
    "300 g",
    "1.500 g"
   ]
  },
  {
   "de": "Dùng liên tục bao lâu?",
   "dung": "3–5 ngày.",
   "sai": [
    "1 ngày",
    "7–10 ngày",
    "Liên tục suốt thời gian nuôi"
   ]
  },
  {
   "de": "Khách hỏi ngưng thuốc MONOCOX bao lâu trước khi bán. Trả lời?",
   "dung": "Tài liệu công ty chưa ghi, em hỏi bác sĩ thú y rồi báo lại",
   "sai": [
    "Không cần ngưng, bán lúc nào cũng được",
    "Chắc chắn 3 ngày",
    "Chắc chắn 21 ngày"
   ]
  }
 ],
 "SP07": [
  {
   "de": "Thành phần nhiều nhất?",
   "dung": "Sorbitol.",
   "sai": [
    "Methionine",
    "Vitamin C",
    "Choline"
   ]
  },
  {
   "de": "Khi vật nuôi đang bệnh, liều thế nào?",
   "dung": "Gấp đôi.",
   "sai": [
    "Giảm một nửa",
    "Giữ nguyên",
    "Ngừng hẳn"
   ]
  },
  {
   "de": "500 gà × 2 kg, liều thường.",
   "dung": "100 ml/ngày.",
   "sai": [
    "10 ml/ngày",
    "50 ml/ngày",
    "1.000 ml/ngày"
   ]
  },
  {
   "de": "Khi nào nên tư vấn?",
   "dung": "Sau đợt kháng sinh dài, nghi cám mốc, gan thận yếu.",
   "sai": [
    "Thay kháng sinh khi vật nuôi sốt cao",
    "Diệt cầu trùng",
    "Sát trùng chuồng"
   ]
  }
 ],
 "SP08": [
  {
   "de": "Dạng sản phẩm?",
   "dung": "Bột, túi 1 kg.",
   "sai": [
    "Dung dịch, chai 1 lít",
    "Viên nén",
    "Thuốc tiêm"
   ]
  },
  {
   "de": "Liều trộn thức ăn?",
   "dung": "1 kg cho 1,5 tấn.",
   "sai": [
    "1 kg cho 150 kg",
    "1 kg cho 15 tấn",
    "1 g cho 1 tấn"
   ]
  },
  {
   "de": "Khi đang điều trị kháng sinh dài ngày thì dùng thế nào?",
   "dung": "Hằng ngày.",
   "sai": [
    "Chỉ dùng 1 lần duy nhất",
    "Ngừng hẳn",
    "Chờ hết kháng sinh 1 tháng mới dùng"
   ]
  }
 ],
 "SP10": [
  {
   "de": "Dùng mạnh nhất vào giai đoạn nào?",
   "dung": "3–4 tuần trước xuất bán.",
   "sai": [
    "Tuần đầu sau cai sữa",
    "Ngay sau khi phối",
    "Khi đang sốt cao"
   ]
  },
  {
   "de": "Heo ăn 80 kg cám/ngày, liều thường.",
   "dung": "80 g.",
   "sai": [
    "8 g",
    "40 g",
    "800 g"
   ]
  },
  {
   "de": "Liều gia cầm?",
   "dung": "80–100 g cho 1.000 gà.",
   "sai": [
    "8–10 g cho 1.000 gà",
    "800 g–1 kg cho 1.000 gà",
    "80–100 g cho 10 gà"
   ]
  },
  {
   "de": "Thành phần có trên nhãn?",
   "dung": "Vitamin A, D3, E, nhóm B, lysine, methionine, Bacillus, kẽm.",
   "sai": [
    "Gentamicin, Doxycycline",
    "Sorbitol, Methionine",
    "Sulfadimethoxine, Trimethoprim"
   ]
  }
 ],
 "SP11": [
  {
   "de": "Liều theo nhãn?",
   "dung": "1 ml/15–20 kg thể trọng.",
   "sai": [
    "1 ml/1–2 kg thể trọng",
    "1 ml/150–200 kg thể trọng",
    "10 ml/15–20 kg thể trọng"
   ]
  },
  {
   "de": "10 nái × 200 kg.",
   "dung": "100–133 ml/ngày.",
   "sai": [
    "10–13 ml/ngày",
    "50–67 ml/ngày",
    "1.000–1.330 ml/ngày"
   ]
  },
  {
   "de": "Trong tài liệu bệnh, \"Growth\" là sản phẩm nào?",
   "dung": "Bio-Nano Growth.",
   "sai": [
    "BỔ ĐẬM ĐẶC",
    "NUTRIMAX",
    "GLUCAN IMMUNO"
   ]
  },
  {
   "de": "Tình huống tab Bệnh có dùng Growth?",
   "dung": "Heo còi teo lườn, sau tiêu chảy, sau dùng kháng sinh.",
   "sai": [
    "Heo sốt cao, co giật",
    "Chuồng cần sát trùng",
    "Gà bị cầu trùng ra máu"
   ]
  }
 ],
 "SP12": [
  {
   "de": "Nhóm chất \"bổ huyết\" trong sản phẩm?",
   "dung": "Vitamin B12, axit folic, sắt.",
   "sai": [
    "Vitamin K3, natri, kali",
    "Sorbitol, methionine",
    "Gentamicin, doxycycline"
   ]
  },
  {
   "de": "Vì sao dùng kèm kháng sinh khi heo bị Mycos?",
   "dung": "Giúp tạo lại hồng cầu đã bị phá.",
   "sai": [
    "Vì nó diệt được Mycoplasma",
    "Vì nó hạ sốt",
    "Vì nó thay được kháng sinh"
   ]
  },
  {
   "de": "6 nái, 10 ngày, 5–8 g/con/ngày.",
   "dung": "300–480 g.",
   "sai": [
    "30–48 g",
    "150–240 g",
    "3.000–4.800 g"
   ]
  },
  {
   "de": "Heo thịt dùng mấy ngày?",
   "dung": "5–7 ngày.",
   "sai": [
    "1 ngày",
    "20–30 ngày",
    "Suốt thời gian nuôi"
   ]
  }
 ],
 "SP13": [
  {
   "de": "Hoạt chất chính?",
   "dung": "Beta-glucan.",
   "sai": [
    "Sorbitol",
    "Oxytetracycline",
    "Biotin"
   ]
  },
  {
   "de": "Thời điểm nên tư vấn?",
   "dung": "Sau tiêm vắc xin, giao mùa, chuyển chuồng, vùng có dịch.",
   "sai": [
    "Khi heo co giật, bơi chèo",
    "Chỉ khi vật nuôi đã chết nhiều",
    "Thay cho vắc xin"
   ]
  },
  {
   "de": "Dùng mỗi đợt bao lâu?",
   "dung": "5–7 ngày.",
   "sai": [
    "1 ngày",
    "20–30 ngày",
    "Suốt thời gian nuôi"
   ]
  },
  {
   "de": "20 heo × 50 kg (1 g/20–30 kg).",
   "dung": "33–50 g/ngày.",
   "sai": [
    "3–5 g/ngày",
    "100–150 g/ngày",
    "330–500 g/ngày"
   ]
  }
 ],
 "SP14": [
  {
   "de": "Liều pha nước?",
   "dung": "1 g/1 lít.",
   "sai": [
    "1 g/10 lít",
    "10 g/1 lít",
    "1 kg/1 lít"
   ]
  },
  {
   "de": "Vitamin nào trong sản phẩm giúp đông máu?",
   "dung": "K3.",
   "sai": [
    "B1",
    "C",
    "A"
   ]
  },
  {
   "de": "Bệnh nhãn ghi \"hỗ trợ\"?",
   "dung": "Cầu trùng, Gumboro, tiêu chảy, hô hấp.",
   "sai": [
    "Tai xanh, dịch tả Châu Phi",
    "Giun sán, ghẻ",
    "Viêm khớp, liên cầu"
   ]
  },
  {
   "de": "Trời nắng gắt, gà thở há mỏ. Tư vấn gì?",
   "dung": "Pha GLUCO K C 1 g/lít nước mát, thông thoáng chuồng.",
   "sai": [
    "Tăng cám cho gà đủ sức",
    "Che kín chuồng tránh nắng",
    "Trộn kháng sinh phòng trước"
   ]
  }
 ],
 "SP15": [
  {
   "de": "Liều trộn cho gia cầm?",
   "dung": "100 g/50–100 kg thức ăn.",
   "sai": [
    "100 g/5–10 kg thức ăn",
    "100 g/500–1.000 kg thức ăn",
    "1 kg/50–100 kg thức ăn"
   ]
  },
  {
   "de": "Đối tượng nên tư vấn?",
   "dung": "Nái quanh đẻ, gà đẻ vỏ trứng mỏng, heo yếu chân.",
   "sai": [
    "Heo sốt cao tai tím",
    "Gà bị cầu trùng",
    "Chuồng nhiều ruồi"
   ]
  },
  {
   "de": "Gà ăn 200 kg cám/ngày.",
   "dung": "200–400 g.",
   "sai": [
    "20–40 g",
    "100–200 g",
    "2–4 kg"
   ]
  }
 ],
 "SP16": [
  {
   "de": "Liều?",
   "dung": "3–5 g/nái/ngày.",
   "sai": [
    "30–50 g/nái/ngày",
    "0,3–0,5 g/nái/ngày",
    "3–5 g/kg thức ăn"
   ]
  },
  {
   "de": "Bắt đầu dùng từ giai đoạn nào?",
   "dung": "Chờ phối.",
   "sai": [
    "Sau cai sữa heo con",
    "Tuần cuối trước đẻ",
    "Chỉ khi nái bỏ ăn"
   ]
  },
  {
   "de": "Chất giúp móng chắc?",
   "dung": "Biotin.",
   "sai": [
    "Sorbitol",
    "Beta-glucan",
    "Vitamin K3"
   ]
  },
  {
   "de": "10 nái, 30 ngày.",
   "dung": "900–1.500 g.",
   "sai": [
    "90–150 g",
    "300–500 g",
    "9.000–15.000 g"
   ]
  }
 ],
 "SP17": [
  {
   "de": "Ba nhóm vi sinh trong sản phẩm?",
   "dung": "Lactobacillus, Bacillus, Saccharomyces.",
   "sai": [
    "Gentamicin, Doxycycline, Tylosin",
    "Vitamin A, D3, E",
    "Sorbitol, Methionine, Choline"
   ]
  },
  {
   "de": "Heo con ăn 10 kg cám/ngày.",
   "dung": "50 g.",
   "sai": [
    "5 g",
    "25 g",
    "500 g"
   ]
  },
  {
   "de": "Dùng bao lâu?",
   "dung": "Liên tục suốt thời gian nuôi.",
   "sai": [
    "3–5 ngày rồi dừng",
    "Chỉ 1 ngày",
    "Đúng 21 ngày"
   ]
  },
  {
   "de": "Theo lịch trong tài liệu bệnh, men và kháng sinh cho thế nào?",
   "dung": "Hai bữa khác nhau.",
   "sai": [
    "Trộn chung một bữa cho tiện",
    "Chỉ dùng men, bỏ kháng sinh",
    "Men trước, 1 tháng sau mới dùng kháng sinh"
   ]
  }
 ],
 "SP18": [
  {
   "de": "Bình 16 lít, phun định kỳ không có dịch (20–25 ml/10 lít).",
   "dung": "32–40 ml.",
   "sai": [
    "20–25 ml",
    "52,8–64 ml",
    "112 ml"
   ]
  },
  {
   "de": "Khi có dịch phun thế nào?",
   "dung": "33–40 ml/10 lít, ngày 1–2 lần, 3–5 ngày.",
   "sai": [
    "20–25 ml/10 lít, tuần 1 lần",
    "70 ml/10 lít, tháng 1 lần",
    "Không pha, phun nguyên chất"
   ]
  },
  {
   "de": "Việc phải làm trước khi phun?",
   "dung": "Dọn sạch phân, rửa chuồng.",
   "sai": [
    "Cho vật nuôi nhịn ăn",
    "Trộn thuốc vào cám",
    "Không cần làm gì trước"
   ]
  },
  {
   "de": "Pha hố sát trùng?",
   "dung": "70 ml/10 lít.",
   "sai": [
    "7 ml/10 lít",
    "20–25 ml/10 lít",
    "700 ml/10 lít"
   ]
  }
 ],
 "SP19": [
  {
   "de": "Cách dùng?",
   "dung": "Rắc nền chuồng, chất độn.",
   "sai": [
    "Pha nước cho uống",
    "Trộn vào cám",
    "Phun lên mình vật nuôi"
   ]
  },
  {
   "de": "Chuồng 500 m².",
   "dung": "2 kg mỗi lần.",
   "sai": [
    "200 g mỗi lần",
    "5 kg mỗi lần",
    "20 kg mỗi lần"
   ]
  },
  {
   "de": "Tần suất?",
   "dung": "1 tháng 1–2 lần.",
   "sai": [
    "Mỗi ngày 2 lần",
    "Mỗi năm 1 lần",
    "Chỉ 1 lần duy nhất"
   ]
  },
  {
   "de": "Lợi ích liên quan bệnh hô hấp?",
   "dung": "Giảm khí amoniac, mùi hôi.",
   "sai": [
    "Diệt virus trong phổi",
    "Thay vắc xin hô hấp",
    "Thay kháng sinh"
   ]
  }
 ],
 "SP20": [
  {
   "de": "Có pha loãng không?",
   "dung": "Không, dùng trực tiếp.",
   "sai": [
    "Có, 1 ml/1 lít nước",
    "Có, 10 ml/10 lít nước",
    "Có, pha với dầu"
   ]
  },
  {
   "de": "Liều cho 1 m²?",
   "dung": "8,8 ml, tức 8 lần nhấn.",
   "sai": [
    "0,88 ml, tức 1 lần nhấn",
    "88 ml, tức 80 lần nhấn",
    "8,8 ml, tức 1 lần nhấn"
   ]
  },
  {
   "de": "Nơi không được dùng?",
   "dung": "Khu nuôi tằm, nhộng ong; nguồn nước có cá; nước sinh hoạt.",
   "sai": [
    "Trong chuồng trống",
    "Quanh hố phân",
    "Ngoài hành lang chuồng"
   ]
  },
  {
   "de": "Khu 20 m² cần bao nhiêu?",
   "dung": "176 ml.",
   "sai": [
    "17,6 ml",
    "88 ml",
    "1.760 ml"
   ]
  }
 ]
}
```

## Phụ lục B. Câu thêm

```json
{
 "N3": [
  {
   "de": "Theo ví dụ trong bài: 30 heo × 40 kg, GENTADOX liều lợn 1 g/10 kg. Mỗi ngày cần?",
   "dung": "120 g",
   "sai": [
    "12 g",
    "60 g",
    "1.200 g"
   ]
  },
  {
   "de": "Kiểu ghi liều nào chính xác nhất?",
   "dung": "Theo kg thể trọng",
   "sai": [
    "Theo lít nước uống",
    "Theo kg thức ăn",
    "Theo số con"
   ]
  }
 ],
 "N4": [
  {
   "de": "Điều nào nhân viên KHÔNG được nói với khách?",
   "dung": "Cam kết dùng là khỏi bệnh",
   "sai": [
    "Xin video con vật để chuyển bác sĩ",
    "Hỏi bao nhiêu con bị trên tổng đàn",
    "Hỏi bao giờ xuất bán"
   ]
  }
 ],
 "L11": [
  {
   "de": "BỔ ĐẬM ĐẶC có mặt trong bài này vì nhãn ghi gì?",
   "dung": "Chống còi cọc, hỗ trợ sau hội chứng còi cọc",
   "sai": [
    "Diệt virus circo",
    "Trị ghẻ, ngứa da",
    "Sát trùng chuồng trại"
   ]
  }
 ],
 "K03": [
  {
   "de": "Liều Bio-Nano Growth theo nhãn?",
   "dung": "1 ml/15–20 kg thể trọng",
   "sai": [
    "1 ml/1–2 kg thể trọng",
    "10 ml/15–20 kg thể trọng",
    "1 ml/150–200 kg thể trọng"
   ]
  },
  {
   "de": "Liều NUTRIMAX cho heo theo nhãn?",
   "dung": "1 g/kg thức ăn",
   "sai": [
    "10 g/kg thức ăn",
    "1 g/10 kg thức ăn",
    "100 g/kg thức ăn"
   ]
  }
 ],
 "G01": [
  {
   "de": "Theo lịch của sheet, phòng hen cho gà lúc nào?",
   "dung": "40 ngày tuổi, 3 ngày liên tiếp",
   "sai": [
    "3 ngày tuổi, 1 ngày",
    "22 ngày tuổi, 2–3 ngày liên tiếp",
    "85 ngày tuổi, 7 ngày liên tiếp"
   ]
  }
 ],
 "G03": [
  {
   "de": "Theo lịch của sheet, phòng cầu trùng + E. coli lúc nào?",
   "dung": "22 ngày tuổi, 2–3 ngày liên tiếp",
   "sai": [
    "3 ngày tuổi, 1 ngày",
    "40 ngày tuổi, 3 ngày liên tiếp",
    "65 ngày tuổi, 5 ngày liên tiếp"
   ]
  }
 ],
 "G04": [
  {
   "de": "Nhãn GENTADOX ghi công dụng nào liên quan bài này?",
   "dung": "Hen khẹc, hen ngáp",
   "sai": [
    "Cầu trùng",
    "Giải độc gan thận",
    "Sát trùng chuồng"
   ]
  }
 ],
 "G06": [
  {
   "de": "Sản phẩm nào nhãn ghi \"CRD ghép tụ huyết trùng\"?",
   "dung": "FLODOXY",
   "sai": [
    "BOGARU",
    "GLUCO K C",
    "NUTRIMAX"
   ]
  },
  {
   "de": "GENTADOX MAX liên quan bài này vì danh sách vi khuẩn trên nhãn có gì?",
   "dung": "Pasteurella",
   "sai": [
    "Eimeria",
    "Histomonas",
    "Virus Newcastle"
   ]
  },
  {
   "de": "BENCID 100 giữ vai trò gì trong bài này?",
   "dung": "Sát trùng",
   "sai": [
    "Kháng sinh điều trị",
    "Giải độc gan",
    "Men tiêu hoá"
   ]
  }
 ],
 "G07": [
  {
   "de": "Sản phẩm nào nhãn ghi \"hen khẹc ghép bạch lỵ\"?",
   "dung": "FLODOXY",
   "sai": [
    "BOGARU",
    "NUTRIMAX",
    "SUPER BIO-100"
   ]
  }
 ],
 "G08": [
  {
   "de": "Liều MONOCOX cho gia cầm theo nhãn?",
   "dung": "2,5 g/10 kg thể trọng, 3–5 ngày",
   "sai": [
    "25 g/10 kg thể trọng, 3–5 ngày",
    "2,5 g/100 kg thể trọng, 1 ngày",
    "5 g/10 kg thể trọng, 10 ngày"
   ]
  },
  {
   "de": "Theo lịch của sheet, vắc xin cầu trùng làm lúc mấy ngày tuổi?",
   "dung": "3 ngày tuổi",
   "sai": [
    "10 ngày tuổi",
    "22 ngày tuổi",
    "40 ngày tuổi"
   ]
  }
 ],
 "G10": [
  {
   "de": "Theo lịch của sheet, xổ giun cho gà lúc nào?",
   "dung": "33 ngày tuổi, 2 ngày liên tiếp",
   "sai": [
    "3 ngày tuổi, 1 ngày",
    "22 ngày tuổi, 2–3 ngày liên tiếp",
    "85 ngày tuổi, 1 ngày"
   ]
  }
 ],
 "G12": [
  {
   "de": "Theo lịch của sheet, New dầu + H9N2 làm lúc mấy ngày tuổi?",
   "dung": "21 ngày tuổi",
   "sai": [
    "5 ngày tuổi",
    "28 ngày tuổi",
    "45 ngày tuổi"
   ]
  }
 ],
 "SP05": [
  {
   "de": "Quy cách hộp OXYTETRA 50?",
   "dung": "Hộp 500 g gồm 5 gói 100 g",
   "sai": [
    "Hộp 1 kg gồm 5 gói 200 g",
    "Chai 1 lít",
    "Gói 100 g bán lẻ, không có hộp"
   ]
  },
  {
   "de": "Mỗi gam OXYTETRA 50 có bao nhiêu Oxytetracycline HCl?",
   "dung": "500 mg",
   "sai": [
    "50 mg",
    "5 mg",
    "5.000 mg"
   ]
  }
 ],
 "SP06": [
  {
   "de": "Liều MONOCOX cho lợn theo nhãn?",
   "dung": "5 g/10 kg thể trọng",
   "sai": [
    "2,5 g/10 kg thể trọng",
    "0,5 g/10 kg thể trọng",
    "50 g/10 kg thể trọng"
   ]
  }
 ],
 "SP14": [
  {
   "de": "Bình 20 lít nước cần bao nhiêu GLUCO K C?",
   "dung": "20 g",
   "sai": [
    "2 g",
    "100 g",
    "200 g"
   ]
  }
 ],
 "SP17": [
  {
   "de": "Liều pha nước của ALLZYME theo nhãn?",
   "dung": "1 g/2 lít",
   "sai": [
    "1 g/20 lít",
    "10 g/2 lít",
    "1 kg/2 lít"
   ]
  }
 ]
}
```
