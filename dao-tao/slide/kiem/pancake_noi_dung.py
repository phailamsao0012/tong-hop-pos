"""Nội dung 17 bài Ngày 4: dùng Pancake. Sửa chữ ở đây rồi chạy `python3 slide/kiem/pancake.py`.

Nguồn ghi ở từng slide:
  [POS]  tài liệu Pancake POS, docs.pos.pages.fm (đọc 22/12/2026)
  [CHAT] tài liệu Pancake phần hội thoại, docs.pancake.vn (đọc 22/12/2026)
  [WEB]  cách web tổng đang đếm (mã nguồn trong repo này)
  [CTY]  cách làm của công ty do người soạn đề xuất: slide đó để cho_duyet=True
Tên nút lấy đúng theo tài liệu. Sếp hoặc người dùng Pancake hằng ngày thấy khác thì sửa ở đây.
"""

POS = '[Tài liệu Pancake POS, docs.pos.pages.fm]'
CHAT = '[Tài liệu Pancake phần hội thoại, docs.pancake.vn]'
WEB = '[Cách web tổng đang đếm]'
CTY = '[Cách làm đề xuất, chờ sếp duyệt]'


def B(tieu_de, cot, dong):
    return dict(kieu='bang-noi-dung', tieu_de=tieu_de, cot=cot, dong=dong)


def N(tieu_de, *dong):
    return dict(kieu='noi-dung', tieu_de=tieu_de, dong=list(dong))


def M(tieu_de, man, diem):
    return dict(kieu='man-hinh', tieu_de=tieu_de, man=man, diem=[dict(ma=k, mo_ta=v) for k, v in diem.items()])


def S(tieu_de, *khoi, nguon=(), duyet=False, kieu='cac-phan'):
    return dict(kieu=kieu, tieu_de=tieu_de, khoi=list(khoi), nguon=list(nguon), cho_duyet=duyet)


def T(slide, de, dung, *sai, gt, rieng=None, ngu_canh=None):
    q = dict(kieu='tinh-huong', de=de, slide_lien_quan=slide, dung=dung, sai=list(sai), giai_thich=gt)
    if rieng: q['de_rieng'] = rieng
    if ngu_canh: q['ngu_canh'] = ngu_canh
    return q


def D(slide, de, dung, gt):
    return dict(kieu='dung-sai', de=de, slide_lien_quan=slide, dap_an=[0 if dung else 1], giai_thich=gt)


def G(slide, de, cap, gt):
    return dict(kieu='ghep-cap', de=de, slide_lien_quan=slide, cap=[list(c) for c in cap], giai_thich=gt)


def H(slide, de, man, vung, gt):
    return dict(kieu='bam-hinh', de=de, slide_lien_quan=slide, con=man, dap_an=vung, giai_thich=gt)


CHAT_MAN, DON_MAN, KHACH_MAN, TT_MAN = 'pancake-hoi-thoai', 'pancake-tao-don', 'pancake-khach', 'pancake-trang-thai'

BAI = [
    dict(ma='PK01', ten='Vào Pancake và giữ tài khoản của mình', phut=5, bo_phan='chung', anh=CHAT_MAN, slide=[
        S('Đăng nhập',
          B('Trên máy tính', ['Bước', 'Làm gì'], [
              ['1', 'Mở pos.pancake.vn, bấm "Đăng nhập".'],
              ['2', 'Nhập tài khoản Pancake của mình. Tài khoản đã liên kết Google hoặc Apple thì đăng nhập bằng nút Google hoặc Apple.'],
              ['3', 'Bấm "Truy cập" vào đúng cửa hàng mình phụ trách.']]),
          B('Chưa có tài khoản', ['Bước', 'Làm gì'], [
              ['1', 'Ở pos.pancake.vn bấm "Đăng ký", điền đủ thông tin.'],
              ['2', 'Lấy mã OTP trong email, nhập vào rồi bấm "Xác thực".'],
              ['3', 'Báo quản lý tên tài khoản để được thêm vào cửa hàng. Chưa được thêm thì vào vẫn không thấy đơn.']]),
          N('Trên điện thoại',
            'Tải ứng dụng Pancake trên App Store hoặc Google Play, đăng nhập cùng tài khoản.',
            'Điện thoại hợp để trả lời tin nhắn khi rời bàn. Lên đơn và ghi hồ sơ khách thì làm trên máy tính cho dễ kiểm lại.'),
          nguon=[POS, CHAT]),
        S('Vì sao mỗi người một tài khoản',
          B('Pancake ghi tên ai', ['Việc bạn làm', 'Pancake ghi', 'Dùng chung tài khoản thì'], [
              ['Lên đơn', 'Đơn gắn với người lên đơn', 'Doanh số của bạn tính sang người khác'],
              ['Ghi chú sau cuộc gọi', 'Tên người viết ghi chú', 'Bạn gọi cả ngày mà báo cáo vẫn hiện 0 cuộc'],
              ['Đổi trạng thái đơn', 'Tên người đổi', 'Đơn sai không biết hỏi ai để sửa']]),
          nguon=[WEB]),
        S('Không được làm',
          N('Không được làm',
            'Cho người khác mượn tài khoản, kể cả "cho mượn 5 phút".',
            'Lưu mật khẩu trên máy dùng chung. Rời máy là đăng xuất.',
            'Gửi mật khẩu hoặc mã OTP cho bất kỳ ai, kể cả người tự xưng là nhân viên Pancake.',
            'Tự đổi tên hiển thị trên Pancake. Báo cáo đọc tên này để biết bạn thuộc bộ phận nào.'),
          nguon=[WEB, CTY], kieu='den-do'),
        S('Vào rồi mà không thấy gì',
          B('Tự kiểm', ['Bạn gặp', 'Thường do', 'Làm gì'], [
              ['Đăng nhập được nhưng không có cửa hàng nào', 'Chưa được thêm vào cửa hàng', 'Gửi quản lý tên tài khoản'],
              ['Không thấy hội thoại của một trang', 'Tài khoản chưa có quyền trên trang Facebook đó', 'Báo quản lý cấp quyền trang'],
              ['Không thấy đơn của đồng nghiệp', 'Cửa hàng đang giới hạn quyền xem đơn, mỗi người chỉ thấy đơn được phân công', 'Đây là cài đặt đúng, không phải lỗi'],
              ['Không mở được một đơn', 'Đơn đang bị khoá', 'Nhờ người có quyền phân công mở']]),
          nguon=[POS]),
    ], cau=[
        T(1, 'Sau khi đăng nhập, bấm nút nào để vào cửa hàng?', 'Truy cập', 'Bán hàng', 'Đăng ký', 'Cấu hình',
          gt='Đăng nhập xong, chọn "Truy cập" ở cửa hàng cần vào.', rieng='Đăng nhập Pancake POS xong, bấm nút nào để vào cửa hàng?'),
        T(4, 'Bạn đăng nhập được nhưng không thấy cửa hàng nào. Làm gì trước?', 'Gửi quản lý tên tài khoản để được thêm vào cửa hàng', 'Mượn tài khoản đồng nghiệp dùng tạm', 'Tự tạo một cửa hàng mới trùng tên với cửa hàng công ty', 'Đăng ký thêm một tài khoản khác',
          gt='Tài khoản phải được quản lý thêm vào cửa hàng thì mới thấy.'),
        D(2, 'Bạn mượn tài khoản của đồng nghiệp để lên đơn thì đơn vẫn tính doanh số cho bạn.', False,
          'Đơn gắn với tài khoản đang đăng nhập, nên doanh số tính cho đồng nghiệp.'),
        T(2, 'Bạn gọi 40 khách nhưng ghi chú bằng tài khoản của người khác. Báo cáo cuộc gọi của bạn hiện gì?', '0 cuộc',
          '40 cuộc', '20 cuộc, chia đôi hai người', '40 cuộc cho cả hai người',
          gt='Web đếm cuộc gọi theo tên người viết ghi chú.'),
        T(3, 'Có người nhắn tự xưng là nhân viên Pancake, xin mã OTP để "nâng cấp tài khoản". Bạn làm gì?',
          'Không gửi, báo quản lý ngay', 'Gửi mã vì là nhân viên Pancake', 'Gửi mã rồi đổi mật khẩu sau', 'Hỏi thêm tên và số điện thoại rồi gửi',
          gt='Mã OTP mở được tài khoản của bạn. Không ai có quyền xin mã này.'),
        D(4, 'Không thấy đơn của đồng nghiệp là Pancake bị lỗi.', False,
          'Cửa hàng có thể giới hạn quyền xem, mỗi người chỉ thấy đơn được phân công cho mình.'),
        T(4, 'Bạn không thấy hội thoại của một trang Facebook. Nguyên nhân thường gặp nhất?', 'Tài khoản chưa có quyền trên trang đó', 'Trang đó chưa có khách nào nhắn tin trong ngày', 'Máy tính chưa cài ứng dụng Pancake', 'Khách đã chặn trang',
          gt='Phải có quyền trên trang thì hội thoại của trang mới hiện.'),
    ]),

    dict(ma='PK02', ten='Ba màn hình dùng mỗi ngày', phut=8, bo_phan='chung', anh=CHAT_MAN, slide=[
        S('Màn hội thoại',
          M('Màn hội thoại', CHAT_MAN, {
              'bo-loc': 'Lọc hội thoại cần xem: chưa đọc, theo thẻ, theo người phụ trách. Đầu ca bấm vào đây trước.',
              'danh-sach': 'Mọi bình luận và tin nhắn của các trang gom về một danh sách. Dòng đậm là khách chưa được đọc.',
              'chua-doc': 'Đánh dấu chưa đọc: lỡ mở mà chưa trả lời được thì bấm vào đây, hội thoại quay lại như khách mới nhắn.',
              'khung-chat': 'Nội dung trao đổi. Với bình luận có thêm nút thích, ẩn, xoá và nhắn tin riêng cho khách.',
              'tra-loi': 'Ô trả lời: gõ tin, chọn mẫu trả lời nhanh, gửi ảnh sản phẩm.',
              'ghi-chu': 'Ghi chú khách: gõ rồi nhấn Enter để lưu. Ghi chú hiện lại ở mọi hội thoại sau của khách này trên cùng trang.',
              'don-hang': 'Các đơn khách đã mua và nút tạo đơn ngay trong hội thoại. Xem ở đây trước để khỏi lên trùng đơn.'}),
          nguon=[CHAT]),
        S('Màn tạo đơn',
          M('Màn tạo đơn', DON_MAN, {
              'nhan-vien': 'Nhân viên phụ trách: người xử lý và người chăm sóc. Sai ô này là sai người được tính đơn.',
              'nguon': 'Nguồn đơn: khách đến từ đâu (trang Facebook, Zalo, gọi điện…).',
              'san-pham': 'Tìm sản phẩm hoặc combo. Đánh dấu "Còn hàng" để chỉ hiện hàng đang có.',
              'khach': 'Tên và số điện thoại. Khách cũ thì chọn lại hồ sơ cũ, đừng gõ tên mới.',
              'dia-chi': 'Địa chỉ nhận hàng, bắt buộc với đơn gửi đi.',
              'thanh-toan': 'Tổng tiền, giảm giá, cách trả tiền. Đọc lại con số này cho khách nghe.',
              'van-chuyen': 'Đơn vị vận chuyển. Chưa liên kết thì vẫn lưu được đơn nhưng không gửi đi được.',
              'luu': 'Lưu đơn. Rê chuột vào nút Lưu sẽ hiện các trạng thái để chọn.'}),
          nguon=[POS]),
        S('Màn hồ sơ khách',
          M('Màn hồ sơ khách', KHACH_MAN, {
              'co-ban': 'Thông tin cơ bản: tên, các số điện thoại (một khách có thể có nhiều số), thẻ khách như "tiềm năng", "hay hoàn".',
              'lich-su': 'Lịch sử mua hàng và cuộc gọi: các đơn đã mua kèm trạng thái.',
              'trao-doi': 'Trao đổi: ghi chú nội bộ về khách, không in ra đơn. Mọi cuộc gọi đều ghi ở đây.',
              'dia-chi': 'Các địa chỉ khách đã dùng.',
              'phan-cong': 'Phân công cho: nhân viên đang chăm sóc khách này.',
              'tao-don': 'Tạo đơn: mở đơn mới đã điền sẵn thông tin khách.'}),
          nguon=[POS]),
        S('Muốn làm gì thì vào đâu',
          B('Đường đi trong Pancake POS', ['Muốn', 'Vào'], [
              ['Lên đơn mới', 'Đơn hàng → Bán hàng → dấu + ở góc trái'],
              ['Xem đơn khách hẹn gọi lại', 'Đơn hàng → Hẹn gọi → Đơn hẹn gọi'],
              ['Xem đơn đang đổi', 'Đơn hàng → Đang đổi'],
              ['Xem đơn trả', 'Đơn hàng → Danh sách trả hàng'],
              ['Mở hồ sơ khách', 'Khách hàng → bấm vào khách']]),
          nguon=[POS]),
    ], cau=[
        H(1, 'Lỡ mở hội thoại mà chưa trả lời được. Bấm vào chỗ cần bấm.', CHAT_MAN, ['chua-doc'],
          'Đánh dấu chưa đọc để hội thoại quay lại như khách mới nhắn.'),
        H(3, 'Vừa gọi xong cho khách. Bấm vào chỗ ghi lại cuộc gọi.', KHACH_MAN, ['trao-doi'],
          'Mục Trao đổi là nơi ghi chú nội bộ sau mỗi cuộc gọi.'),
        H(2, 'Bấm vào hai chỗ phải đúng thì đơn mới tới tay khách: người nhận và nơi nhận.', DON_MAN, ['khach', 'dia-chi'],
          'Khách hàng (tên, số điện thoại) và Địa chỉ.'),
        T(2, 'Rê chuột vào nút Lưu ở màn tạo đơn sẽ hiện gì?', 'Các trạng thái đơn để chọn', 'Danh sách khách cũ', 'Bảng giá của từng sản phẩm', 'Lịch sử sửa đơn',
          gt='Rê chuột vào Lưu để lưu đơn ở trạng thái mình cần.'),
        T(4, 'Muốn xem các đơn khách hẹn gọi lại thì vào đâu?', 'Đơn hàng → Hẹn gọi → Đơn hẹn gọi', 'Khách hàng → Hẹn gọi → Khách mới nhất', 'Đơn hàng → Đang đổi', 'Cấu hình → Thẻ đơn hàng',
          gt='Mọi lịch hẹn gọi nằm ở Đơn hẹn gọi.', rieng='Trên Pancake POS, muốn xem các đơn khách hẹn gọi lại thì vào đâu?'),
        G(4, 'Ghép việc cần làm với chỗ cần vào.', [('Lên đơn mới', 'Bán hàng, dấu +'), ('Xem đơn trả', 'Danh sách trả hàng'), ('Xem lịch gọi lại', 'Đơn hẹn gọi'), ('Ghi chú cuộc gọi', 'Hồ sơ khách, mục Trao đổi')],
          'Bốn chỗ này dùng mỗi ngày, nên nhớ đường đi.'),
        D(3, 'Ghi chú ở mục Trao đổi sẽ in ra phiếu giao cho khách.', False, 'Trao đổi là ghi chú nội bộ, không in ra đơn.'),
        T(1, 'Vì sao phải nhìn phần đơn hàng của khách trước khi lên đơn mới?', 'Để không lên trùng đơn', 'Để biết khách tên gì', 'Để đổi trang Facebook', 'Để gửi mẫu trả lời nhanh',
          gt='Phần đơn hàng hiện các đơn khách đã có, tránh tạo trùng.'),
    ]),

    dict(ma='PK03', ten='Trả lời hội thoại, không bỏ sót khách', phut=8, bo_phan='chung', anh=CHAT_MAN, slide=[
        S('Đầu ca làm gì',
          B('Bốn việc theo thứ tự', ['#', 'Việc', 'Vì sao'], [
              ['1', 'Trong cài đặt, bật hiện hội thoại chưa đọc lên đầu (làm một lần).', 'Khách mới không bị trôi xuống dưới'],
              ['2', 'Lọc hội thoại chưa đọc, trả lời từ khách nhắn mới nhất.', 'Khách đang cầm điện thoại dễ trả lời lại nhất'],
              ['3', 'Lọc hội thoại đã trả lời mà khách chưa phản hồi từ hôm trước.', 'Nhắc lại đúng lúc'],
              ['4', 'Mở lịch hẹn gọi trong ngày.', 'Không lỡ giờ đã hẹn với khách']]),
          nguon=[CHAT, CTY], duyet=True),
        S('Khách bình luận dưới bài',
          B('Mỗi nút dùng khi nào', ['Nút', 'Dùng khi'], [
              ['Nhắn tin riêng', 'Khách hỏi giá, hỏi bệnh. Kéo khách vào tin nhắn để hỏi số điện thoại. Chỉ dùng được với trang đã bật nhắn tin cho khách.'],
              ['Ẩn', 'Bình luận lộ số điện thoại của khách, hoặc nói xấu. Ẩn xong người lạ không thấy nữa.'],
              ['Xoá', 'Hạn chế. Bình luận đã xoá trên Facebook thì nội dung vẫn còn lưu trong Pancake.'],
              ['Chặn', 'Chỉ khi spam hoặc quấy rối. Chặn là chặn cả tài khoản Facebook của người đó.']]),
          N('Số điện thoại trong bình luận',
            'Khách để số ngay dưới bài thì ẩn bình luận trước, rồi nhắn tin riêng hoặc gọi ngay.',
            'Để số nằm công khai, bên khác thấy là gọi mất khách.'),
          nguon=[CHAT]),
        S('Mở rồi nhưng chưa trả lời được',
          N('Mở rồi nhưng chưa trả lời được',
            'Bấm biểu tượng đánh dấu chưa đọc. Hội thoại quay về trạng thái có thông báo mới.',
            'Không bấm thì hội thoại nằm lẫn với khách đã trả lời xong, coi như mất khách.'),
          nguon=[CHAT]),
        S('Mẫu trả lời nhanh',
          B('Dùng cho đúng', ['Nên', 'Đừng'], [
              ['Dùng mẫu cho câu lặp lại: hỏi địa chỉ, gửi cách dùng, xin số điện thoại', 'Dán mẫu chào hàng khi khách vừa hỏi một câu khác'],
              ['Sửa tên khách, con vật, số lượng trong mẫu trước khi gửi', 'Gửi nguyên mẫu còn chỗ trống chưa điền'],
              ['Gửi kèm ảnh đúng sản phẩm đang nói', 'Gửi một loạt ảnh sản phẩm không liên quan']]),
          nguon=[CHAT, CTY], duyet=True),
        S('Phải chuyển cho người khác',
          N('Cách chuyển',
            'Ghi chú ngắn trước khi chuyển: khách nuôi gì, bao nhiêu con, đang bị gì, đã nói gì với khách.',
            'Nhắn khách một câu: ai sẽ gọi lại và khoảng mấy giờ.',
            'Đổi người phụ trách rồi mới chuyển, để người mới thấy hội thoại.'),
          N('Khi nào chuyển bác sĩ thú y', 'Gặp bất kỳ dấu hiệu "đèn đỏ" nào của bài N4: chết nhiều, co giật, phân máu, nái chửa, dùng thuốc 3 ngày không đỡ.'),
          nguon=[CTY], duyet=True),
    ], cau=[
        T(3, 'Bạn mở nhầm hội thoại lúc đang bận gọi điện. Làm gì?', 'Đánh dấu chưa đọc để quay lại sau', 'Để đó, lát nữa nhớ ra thì trả lời sau', 'Gửi tạm một mẫu chào hàng', 'Ẩn hội thoại đi cho gọn',
          gt='Đánh dấu chưa đọc thì hội thoại nổi lên lại như khách mới.'),
        T(2, 'Khách để số điện thoại ngay trong bình luận. Việc đầu tiên?', 'Ẩn bình luận, rồi nhắn riêng hoặc gọi ngay', 'Thích bình luận, trả lời công khai cho nhiều người thấy', 'Chặn tài khoản của khách', 'Chờ khách nhắn tin riêng',
          gt='Số nằm công khai thì bên khác cũng thấy.'),
        D(2, 'Xoá bình luận trên Facebook thì Pancake cũng mất luôn nội dung đó.', False, 'Nội dung bình luận vẫn còn trong Pancake.'),
        T(2, 'Khi nào mới dùng nút Chặn?', 'Người đó spam hoặc quấy rối', 'Khách chê giá cao', 'Khách không trả lời hai ngày', 'Khách hỏi mua hàng của bên khác',
          gt='Chặn là chặn cả tài khoản Facebook, khách không nhắn lại được.'),
        T(4, 'Trước khi gửi một mẫu trả lời nhanh, phải làm gì?', 'Sửa tên khách, con vật, số lượng cho đúng', 'Gửi luôn cho nhanh', 'Gửi kèm ảnh của tất cả sản phẩm công ty có', 'Xoá tin khách vừa hỏi',
          gt='Mẫu còn chỗ trống hoặc sai con vật làm khách mất tin.'),
        G(2, 'Ghép nút với lúc dùng.', [('Nhắn tin riêng', 'Khách hỏi giá dưới bài'), ('Ẩn', 'Bình luận lộ số điện thoại'), ('Chặn', 'Spam, quấy rối')], 'Xoá thì hạn chế dùng.'),
        D(2, 'Nút nhắn tin riêng dưới bình luận dùng được với mọi trang.', False, 'Chỉ dùng được với trang đã được bật tính năng nhắn tin cho khách.'),
    ]),

    dict(ma='PK04', ten='Hồ sơ khách: tìm trước, tạo sau', phut=7, bo_phan='chung', anh=KHACH_MAN, slide=[
        S('Tìm trước khi tạo',
          B('Ba bước', ['Bước', 'Làm gì'], [
              ['1', 'Tìm bằng số điện thoại, đừng tìm bằng tên. Một tên có cả trăm người.'],
              ['2', 'Có hồ sơ cũ: mở ra, xem đơn đã mua và ghi chú gần nhất, rồi mới nói chuyện.'],
              ['3', 'Không có: tạo hồ sơ mới. Đơn lên thành công thì thông tin người nhận cũng tự lưu vào danh sách khách.']]),
          nguon=[POS, CTY]),
        S('Pancake báo trùng số điện thoại',
          B('Ba lựa chọn', ['Pancake hỏi', 'Nghĩa là', 'Chọn khi'], [
              ['Bỏ qua khách hàng với SĐT đã tồn tại', 'Giữ hồ sơ cũ, không thêm gì', 'Thông tin cũ đang đúng'],
              ['Cập nhật tất cả khách hàng với SĐT đã tồn tại', 'Ghi thông tin mới vào hồ sơ cũ', 'Khách đổi địa chỉ hoặc tên ghi sai'],
              ['Tạo thêm khách hàng với SĐT đã tồn tại', 'Thành hai hồ sơ cùng số', 'Gần như không bao giờ chọn']]),
          N('Vì sao không tạo thêm',
            'Lịch sử mua bị chia làm hai, người sau không biết khách đã dùng gì.',
            'Khách cũ bị tính là khách mới, báo cáo mua lại sai.'),
          nguon=[POS, WEB]),
        S('Địa chỉ đủ để giao được',
          B('Hỏi đủ', ['Cần có', 'Ví dụ hỏi khách'], [
              ['Tỉnh, xã hoặc phường', '"Nhà mình xã nào, tỉnh nào ạ? Theo tên xã mới sau sáp nhập nhé anh."'],
              ['Thôn, xóm, số nhà', '"Thôn mấy, gần chỗ nào dễ tìm ạ?"'],
              ['Số điện thoại người nhận', '"Số này nhận hàng luôn hay có số khác ạ?"'],
              ['Giờ nhận được hàng', '"Ban ngày anh ở nhà hay ở trại ạ?"']]),
          N('Tên xã cũ và mới', 'Từ 1/7/2025 không còn cấp huyện và nhiều xã đã nhập lại. Khách đọc tên cũ thì chọn xã mới trong Pancake, ghi thêm tên cũ vào ghi chú giao hàng.'),
          nguon=[CTY], duyet=True),
        S('Dấu hiệu cần để ý trên hồ sơ',
          B('Thấy gì thì làm gì', ['Thấy', 'Nghĩa là', 'Làm gì'], [
              ['Thẻ "hay hoàn"', 'Khách từng nhiều lần không nhận hàng', 'Gọi xác nhận kỹ, hỏi lại giờ nhận trước khi gửi'],
              ['Số lần bị báo xấu, số trang đã chặn', 'Trang khác từng gặp vấn đề với người này', 'Lên đơn vẫn được, nhưng phải gọi điện xác nhận'],
              ['Thẻ "tiềm năng"', 'Khách đáng gọi lại', 'Ưu tiên gọi trước'],
              ['"Phân công cho" là người khác', 'Khách đang do đồng nghiệp chăm', 'Báo đồng nghiệp, không tự lên đơn đè']]),
          nguon=[POS, CHAT, CTY], duyet=True),
    ], cau=[
        T(1, 'Tìm khách cũ nên dùng gì?', 'Số điện thoại', 'Tên khách', 'Tên tỉnh', 'Tên sản phẩm đã mua', gt='Tên trùng rất nhiều, số điện thoại gần như không trùng.', rieng='Tìm một khách cũ trên Pancake nên dùng thông tin nào?'),
        T(2, 'Pancake báo số điện thoại đã có. Khách này vừa chuyển nhà. Chọn gì?', 'Cập nhật tất cả khách hàng với SĐT đã tồn tại', 'Tạo thêm khách hàng với SĐT đã tồn tại', 'Bỏ qua khách hàng với SĐT đã tồn tại', 'Xoá hồ sơ cũ rồi tạo lại',
          gt='Cập nhật để hồ sơ cũ có địa chỉ mới mà vẫn giữ lịch sử mua.'),
        D(2, 'Tạo hai hồ sơ cho cùng một số điện thoại không ảnh hưởng gì.', False, 'Lịch sử mua bị chia đôi và khách cũ bị tính là khách mới.'),
        T(4, 'Hồ sơ khách có thẻ "hay hoàn". Làm gì trước khi gửi hàng?', 'Gọi xác nhận kỹ và hỏi giờ nhận', 'Từ chối bán', 'Gửi luôn như khách thường cho nhanh', 'Đổi sang số điện thoại khác',
          gt='Khách từng không nhận hàng, xác nhận kỹ thì đỡ hoàn.'),
        T(4, 'Bạn mở khách ra thấy "Phân công cho" là đồng nghiệp khác. Làm gì?', 'Báo đồng nghiệp đó trước', 'Lên đơn luôn dưới tên mình', 'Tạo hồ sơ mới cho khách', 'Đổi phân công sang tên mình',
          gt='Khách đang do người khác chăm, tự lên đơn là tranh khách và sai số.'),
        G(2, 'Ghép tình huống với lựa chọn khi trùng số.', [('Thông tin cũ đúng hết', 'Bỏ qua'), ('Khách đổi địa chỉ', 'Cập nhật')], 'Lựa chọn "Tạo thêm" gần như không dùng.'),
        D(1, 'Lên đơn thành công thì thông tin người nhận tự lưu vào danh sách khách hàng.', True, 'Đúng, nên không cần tạo hồ sơ lần nữa.'),
    ]),

    dict(ma='PK05', ten='Ghi chú sau mỗi cuộc gọi', phut=9, bo_phan='chung', anh=KHACH_MAN, slide=[
        S('Ghi vào đâu',
          B('Ba loại ghi chú', ['Loại', 'Ai đọc', 'Dùng cho'], [
              ['Trao đổi, trong hồ sơ khách', 'Nội bộ, không in ra đơn', 'Mọi cuộc gọi. Web tổng đếm cuộc gọi từ mục này'],
              ['Ghi chú đơn', 'Nội bộ, đi theo một đơn', 'Lý do chưa chốt, điều cần nhớ về riêng đơn đó'],
              ['Ghi chú để in', 'Người đóng hàng, người giao', 'Lời dặn giao hàng: gọi trước, giao ở trại']]),
          nguon=[POS, WEB]),
        S('Web đếm cuộc gọi thế nào',
          dict(kieu='dem-cuoc-goi', tieu_de='Thử ngay'),
          B('Luật đếm', ['Bạn làm', 'Web tính'], [
              ['Gọi xong, ghi một ghi chú cho khách', '1 cuộc'],
              ['Ghi liền hai, ba ghi chú cho cùng một khách', 'Vẫn 1 cuộc'],
              ['Sáng gọi, chiều gọi lại cùng khách, mỗi lần ghi một ghi chú', '2 cuộc'],
              ['Chỉ ghi "knm" hoặc "knm x 2"', '1 cuộc, loại không nghe máy'],
              ['Ghi "knm" kèm nội dung khác', '1 cuộc, tính là có nghe máy'],
              ['Gọi mà không ghi', '0 cuộc']]),
          nguon=[WEB]),
        S('Viết thế nào là đủ',
          B('Bốn ý', ['Ý', 'Ví dụ'], [
              ['1. Con gì, bao nhiêu', 'Heo thịt 60 con, khoảng 40 kg'],
              ['2. Tình trạng hôm nay', 'Đỡ ho, còn 5 con ăn kém'],
              ['3. Đã tư vấn hoặc chốt gì', 'Dặn dùng đủ số ngày trên nhãn'],
              ['4. Việc tiếp theo, ngày giờ', 'Gọi lại sáng thứ Sáu 9h']]),
          B('So sánh', ['Ghi như vậy', 'Người sau hiểu gì'], [
              ['"ok"', 'Không hiểu gì'],
              ['"đã gọi, khách ok, hẹn sau"', 'Không biết hẹn bao giờ, về việc gì'],
              ['"Heo thịt 60 con. Hết ho, còn 5 con kém ăn. Dặn dùng đủ ngày. Gọi lại thứ Sáu 9h"', 'Gọi tiếp được ngay, không phải hỏi lại khách']]),
          nguon=[CTY], duyet=True),
        S('Đừng để dồn cuối ngày',
          N('Đừng để dồn cuối ngày',
            'Gọi xong khách nào ghi khách đó, rồi mới gọi khách tiếp theo.',
            'Dồn cuối ngày thì nhớ nhầm khách, quên chi tiết, nhiều ghi chú giống hệt nhau.',
            'Báo cáo có đánh dấu các ghi chú trùng nội dung và ghi liền nhau quá nhanh để quản lý xem lại.'),
          nguon=[WEB], kieu='den-do'),
    ], cau=[
        T(1, 'Muốn cuộc gọi được web tổng đếm thì ghi ở đâu?', 'Mục Trao đổi trong hồ sơ khách', 'Ghi chú để in', 'Tin nhắn gửi cho khách sau khi gọi', 'Sổ tay riêng', gt='Web tổng đếm cuộc gọi từ mục Trao đổi.', rieng='Muốn cuộc gọi được web tổng đếm thì phải ghi chú ở đâu trên Pancake?'),
        T(2, 'Bạn ghi liền ba ghi chú cho cùng một khách trong một lần gọi. Web tính mấy cuộc?', '1 cuộc', '3 cuộc', '2 cuộc', '0 cuộc', gt='Các ghi chú liền nhau cho cùng khách là một cuộc.'),
        T(2, 'Khách không nghe máy. Ghi thế nào để web xếp đúng loại?', 'knm', 'Khách bận, chưa nói chuyện được', 'knm, chiều gọi lại', 'Không ghi gì', gt='Chỉ ghi "knm" hoặc "knm x 2" thì mới xếp vào loại không nghe máy.'),
        D(2, 'Gọi khách nhưng quên ghi chú thì web vẫn tính cuộc đó.', False, 'Web không có nhật ký cuộc gọi, chỉ đếm theo ghi chú.'),
        T(3, 'Ghi chú nào giúp người sau gọi tiếp được ngay?', 'Heo thịt 60 con, hết ho, còn 5 con kém ăn, gọi lại thứ Sáu 9h', 'Đã gọi, khách ok, vui vẻ, hẹn hôm khác rảnh gọi lại nói chuyện tiếp', 'Khách nói chuyện lâu, hứa sẽ mua thêm hàng', 'Gọi rồi, khách bảo đang bận việc ở ngoài trại',
          gt='Đủ con gì, tình trạng, việc tiếp theo có ngày giờ.'),
        G(1, 'Ghép nội dung với loại ghi chú.', [('Giao ở trại, gọi trước 15 phút', 'Ghi chú để in'), ('Khách hỏi giá, hẹn thứ Năm quyết', 'Ghi chú đơn'), ('Gọi chăm sóc, gà hết ho', 'Trao đổi')], 'Người giao chỉ đọc được ghi chú để in.'),
        D(4, 'Gọi hết khách rồi cuối ngày ghi một lượt cho nhanh.', False, 'Ghi dồn dễ nhầm khách và bị đánh dấu xem lại.'),
        T(2, 'Sáng gọi khách, chiều gọi lại, mỗi lần ghi một ghi chú. Web tính mấy cuộc?', '2 cuộc', '1 cuộc', '0 cuộc', '4 cuộc', gt='Hai lần gọi cách xa nhau trong ngày là hai cuộc.'),
    ]),

    dict(ma='PK06', ten='Tạo đơn từ đầu đến khi lưu', phut=9, bo_phan='chung', anh=DON_MAN, slide=[
        S('Thứ tự điền',
          B('Bước 1 đến 4', ['Bước', 'Điền gì', 'Để ý'], [
              ['1', 'Đơn hàng → Bán hàng → dấu +. Chọn đơn "Online".', '"Tại quầy" chỉ dùng khi khách mua trực tiếp'],
              ['2', 'Nhân viên phụ trách', 'Đúng tên mình'],
              ['3', 'Nguồn đơn, kho lấy hàng', 'Khách từ trang nào thì chọn trang đó'],
              ['4', 'Sản phẩm, số lượng', 'Đánh dấu "Còn hàng" để khỏi chọn nhầm hàng hết']]),
          B('Bước 5 đến 8', ['Bước', 'Điền gì', 'Để ý'], [
              ['5', 'Khách hàng: tên, số điện thoại', 'Khách cũ thì chọn hồ sơ cũ'],
              ['6', 'Địa chỉ nhận', 'Đủ tỉnh, xã, thôn'],
              ['7', 'Thanh toán: giảm giá, phí ship, tiền đã chuyển khoản', 'Đọc lại tổng tiền cho khách nghe'],
              ['8', 'Vận chuyển, rồi Lưu', 'Đơn vừa lưu ở trạng thái "Mới"']]),
          nguon=[POS]),
        S('Nhìn trên màn hình',
          M('Nhìn trên màn hình', DON_MAN, {
              'nhan-vien': 'Bước 2. Kiểm tên mình trước khi điền tiếp.',
              'nguon': 'Bước 3. Nguồn đơn và kho lấy hàng.',
              'san-pham': 'Bước 4. Gõ tên sản phẩm hoặc combo.',
              'khach': 'Bước 5. Gõ số điện thoại, hồ sơ cũ sẽ hiện ra.',
              'dia-chi': 'Bước 6. Địa chỉ nhận hàng.',
              'thanh-toan': 'Bước 7. Tổng tiền, giảm giá, đã chuyển khoản bao nhiêu.',
              'van-chuyen': 'Bước 8. Đơn vị vận chuyển.',
              'luu': 'Cuối cùng mới bấm Lưu.'}),
          nguon=[POS]),
        S('Kiểm sáu chỗ trước khi Lưu',
          N('Kiểm sáu chỗ trước khi Lưu',
            '1. Đúng khách, đúng số điện thoại.',
            '2. Đúng sản phẩm, đúng số lượng, có hàng.',
            '3. Combo và quà đúng bảng chương trình Ngày 3, không tự cho thêm.',
            '4. Tổng tiền khớp với số đã đọc cho khách.',
            '5. Khách đã chuyển khoản thì ghi đúng số tiền đã nhận.',
            '6. Lời dặn giao hàng nằm ở ghi chú để in.'),
          nguon=[CTY], duyet=True),
        S('Khách đồng ý mua rồi thì chuyển trạng thái',
          B('Hai trạng thái dễ nhầm', ['Trạng thái', 'Nghĩa là', 'Web tổng tính'], [
              ['Mới', 'Vừa tạo, khách có thể chưa chốt', 'Chưa tính là đơn chốt'],
              ['Chờ xác nhận', 'Khách đã đồng ý mua, chờ Vận đơn gọi xác nhận', 'Tính là đơn chốt, tính vào doanh số']]),
          N('Cách chuyển', 'Mở đơn, rê chuột vào nút Lưu, chọn "Chờ xác nhận". Hoặc đổi nhanh ngay trên dòng đơn ở danh sách.'),
          nguon=[POS, WEB]),
    ], cau=[
        T(1, 'Đơn gửi hàng cho khách ở xa thì chọn loại nào?', 'Online', 'Tại quầy', 'Đổi hàng', 'Trả hàng', gt='"Tại quầy" là khách mua trực tiếp.', rieng='Trên Pancake POS, đơn gửi hàng cho khách ở xa thì chọn loại đơn nào?'),
        T(4, 'Khách vừa đồng ý mua qua điện thoại. Đơn phải ở trạng thái nào?', 'Chờ xác nhận', 'Mới', 'Chờ chuyển hàng', 'Đã xác nhận', gt='Chờ xác nhận nghĩa là khách đã đồng ý, chờ Vận đơn gọi lại xác nhận.'),
        D(4, 'Đơn để ở trạng thái "Mới" vẫn được web tổng tính là đơn chốt.', False, 'Phải vào "Chờ xác nhận" mới tính là đơn chốt.'),
        H(2, 'Khách nói đã chuyển khoản một phần. Bấm vào chỗ cần sửa.', DON_MAN, ['thanh-toan'], 'Số tiền đã nhận ghi ở phần thanh toán.'),
        T(3, 'Khách xin thêm quà ngoài chương trình. Bạn làm gì?', 'Giữ đúng bảng chương trình, cần thêm thì hỏi quản lý', 'Tự thêm quà vào đơn cho khách vui, báo quản lý sau', 'Giảm giá thay cho quà', 'Ghi quà vào ghi chú để in',
          gt='Combo và quà chỉ theo bảng Ngày 3.'),
        T(3, 'Khách dặn "giao ở trại, gọi trước 15 phút". Ghi vào đâu?', 'Ghi chú để in', 'Mục Trao đổi', 'Tên khách', 'Nguồn đơn', gt='Người giao chỉ đọc được phần in ra phiếu.'),
        T(1, 'Đánh dấu "Còn hàng" khi tìm sản phẩm để làm gì?', 'Chỉ hiện sản phẩm đang có hàng', 'Giữ hàng riêng cho khách này trong kho', 'Tự nhập thêm hàng vào kho', 'Giảm giá cho sản phẩm', gt='Khỏi lên đơn món đã hết.'),
        G(1, 'Ghép thông tin với ô cần điền.', [('Khách nhắn từ trang nào', 'Nguồn đơn'), ('Tên và số điện thoại', 'Khách hàng'), ('Tiền ship, giảm giá', 'Thanh toán'), ('Tên của bạn', 'Nhân viên phụ trách')], 'Điền theo đúng thứ tự thì ít sót.'),
    ]),

    dict(ma='PK07', ten='Trạng thái đơn: đọc hiểu và đổi đúng', phut=9, bo_phan='chung', anh=TT_MAN, slide=[
        S('Đường đi của một đơn',
          M('Đường đi của một đơn', TT_MAN, {
              'moi': 'Mới: vừa tạo, chưa trừ hàng trong kho.',
              'cho-xac-nhan': 'Chờ xác nhận: khách đã đồng ý mua. Từ đây web tổng tính là đơn chốt.',
              'da-xac-nhan': 'Đã xác nhận: Vận đơn đã gọi, khách chắc chắn lấy hàng.',
              'cho-chuyen': 'Chờ chuyển hàng: đã đóng gói, chờ đơn vị vận chuyển tới lấy. Kho trừ hàng ở bước này.',
              'da-gui': 'Đã gửi hàng: hàng đang trên đường.',
              'da-nhan': 'Đã nhận: khách cầm hàng rồi, tiền chưa về.',
              'da-thu': 'Đã thu tiền: đã nhận đủ tiền.',
              'da-huy': 'Đã huỷ: không gửi nữa, hàng cộng lại kho.',
              'dang-hoan': 'Đang hoàn: khách không nhận, hàng đang quay về. Lúc này còn cứu được đơn.',
              'da-hoan': 'Đã hoàn: hàng về tới kho.'}),
          nguon=[POS, WEB]),
        S('Bảng đầy đủ',
          B('Trước khi gửi', ['Trạng thái', 'Nghĩa là'], [
              ['Mới', 'Vừa tạo'],
              ['Chờ xác nhận', 'Khách đồng ý, chờ Vận đơn gọi'],
              ['Đã xác nhận', 'Khách đã xác nhận lấy hàng'],
              ['Chờ hàng', 'Kho chưa đủ, chờ nhập'],
              ['Chờ in, Đã in, Đang đóng hàng', 'Kho đang làm'],
              ['Chờ chuyển hàng', 'Đóng xong, chờ bên vận chuyển']]),
          B('Đang giao và xong', ['Trạng thái', 'Nghĩa là'], [
              ['Đã gửi hàng', 'Đang trên đường tới khách'],
              ['Đã nhận', 'Khách nhận rồi, chưa có phiếu thu'],
              ['Đã thu tiền', 'Đã nhận đủ tiền']]),
          B('Không thành', ['Trạng thái', 'Nghĩa là'], [
              ['Đã huỷ', 'Không gửi, hàng cộng lại kho'],
              ['Đang hoàn', 'Khách không nhận, hàng đang về'],
              ['Đã hoàn', 'Hàng đã về kho'],
              ['Xoá gần đây', 'Đơn bị xoá, sau 30 ngày mất hẳn']]),
          nguon=[POS]),
        S('Ba cách đổi trạng thái',
          B('Ba cách đổi trạng thái', ['Khi', 'Làm'], [
              ['Đang mở một đơn', 'Rê chuột vào nút "Lưu", chọn trạng thái'],
              ['Đang ở danh sách đơn', 'Đổi ngay trên dòng của đơn'],
              ['Đổi nhiều đơn một lúc', 'Chọn các đơn → "Cập nhật nhanh" → "Trạng thái" → chọn trạng thái → kiểm danh sách → "Cập nhật"']]),
          nguon=[POS]),
        S('Ai đổi trạng thái nào',
          B('Phân việc', ['Bộ phận', 'Được đổi', 'Không đổi'], [
              ['Sale, CSKH', 'Mới → Chờ xác nhận. Huỷ đơn khi khách đổi ý lúc chưa xác nhận', 'Mọi trạng thái từ "Đã xác nhận" trở đi'],
              ['Vận đơn', 'Chờ xác nhận → Đã xác nhận, và các bước giao hàng', 'Không tự lên đơn thay Sale']]),
          nguon=[CTY], duyet=True),
        S('Đừng làm',
          N('Đừng làm',
            'Đẩy đơn sang "Chờ xác nhận" khi khách chưa đồng ý, để lấy số. Vận đơn gọi là lộ, đơn bị huỷ và tỉ lệ chốt thật vẫn xấu.',
            'Xoá đơn thay cho huỷ. Đơn xoá thì mất lý do, không ai học được gì.',
            'Huỷ đơn mà không gắn thẻ lý do.',
            'Đổi hàng loạt mà không đọc lại danh sách đơn trước khi bấm "Cập nhật".'),
          nguon=[WEB, CTY], kieu='den-do'),
    ], cau=[
        T(1, 'Kho trừ hàng ở trạng thái nào?', 'Chờ chuyển hàng', 'Mới', 'Chờ xác nhận', 'Đã thu tiền', gt='Đơn mới chỉ tính là "có thể bán", tới Chờ chuyển hàng mới trừ kho.', rieng='Trên Pancake POS, đơn chuyển sang trạng thái nào thì kho bị trừ hàng?'),
        T(1, 'Khách cầm hàng rồi nhưng tiền chưa về công ty. Đơn ở trạng thái nào?', 'Đã nhận', 'Đã thu tiền', 'Đã gửi hàng', 'Đã xác nhận', gt='Đã nhận là khách có hàng, chưa có phiếu thu.'),
        H(1, 'Bấm vào trạng thái mà còn cứu được đơn khi khách không nhận hàng.', TT_MAN, ['dang-hoan'], 'Đang hoàn: hàng chưa về tới kho, gọi khách ngay.'),
        H(1, 'Bấm vào trạng thái mà từ đó web tổng tính là đơn chốt.', TT_MAN, ['cho-xac-nhan'], 'Chờ xác nhận là lúc khách đã đồng ý mua.'),
        T(3, 'Muốn đổi trạng thái cho 20 đơn một lúc thì dùng gì?', 'Cập nhật nhanh', 'Tách đơn hàng loạt', 'Xuất Excel', 'Hẹn gọi', gt='Chọn các đơn, bấm Cập nhật nhanh, chọn Trạng thái.'),
        T(5, 'Khách đổi ý không mua nữa, đơn chưa gửi. Làm gì?', 'Chuyển sang Đã huỷ và gắn thẻ lý do', 'Xoá hẳn đơn cho danh sách đỡ rối', 'Để nguyên trạng thái Mới', 'Chuyển sang Đang hoàn', gt='Huỷ kèm lý do thì còn biết vì sao mất đơn.'),
        G(2, 'Ghép trạng thái với nghĩa.', [('Chờ hàng', 'Kho chưa đủ, chờ nhập'), ('Đã gửi hàng', 'Đang trên đường tới khách'), ('Đang hoàn', 'Khách không nhận, hàng đang về'), ('Đã thu tiền', 'Đã nhận đủ tiền')], 'Đọc đúng trạng thái thì trả lời khách mới đúng.'),
        D(5, 'Đẩy đơn sang Chờ xác nhận trước, khách đồng ý sau cũng được.', False, 'Vận đơn gọi xác nhận là đơn bị huỷ, tỉ lệ chốt thật vẫn xấu.'),
    ]),

    dict(ma='PK08', ten='Theo dõi giao hàng, hoàn và đổi trả', phut=8, bo_phan='chung', anh=TT_MAN, slide=[
        S('Khách hỏi "hàng tới đâu rồi"',
          B('Đọc trạng thái rồi trả lời', ['Đơn đang ở', 'Nói với khách'], [
              ['Chờ xác nhận', '"Bên em sẽ gọi xác nhận rồi gửi hàng ngay, anh để ý điện thoại giúp em."'],
              ['Đã xác nhận, Chờ chuyển hàng', '"Hàng của anh đóng xong, đang chờ xe tới lấy."'],
              ['Đã gửi hàng', '"Hàng đang trên đường. Em gửi anh mã vận đơn để theo dõi."'],
              ['Đã nhận', '"Đơn báo đã giao. Anh kiểm giúp em ai trong nhà nhận chưa ạ?"']]),
          nguon=[POS, CTY], duyet=True),
        S('Đơn đang hoàn: gọi ngay',
          B('Các bước cứu đơn', ['Bước', 'Làm gì'], [
              ['1', 'Mở đơn, xem lý do bên vận chuyển báo: không gọi được, sai địa chỉ, khách hẹn lại.'],
              ['2', 'Gọi khách ngay trong ngày. Hỏi "vướng chỗ nào ạ" trước khi thuyết phục.'],
              ['3', 'Khách vẫn lấy: báo Vận đơn giao lại, ghi giờ khách nhận được.'],
              ['4', 'Khách không lấy: ghi lý do thật vào đơn, gắn thẻ lý do.']]),
          nguon=[CTY], duyet=True),
        S('Đổi hàng và trả hàng',
          B('Đổi hàng', ['Bước', 'Làm gì'], [
              ['1', 'Đơn phải ở: Đã gửi hàng, Đã nhận, Đã thu tiền, Đang hoàn hoặc Hoàn một phần.'],
              ['2', 'Đơn hàng → chọn đơn → "Đổi hàng".'],
              ['3', 'Tìm sản phẩm khách muốn đổi ở mục "Đổi hàng".'],
              ['4', 'Xem lại ở Đơn hàng → Đang đổi.']]),
          B('Trả hàng', ['Bước', 'Làm gì'], [
              ['1', 'Bán hàng → Trả hàng → Đơn hàng → Tìm kiếm, dán mã đơn.'],
              ['2', 'Không cần chọn sản phẩm đổi. Tiền hoàn = tiền đơn gốc trừ phí ship và giảm giá.'],
              ['3', 'Xem lại ở Đơn hàng → Danh sách trả hàng. Xong là "Hoàn tất".']]),
          nguon=[POS]),
        S('Khách trả thêm hay được hoàn tiền',
          B('Cách tính khi đổi hàng', ['So sánh', 'Kết quả'], [
              ['Tiền hàng đổi + phụ thu + ship lớn hơn tiền đơn gốc', 'Khách trả thêm phần chênh'],
              ['Nhỏ hơn tiền đơn gốc', 'Công ty hoàn lại phần chênh'],
              ['Bằng nhau', 'Không ai trả thêm']]),
          nguon=[POS]),
    ], cau=[
        T(2, 'Thấy đơn chuyển sang Đang hoàn. Việc đầu tiên?', 'Gọi khách ngay trong ngày', 'Chờ hàng về tới kho rồi tính tiếp', 'Lên đơn mới thay thế', 'Xoá đơn', gt='Hàng chưa về kho thì còn giao lại được.'),
        T(3, 'Đơn đang ở trạng thái Mới thì có đổi hàng được không?', 'Không, chỉ cần sửa đơn', 'Được, bấm Đổi hàng', 'Được, bấm Trả hàng', 'Không, phải xoá đơn', gt='Đổi hàng chỉ dùng cho đơn đã gửi trở đi.'),
        T(4, 'Khách đổi sang hàng đắt hơn đơn gốc. Ai trả phần chênh?', 'Khách trả thêm', 'Công ty chịu', 'Bên vận chuyển trả', 'Trừ vào lần mua sau', gt='Tổng mới lớn hơn tiền đơn gốc thì khách trả thêm.'),
        T(1, 'Khách hỏi hàng tới đâu, đơn đang "Chờ chuyển hàng". Trả lời thế nào?', 'Hàng đã đóng xong, đang chờ xe tới lấy', 'Hàng đang trên đường, chiều nay sẽ tới nơi', 'Bên em chưa đóng hàng', 'Đơn của anh đã bị huỷ', gt='Chờ chuyển hàng: đã đóng gói, bên vận chuyển chưa lấy.'),
        T(3, 'Xem các đơn khách trả lại ở đâu?', 'Đơn hàng → Danh sách trả hàng', 'Đơn hàng → Hẹn gọi → Đơn hẹn gọi', 'Khách hàng → Thẻ khách hàng', 'Đơn hàng → Đang đổi', gt='Đơn đổi xem ở Đang đổi, đơn trả xem ở Danh sách trả hàng.', rieng='Trên Pancake POS, xem các đơn khách trả lại ở đâu?'),
        D(2, 'Khách không lấy hàng thì chỉ cần để đơn tự hoàn, không phải ghi lý do.', False, 'Phải ghi lý do thật và gắn thẻ, để lần sau không lặp lại.'),
        T(1, 'Đơn báo "Đã nhận" mà khách nói chưa thấy hàng. Hỏi gì trước?', 'Có ai trong nhà nhận giúp chưa', 'Khách có muốn mua thêm gì nữa không', 'Khách ghi sai địa chỉ à', 'Khách có muốn huỷ đơn không', gt='Thường là người nhà hoặc hàng xóm đã nhận.'),
    ]),

    dict(ma='PK09', ten='Những việc làm lệch số trên báo cáo', phut=6, bo_phan='chung', anh=TT_MAN, slide=[
        S('Làm sai một chút, số sai cả tháng',
          B('Về đơn', ['Làm sai', 'Báo cáo hiện', 'Làm đúng'], [
              ['Lên đơn bằng tài khoản người khác', 'Doanh số của bạn sang người khác', 'Đăng nhập đúng tài khoản mình'],
              ['Khách đã mua mà đơn vẫn để "Mới"', 'Không có đơn chốt', 'Chuyển sang "Chờ xác nhận"'],
              ['Lên hai đơn cho một lần mua', 'Số đơn cao, tỉ lệ huỷ cũng cao', 'Xem đơn cũ của khách trước khi tạo'],
              ['Chọn sai nguồn đơn', 'Quảng cáo tốt bị tính là kém', 'Chọn đúng trang khách nhắn']]),
          B('Về khách và cuộc gọi', ['Làm sai', 'Báo cáo hiện', 'Làm đúng'], [
              ['Gọi mà không ghi chú', '0 cuộc gọi', 'Ghi ở mục Trao đổi ngay sau khi gọi'],
              ['Tạo hồ sơ mới cho khách cũ', 'Khách cũ thành khách mới, tỉ lệ mua lại giảm', 'Tìm bằng số điện thoại trước'],
              ['Không gắn thẻ lý do khi khách từ chối', 'Lý do "chưa rõ", không ai sửa được', 'Gắn thẻ lý do trên đơn'],
              ['Tự đổi tên hiển thị trên Pancake', 'Bạn biến mất khỏi báo cáo của bộ phận', 'Cần đổi tên thì báo quản lý']]),
          nguon=[WEB]),
        S('Tự kiểm 3 phút trước khi về',
          B('Năm câu tự hỏi', ['#', 'Kiểm', 'Ở đâu'], [
              ['1', 'Đơn khách đã đồng ý còn nằm ở "Mới" không?', 'Danh sách đơn, lọc trạng thái Mới'],
              ['2', 'Khách nào hôm nay gọi mà chưa ghi chú?', 'Hồ sơ khách, mục Trao đổi'],
              ['3', 'Khách từ chối đã gắn thẻ lý do chưa?', 'Cột Thẻ ở danh sách đơn'],
              ['4', 'Khách hẹn gọi lại đã đặt giờ hẹn chưa?', 'Đơn hàng → Hẹn gọi'],
              ['5', 'Còn hội thoại chưa đọc không?', 'Bộ lọc hội thoại']]),
          nguon=[CTY], duyet=True),
        S('Thấy số của mình bị thiếu',
          N('Thấy số của mình bị thiếu',
            'Ghi chú mới viết có thể lên báo cáo chậm vài giờ. Chờ rồi xem lại trước khi báo lỗi.',
            'Vẫn thiếu: chép mã đơn hoặc tên khách cụ thể gửi quản lý. Có ví dụ thì tìm ra ngay.',
            'Đừng ghi lại lần nữa cho đủ số. Ghi chú trùng sẽ bị đánh dấu xem lại.'),
          nguon=[WEB]),
    ], cau=[
        T(1, 'Cả ngày gọi 30 khách, không ghi chú khách nào. Báo cáo hiện mấy cuộc?', '0 cuộc', '30 cuộc', '15 cuộc', 'Tuỳ số phút gọi', gt='Web đếm theo ghi chú, không có nhật ký cuộc gọi.'),
        T(1, 'Vì sao chọn sai nguồn đơn lại gây hại?', 'Quảng cáo tốt bị tính là kém', 'Khách không nhận được hàng đã đặt', 'Đơn không lưu được', 'Kho xuất nhầm hàng', gt='Báo cáo quảng cáo dựa vào nguồn đơn.'),
        T(1, 'Khách cũ bị tạo thành hồ sơ mới thì báo cáo nào sai?', 'Tỉ lệ khách mua lại', 'Số hàng tồn trong từng kho', 'Giờ làm việc', 'Số tin nhắn', gt='Khách cũ thành khách mới nên tỉ lệ mua lại giảm.'),
        D(3, 'Thấy số cuộc gọi thiếu thì ghi lại các ghi chú một lần nữa cho đủ.', False, 'Ghi chú trùng sẽ bị đánh dấu. Báo quản lý kèm ví dụ cụ thể.'),
        T(2, 'Cuối ngày thấy một đơn khách đã đồng ý mà vẫn ở "Mới". Làm gì?', 'Chuyển sang Chờ xác nhận', 'Để mai làm', 'Xoá rồi lên lại', 'Chuyển sang Đã gửi hàng', gt='Để "Mới" thì chưa tính là đơn chốt và Vận đơn cũng không gọi.'),
        G(1, 'Ghép việc làm sai với hậu quả.', [('Gọi mà không ghi chú', '0 cuộc gọi'), ('Để đơn ở "Mới"', 'Không có đơn chốt'), ('Dùng tài khoản người khác', 'Doanh số sang người khác'), ('Lên trùng đơn', 'Tỉ lệ huỷ tăng')], 'Mỗi lỗi nhỏ làm sai một cột báo cáo.'),
        T(3, 'Báo thiếu số cho quản lý, gửi kèm gì để tìm ra nhanh nhất?', 'Mã đơn hoặc tên khách cụ thể', 'Ảnh chụp toàn bộ màn hình báo cáo', 'Tổng số bạn tự đếm', 'Giờ bạn vào ca', gt='Có một ví dụ cụ thể thì tra được ngay.'),
    ]),

    dict(ma='PK10', ten='Giữ kín thông tin khách', phut=5, bo_phan='chung', anh=KHACH_MAN, slide=[
        S('Tuyệt đối không',
          N('Tuyệt đối không',
            'Chụp màn hình có số điện thoại khách gửi ra ngoài công ty.',
            'Tải hoặc chép danh sách khách về máy cá nhân.',
            'Lưu khách vào Zalo hoặc danh bạ cá nhân để bán riêng.',
            'Đọc thông tin khách này cho khách khác nghe, kể cả người cùng xã.'),
          nguon=[CTY], kieu='den-do'),
        S('Vì sao nghiêm',
          N('Vì sao nghiêm',
            'Luật Bảo vệ dữ liệu cá nhân có hiệu lực từ 1/1/2026. Mua bán, để lộ dữ liệu khách là vi phạm luật, không chỉ là vi phạm nội quy.',
            'Khách bị bên khác gọi quấy rầy sẽ nghi công ty bán số, lần sau không mua nữa.'),
          nguon=['[Luật 91/2025/QH15]', CTY], duyet=True),
        S('Gặp tình huống này thì sao',
          B('Tình huống', ['Tình huống', 'Làm'], [
              ['Cần gửi ảnh màn hình nhờ hỗ trợ', 'Che tên, số điện thoại, địa chỉ khách trước khi gửi'],
              ['Người lạ gọi, xin số của một khách', 'Không cho. Ghi lại tên người hỏi, báo quản lý'],
              ['Khách nhờ xoá thông tin của mình', 'Báo quản lý, không tự xoá'],
              ['Làm trên máy quán cà phê, máy người quen', 'Không đăng nhập Pancake'],
              ['Mất điện thoại có đăng nhập Pancake', 'Báo quản lý ngay để khoá tài khoản']]),
          nguon=[CTY], duyet=True),
    ], cau=[
        T(3, 'Cần gửi ảnh màn hình để nhờ kỹ thuật xem lỗi. Làm gì trước?', 'Che tên, số điện thoại, địa chỉ khách', 'Gửi luôn cho nhanh', 'Gửi vào nhóm Zalo đông người để ai cũng xem được', 'Gửi qua email cá nhân', gt='Ảnh có số điện thoại khách không được ra ngoài.'),
        T(3, 'Bạn mất điện thoại đang đăng nhập Pancake. Làm gì?', 'Báo quản lý ngay để khoá tài khoản', 'Mua máy mới rồi tính', 'Chờ vài ngày xem có tìm được không', 'Nhờ bạn bè gọi thử', gt='Người nhặt được có thể mở cả danh sách khách.'),
        D(1, 'Kết bạn Zalo cá nhân với khách để sau này bán riêng là việc bình thường.', False, 'Đây là lấy dữ liệu khách của công ty dùng riêng.'),
        T(1, 'Khách A hỏi khách B cùng xã mua gì. Trả lời thế nào?', 'Xin lỗi, bên em giữ kín thông tin của mọi khách', 'Đọc đơn của khách B', 'Cho số để hai người tự hỏi nhau', 'Nói tên sản phẩm khách B mua nhưng không nói giá', gt='Thông tin mua hàng cũng là thông tin riêng.'),
        T(3, 'Khách yêu cầu xoá thông tin của mình. Bạn làm gì?', 'Báo quản lý xử lý', 'Tự xoá hồ sơ khách', 'Bỏ qua', 'Bảo khách gọi Pancake', gt='Xoá dữ liệu khách phải do người có quyền làm.'),
        D(3, 'Quên máy tính thì đăng nhập Pancake ở máy quán cà phê cũng được, nhớ đăng xuất.', False, 'Máy công cộng có thể lưu lại mật khẩu.'),
    ]),

    dict(ma='PS01', ten='Sale: nhận khách mới được chia', phut=6, bo_phan='sale', anh=CHAT_MAN, slide=[
        S('Khách tới tay bạn bằng cách nào',
          B('Cách Pancake chia khách', ['Cách', 'Nghĩa là'], [
              ['Chia lần lượt', 'Mỗi khách mới giao cho người kế tiếp trong danh sách'],
              ['Ưu tiên người đang ít đơn', 'Ai xử lý xong nhanh thì được chia thêm'],
              ['Theo nguồn hoặc theo thẻ', 'Khách của một trang vào đúng người phụ trách trang đó'],
              ['Chia lại sau một khoảng thời gian', 'Để lâu không xử lý thì khách chuyển cho người khác']]),
          N('Muốn được chia thì cần', 'Tài khoản phải có quyền trên trang Facebook của khách. Không có quyền thì không được chia.'),
          nguon=[POS]),
        S('Gọi ai trước',
          B('Thứ tự ưu tiên', ['Thứ tự', 'Khách', 'Vì sao'], [
              ['1', 'Vừa nhắn, đang chờ trả lời', 'Đang quan tâm nhất'],
              ['2', 'Để lại số điện thoại trong hôm nay', 'Chờ lâu là gọi bên khác'],
              ['3', 'Tới giờ hẹn gọi lại', 'Đã hứa thì phải đúng giờ'],
              ['4', 'Được chia hôm qua mà chưa gọi được', 'Gọi vào giờ khác hôm qua']]),
          nguon=[CTY], duyet=True),
        S('Trước khi bấm gọi',
          B('Xem nhanh ba chỗ', ['Xem', 'Để'], [
              ['Bài quảng cáo khách bấm vào', 'Biết khách quan tâm bệnh gì, con gì'],
              ['Khách đã nhắn những gì', 'Khỏi hỏi lại điều khách đã nói'],
              ['Đơn cũ và ghi chú cũ', 'Biết là khách mới hay khách của đồng nghiệp']]),
          nguon=[CTY], duyet=True),
    ], cau=[
        T(1, 'Bạn để khách được chia quá lâu không xử lý thì sao?', 'Khách có thể tự chuyển sang người khác', 'Khách vẫn giữ mãi cho bạn tới khi bạn gọi', 'Đơn tự chuyển sang Đã huỷ', 'Khách bị xoá khỏi Pancake', gt='Pancake có cài đặt chia lại sau một khoảng thời gian.'),
        T(1, 'Không được chia khách của một trang, nguyên nhân thường gặp?', 'Tài khoản chưa có quyền trên trang đó', 'Trang đó đang tắt hết quảng cáo trong tuần', 'Bạn có quá nhiều ghi chú', 'Khách không để lại tên', gt='Phải có quyền trên trang mới được chia.'),
        T(2, 'Có bốn khách cùng lúc. Trả lời ai trước?', 'Khách vừa nhắn, đang chờ', 'Khách được chia hôm qua chưa gọi được', 'Khách hẹn gọi vào chiều mai', 'Khách đã mua tuần trước', gt='Khách đang cầm điện thoại dễ nói chuyện nhất.'),
        T(3, 'Xem bài quảng cáo khách bấm vào trước khi gọi để làm gì?', 'Biết khách quan tâm bệnh gì, con gì', 'Biết khách tên gì', 'Biết khách có đủ tiền mua hàng không', 'Biết khách ở tỉnh nào', gt='Mở lời đúng chuyện khách đang lo.'),
        D(3, 'Mở hồ sơ thấy khách đã có đơn cũ với đồng nghiệp thì cứ gọi chào như khách mới.', False, 'Báo đồng nghiệp trước, tránh hai người cùng gọi một khách.'),
        G(1, 'Ghép cách chia với ý nghĩa.', [('Chia lần lượt', 'Giao cho người kế tiếp'), ('Ưu tiên ít đơn', 'Ai xong nhanh được chia thêm'), ('Theo nguồn', 'Khách trang nào vào người phụ trách trang đó')], 'Cửa hàng chọn một trong các cách này.'),
    ]),

    dict(ma='PS02', ten='Sale: từ tin nhắn đến đơn chốt', phut=8, bo_phan='sale', anh=DON_MAN, slide=[
        S('Sáu bước, bấm gì ở mỗi bước',
          B('Ba bước đầu', ['Bước', 'Nói gì', 'Bấm gì trên Pancake'], [
              ['1. Trả lời', 'Hỏi con gì, bao nhiêu con, bị mấy ngày', 'Ô trả lời, mẫu trả lời nhanh'],
              ['2. Xin số', '"Anh cho em số, em gọi tư vấn kỹ hơn"', 'Ghi số vào hồ sơ khách'],
              ['3. Gọi', 'Đủ sáu câu hỏi của bài N4', 'Ghi ở Trao đổi ngay sau khi gọi']]),
          B('Ba bước sau', ['Bước', 'Nói gì', 'Bấm gì trên Pancake'], [
              ['4. Tư vấn', 'Sản phẩm theo bài bệnh, chương trình theo Ngày 3', 'Gửi ảnh sản phẩm'],
              ['5. Lên đơn', 'Đọc lại sản phẩm, tổng tiền, địa chỉ cho khách nghe', 'Tạo đơn ngay trong hội thoại'],
              ['6. Chốt', '"Bên em sẽ gọi xác nhận, anh nghe máy giúp em"', 'Lưu ở trạng thái Chờ xác nhận']]),
          nguon=[POS, CTY], duyet=True),
        S('Lên đơn khi còn đang nói chuyện',
          N('Lên đơn khi còn đang nói chuyện',
            'Mở sẵn màn tạo đơn khi khách bắt đầu hỏi giá. Vừa nghe vừa điền.',
            'Đọc lại từng dòng: tên hàng, số lượng, tổng tiền, địa chỉ, giờ nhận.',
            'Khách gật mới chuyển Chờ xác nhận. Khách còn nghĩ thì lưu ở "Mới" và hẹn giờ gọi lại.'),
          nguon=[CTY], duyet=True),
        S('Sau khi chốt',
          B('Ba việc cuối', ['Việc', 'Vì sao'], [
              ['Dặn khách nghe máy số lạ', 'Vận đơn gọi không được thì đơn bị huỷ'],
              ['Ghi chú: khách mua cho con gì, đang bị gì', 'CSKH đọc là gọi chăm sóc được ngay'],
              ['Không tự gọi lại đổi đơn khi Vận đơn đã xác nhận', 'Cần sửa thì báo Vận đơn']]),
          nguon=[CTY], duyet=True),
    ], cau=[
        T(2, 'Khách nói "để anh nghĩ thêm". Lưu đơn ở đâu?', 'Mới, và hẹn giờ gọi lại', 'Chờ xác nhận, để giữ chỗ', 'Đã xác nhận', 'Đã huỷ', gt='Khách chưa đồng ý thì không đưa vào Chờ xác nhận.'),
        T(3, 'Vì sao phải dặn khách nghe máy số lạ sau khi chốt?', 'Vận đơn gọi xác nhận không được thì đơn bị huỷ', 'Để khách khỏi giận vì bị nhiều người gọi', 'Để bên khác không gọi được cho khách', 'Để khách nghe quảng cáo và mua thêm hàng', gt='Đơn chỉ gửi khi đã gọi xác nhận.'),
        T(1, 'Trước khi lưu đơn, đọc lại cho khách những gì?', 'Sản phẩm, tổng tiền, địa chỉ', 'Mã đơn, mã kho và nguồn đơn hàng', 'Tên người bán, ca làm việc', 'Trạng thái đơn, thẻ đơn', gt='Khách nghe lại và gật thì ít đổi ý, ít sai địa chỉ.'),
        T(3, 'Vận đơn đã xác nhận xong, khách nhắn bạn đổi số lượng. Làm gì?', 'Báo Vận đơn sửa', 'Tự sửa đơn', 'Lên thêm một đơn mới', 'Bảo khách nhận hàng rồi tính', gt='Đơn đã sang tay Vận đơn, tự sửa dễ lệch hàng.'),
        D(1, 'Chưa hỏi con gì, bao nhiêu con thì chưa nên báo sản phẩm.', True, 'Sáu câu hỏi của bài N4 đi trước, tư vấn đi sau.'),
        G(1, 'Ghép bước với thao tác trên Pancake.', [('Vừa gọi xong', 'Ghi ở Trao đổi'), ('Khách đồng ý mua', 'Lưu ở Chờ xác nhận'), ('Khách hỏi hình sản phẩm', 'Gửi ảnh trong ô trả lời')], 'Mỗi bước nói chuyện có một thao tác đi kèm.'),
        T(3, 'Ghi chú gì để CSKH gọi chăm sóc được ngay?', 'Khách mua cho con gì, đang bị gì', 'Khách trả giá bao nhiêu lần, nói gì', 'Bạn gọi mấy cuộc', 'Khách dùng điện thoại gì', gt='CSKH cần biết đàn vật nuôi và tình trạng bệnh.'),
    ]),

    dict(ma='PS03', ten='Sale: khách chưa chốt, thẻ lý do và hẹn gọi', phut=7, bo_phan='sale', anh=DON_MAN, slide=[
        S('Gắn thẻ lý do',
          B('Khách nói gì thì gắn thẻ nào', ['Khách nói', 'Thẻ', 'Việc tiếp theo'], [
              ['Không nghe máy, thuê bao', 'Không nghe máy', 'Gọi lại vào giờ khác trong ngày'],
              ['"Bận lắm, chiều gọi lại"', 'Hẹn gọi lại', 'Đặt giờ hẹn trên Pancake'],
              ['"Đắt quá"', 'Giá đắt', 'Tính lại chi phí theo mỗi con, mỗi ngày'],
              ['Chưa gọi được lần nào', 'Chưa tiếp cận', 'Ưu tiên gọi trước']]),
          N('Cách gắn',
            'Ở danh sách đơn, rê chuột vào cột "Thẻ", chọn nhóm rồi chọn thẻ. Gắn được ngay lúc tạo đơn.',
            'Thẻ cùng một nhóm thường chỉ gắn được một. Gắn thẻ thứ hai thì thẻ đầu tự gỡ.',
            'Có thẻ chỉ gắn được ở vài trạng thái đơn. Không thấy thẻ thì xem lại trạng thái.'),
          nguon=[POS, WEB]),
        S('Đặt hẹn gọi',
          B('Các bước', ['Bước', 'Làm gì'], [
              ['1', 'Đơn hàng → bấm vào đơn → Thông tin đơn hàng.'],
              ['2', 'Bấm biểu tượng thông báo → "thêm mới" → "Hẹn gọi hoặc nhắc nhở".'],
              ['3', 'Đặt thời gian, chọn nhân viên xử lý, ghi chú, bấm "Lưu".'],
              ['4', 'Tới giờ Pancake nhắc. Gọi xong thì đổi trạng thái của lịch hẹn.']]),
          N('Xem lịch hẹn', 'Đơn hàng → Hẹn gọi → Đơn hẹn gọi. Sửa giờ, sửa ghi chú, đổi người ở đây.'),
          nguon=[POS]),
        S('Vì sao phải gắn thẻ',
          N('Vì sao phải gắn thẻ',
            'Web tổng đọc thẻ để biết khách không mua vì sao. Nhiều "Giá đắt" thì xem lại cách nói giá, nhiều "Không nghe máy" thì xem lại giờ gọi.',
            'Không gắn thẻ thì tỉ lệ chốt thấp mà không ai biết vì sao.'),
          nguon=[WEB]),
        S('Khách đã mua: bàn giao cho CSKH',
          N('Khách đã mua: bàn giao cho CSKH',
            'Ghi chú đủ: con gì, bao nhiêu con, bệnh gì, đã dặn dùng thế nào.',
            'Khách đã nhận hàng thì CSKH gọi chăm sóc. Khách nhắn lại hội thoại cũ thì báo người đang chăm.'),
          nguon=[CTY], duyet=True),
    ], cau=[
        T(1, 'Khách bảo "chiều anh rảnh, gọi lại nhé". Làm gì trên Pancake?', 'Gắn thẻ Hẹn gọi lại và đặt giờ hẹn', 'Ghi vào sổ tay để chiều nhớ gọi lại', 'Chuyển đơn sang Chờ xác nhận', 'Gắn thẻ Giá đắt', gt='Đặt giờ hẹn thì Pancake tự nhắc.'),
        T(2, 'Đặt giờ hẹn gọi ở đâu?', 'Trong đơn, bấm biểu tượng thông báo', 'Trong phần cài đặt chung của cửa hàng', 'Trong danh sách trả hàng', 'Trong mẫu trả lời nhanh', gt='Mở đơn, bấm biểu tượng thông báo, thêm mới, chọn Hẹn gọi hoặc nhắc nhở.', rieng='Trên Pancake POS, đặt giờ hẹn gọi lại cho khách ở đâu?'),
        T(1, 'Bạn gắn thêm thẻ thứ hai cùng nhóm, thẻ đầu biến mất. Vì sao?', 'Nhóm đó chỉ cho gắn một thẻ', 'Đơn vừa bị đồng nghiệp khoá', 'Khách đã xoá thẻ đầu tiên', 'Pancake chỉ nhớ thẻ gắn sau', gt='Mặc định mỗi nhóm một thẻ, trừ khi nhóm bật gắn nhiều thẻ.'),
        T(1, 'Không thấy thẻ cần gắn trong danh sách. Kiểm gì trước?', 'Trạng thái của đơn', 'Tên khách', 'Địa chỉ giao hàng', 'Đơn vị vận chuyển', gt='Có thẻ chỉ gắn được ở vài trạng thái nhất định.'),
        G(1, 'Ghép lời khách với thẻ.', [('"Đắt quá em ơi"', 'Giá đắt'), ('Thuê bao', 'Không nghe máy'), ('"Tối gọi lại nhé"', 'Hẹn gọi lại')], 'Gắn đúng thẻ thì báo cáo mới chỉ đúng chỗ cần sửa.'),
        D(3, 'Khách không mua thì khỏi gắn thẻ, mất thời gian.', False, 'Không có thẻ thì không ai biết vì sao mất khách.'),
        T(3, 'Cả nhóm tháng này rất nhiều thẻ "Không nghe máy". Nên xem lại gì?', 'Giờ gọi khách', 'Giá sản phẩm', 'Cách đóng gói', 'Đơn vị vận chuyển', gt='Khách nuôi heo gà thường bận cho ăn vào sáng sớm và chiều tối.'),
    ]),

    dict(ma='PC01', ten='CSKH: tìm khách cần chăm sóc hôm nay', phut=7, bo_phan='cskh', anh=KHACH_MAN, slide=[
        S('Khách nào là của mình',
          N('Khách nào là của mình',
            'Trong hồ sơ khách, ô "Phân công cho" là người đang chăm khách đó.',
            'Lấy danh sách khách phân công cho mình. Web tổng đếm số khách đang cầm theo đúng ô này.',
            'Khách của người khác thì không tự nhận. Cần đổi thì nhờ quản lý.'),
          nguon=[POS, WEB]),
        S('Hôm nay gọi ai',
          B('Bốn nhóm, gọi theo thứ tự', ['Nhóm', 'Tìm bằng', 'Gọi để'], [
              ['1. Vừa nhận hàng', 'Đơn "Đã nhận" hôm nay và hôm qua', 'Hướng dẫn dùng đúng liều'],
              ['2. Dùng được 3 đến 5 ngày', 'Ngày nhận hàng', 'Hỏi hiệu quả, chỉnh cách dùng'],
              ['3. Sắp hết sản phẩm', 'Ngày nhận + số ngày dùng', 'Nhắc mua tiếp trước khi hết'],
              ['4. Định kỳ 7 đến 10 ngày', 'Ghi chú gần nhất', 'Hỏi thăm đàn, phát hiện bệnh sớm']]),
          nguon=['[Kịch bản CSKH 5 bước]', CTY], duyet=True),
        S('Tính ngày khách hết hàng',
          B('Ví dụ', ['Dữ liệu', 'Con số'], [
              ['Khách mua', '1 gói 1 kg'],
              ['Mỗi ngày đàn dùng', '200 g'],
              ['Dùng được', '1.000 ÷ 200 = 5 ngày'],
              ['Nhận hàng ngày 10, bắt đầu dùng ngày 10', 'Hết vào ngày 14'],
              ['Nên gọi', 'Ngày 13, trước khi hết một ngày']]),
          N('Lấy số mỗi ngày ở đâu', 'Tổng trọng lượng đàn và liều trên nhãn, tính như bài sản phẩm Ngày 1. Hỏi khách "còn bao nhiêu ạ" để kiểm lại.'),
          nguon=[CTY], duyet=True),
    ], cau=[
        T(1, 'Biết một khách đang do ai chăm thì xem ô nào?', 'Phân công cho', 'Cấp độ khách hàng', 'Địa chỉ', 'Nguồn đơn', gt='"Phân công cho" là nhân viên đang chăm khách.', rieng='Trong hồ sơ khách trên Pancake, ô nào cho biết khách đang do ai chăm?'),
        T(3, 'Khách mua 1 kg, mỗi ngày đàn dùng 250 g. Dùng được mấy ngày?', '4 ngày', '5 ngày', '3 ngày', '10 ngày', gt='1.000 g ÷ 250 g = 4 ngày.'),
        T(3, 'Khách bắt đầu dùng ngày 1, dùng được 6 ngày. Nên gọi nhắc ngày nào?', 'Ngày 5', 'Ngày 1', 'Ngày 8', 'Ngày 12', gt='Hết vào ngày 6, gọi trước một ngày là ngày 5.'),
        T(2, 'Hôm nay có 4 nhóm khách. Nhóm nào gọi trước?', 'Khách vừa nhận hàng', 'Khách chăm định kỳ', 'Khách mua từ năm ngoái', 'Khách từng từ chối', gt='Dùng sai ngay từ đầu thì mất hiệu quả, nên gọi hướng dẫn trước.'),
        D(1, 'Thấy khách của đồng nghiệp lâu chưa ai gọi thì tự đổi phân công sang mình.', False, 'Nhờ quản lý đổi, tránh hai người cùng gọi.'),
        G(2, 'Ghép nhóm khách với mục đích gọi.', [('Vừa nhận hàng', 'Hướng dẫn dùng đúng liều'), ('Dùng 3 đến 5 ngày', 'Hỏi hiệu quả'), ('Sắp hết sản phẩm', 'Nhắc mua tiếp')], 'Mỗi nhóm một mục đích, đừng gọi chung một câu.'),
    ]),

    dict(ma='PC02', ten='CSKH: gọi chăm sóc và ghi chú', phut=7, bo_phan='cskh', anh=KHACH_MAN, slide=[
        S('Trước khi gọi, mở hồ sơ',
          B('Ba chỗ cần xem', ['Xem', 'Để biết'], [
              ['Lịch sử mua hàng', 'Khách mua gì, mấy lần, lần cuối khi nào'],
              ['Trao đổi', 'Lần trước nói gì, hẹn gì'],
              ['Thẻ khách', 'Khách tiềm năng hay hay hoàn']]),
          nguon=[POS]),
        S('Gọi và ghi song song',
          B('Hỏi gì, ghi gì', ['Hỏi khách', 'Ghi vào Trao đổi'], [
              ['"Đàn mình dạo này thế nào ạ?"', 'Con gì, bao nhiêu con, tình trạng'],
              ['"Anh pha thế nào, dùng mấy ngày rồi?"', 'Đúng liều hay chưa, đã dặn gì'],
              ['"Còn khoảng bao nhiêu ạ?"', 'Ngày dự kiến hết'],
              ['"Em gọi lại thứ Sáu nhé?"', 'Ngày giờ gọi lại']]),
          nguon=['[Kịch bản CSKH 5 bước]', CTY], duyet=True),
        S('Khách không nghe máy',
          N('Khách không nghe máy',
            'Ghi "knm". Gọi hai lần liền thì ghi "knm x 2". Web vẫn tính một cuộc.',
            'Gọi lại vào giờ khác, đừng gọi dồn cùng một giờ.',
            'Đừng viết "knm, chiều gọi lại": web sẽ hiểu là có nghe máy. Lịch gọi lại đặt ở Hẹn gọi.'),
          nguon=[WEB]),
        S('Gặp dấu hiệu nặng khi gọi',
          N('Gặp dấu hiệu nặng khi gọi',
            'Chết nhiều, co giật, phân máu, nái chửa có bệnh, dùng 3 ngày không đỡ: dừng tư vấn, chuyển bác sĩ thú y công ty.',
            'Ghi chú ngay tình trạng khách kể trước khi chuyển, bác sĩ khỏi hỏi lại từ đầu.'),
          nguon=['[Bài N4]'], kieu='den-do'),
    ], cau=[
        T(3, 'Gọi hai lần liền khách không nghe. Ghi thế nào?', 'knm x 2', 'Gọi 2 lần rồi', 'knm, chiều gọi lại', 'Khách bận', gt='"knm x 2" được xếp đúng loại không nghe máy.'),
        T(3, 'Vì sao không ghi "knm, chiều gọi lại"?', 'Web sẽ hiểu là khách có nghe máy', 'Pancake không cho lưu ghi chú như vậy', 'Ghi chú quá dài', 'Khách đọc được', gt='Chỉ "knm" hoặc "knm x N" mới là không nghe máy.'),
        T(1, 'Trước khi gọi, xem mục Trao đổi để làm gì?', 'Biết lần trước nói gì, hẹn gì', 'Biết khách trả bao nhiêu tiền', 'Biết kho còn hàng không', 'Biết đơn vị vận chuyển', gt='Khách khó chịu nhất là bị hỏi lại từ đầu.'),
        T(4, 'Khách kể đàn heo chết 5 con từ hôm qua. Bạn làm gì?', 'Ghi chú tình trạng rồi chuyển bác sĩ thú y', 'Tư vấn khách tăng liều lên gấp đôi trong 3 ngày', 'Bán thêm thuốc bổ cho đàn còn lại', 'Hẹn khách tuần sau gọi lại xem sao', gt='Chết nhiều là đèn đỏ, phải chuyển bác sĩ.'),
        D(2, 'Hỏi khách "còn khoảng bao nhiêu" giúp biết ngày khách hết hàng.', True, 'Từ đó đặt lịch gọi nhắc trước khi hết.'),
        G(2, 'Ghép câu hỏi với điều cần ghi.', [('Đàn dạo này thế nào', 'Tình trạng đàn'), ('Anh pha thế nào', 'Đúng liều hay chưa'), ('Còn khoảng bao nhiêu', 'Ngày dự kiến hết')], 'Hỏi câu nào ghi câu đó, khỏi quên.'),
    ]),

    dict(ma='PC03', ten='CSKH: lên đơn mua lại', phut=6, bo_phan='cskh', anh=DON_MAN, slide=[
        S('Tạo đơn từ hồ sơ khách',
          B('Bốn bước', ['Bước', 'Làm gì'], [
              ['1', 'Mở hồ sơ khách, bấm "Tạo đơn". Tên, số điện thoại điền sẵn.'],
              ['2', 'Chọn sản phẩm. Xem đơn cũ để biết khách hay mua gì.'],
              ['3', 'Đọc lại địa chỉ cho khách nghe, sửa nếu đổi.'],
              ['4', 'Kiểm tên nhân viên phụ trách là mình, rồi lưu ở Chờ xác nhận.']]),
          nguon=[POS, WEB]),
        S('Dễ sai ở đơn mua lại',
          B('Để ý', ['Dễ sai', 'Hậu quả', 'Cách tránh'], [
              ['Địa chỉ cũ, khách đã chuyển trại', 'Hàng giao nhầm, đơn hoàn', 'Luôn đọc lại địa chỉ'],
              ['Áp chương trình của khách mới', 'Sai giá, phải sửa đơn', 'Dùng bảng chương trình CSKH ở Ngày 3'],
              ['Người phụ trách vẫn là Sale cũ', 'Doanh số không về mình', 'Kiểm ô nhân viên trước khi lưu'],
              ['Khách còn đơn chưa giao', 'Trùng đơn', 'Xem lịch sử mua hàng trước']]),
          nguon=[WEB, CTY], duyet=True),
        S('Gợi ý mua thêm đúng lúc',
          N('Gợi ý mua thêm đúng lúc',
            'Chỉ gợi ý sau khi đã hỏi thăm đàn và khách hài lòng.',
            'Gợi ý theo tình trạng: vừa dùng kháng sinh xong thì nói về men tiêu hoá, bổ gan. Xem bài sản phẩm liên quan ở Ngày 1.',
            'Khách đang phàn nàn thì xử lý xong đã, không chào thêm.'),
          nguon=[CTY], duyet=True),
    ], cau=[
        T(1, 'Cách lên đơn nhanh nhất cho khách cũ?', 'Mở hồ sơ khách, bấm Tạo đơn', 'Tạo khách mới rồi lên đơn như thường', 'Sửa lại đơn cũ', 'Chép đơn vào ghi chú', gt='Tạo đơn từ hồ sơ thì thông tin khách điền sẵn.', rieng='Trên Pancake POS, cách nhanh nhất để lên đơn cho khách cũ là gì?'),
        T(2, 'Lên đơn mua lại mà ô nhân viên vẫn là Sale cũ thì sao?', 'Doanh số không tính cho bạn', 'Pancake tự chia đều cho hai người', 'Khách bị tính hai lần tiền', 'Kho không xuất hàng', gt='Đơn tính theo nhân viên phụ trách.'),
        D(2, 'Khách cũ thì địa chỉ có sẵn, không cần đọc lại.', False, 'Khách có thể đã chuyển trại. Đọc lại mất 10 giây, đơn hoàn mất cả tuần.'),
        T(3, 'Khách đang phàn nàn thuốc chưa hiệu quả. Có nên gợi ý mua thêm?', 'Không, xử lý phàn nàn trước', 'Có, giới thiệu loại khác cho khách thử', 'Có, giảm giá cho khách', 'Không, và cúp máy nhanh', gt='Bán thêm lúc khách đang bực là mất khách.'),
        T(2, 'Khách mua lại hỏi giá ưu đãi. Áp chương trình nào?', 'Bảng chương trình CSKH ở Ngày 3', 'Chương trình dành cho khách mới ở Ngày 3', 'Tự giảm cho khách quen', 'Giá của lần mua trước', gt='CSKH có bảng chương trình riêng.'),
        T(2, 'Trước khi tạo đơn mới cho khách cũ, xem gì để tránh trùng?', 'Khách còn đơn chưa giao không', 'Khách có bao nhiêu thẻ', 'Khách nhắn mấy tin', 'Khách dùng trang nào', gt='Còn đơn đang đi thì hỏi khách trước khi lên thêm.'),
    ]),

    dict(ma='PC04', ten='CSKH: khách phàn nàn, hàng lỗi, đổi trả', phut=7, bo_phan='cskh', anh=TT_MAN, slide=[
        S('Nghe hết rồi mới trả lời',
          B('Bốn bước', ['Bước', 'Làm gì'], [
              ['1', 'Để khách nói hết, không ngắt lời, không cãi.'],
              ['2', 'Nhắc lại điều khách nói bằng một câu để khách biết mình đã hiểu.'],
              ['3', 'Hỏi thêm: dùng liều nào, mấy ngày, pha ra sao, hiện đàn thế nào.'],
              ['4', 'Nói rõ việc tiếp theo và giờ gọi lại. Ghi chú ngay.']]),
          nguon=[CTY], duyet=True),
        S('Khách nói gì, chuyển cho ai',
          B('Phân loại', ['Khách nói', 'Kiểm gì', 'Chuyển'], [
              ['"Dùng không đỡ"', 'Liều, số ngày, cách pha', 'Dùng đúng liều 3 ngày vẫn không đỡ: bác sĩ thú y'],
              ['"Hàng rách, chảy, thiếu"', 'Xin ảnh hàng và ảnh phiếu giao', 'Vận đơn, làm đơn đổi'],
              ['"Mãi chưa thấy hàng"', 'Trạng thái đơn, mã vận đơn', 'Vận đơn'],
              ['"Muốn trả lại"', 'Hàng còn nguyên không, lý do', 'Quản lý duyệt rồi làm đơn trả']]),
          nguon=[CTY], duyet=True),
        S('Làm đơn đổi trên Pancake',
          B('Các bước', ['Bước', 'Làm gì'], [
              ['1', 'Đơn hàng → mở đơn gốc → "Đổi hàng".'],
              ['2', 'Tìm sản phẩm gửi lại cho khách ở mục "Đổi hàng".'],
              ['3', 'Xem phần chênh lệch: khách trả thêm hay công ty hoàn lại.'],
              ['4', 'Ghi lý do đổi. Theo dõi ở Đơn hàng → Đang đổi.']]),
          nguon=[POS]),
        S('Không được nói',
          N('Không được nói',
            '"Chắc anh dùng sai rồi" khi chưa hỏi đủ.',
            '"Bên em đền gấp đôi" hoặc hứa điều chưa được duyệt.',
            '"Tăng liều lên là khỏi". Đổi liều là việc của bác sĩ thú y.',
            '"Cam kết khỏi 100%".'),
          nguon=['[Bài N4]', CTY], kieu='den-do'),
    ], cau=[
        T(2, 'Khách nói "dùng không đỡ". Hỏi gì trước?', 'Dùng liều nào, mấy ngày, pha thế nào', 'Có muốn đổi sang sản phẩm khác không', 'Mua ở đâu, giá bao nhiêu', 'Có muốn trả hàng không', gt='Phần nhiều do pha sai hoặc chưa đủ ngày.'),
        T(2, 'Khách dùng đúng liều 3 ngày vẫn không đỡ. Chuyển ai?', 'Bác sĩ thú y', 'Vận đơn', 'Marketing', 'Bên vận chuyển', gt='Đây là đèn đỏ của bài N4.'),
        T(2, 'Khách báo gói hàng bị rách. Xin gì trước khi làm đơn đổi?', 'Ảnh hàng và ảnh phiếu giao', 'Số tài khoản của khách', 'Địa chỉ Facebook', 'Căn cước của khách', gt='Có ảnh thì Vận đơn làm việc được với bên giao hàng.'),
        D(4, 'Khách nói chưa khỏi thì bảo khách tăng liều lên cho nhanh.', False, 'Đổi liều là việc của bác sĩ thú y.'),
        T(3, 'Theo dõi các đơn đang đổi ở đâu?', 'Đơn hàng → Đang đổi', 'Đơn hàng → Hẹn gọi', 'Đơn hàng → Danh sách trả hàng', 'Khách hàng → Thẻ khách hàng', gt='Đơn đổi nằm ở Đang đổi.', rieng='Trên Pancake POS, theo dõi các đơn đang đổi hàng ở đâu?'),
        T(1, 'Khách đang bực, nói liên tục. Bạn làm gì?', 'Để khách nói hết rồi nhắc lại điều đã hiểu', 'Giải thích ngay từng ý cho khách thấy công ty đúng', 'Xin phép gọi lại sau', 'Chuyển máy cho đồng nghiệp', gt='Khách thấy được lắng nghe mới chịu nghe mình.'),
        G(2, 'Ghép lời khách với nơi chuyển.', [('Hàng rách', 'Vận đơn'), ('Đúng liều 3 ngày không đỡ', 'Bác sĩ thú y'), ('Muốn trả lại hàng', 'Quản lý')], 'Chuyển đúng người thì khách không phải kể lại nhiều lần.'),
    ]),
]
