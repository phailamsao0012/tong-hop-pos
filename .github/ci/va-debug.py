# CHỈ CÓ TRÊN NHÁNH THỬ claude/ios-29-ci*. Chạy trong máy thử của GitHub trước khi build bản Debug.
# Xcode 26.3 không kiểm nổi kiểu một biểu thức trong DecodeSelfTest.swift (tệp tự kiểm, chỉ có ở bản Debug).
# Viết lại đúng biểu thức đó với kiểu ghi rõ, nghĩa không đổi. Không khớp nguyên văn thì để yên.
import sys
p = 'ios/Megatech/Megatech/DecodeSelfTest.swift'
t = open(p, encoding='utf-8').read()
a = '''            let allDen = (cards + team).compactMap(\\.baoCao).flatMap { b in
                b.muc.flatMap { m in (m.o ?? []).compactMap(\\.den) + (m.dong ?? []).compactMap(\\.den) } + (b.nut ?? []).map(\\.den)
            }
'''
b = '''            let allDen: [String] = (cards + team).compactMap(\\.baoCao).flatMap { b -> [String] in
                let trongMuc: [String] = b.muc.flatMap { m -> [String] in
                    let o: [String] = (m.o ?? []).compactMap(\\.den)
                    let dong: [String] = (m.dong ?? []).compactMap(\\.den)
                    return o + dong
                }
                let nut: [String] = (b.nut ?? []).map(\\.den)
                return trongMuc + nut
            }
'''
if t.count(a) == 1:
    open(p, 'w', encoding='utf-8').write(t.replace(a, b))
    print('đã vá DecodeSelfTest.swift')
else:
    print('không khớp nguyên văn, để yên')
