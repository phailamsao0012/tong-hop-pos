#!/usr/bin/env python3
"""Slide "Khách nói, nghĩa là": mỗi câu khách nói có nghĩa gì và hỏi lại câu nào. Chạy: python3 slide/kiem/khach-noi.py [--kiem]

Câu khách nói lấy từ sheet. Hai cột sau rút từ triệu chứng, lứa tuổi và phần "Dễ nhầm với" của chính bài đó, chờ bác sĩ thú y duyệt.
"""
import json, sys
from pathlib import Path

DU_LIEU = Path(__file__).resolve().parents[1] / 'du-lieu'
COT = ['Khách nói', 'Nghĩa là', 'Hỏi lại ngay']
NOI_DUNG = {
    'L02': [
        ['"Heo đi phân lỏng, nước, sủi bọt, đít đỏ"', 'Tiêu chảy nặng, đang mất nước', 'Heo bao nhiêu ngày tuổi, mấy con trong ổ bị?'],
        ['"Heo 8–10 kg đi ngoài phân xanh, xám, vàng"', 'Tiêu chảy sau tách mẹ, hay gặp ngày 3–10', 'Tách mẹ hôm nào, có vừa đổi cám không?'],
        ['Phân bết quanh hậu môn, nền chuồng loang nước', 'Đi ngoài nhiều lần, mất nước nhanh', 'Mắt có trũng, da véo lên có chậm xẹp không?'],
    ],
    'L03': [
        ['"Heo mắt sưng"', 'Phù mí mắt, dấu hiệu sớm của sưng phù đầu', 'Tách mẹ mấy tuần rồi, nặng khoảng bao nhiêu kg?'],
        ['"Mặt sưng nổi u, lưng xù lông"', 'Phù lan ra mặt, trán, gốc tai', 'Heo có sốt không, tiếng kêu có khàn không?'],
        ['"Heo con đi ngoài, sưng mắt, phù nề"', 'E. coli trong ruột sinh độc tố gây phù', 'Mấy hôm trước có con nào tiêu chảy không?'],
        ['Con đẹp nhất đàn tự nhiên lăn ra chết', 'Rất hay gặp ở bệnh này: con ăn khoẻ bị trước', 'Con còn lại có đi loạng choạng không?'],
    ],
    'L04': [
        ['"Tiêu chảy thương hàn"', 'Khách tự gọi tên bệnh, chưa chắc đúng', 'Phân màu gì, có thối khắm hay lẫn nhầy không?'],
        ['Heo sốt, bỏ ăn, tai tím', 'Vi khuẩn đã vào máu. Tai tím còn gặp ở dịch tả, tai xanh', 'Sốt bao nhiêu độ, chết mấy con, từ hôm nào?'],
        ['Phân vàng thối kéo dài', 'Thể ruột, lúc đỡ lúc nặng', 'Bị bao lâu rồi, đã dùng thuốc gì?'],
    ],
    'L05': [
        ['"Ho, xổ mũi, trộn thuốc 3 ngày chưa cải thiện"', 'Bệnh lây chậm, đỡ cũng chậm. Phải dùng đủ số ngày trên nhãn', 'Đã dùng thuốc gì, pha thế nào, cả đàn có ăn đều không?'],
        ['"Heo thở giật bụng + ho"', 'Phổi tổn thương nhiều, heo phải dùng bụng để thở', 'Thở như vậy mấy hôm rồi, có con nào ngồi thở như chó không?'],
        ['"Ho khò khè"', 'Có đờm, thường đã ghép vi khuẩn khác', 'Mũi chảy nước trong hay đục, có sốt không?'],
        ['"Heo teo lườn mà ăn khoẻ"', 'Bệnh kéo dài, ăn vào không lớn. Cũng có thể do giun', 'Đàn có ho không, tẩy giun lần cuối khi nào?'],
    ],
    'L06': [
        ['"Heo bị viêm phổi dính sườn"', 'Tên khách hay gọi bệnh này. Chỉ thấy phổi dính khi mổ', 'Khách đã mổ con nào chưa, có ảnh phổi không?'],
        ['Heo đang khoẻ tự nhiên chết, mũi có bọt hồng', 'Thể rất nhanh, phổi chảy máu', 'Chết mấy con, có vừa chuyển chuồng hay ghép đàn không?'],
    ],
    'L08': [
        ['"Heo co giật, bơi chèo"', 'Viêm màng não. Phải cứu trong vài giờ đầu', 'Có sốt không, co giật từ lúc nào?'],
        ['"Đi nghiêng đầu"', 'Tổn thương thần kinh', 'Mí mắt có sưng phù không? Có thì nghĩ tới sưng phù đầu (L03)'],
        ['Sưng khớp, què', 'Vi khuẩn đã vào khớp', 'Khớp có nóng, có đau khi chạm vào không?'],
        ['Con đẹp chết đột ngột', 'Nhiễm trùng máu, cũng gặp ở sưng phù đầu', 'Heo mấy tuần tuổi, tai và bụng có tím không?'],
    ],
    'L09': [
        ['"Heo sưng khớp chân và tiêu chảy"', 'Có thể hai bệnh cùng lúc', 'Heo mấy tuần tuổi, bao nhiêu con bị, có sốt không?'],
        ['"Heo 50–60 kg bỏ ăn, nổi ban, đau khớp chân, táo"', 'Nổi ban kèm đau khớp ở lứa này: nghĩ tới đóng dấu (L15)', 'Ban hình gì, sờ có gờ không? Xin ảnh da'],
        ['"Khó thở, thở giật bụng, viêm khớp"', 'Viêm nhiều nơi cùng lúc, có thể là Glässer', 'Sốt bao nhiêu độ, bụng có trướng không?'],
    ],
    'L10': [
        ['"Nái sảy thai, đẻ non hàng loạt"', 'Dấu hiệu rất nghi tai xanh. Báo bác sĩ ngay', 'Mấy nái bị, chửa tháng thứ mấy, đã tiêm vắc xin gì?'],
        ['"Heo sốt, tai đỏ rồi tím, bỏ ăn"', 'Tai tím gặp ở nhiều bệnh nặng, gồm cả dịch tả Châu Phi', 'Chết mấy con, những lứa nào bị?'],
        ['"Heo con sinh ra yếu, chết nhiều"', 'Có thể nhiễm từ trong bụng mẹ', 'Heo mẹ có sốt, bỏ ăn trước khi đẻ không?'],
    ],
    'L11': [
        ['"Heo nổi ban đỏ toàn thân", "phát ban đỏ"', 'Có thể là thể viêm da. Phải loại đóng dấu và muỗi đốt', 'Ban tròn hay vuông, có sốt không, vừa phun thuốc muỗi không?'],
        ['"Heo còi cọc, hẹp đẹt, ăn ít, dần chết"', 'Thể còi cọc, sức đề kháng giảm', 'Mấy con trong ô tụt hẳn so với đàn, mấy tuần tuổi?'],
        ['"Heo nhà bị sai cô"', 'Tiếng khách hay gọi circo', 'Ai chẩn đoán, đã xét nghiệm hay tiêm vắc xin circo chưa?'],
    ],
    'L12': [
        ['"Khu vực xuất hiện dịch tả Châu Phi, một số đàn sốt, tai đỏ, bỏ ăn xong chết"', 'Coi như ca nghi dịch. Không bán thuốc chữa, chuyển bác sĩ ngay', 'Cách ổ dịch bao xa, chết mấy con, có ai vừa ra vào trại không?'],
        ['"Heo bỏ ăn, nước đái vàng, dùng thuốc 3 hôm chưa ổn"', 'Chưa đủ để kết luận. Cũng gặp ở Mycos (L01)', 'Sốt bao nhiêu độ, da có đỏ tím hay chấm xuất huyết không?'],
    ],
    'L14': [
        ['"Móng lở loét ra, bỏ ăn"', 'Nghi lở mồm long móng. Bệnh phải báo thú y', 'Mõm, lưỡi có mụn nước hay chảy dãi không?'],
        ['"Lở loét, nứt móng, không đi lại được, sốt cao"', 'Thể nặng, có thể sút móng', 'Bao nhiêu con bị, nhà có trâu bò dê không? Xin ảnh móng và mõm'],
    ],
    'L15': [
        ['Nái chửa 1 tháng nổi ban đen ở mông, ăn uống bình thường', 'Nóng sốt phát ban hoặc ghẻ', 'Heo có gãi không, ban nổi từ hôm nào? Xin ảnh da'],
        ['Heo bỏ ăn + nổi mẩn đỏ', 'Có thể do vừa phun thuốc muỗi. Nếu có phun thì không tiêm', 'Mới đây có phun thuốc muỗi không?'],
        ['Mẩn đỏ sau khi bị muỗi đốt hoặc phun thuốc muỗi', 'Viêm da. Bôi thuốc đỏ lên da', 'Heo còn ăn không, có sốt không?'],
        ['Lợn bị đậu, nổi hạt mẩn đỏ', 'Bôi thuốc mỡ 3 ngày liên tục, sau đó bổ sung kẽm, vitamin A', 'Hạt có đóng vảy không, bao nhiêu con bị?'],
        ['Heo teo lườn mà ăn khoẻ', 'Có thể do giun', 'Đã tẩy giun chưa, lần cuối khi nào?'],
    ],
    'L16': [
        ['"Heo mẹ vừa đẻ xong tự nhiên bỏ ăn"', 'Nghi viêm vú, viêm tử cung. Phải đo nhiệt độ', 'Đẻ được mấy giờ rồi, sốt bao nhiêu độ, nhau ra hết chưa?'],
        ['"Không tiết được sữa, đã tiêm thuốc tắc sữa"', 'Mất sữa do viêm thì chỉ thuốc xuống sữa là không đủ', 'Bầu vú có cứng, nóng không, âm hộ có dịch hôi không?'],
    ],
    'G01': [
        ['"Gà khẹc khẹc, đi ngoài, xù lông"', 'Hen, có thể đã ghép E. coli', 'Gà mấy tuần tuổi, phân màu gì?'],
        ['"Đêm nghe gà khẹc, vảy mỏ"', 'Dấu hiệu rõ nhất của hen: đêm yên mới nghe thấy', 'Khẹc mấy hôm rồi, khoảng bao nhiêu phần đàn?'],
        ['"Gà chảy nước mắt, sổ mũi"', 'Viêm đường hô hấp trên', 'Mặt có sưng không, nước mũi có mùi hôi không?'],
    ],
    'G02': [
        ['"Gà khẹc khẹc, đi ngoài, xù lông"', 'Hen kèm tiêu chảy: đã ghép E. coli', 'Phân xanh hay trắng, gà có sốt không?'],
        ['"Hen mãi không dứt, ngày nào cũng chết vài con"', 'Hen đơn ít chết. Chết đều mỗi ngày là hen ghép', 'Đã dùng thuốc gì, mấy ngày, mỗi ngày chết mấy con?'],
    ],
    'G03': [
        ['"Gà đi ỉa"', 'Quá chung, chưa đoán được bệnh', 'Phân màu gì, có máu không, gà mấy tuần tuổi?'],
        ['"Phân xanh phân trắng, gà ủ rũ chết lai rai"', 'Nghi E. coli. Cũng gặp ở thương hàn, Newcastle', 'Gà có khẹc trước đó không, đã làm vắc xin gì?'],
    ],
    'G04': [
        ['"Gà rướn cổ lên ngáp, đớp không khí"', 'Phế quản bị bã đậu bít, gà đang ngạt', 'Ngáp từ hôm nào, có con nào ho ra máu không?'],
        ['"Đang khoẻ lăn ra chết, con to đẹp chết trước"', 'Chết vì ngạt, diễn biến nhanh', 'Mổ có thấy bã đậu trong phổi không? Xin ảnh'],
    ],
    'G05': [
        ['"Gà sưng mặt, sưng mắt, mắt nhắm tịt"', 'Xoang mặt bị viêm, thường một bên trước', 'Sưng một bên hay hai bên, lây có nhanh không?'],
        ['"Mũi chảy nước hôi"', 'Mùi hôi là điểm giúp tách khỏi hen thường', 'Gà mấy tuần tuổi, gà đẻ có giảm trứng không?'],
    ],
    'G06': [
        ['"Tối còn ăn, sáng ra chết, con béo chết trước"', 'Thể rất nhanh. Cũng gặp ở Newcastle, cúm và ngộ độc', 'Chết mấy con một đêm, có đổi cám hay phun thuốc gì không?'],
        ['"Mào tím, chảy nhớt mồm"', 'Gà thiếu ôxy, bệnh nặng', 'Đã làm vắc xin Newcastle, cúm chưa?'],
    ],
    'G07': [
        ['"Gà con mới về ỉa phân trắng"', 'Nghi bạch lỵ, có thể nhiễm từ trứng', 'Gà mấy ngày tuổi, mua ở lò nào, chết mấy con?'],
        ['"Bết đít, chết dần"', 'Phân khô bít hậu môn, gà không đi ngoài được', 'Nhiệt úm bao nhiêu, gà có tụm đống dưới đèn không?'],
    ],
    'G08': [
        ['"Phân sáp"', 'Nghi cầu trùng ruột non', 'Gà mấy tuần tuổi, độn chuồng có ẩm không?'],
        ['"Phân lẫn máu"', 'Nghi cầu trùng manh tràng, chết nhanh', 'Máu tươi hay sẫm, chết mấy con? Xin ảnh phân'],
        ['"Gà xù lông, mào nhợt, đứng ủ một chỗ"', 'Mất máu', 'Phân có máu hay sáp không, đã phòng cầu trùng chưa?'],
    ],
    'G09': [
        ['"Gà bị khô chân, ho, teo lườn"', 'Thiếu máu kéo dài', 'Mào có nhợt không, gà thả vườn hay nuôi nhốt?'],
        ['"Cho uống thuốc bên mình 5 ngày nhưng chưa khỏi"', 'Có thể chưa đúng thuốc hoặc chưa hết côn trùng đốt', 'Đã dùng thuốc nào, liều bao nhiêu, quanh chuồng có nhiều muỗi, dĩn không?'],
    ],
    'G10': [
        ['"Gà ỉa phân vàng như lưu huỳnh"', 'Dấu hiệu rất gợi ý đầu đen', 'Gà mấy tháng, thả vườn bao lâu trên nền đất này?'],
        ['"Da đầu, mào thâm đen, rúc đầu vào cánh"', 'Gà sốt cao mà rét. Không phải con nào cũng đen đầu', 'Có chết nhiều về đêm không, tẩy giun kim khi nào?'],
    ],
    'G11': [
        ['"Gà đang đẹp tự nhiên xù lông, ỉa phân trắng loãng"', 'Phát rất nhanh ở gà 3–6 tuần', 'Gà mấy tuần, đã làm vắc xin Gumboro mấy lần?'],
        ['"Chết ồ ạt 3–4 ngày rồi ngớt"', 'Kiểu chết đặc trưng của Gumboro', 'Hôm nay là ngày thứ mấy, mỗi ngày chết mấy con?'],
    ],
    'G12': [
        ['"Gà rù, ỉa phân xanh, nghẹo cổ"', 'Nghi Newcastle. Nghẹo cổ là di chứng thần kinh', 'Đã làm vắc xin gì, lần cuối khi nào, dốc ngược có chảy nước chua không?'],
        ['"Chết hàng loạt, mào tím, đầu sưng"', 'Coi như ca nghi cúm gia cầm. Chuyển bác sĩ ngay', 'Chết bao nhiêu trên tổng đàn, trong mấy ngày? Dặn không mổ, không bán chạy'],
    ],
}


def main():
    ghi = '--kiem' not in sys.argv
    so = 0
    for ma, dong in NOI_DUNG.items():
        tep = DU_LIEU / f'{ma}.json'
        bai = json.loads(tep.read_text())
        slide = [s for s in bai['slide'] if s['kieu'] == 'khach-noi']
        assert len(slide) == 1, ma
        assert all(len(r) == 3 and all(o.strip() for o in r) for r in dong), ma
        assert not any('—' in o for r in dong for o in r), ma
        slide = slide[0]
        khoi = next(k for k in slide['khoi'] if k['kieu'] in ('dau-hieu-theo-vung', 'bang-noi-dung'))
        moi = {'kieu': 'bang-noi-dung', 'tieu_de': 'Khách nói', 'cot': COT, 'dong': dong, 'goc': khoi.get('goc'), 'nguon': khoi.get('nguon', [])}
        if ghi:
            slide['khoi'] = [moi]
            slide['cho_duyet'] = True
            tep.write_text(json.dumps(bai, ensure_ascii=False, indent=2) + '\n')
        else:
            assert slide['khoi'][0]['dong'] == dong, ma + ' chưa cập nhật'
        so += len(dong)
    print(f'PASS · {len(NOI_DUNG)} bài, {so} câu khách nói, câu nào cũng có nghĩa và câu hỏi lại')


main()
