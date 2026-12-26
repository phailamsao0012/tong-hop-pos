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

# Bản Xcode 26.3 của máy thử: `async let` trong MarketingView.load() làm bộ chạy Swift dừng app
# ("freed pointer was not the last allocation", swift_task_dealloc). Mã này có từ bản 28, Mac build bằng Xcode mới hơn không gặp.
# Chỉ trong máy thử: đổi hai lượt tải song song thành tải lần lượt để chạy thử được trang Marketing.
import io
mp = 'ios/Megatech/Megatech/MarketingView.swift'
ms = io.open(mp, encoding='utf-8').read()
a1 = '            async let tReq: API.Targets? = try? API.targets(month: kpiYM)\n'
a2 = ('            async let mPeopleReq: API.MktAnalytics? = needMonthPeople\n'
      '                ? (try? API.mktAnalytics(start: mStart, end: mEnd, posIds: ids, marketerId: nil, teamId: nil, product: nil))\n'
      '                : nil\n')
b1 = '            let loadedTargets = await tReq\n'
b2 = '            let loadedMonthPeople = await mPeopleReq\n'
if all(ms.count(x) == 1 for x in (a1, a2, b1, b2)):
    ms = ms.replace(a1, '').replace(a2, '')
    ms = ms.replace(b1, '            let loadedTargets: API.Targets? = try? await API.targets(month: kpiYM)\n')
    ms = ms.replace(b2, '            var loadedMonthPeople: API.MktAnalytics? = nil\n            if needMonthPeople { loadedMonthPeople = try? await API.mktAnalytics(start: mStart, end: mEnd, posIds: ids, marketerId: nil, teamId: nil, product: nil) }\n')
    io.open(mp, 'w', encoding='utf-8').write(ms)
    print('da va MarketingView.load (chi trong may thu)')
else:
    print('KHONG va duoc MarketingView.load: ma da doi')
