#!/usr/bin/env python3
"""Gỡ ghi chú nội bộ khỏi bài học viên đọc ("chờ sếp chốt", "dòng 38 tab Bệnh"…) và gom vào slide/CHO-SEP-CHOT.md.

Chạy: python3 slide/kiem/bo-ghi-chu-noi-bo.py [--kiem]. Chạy lại nhiều lần không đổi gì thêm.
"""
import json, re, sys
from pathlib import Path

GOC = Path(__file__).resolve().parents[1]
DU_LIEU = GOC / 'du-lieu'
BO = None
# mã bài: [(đầu câu cũ, câu mới hoặc BO)]
SUA = {
    'N1': [('Xin ảnh hoặc video phân', 'Xin ảnh hoặc video phân, dáng thở, da. Câu mẫu: "gửi video em xem em mới đoán được bệnh".')],
    'N2': [('để chống vi khuẩn kế phát nhân lúc', 'Để chống vi khuẩn kế phát nhân lúc con vật yếu. Đây là quyết định của bác sĩ thú y. Bệnh virus ở lợn không có thuốc chữa, chỉ có vắc xin, sát trùng thường xuyên và nâng cao đề kháng.'),
           ('khi con vật có biểu hiện ra ngoài', 'Khi con vật có biểu hiện ra ngoài như ho, tiêu chảy, sốt, biếng ăn thì mầm bệnh đã ủ bên trong từ trước, sức đề kháng đã yếu nên thuốc không thể tác động ngay sau 1–2 bữa. Cần dùng đủ số ngày ghi trên nhãn từng sản phẩm.')],
    'N3': [('kháng sinh dùng được cho lợn nái chửa', 'Nhãn các kháng sinh chưa ghi cách dùng cho nái chửa. Khách hỏi thuốc cho nái chửa thì chuyển bác sĩ thú y, nhất là 20 ngày trước đẻ.')],
    'N4': [('"Trường hợp này em cần bác sĩ', '"Trường hợp này em cần bác sĩ thú y bên em xem trực tiếp để tư vấn cho chuẩn. Anh chị gửi giúp em video con vật và ảnh phân, em chuyển bác sĩ gọi lại ngay."')],
    'G04': [('sheet chưa viết riêng cho ORT', 'Chưa có phác đồ riêng cho ORT. Đang dùng phác đồ hô hấp chung (Phác đồ B), bác sĩ thú y quyết định.')],
    'G05': [('APV, hội chứng sưng phù đầu do virus (lịch', 'APV, hội chứng sưng phù đầu do virus (có vắc xin lúc 16 ngày tuổi); CRD (G01); tụ huyết trùng thể mãn (G06, sưng tích); đậu gà thể ướt; thiếu vitamin A.'),
            ('sheet chưa viết riêng; Phác đồ B', 'Dùng Phác đồ B, ghi chung cho "viêm xoang, sổ mũi". Bác sĩ thú y quyết định.')],
    'G06': [('Phác đồ B (sheet xếp', 'Phác đồ B: tụ huyết trùng xếp vào nhóm hô hấp, dùng FLO-DOXY.')],
    'G07': [('sheet chưa viết riêng; quy trình úm', 'Chưa có phác đồ riêng. Quy trình úm có kháng sinh từ ngày 2 đến ngày 6; tiêu hoá chung xem Phác đồ A.')],
    'G08': [('Phác đồ A (sheet đặt cạnh', 'Phác đồ A dùng GENTADOX. Nhớ: GENTADOX là kháng sinh, chỉ chống vi khuẩn kế phát. Sản phẩm có nhãn ghi cầu trùng là MONOCOX. Khách hỏi thì chuyển bác sĩ thú y.'),
            ('chống vi khuẩn đường ruột kế phát, chờ', 'chống vi khuẩn đường ruột kế phát')],
    'G09': [('đầu đen (G10, sheet nhắc', 'Đầu đen (G10); Newcastle (phân xanh); cầu trùng (mào nhợt); thiếu dinh dưỡng.'),
            ('sheet yêu cầu sulfamonomethoxine', 'Bệnh này cần sulfamonomethoxine, công ty chưa có sản phẩm đúng hoạt chất đó. MONOCOX là sulfadimethoxine + trimethoprim, nhãn không ghi ký sinh trùng đường máu, nên không tự tư vấn thay. Chuyển bác sĩ thú y.')],
    'G12': [('sheet đặt Phác đồ A cạnh', 'Kháng sinh không diệt được virus. Phác đồ nếu có chỉ để chống vi khuẩn kế phát, do bác sĩ thú y quyết định. Nghi cúm gia cầm thì báo thú y địa phương, không điều trị.')],
    'K03': [('Tab Bệnh dòng 45 dạy hỏi', 'Câu phải hỏi: "tẩy giun chưa"'),
            ('Hướng dẫn trong sheet (có thuốc tiêm', 'Hướng dẫn của công ty (có thuốc tiêm, chuyển bác sĩ thú y tư vấn)')],
    'K04': [('Trong sheet', 'Hướng dẫn của công ty'),
            ('nhãn BENCID 100 ghi "diệt được', 'Không cam kết phun sát trùng là chặn được dịch, kể cả khi nhãn BENCID 100 ghi "diệt được tất cả các loài virus".'),
            ('Chờ sếp chốt', 'Phun bao lâu một lần'),
            ('số lần phun khi không có dịch', 'Không có dịch: nhãn ghi 5–7 ngày phun 1 lần. Khách muốn phun dày hơn thì hỏi bác sĩ thú y. Không phun sát trùng lên chỗ vừa rắc SUPER BIO-100, vì thuốc sát trùng diệt cả men.')],
    'L02': [('có nội dung "nhỏ cầu trùng vào mắt"', BO), ('Bio Nanoshield có trong tab Bệnh', BO)],
    'L03': [('nhiễm trùng tiêu hoá; dòng 13', 'nhiễm trùng tiêu hoá; trộn toàn đàn')],
    'L05': [('Điểm sheet tự lệch, chờ sếp chốt: dòng 9', BO), ('nhãn: viêm phổi trên gia súc; dòng 56', 'nhãn: viêm phổi trên gia súc')],
    'L06': [('dùng chung các dòng hô hấp 43, 44', 'Dùng chung phác đồ hô hấp ở bài L05, bác sĩ thú y quyết định. Không tự khuyên khách tăng liều hơn nhãn.')],
    'L07': [('tách con bệnh, giữ chuồng', 'Tách con bệnh, giữ chuồng khô thoáng, sát trùng; kháng sinh trộn theo nhãn cho đàn; điện giải, vitamin C chống stress; nhắc lịch vắc xin tụ huyết trùng.'),
            ('dùng chung các dòng hô hấp 43, 48', 'Dùng chung phác đồ hô hấp ở bài L05, bác sĩ thú y quyết định.')],
    'L08': [('Hai dòng 37 và 54 lệch nhau', 'Có thủ thuật cắt tĩnh mạch và phải chờ đúng khoảng giữa các mũi: chỉ bác sĩ thú y hướng dẫn, nhân viên không đọc lại cho khách làm.'),
            ('dòng 54: trưa cho uống', 'trưa cho uống'), ('dòng 54: sáng nào cũng', 'sáng nào cũng phun sát trùng')],
    'L09': [('"pha thuốc của mình đặc chút"', 'Pha đúng liều nhãn, không pha đặc hơn.'), ('T (trộn toàn đàn theo dòng', 'T (trộn toàn đàn)'),
            ('nhãn ghi nhiễm trùng do vi khuẩn nhạy cảm, có', 'nhãn ghi nhiễm trùng do vi khuẩn nhạy cảm, có Mycoplasma, Haemophilus ở GENTADOX MAX; nhãn không ghi riêng viêm khớp'),
            ('dòng 38: tối cho ăn', 'tối cho ăn men tỏi')],
    'L10': [('Nhắc tiêm phòng: nên tiêm', 'Nhắc tiêm phòng: nên tiêm phòng tai xanh, heo con từ 6 tuần tuổi trở lên.'), ('cho nái (sheet ghi', 'cho nái (sản phẩm chưa về)')],
    'L11': [('Sheet tự lệch, chờ sếp chốt: dòng 12', 'Không có thuốc trị khỏi circo. Phác đồ tiêm chỉ để chống bệnh kế phát.'),
            ('dòng 28: trộn Growth', 'trộn Growth hằng ngày cho heo còi'), ('dòng 28', 'trộn cùng Growth cho heo còi'), ('dòng 6, theo bác sĩ', 'theo bác sĩ')],
    'L12': [('Điều tra dịch khu vực', 'Hỏi tình hình dịch trong khu vực, chủ yếu là sát trùng.'),
            ('Nhãn BENCID 100 ghi "diệt được', 'Không được cam kết sát trùng là chặn được dịch, kể cả khi nhãn BENCID 100 ghi "diệt được tất cả các loài virus". Nhãn không nêu tên dịch tả lợn Châu Phi.')],
    'L13': [('tăng cường sát trùng chuồng trại, cách ly', 'Tăng cường sát trùng chuồng trại, cách ly heo lạ, tăng đề kháng để ngừa lây lan; nên tiêm vắc xin từ ban đầu. Nghi bệnh thì báo thú y địa phương.')],
    'L14': [('Tiêm phòng theo lịch (tab', 'Tiêm phòng theo lịch.')],
    'L15': [('Điểm chờ duyệt', 'Phác đồ của bác sĩ công ty'), ('Hai dòng 32 và 42', 'Ghẻ phải tiêm thuốc trị ghẻ. Số mũi và khoảng cách do bác sĩ thú y quyết định.'),
            ('Sheet chưa có sản phẩm trị ghẻ', 'Công ty chưa có sản phẩm trị ghẻ, diệt muỗi.'), ('dòng 3: điện giải', 'điện giải, vitamin C'),
            ('có kẽm, vitamin A (thành phần', 'có kẽm, vitamin A (theo nhãn)'), ('nhãn không ghi riêng đóng dấu', 'nhãn không ghi riêng đóng dấu')],
    'L16': [('Kháng sinh dùng cho nái chửa', 'Nái còn chửa thì chuyển bác sĩ thú y trước khi dùng kháng sinh, nhất là 20 ngày gần đẻ.'), ('nhãn: tăng tiết sữa, ngừa bại liệt', 'nhãn: tăng tiết sữa, ngừa bại liệt sau sinh, giảm hao mòn nái (sản phẩm chưa về)')],
    'SP01': [('tab SẢN PHẨM không ghi số ngày', BO)],
    'SP02': [('vì sao lợn ngưng 8 ngày', BO)],
    'SP03': [('ngưng thuốc 5 ngày thấp hơn', 'Không tư vấn cho gà đẻ lấy trứng bán. Khách hỏi thì chuyển bác sĩ thú y.')],
    'SP04': [('nhãn không ghi chống chỉ định', 'Nhãn không ghi liều theo kg thể trọng cho lợn, gia cầm. Khách hỏi liều theo cân nặng thì chuyển bác sĩ thú y.')],
    'SP06': [('"mỗi gói có chứa 100 mg"', 'Nhãn chưa ghi thời gian ngưng thuốc. Khách sắp bán thịt, trứng thì hỏi bác sĩ thú y trước khi dùng.')],
    'SP07': [('phác đồ gà dùng BOGARU cao hơn', 'Dùng đúng liều trên nhãn. Phác đồ nào ghi liều cao hơn nhãn thì phải do bác sĩ thú y quyết định.')],
    'SP08': [('tên trong sheet là DETOX POWER', 'Trên bao bì in tên DETOX POWDER. Khách gọi DETOX POWER hay DETOX POWDER đều là sản phẩm này.')],
    'SP09': [('Thông tin tạm có trong sheet', 'Thông tin tạm'), ('Liều: gia súc 1 g/5 kg', 'Liều: gia súc 1 g/5 kg thể trọng hoặc 2 g/1 lít nước; gia cầm 1 g/2–3 kg thể trọng hoặc 2 g/1 lít nước.'),
             ('sheet ghi "chưa chốt"', 'Sản phẩm chưa chốt. Chưa bán, chưa tư vấn cho khách.'), ('Bài học đầy đủ và câu hỏi', 'Bài học đầy đủ và câu hỏi sẽ có khi sản phẩm được chốt.')],
    'SP11': [('vitamin D3 26.000.000 IU/lít', 'Nhãn chưa ghi số ngày dùng: khách hỏi thì chuyển bác sĩ thú y. Nhãn không ghi có enzyme, nên không nói sản phẩm có enzyme.'),
             ('Trong tab Bệnh, sản phẩm này', 'Hay được gọi là "Growth", "Bionano"'),
             ('dòng 22 (tối cho uống)', 'Dùng cho: heo sau tiêu chảy, heo còi, teo lườn, giải độc gan thận sau kháng sinh, giúp ăn ngon, hấp thu tốt.')],
    'SP12': [('nhãn chỉ ghi liều cho heo', 'Nhãn chỉ ghi liều cho heo. Khách nuôi con khác hỏi liều thì chuyển bác sĩ thú y.')],
    'SP13': [('hai cách tính liều cho gia cầm', 'Nhãn có hai cách tính liều cho gia cầm: theo thể trọng và theo kg thức ăn. Chọn một cách, không cộng cả hai.')],
    'SP14': [('khối lượng tịnh 200 g hay 1 kg', 'Đây là bột pha uống, không phải thuốc tiêm.'), ('Trong tab Bệnh', 'Hay dùng khi'),
             ('dòng 7, 21 (nái)', 'Nái cần bồi bổ, nắng nóng chán ăn, heo liên cầu (trưa cho uống), heo suyễn.')],
    'SP15': [('hàm lượng Ca 500–2.000', 'Đây là phần bổ sung thêm, không thay được canxi, phốt pho trong cám. Không nói với khách là đủ canxi cho cả đàn.')],
    'SP16': [('Thẻ nhãn (theo sheet)', 'Thẻ nhãn'), ('sheet ghi "chưa về sản phẩm"', 'Sản phẩm chưa về. Học để biết, chưa chào bán cho tới khi có hàng.')],
    'SP17': [('men là vi khuẩn sống', 'Men là vi khuẩn sống, kháng sinh có thể diệt một phần, nên cho cách bữa: trưa men, tối kháng sinh. Không pha nước nóng.'),
             ('nhãn ghi thành phần là 3 nhóm', 'Nhãn không ghi có tỏi. Khách hỏi thành phần thì đọc đúng nhãn: 3 nhóm men và glucose.'),
             ('Trong tab Bệnh gọi là "men tỏi"', 'Hay được gọi là "men tỏi", "cao men tỏi", "men cao tỏi"'),
             ('dòng 13, 22 (trưa trộn)', 'Dùng khi tiêu chảy, heo còi, viêm khớp, suyễn và cho gà. Trưa trộn, hoặc tối cho ăn.')],
    'SP18': [('BENCID 100 và Bio-Nano Clean là một', 'BENCID 100 và Bio-Nano Clean là một sản phẩm. Không nhắc lại câu "diệt được tất cả các loài virus, vi khuẩn" với khách.'),
             ('Mẹo từ tab Bệnh', 'Mẹo khi phun')],
}
DOI_TEN = {'Chờ sếp chốt': 'Lưu ý khi tư vấn'}
CAU_HOI = [(r'Theo lịch của sheet', 'Theo lịch của công ty'), (r'theo lịch chăm gà của sheet', 'theo lịch chăm gà của công ty'), (r'Theo lịch chăm gà của sheet', 'Theo lịch chăm gà của công ty'),
           (r'Theo tab PHÁC ĐỒ GÀ', 'Theo phác đồ gà của công ty'), (r'Tab PHÁC ĐỒ GÀ có', 'Công ty có'), (r'Theo tab Bệnh(?: dòng \d+)?', 'Theo hướng dẫn của công ty'), (r'theo tab Bệnh', 'theo tài liệu nội bộ'),
           (r'Tình huống tab Bệnh có dùng', 'Tình huống nào có dùng'), (r'Sheet xếp', 'Công ty xếp'), (r'Theo sheet', 'Theo hướng dẫn của công ty'), (r'theo sheet', 'theo hướng dẫn của công ty'), (r'sheet ghi chưa về', 'sản phẩm chưa về')]
# Ô bảng để trống thì ghi rõ vì sao trống.
O_TRONG = {'Vai trò': 'Không có', 'Cách dùng': 'Nhãn không ghi thêm', 'Tên quốc tế, tác nhân': 'Xem từng bài'}
CAN = re.compile(r'chờ sếp|tự lệch|plan\.md|danh-gia\.md|\bdòng \d+|\btab [A-ZĐB]|\bsheet\b|anh Vũ', re.I)


def tim(node, ham, khoa=None):
    if isinstance(node, dict):
        for k, v in list(node.items()):
            if k in ('nguon', 'nguon_bai', 'ghi_chu'): continue
            if isinstance(v, str): node[k] = ham(v)
            else: tim(v, ham, k)
    elif isinstance(node, list):
        for i, v in enumerate(node):
            if isinstance(v, str): node[i] = ham(v)
            else: tim(v, ham, khoa)
        node[:] = [x for x in node if x is not BO]


def main():
    kiem = '--kiem' in sys.argv
    danh_sach, con = [], []
    for tep in sorted(DU_LIEU.glob('*.json')):
        bai = json.loads(tep.read_text())
        if not isinstance(bai, dict) or 'slide' not in bai: continue
        ma = bai['ma']; dung = set(); cu_the = SUA.get(ma, [])
        def ham(chu):
            for i, (dau, moi) in enumerate(cu_the):
                if chu.startswith(dau) and chu != moi:
                    dung.add(i)
                    if re.search(r'chờ sếp|lệch|chưa ghi|không ghi|khác hoạt chất|plan\.md|danh-gia|bất thường|chưa có dòng|chưa viết riêng|liều|vì sao|hàm lượng|số lần phun|lúc ghi tên', chu, re.I) and len(chu) > 30 and ma != 'N4': danh_sach.append((ma, bai['ten'], chu))
                    return moi
            return DOI_TEN.get(chu, chu)
        tim(bai['slide'], ham)
        for s in bai['slide']:
            if 'khoi' in s: s['khoi'] = [k for k in s['khoi'] if not (k.get('kieu') == 'noi-dung' and k.get('dong') == [] and not k.get('lien_ket') and not k.get('anh'))]
        for s in bai['slide']:
            for k in s.get('khoi', []):
                for r in k.get('dong') or []:
                    if k.get('cot') and isinstance(r, list):
                        for i, o in enumerate(r):
                            if not str(o).strip(): r[i] = O_TRONG[k['cot'][i]]
        def cau(chu):
            for a, b in CAU_HOI: chu = re.sub(a, b, chu)
            return chu
        for c in bai.get('cau_hoi', []):
            for k in ('de', 'de_rieng', 'giai_thich'):
                if isinstance(c.get(k), str): c[k] = cau(c[k])
        def xem(chu):
            if CAN.search(chu): con.append(f'{ma}: {chu[:140]}')
            return chu
        tim(bai['slide'], xem); [xem(c[k]) for c in bai.get('cau_hoi', []) for k in ('de', 'de_rieng', 'giai_thich') if isinstance(c.get(k), str)]
        if not kiem: tep.write_text(json.dumps(bai, ensure_ascii=False, indent=2) + '\n')
    if not kiem and danh_sach:
        o = ['# Chỗ trong tài liệu cần sếp chốt', '', 'Các ghi chú này trước nằm trong bài, học viên cũng thấy. Nay gỡ khỏi bài, gom về đây. Trong lúc chờ, bài dặn học viên làm theo nhãn hoặc chuyển bác sĩ thú y.', '', '| Bài | Cần chốt |', '| --- | --- |']
        for ma, ten, chu in danh_sach:
            chu = re.sub(r'\s*\((?:đã nêu ở [^)]*|đã nằm trong[^)]*|anh Vũ[^)]*|plan\.md[^)]*)\)', '', chu)
            o.append(f'| {ma} {ten} | {chu.replace("|", "/")} |')
        (GOC / 'CHO-SEP-CHOT.md').write_text('\n'.join(o) + '\n')
    print('CÒN SÓT' if con else 'PASS · bài học không còn ghi chú nội bộ', len(danh_sach)); [print(' ', x) for x in con]
    sys.exit(bool(con))


main()
