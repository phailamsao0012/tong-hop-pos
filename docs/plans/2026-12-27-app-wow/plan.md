# App iPhone bản 29: mở ra là thấy sống

Plan làm trong đêm 27/12/2026. Người làm: Tổ app iOS (trên Mac). Người viết plan và soát: Đầu não.

## 1. Mục tiêu

Anh Vũ muốn app khiến anh phải "wow", làm ngay trong đêm, 5h sáng dừng.

Bản 28 đã gọn, đúng số, đủ trang. Thứ còn thiếu là cảm giác sống và có tầng lớp lúc dùng: mở khoá xong màn đứng im, bấm thẻ thì trang trượt ngang như mọi app, cuộn xuống là mất số chính, biểu đồ chỉ để nhìn.

Bản 29 không thêm màn, không đổi con số. Bản 29 thêm 7 điểm nhấn về chuyển động và chiều sâu. Mỗi điểm nhấn kể một trạng thái thật:

| # | Điểm nhấn | Kể điều gì |
|---|---|---|
| 1 | Mở khoá: thẻ xanh vào trước, số chạy lên, các khối vào theo tầng | App vừa mở, số vừa về |
| 2 | Thẻ xanh sống: nền chuyển nhẹ rồi đứng yên, vệt sáng quét một lượt, số đổi thì lăn | Số vừa được cập nhật |
| 3 | Thẻ nở thành trang (iOS 18 trở lên) | Trang này mở ra từ thẻ nào, lùi là về đúng thẻ đó |
| 4 | Cuộn xuống thì số chính ghim lên đầu màn | Đang xem số gì, phạm vi nào, dù đã cuộn xa |
| 5 | Biểu đồ tự vẽ, kéo ngón tay xem số; bảng xếp hạng trượt khi đổi thứ tự | Số của từng điểm, ai lên ai xuống |
| 6 | Chuyển tab mượt, rung báo tải xong hoặc lỗi | Lệnh đã nhận, việc đã xong |
| 7 | Tờ "Có gì mới ở bản 29" | Anh và nhân sự biết có gì để thử |

Luật "ít mà chất" cho cả bản:
- Mỗi màn chỉ một khoảnh khắc chính (dưới 0,9 giây). Mọi hiệu ứng khác dưới 0,25 giây.
- Không hiệu ứng nào lặp mãi. Không hiệu ứng nào chạy khi app ở nền hoặc tab không được chọn.
- Bật "Giảm chuyển động" thì mọi thứ hiện thẳng, không khối nào vô hình.
- Một màu nhấn xanh. Không tia chớp, không nền đen, không hoạ tiết trên thẻ.

## 2. Không được đổi

- Con số, cách tính, tên nghiệp vụ, quyền xem, thứ tự khối, chữ trên màn (trừ chữ mới ghi trong plan này).
- Không cộng Sale với CSKH. Vận đơn không gọi là doanh thu, chốt hay bán hàng.
- Không thêm lượt gọi máy chủ, không đổi máy chủ, không lưu số xuống đĩa (giữ `urlCache = nil` và các bộ nhớ tạm hiện có).
- Không đổi `UIDesignRequiresCompatibility` trong Info.plist đêm nay.
- Không đổi kiểu nút (đã rung sẵn khi ấn), thanh dưới 7 mục, bộ lọc kiểu Khối, nền khắc chìm.
- Ẩn số tiền (`thp_hide_money`) phải ẩn cả ở chỗ mới.
- Không số thật, tên thật trong mã, ảnh, video. Ảnh và video chỉ quay bằng số ảo (`MEGATECH_DEMO=1`).
- `Fmt` là nơi duy nhất tạo chuỗi số. Không tạo formatter mới.

## 3. Hiện trạng (bản 28, commit 4258e215, thư mục `ios/Megatech/Megatech/`)

- Đã có, dùng tiếp: `Bar`, `.rolling`, `.reveal`, `Skeleton`, `FrameCap` (`Anim.swift`); nút rung khi ấn (`Nut.swift`); kéo ngón tay ở `LineChart` (`Kit.swift:850`), `CompareChart` (`StaffCompare.swift:425`), biểu đồ Marketing.
- Thẻ xanh: `TheXanhNen`, `TheXanhSo`, `TheXanhSoSanh`, `TheXanhChan`, `TheXanhChanSo`, `TheXanhDuong`, `TheBoPhan`, `OChucNang` (`TheXanh.swift`).
- Tổng quan: `HomeView` (`Home.swift:6`), `TheDoanhThuCongTy`, `LuoiChucNang`, `BonTheBoPhan`, `CanChuY` (`TongQuan23.swift`).
- Khung trang: `TabPage` (`Kit.swift:941`, đầu màn đứng yên bằng `safeAreaInset`), `DeptPage` (`Departments.swift:794`).
- Đường đi: `enum Route` và `appRoutes()` (`Shared.swift:516`, `:557`), mỗi tab một `NavigationStack`.
- Thanh dưới và khung tab: `RootTabs` (`Tabs.swift:143`): tab đã mở được giữ sẵn ở `opacity 0`; `MainTabBarView` (`MainTabBar.swift`).
- Khoá app: `AppLock` (`Security.swift:12`), màn che gỡ khi `lock.locked` thành false (`MegatechApp.swift`).
- Chưa có: chuyển trang kiểu nở, số chạy lên lần đầu, dải số ghim, biểu đồ tự vẽ, rung khi tải xong.

## 4. Thiết kế

### Bộ mã dùng chung

Tệp nháp: `docs/plans/2026-12-27-app-wow/ma/WowKit.swift` (Đầu não viết, chưa biên dịch). Tổ chép vào `ios/Megatech/Megatech/WowKit.swift`, biên dịch, sửa cho chạy. Gồm:

| Tên | Việc |
|---|---|
| `Nhip` | Nhịp chung: `nhanh`, `vua`, `soLanDau`, `so`, `buoc`, `toiDa` |
| `SoChay(so:khoa:dang:)` | Số chạy từ 0 lần đầu, đổi `khoa` chạy lại từ 0, cùng khoá thì chạy từ số cũ sang số mới |
| `.vaoTheoTang(i, khi:)` | Khối trồi lên và rõ dần theo thứ tự, một lần |
| `.nguonNo(ma, route)`, `.dichNo(route)`, `TramNo`, `\.noNamespace` | Thẻ nở thành trang |
| `SoGhim`, `.ghimKhiCuon(_)`, `DaiSoGhim`, `\.nguongGhim` | Dải số ghim |
| `.vetSangMotLuot(nhip)` | Vệt sáng quét một lượt |

### Nhánh A: mở khoá và thẻ xanh (`codex/ios-29-a-the-xanh`)

Tệp: `TheXanh.swift`, `TongQuan23.swift`, `Home.swift` (chỉ thân `HomeView`).

- A1. Số lớn chạy lên. `TheXanhSo` nhận thêm `so: Double?`, `khoa`, `dang`. Đủ ba thứ thì vẽ bằng `SoChay`, cùng phông và cách co chữ; thiếu thì như cũ. Nối cho Doanh thu công ty (`Fmt.shortMoney`) và thẻ xanh của Sale, CSKH, MKT, Vận đơn nếu chỗ gọi đang có sẵn số gốc. Đang ẩn tiền vẫn là chấm. VoiceOver đọc số cuối.
- A2. Số đổi thì lăn. Thêm `.rolling(giá trị)` cho số lớn và dòng phụ của `TheBoPhan`, các ô `TheXanhChanSo`, `TheXanhSoSanh`, chữ ở `TheXanhChan`. Lúc đang là khung xám thì không lăn.
- A3. Đường nhỏ ở góc thẻ (`TheXanhDuong`) vẽ dần từ trái sang phải trong 0,7 giây lần đầu có số. Chấm cuối hiện sau cùng.
- A4. Vệt sáng một lượt khi thẻ nhận số mới của cùng bộ lọc (kéo tải lại, tự tải lại). Không quét khi chỉ mở lại tab. Đặt trong nền thẻ, trước `clipShape`.
- A5. Nền thẻ chuyển nhẹ rồi đứng yên (iOS 18 trở lên): `MeshGradient` 3×3 dùng đúng ba màu xanh và vệt xanh lá hiện có; các điểm giữa trôi chậm trong 6 giây sau khi số về rồi dừng. iOS 17 giữ dải màu cũ. Ảnh thẻ lúc đứng yên phải gần trùng bản 28.
- A6. Nút mắt: số nhoè rồi thành chấm trong 0,2 giây, không nhảy.
- A7. Mở khoá. Các khối của Tổng quan gắn `vaoTheoTang(i, khi: !lock.locked)` theo thứ tự: thẻ xanh, thanh kỳ, bộ lọc và giờ cập nhật, lưới ô, bốn thẻ bộ phận, Cần chú ý, Chi tiết. Chỉ chạy lúc mở app từ đầu, không chạy lại khi đổi tab.

Xong khi: quay video mở app bằng số ảo thấy đủ A1, A3, A7 trong chưa tới 1 giây; kéo tải lại thấy A2, A4; bật Giảm chuyển động thì mọi thứ hiện thẳng.

### Nhánh B: thẻ nở thành trang (`codex/ios-29-b-no`)

Tệp: `Shared.swift` (`appRoutes`), các chỗ có `NavigationLink` dạng thẻ.

- `appRoutes()` thành `ViewModifier` có `@Namespace` riêng cho từng ngăn xếp, đặt `\.noNamespace` cho trang gốc và cho cả trang đích, gắn `.dichNo(r)` vào trang đích.
- Nguồn nở, mỗi nguồn một mã riêng: bốn thẻ bộ phận; tám ô hay dùng; số lớn Doanh thu công ty; hai ô ở chân thẻ xanh; bốn thẻ phân tích ở MKT; thẻ hồ sơ ở Khác.
- Dòng danh sách, đường dẫn, thông báo, thẻ báo cáo trong chat: đẩy trang như cũ.
- iOS 17: không đổi gì.

Phải thử: vuốt mép trái để lùi (`Frame.swift:207`, `ChanVuotLui`, phần lùi kiểu Zalo); kéo xuống để đóng không tranh với cuộn dọc của trang dài; lùi về khi trang gốc đã cuộn; hai nguồn cùng một `Route` không lẫn nhau; mở trang bằng đường dẫn `megatech://` vẫn chạy.

Xong khi: bốn loại nguồn đầu nở và co đúng chỗ ở cả sáng và tối. Cử chỉ lùi nào hỏng mà không sửa được trong 40 phút thì bỏ nguồn đó, không ép.

### Nhánh C: cuộn có tầng (`codex/ios-29-c-cuon`)

Tệp: `Kit.swift` (`TabPage`), `Departments.swift` (`DeptPage`), trang gốc của CSKH, MKT, Vận đơn.

- C1. Dải số ghim. Thẻ xanh của năm trang gốc gắn `.ghimKhiCuon(SoGhim(nhan:so:phamVi:))`. Khung trang đo mép dưới đầu màn, đặt `\.nguongGhim`, nghe `SoGhimKey`, vẽ `DaiSoGhim` bằng `overlay` ngay dưới đầu màn (không dùng `safeAreaInset`, tránh trang giật). Dải trượt xuống 8 pt và rõ dần. Chạm dải thì về đầu trang.
  - `nhan` là đúng tên số trên thẻ: "Doanh thu công ty", "Doanh thu Sale", "Doanh thu CSKH", "Đơn chuyển đi", MKT theo `SoMkt.chon` ("DT New" hoặc "Doanh thu MKT").
  - `so` là đúng chuỗi đang hiện trên thẻ, không tính lại. `phamVi` là kỳ và POS đang lọc.
  - Đang tải hoặc lỗi: không ghim.
- C2. Thẻ ngồi vào chỗ khi cuộn: `scrollTransition` cho các thẻ lớn của trang gốc (mờ 0,6 lên 1, cỡ 0,97 lên 1 lúc vào từ mép dưới). Không áp cho dòng danh sách, bảng dính cột, ô cuộn ngang. Trang dài bị giật thì bỏ C2.
- C3. Bốn trang gốc còn lại vào theo tầng lần đầu mở tab trong một lượt chạy app.

Xong khi: năm trang gốc có dải ghim đúng nhãn và phạm vi; cỡ chữ lớn nhất không vỡ dải; trang không giật lúc dải hiện và ẩn.

### Nhánh D: bảng và biểu đồ (`codex/ios-29-d-bieu-do`)

Tệp: `Kit.swift` (`LineChart`, `RankRow`, `Ring`, `KpiCard`, `StatCard`), `MTKit.swift`, `StaffCompare.swift`, `MarketingView.swift`, `OverviewParts.swift`, `PersonKpiCard.swift`, biểu đồ ở CSKH và Vận đơn.

- D1. Biểu đồ tự vẽ một lần khi số của bộ lọc mới về: đường chạy từ trái sang phải 0,7 giây, cột mọc từ 0, vành tròn quét từ vị trí 12 giờ. Cuộn ra vào không vẽ lại.
- D2. Mọi biểu đồ đường và cột đều kéo ngón tay xem số được, cùng một kiểu: vạch dọc, chấm, ô nhỏ ghi ngày hoặc giờ và số (đúng hàm `Fmt` của trục). Sang điểm mới rung một lần. Kéo ngang là xem số, kéo dọc vẫn cuộn trang.
- D3. Vành tròn: chạm một phần thì phần đó nhô ra 6 pt và giữa vành hiện tên cùng số của phần đó (chỉ hiện thứ chú giải đang có, không thêm phép tính). Chạm lại thì về tổng.
- D4. Bảng xếp hạng và thanh tiến độ: thanh mọc theo từng dòng (trễ 0,03 giây mỗi dòng, tối đa 10 dòng). Đổi tiêu chí hay đổi kỳ thì dòng trượt tới chỗ mới trong 0,35 giây. Số trong dòng lăn.
- D5. Số ở `KpiCard`, `StatCard`, `MTStatCell` đổi thì lăn.

Xong khi: mỗi loại biểu đồ có một video ngắn; thứ tự dòng sau khi trượt trùng thứ tự bản 28.

### Nhánh E: chuyển tab, rung, Có gì mới (`codex/ios-29-e-tab-moi`)

Tệp: `Tabs.swift` (`RootTabs`), `Kit.swift` (`RefreshHost`, `PullToReload`), tệp mới `CoGiMoi.swift`.

- E1. Chuyển tab: trang mới rõ dần 0,16 giây và trồi 6 pt, trang cũ tắt ngay. Chỉ đổi `opacity` và `offset` của lớp bọc, không dựng lại trang.
- E2. Rung: kéo tải lại xong không lỗi thì rung "xong" một lần, lỗi thì rung "lỗi". Không thêm rung cho nút.
- E3. Tờ "Có gì mới ở bản 29": hiện một lần sau khi lên bản (nhớ theo số bản), 0,8 giây sau mở khoá. Năm dòng, mỗi dòng một hình động nhỏ dựng bằng thành phần thật với số ví dụ có ghi "số ví dụ". Nút "Đã hiểu". Mở lại được ở cuối trang Khác. Lượt chụp ảnh tự động không hiện.
- E4. Số bản lên 29 (app và widget).
- E5. Thử 10 phút: `glassEffect` của iOS 26 có vẽ ra kính thật cho `DaiSoGhim` khi app vẫn để chế độ tương thích không. Có thì dùng cho iOS 26, không thì giữ nền mờ.

### Nhánh F (nhỏ, làm sau khi A xong): đảo Dynamic Island chạy lại cho tài khoản xem Tổng quan

Tệp: `Home.swift` hoặc `TongQuan23.swift` (chỗ đã có số), `IslandCenter.swift` không đổi.

- Hiện trạng: `IslandCenter.shared.update` chỉ được gọi ở `HomeFeed.swift:552`. Từ khi gộp "Hôm nay" vào Tổng quan, tài khoản có quyền Tổng quan không còn đi qua `HomeFeed`, nên đảo không bao giờ bật cho họ dù đã bật ở Cài đặt.
- Việc: nếu đây là sót (Tổ iOS xác nhận theo lịch sử), gọi `update` từ Tổng quan khi đã có đủ số, dùng đúng số đang hiện: doanh thu là Doanh thu công ty (tổng `pancake-ref`, không cộng Sale với CSKH), so cùng giờ chỉ khi `prevCutoff`, tỷ lệ chốt và ROAS chỉ lấy khi Tổng quan đang có sẵn, thiếu thì để "—". Không thêm lượt gọi máy chủ.
- Giữ nguyên: công tắc `thp_island_on` (mặc định tắt), ẩn số tiền, lượt chụp tự động không bật đảo.
- Nếu là cố ý tắt cho tài khoản này thì bỏ nhánh F, báo Đầu não một dòng.

Xong khi: bản Debug với số ảo bật công tắc thì đảo hiện đúng số của thẻ xanh; tắt công tắc thì không có gì.

### Lưu ý từ lúc đọc mã (cho B và C)

- B: `Frame.swift:207` chỉ chặn cử chỉ `interactivePopGestureRecognizer`. Kiểu nở có cử chỉ đóng riêng (kéo xuống, chụm), không đi qua `ChanVuotLui.khoa`. Vì vậy trang đích kiểu nở không được là trang có thể đang có thay đổi chưa lưu.
- C: `TabPage` có đầu màn đứng yên (`safeAreaInset`), còn `DeptPage` thì `ChildHeader` cuộn theo trang. Ở `DeptPage` dải ghim nằm ngay dưới vùng giờ; ngưỡng ghim là mép dưới vùng an toàn trên.
- C: thẻ xanh của Tổng quan chỉ có số khi `ref.cua(key)` khác nil; lúc lỗi ("Bấm để thử lại") không ghim.

## 5. Các bước và giờ

| Giờ | Việc |
|---|---|
| 0h50 | Đầu não giao plan và bộ mã |
| 1h05 | Bước 0: `WowKit.swift` vào nhánh nền `codex/ios-app-lan-13`, biên dịch sạch, đẩy lên |
| 1h05 tới 3h15 | Năm nhánh A, B, C, D, E làm song song, mỗi nhánh một worktree. Mỗi nhánh tự chạy máy ảo, tự quay video của mình |
| 3h15 tới 3h45 | Gộp theo thứ tự A, B, C, D, E, F vào nhánh nền, biên dịch sau mỗi lần gộp |
| 3h45 tới 4h15 | Chạy mục 6, sửa lỗi. Đầu não đọc diff trên nhánh nền |
| 4h30 | Chốt bản chạy được. Nhánh nào chưa đạt thì không gộp |
| 4h40 | Thẻ tải lên TestFlight ở thread Tổ iOS (anh bấm mới tải) |
| 5h00 | Dừng hẳn |

## 6. Kiểm thử

- Biên dịch Debug và Release sạch.
- `MEGATECH_DECODE_TEST=1` và `MEGATECH_FORMAT_TEST=1` đạt.
- Bộ ảnh giao diện sáng và tối, rộng 375 và 440: ảnh tĩnh sau khi hiệu ứng xong phải giống bản 28, trừ dải ghim và tờ Có gì mới.
- Số: năm trang gốc × Hôm nay, 7 ngày, Tháng: số bản 29 trùng bản 28 trên cùng số ảo.
- Giảm chuyển động bật: không khối vô hình, không số chạy.
- Cỡ chữ lớn nhất, ẩn số tiền, tài khoản không có quyền Tổng quan (`HomeFeed`): đều chạy đúng.
- iOS 17 trên máy ảo: không vỡ, không nở, mọi thứ còn lại chạy.
- Không hiệu ứng nào chạy khi app ở nền hoặc tab không chọn.
- Mỗi điểm nhấn một video 4 tới 8 giây bằng số ảo, đổi thành ảnh động rộng 390, dưới 3 MB, gửi Đầu não làm trang "Có gì mới" cho anh.

### Biên dịch và chạy thử trên máy macOS của GitHub (thêm 1h10 ngày 27/12)

Mac đêm nay rất nặng (chỉ build được từng bản một), nên thêm một đường kiểm chạy song song, không tốn tiền vì kho công khai:

- Workflow `iOS` sẵn có (`.github/workflows/ios.yml`) được chạy tay trên nhánh `claude/ios-29-*`. Không sửa tệp này.
- Nhánh thử `claude/ios-29-ci*` có thêm đúng một tệp `.github/workflows/ios-thu-29.yml`. Nhánh này chỉ để thử: KHÔNG gộp vào nhánh app, không vào `main`. Việc của tệp: build Debug cho máy ảo, đẩy dòng lỗi lên nhánh `claude/ios-29-kq-*`; build được thì chạy app bằng số ảo có sẵn trong app (`MEGATECH_DEMO=1`, không gọi web nào), tự kiểm chuỗi số và giải mã, chụp ảnh, quay video ngắn.
- Không chạy `iOS preview`: workflow đó dùng web demo trên Cloudflare, đang cấm.
- Xong việc thì xoá các nhánh `claude/ios-29-ci*` và `claude/ios-29-kq-*`.

Chia việc từ 0h58: Đầu não viết mã cả 6 nhánh trên máy chủ, tự soát và gộp thành `claude/ios-29-gop`; Mac chỉ biên dịch, chạy, quay hình, đóng gói. Mốc mới: 2h00 bản gộp tới Mac; 3h00 build sạch; 4h00 khoá tính năng; 4h30 bản Release; 4h40 thẻ TestFlight; 5h00 dừng.

## 7. Rủi ro

| Rủi ro | Cách chặn |
|---|---|
| Khối vô hình vì `khi` không bao giờ thành true | Chỉ gắn `khi` vào `!lock.locked`; số ảo chạy thử cả đường có khoá và không khoá |
| Kiểu nở làm hỏng vuốt lùi | Thử từng nguồn; hỏng thì bỏ nguồn đó |
| Dải ghim làm trang giật | Dùng `overlay`, giá trị chỉ đổi lúc qua ngưỡng |
| Nóng máy, tốn pin | Không hiệu ứng lặp; nền thẻ chỉ chuyển 6 giây; giữ `FrameCap` |
| Năm nhánh đụng nhau lúc gộp | Mỗi nhánh giữ đúng tệp của mình; gộp lần lượt, biên dịch sau mỗi lần |
| Không kịp | Nhánh nào không đạt lúc 4h30 thì để lại. Bản 28 vẫn ở TestFlight |

Lùi lại: bản 29 chỉ là bản TestFlight mới; bản 28 vẫn dùng được. Không có thay đổi máy chủ nào để lùi.

## 8. Kết quả đêm 27/12

### Bản 29 gồm gì (nhánh `claude/ios-29-gop`, commit cuối `c1875c63`)

Nền là bản 28 (`4258e215`) cộng bộ mã dùng chung `WowKit.swift`. Không thêm màn, không đổi số, không đổi máy chủ.

| Phần | Có trong bản 29 |
|---|---|
| A, thẻ xanh | Số lớn chạy lên mỗi lần mở khoá; các khối Tổng quan vào theo tầng; số đổi thì lăn; đường nhỏ trên thẻ tự vẽ; một vệt sáng khi tải lại; nền lưới màu (iOS 18 trở lên) chuyển 6 giây rồi đứng |
| D, biểu đồ | Đường hiện dần từ trái sang phải; cột biểu đồ Marketing mọc từ 0; thanh xếp hạng mọc trễ theo dòng; dòng trượt khi đổi thứ tự; rung một nhịp khi kéo ngón tay sang điểm mới |
| E, chuyển tab | Số build 29; chuyển tab mờ dần và trồi 6 pt; rung nhẹ khi kéo tải lại xong |
| Thêm ngoài nhánh | Dải số ghim dưới đầu trang ở Tổng quan, CSKH, Vận đơn (chạm để về đầu); số lớn chạy lên ở thẻ xanh CSKH và Vận đơn |

Hai chỗ sửa ngoài phạm vi các nhánh, giá trị không đổi: `Chat/ChatRoom.swift` dòng 1217 ghi rõ `Double(...)` (Xcode 26.3 báo phép chia mơ hồ); `Tabs.swift` thêm `case "cskh"` cho cờ chụp ảnh của bản Debug.

### Cắt lại, để bản sau

- B (thẻ nở thành trang), phần còn lại của C (khối lắng khi cuộn), F (Dynamic Island cho tài khoản xem Tổng quan), tờ "Có gì mới" trong app.
- Lý do: 1h25 tới 3h10 hết hạn mức 5 giờ vì chạy 6 trợ lý phụ cùng lúc; Mac quá tải, một lượt build Debug mất khoảng 60 phút. Bài học: không chạy nhiều trợ lý phụ song song; tự viết rồi biên dịch trên máy macOS của GitHub.

### Đã kiểm

- Soát cú pháp bằng tree-sitter so với `4258e215`: 0 nút lỗi mới ở mọi commit.
- Biên dịch Release cho iPhone trên GitHub (macos-15-intel, Xcode 26.3): 0 lỗi ở `a8a5244b` và ở bản đối chứng. Commit cuối `c1875c63` chỉ đổi thêm một hàm trong `WowKit.swift`, bản Debug của nó biên dịch 0 lỗi; lượt Release riêng cho nó không có máy nên chưa chạy.
- Biên dịch Debug và chạy trong máy ảo iPhone 17 Pro Max (macos-15, Xcode 26.3) bằng số ảo, quay video từng tab. Hai bài tự kiểm chuỗi số và giải mã đạt đủ số ca như bản 28 (chạy trên `a8a5244b`).
- Commit cuối chạy qua Tổng quan, MKT, CSKH, Vận đơn và một chuyến đi tự động (cuộn Tổng quan, mở trang Marketing, mở trang Vận đơn): không thoát app, không có báo cáo lỗi. Dải số ghim hiện đúng lúc thẻ xanh cuộn khuất và giữ nguyên khi quay lại trang.
- Xem hình thì thấy hai lỗi:
  1. Trang Tổng quan trống gần 4 giây lúc mới mở: các khối ẩn hẳn để chờ hiệu ứng vào, máy ảo bận nên hiệu ứng chưa chạy. Đã sửa: lúc chờ, khối mờ còn 30% chứ không vô hình. Lượt chạy lại: khung trang hiện ngay sau màn logo, không còn lúc trống.
  2. Tab MKT làm app thoát lúc số về, chỉ trên máy thử. Nhật ký lỗi chỉ vào `async let` trong `MarketingView.load()` (mã có từ bản 28) cùng bộ chạy Swift của Xcode 26.3: "freed pointer was not the last allocation". Bản đối chứng dùng nguyên trang Marketing của bản 28 cũng thoát đúng dòng đó trên máy thử, nên lỗi không do bản 29. Nhánh app không đổi đoạn này; máy thử vá riêng thành tải lần lượt để chạy được trang Marketing.

### Chưa kiểm được

- Chạy trên iPhone thật. Mac của anh quá tải cả đêm nên chưa build, chưa chạy bản nào.
- Lượt mở khoá bằng Face ID: bản số ảo bỏ qua màn khoá, nên "khối vào theo tầng sau khi mở khoá" mới thấy ở lượt dựng trang lần đầu.

### Việc còn lại

- Mac archive Release commit cuối, Tổ iOS đăng thẻ TestFlight, anh bấm mới tải lên. Lúc 4h33 phiên trên Mac ngoại tuyến, lệnh archive đang chờ Mac trở lại.
- Trang gửi anh "App bản 29 có gì mới" (hình động quay trong máy ảo, số ảo): https://claude.ai/artifact/RYKTj9kwe4srv8VNBtT7DX
- Tab MKT trên máy thật: đêm nay Mac chỉ archive, không chạy thử được app, nên việc xác nhận là anh cài bản 29 rồi mở tab MKT trước tiên (ghi rõ trên thẻ TestFlight). Theo sổ của tổ, Mac cũng dùng Xcode 26.3 và bản 26 (Debug) đã mở trang MKT trong máy ảo của Mac mà không thoát; tổ đã nhờ Mac đọc lại số bản Xcode. Vì vậy chưa rõ vì sao chỉ máy thử của GitHub gặp. Nếu Mac cũng gặp thì đổi `async let` ở `MarketingView.load()` thành tải lần lượt trong app.
- Xoá các nhánh thử `claude/ios-29-ci*` và `claude/ios-29-kq*`. Máy chủ của Đầu não không được phép xoá nhánh (lệnh xoá bị từ chối 4h47), nên các nhánh này còn nằm trên kho; phải xoá từ máy có quyền khi anh đồng ý. Giữ `claude/ios-29-gop` và `claude/ios-29-nen`.
- Hỏi anh sau, mỗi ý kèm hình xem được: thẻ nở thành trang, khối lắng khi cuộn, tờ "Có gì mới", Dynamic Island, widget, bật Liquid Glass cả app, lưu số lần trước để mở ra có số ngay.
