"""Ảnh chụp màn hình Pancake thật và vị trí từng ô, từng nút trên ảnh (chụp 22/12/2026, đã che tên, số khách, giá).

Ảnh ở slide/hinh/pancake/<mã ảnh>.webp. Mỗi ô: (x, y, rộng, cao) tính bằng điểm ảnh của ảnh gốc rộng 1440.
Pancake đổi giao diện thì chụp lại ảnh cùng tên, sửa số ở đây rồi chạy `python3 slide/kiem/pancake.py`.
"""

WEB, POS = (1440, 900), (1440, 799)

MAN = {
    'web-pos': dict(ten='Trang pos.pancake.vn', kho=WEB, o=dict(dang_nhap=(1118, 26, 110, 40))),
    'web-chat': dict(ten='Trang pancake.vn', kho=WEB, o=dict(dang_nhap=(1191, 16, 133, 48))),
    'dang-nhap': dict(ten='Trang đăng nhập Pancake', kho=WEB, o=dict(
        tab_dang_ky=(898, 241, 84, 38), tai_khoan=(779, 319, 480, 48), mat_khau=(779, 387, 480, 48),
        quen=(773, 448, 110, 26), nut=(779, 520, 480, 40), cach_khac=(779, 671, 480, 43))),
    'dang-ky': dict(ten='Trang đăng ký Pancake', kho=WEB, o=dict(
        tab=(898, 259, 84, 46), sdt=(779, 337, 480, 48), email=(773, 398, 138, 26), robot=(777, 435, 156, 43), nut=(779, 537, 480, 40))),
    'cua-hang': dict(ten='Danh sách cửa hàng', kho=POS, o=dict(
        dieu_khien=(4, 711, 189, 40), tim=(822, 108, 530, 34), the=(832, 185, 330, 314), truy_cap=(934, 447, 124, 34))),

    'tao-don-trong': dict(ten='Màn Tạo đơn', kho=POS, o=dict(
        cua_hang=(20, 12, 150, 115), menu_ban_hang=(10, 187, 180, 38), muc_ban_hang=(4, 236, 189, 40), tra_hang=(4, 281, 189, 38),
        don_moi=(215, 69, 125, 35), them_don=(357, 70, 34, 34), online=(470, 135, 92, 34), nguon=(575, 135, 162, 34), kho=(750, 135, 212, 34),
        combo=(325, 186, 76, 34), tim_sp=(414, 186, 350, 34), con_hang=(768, 186, 108, 34), gio=(232, 232, 730, 181),
        nv_xu_ly=(1209, 225, 191, 34), nv_dong=(1209, 272, 191, 33), nv_cham_soc=(1209, 318, 191, 34), marketer=(1209, 365, 191, 34),
        thong_tin=(996, 118, 421, 334), the=(1013, 407, 86, 28), khach_ten=(1013, 532, 194, 34), khach_sdt=(1215, 532, 185, 34), khach=(1013, 532, 387, 34),
        gia_tri=(215, 447, 373, 266), thanh_toan=(605, 447, 374, 162), ghi_chu=(605, 626, 374, 88), nhan_hang=(996, 647, 421, 67),
        in_don=(1181, 734, 108, 47), luu=(1302, 734, 121, 47))),
    'tao-don-nguon': dict(ten='Màn Tạo đơn', kho=POS, o=dict(nguon=(575, 135, 162, 34), ds=(575, 171, 181, 146))),
    'tao-don-luu': dict(ten='Màn Tạo đơn, rê chuột vào nút Lưu', kho=POS, o=dict(
        luu=(1302, 734, 121, 47), xac_nhan=(1216, 578, 201, 34), menu=(1211, 459, 212, 272), dong_hang=(1216, 616, 201, 34), gui_hang=(1216, 692, 201, 34))),
    'tao-don-nv': dict(ten='Màn Tạo đơn', kho=POS, o=dict(nv_xu_ly=(1209, 225, 191, 34), ds=(1177, 262, 223, 281))),
    'tao-don-the': dict(ten='Màn Tạo đơn', kho=POS, o=dict(the=(1013, 407, 86, 28), tim=(1030, 49, 242, 34), ds=(1014, 97, 320, 306))),
    'tao-don-dia-chi': dict(ten='Màn Tạo đơn, phần Nhận hàng', kho=POS, o=dict(
        o_chon=(1013, 535, 387, 34), moi_cu=(1191, 223, 196, 34), tinh=(1014, 278, 132, 42), ds=(1014, 322, 385, 210))),
    'tao-don-khach': dict(ten='Màn Tạo đơn, phần Khách hàng và Nhận hàng', kho=POS, o=dict(
        khach_ten=(1013, 213, 194, 34), khach_sdt=(1215, 213, 185, 34), khach=(1013, 213, 387, 34), ti_le=(1220, 156, 95, 34), canh_bao=(1324, 156, 34, 34),
        chi_tiet=(1013, 488, 387, 34), tinh_xa=(1013, 535, 387, 34), chon_cu=(1220, 344, 180, 34), du_kien=(1220, 395, 180, 34),
        dvvc=(1305, 620, 95, 34), noi_bo=(623, 339, 170, 34), de_in=(793, 339, 169, 34), chuyen_khoan=(771, 200, 191, 34))),
    'tao-don-van-chuyen': dict(ten='Màn Tạo đơn, phần Vận chuyển', kho=POS, o=dict(dvvc=(1305, 473, 95, 34), ma=(1013, 562, 194, 34), khoi=(996, 456, 421, 158))),
    'tao-don-dvvc': dict(ten='Màn Tạo đơn, phần Vận chuyển', kho=POS, o=dict(dvvc=(1305, 473, 95, 34), ds=(1212, 511, 188, 280))),
    'tao-don-day-du': dict(ten='Màn Tạo đơn, kéo xuống dưới', kho=POS, o=dict(
        mien_phi=(228, 226, 164, 27), giam_gia=(380, 321, 191, 34), phi_vc=(380, 368, 191, 34), phu_thu=(380, 414, 191, 34), can_thu=(226, 558, 351, 32),
        chuyen_khoan=(771, 233, 191, 34), noi_bo=(623, 372, 170, 34), de_in=(793, 372, 169, 34), o_ghi=(622, 423, 340, 129), tai_len=(622, 566, 69, 69),
        khach=(1013, 246, 387, 34), dia_chi=(1013, 521, 387, 81), dvvc=(1305, 653, 95, 34), luu=(1302, 734, 121, 47), in_don=(1181, 734, 108, 47))),
    'khach-canh-bao': dict(ten='Màn Tạo đơn, phần Khách hàng', kho=POS, o=dict(ti_le=(1220, 189, 95, 34), bong=(1135, 119, 265, 60), canh_bao=(1324, 189, 34, 34))),
    'khach-goi-y': dict(ten='Màn Tạo đơn, phần Khách hàng', kho=POS, o=dict(o_go=(1013, 552, 387, 34), ds=(1013, 268, 318, 278))),
    'tim-san-pham': dict(ten='Màn Tạo đơn, phần Sản phẩm', kho=POS, o=dict(
        tim=(414, 186, 350, 34), con_hang=(768, 186, 108, 34), dong=(418, 228, 663, 90), ton=(512, 290, 526, 21))),
    'gio-hang': dict(ten='Màn Tạo đơn, đã có sản phẩm', kho=POS, o=dict(
        dong=(245, 288, 702, 106), gia=(707, 329, 127, 25), so_luong=(859, 329, 74, 25), khuyen_mai=(590, 360, 122, 22),
        con_thieu=(622, 586, 340, 42), can_thu=(209, 732, 154, 25), giam_gia=(380, 653, 191, 34))),
    'tra-hang': dict(ten='Màn Trả hàng', kho=POS, o=dict(
        tra_cho=(1320, 232, 84, 25), hang_tra=(215, 118, 764, 313), tim_tra=(232, 186, 644, 34), don_doi=(215, 447, 764, 312), tim_doi=(414, 515, 354, 34),
        khach=(1013, 404, 387, 34))),

    'ds-don': dict(ten='Danh sách đơn hàng', kho=POS, o=dict(
        menu=(10, 234, 180, 36), muc=(4, 282, 189, 41), doi_tra=(4, 372, 189, 38), hen_goi=(4, 462, 189, 38), menu_khach=(10, 606, 180, 36), bang_dk=(10, 710, 180, 36),
        tim=(215, 10, 596, 32), tab_tt=(227, 177, 902, 36), loc=(1376, 127, 34, 34), tao_don=(1334, 69, 89, 34),
        id=(288, 279, 62, 24), phan_cong=(574, 232, 186, 497), the=(979, 394, 133, 24), ghi_chu=(1212, 355, 26, 24), cot_tt=(1241, 224, 168, 508), o_tt=(1249, 279, 153, 24))),
    'ds-trang-thai': dict(ten='Danh sách đơn hàng, các trạng thái', kho=POS, o=dict(
        moi=(337, 178, 66, 34), cho_hang=(415, 178, 104, 34), da_dat=(534, 178, 122, 34), xac_nhan=(672, 178, 122, 34), dong_hang=(810, 178, 152, 34), cho_chuyen=(977, 178, 157, 34),
        mui_ten=(1154, 183, 26, 28), da_gui=(1155, 222, 170, 32), da_nhan=(1155, 257, 170, 32), da_thu=(1155, 292, 170, 32), dang_hoan=(1155, 326, 170, 32),
        hoan_1=(1155, 396, 170, 32), da_hoan=(1155, 431, 170, 32), da_huy=(1155, 500, 170, 32), menu=(1145, 216, 187, 319))),
    'ds-moi': dict(ten='Danh sách đơn hàng, đang xem "Mới"', kho=POS, o=dict(
        tab_moi=(331, 177, 79, 36), xac_nhan=(672, 178, 122, 34), loc=(1301, 127, 34, 34), id=(288, 317, 62, 24), ghi_chu=(1196, 316, 26, 24), o_tt=(1249, 317, 153, 24), tich=(243, 278, 23, 23), tao_don=(1334, 69, 89, 34))),
    'ds-doi': dict(ten='Danh sách đơn hàng, đã bấm vào ô trạng thái', kho=(1440, 800), o=dict(
        o_tt=(1249, 317, 152, 24), xac_nhan=(1224, 463, 202, 34), dong_hang=(1224, 501, 202, 34), gui_hang=(1224, 577, 202, 34), huy=(1224, 616, 202, 34), xoa=(1224, 654, 202, 34), menu=(1219, 344, 211, 386))),
    'ds-cap-nhat-nhanh': dict(ten='Danh sách đơn hàng, đã tích chọn đơn', kho=POS, o=dict(
        tich=(243, 278, 23, 23), nut=(531, 230, 150, 32), trang_thai=(460, 272, 216, 32), the_don=(460, 306, 216, 32), the_khach=(460, 340, 216, 32), bo_chon=(383, 236, 20, 21))),
    'ds-ba-cham': dict(ten='Danh sách đơn hàng, đã tích chọn đơn', kho=POS, o=dict(
        tich=(243, 278, 23, 23), ba_cham=(488, 230, 33, 32), hen_goi=(290, 475, 226, 32), gop=(290, 407, 226, 32))),
    'hen-goi-loat': dict(ten='Hộp Hẹn gọi hàng loạt', kho=POS, o=dict(
        thoi_diem=(491, 215, 458, 34), thong_bao=(491, 298, 458, 36), nv=(491, 383, 458, 34), the=(491, 466, 458, 33), luu=(890, 530, 59, 34))),
    'ds-loc': dict(ten='Danh sách đơn hàng, mở bộ lọc', kho=POS, o=dict(
        loc=(1301, 127, 34, 34), the=(1171, 172, 222, 30), dvvc=(1171, 205, 222, 30), nhan_vien=(1171, 239, 222, 30), nguon=(1171, 273, 222, 30), trang_thai=(1171, 375, 222, 30), menu=(1166, 166, 236, 369))),
    'don-moi': dict(ten='Chi tiết một đơn "Mới"', kho=POS, o=dict(
        ma=(84, 22, 62, 26), phan_cong=(264, 22, 180, 52), but_chi=(377, 21, 22, 22), nguon=(487, 118, 159, 33), tim_sp=(288, 169, 390, 34), con_hang=(679, 169, 107, 34),
        khach_sdt=(1134, 469, 194, 34), the_khach=(923, 562, 405, 136), quang_cao=(934, 641, 212, 24), thanh_cong=(1122, 668, 158, 24), the=(923, 344, 85, 28),
        nv_cham_soc=(1137, 255, 191, 33), marketer=(1137, 301, 191, 34), ghi_chu=(514, 648, 358, 34), trao_doi=(780, 649, 91, 32), trang_thai=(858, 717, 138, 47), luu=(1230, 717, 121, 47), dong=(1320, 35, 27, 27))),
    'don-luu': dict(ten='Chi tiết đơn, rê chuột vào nút Lưu', kho=POS, o=dict(
        luu=(1230, 717, 121, 47), xac_nhan=(1144, 484, 201, 34), huy=(1144, 637, 201, 34), menu=(1139, 327, 212, 386), trang_thai=(858, 717, 138, 47))),
    'don-trao-doi': dict(ten='Chi tiết đơn, mục Ghi chú', kho=POS, o=dict(
        noi_bo=(606, 290, 85, 31), de_in=(695, 290, 84, 31), tab=(780, 290, 91, 31), o_viet=(514, 397, 358, 129), theo_don=(617, 340, 136, 25), anh=(838, 490, 27, 23))),
    'don-chi-tiet': dict(ten='Chi tiết một đơn "Đã nhận"', kho=POS, o=dict(
        ma=(84, 22, 62, 26), phan_cong=(289, 22, 206, 52), san_pham=(106, 169, 766, 288), khach=(923, 482, 405, 153), con_thieu=(514, 624, 358, 42),
        trang_thai=(801, 717, 170, 47), da_in=(984, 717, 113, 47), dong=(1320, 35, 27, 27))),
    'don-chi-tiet-duoi': dict(ten='Chi tiết một đơn "Đã nhận", kéo xuống dưới', kho=POS, o=dict(
        ghi_chu=(498, 251, 391, 185), tabs=(514, 302, 358, 34), trao_doi=(780, 303, 91, 32), nhan_hang=(923, 326, 405, 103), dvvc=(1233, 480, 95, 32),
        ma_van_don=(923, 565, 198, 34), can_thu=(100, 492, 370, 28), trang_thai=(801, 717, 170, 47))),
    'doi-tra': dict(ten='Trang Đổi trả', kho=POS, o=dict(menu=(10, 234, 180, 36), muc=(4, 371, 189, 40), tabs=(227, 177, 640, 36), tao=(1273, 69, 150, 34), tim=(215, 10, 644, 32))),
    'hen-goi': dict(ten='Trang Hẹn gọi', kho=POS, o=dict(
        menu=(10, 234, 180, 36), muc=(4, 461, 189, 39), khi_nao=(216, 70, 238, 32), hom_nay=(216, 70, 86, 32), qua_han=(372, 70, 81, 32), tabs=(227, 177, 686, 36), tao=(1310, 69, 113, 34))),
    'hen-goi-tao': dict(ten='Hộp tạo hẹn gọi', kho=POS, o=dict(
        thoi_diem=(418, 198, 604, 34), sdt=(418, 281, 604, 34), thong_bao=(418, 364, 604, 36), nv=(418, 449, 604, 33), chua_xu_ly=(848, 509, 106, 34), luu=(962, 509, 60, 34))),

    'ds-khach': dict(ten='Danh sách khách hàng', kho=POS, o=dict(
        menu=(10, 374, 180, 36), muc=(4, 422, 189, 41), tim=(215, 10, 644, 32), loc=(1301, 127, 34, 34), ten=(318, 257, 111, 24), sdt=(510, 257, 118, 24),
        phan_cong=(680, 183, 124, 508), ghi_chu=(850, 240, 108, 56), the=(1023, 256, 85, 26), da_nhan=(1254, 185, 96, 506), hang=(640, 311, 610, 40), tao=(1281, 69, 142, 34))),
    'ds-khach-loc': dict(ten='Danh sách khách hàng, mở bộ lọc', kho=POS, o=dict(
        loc=(1301, 127, 34, 34), nhan_vien=(1203, 273, 202, 30), don_hang=(1203, 205, 202, 30), the=(1203, 307, 202, 30), menu=(1198, 166, 212, 211))),
    'khach-tren': dict(ten='Hồ sơ khách', kho=POS, o=dict(
        ten=(157, 58, 111, 26), phan_cong=(331, 88, 212, 28), tao_don=(1173, 71, 89, 34), ca_nhan=(88, 202, 442, 303), goi=(388, 414, 128, 25),
        mua_hang=(549, 203, 101, 47), don=(549, 361, 772, 86), tong=(555, 631, 338, 27), lich_su=(853, 203, 81, 47), trao_doi=(548, 685, 383, 113), quang_cao=(394, 597, 122, 24))),
    'khach-duoi': dict(ten='Hồ sơ khách, kéo xuống dưới', kho=POS, o=dict(
        lan_cuoi=(101, 288, 414, 34), the=(105, 381, 225, 27), trao_doi=(564, 309, 350, 361), o_viet=(564, 686, 350, 81), anh=(882, 739, 25, 21), dia_chi=(965, 309, 350, 100), them_dc=(1288, 252, 27, 27), nguon=(88, 447, 442, 193))),
    'khach-lich-su': dict(ten='Hồ sơ khách, mục Lịch sử', kho=POS, o=dict(tab=(853, 203, 81, 47), cot=(548, 312, 783, 70), ngay=(799, 264, 380, 34))),
    'khach-phan-cong': dict(ten='Hồ sơ khách, bấm vào "Phân công cho"', kho=POS, o=dict(o_chon=(335, 91, 212, 34), ds=(335, 129, 273, 279))),
    'khach-tao-don': dict(ten='Đơn mới mở từ hồ sơ khách', kho=POS, o=dict(
        khach=(923, 516, 405, 34), the_khach=(923, 609, 405, 88), tim_sp=(288, 169, 478, 34), nv_xu_ly=(1137, 208, 191, 34), nv_cham_soc=(1137, 301, 191, 34), luu=(1230, 717, 121, 47), dong=(1320, 35, 27, 27))),
}


def vung(chi):
    """'ds-don.loc' → (mã ảnh, khung ảnh, ô)."""
    man, o = chi.split('.')
    return man, MAN[man], MAN[man]['o'][o]
