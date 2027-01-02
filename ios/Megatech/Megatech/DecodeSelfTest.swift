#if DEBUG
import Foundation
import UIKit

/// I2: mẫu cố định, chỉ dữ liệu giả; chạy trước giao diện và mạng.
enum DecodeSelfTest {
    static func runAndExit() -> Never {
        var r = Run()
        table(&r)
        compare(&r)
        teams(&r)
        paths(&r)
        marketingRank(&r)
        staffDetail(&r)
        appB5(&r)
        appB6(&r)
        app23(&r)
        appB7(&r)
        orderDetailS4(&r)
        demoWorldLan2(&r)
        demoWorldLan3(&r)
        demoWorldLan4(&r)
        demoWorldLan5(&r)
        demoWorldLan6(&r)
        demoWorldLan7(&r)
        demoWorldLan8(&r)
        danhMucSep(&r)
        canNote(&r)
        mauMayChu(&r)
        voucherDienTu(&r)
        emit(r.failed == 0 ? "DECODE_TEST OK \(r.total) cases" : "DECODE_TEST FAILED \(r.failed)/\(r.total)")
        exit(r.failed == 0 ? 0 : 1)
    }
    private struct Run {
        var total = 0
        var failed = 0
        mutating func check(_ code: String, _ ok: Bool) {
            total += 1
            if !ok { failed += 1; emit("DECODE_TEST FAIL \(code)") }
        }
        mutating func decode<T: Decodable>(_ code: String, _ type: T.Type, _ json: String) -> T? {
            do {
                let value = try JSONDecoder().decode(type, from: Data(json.utf8))
                check(code, true)
                return value
            } catch {
                // Không in JSON hay lỗi giải mã (có thể chứa giá trị); chỉ mã ca thử.
                check(code, false)
                return nil
            }
        }
    }
    private static func orderDetailS4(_ r: inout Run) {
        // S4 (anh Vũ 16/12): Kiểm mở 10 đơn ở đủ trạng thái (mới, đã xác nhận, đang đóng hàng, đang giao, đã nhận, đã thu tiền, đang hoàn, hoàn 1 phần, đã hoàn, đã huỷ)
        // với subStatus là SỐ (integer cột sub_status) hoặc chữ, và source / returnedReason / trackingLink kiểu lạ (số/object/mảng) mà không hỏng màn.
        let tenCases: [(code: Int, statusName: String, subRaw: String, srcRaw: String, retRaw: String, trackRaw: String, carrier: String, trackCode: String)] = [
            (0, "Mới", "1", "14", "null", "null", "", ""),
            (1, "Đã xác nhận", "2", #"{"id":2}"#, "null", "null", "Viettel Post", "VT984210394"),
            (8, "Đang đóng hàng", "3", "\"facebook\"", "null", "12345", "Shopee Express", "SPXVN048291042"),
            (2, "Đang giao", "4", "9", "null", "\"https://spx.vn/track\"", "J&T Express", "841029384712"),
            (3, "Đã nhận", "0", "1", "null", "null", "Viettel Post", "VT984210394"),
            (16, "Đã thu tiền", "\"da_doi_soat\"", "2", "null", "null", "Giao Hàng Nhanh", "GHN82910472"),
            (4, "Đang hoàn", "5", "3", "404", "[\"bad\"]", "Giao Hàng Tiết Kiệm", "S21984710.MN"),
            (15, "Hoàn một phần", "6", "4", "\"Khách nhận 1 nửa\"", "null", "Viettel Post", "VT984299011"),
            (5, "Đã hoàn", "7", "5", #"{"reason":"không nghe"}"#, "null", "VNPost Bưu điện", "EW928471029VN"),
            (6, "Đã huỷ", "8", "false", "\"Đặt trùng đơn\"", "null", "", "")
        ]
        for (idx, tc) in tenCases.enumerated() {
            let partnerJson = tc.carrier.isEmpty ? "null" : #"{"partner_name":"\#(tc.carrier)","extend_code":"\#(tc.trackCode)"}"#
            let payload = """
            {
              "id": "pos-a:MT90\(idx)",
              "orderId": "MT90\(idx)",
              "posId": "sieu-vo-gao",
              "posName": "Siêu Vô Gạo",
              "customer": "Khách Mẫu \(idx)",
              "phone": "090•••110\(idx)",
              "statusCode": \(tc.code),
              "statusName": "\(tc.statusName)",
              "subStatus": \(tc.subRaw),
              "source": \(tc.srcRaw),
              "returnedReason": \(tc.retRaw),
              "trackingLink": \(tc.trackRaw),
              "currentTotal": 1500000,
              "totalDiscount": 50000,
              "net": 1450000,
              "shippingFee": 0,
              "cod": 1450000,
              "prepaid": 0,
              "items": [{"id": 101, "name": "Sản phẩm mẫu", "quantity": 2, "retailPrice": 750000, "discountEach": 25000, "isBonus": 0}],
              "tags": ["VTP"],
              "notes": ["Ghi chú mẫu"],
              "history": [{"at": "2026-12-16T09:00:00Z", "from": 0, "to": \(tc.code), "toName": "\(tc.statusName)", "by": "NV901"}],
              "raw": {"partner": \(partnerJson)}
            }
            """
            if let d = r.decode("S4_ORDER_\(idx)", API.OrderDetail.self, payload) {
                let carrierOk = tc.carrier.isEmpty ? d.carrierName == nil : d.carrierName == tc.carrier
                let trackOk = tc.trackCode.isEmpty ? d.trackingCode == nil : d.trackingCode == tc.trackCode
                r.check("S4_ORDER_FIELDS_\(idx)", d.subStatus != nil && carrierOk && trackOk && d.items.count == 1)
            }
        }
    }
    private static func appB7(_ r: inout Run) {
        let month = #"{"month":"2026-11","net":30,"closedOrders":12,"rate":null,"rank":1,"of":12}"#
        let base = #""tenure":null,"posCreated":null,"firstOrderDay":null,"months":[],"badges":[],"definitions":{}"#
        if let report = r.decode("B7_HR_BEST", API.HRProfileAchievements.self,
            "{" + base + ",\"best\":{\"month\":" + month + ",\"rateMonth\":null},\"topMonths\":[" + month + "]}") {
            r.check("B7_HR_BEST_VALUES", report.best?.month?.net == 30 && report.topMonths?.first?.rank == 1 && report.profile.months.isEmpty)
        }
        for extra in ["", #", "best":null,"topMonths":null"#] {
            if let report = r.decode("B7_HR_OPTIONAL", API.HRProfileAchievements.self, "{" + base + extra + "}") {
                r.check("B7_HR_OPTIONAL_VALUES", report.best == nil && report.topMonths == nil)
            }
        }
        let full = #"{"month":"2026-11","items":{"employee:staff-a":{"assigned":30,"closed":12,"orders":12,"upsellRate":30,"products":{"line-a":12}}}}"#
        if let d = r.decode("B7_KPI_FULL", API.Kpi2Report.self, full) {
            let g = d.items["employee:staff-a"]
            r.check("B7_KPI_VALUES", d.month == "2026-11" && g?.assigned == 30 && g?.closed == 12 && g?.orders == 12 && g?.upsellRate == 30 && g?.products?["line-a"] == 12)
        }
        for fields in ["{}", #"{"assigned":null,"closed":null,"orders":null,"upsellRate":null,"products":null}"#] {
            if let g = r.decode("B7_KPI_OPTIONAL", API.Kpi2Goal.self, fields) {
                r.check("B7_KPI_NIL", g.assigned == nil && g.closed == nil && g.orders == nil && g.upsellRate == nil && g.products == nil)
            }
        }
        if let d = r.decode("B7_KPI_EMPTY", API.Kpi2Report.self, #"{"month":"2026-11","items":{}}"#) {
            r.check("B7_KPI_EMPTY_ITEMS", d.items.isEmpty)
        }
    }
    /// Bản 23: Doanh thu công ty = tổng total.revenue của pancake-ref; so kỳ trước chỉ khi prevCutoff; số MKT đi đôi với nhãn.
    private static func app23(_ r: inout Run) {
        func pos(_ id: String, _ rev: Double) -> String {
            let b = "{\"orders\":1,\"sales\":\(rev),\"revenue\":\(rev),\"profit\":0,\"quantity\":1}"
            let part = "{\"total\":\(b),\"online\":\(b),\"counter\":\(b),\"returned\":{\"orders\":0,\"revenue\":0,\"quantity\":0}}"
            return "{\"posId\":\"\(id)\",\"source\":\"pancake\",\"web\":\(part),\"pancake\":\(part)}"
        }
        // D3: "Mua gần nhất" tính theo ngày giờ Việt Nam.
        if let now = VNDate.date("2026-12-23") {
            let t = now.addingTimeInterval(15 * 3600)
            r.check("B23_NGAYTU_HOMNAY", CustomerDetailView.ngayTu("2026-12-23T01:00:00Z", now: t) == "Hôm nay")
            r.check("B23_NGAYTU_12", CustomerDetailView.ngayTu("2026-12-11", now: t) == "12 ngày")
            r.check("B23_NGAYTU_NIL", CustomerDetailView.ngayTu(nil, now: t) == "—")
            r.check("B23_NGAYTU_SAI", CustomerDetailView.ngayTu("abc", now: t) == "—")
            // 18:30 UTC ngày 22 là 1:30 sáng ngày 23 ở Việt Nam.
            r.check("B23_NGAYVN_UTC", CustomerDetailView.ngayVN("2026-12-22T18:30:00Z") == "2026-12-23")
            r.check("B23_NGAYVN_MS", CustomerDetailView.ngayVN("2026-12-22T16:59:59.500Z") == "2026-12-22")
            r.check("B23_NGAYTU_UTC_HOMNAY", CustomerDetailView.ngayTu("2026-12-22T18:30:00Z", now: t) == "Hôm nay")
            r.check("B23_NGAYVN_NGAY", CustomerDetailView.ngayVN("2026-12-01") == "2026-12-01")
        }
        // D4: dòng xem trước của bot nói số chính.
        do {
            let bc = BaoCao(loai: "sale", ngay: nil, tieuDe: "Báo cáo Sale 17h", phu: "so cùng giờ hôm qua",
                            muc: [BaoCaoMuc(id: "so", kieu: "o", ten: "Số chính", o: [BaoCaoO(nhan: "Doanh thu", so: "128 tr", lech: "+18 tr")])])
            r.check("B23_XEMTRUOC_TANG", bc.xemTruoc(anSo: false) == "Doanh thu 128 tr, tăng 18 tr so hôm qua")
            r.check("B23_XEMTRUOC_AN", bc.xemTruoc(anSo: true) == "Báo cáo Sale 17h")
            let giam = BaoCao(loai: "sale", ngay: nil, tieuDe: "T", phu: nil,
                              muc: [BaoCaoMuc(id: "so", kieu: "o", ten: "", o: [BaoCaoO(nhan: "Sale", so: "28 tr", lech: "−11 tr")])])
            r.check("B23_XEMTRUOC_GIAM", giam.xemTruoc(anSo: false) == "Sale 28 tr, giảm 11 tr")
            let rong = BaoCao(loai: "x", ngay: nil, tieuDe: "Nhắc việc", phu: nil, muc: [])
            r.check("B23_XEMTRUOC_RONG", rong.xemTruoc(anSo: false) == "Nhắc việc")
        }
        // G: thẻ báo cáo kiểu B (mau-the-b.json), trường mới đọc mềm, viên đếm, nhãn tab, mũi tên, thanh KPI, số dòng.
        do {
            let sale = BaoCaoDemo.the("sale"), tong = BaoCaoDemo.the("tong"), cu = BaoCaoDemo.the("cu")
            r.check("G_DOC_3_THE", sale != nil && tong != nil && cu != nil)
            if let sale {
                let o = sale.oDau
                r.check("G_KPI", o?.kpi?.dat == 58.2 && o?.kpi?.can == 74.2 && o?.kpi?.cham == true && o?.kpi?.t == "890 tr/1,53 tỷ")
                r.check("G_TT_LY", sale.oPhu.first?.tt == "xau" && sale.oPhu.first?.ly == "dưới 40%")
                let pos = sale.shownMuc.first { $0.id == "pos" }
                r.check("G_COT_C", pos?.cot?.count == 6 && pos?.dong?.first?.c?.count == 5 && pos?.dong?.first?.c?[1].sac == "tot")
                r.check("G_NHOM", sale.shownMuc.first { $0.kieu == "chu-y" }?.dong?.first?.nhom == "Team 2")
                r.check("G_DEM_SALE", sale.vienDem == ["2 tốt", "1 theo dõi", "4 cần kèm"])
                r.check("G_TAB_SALE", sale.tabs.map(\.nhanTab) == ["Cần kèm", "POS", "Team", "Nhân viên"])
                r.check("G_COT_SALE", sale.shownMuc.filter { $0.cotBang != nil }.map(\.id) == ["pos", "team", "nguoi"])
                let ng = sale.shownMuc.first { $0.id == "nguoi" }?.cot ?? []
                r.check("G_COT_TACH", ng.contains("Đơn") && ng.contains("Số chia") && !ng.contains { $0.contains("/") })
            }
            // Thẻ quá cỡ: web bỏ cot và c ở mục nhiều dòng nhất; mục đó vẽ khuôn cũ, hai mục kia vẫn vẽ cột.
            if let o = (try? JSONSerialization.jsonObject(with: Data(BaoCaoDemo.json.utf8))) as? [String: Any],
               var s = o["sale"] as? [String: Any], var muc = s["muc"] as? [[String: Any]],
               let i = muc.firstIndex(where: { $0["id"] as? String == "nguoi" }) {
                muc[i]["cot"] = nil
                muc[i]["dong"] = (muc[i]["dong"] as? [[String: Any]])?.map { var d = $0; d["c"] = nil; return d }
                s["muc"] = muc
                let b = (try? JSONSerialization.data(withJSONObject: s)).flatMap { try? JSONDecoder().decode(BaoCao.self, from: $0) }
                r.check("G_COT_TUNG_MUC", b?.shownMuc.filter { $0.cotBang != nil }.map(\.id) == ["pos", "team"]
                        && b?.shownMuc.first { $0.id == "nguoi" }.map { $0.cotBang == nil && ($0.dong?.count ?? 0) == 9 } == true)
            } else { r.check("G_COT_TUNG_MUC", false) }
            if let tong { r.check("G_DEM_TONG", tong.vienDem == ["5 tốt", "1 theo dõi", "6 cần chú ý"]) }
            if let cu {
                r.check("G_DEM_CU", cu.vienDem == ["4 cần kèm"])
                r.check("G_TAB_CU", cu.tabs.map(\.nhanTab) == ["Cần kèm", "POS", "Team", "Nhân viên"])
                r.check("G_CU_DO_XAU", cu.oPhu.first?.xau == true && cu.oPhu.first?.tt == nil)
            }
            // tt lạ, ô c thiếu t hay hỏng, kpi thiếu can: không làm hỏng tin.
            let la = #"{"tieuDe":"T","muc":[{"id":"so","kieu":"o","ten":"","o":[{"nhan":"A","so":"1","tt":"la","kpi":{"dat":120,"cham":"x"}}]},{"id":"pos","kieu":"dong","ten":"P","cot":["POS","DT"],"dong":[{"ten":"X","tt":"tot","c":[{"sac":"tot"},5,{"t":"9 tr","sac":"??"}]}]}]}"#
            if let b = r.decode("G_LA", BaoCao.self, la) {
                let o = b.oDau
                r.check("G_TT_LA_NIL", o?.tt == nil && b.vienDem == ["1 tốt"])
                r.check("G_KPI_THIEU_CAN", o?.kpi?.dat == 120 && o?.kpi?.can == nil && o?.kpi?.cham == nil)
                let c = b.shownMuc.first { $0.id == "pos" }?.dong?.first?.c
                r.check("G_O_C_HONG", c?.count == 2 && c?[0].t == "" && c?[1].t == "9 tr" && c?[1].sac == nil)
            }
            // Sửa 15h: tên ngắn, ô rộng, số cột theo ô thường.
            if let ts = BaoCaoDemo.the("thatSale") {
                let pos = ts.shownMuc.first { $0.id == "pos" }?.dong ?? []
                r.check("G_NGAN", pos.first?.tenCot == "Gentadox" && pos.first?.title == "MGT - GENTADOX" && pos.dropFirst().first?.tenCot == "Apex")
                let ng = ts.shownMuc.first { $0.id == "nguoi" }?.dong?.first
                r.check("G_NGAN_KHONG", ng?.ngan == nil && ng?.tenCot == ng?.ten)
                r.check("G_SALE_2_COT", BaoCao.hangO(ts.oPhu, chuLon: false).map(\.count) == [2, 2])
            } else { r.check("G_NGAN", false) }
            if let tm = BaoCaoDemo.the("thatMkt") {
                let h = BaoCao.hangO(tm.oPhu, chuLon: false)
                r.check("G_O_RONG", h.map(\.count) == [1, 2] && BaoCao.oRong(h[0][0]) && h[0][0].nhan == "Số new")
            } else { r.check("G_O_RONG", false) }
            if let tt = BaoCaoDemo.the("thatTong") {
                r.check("G_TONG_3_COT", BaoCao.hangO(tt.oPhu, chuLon: false).map(\.count) == [3])
                r.check("G_CHU_LON_1_COT", BaoCao.hangO(tt.oPhu, chuLon: true).map(\.count) == [1, 1, 1])
            } else { r.check("G_TONG_3_COT", false) }
            let le = [BaoCaoO(nhan: "A", so: "1"), BaoCaoO(nhan: "B", so: "2"), BaoCaoO(nhan: "C", so: "3"), BaoCaoO(nhan: "D", so: "4"), BaoCaoO(nhan: "E", so: "5")]
            r.check("G_LE_1_O", BaoCao.hangO(le, chuLon: false).map(\.count) == [2, 2, 1])
            // Plan G3 (77700dcd): thẻ có hai mục `o` (5 ô + 2 ô, không tt, kpi, cot) vẽ đủ 7 ô: 1 ô khối xanh + 6 ô lưới, 2 cột 3 hàng.
            if let h = BaoCaoDemo.the("haiO") {
                let tong = (h.oDau.map { [$0] } ?? []) + h.oPhu
                r.check("G_HAI_MUC_O_DU_7", tong.count == 7 && h.oDau?.nhan == "Doanh thu Sale")
                r.check("G_HAI_MUC_O_THU_TU", h.oPhu.map(\.nhan).suffix(2) == ["Hoàn (tháng)", "Hủy (tháng)"])
                r.check("G_HAI_MUC_O_LUOI", BaoCao.hangO(h.oPhu, chuLon: false).map(\.count) == [2, 2, 2])
                r.check("G_HAI_MUC_O_TAB", !h.tabs.contains { $0.kieu == "o" })
                var mot = h; mot.muc = h.muc.filter { $0.id == "so-thang" }
                r.check("G_HAI_MUC_O_CHUYEN_1", mot.oDau?.nhan == "Hoàn (tháng)" && mot.oPhu.map(\.nhan) == ["Hủy (tháng)"])
            } else { r.check("G_HAI_MUC_O_DU_7", false) }
            r.check("G_THAT_DOC_DU", ["thatTong", "thatSale", "thatCskh", "thatMkt", "thatVandon"].allSatisfy { BaoCaoDemo.the($0) != nil })
            r.check("G_MUITEN_TANG", BaoCao.muiTen("+8 tr") == "▲ 8 tr")
            r.check("G_MUITEN_GIAM", BaoCao.muiTen("−23 tr") == "▼ 23 tr")
            r.check("G_MUITEN_KHAC", BaoCao.muiTen("45,6%") == "45,6%")
            r.check("G_KPI_TRAN", BaoCaoKpi.phan(130) == 1 && abs(BaoCaoKpi.phan(58.2) - 0.582) < 1e-9 && BaoCaoKpi.phan(-5) == 0 && BaoCaoKpi.phan(nil) == 0)
            r.check("G_DONG_12", BaoCao.soDongHien(12, moHet: false) == 8 && BaoCao.soDongHien(12, moHet: true) == 12)
            r.check("G_DONG_10", BaoCao.soDongHien(10, moHet: false) == 10)
        }
        // D2: ngưỡng đỏ Vận đơn, tô riêng từng số.
        do {
            r.check("B23_HOAN_6_9", !NguongVanDon.hoanDo(6.9))
            r.check("B23_HOAN_7_0", NguongVanDon.hoanDo(7.0))
            r.check("B23_HUY_4_9", !NguongVanDon.huyDo(4.9))
            r.check("B23_HUY_5_0", NguongVanDon.huyDo(5.0))
        }
        for cut in ["true", "false", "null"] {
            let json = "{\"start\":\"2026-12-23\",\"end\":\"2026-12-23\",\"prevStart\":\"2026-12-22\",\"prevEnd\":\"2026-12-22\",\"prevCutoff\":\(cut),\"current\":[\(pos("a", 100)),\(pos("b", 50))],\"previous\":[\(pos("a", 80))]}"
            if let d = r.decode("B23_REF_\(cut)", API.PancakeRef.self, json) {
                let (now, delta) = DoanhThuCongTy.tinh(d)
                r.check("B23_COMPANY_SUM_\(cut)", now == 150)
                r.check("B23_COMPANY_DELTA_\(cut)", cut == "true" ? delta == 70 : delta == nil)
            }
        }
        r.check("B23_CONGDON", DoanhThuCongTy.congDon([]) == [])
        let m = #"{"cost":1,"net":30,"closed":1,"orders":1,"phones":1"#
        if let a = r.decode("B23_MKT_A", API.RoasMetrics.self, m + #","newNet":12}"#),
           let b = r.decode("B23_MKT_B", API.RoasMetrics.self, m + "}") {
            let s1 = #"{"orders":1,"net":30,"newNet":9,"created":1,"closedNow":1}"#
            let s2 = #"{"orders":1,"net":30,"created":1,"closedNow":1}"#
            if let sa = r.decode("B23_MKT_S1", API.Sections.Mkt.self, s1), let sb = r.decode("B23_MKT_S2", API.Sections.Mkt.self, s2) {
                r.check("B23_MKT_NEW_FROM_ANALYTICS", SoMkt.chon(a, sb) == .init(nhan: "DT New", so: 12, laNew: true))
                r.check("B23_MKT_NEW_FROM_SECTIONS", SoMkt.chon(b, sa) == .init(nhan: "DT New", so: 9, laNew: true))
                r.check("B23_MKT_NO_NEW", SoMkt.chon(b, sb) == .init(nhan: "Doanh thu MKT", so: 30, laNew: false))
                r.check("B23_MKT_NONE", SoMkt.chon(nil, nil) == .init(nhan: "Doanh thu MKT", so: nil, laNew: false))
            }
        }
    }
    private static func appB6(_ r: inout Run) {
        let metrics = #"""
        "cost":12,"net":30,"closed":12,"orders":12,"phones":30
        """#
        for extra in ["", ",\"newNet\":12,\"cskhNet\":12,\"otherNet\":6", ",\"newNet\":null,\"cskhNet\":null,\"otherNet\":null"] {
            if let m = r.decode("B6_MKT_SPLIT", API.RoasMetrics.self, "{\(metrics)\(extra)}") {
                let present = extra.contains(":12")
                r.check("B6_MKT_SPLIT_VALUES", present ? m.newNet == 12 && m.cskhNet == 12 && m.otherNet == 6 : m.newNet == nil && m.cskhNet == nil && m.otherNet == nil)
            }
        }
        let line = #"""
        {"key":"total","label":"Tổng","closed":30,"closedNet":30,"confirmed":12,"waiting":12,"failed":6,"cancelledAfter":0,"sent":12,"sentNet":30,"delivered":12,"returned":0,"returnedNet":0}
        """#
        let seller = #"""
        {"key":"staff-a","label":"NV A","dept":"Sale","closed":30,"sent":12,"sentNet":30,"returned":0,"returnedNet":0,"returnRate":null,"returnRateNet":null}
        """#
        for extra in ["", ",\"sellers\":null", ",\"sellers\":[]", ",\"sellers\":[\(seller)]"] {
            if let d = r.decode("B6_VD_SELLERS", API.VanDon.self, "{\"total\":\(line),\"sellerDepts\":[],\"confirmers\":[],\"reasons\":[]\(extra)}") {
                if extra.contains("staff-a") {
                    r.check("B6_VD_SELLER_VALUES", d.sellers?.first?.key == "staff-a" && d.sellers?.first?.label == "NV A" && d.sellers?.first?.dept == "Sale" && d.sellers?.first?.closed == 30 && d.sellers?.first?.sent == 12 && d.sellers?.first?.sentNet == 30 && d.sellers?.first?.returned == 0 && d.sellers?.first?.returnedNet == 0 && d.sellers?.first?.returnRate == nil && d.sellers?.first?.returnRateNet == nil)
                } else { r.check("B6_VD_SELLERS_OPTIONAL", d.sellers?.isEmpty ?? true) }
            }
        }
        if let d = r.decode("B6_VD_RATES", API.VanDonSellerRow.self, #"{"key":"staff-a","label":"NV A","closed":30,"sent":12,"sentNet":30,"returned":12,"returnedNet":12,"returnRate":30,"returnRateNet":12}"#) {
            r.check("B6_VD_RATES_VALUES", d.returnRate == 30 && d.returnRateNet == 12 && d.dept == nil)
        }
    }
    private static func appB5(_ r: inout Run) {
        if let d = r.decode("B5_TENURE", API.StaffTenureReport.self, #"{"today":"2026-11-10","people":{"staff-a":{"joined":"2026-10-10","source":"tay","t":1}}}"#) {
            r.check("B5_TENURE_ID", d.people["staff-a"]?.t == 1 && d.people["staff-b"] == nil)
        }
        _ = r.decode("B5_TENURE_EMPTY", API.StaffTenureReport.self, #"{"today":"2026-11-10","people":{}}"#)
        let month = #"{"month":"2026-10","net":30,"closedOrders":12,"rate":null,"rank":null,"of":1}"#
        let badge = #"{"key":"badge-a","tier":"dong","label":"Mốc A","note":"Số giả"}"#
        let tenure = #"{"joined":"2026-10-10","source":"tay","t":1}"#
        if let d = r.decode("B5_PROFILE", API.StaffProfileReport.self, "{\"tenure\":\(tenure),\"posCreated\":\"2026-10-10\",\"firstOrderDay\":\"2026-10-12\",\"months\":[\(month)],\"badges\":[\(badge)],\"definitions\":{}}") {
            r.check("B5_PROFILE_FIELDS", d.tenure?.source == "tay" && d.posCreated == "2026-10-10" && d.firstOrderDay == "2026-10-12" && d.months.first?.net == 30 && d.months.first?.rank == nil && d.badges.first?.label == "Mốc A" && d.badges.first?.tier == "dong")
        }
        if let d = r.decode("B5_PROFILE_EMPTY", API.StaffProfileReport.self, #"{"months":[],"badges":[],"definitions":{}}"#) {
            r.check("B5_PROFILE_NIL", d.tenure == nil && d.posCreated == nil && d.firstOrderDay == nil)
        }
        let value = #"{"closed":12,"closedNet":30}"#
        if let d = r.decode("B5_GROUPS", API.ProductGroupsReport.self, "{\"groups\":[{\"label\":\"Nhóm A\",\"closed\":12,\"closedNet\":30}],\"staff\":[{\"sellerId\":\"staff-a\",\"name\":\"NV A\",\"byGroup\":{\"Nhóm A\":\(value)}}],\"definitions\":{}}") {
            r.check("B5_GROUP_CELL", d.groups.first?.label == "Nhóm A" && d.staff.first?.groups["Nhóm A"]?.closedNet == 30)
        }
        _ = r.decode("B5_GROUPS_EMPTY", API.ProductGroupsReport.self, #"{"groups":[],"staff":[],"definitions":{}}"#)
        let base = #"""
        "created":30,"createdClosed":12,"closed":12,"closedNet":30,"waiting":0
        """#
        for extra in ["", ",\"delivered\":12,\"deliveredNet\":30,\"paidNet\":12"] {
            if let d = r.decode("B5_DELIVERY_ROW", API.StaffRow.self, "{\"sellerId\":\"staff-a\",\"name\":\"NV A\",\(base)\(extra)}") {
                r.check("B5_DELIVERY_ROW_VALUES", extra.isEmpty ? d.delivered == nil && d.deliveredNet == nil && d.paidNet == nil : d.delivered == 12 && d.deliveredNet == 30 && d.paidNet == 12)
            }
            if let d = r.decode("B5_DELIVERY_TOTAL", API.StaffSum.self, "{\"people\":1,\(base)\(extra)}") {
                r.check("B5_DELIVERY_TOTAL_VALUES", extra.isEmpty ? d.delivered == nil && d.deliveredNet == nil && d.paidNet == nil : d.delivered == 12 && d.deliveredNet == 30 && d.paidNet == 12)
            }
        }
    }
    /// Việc 9, 10, 11 (plan 2027-01-01-danh-muc-sep): Xếp hạng MKT hôm nay lấy đúng trường của bảng web, không tự tính.
    private static func danhMucSep(_ r: inout Run) {
        let json = #"{"summary":{"net":1},"byMarketer":[{"marketerId":"m-a","marketerName":"MKT Mẫu A","marketingTeamName":"Team ảo","createdNewPhones":12,"newConfirmed":4,"newNet":2400000,"newWhConfirmed":3,"net":9},{"marketerId":"m-b","marketerName":"MKT Mẫu B","createdNewPhones":20,"newConfirmed":6,"newNet":3000000},{"marketerId":"m-c","marketerName":"MKT Mẫu C","createdNewPhones":0,"newConfirmed":0,"newNet":0,"newWhConfirmed":0},{"marketerId":"m-d","marketerName":"MKT Mẫu D","createdNewPhones":5,"newConfirmed":6,"newNet":3000000,"newWhConfirmed":1}],"byTeam":[]}"#
        guard let b = r.decode("DMS_XH_MKT_DECODE", API.XepHangMktBao.self, json) else { return }
        let xep = XepHangMktChu.xep(b.byMarketer)
        r.check("DMS_XH_MKT_HANG", xep.map(\.id) == ["m-b", "m-d", "m-a"])
        let a = b.byMarketer[0], bb = b.byMarketer[1]
        r.check("DMS_XH_MKT_TRUONG", XepHangMktChu.chu(a, "ve", hideMoney: false) == Fmt.int(12) && XepHangMktChu.chu(a, "new", hideMoney: false) == Fmt.int(4)
                && XepHangMktChu.chu(a, "dt", hideMoney: false) == Fmt.short(2400000) && XepHangMktChu.chu(a, "xnKho", hideMoney: false) == Fmt.int(3))
        r.check("DMS_XH_MKT_THIEU_KHO", bb.newWhConfirmed == nil && XepHangMktChu.chu(bb, "xnKho", hideMoney: false) == "—" && !XepHangMktChu.moDuoc(bb, "xnKho") && XepHangMktChu.moDuoc(bb, "ve"))
        r.check("DMS_XH_MKT_AN_TIEN", XepHangMktChu.chu(a, "dt", hideMoney: true) == "•••" && XepHangMktChu.chu(a, "new", hideMoney: true) == Fmt.int(4))
        r.check("DMS_XH_MKT_COT", XepHangMktChu.cot.map(\.ma) == ["ve", "new", "dt", "xnKho"])
        // 01/01/2027: đoạn giải thích chỉ còn trong nút "i", không mất chữ.
        r.check("DMS_XH_MKT_INFO", XepHangMktChu.info.body == XepHangMktChu.giaiThich && XepHangMktChu.info.body.contains("Kho XN") && XepHangMktChu.info.title == "Xếp hạng MKT · Hôm nay")
        r.check("DMS_XH_MKT_PATH", API.xepHangMktPath(ngay: "2027-01-01", pos: "", teamId: nil)
                == "/api/reports/marketing?start=2027-01-01&end=2027-01-01&posIds=&basis=created&stage=confirmed"
                && API.xepHangMktPath(ngay: "2027-01-01", pos: "p1", teamId: "t1").hasSuffix("&marketingTeamId=t1"))
        r.check("DMS_XH_MKT_DON_PATH", API.xepHangMktDonPath(ngay: "2027-01-01", pos: "p1", cell: "xnKho", marketerId: "m-a")
                == "/api/reports/marketing/don?start=2027-01-01&end=2027-01-01&posIds=p1&basis=created&stage=confirmed&cell=xnKho&row=m%3Am-a")
        let so = #"{"cell":"ve","kind":"phones","count":2,"money":0,"truncated":false,"orders":[],"phones":[{"phone":"09x","firstAt":"2027-01-01T01:00:00Z","seller":"Sale Mẫu","orders":2,"closed":true}]}"#
        let sb = try? JSONDecoder().decode(API.MktDonBao.self, from: Data(so.utf8))
        r.check("DMS_XH_MKT_SO_VE", sb?.kind == "phones" && sb?.phones?.first?.closed == true && sb?.orders?.isEmpty == true)
        // Việc 9: danh sách cuộc gọi mở từ khối "Cuộc gọi hôm nay" không lưu để mở lại (không đè kỳ chung).
        r.check("DMS_CSKH_CALLS_KY", !Route.callsKy(team: "cskh", ky: .today).restorable && Route.calls(team: "cskh").restorable)
    }
    /// 01/01/2027 (web 837b6024): "Cần note" đọc summary.can / can từng người; máy chủ cũ thiếu thì quá 20 ngày + chưa note.
    /// Tổng quan (cskh-badge over20), ô CSKH (summary.can) và danh sách canNote=1 (total) phải ra cùng một số.
    private static func canNote(_ r: inout Run) {
        let moi = #"{"total":9,"neverNoted":2,"over20":5,"can":3,"buyers":4,"purchased":0,"closedOrders":0,"closedNet":0}"#
        let cu = #"{"total":9,"neverNoted":2,"over20":5,"buyers":4,"purchased":0,"closedOrders":0,"closedNet":0}"#
        if let s = r.decode("CAN_SUMMARY_NEW", API.CareSummary.self, moi) {
            r.check("CAN_SUMMARY_USES_CAN", API.CanNote.so(s) == 3 && API.CanNote.coTruong(s))
        }
        if let s = r.decode("CAN_SUMMARY_OLD", API.CareSummary.self, cu) {
            r.check("CAN_SUMMARY_FALLBACK", API.CanNote.so(s) == 7 && !API.CanNote.coTruong(s))
        }
        let nvMoi = #"{"id":"a","name":"NV A","department":null,"assigned":10,"neverNoted":1,"over7":4,"over20":3,"notedToday":2,"can":2}"#
        let nvCu = #"{"id":"b","name":"NV B","department":null,"assigned":10,"neverNoted":1,"over7":4,"over20":3,"notedToday":2}"#
        if let a = r.decode("CAN_STAFF_NEW", API.CareStaff.self, nvMoi), let b = r.decode("CAN_STAFF_OLD", API.CareStaff.self, nvCu) {
            r.check("CAN_STAFF_USES_CAN", API.CanNote.so(a) == 2)
            r.check("CAN_STAFF_FALLBACK", API.CanNote.so(b) == 4)
            r.check("CAN_STAFF_SUM_MIXED", API.CanNote.tong([a, b]) == 6)
        }
        r.check("CAN_LABEL", API.CanNote.nhan == "Cần note")
        r.check("CAN_PATH_PARAM", API.carePath(assigned: "", sort: "note_old", minDays: 20, q: "", page: 1, canNote: true).hasSuffix("&canNote=1"))
        r.check("CAN_PATH_NO_PARAM", !API.carePath(assigned: "", sort: "note_old", minDays: 0, q: "", page: 1).contains("canNote"))
        r.check("CAN_DEMO_RULE", DemoMode.demoCanNote(daysSinceNote: 22, tags: ["Gentadox"]) && !DemoMode.demoCanNote(daysSinceNote: 22, tags: ["CB2 (Bencid + Glucan)"]) && !DemoMode.demoCanNote(daysSinceNote: 5, tags: ["Gentadox"]))
        for posScope in ["", "thuy-san", "bio-nano"] {
            let ma = posScope.isEmpty ? "ALL" : posScope
            if let badge = demoGet(&r, "CAN_BADGE_\(ma)", "/api/reports/cskh-badge?posIds=\(posScope)", as: API.CskhBadge.self),
               let care = demoGet(&r, "CAN_CARE_\(ma)", API.carePath(assigned: "", sort: "note_old", minDays: 0, q: "", page: 1, posIds: posScope.isEmpty ? [] : [posScope]), as: API.Care.self),
               let list = demoGet(&r, "CAN_LIST_\(ma)", API.carePath(assigned: "", sort: "note_old", minDays: 20, q: "", page: 1, posIds: posScope.isEmpty ? [] : [posScope], canNote: true), as: API.Care.self) {
                r.check("CAN_SUMMARY_PRESENT_\(ma)", care.summary.can != nil && care.staff.allSatisfy { $0.can != nil })
                r.check("CAN_BADGE_EQ_SUMMARY_\(ma)", Int(badge.over20) == Int(API.CanNote.so(care.summary)))
                r.check("CAN_LIST_EQ_SUMMARY_\(ma)", Int(list.total) == Int(API.CanNote.so(care.summary)))
                r.check("CAN_STAFF_SUM_EQ_\(ma)", Int(API.CanNote.tong(care.staff)) == Int(API.CanNote.so(care.summary)))
                r.check("CAN_LIST_ROWS_RULE_\(ma)", list.rows.allSatisfy { ($0.daysSinceNote ?? 99) >= 20 })
            }
        }
    }
    private static func marketingRank(_ r: inout Run) {
        let fields = API.MarketingRankRow.fields.map { "\"\($0)\":12" }.joined(separator: ",")
        let person = "\"marketerId\":\"m-a\",\"marketerName\":\"NV A\",\"marketingTeamName\":\"Team A\""
        let team = "\"marketingTeamId\":\"team-a\",\"marketingTeamName\":\"Team A\",\"marketerCount\":2"
        let full = "{\(fields)}"
        let json = "{\"summary\":\(full),\"byMarketer\":[{\(person),\(fields)}],\"byTeam\":[{\(team),\(fields)}],\"definitions\":{\"scope\":\"Số giả\"}}"
        if let d = r.decode("MKTR_FULL", API.MarketingRankReport.self, json) {
            r.check("MKTR_FIELDS", API.MarketingRankRow.fields.allSatisfy { d.summary.values[$0] == 12 && d.byMarketer.first?.values[$0] == 12 && d.byTeam.first?.values[$0] == 12 })
            r.check("MKTR_IDS", d.byMarketer.first?.id == "m-a" && d.byTeam.first?.id == "team-a" && d.byTeam.first?.marketerCount == 2)
            r.check("MKTR_RETURNED", MarketingRankSort.returned.value(d.summary) == 24)
        }
        let sparse = "{\"summary\":{},\"byMarketer\":[{\(person)}],\"byTeam\":[{\(team)}],\"definitions\":{}}"
        if let d = r.decode("MKTR_MISSING", API.MarketingRankReport.self, sparse) {
            r.check("MKTR_DEFAULTS", API.MarketingRankRow.fields.filter { !["confirmationRate", "deliveryRate", "averageOrder", "revenuePerPhone"].contains($0) }.allSatisfy { d.summary.values[$0] == 0 })
            r.check("MKTR_RATES", d.summary.values["confirmationRate"] == nil && d.summary.values["deliveryRate"] == nil)
        }
        let ignored = String(sparse.dropLast()) + ",\"recentOrders\":{\"unexpected\":[true]},\"marketerOptions\":false}"
        _ = r.decode("MKTR_IGNORE_ORDERS", API.MarketingRankReport.self, ignored)
        if let row = r.decode("MKTR_NULL", API.MarketingRankRow.self, #"{"net":null,"confirmationRate":null,"deliveryRate":null,"averageOrder":null,"revenuePerPhone":null,"marketerCount":null}"#) {
            r.check("MKTR_NULL_DEFAULTS", row.n("net") == 0 && row.marketerCount == 0 && row.values["confirmationRate"] == nil && row.values["deliveryRate"] == nil)
            r.check("MKTR_NULL_MONEY", row.values["averageOrder"] == nil && row.values["revenuePerPhone"] == nil && MarketingRankSort.aov.display(row) == "—" && MarketingRankSort.perPhone.display(row) == "—")
        }
        let path = API.marketingRankPath(start: "2026-10-01", end: "2026-10-12", pos: "pos-a", team: "__unassigned")
        r.check("MKTR_PATH", path.contains("posIds=pos-a&basis=confirmed&stage=confirmed&marketingTeamId=__unassigned") && !path.contains("marketerId="))
        r.check("MKTR_ALL", API.marketingRankPath(start: "a", end: "b", pos: "", team: nil).hasSuffix("marketingTeamId=__all"))
    }
    private static func staffDetail(_ r: inout Run) {
        let employee = #"{"sellerId":"staff-a","name":"NV A","orders":20,"closedOrders":13,"closedNet":30,"assignedOrders":30,"rate":60}"#
        let metric = #"{"orders":20,"closedOrders":13,"closedNet":30,"closedDiscount":0,"groups":{}}"#
        for newer in [false, true] {
            let extra = newer ? #", "rateTop":12,"rateDen":20"# : ""
            if let e = r.decode("NV_EMP", API.EmployeeRow.self, String(employee.dropLast()) + extra + "}") {
                r.check("NV_EMP_RATE", e.rateTop == (newer ? 12 : nil) && e.rateDen == (newer ? 20 : nil))
                r.check("NV_EMP_FRAC", e.rateFrac == MetricPrefs.shared.fraction(closed: newer ? 12 : 13, orders: 20, assignedOrders: newer ? 20 : 30))
            }
            if let m = r.decode("NV_METRICS", API.Metrics.self, String(metric.dropLast()) + extra + "}") {
                r.check("NV_METRICS_RATE", m.rateTop == (newer ? 12 : nil) && m.rateDen == (newer ? 20 : nil))
            }
        }
        let prefs = MetricPrefs.shared
        let legacy = prefs.fraction(closed: 13, orders: 20, assignedOrders: 30)
        r.check("NV_PARTIAL_TOP", prefs.fraction(top: 12, den: nil, closed: 13, orders: 20, assignedOrders: 30) == legacy)
        r.check("NV_PARTIAL_DEN", prefs.fraction(top: nil, den: 20, closed: 13, orders: 20, assignedOrders: 30) == legacy)
        r.check("NV_ZERO", prefs.fraction(top: 0, den: 0, closed: 13, orders: 20, assignedOrders: 30) == prefs.fraction(closed: 0, orders: 0, assignedOrders: 0))
        let summary = #"{"orders":20,"closedOrders":13,"closedNet":30,"averageOrder":12,"assignedOrders":30,"assignedHidden":false,"rate":60,"rateTop":12,"rateDen":20,"createdPhones":12,"assignedPhones":12}"#
        let order = #"{"id":"order-a","orderId":"12","posId":"pos-a","posName":"POS A","phone":"…","at":"2026-10-01T01:00:00Z","statusCode":0,"statusName":"Mới","group":"new","reason":"Chưa ghi lý do","reasonKind":"none","tags":[],"note":null,"marketerName":null,"net":30}"#
        for sparse in [false, true] {
            let note = sparse ? "" : #", "customerNote":{"text":"Số giả","by":"NV A","at":"2026-10-01T01:00:00Z"}"#
            let tags = sparse ? "" : #", "otherTags":[{"tag":"Team A","n":1}]"#
            let json = """
            {"person":{"sellerId":"staff-a","name":"NV A","department":"SALE"},"rateBase":"created","assignedVisible":true,
            "summary":\(sparse ? "null" : summary),"previousSummary":\(summary),"base":{"kind":"created","total":20,"closed":12,"open":8},
            "statuses":[{"key":"new","label":"Mới","n":8,"closed":false}],
            "reasons":[{"reason":"Chưa ghi lý do","kind":"none","n":8,"byStatus":{"new":8,"cancelled":0}}],"reasonsPartial":false,
            "orders":[\(String(order.dropLast()) + note + "}")],"hasMore":true,"definitions":{"closed":"Số giả"}\(tags)}
            """
            if let d = r.decode("NV_DETAIL", API.StaffDetailReport.self, json) {
                r.check("NV_DETAIL_SUMMARY", (d.summary == nil) == sparse && d.previousSummary?.rateTop == 12)
                r.check("NV_DETAIL_OPTIONAL", (d.orders.first?.customerNote == nil) == sparse && (d.otherTags == nil) == sparse)
                r.check("NV_DETAIL_BASE", d.base.open == 8 && d.reasons.first?.n == 8 && d.orders.first?.group == "new")
            }
        }
        let nullText = String(order.dropLast()) + #", "customerNote":{"text":null,"by":null,"at":"2026-10-01T01:00:00Z"}}"#
        if let o = r.decode("NV_NOTE_TEXT_NULL", API.StaffDetailReport.Order.self, nullText) {
            r.check("NV_NOTE_TEXT_HIDDEN", o.customerNote.flatMap { StaffDetailTerms.customerNote($0) } == nil)
        }
        let nullGroup = order.replacingOccurrences(of: #""group":"new""#, with: #""group":null"#)
        if let o = r.decode("NV_GROUP_NULL", API.StaffDetailReport.Order.self, nullGroup) {
            r.check("NV_GROUP_OPTIONAL", o.group == nil && o.statusName == "Mới")
        }
        let nullNote = String(order.dropLast()) + #", "customerNote":null}"#
        if let o = r.decode("NV_NOTE_NULL", API.StaffDetailReport.Order.self, nullNote) {
            r.check("NV_NOTE_OPTIONAL", o.customerNote == nil)
        }
        if let e = r.decode("NV_QUERY_EMP", API.EmployeeRow.self, employee) {
            let q = StaffDetailQuery.of(e, in: .init(period: .today, pos: "pos-a", team: "sale", product: "gentadox"), period: .today, hrTeam: "team-a")
            r.check("NV_QUERY", q.path.contains("sellerId=staff-a") && q.path.contains("hrTeam=team-a") && q.path.contains("productSegment=gentadox"))
            r.check("NV_NO_RESTORE", !Route.staffDetail(q).restorable && (try? JSONEncoder().encode(Route.staffDetail(q))) == nil)
        }
    }
    private static func emit(_ value: String) {
        FileHandle.standardOutput.write(Data((value + "\n").utf8))
    }

    private static let metrics = #"""
    "created":30,"createdClosed":12,"closed":12,"closedNet":30,
    "closeRate":null,"aov":null,"waiting":1
    """#
    private static let w1 = #"""
    "packed":10,"confirmedNotPacked":2,"cancelledBeforePack":0,"packedRate":null,
    "closedFromCreated":12,"closedFromEarlier":0,"createdOpen":30
    """#
    private static func table(_ r: inout Run) {
        // Hai giờ khác nhau để bắt trường bị đảo; khóa lạ vẫn được bỏ qua.
        let order = #"""
        {"id":"order-a","source_order_id":"12","pos_id":"pos-a","posName":"POS A",
        "created_at":"2026-10-01T01:00:00Z","first_confirmed_at":"2026-10-01T02:00:00Z",
        "confirmed_at":"2026-10-01T03:00:00Z","confirm_by_name":"NV A","net":30,
        "products":["SP A"],"extra":{"ignored":true}}
        """#
        for newer in [false, true] {
            let extra = newer ? "," + w1 : ""
            let total = ",\"staffTotal\":{\"people\":1," + metrics + extra + "}"
            let json = """
            {"period":{"start":"2026-10-01","end":"2026-10-12"},"team":"sale",
            "staff":[{"sellerId":"staff-a","name":"NV A","department":null,\(metrics)\(extra)}],
            "definitions":{"packed":"Đang đóng hàng","closed":"Đơn chốt","rate":"Tỷ lệ"},
            "orders":\(newer ? "[" + order + "]" : "null")\(total),"total":{"closed":30}}
            """
            let code = newer ? "PG_W1" : "PG_OLD"
            guard let t = r.decode(code, API.StaffTable.self, json), let s = t.staff.first else { continue }
            r.check(code + "_PERIOD", t.period.start == "2026-10-01" && t.period.end == "2026-10-12" && t.team == "sale")
            r.check(code + "_IDENTITY", s.sellerId == "staff-a" && s.id == "staff-a" && s.name == "NV A" && s.department == nil)
            r.check(code + "_NUMBERS", s.created == 30 && s.createdClosed == 12 && s.closed == 12 && s.closedNet == 30)
            r.check(code + "_CONFIRMED", s.waiting == 1)
            r.check(code + "_NULL", s.closeRate == nil && s.aov == nil && s.packedRate == nil)
            r.check(code + "_DEFINITIONS", t.definitions.packed == "Đang đóng hàng" && t.definitions.closed == "Đơn chốt" && t.definitions.rate == "Tỷ lệ")
            if newer {
                r.check(code + "_EXTRA", s.packed == 10 && s.confirmedNotPacked == 2 && s.cancelledBeforePack == 0 && s.packedRate == nil && s.closedFromCreated == 12 && s.closedFromEarlier == 0 && s.createdOpen == 30)
                r.check(code + "_SUM", t.staffTotal?.people == 1 && t.staffTotal?.closed == 12 && t.staffTotal?.created == 30 && t.staffTotal?.closedNet == 30)
                r.check(code + "_SUM_EXTRA", t.staffTotal?.packed == 10 && t.staffTotal?.confirmedNotPacked == 2 && t.staffTotal?.cancelledBeforePack == 0 && t.staffTotal?.packedRate == nil && t.staffTotal?.closedFromCreated == 12 && t.staffTotal?.closedFromEarlier == 0 && t.staffTotal?.createdOpen == 30)
                r.check(code + "_ORDERS", t.orders?.count == 1)
                if let o = t.orders?.first {
                    r.check("ORDER_ID", o.id == "order-a" && o.orderCode == "12" && o.posId == "pos-a" && o.posName == "POS A")
                    r.check("ORDER_CREATED", o.createdAt == "2026-10-01T01:00:00Z")
                    r.check("ORDER_CLOSED", o.closedAt == "2026-10-01T02:00:00Z")
                    r.check("ORDER_DETAILS", o.net == 30 && o.products == ["SP A"])
                }
            } else {
                r.check(code + "_SUM_MISSING_PACKED", t.staffTotal != nil && t.staffTotal?.packed == nil && t.staffTotal?.confirmedNotPacked == nil && t.staffTotal?.cancelledBeforePack == nil && t.staffTotal?.packedRate == nil && t.orders == nil)
                r.check(code + "_NO_EXTRA", s.packed == nil && s.confirmedNotPacked == nil && s.cancelledBeforePack == nil && s.packedRate == nil && s.closedFromCreated == nil && s.closedFromEarlier == nil && s.createdOpen == nil)
            }
        }
        let nullableOrder = #"""
        {"id":"order-b","source_order_id":"30","pos_id":"pos-a","posName":"POS A",
        "created_at":null,"first_confirmed_at":null,"confirmed_at":null,"confirm_by_name":null,"net":null,"products":[]}
        """#
        if let o = r.decode("ORDER_NULL", API.PGOrder.self, nullableOrder) {
            r.check("ORDER_NULL_VALUES", o.createdAt == nil && o.closedAt == nil && o.net == nil && o.products.isEmpty)
        }
        if let s = r.decode("PG_PACKED_RATE", API.StaffRow.self, """
        {"sellerId":"staff-a","name":"NV A",\(metrics),"packed":10,
        "confirmedNotPacked":2,"cancelledBeforePack":0,"packedRate":83.25}
        """) {
            r.check("PG_PACKED_RATE_VALUE", s.packed == 10 && s.confirmedNotPacked == 2 && s.cancelledBeforePack == 0 && s.packedRate == 83.25)
        }
        if let d = r.decode("PG_MISSING_DEFINITION", API.StaffDefinitions.self, #"{"closed":"Đơn chốt","rate":"Tỷ lệ"}"#) {
            r.check("PG_MISSING_DEFINITION_NIL", d.packed == nil)
        }
        // Các số tùy chọn bị thiếu cũng là nil, không mặc định thành 0.
        if let s = r.decode("PG_MISSING_RATES", API.StaffRow.self, """
        {"sellerId":"staff-a","name":"NV A","created":0,"createdClosed":0,"closed":0,"closedNet":0,
        "waiting":0}
        """) {
            r.check("PG_MISSING_VALUES", s.department == nil && s.closeRate == nil && s.packedRate == nil && s.packed == nil && s.confirmedNotPacked == nil && s.cancelledBeforePack == nil && s.aov == nil)
        }
    }

    private static let cell = #"{"closed":12,"closedNet":30,"created":30,"createdClosed":12,"closeRate":null}"#
    private static let series = #"{"current":[[12,30,30,12],[],[12]],"previous":[[0,0,0,0]]}"#
    private static let rate = #"{"current":[12,null,30],"previous":[null]}"#
    private static let chart = #"""
    {"len":3,"current":[{"closed":12,"closedNet":30,"closeRate":null,"cumClosed":30,"cumClosedNet":12},null,null],
    "previous":[{"closed":30,"closedNet":12,"closeRate":12,"cumClosed":12,"cumClosedNet":30},null,null]}
    """#
    private static func compare(_ r: inout Run) {
        // W2 và W5 độc lập: kiểm đủ bốn tổ hợp, không buộc máy chủ triển khai cùng lúc.
        for w2 in [false, true] {
            for w5 in [false, true] {
                let code = "CMP_\(w2 ? 1 : 0)_\(w5 ? 1 : 0)"
                let rateField = w2 ? ",\"seriesRate\":" + rate : ""
                let chartField = w5 ? ",\"chart\":" + chart : ""
                let totals = w2 ? ",\"rowsTotal\":{\"current\":" + cell + ",\"previous\":" + cell + ",\"series\":" + series + rateField + "}" : ""
                let json = """
                {"mode":"previous","step":1,"bucket":"hour","group":1,
                "period":{"start":"2026-10-12","end":"2026-10-12"},
                "compare":{"start":"2026-10-11","end":"2026-10-11","cutoff":\(w2 ? "\"12:30\"" : "null")},
                "current":{"total":\(cell)},"previous":{"total":\(cell)},
                "staff":[{"sellerId":"staff-a","current":\(cell),"previous":\(cell),"series":\(series)\(rateField)\(chartField)}]\(totals)\(chartField)}
                """
                guard let c = r.decode(code, API.StaffCompare.self, json), let s = c.staff.first else { continue }
                r.check(code + "_META", c.mode == "previous" && c.step == 1 && c.bucket == "hour" && c.group == 1)
                r.check(code + "_PERIOD", c.period.start == "2026-10-12" && c.compare.end == "2026-10-11")
                r.check(code + "_CUTOFF", c.compare.cutoff == (w2 ? "12:30" : nil))
                r.check(code + "_TOTALS", c.current.total.closed == 12 && c.previous.total.closedNet == 30 && c.current.total.created == 30 && c.previous.total.createdClosed == 12 && c.current.total.closeRate == nil)
                r.check(code + "_STAFF", s.id == "staff-a" && s.current.closed == 12 && s.previous.closedNet == 30 && s.current.closeRate == nil)
                r.check(code + "_SERIES", s.series.current == [[12,30,30,12],[],[12]] && s.series.previous == [[0,0,0,0]])
                r.check(code + "_RATE", w2 ? s.seriesRate?.current == [12,nil,30] && s.seriesRate?.previous == [nil] : s.seriesRate == nil)
                r.check(code + "_ROWS", w2 ? c.rowsTotal?.current.closed == 12 && c.rowsTotal?.previous.created == 30 && c.rowsTotal?.series.current == [[12,30,30,12],[],[12]] && c.rowsTotal?.seriesRate?.current == [12,nil,30] : c.rowsTotal == nil)
                r.check(code + "_CHART_PRESENT", (c.chart != nil) == w5 && (s.chart != nil) == w5)
                if w5 {
                    for (index, ch) in [c.chart, s.chart].enumerated() {
                        r.check(code + "_CHART_LEN_\(index)", ch?.len == 3 && ch?.current.count == 3 && ch?.previous.count == 3)
                        r.check(code + "_CHART_NULL_\(index)", ch?.current[1] == nil && ch?.current[2] == nil && ch?.previous[1] == nil)
                        r.check(code + "_POINT_\(index)", ch?.current[0]?.closed == 12 && ch?.current[0]?.closedNet == 30 && ch?.current[0]?.closeRate == nil && ch?.current[0]?.cumClosed == 30 && ch?.current[0]?.cumClosedNet == 12)
                        r.check(code + "_PREV_POINT_\(index)", ch?.previous[0]?.closed == 30 && ch?.previous[0]?.closedNet == 12 && ch?.previous[0]?.closeRate == 12 && ch?.previous[0]?.cumClosed == 12 && ch?.previous[0]?.cumClosedNet == 30)
                    }
                }
            }
        }
        if let c = r.decode("CMP_EXPLICIT_NULL", API.CmpStaff.self, """
        {"sellerId":"staff-a","current":\(cell),"previous":\(cell),"series":\(series),"seriesRate":null,"chart":null}
        """) {
            r.check("CMP_EXPLICIT_NULL_VALUES", c.chart == nil && c.seriesRate == nil)
        }
    }
    private static func teams(_ r: inout Run) {
        if let list = r.decode("TEAMS", API.HrTeamList.self, #"""
        {"teams":[{"id":"team-a","name":"Team A","office":null,"dept":"sale","people":12,"mentor":null},
        {"id":"team-b","name":"Team B","office":"CN A","dept":"cskh","people":30,"mentor":"NV A"}]}
        """#) {
            r.check("TEAMS_COUNT", list.teams.count == 2)
            if list.teams.count == 2 {
                r.check("TEAMS_NULL", list.teams[0].office == nil && list.teams[0].mentor == nil)
                r.check("TEAMS_FIRST", list.teams[0].id == "team-a" && list.teams[0].name == "Team A" && list.teams[0].dept == "sale" && list.teams[0].people == 12)
                r.check("TEAMS_SECOND", list.teams[1].office == "CN A" && list.teams[1].mentor == "NV A" && list.teams[1].dept == "cskh" && list.teams[1].people == 30)
            }
        }
        if let list = r.decode("TEAMS_EMPTY", API.HrTeamList.self, #"{"teams":[]}"#) {
            r.check("TEAMS_EMPTY_COUNT", list.teams.isEmpty)
        }
        // memberRefs (R3 Tiến độ tháng, cộng KPI người theo POS): có thì đọc, thiếu thì nil; team MKT có thể có id rỗng.
        if let list = r.decode("TEAMS_MEMBERS", API.HrTeamList.self, #"""
        {"teams":[{"id":"mkt_a","name":"MKT A","office":null,"dept":"mkt","people":2,"mentor":null,"members":["NV A","NV B"],"memberRefs":[{"id":"u1","name":"NV A"},{"id":"","name":"NV B"}],"group":null},
        {"id":"team-c","name":"Team C","office":null,"dept":"sale","people":1,"mentor":null}]}
        """#) {
            r.check("TEAMS_MEMBERS_COUNT", list.teams.count == 2)
            if list.teams.count == 2 {
                r.check("TEAMS_MEMBERS_REFS", list.teams[0].dept == "mkt" && list.teams[0].memberRefs?.map(\.id) == ["u1", ""] && list.teams[0].memberRefs?.last?.name == "NV B")
                r.check("TEAMS_MEMBERS_MISSING", list.teams[1].memberRefs == nil)
            }
        }
    }

    private static func paths(_ r: inout Run) {
        let posCases: [([String], String)] = [([], ""), (["pos-a"], "pos-a"), (["pos-a","pos-b"], "pos-a,pos-b")]
        for (p, pos) in posCases {
            for (team, by) in [("sale","seller"), ("cskh","care")] {
                for hr in [nil, "team-a"] as [String?] {
                    let suffix = hr == nil ? "" : "&hrTeam=team-a"
                    let expected = "/api/reports/product-groups?start=2026-10-01&end=2026-10-12&posIds=\(pos)&team=\(team)&dim=tag&basis=both&by=\(by)" + suffix
                    r.check("PATH_TABLE", API.staffTablePath(start: "2026-10-01", end: "2026-10-12", posIds: p, team: team, by: by, hrTeam: hr) == expected)
                    for packed in [false, true] {
                        let q = StaffOrderQuery(team: team, by: by, start: "2026-10-01", end: "2026-10-12", posIds: p, staffId: "staff-a", packed: packed, hrTeam: hr, title: "Đơn chốt")
                        r.check("PATH_ORDERS", API.staffOrdersPath(q) == expected + "&staffId=staff-a" + (packed ? "&packed=1" : ""))
                        r.check("QUERY_HASH", Set([q, q]).count == 1)
                    }
                    for (mode, levels) in [("previous",[1,2,3,4]), ("weekday",[1,2,3,4,8]), ("monthday",[1,2,3,6,12]), ("year",[1,2]), ("custom",[1])] {
                        let prefix = "/api/reports/staff-compare?start=2026-10-01&end=2026-10-12&posIds=\(pos)&team=\(team)&by=\(by)&mode=\(mode)"
                        for step in levels {
                            let range = mode == "custom" ? "&cstart=2026-09-01&cend=2026-09-12" : "&step=\(step)"
                            r.check("PATH_COMPARE", API.staffComparePath(start: "2026-10-01", end: "2026-10-12", posIds: p, team: team, by: by, mode: mode, step: step, cstart: "2026-09-01", cend: "2026-09-12", hrTeam: hr) == prefix + range + suffix)
                        }
                        if mode != "custom" {
                            r.check("PATH_INVALID_STEP", API.staffComparePath(start: "2026-10-01", end: "2026-10-12", posIds: p, team: team, by: by, mode: mode, step: 30, hrTeam: hr) == prefix + "&step=1" + suffix)
                        }
                    }
                }
            }
        }
        r.check("PATH_EMPTY_TEAM", API.staffTablePath(start: "2026-10-01", end: "2026-10-12", posIds: [], team: "sale", by: "seller", hrTeam: "") == "/api/reports/product-groups?start=2026-10-01&end=2026-10-12&posIds=&team=sale&dim=tag&basis=both&by=seller")
        let encoded = StaffOrderQuery(team: "sale", by: "seller", start: "2026-10-01", end: "2026-10-12", posIds: ["pos&a", "pos+b"], staffId: "staff=a&b#c", packed: true, hrTeam: "team a&b", title: "Đơn chốt")
        r.check("PATH_ENCODE", API.staffOrdersPath(encoded) == "/api/reports/product-groups?start=2026-10-01&end=2026-10-12&posIds=pos%26a,pos%2Bb&team=sale&dim=tag&basis=both&by=seller&hrTeam=team%20a%26b&staffId=staff%3Da%26b%23c&packed=1")
        r.check("PATH_CUSTOM_NO_DATES", API.staffComparePath(start: "2026-10-01", end: "2026-10-12", posIds: [], team: "sale", by: "seller", mode: "custom", step: 30) == "/api/reports/staff-compare?start=2026-10-01&end=2026-10-12&posIds=&team=sale&by=seller&mode=custom&cstart=&cend=")
    }

    private static func demoGet<T: Decodable>(_ r: inout Run, _ code: String, _ path: String, as type: T.Type) -> T? {
        guard let url = URL(string: path, relativeTo: URL(string: "https://posmegatech.com")!) else {
            r.check(code, false)
            return nil
        }
        let reply = DemoMode.offlineSeedReply(for: URLRequest(url: url))
        guard reply.status == 200 else {
            r.check(code, false)
            return nil
        }
        do {
            let decoded = try JSONDecoder().decode(type, from: reply.data)
            r.check(code, true)
            return decoded
        } catch {
            r.check(code, false)
            return nil
        }
    }

    private static func demoWorldLan2(_ r: inout Run) {
        // 1. S11.5: Đồng nhất danh tính tài khoản Demo
        if let me = demoGet(&r, "L2_ME", "/api/auth/me", as: API.Me.self),
           let prof = demoGet(&r, "L2_PROFILE", "/api/app/ca-nhan", as: API.MyProfilePhase1.self) {
            r.check("L2_IDENTITY_MATCH", me.displayName == prof.displayName && me.role == prof.role && me.email == prof.email)
        }

        let today = VNDate.string(.now)
        let weekStart = VNDate.string(VNDate.add(-6))
        let monthStart = String(today.prefix(7)) + "-01"

        // 2. S10.1, S10.2, S10.4: Đối chiếu khớp số Tổng == Σ phần, % == 100%, lọc 1 POS trên 3 kỳ
        let scopes: [(String, String, String, String)] = [
            ("TODAY_ALL", today, today, ""),
            ("WEEK_ALL", weekStart, today, ""),
            ("MONTH_ALL", monthStart, today, ""),
            ("MONTH_1POS", monthStart, today, "sieu-vo-gao")
        ]
        for (tag, s, e, pos) in scopes {
            if let ov = demoGet(&r, "L2_OV_\(tag)", "/api/reports/overview?start=\(s)&end=\(e)&posIds=\(pos)&team=all", as: API.Overview.self),
               let sec = demoGet(&r, "L2_SEC_\(tag)", "/api/reports/sections?start=\(s)&end=\(e)&posIds=\(pos)", as: API.Sections.self) {
                let t = ov.current.total
                let secSum = sec.sale.net + sec.cskh.net
                let posSum = ov.current.byPos.reduce(0.0) { $0 + $1.closedNet }
                let serSum = (ov.current.series ?? []).reduce(0.0) { $0 + $1.closedNet }
                let grpSum = ["new", "confirmed", "shipping", "delivered", "returned", "cancelled"].reduce(0.0) { $0 + (t.groups[$1]?.orders ?? 0) }
                r.check("L2_NET_MATCH_\(tag)", abs(t.closedNet - secSum) < 1 && abs(t.closedNet - posSum) < 1 && abs(t.closedNet - serSum) < 1)
                r.check("L2_GRP_100_\(tag)", abs(grpSum - t.orders) < 0.01)
                if !pos.isEmpty {
                    r.check("L2_1POS_ONLY_\(tag)", ov.current.byPos.count == 1 && ov.current.byPos.first?.posId == pos)
                }
            }
        }

        // Bản 23 (C): bot báo cáo đọc từ web.
        do {
            let ds = try? JSONDecoder().decode(BotDanhSach.self, from: Data(BotDemo.mauGet.utf8))
            r.check("C_BOT_DOC", ds?.bots.count == 8 && ds?.coIm == false && ds?.imDen == nil && (ds?.danhMuc?.hinh.isEmpty == false))
            var obj = (try? JSONSerialization.jsonObject(with: Data(BotDemo.mauGet.utf8))) as? [String: Any] ?? [:]
            obj["imDen"] = NSNull()
            let coIm = (try? JSONSerialization.data(withJSONObject: obj)).flatMap { try? JSONDecoder().decode(BotDanhSach.self, from: $0) }
            r.check("C_BOT_IM_KHOA", coIm?.coIm == true && coIm?.imDen == nil)
            if let b = ds?.bots.first(where: { $0.id == "sale" }) {
                var c = b.caiDat
                c.gio = nil
                let j = c.json
                r.check("C_BOT_JSON", j["gio"] is NSNull && (j["mau"] as? String) == b.caiDat.mau && j.keys.count >= b.caiDat.raw.count)
                c.gio = ["08:00", "15:00"]
                r.check("C_BOT_JSON_GIO", (c.json["gio"] as? [String]) == ["08:00", "15:00"])
            } else { r.check("C_BOT_JSON", false) }
            r.check("C_BOT_GON", BotGio.gon("08:00") == "8h" && BotGio.gon("09:30") == "9h30" && BotGio.gon("15:00") == "15h")
            let the = #"{"loai":"sale","tieuDe":"T","muc":[{"id":"so","kieu":"o","ten":"","o":[{"nhan":"A","so":"1","phan":"a"},{"nhan":"B","so":"2","phan":"b"},{"nhan":"C","so":"3"}]},{"id":"x","kieu":"dong","ten":"X","dong":[]},{"id":"y","kieu":"dong","ten":"Y","dong":[]},{"id":"la","kieu":"dong","ten":"L","dong":[]}]}"#
            if let bc = try? JSONDecoder().decode(BaoCao.self, from: Data(the.utf8)) {
                let loc = BotLoc.the(bc, bat: ["y", "a", "x"], danhMuc: ["a", "b", "x", "y"])
                r.check("C_BOT_LOC", loc.muc.map(\.id) == ["so", "y", "x", "la"] && loc.muc.first?.o?.map(\.nhan) == ["A", "C"])
                r.check("C_BOT_LOC_MOT", BotLoc.motMuc(bc, "b").muc.first?.o?.map(\.nhan) == ["B"] && BotLoc.motMuc(bc, "x").muc.map(\.id) == ["x"])
            } else { r.check("C_BOT_LOC", false) }
            if let b = ds?.bots.first(where: { $0.id == "sale" }) {
                var x = b
                x.caiDat.bat = false
                r.check("C_BOT_KE_TIEP", BotGio.keTiep(b, lich: ds?.lich) != nil && BotGio.keTiep(x, lich: ds?.lich) == nil)
            }
            // guiSep là công tắc lịch chung gửi báo cáo, không phải "chủ hệ thống luôn nhận": không cộng thêm người.
            if var d = ds, let sale = d.bots.first(where: { $0.id == "sale" }), let viec = d.bots.first(where: { $0.id == "viec" }) {
                r.check("C_BOT_SO_NGUOI", d.soNguoi("sale") == 2 && d.soNhanDuoc("viec") == 2 && d.soNguoi("viec") == 3)
                r.check("C_BOT_DANG_CHAY", d.trangThai(sale) == nil)
                d.lich?.guiSep = false
                r.check("C_BOT_LICH_TAT", d.trangThai(sale)?.chu == "Lịch chung đang tắt" && d.trangThai(viec) == nil && d.soNguoi("sale") == 2)
                var tat = sale
                tat.caiDat.bat = false
                r.check("C_BOT_TAT_TRUOC", d.trangThai(tat)?.chu == "Đang tắt")
                d.lich?.guiSep = true
                d.nguoi = d.nguoi.map { var p = $0; if p.bots.contains("sale") { p.qua = "chua-mo-app" }; return p }
                r.check("C_BOT_CHUA_AI", d.trangThai(sale)?.chu == "Chưa ai nhận" && d.soNguoi("sale") == 2)
                d.lich?.guiSep = nil
                d.nguoi = d.nguoi.map { var p = $0; if p.bots.contains("sale") { p.qua = "zalo" }; return p }
                r.check("C_BOT_ZALO_NHAN", d.trangThai(sale) == nil)
                // Cùng nghĩa QUA trên web (giao-viec-bot-view.tsx).
                func ly(_ q: String) -> String? {
                    let js = #"{"id":"x","ten":"A","qua":"\#(q)","bots":["sale"]}"#
                    return (try? JSONDecoder().decode(BotNguoi.self, from: Data(js.utf8)))?.viSaoChuaNhan
                }
                r.check("C_BOT_QUA_CHUA_MO_APP", ly("chua-mo-app") == "chưa bật nhận trong app, chưa nhận được")
                r.check("C_BOT_QUA_CHUA_TAI_KHOAN", ly("chua-tai-khoan") == "chưa gắn tài khoản web, chưa nhận được")
                r.check("C_BOT_QUA_CHUA_NOI", ly("chua-noi") == "chưa nối, chưa nhận được")
                r.check("C_BOT_QUA_APP_ZALO", ly("app") == nil && ly("zalo") == nil)
            } else { r.check("C_BOT_SO_NGUOI", false) }
        }

        // Bản 24: Quét voucher — giải mã chữ QR, ô gõ tay, chọn màu và nút theo dữ liệu máy chủ (số ảo).
        do {
            // Bộ lọc QR như laQrVoucher (web 59628fff): "XX-YY-" + đúng 6 ký tự, hoặc đúng 6 ký tự; có cả chữ lẫn số.
            r.check("V_QR_BO", VoucherMa.tuQR("  AO-QT-TOT001\n") == "AO-QT-TOT001" && VoucherMa.tuQR("ao-qt-tot001") == "ao-qt-tot001")
            r.check("V_QR_6_KY_TU", VoucherMa.laQrVoucher("TOT001") && VoucherMa.laQrVoucher(" r9j3ux "))
            r.check("V_QR_THIEU_THUA", !VoucherMa.laQrVoucher("TOT01") && !VoucherMa.laQrVoucher("TOT0012") && !VoucherMa.laQrVoucher("AO-QT-TOT01") && !VoucherMa.laQrVoucher("AO-QT-TOT0012"))
            r.check("V_QR_CHU_LAN_SO", !VoucherMa.laQrVoucher("ABCDEF") && !VoucherMa.laQrVoucher("123456") && !VoucherMa.laQrVoucher("AO-QT-ABCDEF") && !VoucherMa.laQrVoucher("AO-QT-123456"))
            r.check("V_QR_VAN_DON", !VoucherMa.laQrVoucher("SPXVN0123456789") && !VoucherMa.laQrVoucher("GHN-12AB34CD"))
            // 2/1: đầu mã điện tử không cố định độ dài (đợt đầu 4 ký tự), có thể nhiều đoạn; SĐT có gạch không nhận.
            r.check("V_QR_DAU_MA_TUY_DAI", VoucherMa.laQrVoucher("AB12-Q3M8VT") && VoucherMa.laQrVoucher("X-Q3M8VT") && VoucherMa.laQrVoucher("ABCDEFGH1-QQ-Q3M8VT") && !VoucherMa.laQrVoucher("0901-234-567890"))
            r.check("V_QR_SDT", !VoucherMa.laQrVoucher("0901234567") && !VoucherMa.laQrVoucher("+84901234567"))
            r.check("V_QR_LINK", VoucherMa.tuQR("https://vi-du.vn/v?ma=AO-QT-TOT001") == nil && VoucherMa.tuQR("AO-QT/TOT001") == nil && VoucherMa.tuQR("AO:QT-TOT001") == nil)
            r.check("V_QR_KY_TU_LA", !VoucherMa.laQrVoucher("TOT-01") && !VoucherMa.laQrVoucher("TÔT001") && !VoucherMa.laQrVoucher("AO-QT-TOT 01"))
            // Bản 28: camera đọc cả khung hình; nhiều tờ cạnh nhau thì nhận tờ ở giữa, tờ ngoài vùng giữa chỉ nhắc đưa vào.
            func m(_ c: String, _ x: CGFloat, _ y: CGFloat) -> VoucherNgam.Ma { .init(chu: c, x: x, y: y) }
            do {
                func b(_ js: String) -> VoucherBoDs? { try? JSONDecoder().decode(VoucherBoDs.self, from: Data(js.utf8)) }
                let du = b(#"{"bat":true,"homNay":"2026-12-26","sua":true,"bo":[{"id":1,"ten":"Bộ quà mẫu A","han":"2027-03-31","conNgay":95},{"id":2,"ten":"Bộ quà mẫu B","han":"2027-03-31","conNgay":95}]}"#)
                r.check("V28_HAN_GET", du?.hien == true && du?.sua == true && du?.bo.count == 2 && VoucherHan.cungHan(du?.bo ?? []))
                let tat = b(#"{"bat":false}"#)
                r.check("V28_HAN_TAT", tat != nil && tat?.hien == false && tat?.sua == false)
                let sai = b(#"{"bat":true,"sua":"co","bo":[{"id":"3","han":"2027-01-15","conNgay":"x"},{"id":4,"ten":"B","han":"31/03/2027","conNgay":2},{"ten":"C","han":"2027-02-01"},7]}"#)
                r.check("V28_HAN_SAI_KIEU", sai?.sua == false && sai?.bo.map(\.id) == [3] && sai?.bo.first?.ten == "Loại quà 3" && sai?.bo.first?.conNgay == 0 && b(#"{"bo":null}"#)?.hien == false)
                r.check("V28_HAN_CHU", VoucherHan.dong(VoucherBo(id: 1, ten: "A", han: "2027-03-31", conNgay: 95)) == "Đến hết 31/03/2027 · còn 95 ngày"
                    && VoucherHan.conLai(-3) == "đã hết hạn" && VoucherHan.conLai(0) == "hôm nay là ngày cuối"
                    && !VoucherHan.cungHan([VoucherBo(id: 1, ten: "A", han: "2027-03-31", conNgay: 1), VoucherBo(id: 2, ten: "B", han: "2027-01-15", conNgay: 1)]))
                let t1 = VoucherHan.than(han: "2027-03-31", bo: nil), t2 = VoucherHan.than(han: "2027-03-31", bo: 2)
                r.check("V28_HAN_THAN", t1.count == 2 && t1["action"] as? String == "doi_han" && t1["han"] as? String == "2027-03-31" && t1["bo"] == nil && t2["bo"] as? Int == 2)
                // 00:30 ngày 31/03 giờ VN = 17:30 ngày 30/03 giờ UTC: vẫn gửi 2027-03-31.
                var utc = Calendar(identifier: .gregorian); utc.timeZone = TimeZone(identifier: "UTC")!
                let d = utc.date(from: DateComponents(year: 2027, month: 3, day: 30, hour: 17, minute: 30))!
                var la = Calendar(identifier: .gregorian); la.timeZone = TimeZone(identifier: "America/Los_Angeles")!
                let d2 = la.date(from: DateComponents(year: 2027, month: 3, day: 31, hour: 20))!
                r.check("V28_HAN_MUI_GIO", VoucherHan.chu(d) == "2027-03-31" && VoucherHan.chu(d2) == "2027-04-01" && VoucherHan.chu(VoucherHan.tuChu("2027-03-31")!) == "2027-03-31"
                    && VoucherHan.tuChu("2027-02-30") == nil && VoucherHan.hien("2027-03-31") == "31/03/2027")
                let (j, st) = VoucherDemo.reply(path: "/api/voucher/bo", method: "GET", q: [:], body: [:])
                let ao = (try? JSONSerialization.data(withJSONObject: j)).flatMap { try? JSONDecoder().decode(VoucherBoDs.self, from: $0) }
                r.check("V28_HAN_DEMO", st == 200 && ao?.hien == true && ao?.bo.count == 2)
                r.check("V28_HAN_CANH_BAO", VoucherHan.canhBao(moi: "2026-12-01", homNay: "2026-12-26", dangDung: ["2027-03-31"]) == [.daQua, .somHon]
                    && VoucherHan.canhBao(moi: "2027-04-30", homNay: "2026-12-26", dangDung: ["2027-03-31"]).isEmpty
                    && VoucherHan.canhBao(moi: "2027-02-01", homNay: "2026-12-26", dangDung: ["2027-01-15"]).isEmpty)
            }
            r.check("V28_GIUA", VoucherNgam.xet([m("AO-QT-TOT001", 0.5, 0.5)]) == .voucher("AO-QT-TOT001"))
            r.check("V28_GAN_TAM", VoucherNgam.xet([m("AO-QT-TOT001", 0.7, 0.6), m("AO-QT-CHU004", 0.45, 0.52)]) == .voucher("AO-QT-CHU004"))
            r.check("V28_MEP_VUNG", VoucherNgam.xet([m("AO-QT-TOT001", 0.8, 0.2)]) == .voucher("AO-QT-TOT001") && VoucherNgam.xet([m("AO-QT-TOT001", 0.85, 0.5)]) == .ngoai)
            r.check("V28_NGOAI", VoucherNgam.xet([m("AO-QT-TOT001", 0.95, 0.5)]) == .ngoai && VoucherNgam.xet([m("AO-QT-TOT001", 0.5, -0.2)]) == .ngoai)
            r.check("V28_LA_GIUA", VoucherNgam.xet([m("https://vi-du.vn", 0.5, 0.5)]) == .la("https://vi-du.vn"))
            r.check("V28_LA_NGOAI_BO", VoucherNgam.xet([m("https://vi-du.vn", 0.95, 0.5)]) == .khong && VoucherNgam.xet([]) == .khong)
            r.check("V28_UU_TIEN_VOUCHER", VoucherNgam.xet([m("https://vi-du.vn", 0.5, 0.5), m("AO-QT-TOT001", 0.6, 0.6)]) == .voucher("AO-QT-TOT001"))
            r.check("V28_VOUCHER_NGOAI_LA_GIUA", VoucherNgam.xet([m("https://vi-du.vn", 0.5, 0.5), m("AO-QT-TOT001", 0.95, 0.5)]) == .ngoai)
            // Ô gõ tay như mucGo (web): đủ 6 ký tự cuối hoặc đủ số điện thoại; có dấu từ 3 ký tự thì vẫn hỏi để máy chủ nhắc.
            r.check("V_GO_DU", VoucherMa.mucGo("tot001") == 2 && VoucherMa.mucGo("AO-QT-TOT001") == 2 && VoucherMa.mucGo("0901 234 567") == 2)
            r.check("V_GO_CHUA_DU", VoucherMa.mucGo("TOT01") == 0 && VoucherMa.mucGo("09012") == 0 && VoucherMa.mucGo("") == 0)
            r.check("V_GO_CO_DAU", VoucherMa.mucGo("R9J3Ũ") == 1 && VoucherMa.duGo("R9J3Ũ") && !VoucherMa.duGo("AB"))
            r.check("V_LOC_DON", VoucherMa.locDon("12 34-5a") == "12345")
            r.check("V_MAU", VoucherMau(may: "tot") == .tot && VoucherMau(may: "luu_y") == .luuY && VoucherMau(may: "xau") == .xau
                    && VoucherMau(may: "thuong") == .thuong && VoucherMau(may: nil) == .thuong && VoucherMau(may: "do") == .thuong)
            func k(_ js: String) -> VoucherKiem? { try? JSONDecoder().decode(VoucherKiem.self, from: Data(js.utf8)) }
            let tot = k(#"{"mau":"tot","tieuDe":"Dùng được","dong":["Quà: Bộ quà mẫu A","Hạn dùng tới 31/03/2027"],"ma":"AO-QT-TOT001","ghiChu":"Ghi chú mẫu","phatDuoc":false}"#)
            r.check("V_KIEM_DOC", tot?.tieuDe == "Dùng được" && tot?.dong.count == 2 && tot?.kieu == .tot && tot?.coGhiChu == true && tot?.choPhat == false)
            let chua = k(#"{"mau":"luu_y","tieuDe":"Chưa phát","dong":["Chưa gắn đơn"],"ma":"AO-QT-CHU004","ghiChu":null,"phatDuoc":true}"#)
            r.check("V_KIEM_CHO_PHAT", chua?.choPhat == true && chua?.coGhiChu == false && chua?.kieu == .luuY)
            // Nút "Chép ghi chú đơn": chỉ khi ghiChu khác null VÀ phatDuoc = false.
            let chuaCoGhi = k(#"{"mau":"luu_y","tieuDe":"Chưa phát","dong":[],"ma":"AO-QT-CHU004","ghiChu":"Ghi chú mẫu","phatDuoc":true}"#)
            r.check("V_CHEP_THEO_PHAT_DUOC", chuaCoGhi?.coGhiChu == false && chuaCoGhi?.choPhat == true && tot?.coGhiChu == true)
            let khongMa = k(#"{"mau":"luu_y","tieuDe":"Chưa phát","dong":[],"ma":null,"ghiChu":"   ","phatDuoc":true}"#)
            r.check("V_KIEM_PHAT_KHONG_MA", khongMa?.choPhat == false && khongMa?.coGhiChu == false)
            let la = k(#"{"mau":"tim","tieuDe":"Không có mã này","dong":["Dòng 1",5,null,"Dòng 2"]}"#)
            r.check("V_KIEM_THIEU_TRUONG", la?.kieu == .thuong && la?.dong == ["Dòng 1", "Dòng 2"] && la?.ma == nil && la?.phatDuoc == false)
            func p(_ js: String) -> VoucherPhat? { try? JSONDecoder().decode(VoucherPhat.self, from: Data(js.utf8)) }
            let chon = p(#"{"ok":false,"mau":"luu_y","tieuDe":"Chọn cửa hàng","dong":[],"chonPos":[{"pos":"pos-a","ten":"Cửa hàng mẫu A","khach":"Khách Mẫu 1"},{"pos":"pos-b","ten":"Cửa hàng mẫu B","khach":null}]}"#)
            r.check("V_PHAT_CHON_POS", chon?.phaiChonPos == true && chon?.chonPos?.map(\.pos) == ["pos-a", "pos-b"] && chon?.chonPos?.last?.khach == nil)
            let xong = p(#"{"ok":true,"mau":"tot","tieuDe":"Đã phát tờ này","dong":["Gắn với đơn 12345."],"chonPos":null}"#)
            r.check("V_PHAT_XONG", xong?.ok == true && xong?.phaiChonPos == false && xong?.dong.count == 1 && xong?.goDuoc == false)
            // Gỡ tờ phát nhầm: có `to` thì hiện nút gỡ; gửi { to, huy: true }.
            let coTo = p(#"{"ok":true,"mau":"tot","tieuDe":"Đã phát tờ này","dong":[],"chonPos":null,"to":"to-ao-chu004"}"#)
            r.check("V_PHAT_CO_TO", coTo?.to == "to-ao-chu004" && coTo?.goDuoc == true)
            let hongTo = p(#"{"ok":false,"mau":"xau","tieuDe":"Không phát được","dong":[],"chonPos":null,"to":"to-ao-chu004"}"#)
            r.check("V_GO_CHI_KHI_OK", hongTo?.goDuoc == false)
            let (g0, _) = VoucherDemo.reply(path: "/api/voucher/phat", method: "POST", q: [:], body: ["ma": "AO-QT-CHU004", "don": "12345"])
            let (g1, _) = VoucherDemo.reply(path: "/api/voucher/phat", method: "POST", q: [:], body: ["to": "to-ao-chu004", "huy": true])
            let (g2, _) = VoucherDemo.reply(path: "/api/voucher/phat", method: "POST", q: [:], body: ["to": "to-ao-chu004", "huy": true])
            let (g3, _) = VoucherDemo.reply(path: "/api/voucher/kiem", method: "GET", q: ["q": "CHU004"], body: [:])
            r.check("V_GO_TO", (g0 as? [String: Any])?["to"] as? String == "to-ao-chu004" && (g1 as? [String: Any])?["ok"] as? Bool == true
                    && (g2 as? [String: Any])?["ok"] as? Bool == true && (g3 as? [String: Any])?["phatDuoc"] as? Bool == true)
            // Gỡ lần hai: ok kèm "Tờ số N đang chưa phát" là xong, không báo lỗi.
            let (g4, _) = VoucherDemo.reply(path: "/api/voucher/phat", method: "POST", q: [:], body: ["to": "to-ao-chu004", "huy": true])
            let lan2 = (try? JSONSerialization.data(withJSONObject: g4)).flatMap { try? JSONDecoder().decode(VoucherPhat.self, from: $0) }
            r.check("V_GO_LAN_HAI", lan2?.ok == true && lan2?.tieuDe == "Tờ số 4 đang chưa phát")
            // chonPos chỉ một cửa hàng vẫn hỏi, không tự chọn.
            let mot = p(#"{"ok":false,"mau":"luu_y","tieuDe":"Đơn này tạo quá 30 ngày","dong":[],"chonPos":[{"pos":"pos-a","ten":"Cửa hàng mẫu A","khach":"Khách Mẫu 1"}]}"#)
            r.check("V_CHON_POS_MOT", mot?.phaiChonPos == true && mot?.chonPos?.count == 1)
            // canSua: "ma" lấy tờ khác, "don" bôi đen ô số đơn, thiếu hay lạ thì bỏ qua.
            let suaMa = p(#"{"ok":false,"mau":"xau","tieuDe":"Tờ này không dùng được","dong":[],"chonPos":null,"canSua":"ma"}"#)
            let suaDon = p(#"{"ok":false,"mau":"xau","tieuDe":"Không thấy đơn","dong":[],"chonPos":null,"canSua":"don"}"#)
            let suaLa = p(#"{"ok":false,"mau":"xau","tieuDe":"x","dong":[],"canSua":"khac"}"#)
            let suaSai = p(#"{"ok":false,"mau":"xau","tieuDe":"x","dong":[],"canSua":3}"#)
            r.check("V_CAN_SUA", suaMa?.layToKhac == true && suaMa?.suaDon == false && suaDon?.suaDon == true && suaDon?.layToKhac == false
                    && suaLa?.layToKhac == false && suaLa?.suaDon == false && suaSai?.canSua == nil && xong?.canSua == nil)
            // Mất mạng, máy chủ bận: "Chưa nhận được trả lời" + "Mạng chập chờn…", bấm lại được; 4xx thì câu của máy chủ.
            let mang = VoucherLoi.kiem(URLError(.notConnectedToInternet)), ban = VoucherLoi.phat(API.APIError(message: "x", status: 503))
            let tuChoi = VoucherLoi.phat(API.APIError(message: "Mỗi lần chỉ kiểm một mã", status: 400))
            r.check("V_MAT_MANG", mang.tieuDe == "Chưa nhận được trả lời" && mang.dong == ["Mạng chập chờn. Bấm lại sau vài giây."] && mang.kieu == .xau
                    && ban.tieuDe == "Chưa nhận được trả lời" && tuChoi.tieuDe == "Chưa gửi được" && tuChoi.dong == ["Mỗi lần chỉ kiểm một mã"])
            // Khoá lượt: câu trả lời về muộn của lượt cũ không hiện đè lên tờ sau.
            var luot = VoucherLuot()
            let l1 = luot.moi(); let l2 = luot.moi()
            r.check("V_LUOT_TRE", !luot.conLa(l1) && luot.conLa(l2))
            r.check("V_DEMO_DUOI", VoucherDemo.duoi("ao-qt-tot001") == "TOT001" && VoucherDemo.duoi("TOT001") == "TOT001")
            // Bản 30: đính cho khách + lịch sử tờ (api.md bản 1, 28/12).
            let chuaDung = k(#"{"mau":"tot","tieuDe":"Chưa dùng, đính được cho khách","dong":["Tặng quà mẫu"],"ma":"AO-QT-DIN005","ghiChu":null,"phatDuoc":false,"ketQua":"chua_dung","to":"1-5","dinhDuoc":true,"goDuoc":false,"goNhac":null,"dinh":null}"#)
            r.check("V30_KIEM_DINH_DUOC", chuaDung?.choDinh == true && chuaDung?.to == "1-5" && chuaDung?.ketQua == "chua_dung" && chuaDung?.dinh == nil && chuaDung?.choPhat == false)
            let daDung = k(#"{"mau":"xau","tieuDe":"Đã dùng","dong":[],"ma":"AO-QT-DIN005","ketQua":"da_dung","to":"1-5","dinhDuoc":false,"goDuoc":false,"goNhac":"Nhờ chủ hệ thống hoặc giám đốc","dinh":{"khach":null,"sdt":null,"choDon":true,"don":null,"ngay":"2026-12-28","gio":"10:32","ai":null}}"#)
            r.check("V30_KIEM_DA_DUNG_CHE", daDung?.choDinh == false && daDung?.goNhac == "Nhờ chủ hệ thống hoặc giám đốc" && daDung?.dinh?.choDon == true
                    && daDung?.dinh?.dongHien == ["Đang chờ đơn: đơn về web thì tự gắn", "Đính lúc 10:32 28/12/2026"])
            r.check("V30_KIEM_CU", tot?.choDinh == false && tot?.to == nil && tot?.goDuoc == false)
            func tk(_ js: String) -> VoucherTimKhach? { try? JSONDecoder().decode(VoucherTimKhach.self, from: Data(js.utf8)) }
            let tim = tk(#"{"khach":[{"ref":"r1","ten":"Khách Mẫu 1","sdt":"090•••111","tenPos":"Cửa hàng A","don":[{"id":"a:1","so":"1","gio":"09:15","trangThai":"Mới"},{"so":"thiếu id"}]},{"ten":"thiếu ref"}],"soMoi":null,"goiY":null}"#)
            r.check("V30_TIM_KHACH", tim?.khach.count == 1 && tim?.khach.first?.don.map(\.id) == ["a:1"] && tim?.soMoi == nil)
            let moi = tk(#"{"khach":[],"soMoi":{"sdt":"0900000001","pos":[{"pos":"a","ten":"Cửa hàng A"}]},"goiY":null}"#)
            r.check("V30_SO_MOI", moi?.soMoi?.sdt == "0900000001" && moi?.soMoi?.pos.first?.pos == "a")
            r.check("V30_TIM_DU", VoucherTim.du("432") && !VoucherTim.du("43") && VoucherTim.du("Lan") && !VoucherTim.du("L") && VoucherTim.du("Ng"))
            func dk(_ js: String) -> VoucherDinhKQ? { try? JSONDecoder().decode(VoucherDinhKQ.self, from: Data(js.utf8)) }
            let dOk = dk(#"{"ok":true,"mau":"tot","tieuDe":"Đã đính","dong":["x"],"to":"1-5","canSua":null,"chonDon":null,"goDuoc":true,"goNhac":null,"dinh":{"khach":"Khách Mẫu 1","sdt":"090•••111","choDon":false,"don":"5001","ngay":"2026-12-28","gio":"10:32","ai":"NV Mẫu"}}"#)
            r.check("V30_DINH_OK", dOk?.ok == true && dOk?.goDuoc == true && dOk?.dinh?.dongHien.first == "Khách: Khách Mẫu 1 · 090•••111" && dOk?.dinh?.don == "5001")
            let dDon = dk(#"{"ok":false,"mau":"luu_y","tieuDe":"Chọn đơn","dong":[],"canSua":"don","chonDon":[{"id":"a:2","so":"2"}]}"#)
            r.check("V30_DINH_CHON_DON", dDon?.ok == false && dDon?.canSua == "don" && dDon?.chonDon?.first?.so == "2" && dDon?.goDuoc == false)
            let lsJ = #"{"to":"1-5","ma":"AO-QT-•••005","qua":"Quà mẫu","dong":[{"id":57,"luc":"2026-12-28T03:32:10Z","ngay":"2026-12-28","gio":"10:32","viec":"dinh","nhan":"Đính cho khách","ai":"NV Mẫu","khach":"Khách Mẫu 1","sdt":null,"don":null,"chiTiet":"Chờ đơn","mau":"tot"},{"id":58,"viec":"viec_moi_la","ai":"Web"}]}"#
            let ls = try? JSONDecoder().decode(VoucherLichSu.self, from: Data(lsJ.utf8))
            r.check("V30_LICH_SU", ls?.dong.count == 2 && ls?.dong.first?.id == "57" && ls?.dong.first?.luc == "10:32 28/12/2026"
                    && ls?.dong.first?.phu == ["NV Mẫu", "Khách: Khách Mẫu 1", "Chờ đơn"] && ls?.dong.last?.nhan == "viec_moi_la" && ls?.dong.last?.phu == ["Web tự làm"])
            func e403(_ js: String) -> API.APIError { API.APIError(message: "x", status: 403, body: Data(js.utf8)) }
            r.check("V30_LOAI_403", VoucherStore.loai403(e403(#"{"error":"x","loai403":"trang"}"#)) == "trang"
                    && VoucherStore.loai403(e403(#"{"error":"x","loai403":"nut"}"#)) == "nut" && VoucherStore.loai403(e403(#"{"error":"x"}"#)) == nil)
        }

        // Bản 31: khối "Đơn MKT do CSKH chốt" (api.md 28/12), trang một người lên đơn Vận đơn, ô tìm.
        do {
            func cb(_ j: String) -> API.MktCskhBao? { try? JSONDecoder().decode(API.MktCskhBao.self, from: Data(j.utf8)) }
            let d1 = #"{"row":"all","id":"all","name":"Cả bộ phận MKT","teamName":null,"orders":100,"net":50000000,"cskhOrders":30,"cskhNet":20000000,"saleOrders":68,"saleNet":29000000,"otherOrders":2,"otherNet":1000000,"cskhOrderRate":30,"cskhNetRate":40}"#
            let mau = cb(#"{"period":{"start":"2026-12-01","end":"2026-12-28"},"basis":"created","limited":false,"row":"all","total":"# + d1
                         + #","teams":[],"marketers":[{"row":"m:x","id":"x","name":"MKT Mẫu","teamName":"Team A","orders":0,"net":0,"cskhOrders":0,"cskhNet":0,"saleOrders":0,"saleNet":0,"otherOrders":0,"otherNet":0,"cskhOrderRate":null,"cskhNetRate":null}],"#
                         + #""products":[{"key":"GEN","name":"SP Mẫu","orders":40,"quantity":55,"lineTotal":21000000,"cskhOrders":12,"cskhQuantity":20,"cskhLineTotal":9000000,"cskhOrderRate":30}],"#
                         + #""gifts":{"key":"qua","name":"Quà tặng, phụ kiện","orders":25,"quantity":30,"cskhOrders":5,"cskhQuantity":6,"cskhOrderRate":20},"definitions":{"a":"x"}}"#)
            r.check("V31_CSKH_DECODE", mau?.total?.cskhOrders == 30 && mau?.total?.otherOrders == 2 && mau?.products?.first?.key == "GEN"
                    && mau?.gifts?.lineTotal == nil && mau?.gifts?.cskhOrders == 5 && mau.map { MktCskhChu.an($0) } == false)
            r.check("V31_CSKH_TI_LE_NULL", MktCskhChu.tiLe(mau?.marketers?.first?.cskhOrderRate) == "–" && MktCskhChu.tiLe(30) == Fmt.pct(30))
            let han = cb(#"{"limited":true,"total":null,"teams":[],"marketers":[],"products":[],"gifts":null}"#)
            r.check("V31_CSKH_LIMITED_AN", han.map { MktCskhChu.an($0) } == true
                    && MktCskhChu.an(API.APIError(message: "x", status: 404)) && MktCskhChu.an(API.APIError(message: "x", status: 403))
                    && !MktCskhChu.an(API.APIError(message: "x", status: 500)))
            r.check("V31_CSKH_DONG_XEM", MktCskhChu.dongXem(marketerId: "a", teamId: "t") == "m:a" && MktCskhChu.dongXem(marketerId: nil, teamId: "t") == "t:t"
                    && MktCskhChu.dongXem(marketerId: "", teamId: nil) == "all")
            r.check("V31_CSKH_PATH", API.mktCskhDonPath(start: "2026-12-01", end: "2026-12-28", pos: "", cell: "chotCskh", row: "m:a", sp: "qua")
                    == "/api/reports/marketing/don?start=2026-12-01&end=2026-12-28&posIds=&basis=created&cell=chotCskh&row=m%3Aa&sp=qua")
            let s = "2020-01-01", e = "2030-12-31"
            if let demo = demoGet(&r, "V31_CSKH_DEMO_200", API.mktCskhPath(start: s, end: e, pos: "", row: "all"), as: API.MktCskhBao.self), let t = demo.total {
                let cong = (demo.teams ?? []).reduce(0) { $0 + $1.orders }
                r.check("V31_CSKH_DEMO_CONG", t.orders > 0 && t.orders == t.cskhOrders + t.saleOrders + t.otherOrders && cong == t.orders)
                if let don = demoGet(&r, "V31_DON_DEMO_200", API.mktCskhDonPath(start: s, end: e, pos: "", cell: "chotCskh", row: "all", sp: nil), as: API.MktDonBao.self) {
                    r.check("V31_DON_DEMO_KHOP", don.count == t.cskhOrders && Int(don.count ?? 0) == don.orders?.count)
                }
                if let m = demo.marketers?.first,
                   let mm = demoGet(&r, "V31_CSKH_DEMO_M_200", API.mktCskhPath(start: s, end: e, pos: "", row: m.row), as: API.MktCskhBao.self) {
                    r.check("V31_CSKH_DEMO_M_SP", mm.row == m.row && mm.total?.orders == t.orders && (mm.products ?? []).allSatisfy { $0.orders <= m.orders })
                }
            } else { r.check("V31_CSKH_DEMO_TOTAL", false) }
            if let ct = demoGet(&r, "V31VD_DEMO_200", API.vdctPath(start: s, end: e, pos: ""), as: API.VdctBao.self) {
                if let k = ct.khoi?.first, let n = k.nguoi?.first, let sl = n.chuyenDi?.don {
                    let p = API.vdctDonPath(start: s, end: e, pos: "", cot: "chuyenDi", bp: k.ma, nguoi: n.ma, offset: 0)
                    if let dd = demoGet(&r, "V31VD_DON_200", p, as: API.VdctDonBao.self) {
                        r.check("V31VD_DON_KHOP", dd.tong == sl && (dd.don?.count ?? 0) == min(Int(sl), 50))
                    }
                } else { r.check("V31VD_DEMO_CO_NGUOI", false) }
            }
            if let ca = demoGet(&r, "V31Q_DEMO_SO_200", API.caNhanSoPath(thang: nil), as: API.CaNhanSo.self) {
                r.check("V31Q_DEMO_SO", ca.soThang?.boPhan == "sale" && ca.soThang?.kpi?.mucTieu != nil)
            }
            if let tp = demoGet(&r, "V31Q_DEMO_TOP_200", API.topPath(boPhan: "sale", start: s, end: e, pos: ""), as: API.TopBao.self) {
                r.check("V31Q_DEMO_TOP", tp.dong?.count == 3 && tp.minh?.hang == 5 && tp.caBang == false)
            }
            if let vd = demoGet(&r, "V31_VD_DEMO_200", "/api/reports/van-don?start=\(s)&end=\(e)&posIds=", as: API.VanDon.self) {
                let mot = vd.sellers?.first
                r.check("V31_VD_DEMO_DONG", mot?.team?.isEmpty == false && mot?.delivered != nil)
                if let mot {
                    let o = VdNguoiTrang.oSo(mot, hideMoney: true)
                    let nhan = o.map(\.0)
                    r.check("V31_VD_NHAN", nhan.contains("Đơn vào Chờ xác nhận") && nhan.contains("Đơn chuyển đi") && nhan.contains("Doanh số chuyển đi")
                            && !nhan.contains { SearchText.fold($0).contains("chot") || SearchText.fold($0).contains("doanh thu") }
                            && o.first { $0.0 == "Doanh số chuyển đi" }?.1 == "•••")
                }
            }
            let cu = try? JSONDecoder().decode(API.VanDonSellerRow.self, from: Data(#"{"key":"k","label":"NV Mẫu","dept":null,"closed":1,"sent":1,"sentNet":1,"returned":0,"returnedNet":0,"returnRate":null,"returnRateNet":null}"#.utf8))
            r.check("V31_VD_MAY_CU", cu != nil && cu?.team == nil && cu?.confirmed == nil && VdNguoiTrang.oSo(cu!, hideMoney: false).count == 7)
            // Của tôi + Top 1-2-3 (api.md 28/12 19h).
            let stJson = #"{"userId":"u","soThang":{"boPhan":"cskh","thang":"2026-12","cuocGoi":46,"khongNgheMay":8,"ghiChu":38,"donChot":27,"tiLeHoan":7.5,"kpi":{"mucTieu":null,"denNay":null,"phanTram":null}}}"#
            let st = try? JSONDecoder().decode(API.CaNhanSo.self, from: Data(stJson.utf8))
            let oCskh = st?.soThang.map { CuaToiChu.o($0, hideMoney: true) } ?? []
            r.check("V31Q_SO_THANG", st?.soThang?.cuocGoi == 46 && st?.soThang?.tiLeChot == nil && oCskh.count == 4
                    && oCskh[0].0.contains("ghi chú Pancake") && oCskh[3].3 && !oCskh.contains { $0.0 == "Tỉ lệ chốt" })
            let stCu = try? JSONDecoder().decode(API.CaNhanSo.self, from: Data(#"{"userId":"u","soThang":"lạ"}"#.utf8))
            r.check("V31Q_SO_THANG_DE_DAI", stCu != nil && stCu?.soThang == nil)
            let topJson = #"{"boPhan":"sale","caBang":false,"chiSo":"soVe","ten":"Số về","donVi":"so","dong":[{"hang":1,"ten":"A","so":{"soVe":30}},{"hang":2.0,"ten":"B","so":{"soVe":20}}],"minh":{"hang":null,"ten":"C","minh":true,"lyDo":"chua_du_mau"},"soNguoi":20}"#
            let tp = try? JSONDecoder().decode(API.TopBao.self, from: Data(topJson.utf8))
            r.check("V31Q_TOP", tp?.dong?.count == 2 && tp?.dong?[1].hang == 2 && tp?.minh?.hang == nil
                    && tp.flatMap { b in b.dong?.first.map { CuaToiChu.chu(CuaToiChu.giaTri($0, chiSo: b.chiSo), donVi: b.donVi, hideMoney: true) } } == "30"
                    && CuaToiChu.lyDo(tp?.minh?.lyDo) == "chưa đủ mẫu" && CuaToiChu.chu(5_000_000, donVi: "tien", hideMoney: true) == "•••")
            r.check("V31Q_TOP_PATH", API.topPath(boPhan: "cskh", start: "2026-12-01", end: "2026-12-28", pos: "").hasPrefix("/api/top?boPhan=cskh&start=2026-12-01"))
            r.check("V31Q_THANG", CuaToiChu.thang(truoc: false).count == 7 && CuaToiChu.thang(truoc: true) != CuaToiChu.thang(truoc: false))
            r.check("V31Q_TAB_CUA_TOI", PhamViTab.tabs(["cua-toi", "sale", "tin-nhan", "voucher"]) == [.overview, .sale, .chat])
            // Bảng Vận đơn chi tiết theo người (api.md bản 1, 28/12).
            let vdJson = #"{"ky":{"start":"2026-12-01","end":"2026-12-28"},"theoNgayGui":true,"guiUocTinh":0,"ngoai":{"chuyenDi":{"don":2,"tien":1},"daLen":{"don":1,"tien":1}},"khoi":[{"ma":"sale","ten":"Sale","tong":{"chuyenDi":{"don":10,"tien":5},"daNhan":{"don":6,"tien":3},"dangGiao":{"don":3,"tien":1},"hoan":{"don":1,"tien":1},"daLen":{"don":12,"tien":6},"daLenDaChuyen":{"don":9,"tien":4},"tiLe":{"daNhan":{"don":60,"tien":60},"dangGiao":{"don":30,"tien":20},"hoan":{"don":10,"tien":20},"daChuyen":{"don":75,"tien":null}}},"nguoi":[{"ma":"nv1","ten":"NV Mẫu","chuyenDi":{"don":10,"tien":5},"tiLe":{"hoan":{"don":null,"tien":null}}}],"pos":[]}]}"#
            let vd = try? JSONDecoder().decode(API.VdctBao.self, from: Data(vdJson.utf8))
            let vdTong = vd?.khoi?.first?.tong
            r.check("V31VD_DECODE", vd?.khoi?.first?.nguoi?.first?.ten == "NV Mẫu" && vdTong?.tiLe?.daChuyen?.tien == nil && vd?.ngoai?.chuyenDi?.don == 2)
            r.check("V31VD_HOAN_DO", vdTong.map(VdctChu.hoanDo) == true && vd?.khoi?.first?.nguoi?.first.map(VdctChu.hoanDo) == false)
            r.check("V31VD_COT", VdctChu.cot.map(\.ma) == ["chuyenDi", "daNhan", "dangGiao", "hoan", "daLen", "daLenDaChuyen"]
                    && vdTong.flatMap { VdctChu.cap($0, "daLenDaChuyen")?.don } == 9 && vdTong.flatMap { VdctChu.tiLe($0, "daLen") } == nil)
            let vdP = API.vdctDonPath(start: "2026-12-01", end: "2026-12-28", pos: "p1", cot: "hoan", bp: "sale", nguoi: "nv1", offset: 50)
            r.check("V31VD_PATH", vdP.hasPrefix("/api/reports/van-don/chi-tiet?start=2026-12-01&end=2026-12-28&posIds=p1&cot=hoan&bp=sale&nguoi=nv1") && vdP.hasSuffix("&offset=50"))
            r.check("V31VD_TEN", !VdctChu.cot.contains { ["bán", "doanh thu", "chốt"].contains(where: $0.ten.lowercased().contains) })
            // Quyền xem theo vai trò (api.md nháp 1, 28/12): phamVi trong /api/auth/me.
            func me(_ pv: String) -> API.Me? {
                try? JSONDecoder().decode(API.Me.self, from: Data((#"{"userId":"u","email":"a@b.c","displayName":"NV Mẫu","role":"staff""# + pv + "}").utf8))
            }
            let nv = me(#","phamVi":{"vaiTro":"nhan_vien","boPhan":"cskh","xem":"minh","nguoi":[{"id":"p1","ten":"CSKH ảo 1"}],"team":[],"muc":["cua-toi","cskh","tin-nhan"],"trangThai":"ok","loiNhac":null}"#)
            r.check("V31Q_NHAN_VIEN", nv?.phamVi?.boPhan == "cskh" && nv?.mucGioiHan == ["cua-toi", "cskh", "tin-nhan"] && nv?.chuaCapQuyen == false
                    && PhamViTab.tabs(nv?.mucGioiHan ?? []) == [.overview, .cskh, .chat] && nv?.coCuaToi == true)
            let cc = me(#","phamVi":{"vaiTro":"nhan_vien","boPhan":null,"xem":"khong","muc":[],"trangThai":"chua_cap_quyen","ly_do":"chua_ro_bo_phan","loiNhac":"  "}"#)
            r.check("V31Q_CHUA_CAP", cc?.chuaCapQuyen == true && cc?.phamVi?.lyDo == "chua_ro_bo_phan" && cc?.loiNhacQuyen.contains("chưa rõ thuộc bộ phận") == true)
            let chu = me(#","phamVi":{"vaiTro":"chu","boPhan":"tat_ca","xem":"tat_ca","muc":["tong-quan","sale"],"trangThai":"ok"}"#)
            let meCu = me("")
            r.check("V31Q_TAT_CA_VA_MAY_CU", chu?.mucGioiHan == nil && chu?.chuaCapQuyen == false && meCu != nil && meCu?.phamVi == nil && meCu?.mucGioiHan == nil)
            let hong = me(#","phamVi":"lạ""#), hong2 = me(#","phamVi":{"xem":3,"muc":"x","nguoi":"y","trangThai":"ok"}"#)
            r.check("V31Q_DE_DAI", hong != nil && hong?.chuaCapQuyen == false && hong2 != nil && hong2?.phamVi?.xem == nil && hong2?.phamVi?.nguoi.isEmpty == true)
            let lead = me(#","phamVi":{"vaiTro":"leader","boPhan":"sale","xem":"team","team":[{"id":"t1","ten":"Team ảo","boPhan":"sale"}],"muc":["team","cua-toi","sale","van-don","tin-nhan","la"],"trangThai":"ok"}"#)
            r.check("V31Q_LEADER", PhamViTab.tabs(lead?.mucGioiHan ?? []) == [.overview, .sale, .ops, .chat] && lead?.phamVi?.team.first?.id == "t1"
                    && lead?.phamVi?.khoa != nv?.phamVi?.khoa)
            // 2/1/2027: màn con (Quét voucher) mở từ mục "Của tôi" / "Team" ghi đúng tên mục, không "Tổng quan".
            r.check("V35_QUAY_LAI_THEO_MUC", AppTab.overview.crumb(cho: nv) == "Của tôi" && AppTab.overview.crumb(cho: lead) == "Team"
                    && AppTab.overview.crumb(cho: chu) == "Tổng quan" && AppTab.overview.crumb(cho: nil) == "Tổng quan" && AppTab.more.crumb(cho: nv) == "Khác")
            if let nv, let data = try? JSONEncoder().encode(nv), let back = try? JSONDecoder().decode(API.Me.self, from: data) {
                r.check("V31Q_LUU_DEM", back.phamVi == nv.phamVi)
            } else { r.check("V31Q_LUU_DEM", false) }
            r.check("V31_XEM_CHA", XemQuery(loai: .vdNguoi, id: "k", ten: "NV Mẫu", dept: "vandon").cha == "Vận đơn"
                    && XemQuery(loai: .vdNguoi, id: "k", ten: "NV Mẫu", dept: "vandon").tieuDe == "NV Mẫu")
            // Bản 34 (31/12/2026): Leader, Mentor chỉ còn số của team; số cả công ty (pancake-ref) không hỏi, 403 thì ẩn.
            let leadOv = try? JSONDecoder().decode(API.Me.self, from: Data(#"{"userId":"u2","email":"a@b.c","displayName":"Leader Mẫu","role":"lead","pages":["overview","van-don"],"phamVi":{"vaiTro":"leader","boPhan":"sale","xem":"team","team":[{"id":"t1","ten":"Team ảo","boPhan":"sale"}],"muc":["team","tong-quan","van-don"],"trangThai":"ok"}}"#.utf8))
            let gdOv = try? JSONDecoder().decode(API.Me.self, from: Data(#"{"userId":"u3","email":"a@b.c","displayName":"GĐ Mẫu","role":"director","pages":["overview","van-don"],"phamVi":{"vaiTro":"giam_doc","xem":"tat_ca","trangThai":"ok"}}"#.utf8))
            r.check("V34_KHONG_SO_CONG_TY", leadOv?.khongSoCongTy == true && leadOv?.xemTheoTeam == true && nv?.khongSoCongTy == true && nv?.xemTheoTeam == false
                    && gdOv?.khongSoCongTy == false && meCu?.khongSoCongTy == false)
            let ngay = "2026-12-31"
            let pLead = HomeSources(leadOv).paths(day: ngay), pGd = HomeSources(gdOv).paths(day: ngay)
            r.check("V34_KHONG_TAI_REF", HomeSources(leadOv).ref == false && !pLead.contains { $0.hasPrefix("/api/reports/pancake-ref") }
                    && pLead.contains { $0.hasPrefix("/api/reports/van-don") }
                    && HomeSources(gdOv).ref == true && pGd.contains { $0.hasPrefix("/api/reports/pancake-ref") })
            let cam = API.APIError(message: "Tài khoản chưa được xem phần này", status: 403)
            r.check("V34_403", ChanQuyen.la403(cam) && !ChanQuyen.la403(API.APIError(message: "x", status: 500)) && !ChanQuyen.la403(URLError(.timedOut))
                    && ChanQuyen.cauMkt(cam) == "Không có số cho tài khoản này"
                    && ChanQuyen.cauMkt(API.APIError(message: API.cauMentor, status: 403)) == API.cauMentor
                    && ChanQuyen.cauMkt(API.APIError(message: "x", status: 500)) != "Không có số cho tài khoản này"
                    && !TaiLaiDoanhThu.goiLaiDuoc(cam))
            r.check("V34_CHU_TEAM", PhamViChu.kem(leadOv?.phamVi, "Tháng này · Mọi POS") == "Team ảo · Tháng này · Mọi POS"
                    && PhamViChu.kem(gdOv?.phamVi, "Mọi POS") == "Mọi POS" && PhamViChu.kem(nil, "Mọi POS") == "Mọi POS"
                    && PhamViChu.tenTeam(API.PhamVi(xem: "team", team: [.init(id: "a", ten: "A"), .init(id: "b", ten: "B")])) == "Team của bạn"
                    && PhamViChu.vanDonGhiChu(leadOv?.phamVi)?.contains("Team ảo") == true && PhamViChu.vanDonGhiChu(gdOv?.phamVi) == nil
                    && !(PhamViChu.vanDonGhiChu(leadOv?.phamVi) ?? "").lowercased().contains("doanh thu"))
            let topTeam = try? JSONDecoder().decode(API.TopBao.self, from: Data(#"{"boPhan":"sale","caBang":true,"trongTeam":true,"dong":[]}"#.utf8))
            r.check("V34_TOP_TEAM", topTeam?.trongTeam == true && tp?.trongTeam == nil
                    && CuaToiChu.topTieuDe(caBang: true, trongTeam: true, tenBoPhan: "Sale") == "Xếp hạng trong team"
                    && CuaToiChu.topTieuDe(caBang: false, trongTeam: true, tenBoPhan: "Sale") == "Top Sale trong team"
                    && CuaToiChu.topTieuDe(caBang: false, trongTeam: false, tenBoPhan: "CSKH") == "Top CSKH"
                    && CuaToiChu.topPhamVi(truoc: false, trongTeam: true, tenTeam: "Team ảo", posLoc: "") == "Tháng này · chỉ người trong Team ảo · mọi POS"
                    && CuaToiChu.topPhamVi(truoc: true, trongTeam: false, tenTeam: "team", posLoc: "p1") == "Tháng trước · POS đang chọn")
            // Bản 34: tài khoản giới hạn hỏi trạng thái đồng bộ bản nhẹ; bản nhẹ thiếu records, errors24h vẫn đọc được.
            r.check("V34_SYNC_PATH", API.syncStatusPath(lite: true) == "/api/sync/pos?lite=1" && API.syncStatusPath(lite: false) == "/api/sync/pos"
                    && API.syncStatusPath(lite: leadOv?.khongSoCongTy == true).hasSuffix("lite=1") && API.syncStatusPath(lite: gdOv?.khongSoCongTy == true) == "/api/sync/pos")
            let liteSync = try? JSONDecoder().decode([API.SyncPos].self, from: Data(#"[{"posId":"p1","fetchedAt":null,"lastSyncAt":"2026-12-31T01:00:00Z","lastError":null,"status":"ok","backfillCursor":null}]"#.utf8))
            let fullSync = try? JSONDecoder().decode([API.SyncPos].self, from: Data(#"[{"posId":"p1","records":12,"lastSyncAt":null,"lastError":"x","status":"error","errors24h":2}]"#.utf8))
            r.check("V34_SYNC_LITE", liteSync?.first?.records == nil && liteSync?.first?.errors24h == nil && liteSync?.first?.status == "ok"
                    && fullSync?.first?.records == 12 && fullSync?.first?.errors24h == 2)
            // Bản 34: Tổng quan của Leader chỉ ghi bộ phận đang hiện.
            r.check("V34_TONG_QUAN", TongQuanPhamVi.boPhan(leadOv) == [.sale, .vandon] && TongQuanPhamVi.boPhan(gdOv) == Array(CompanyDept.allCases)
                    && TongQuanPhamVi.tieuDe(leadOv) == "Team ảo · Sale và Vận đơn" && TongQuanPhamVi.tieuDe(gdOv) == "4 bộ phận" && TongQuanPhamVi.tieuDe(nil) == "4 bộ phận"
                    && TongQuanPhamVi.ten([.sale, .cskh, .vandon]) == "Sale, CSKH và Vận đơn" && TongQuanPhamVi.nhanDoan(leadOv) == "Bộ phận"
                    && TongQuanPhamVi.tienDo(leadOv) == "Tiến độ tháng, Sale (team)" && TongQuanPhamVi.tienDo(gdOv) == "Tiến độ tháng, ba bộ phận")
            if let k = vd?.khoi?.first {
                r.check("V34_VD_TEAM", VdctChu.tongNhan(k, theoTeam: true) == "Cả team Sale" && VdctChu.tongNhan(k, theoTeam: false) == "Cả Sale"
                        && VdctChu.rong(theoTeam: true).contains("trong team") && !VdctChu.rong(theoTeam: false).contains("team"))
            } else { r.check("V34_VD_TEAM", false) }
        }

        // Bản 25: mốc giờ Cuộc gọi (duToi, duToiNhan), 403 nguyên văn, khoá nút voucher, ghi chú mục.
        do {
            func jd<T: Decodable>(_ t: T.Type, _ j: String) -> T? { try? JSONDecoder().decode(T.self, from: Data(j.utf8)) }
            let cov = #""customers":1,"notes":2,"firstNote":null,"lastFetch":null"#
            let du = jd(API.CallCoverage.self, "{\(cov)," + #""duToi":{"chu":"Đã đếm tới 13:35, trừ 3 người web chưa lấy được","muc":"chu-y","luc":"13:35","giai":"Giải thích","nguoi":3,"cham":12}}"#)
            r.check("B25_DUTOI_DU", du?.moc?.chuHien == "Đã đếm tới 13:35, trừ 3 người web chưa lấy được" && du?.moc?.kieu == .chuY && du?.moc?.giaiHien == "Giải thích" && du?.moc?.nguoi == 3)
            let thieu = jd(API.CallCoverage.self, "{\(cov)}")
            let rong = jd(API.CallCoverage.self, "{\(cov)," + #""duToi":null}"#)
            let khongChu = jd(API.CallCoverage.self, "{\(cov)," + #""duToi":{"muc":"tot"}}"#)
            let hong = jd(API.CallCoverage.self, "{\(cov)," + #""duToi":"lạ"}"#)
            r.check("B25_DUTOI_THIEU_NULL", thieu != nil && thieu?.moc == nil && rong != nil && rong?.moc == nil && khongChu?.moc == nil && hong != nil && hong?.moc == nil)
            let la = jd(API.CallDuToi.self, #"{"chu":"Web chưa lấy đủ số hôm nay","muc":"khac"}"#)
            let tot = jd(API.CallDuToi.self, #"{"chu":"Đã đếm xong tới 18:00","muc":"tot"}"#)
            let sai = jd(API.CallDuToi.self, #"{"chu":"Đã đếm tới 14:05","muc":5,"luc":7,"nguoi":"ba"}"#)
            r.check("B25_DUTOI_MUC", la?.kieu == .thuong && tot?.kieu == .tot && sai?.kieu == .thuong && sai?.chuHien == "Đã đếm tới 14:05" && sai?.nguoi == nil)
            let dai = "Số còn thiếu · web mới lấy xong 19/57 người, câu dài để thử xuống dòng không cắt"
            r.check("B25_DUTOI_NGUYEN_VAN", API.CallDuToi(chu: "  \(dai)\n").chuHien == dai && API.CallDuToi(chu: "   ").coChu == false)
            let nv = #""authorId":"a","name":"NV901 - NV Mẫu 1","department":null,"assigned":1,"notes":1,"customers":1,"orders":0,"net":0,"activeDays":1,"byDay":null,"cuoc":1"#
            let n1 = jd(API.CallStaff.self, "{\(nv)," + #""duToiNhan":"web mới lấy tới 13:05"}"#)
            let n2 = jd(API.CallStaff.self, "{\(nv)," + #""duToiNhan":null}"#)
            let n3 = jd(API.CallStaff.self, "{\(nv)," + #""duToiNhan":5}"#)
            let n4 = jd(API.CallStaff.self, "{\(nv)}")
            r.check("B25_DUOI_TEN", n1?.mocNhan == "web mới lấy tới 13:05" && n2 != nil && n2?.mocNhan == nil && n3 != nil && n3?.mocNhan == nil && n4 != nil && n4?.mocNhan == nil)
            let s7 = jd(API.StaffCallsS7Response.self, #"{"authorId":"a","items":[],"duToi":{"chu":"Đã đếm tới 14:05","muc":"thuong"}}"#)
            let s7n = jd(API.StaffCallsS7Response.self, #"{"authorId":"a","items":[],"duToi":null}"#)
            let s7h = jd(API.StaffCallsS7Response.self, #"{"authorId":"a","items":[],"duToi":[1]}"#)
            r.check("B25_S7_DUTOI", s7?.duToi?.chuHien == "Đã đếm tới 14:05" && s7n != nil && s7n?.duToi == nil && s7h != nil && s7h?.duToi == nil)
            let cau = "Bạn chỉ xem được cuộc gọi của mình và team mình."
            r.check("B25_403_NGUYEN_VAN", API.loiMayChu(Data(#"{"error":"\#(cau)"}"#.utf8)) == cau
                    && API.loiMayChu(Data(#"{"error":""}"#.utf8)) == nil && API.loiMayChu(Data("<html>".utf8)) == nil)
            r.check("B25_VOUCHER_KHOA", VoucherDieuKhien.kiemDuoc("TOT001", dangHoi: false, dangGhi: false) && !VoucherDieuKhien.kiemDuoc("TOT001", dangHoi: false, dangGhi: true)
                    && !VoucherDieuKhien.kiemDuoc("TOT001", dangHoi: true, dangGhi: false) && !VoucherDieuKhien.kiemDuoc("TO", dangHoi: false, dangGhi: false)
                    && VoucherDieuKhien.quetLaiDuoc(dangGhi: false) && !VoucherDieuKhien.quetLaiDuoc(dangGhi: true))
            let mGhi = BaoCaoMuc(id: "m", kieu: "bang", ten: "Sale", ghiChu: "  Tỉ lệ chốt: đơn lên ÷ số chia.  ")
            let mRong = BaoCaoMuc(id: "n", kieu: "bang", ten: "x", ghiChu: " ")
            let mKhong = BaoCaoMuc(id: "k", kieu: "bang", ten: "x")
            r.check("B25_GHICHU_MUC", BaoCao.ghiChuMuc(mGhi) == "Tỉ lệ chốt: đơn lên ÷ số chia." && BaoCao.ghiChuMuc(mRong) == nil && BaoCao.ghiChuMuc(mKhong) == nil
                    && BaoCao.ghiChuGioiHan(mo: false) == 2 && BaoCao.ghiChuGioiHan(mo: true) == nil)
            let demo = DemoMoc.mau.compactMap { (try? JSONSerialization.data(withJSONObject: $0)).flatMap { try? JSONDecoder().decode(API.CallDuToi.self, from: $0) } }
            r.check("B25_DEMO_MAU", demo.count == 6 && demo.map(\.kieu) == [.thuong, .chuY, .chuY, .chuY, .thuong, .tot] && demo.allSatisfy(\.coChu))
        }

        // Bản 25 (việc 4): ô Doanh thu công ty tự tải lại.
        do {
            final class Hop: @unchecked Sendable { var v: [String: Bool] = [:] }
            let hop = Hop(), xong = DispatchSemaphore(value: 0)
            Task.detached {
                struct Loi: Error {}
                let mang = URLError(.timedOut), ban = API.APIError(message: "x", status: 503), cam = API.APIError(message: "x", status: 403)
                // Lần 1 lỗi mạng, lần 2 có số.
                var goi = 0, ngu: [Double] = []
                let a = try? await TaiLaiDoanhThu.chay(lay: { goi += 1; if goi == 1 { throw mang }; return 42 }, ngu: { ngu.append($0) })
                hop.v["B25_DT_LAN2_CO_SO"] = a == 42 && goi == 2 && ngu == [2]
                // Lỗi 3 lần (5xx): chờ 2 giây rồi 6 giây, hết lượt thì ném lỗi (ô hiện nút thử lại).
                goi = 0; ngu = []
                var nem = false
                do { _ = try await TaiLaiDoanhThu.chay(lay: { () async throws -> Int in goi += 1; throw ban }, ngu: { ngu.append($0) }) } catch { nem = true }
                hop.v["B25_DT_HET_3_LUOT"] = nem && goi == 3 && ngu == [2, 6]
                // 403, 401 và lỗi lạ: không gọi lại.
                goi = 0; ngu = []
                _ = try? await TaiLaiDoanhThu.chay(lay: { () async throws -> Int in goi += 1; throw cam }, ngu: { ngu.append($0) })
                let g403 = goi
                goi = 0
                _ = try? await TaiLaiDoanhThu.chay(lay: { () async throws -> Int in goi += 1; throw Loi() }, ngu: { ngu.append($0) })
                hop.v["B25_DT_403_KHONG_GOI_LAI"] = g403 == 1 && goi == 1 && ngu.isEmpty
                    && !TaiLaiDoanhThu.goiLaiDuoc(API.APIError(message: "x", status: 401)) && TaiLaiDoanhThu.goiLaiDuoc(URLError(.notConnectedToInternet))
                // Tự tải lại một lượt (mở lại app): toiDa 1.
                goi = 0
                _ = try? await TaiLaiDoanhThu.chay(toiDa: 1, lay: { () async throws -> Int in goi += 1; throw mang }, ngu: { _ in })
                hop.v["B25_DT_MOT_LUOT"] = goi == 1 && TaiLaiDoanhThu.nenTaiLai(loiKhoa: "today|", key: "today|") && !TaiLaiDoanhThu.nenTaiLai(loiKhoa: "week|", key: "today|")
                    && !TaiLaiDoanhThu.nenTaiLai(loiKhoa: nil, key: "today|")
                // Không chạy 2 lượt cùng lúc: cùng khoá chờ chung một lượt; khác khoá thì số của khoá nào về khoá đó.
                let chung = MotLuotChung<Int>()
                async let x = chung.lay("today|") { try await Task.sleep(for: .milliseconds(300)); return 1 }
                async let y = chung.lay("today|") { try await Task.sleep(for: .milliseconds(300)); return 2 }
                async let z = chung.lay("week|") { try await Task.sleep(for: .milliseconds(100)); return 7 }
                let (xx, yy, zz) = (try? await x, try? await y, try? await z)
                let so = await chung.soLuotGoi
                hop.v["B25_DT_KHONG_2_LUOT"] = so == 2 && xx == yy && (xx == 1 || xx == 2) && zz == 7
                // Gọi lại sau khi lượt trước xong thì là lượt mới.
                _ = try? await chung.lay("today|") { 3 }
                let so2 = await chung.soLuotGoi
                hop.v["B25_DT_LUOT_MOI"] = so2 == 3
                xong.signal()
            }
            let kip = xong.wait(timeout: .now() + 20) == .success
            r.check("B25_DT_KIP", kip)
            for (k, v) in hop.v.sorted(by: { $0.key < $1.key }) { r.check(k, v) }
            // Số đã nhớ: cùng ngày giữ (kể cả quá hạn), khác ngày bỏ; "số lúc HH:mm" theo giờ Việt Nam.
            let gocVN = ISO8601DateFormatter().date(from: "2026-12-24T10:55:00Z")!
            r.check("B25_DT_SO_CU", TaiLaiDoanhThu.giuSoCu(luc: gocVN.addingTimeInterval(-2400), bayGio: gocVN)
                    && !TaiLaiDoanhThu.giuSoCu(luc: gocVN.addingTimeInterval(-86_400), bayGio: gocVN)
                    && TaiLaiDoanhThu.soLuc(gocVN) == "số lúc 17:55")
            r.check("B25_DT_MA_LOI", TaiLaiDoanhThu.maLoi(URLError(.timedOut)) == "URLError -1001" && TaiLaiDoanhThu.maLoi(API.APIError(message: "1.234.000 ₫", status: 503)) == "HTTP 503")
        }

        // 3. S9.2, S9.3: Bảng Ngày × Hãng + khớp 100% thẻ ĐVVC == chi tiết == danh sách đơn
        // Bản 23: gói Vận đơn có và không có `luc` (web cũ) đều đọc được; `moi=1` cho giờ mới.
        do {
            let path = "/api/app/van-don-s3?start=\(monthStart)&end=\(today)&posIds="
            let reply = DemoMode.offlineSeedReply(for: URLRequest(url: URL(string: path, relativeTo: URL(string: "https://posmegatech.com")!)!))
            let co = try? JSONDecoder().decode(API.VanDonS3Bundle.self, from: reply.data)
            r.check("L2_VD_LUC_CO", co?.luc != nil && GioSo.ngay(co?.luc) != nil && !GioSo.cu(co?.luc))
            if var obj = (try? JSONSerialization.jsonObject(with: reply.data)) as? [String: Any] {
                obj.removeValue(forKey: "luc")
                let khong = (try? JSONSerialization.data(withJSONObject: obj)).flatMap { try? JSONDecoder().decode(API.VanDonS3Bundle.self, from: $0) }
                r.check("L2_VD_LUC_KHONG", khong != nil && khong?.luc == nil)
            } else { r.check("L2_VD_LUC_KHONG", false) }
            let moi = DemoMode.offlineSeedReply(for: URLRequest(url: URL(string: path + "&moi=1", relativeTo: URL(string: "https://posmegatech.com")!)!))
            let moiB = try? JSONDecoder().decode(API.VanDonS3Bundle.self, from: moi.data)
            r.check("L2_VD_LUC_MOI", (GioSo.ngay(moiB?.luc).map { abs($0.timeIntervalSinceNow) < 60 }) == true)
            r.check("L2_VD_LUC_CU", GioSo.cu(ISO8601DateFormatter().string(from: Date.now.addingTimeInterval(-900))) && !GioSo.cu("2026-12-23T06:00:00.123Z", now: GioSo.ngay("2026-12-23T06:05:00Z")!))
            // Bản 26 F2: gói số ảo theo dạng máy chủ đang chạy (mảng, cột jt); dạng mới {rows, total} cột jnt, dòng có posId.
            if let obj = (try? JSONSerialization.jsonObject(with: reply.data)) as? [String: Any] {
                let mang = obj["monthByDay"] as? [[String: Any]]
                r.check("B26_F2_DEMO_DANG_MANG", mang?.isEmpty == false && mang?.first?["jt"] != nil && mang?.first?["jnt"] == nil)
                let cu = co?.monthByDay
                let tongTay = (mang ?? []).reduce(0.0) { $0 + (($1["total"] as? Double) ?? 0) }
                r.check("B26_F2_MANG_TU_CONG", cu != nil && cu?.rows.count == mang?.count && cu?.total.total == tongTay && cu?.total.day == "Tổng")
                let jtTay = (mang ?? []).reduce(0.0) { $0 + (($1["jt"] as? Double) ?? 0) }
                r.check("B26_F2_COT_JT", cu?.total.jnt == jtTay)
                // Dạng mới: {rows, total}, cột jnt, dòng tổng day "Tổng", posId ở monthByPos.rows.
                var moiObj = obj
                func doi(_ rows: [[String: Any]]) -> [String: Any] {
                    let r2 = rows.map { d -> [String: Any] in var x = d; x["jnt"] = x.removeValue(forKey: "jt"); return x }
                    var t: [String: Any] = ["day": "Tổng"]
                    for k in ["vtp", "spx", "jnt", "ghn", "ghtk", "other", "total", "net"] { t[k] = r2.reduce(0.0) { $0 + (($1[k] as? Double) ?? 0) } }
                    return ["rows": r2, "total": t]
                }
                moiObj["monthByDay"] = doi(mang ?? [])
                moiObj["periodByDay"] = doi((obj["periodByDay"] as? [[String: Any]]) ?? [])
                if var mp = obj["monthByPos"] as? [String: Any], let rows = mp["rows"] as? [[String: Any]] {
                    mp["rows"] = rows.map { d -> [String: Any] in var x = d; x["posId"] = PosInfo.id(forName: (d["name"] as? String) ?? "") ?? "pos-la"; x["name"] = "Tên mới lạ"; return x }
                    moiObj["monthByPos"] = mp
                }
                let moiDang = (try? JSONSerialization.data(withJSONObject: moiObj)).flatMap { try? JSONDecoder().decode(API.VanDonS3Bundle.self, from: $0) }
                r.check("B26_F2_DANG_MOI", moiDang?.monthByDay?.total.total == tongTay && moiDang?.monthByDay?.total.jnt == jtTay
                        && moiDang?.monthByDay?.rows.count == mang?.count)
                r.check("B26_F2_POS_ID", moiDang?.monthByPos.rows.allSatisfy { $0.posId?.isEmpty == false } == true)
                // Dòng thiếu cột: 0, thiếu total thì cộng các cột.
                let thieu = try? JSONDecoder().decode(API.ShipByDayMatrix.self, from: Data("[{\"day\":\"2026-12-01\",\"vtp\":2,\"jt\":1}]".utf8))
                r.check("B26_F2_THIEU_COT", thieu?.rows.first?.ghn == 0 && thieu?.rows.first?.total == 3 && thieu?.total.jnt == 1)
            } else { r.check("B26_F2_DEMO_DANG_MANG", false) }
        }
        if let vd = demoGet(&r, "L2_VD_S3", "/api/app/van-don-s3?start=\(monthStart)&end=\(today)&posIds=", as: API.VanDonS3Bundle.self) {
            r.check("L2_VD_MATRIX", (vd.periodByDay?.rows.isEmpty == false) && (vd.monthByDay?.rows.isEmpty == false))
            let distinctCounts = Set(vd.periodCarriers.rows.map { Int($0.orders) })
            r.check("L2_VD_DISTINCT", distinctCounts.count >= 4)
            for row in vd.periodCarriers.rows where row.orders > 0 {
                let cEnc = API.encodeParam(row.carrier)
                let locEnc = API.encodeParam("[{\"f\":\"carrier\",\"m\":\"in\",\"v\":[\"\(row.carrier)\"]}]")
                if let cd = demoGet(&r, "L2_CD_\(row.carrier)", "/api/app/van-don-s3?start=\(monthStart)&end=\(today)&posIds=&carrier=\(cEnc)", as: API.CarrierDetailResponse.self),
                   let op = demoGet(&r, "L2_CO_\(row.carrier)", "/api/raw/orders?posIds=&start=\(monthStart)&end=\(today)&basis=sent&group=shipped&loc=\(locEnc)", as: API.OrderPage.self) {
                    r.check("L2_CARRIER_MATCH_\(row.carrier)", Int(cd.summary.orders) == Int(row.orders) && op.orders.count == Int(row.orders))
                }
            }
        }

        // 4. S9.8, S11.1, S12: Mở 16 đơn ở đủ trạng thái -> tiền danh sách == tiền chi tiết, tỉnh khớp địa chỉ, không có subStatus số trần
        if let page = demoGet(&r, "L2_RAW_ORDERS", "/api/raw/orders?posIds=&start=\(monthStart)&end=\(today)", as: API.OrderPage.self) {
            r.check("L2_ORDERS_COUNT", page.orders.count >= 15)
            for ord in page.orders.prefix(16) {
                let idEnc = API.encodeParam(ord.id)
                if let det = demoGet(&r, "L2_DET_\(ord.orderId)", "/api/app/don-chi-tiet?id=\(idEnc)", as: API.OrderDetail.self) {
                    let netMatch = abs((det.net ?? 0) - (ord.net ?? 0)) < 1
                    let provOk = (det.province != nil) && (det.address == nil || det.address?.contains(det.province ?? "") == true) // Bản 26 F14: có đơn ảo thiếu địa chỉ
                    let subOk = det.subStatus != "1"
                    r.check("L2_DET_OK_\(ord.orderId)", netMatch && provOk && subOk && !det.items.isEmpty)
                }
            }
        }

        // 5. S7, S8, S9.9, S11.2, S12: CSKH Calls == Cuộc gọi NV, Biểu đồ 8h–21h, Khách đang cầm, Bảng nhân viên CSKH & Sale, Tìm kiếm S8
        let yesterday = VNDate.string(VNDate.add(-1))
        if let calls = demoGet(&r, "L2_CALLS", "/api/reports/calls?start=\(monthStart)&end=\(today)&team=cskh&posIds=", as: API.Calls.self),
           let s2Yesterday = demoGet(&r, "L2_CSKH_S2", "/api/app/cskh-s2?day=\(yesterday)&posIds=", as: API.CskhS2Addon.self),
           let care = demoGet(&r, "L2_CARE", "/api/reports/care?posIds=&assigned=all&sort=note_old&minDays=0&q=&page=1&size=50", as: API.Care.self),
           let stSale = demoGet(&r, "L2_STAFF_SALE", "/api/reports/product-groups?start=\(monthStart)&end=\(today)&posIds=&team=sale&dim=tag&basis=both&by=seller", as: API.StaffTable.self),
           let stCskh = demoGet(&r, "L2_STAFF_CSKH", "/api/reports/product-groups?start=\(monthStart)&end=\(today)&posIds=&team=cskh&dim=tag&basis=both&by=care", as: API.StaffTable.self),
           let findRes = demoGet(&r, "L2_FIND_S8", "/api/app/khach-tim?q=090", as: API.UnifiedFindResult.self) {
            let eveningSum = (17...21).reduce(0) { $0 + (s2Yesterday.summary?.hourly["\($1)"] ?? 0) }
            r.check("L2_HOURS_8_21", eveningSum > 0)
            r.check("L2_CARE_NONEMPTY", !care.rows.isEmpty)
            r.check("L2_STAFF_TABLES", !stSale.staff.isEmpty && !stCskh.staff.isEmpty)
            r.check("L2_FIND_NONEMPTY", !findRes.customers.isEmpty && !findRes.orders.isEmpty)
            for st in calls.staff.prefix(3) {
                let aEnc = API.encodeParam(st.authorId)
                if let hist = demoGet(&r, "L2_S7_\(st.authorId)", "/api/app/cuoc-goi-nv?authorId=\(aEnc)&start=\(monthStart)&end=\(today)&posIds=", as: API.StaffCallsS7Response.self) {
                    r.check("L2_S7_MATCH_\(st.authorId)", hist.summary.totalCalls == Int(st.notes) && hist.items.count == Int(st.notes) && hist.summary.uniqueCustomers == Int(st.customers))
                }
            }
        }
    }

    private static func demoPost(_ path: String, body: [String: Any]) -> (data: Data, status: Int) {
        let url = URL(string: path, relativeTo: URL(string: "https://posmegatech.com")!)!
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        return DemoMode.offlineSeedReply(for: req)
    }

    private static func demoStatus(_ path: String) -> Int {
        let url = URL(string: path, relativeTo: URL(string: "https://posmegatech.com")!)!
        return DemoMode.offlineSeedReply(for: URLRequest(url: url)).status
    }

    private static func demoWorldLan3(_ r: inout Run) {
        let today = VNDate.string(.now)
        let monthStart = String(today.prefix(7)) + "-01"

        // 0. P1: Lưu bền bản ghi cuộc gọi xuống ổ máy (tắt app mở lại không mất).
        let prevDrafts = CallDraftStore.load()
        let testDraft = LocalLoggedCall(
            id: "test-p1-draft",
            customerRef: "ref_demo_svg_01",
            posId: "sieu-vo-gao",
            posName: "Siêu Vô Gạo",
            customerName: "Khách Mẫu Đồng Tháp 01",
            maskedPhone: "090•••1101",
            channel: "Sim",
            outcome: "Nghe máy",
            answered: true,
            note: "Kiểm thử lưu bền P1",
            callbackHHMM: nil,
            createdAt: Date(timeIntervalSince1970: 1_765_000_000),
            hourVN: 10
        )
        CallDraftStore.save([testDraft])
        let reloadedDrafts = CallDraftStore.load()
        r.check("L3_P1_PERSIST_DISK", reloadedDrafts.first?.id == "test-p1-draft" && reloadedDrafts.first?.maskedPhone == "090•••1101")
        CallDraftStore.save(prevDrafts)

        // 1. M6: OrderQuery phải đính kèm withCarrier=1 để nhận ĐVVC/mã vận đơn sau khi web tối ưu đọc JSON gốc.
        let oq = OrderQuery(start: today, end: today, posIds: ["sieu-vo-gao"], group: "shipped", basis: "sent", title: "Test")
        r.check("L3_M6_WITH_CARRIER", oq.queryString.contains("withCarrier=1"))

        // 2. P2 (1 & 2): Thẻ ZBS cảnh báo hoàn Oxytetra khớp 100% với tab Vận đơn (5 đơn xuất, 2 đơn hoàn = 40,0%, không còn 12 đơn hay 66,7%).
        let snap = DemoMode.zbsAlertSnapshot()
        if let vdOxy = demoGet(&r, "L3_VD_OXY", "/api/app/van-don-s3?start=\(monthStart)&end=\(today)&posIds=oxytetra", as: API.VanDonS3Bundle.self),
           let ordOxy = demoGet(&r, "L3_ORD_OXY", "/api/raw/orders?posIds=oxytetra&start=\(monthStart)&end=\(today)&group=shipped", as: API.OrderPage.self),
           let uncOxy = demoGet(&r, "L3_UNC_OXY", "/api/raw/orders?posIds=oxytetra&start=\(monthStart)&end=\(today)&group=unconfirmed", as: API.OrderPage.self) {
            let shipped = Int(vdOxy.monthCarriers.total.orders)
            let returned = Int(vdOxy.monthCarriers.total.returned)
            let pct = shipped > 0 ? (Double(returned) / Double(shipped) * 100.0) : 0.0
            r.check("L3_P2_OXY_COUNT", snap.oxyMonthShippedCount == shipped && ordOxy.orders.count == shipped && shipped == 5)
            r.check("L3_P2_OXY_UNC", snap.oxyMonthUnconfirmedCount == uncOxy.orders.count)
            r.check("L3_P2_OXY_RETURN_PCT", returned == 2 && abs(pct - 40.0) < 0.01 && snap.oxyMonthReturnRateText == Fmt.pct(pct))
        }

        // 3. P2 (3 & 4): Số ĐT cộng tính tuyệt đối (không còn 11 với 13) & ROAS một số duy nhất giữa Sections, Marketing Analytics, và Chat ZBS.
        for (tag, s, e) in [("TODAY", today, today), ("MONTH", monthStart, today)] {
            if let sec = demoGet(&r, "L3_SEC_\(tag)", "/api/reports/sections?start=\(s)&end=\(e)&posIds=", as: API.Sections.self),
               let ana = demoGet(&r, "L3_MKT_ANA_\(tag)", "/api/marketing/analytics?start=\(s)&end=\(e)&posIds=", as: API.MktAnalytics.self),
               let rep = demoGet(&r, "L3_MKT_REP_\(tag)", "/api/reports/marketing?start=\(s)&end=\(e)&posIds=&basis=created&stage=all", as: API.Marketing.self) {
                let sumPeoplePhones = ana.people.reduce(0.0) { $0 + $1.m.phones }
                let sumRepPhones = rep.byMarketer.reduce(0.0) { $0 + $1.phones }
                let sumPeopleCost = ana.people.reduce(0.0) { $0 + $1.m.cost }
                let sumTeamsCost = ana.teams.reduce(0.0) { $0 + $1.m.cost }
                let sumTimelineCost = ana.timeline.reduce(0.0) { $0 + $1.m.cost }
                let secCost = sec.mkt.cost ?? 0
                let secRoas = secCost > 0 ? (sec.mkt.net / secCost) : 0
                let anaRoas = ana.current.roas ?? 0
                r.check("L3_P2_PHONES_\(tag)", abs(sumPeoplePhones - ana.current.phones) < 0.01 && abs(sumRepPhones - rep.summary.phones) < 0.01 && abs(ana.current.phones - rep.summary.phones) < 0.01)
                r.check("L3_P2_COST_\(tag)", abs(secCost - ana.current.cost) < 1 && abs(sumPeopleCost - ana.current.cost) < 1 && abs(sumTeamsCost - ana.current.cost) < 1 && (ana.timeline.isEmpty || abs(sumTimelineCost - ana.current.cost) < 1))
                r.check("L3_P2_ROAS_\(tag)", abs(secRoas - anaRoas) < 0.0001)
                if tag == "TODAY" {
                    r.check("L3_P2_CHAT_ROAS", snap.todayRoasText == Fmt.roas(anaRoas))
                }
            }
        }

        // 4. S16.1 + S16.2 + S16.3: Quyền nút Gọi theo người cầm khách, công tắc tắt sẵn trả 404, bật lên cấp quyền / thu hồi / chuyển khách.
        DemoMode.resetCallDelegationForTesting()
        defer { DemoMode.resetCallDelegationForTesting() }

        // Tìm đơn đầu tiên `sieu-vo-gao:MT90101` do NV905 (`cskh-1`) cầm khách
        let idEnc = API.encodeParam("sieu-vo-gao:MT90101")
        // Mặc định công tắc TẮT: /api/app/goi-quyen trả 404
        r.check("L3_S16_FLAG_OFF_404", demoStatus("/api/app/goi-quyen") == 404 && demoPost("/api/app/goi-quyen", body: ["action": "grant"]).status == 404)

        // Người cầm khách (holder = cskh-1 / NV905) mở đơn -> canDial == true, lấy dialPhone thành công
        DemoMode.currentDemoActor = "holder"
        if let detHolder = demoGet(&r, "L3_S16_HOLDER_VIEW", "/api/app/don-chi-tiet?id=\(idEnc)", as: API.OrderDetail.self),
           let dialHolder = demoGet(&r, "L3_S16_HOLDER_DIAL", "/api/app/don-chi-tiet?id=\(idEnc)&dial=1", as: API.OrderDetail.self),
           let ref = detHolder.phoneRef {
            r.check("L3_S16_HOLDER_OK", detHolder.canDial == true && detHolder.goiCapQuyenEnabled == false && (dialHolder.dialPhone?.isEmpty == false))

            // Đồng nghiệp B (colleague = cskh-2 / NV906) không cầm khách -> canDial == false, holderCode == NV905, gọi thẳng trả 403
            DemoMode.currentDemoActor = "colleague"
            if let detCol = demoGet(&r, "L3_S16_COL_VIEW", "/api/app/don-chi-tiet?id=\(idEnc)", as: API.OrderDetail.self) {
                r.check("L3_S16_COL_DIMMED", detCol.canDial == false && detCol.holderCode == "NV905")
            }
            r.check("L3_S16_COL_DIAL_403", demoStatus("/api/app/don-chi-tiet?id=\(idEnc)&dial=1") == 403)
            r.check("L3_S16_COL_CUST_403", demoStatus("/api/app/khach-goi?ref=\(API.encodeParam(ref))") == 403)

            // Leader của A mở đơn -> canDial == true, gọi thẳng được
            DemoMode.currentDemoActor = "leader"
            if let detLead = demoGet(&r, "L3_S16_LEAD_VIEW", "/api/app/don-chi-tiet?id=\(idEnc)", as: API.OrderDetail.self) {
                r.check("L3_S16_LEAD_OK", detLead.canDial == true && demoStatus("/api/app/don-chi-tiet?id=\(idEnc)&dial=1") == 200)
            }

            // Bật công tắc `goi_cap_quyen_v1`: A cấp quyền cho B "today" -> B gọi được -> A thu lại -> B lại 403 -> A chuyển khách cho B -> B cầm, A mất quyền
            DemoMode.isGoiCapQuyenEnabled = true
            DemoMode.currentDemoActor = "holder"
            let grantRes = demoPost("/api/app/goi-quyen", body: ["action": "grant", "customerRef": ref, "recipientUserId": "cskh-2", "duration": "today"])
            r.check("L3_S16_GRANT_200", grantRes.status == 200)

            DemoMode.currentDemoActor = "colleague"
            if let detGranted = demoGet(&r, "L3_S16_COL_GRANTED", "/api/app/don-chi-tiet?id=\(idEnc)", as: API.OrderDetail.self) {
                r.check("L3_S16_COL_CAN_DIAL_NOW", detGranted.canDial == true && detGranted.goiCapQuyenEnabled == true && demoStatus("/api/app/don-chi-tiet?id=\(idEnc)&dial=1") == 200)
            }

            DemoMode.currentDemoActor = "holder"
            if let state = demoGet(&r, "L3_S16_STATE", "/api/app/goi-quyen", as: API.CallDelegationState.self),
               let gId = state.grantedByMe.first?.id {
                r.check("L3_S16_REVOKE_200", demoPost("/api/app/goi-quyen", body: ["action": "revoke", "grantId": gId]).status == 200)
            }
            DemoMode.currentDemoActor = "colleague"
            r.check("L3_S16_REVOKED_403", demoStatus("/api/app/don-chi-tiet?id=\(idEnc)&dial=1") == 403)

            // Chuyển khách thiếu lý do -> 400; có lý do -> 200, B thành người cầm, A mất quyền gọi
            DemoMode.currentDemoActor = "holder"
            r.check("L3_S16_TRANSFER_NO_REASON_400", demoPost("/api/app/goi-quyen", body: ["action": "transfer", "customerRef": ref, "recipientUserId": "cskh-2", "reason": "   "]).status == 400)
            r.check("L3_S16_TRANSFER_OK", demoPost("/api/app/goi-quyen", body: ["action": "transfer", "customerRef": ref, "recipientUserId": "cskh-2", "reason": "Bàn giao ca chiều"]).status == 200)

            if let detOldHolder = demoGet(&r, "L3_S16_OLD_HOLDER", "/api/app/don-chi-tiet?id=\(idEnc)", as: API.OrderDetail.self) {
                r.check("L3_S16_OLD_HOLDER_LOST", detOldHolder.canDial == false && detOldHolder.holderCode == "NV906" && demoStatus("/api/app/don-chi-tiet?id=\(idEnc)&dial=1") == 403)
            }
            DemoMode.currentDemoActor = "colleague"
            if let detNewHolder = demoGet(&r, "L3_S16_NEW_HOLDER", "/api/app/don-chi-tiet?id=\(idEnc)", as: API.OrderDetail.self) {
                r.check("L3_S16_NEW_HOLDER_GAINED", detNewHolder.canDial == true && demoStatus("/api/app/don-chi-tiet?id=\(idEnc)&dial=1") == 200)
            }
        }
    }

    private static func demoWorldLan4(_ r: inout Run) {
        let today = VNDate.string(.now)
        let monthStart = String(today.prefix(7)) + "-01"
        let now = Date.now

        // 1. N5: Đường riêng `/api/app/khach-chi-tiet` trả đủ hồ sơ đã che giữa SĐT + quyền gọi S16; khách ngoài POS trả 403.
        r.check("L4_N5_LOCKED_403", demoStatus("/api/app/khach-chi-tiet?ref=ref_demo_locked_pos") == 403)
        if let cd = demoGet(&r, "L4_N5_KHACH_CHI_TIET", "/api/app/khach-chi-tiet?ref=ref_demo_03", as: API.CustomerDetail.self) {
            r.check("L4_N5_MASKED_PHONE", (cd.maskedPhone?.contains("•") == true) && (cd.phone?.contains("•") == true))

            // 2. Q6: Lịch sử mua của khách — danh sách xếp mới nhất lên đầu, còn `successRank == 1` ("Lần đầu") phải nằm ở đơn giao thành công CŨ NHẤT!
            let dates = cd.orders.compactMap(\.createdAt)
            let isDesc = zip(dates, dates.dropFirst()).allSatisfy { $0 >= $1 }
            let ranked = cd.orders.filter { $0.successRank != nil }
            r.check("L4_Q6_DESC_TIMELINE", isDesc && ranked.count >= 3)
            if let newestRanked = ranked.first, let oldestRanked = ranked.last {
                r.check("L4_Q6_RANK_ORDER", oldestRanked.successRank == 1 && newestRanked.successRank == ranked.count)
            }
        }

        // 3. Q4: Danh sách cuộc gọi & dải giờ hôm nay TUYỆT ĐỐI không có cuộc gọi hay đơn hàng nào ở giờ tương lai (> Date.now)!
        if let calls = demoGet(&r, "L4_Q4_CALLS", "/api/reports/calls?start=\(monthStart)&end=\(today)&team=cskh&posIds=", as: API.Calls.self) {
            for st in calls.staff {
                let aEnc = API.encodeParam(st.authorId)
                if let hist = demoGet(&r, "L4_Q4_HIST_\(st.authorId)", "/api/app/cuoc-goi-nv?authorId=\(aEnc)&start=\(monthStart)&end=\(today)&posIds=", as: API.StaffCallsS7Response.self) {
                    let hasFuture = hist.items.contains { item in
                        guard let dt = Fmt.parseISOFlex(item.createdAt) else { return true }
                        return dt > now
                    }
                    r.check("L4_Q4_NO_FUTURE_\(st.authorId)", !hasFuture)
                }
            }
        }
        if let s2Today = demoGet(&r, "L4_Q4_S2_TODAY", "/api/app/cskh-s2?day=\(today)&posIds=", as: API.CskhS2Addon.self) {
            var cal = Calendar(identifier: .gregorian)
            cal.timeZone = VNDate.tz
            let curH = cal.component(.hour, from: now)
            // Bản 32: lúc 23 giờ không còn giờ nào sau, khoảng 24...23 làm sập bài kiểm (Mac chạy 28/12 23h).
            let futureHourlySum = curH >= 23 ? 0 : ((curH + 1)...23).reduce(0) { $0 + (s2Today.summary?.hourly["\($1)"] ?? 0) }
            r.check("L4_Q4_NO_FUTURE_HOURLY_BARS", futureHourlySum == 0)
        }

        // 4. Q3: Bấm nút trên thẻ thông báo ZBS `app://van-don?period=today&pos=sieu-vo-gao` phải đổi CẢ `nav.pos` LẪN `nav.opsPeriod` (và hoàn tác về đúng kỳ cũ).
        MainActor.assumeIsolated {
            let nav = AppNav()
            nav.pos = ""
            nav.period = .month
            nav.opsPeriod = .month
            ZbsActionRouter.handle("app://van-don?period=today&pos=sieu-vo-gao", nav: nav)
            r.check("L4_Q3_OPS_PERIOD_CHANGED", nav.main == .ops && nav.pos == "sieu-vo-gao" && nav.opsPeriod == .today && nav.period == .today && nav.filterNotice != nil)
            nav.revertFilterNotice()
            r.check("L4_Q3_OPS_PERIOD_REVERTED", nav.pos == "" && nav.opsPeriod == .month && nav.period == .month && nav.filterNotice == nil)
        }
    }

    private static func demoWorldLan5(_ r: inout Run) {
        let today = VNDate.string(.now)
        let monthStart = String(today.prefix(7)) + "-01"

        // 1. A3: Build number >= 17.
        let buildStr = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "0"
        let buildNum = Int(buildStr) ?? 0
        r.check("L5_A3_BUILD_17_PLUS", buildNum >= 17)

        // 2. Q8 #6 + #7 + #8 + #9: Khách Mẫu Đồng Tháp 01 — tìm kiếm == thẻ khách == hồ sơ khách ("Đơn tạo"), địa chỉ không lặp tỉnh, thẻ kết quả cuộc gọi khớp ghi chú, giờ đơn gần nhất "Hôm nay ...".
        if let findRes = demoGet(&r, "L5_Q8_8_FIND", "/api/app/khach-tim?q=Dong%20Thap%2001&posIds=", as: API.UnifiedFindResult.self),
           let hit01 = findRes.customers.first(where: { $0.name.contains("Đồng Tháp 01") }),
           let card01 = demoGet(&r, "L5_Q8_9_CARD", "/api/app/khach-the?ref=ref_demo_svg_01", as: API.AppCustomerCard.self),
           let det01 = demoGet(&r, "L5_Q8_6_7_DETAIL", "/api/app/khach-chi-tiet?ref=ref_demo_01", as: API.CustomerDetail.self) {
            let profileOrders = det01.stats?.orders ?? -1
            r.check("L5_Q8_8_SAME_CREATED_ORDER_COUNT", hit01.orderCount == profileOrders && card01.orderCount == profileOrders)
            let addr = Fmt.dedupAddress(det01.profile?.address, province: det01.profile?.province) ?? ""
            r.check("L5_Q8_7_NO_DUP_PROVINCE", !addr.contains("Đồng Tháp, Đồng Tháp"))
            let stamp = Fmt.recentOrderStamp(card01.lastOrderAt) ?? ""
            r.check("L5_Q8_9_TODAY_STAMP", stamp.hasPrefix("Hôm nay "))
            let callsList: [API.OrderCallLog] = det01.calls ?? []
            let mismatchedBusyCall = callsList.contains { c in
                let msg = (c.content ?? "").lowercased()
                return msg.contains("máy bận") && (c.outcome == "nghe" || c.outcome == "chot_don")
            }
            r.check("L5_Q8_6_CALL_BADGE_MATCHES_NOTE", !mismatchedBusyCall)
        }

        // 3. Q8 #10 + #11: Chat Demo — 1 trạng thái duy nhất cho #MT90101 ở thẻ, lời dẫn và preview; bỏ ảnh vẽ sẵn "148,6 tr · 312 đơn".
        MainActor.assumeIsolated {
            let demoChat = DemoChat.make(me: ChatPerson(id: "me", name: "Chủ hệ thống", team: "all"))
            let expectedStatus = DemoMode.orderStatusName(pk: "sieu-vo-gao:MT90101") ?? "Đã nhận"
            let allMsgs = demoChat.rooms.flatMap(\.messages)
            let mtMsgs = allMsgs.filter {
                if case .don(let p) = $0.card { return p.orderId == "MT90101" }
                return false
            }
            let statusUnified = !mtMsgs.isEmpty && mtMsgs.allSatisfy { m in
                guard case .don(let p) = m.card else { return false }
                return p.statusName == expectedStatus && !m.text.lowercased().contains("chờ xuất kho") && m.text.contains(expectedStatus)
            }
            r.check("L5_Q8_10_UNIFIED_ORDER_CARD_STATUS", statusUnified)
            let hasFakeReceiptImage = allMsgs.contains { $0.attachment?.name == "bao-cao-ca-sang.jpg" || $0.text.contains("148,6") || $0.text.contains("312 đơn") }
            r.check("L5_Q8_11_A1_NO_FAKE_POS_REPORT", !hasFakeReceiptImage)
        }

        // 4. Q8 #13: Khách Mẫu Trà Vinh 12 — đơn gần nhất ở Tìm kiếm và ở "Khách vừa gọi" (/api/reports/care) khớp tuyệt đối 100%.
        if let findTV = demoGet(&r, "L5_Q8_13_FIND", "/api/app/khach-tim?q=Tra%20Vinh%2012&posIds=", as: API.UnifiedFindResult.self),
           let hitTV = findTV.customers.first(where: { $0.name.contains("Trà Vinh 12") }),
           let careTV = demoGet(&r, "L5_Q8_13_CARE", "/api/reports/care?assigned=all&sort=note_old&minDays=0&q=Tra%20Vinh%2012&page=1&posIds=", as: API.Care.self),
           let rowTV = careTV.rows.first(where: { ($0.name ?? "").contains("Trà Vinh 12") }) {
            r.check("L5_Q8_13_SAME_LAST_ORDER_NET", hitTV.lastOrderNet != nil && hitTV.lastOrderNet == rowTV.lastOrderNet && hitTV.lastOrderId == rowTV.lastOrderId)
        }

        // 5. D1: Số cuộc gọi giữa `/api/reports/calls` (tab CSKH / CallsView) và `/api/app/cuoc-goi-nv` (chi tiết NV) khớp tuyệt đối 100%.
        if let callsMonth = demoGet(&r, "L5_D1_CALLS", "/api/reports/calls?start=\(monthStart)&end=\(today)&team=cskh&posIds=", as: API.Calls.self) {
            for st in callsMonth.staff {
                let aEnc = API.encodeParam(st.authorId)
                if let hist = demoGet(&r, "L5_D1_HIST_\(st.authorId)", "/api/app/cuoc-goi-nv?authorId=\(aEnc)&start=\(monthStart)&end=\(today)&posIds=", as: API.StaffCallsS7Response.self) {
                    let s7Count = hist.summary.totalCalls
                    r.check("L5_D1_COUNT_MATCH_\(st.authorId)", Int(st.callCount) == s7Count && hist.items.count == s7Count)
                }
            }
        }

        // 6. D2: "Tổng chi tiêu" (`successNet`) của mọi khách CHỈ cộng đơn đã giao thành công ([3, 16]); khách 0 lần mua -> 0 đ.
        var checkedCustCount = 0
        for idx in 1...24 {
            let ref = String(format: "ref_demo_%02d", idx)
            if let det = demoGet(&r, "L5_D2_CUST_\(idx)", "/api/app/khach-chi-tiet?ref=\(ref)", as: API.CustomerDetail.self),
               let st = det.stats {
                let delivered = det.orders.filter { [3, 16].contains($0.statusCode ?? -1) }
                let expectedNet = delivered.reduce(0.0) { $0 + $1.net }
                r.check("L5_D2_SPEND_EQ_DELIVERED_\(idx)", Int(st.successOrders) == delivered.count && abs(st.successNet - expectedNet) < 0.5)
                checkedCustCount += 1
            }
        }
        r.check("L5_D2_ALL_24_CHECKED", checkedCustCount == 24)
    }

    private static func demoWorldLan6(_ r: inout Run) {
        let today = VNDate.string(.now)
        let monthStart = String(today.prefix(7)) + "-01"

        // 0. Build >= 18 cho Lần 6.
        let buildNum = Int(Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "0") ?? 0
        r.check("L6_BUILD_18_PLUS", buildNum >= 18)

        // 1. A4: Gửi tin trong ChatStore (demo = true) + cập nhật .sent & markDemoMessageSeen không bao giờ tranh chấp truy cập `rooms`.
        let ownerMeOpt = demoGet(&r, "L6_ME", "/api/auth/me", as: API.Me.self)
        if let ownerMe = ownerMeOpt {
            let a4Result: (appended: Bool, seenOk: Bool) = MainActor.assumeIsolated {
                let store = ChatStore.shared
                DemoMode.isActive = true
                store.me = ChatPerson(id: ownerMe.userId, name: ownerMe.displayName, team: ownerMe.team ?? "all")
                let seeded = DemoChat.make(me: store.me)
                store.people = seeded.people
                store.rooms = seeded.rooms
                store.demo = true
                store.loaded = true
                let beforeCount = store.rooms.first(where: { $0.id == "g-sale1" })?.messages.count ?? 0
                store.send("g-sale1", text: "Kiểm thử gửi tin Demo A4 không văng", replyTo: nil, attachment: nil)
                let afterRoom = store.rooms.first(where: { $0.id == "g-sale1" })
                let sentMsg = afterRoom?.messages.last
                let appended = (afterRoom?.messages.count ?? 0) == beforeCount + 1 && sentMsg != nil
                var seenOk = false
                if let sentId = sentMsg?.id {
                    store.update("g-sale1", sentId) { $0.state = .sent }
                    store.markDemoMessageSeen("g-sale1", sentId)
                    let updated = store.rooms.first(where: { $0.id == "g-sale1" })?.messages.first(where: { $0.id == sentId })
                    seenOk = (updated?.state == .seen && updated?.seenBy == 4)
                }
                return (appended, seenOk)
            }
            r.check("L6_A4_DEMO_SEND_APPENDED", a4Result.appended)
            r.check("L6_A4_DEMO_SEEN_NO_CRASH", a4Result.seenOk)
        }

        // 2. #1 + #2 + #10: Ghi cuộc gọi Sim · Nghe máy cho Khách Mẫu Trà Vinh 12 (bằng tài khoản chủ NV100) -> hiện ngay trong Nhật ký cuộc gọi ở Hồ sơ khách,
        //    đơn gần nhất của Trà Vinh 12 là MT90131 (#10), và "N người gọi" ở CSKH vẫn là 4 người (không tính NV100, #2).
        let backupLocalCalls = CallDraftStore.load()
        defer { CallDraftStore.save(backupLocalCalls) }
        CallDraftStore.save([])

        if let findTV = demoGet(&r, "L6_10_FIND_TV12", "/api/app/khach-tim?q=Tra%20Vinh%2012&posIds=", as: API.UnifiedFindResult.self),
           let hitTV = findTV.customers.first(where: { $0.name.contains("Trà Vinh 12") }) {
            r.check("L6_10_TV12_LAST_ORDER_MT90131", hitTV.lastOrderId == "MT90131")

            let testCall = LocalLoggedCall(
                id: "l6-test-tv12",
                customerRef: hitTV.ref,
                posId: hitTV.posId,
                posName: hitTV.posName,
                customerName: hitTV.name,
                maskedPhone: hitTV.maskedPhone,
                channel: "Sim",
                outcome: "Nghe máy · Quan tâm",
                answered: true,
                note: "Khách Trà Vinh 12 hẹn tuần sau lấy thêm combo",
                callbackHHMM: nil,
                createdAt: .now,
                hourVN: 9,
                authorId: "owner-demo",
                authorName: "Nguyễn Minh Mẫu · NV100"
            )
            CallDraftStore.save([testCall])

            if let detTV = demoGet(&r, "L6_1_DETAIL_TV12", "/api/app/khach-chi-tiet?ref=\(hitTV.ref)", as: API.CustomerDetail.self) {
                let topCall = detTV.calls?.first
                r.check(
                    "L6_1_LOGGED_CALL_IN_CUSTOMER_PROFILE",
                    topCall?.id == "l6-test-tv12" && topCall?.kenh == "sim" && topCall?.outcome == "nghe"
                )
            }

            if let callsToday = demoGet(&r, "L6_2_CALLS_TODAY", "/api/reports/calls?start=\(today)&end=\(today)&team=cskh&posIds=", as: API.Calls.self),
               let ownerMe = ownerMeOpt {
                let merged = LocalCallLedger.mergedStaff(serverStaff: callsToday.staff, localCalls: [testCall], me: ownerMe)
                let activeCallers = LocalCallLedger.activeCallerCount(in: merged, me: ownerMe)
                let hasNV100Name = merged.contains { $0.name.uppercased().contains("NV100") }
                r.check("L6_2_EXCLUDE_OWNER_NV100_CALLERS", activeCallers == 4 && !hasNV100Name)
            }
        }
        CallDraftStore.save([])

        // Build 21 S3: chủ hệ thống nhận theo quyền tài khoản (role owner), không theo mã nhân viên viết cứng.
        func meJSON(_ id: String, _ name: String, _ role: String) -> API.Me? {
            let j = "{\"userId\":\"\(id)\",\"email\":\"x@megatech.test\",\"displayName\":\"\(name)\",\"role\":\"\(role)\",\"views\":[\"calls\"],\"posIds\":[],\"team\":\"cskh\"}"
            return try? JSONDecoder().decode(API.Me.self, from: Data(j.utf8))
        }
        if let ownerB = meJSON("chu-b", "Chủ Mẫu B · NV777", "owner"), let staffMe = meJSON("cskh-1", "NV905 - Nhân viên Mẫu", "staff") {
            func row(_ id: String, _ name: String, _ calls: Double) -> API.CallStaff {
                API.CallStaff(authorId: id, name: name, department: "CSKH", assigned: 0, notes: calls, customers: 0, orders: 0, net: 0, activeDays: 1, byDay: nil, cuoc: calls)
            }
            let rows = [row("chu-b", "Chủ Mẫu B · NV777", 3), row("cskh-1", "NV905 - Nhân viên Mẫu", 2), row("cskh-2", "Nhân viên Mẫu NV100", 1)]
            r.check("B21_S3_OWNER_BY_ROLE_NOT_CODE", LocalCallLedger.isOwnerAccount(authorId: "chu-b", name: "Chủ Mẫu B · NV777", me: ownerB))
            r.check("B21_S3_CODE_NV100_NOT_OWNER", !LocalCallLedger.isOwnerAccount(authorId: "cskh-2", name: "Nhân viên Mẫu NV100", me: ownerB)
                && !LocalCallLedger.isOwnerAccount(authorId: "cskh-2", name: "Nhân viên Mẫu NV100", me: staffMe))
            r.check("B21_S3_STAFF_VIEWER_NOT_OWNER", !LocalCallLedger.isOwnerAccount(authorId: "cskh-1", name: "NV905 - Nhân viên Mẫu", me: staffMe))
            r.check("B21_S3_ACTIVE_CALLERS", LocalCallLedger.activeCallerCount(in: rows, me: ownerB) == 2 && LocalCallLedger.activeCallerCount(in: rows, me: staffMe) == 3)
            let merged = LocalCallLedger.mergedStaff(serverStaff: rows, localCalls: [], me: ownerB)
            r.check("B21_S3_MERGED_DROPS_OWNER_ONLY", merged.map(\.authorId) == ["cskh-1", "cskh-2"])
        } else {
            r.check("B21_S3_ME_DECODE", false)
        }

        // Build 21 S2: pancake-ref đọc cờ prevCutoff (hôm qua cắt cùng giờ); bản máy chủ cũ không có cờ thì coi như không cắt.
        do {
            let withCut = "{\"start\":\"2026-12-22\",\"end\":\"2026-12-22\",\"prevStart\":\"2026-12-21\",\"prevEnd\":\"2026-12-21\",\"prevCutoff\":true,\"current\":[],\"previous\":[]}"
            let noCut = "{\"start\":\"2026-12-22\",\"end\":\"2026-12-22\",\"prevStart\":\"2026-12-21\",\"prevEnd\":\"2026-12-21\",\"current\":[],\"previous\":[]}"
            let a = try? JSONDecoder().decode(API.PancakeRef.self, from: Data(withCut.utf8))
            let b = try? JSONDecoder().decode(API.PancakeRef.self, from: Data(noCut.utf8))
            r.check("B21_S2_PREV_CUTOFF_DECODE", a?.prevCutoff == true && b != nil && b?.prevCutoff == nil)
        }

        // Bản 26: prevCutoff có thể là chữ giờ cắt (máy chủ cũ, kỳ có hôm nay), null (kỳ cũ), thiếu trường, hay true/false kèm prevCutoffTime.
        // Trước đây khai Bool? nên chữ "08:35" làm hỏng cả PancakeRef (mã vẫn 200, app không thử lại): ô Doanh thu công ty lỗi mãi.
        do {
            func ref(_ cut: String) -> API.PancakeRef? {
                let j = "{\"start\":\"2026-12-25\",\"end\":\"2026-12-25\",\"prevStart\":\"2026-12-24\",\"prevEnd\":\"2026-12-24\"\(cut)\"current\":[],\"previous\":[]}"
                return try? JSONDecoder().decode(API.PancakeRef.self, from: Data(j.utf8))
            }
            let chu = ref(",\"prevCutoff\":\"08:35\",")
            r.check("B26_PREV_CUTOFF_CHU", chu != nil && chu?.prevCutoff == true && chu?.prevCutoffTime == "08:35")
            let rong = ref(",\"prevCutoff\":\"\",")
            r.check("B26_PREV_CUTOFF_CHU_RONG", rong != nil && rong?.prevCutoff == nil && rong?.prevCutoffTime == nil)
            let null = ref(",\"prevCutoff\":null,")
            r.check("B26_PREV_CUTOFF_NULL", null != nil && null?.prevCutoff == nil && null?.prevCutoffTime == nil)
            let thieu = ref(",")
            r.check("B26_PREV_CUTOFF_THIEU", thieu != nil && thieu?.prevCutoff == nil && thieu?.prevCutoffTime == nil)
            let dung = ref(",\"prevCutoff\":true,\"prevCutoffTime\":\"08:35\",")
            r.check("B26_PREV_CUTOFF_TRUE", dung != nil && dung?.prevCutoff == true && dung?.prevCutoffTime == "08:35")
            let sai = ref(",\"prevCutoff\":false,\"prevCutoffTime\":null,")
            r.check("B26_PREV_CUTOFF_FALSE", sai != nil && sai?.prevCutoff == false && sai?.prevCutoffTime == nil)
            let so = ref(",\"prevCutoff\":1,")
            r.check("B26_PREV_CUTOFF_KIEU_LA", so != nil && so?.prevCutoff == nil)
            // Thẻ Doanh thu công ty: chữ giờ cắt vẫn cho dòng so cùng giờ hôm qua như true.
            r.check("B26_PREV_CUTOFF_CHU_GIONG_TRUE", chu?.prevCutoff == dung?.prevCutoff)
            // Dòng [GIAIMA] (bản Debug): có vị trí trường và kiểu lỗi, không có giá trị.
            struct Cu: Decodable { let prevCutoff: Bool?; let tien: Double? }
            do { _ = try JSONDecoder().decode(Cu.self, from: Data("{\"prevCutoff\":\"08:35\",\"tien\":1234567}".utf8)); r.check("B26_GIAIMA_MO_TA", false) }
            catch let e as DecodingError {
                let m = API.giaiMaMoTa(e)
                r.check("B26_GIAIMA_MO_TA", m.hasPrefix("prevCutoff typeMismatch") && !m.contains("08:35") && !m.contains("1234567"))
            } catch { r.check("B26_GIAIMA_MO_TA", false) }
        }

        // Bản 26 F1: bảng tra khách CSKH không văng khi hai khách trùng số che, hai khách không số; KPI trùng mã giữ dòng đầu.
        do {
            func dong(_ id: String, _ pos: String, _ phone: String?, _ ref: String?) -> String {
                let p = phone.map { "\"\($0)\"" } ?? "null"; let f = ref.map { "\"\($0)\"" } ?? "null"
                return "{\"id\":\"\(id)\",\"posId\":\"\(pos)\",\"posName\":\"P\",\"name\":\"A\",\"phone\":\(p),\"phoneRef\":\(f),\"assignedName\":null,\"orderCount\":1,\"succeedOrders\":1,\"purchased\":1,\"lastOrderAt\":null,\"lastOrderId\":null,\"lastOrderNet\":null,\"noteCount\":0,\"lastNoteAt\":null,\"daysSinceNote\":null,\"notes\":[]}"
            }
            let j = "[" + [dong("1", "p1", "090•••1101", "r1"), dong("2", "p1", "090•••1101", "r2"),
                           dong("3", "p1", nil, nil), dong("4", "p1", nil, nil),
                           dong("5", "p1", "0901231101", nil), dong("6", "p1", "0901231101", nil)].joined(separator: ",") + "]"
            let rows = (try? JSONDecoder().decode([API.CareRow].self, from: Data(j.utf8))) ?? []
            let b = CareKhoa.bang(rows)
            r.check("B26_F1_CARE_DECODE", rows.count == 6)
            r.check("B26_F1_CARE_CHE_TRUNG", CareKhoa.tim(b, customerRef: "r2", posId: "p1", phone: "090•••1101")?.id == "2"
                    && CareKhoa.tim(b, customerRef: "", posId: "p1", phone: "090•••1101") == nil)
            r.check("B26_F1_CARE_KHONG_SO", CareKhoa.tim(b, customerRef: "care:p1:4", posId: "p1", phone: nil)?.id == "4")
            r.check("B26_F1_CARE_SO_DU", CareKhoa.tim(b, customerRef: "", posId: "p1", phone: "0901 231 101")?.id == "5")
            let kpi = Dictionary([("nv1", 10.0), ("nv1", 20.0), ("nv2", 5.0)], uniquingKeysWith: { a, _ in a })
            r.check("B26_F1_KPI_TRUNG_MA", kpi["nv1"] == 10 && kpi.count == 2)
        }

        // Bản 26 D: 7 cửa hàng một bảng, đúng thứ tự; tên cũ (không phân biệt hoa thường, dấu) vẫn ra đúng mã; mã lạ hiện tên máy chủ.
        r.check("B26_D_BAY_CUA_HANG", PosInfo.order == ["sieu-vo-gao", "oxytetra", "ho-hap-combo-2", "bio-nano", "thuy-san", "megaroot", "mgt-apex"]
                && PosBreakdown.order == PosInfo.order && PosInfo.count == 7 && PosInfo.has("ho-hap-combo-2"))
        r.check("B26_D_TEN", PosInfo.names["sieu-vo-gao"] == "MGT - GENTADOX" && PosInfo.short["ho-hap-combo-2"] == "Hô hấp 2"
                && PosInfo.abbr["oxytetra"] == "MYCOS" && PosBreakdown.short["mgt-apex"] == "Apex")
        do {
            let cu: [(String, String)] = [("Siêu Vô Gạo", "sieu-vo-gao"), ("Oxytetra - Megatech", "oxytetra"), ("Oxytetra", "oxytetra"),
                ("HÔ HẤP - COMBO 2", "ho-hap-combo-2"), ("BIO NANO", "bio-nano"), ("TEAM GÀ", "bio-nano"), ("THỦY SẢN MEGATECH", "thuy-san"),
                ("MGT- THUỶ SẢN", "thuy-san"), ("MEGAROOT", "megaroot"), ("MGT APEX", "mgt-apex"), ("sieu vo gao", "sieu-vo-gao"),
                ("mgt - thủy sản", "thuy-san"), ("MGT - HÔ HẤP & COMBO 2", "ho-hap-combo-2"), ("Doxy Tylo", "bio-nano")]
            r.check("B26_D_TEN_CU", cu.allSatisfy { PosInfo.id(forName: $0.0) == $0.1 } && PosInfo.id(forName: "Tổng") == nil && PosInfo.id(forName: "") == nil)
            r.check("B26_D_MA_LA", PosInfo.ten("pos-moi", mayChu: "Cửa hàng mới") == "Cửa hàng mới" && PosInfo.ten("oxytetra", mayChu: "Oxytetra") == "MGT - MYCOS SUIS"
                    && PosInfo.ten(nil, mayChu: nil) == "")
            let row = API.ShipPosRow(name: "BIO NANO", sale: 1, cskh: 0, other: 0, total: 1, net: 1)
            let rowMa = API.ShipPosRow(name: "Tên lạ", sale: 1, cskh: 0, other: 0, total: 1, net: 1, posId: "megaroot")
            r.check("B26_D_VD_DONG", row.maCuaHang == "bio-nano" && row.tenHien == "MGT - DOXY TYLO" && rowMa.maCuaHang == "megaroot" && rowMa.tenHien == "MGT - MEGAROOT")
        }
        // Bản 26 F13: nhóm đơn theo cửa hàng; đổi cửa hàng thì nhóm không có về "all"; khoá cũ skgk đọc thành all.
        r.check("B26_F13_TEN", NhomDon.ten("all") == "Tất cả sản phẩm" && NhomDon.ten("oxy") == "Combo Oxytetra" && NhomDon.ten("sat-trung") == "CB2 (Bencid + Glucan)"
                && Fmt.productGroup("ho-hap") == "Hô hấp (Flo + Brom)" && Fmt.productGroup("all") == "")
        r.check("B26_F13_THEO_CUA_HANG", NhomDon.nhom(pos: "sieu-vo-gao") == ["gentadox", "oxy", "sat-trung", "flo-doxy", "doxytylo", "khac"]
                && NhomDon.nhom(pos: "bio-nano") == ["doxytylo", "khac"] && NhomDon.nhom(pos: "ho-hap-combo-2") == ["ho-hap", "sat-trung", "khac"]
                && NhomDon.nhom(pos: "").count == 7 && !NhomDon.coChon(pos: "oxytetra") && !NhomDon.coChon(pos: "mgt-apex") && NhomDon.coChon(pos: ""))
        r.check("B26_F13_VE_TAT_CA", NhomDon.chuan("gentadox", pos: "ho-hap-combo-2") == "all" && NhomDon.chuan("sat-trung", pos: "ho-hap-combo-2") == "sat-trung"
                && NhomDon.chuan("skgk", pos: "") == "all" && NhomDon.chuan("all", pos: "oxytetra") == "all")
        do {
            let nav = AppNav(); nav.product = "gentadox"; nav.pos = "sieu-vo-gao"
            let giu = nav.product == "gentadox"
            nav.pos = "ho-hap-combo-2"
            r.check("B26_F13_NAV_DOI_CUA_HANG", giu && nav.product == "all")
            let kho = UserDefaults.standard, cu = kho.string(forKey: NavMemory.productKey)
            kho.set("skgk", forKey: NavMemory.productKey)
            r.check("B26_F13_NHO_SKGK", NavMemory.product == "all")
            if let cu { kho.set(cu, forKey: NavMemory.productKey) } else { kho.removeObject(forKey: NavMemory.productKey) }
        }

        // Bản 26 phần 3 (E1): tấm Bộ lọc: cửa hàng theo quyền, một cửa hàng thì ẩn khối POS; khoảng ngày trên ô kỳ.
        r.check("B26_E1_CUA_HANG", ScopeFilterSheet.cuaHangDuocXem(role: "owner", posIds: ["oxytetra"]) == PosInfo.order
                && ScopeFilterSheet.cuaHangDuocXem(role: "staff", posIds: ["mgt-apex", "sieu-vo-gao"]) == ["sieu-vo-gao", "mgt-apex"]
                && ScopeFilterSheet.cuaHangDuocXem(role: "staff", posIds: nil) == PosInfo.order)
        r.check("B26_E1_MOT_CUA_HANG", !ScopeFilterSheet.hienKhoiPos(role: "staff", posIds: ["thuy-san"]) && ScopeFilterSheet.hienKhoiPos(role: "staff", posIds: ["thuy-san", "megaroot"]))
        r.check("B26_E1_KHOANG", KhoangNgay.chu(("2026-12-19", "2026-12-25"), gon: true) == "19 đến 25/12"
                && KhoangNgay.chu(("2026-12-19", "2026-12-25"), gon: false) == "19/12 đến 25/12"
                && KhoangNgay.chu(("2026-11-28", "2026-12-02"), gon: true) == "28/11 đến 02/12" && KhoangNgay.chu(("2026-12-25", "2026-12-25"), gon: true) == "25/12")

        // Bản 26 phần 4: đơn chốt theo ngày tạo, dem=tong-quan / cuoc-goi; hrTeam; ô mới Optional (NavMemory cũ vẫn đọc được).
        do {
            let f = OrderFilters(range: ("2026-12-01", "2026-12-25"), pos: "oxytetra", team: "cskh")
            var dc = OrderQuery.donChot(f, sellerId: "s1", title: "x")
            dc.hrTeam = "t 1"
            let qs = dc.queryString
            r.check("B26_P4_DON_CHOT", qs.contains("group=closed") && qs.contains("basis=created") && qs.contains("dem=tong-quan") && qs.contains("hrTeam=t%201") && qs.contains("sellerId=s1") && !qs.contains("basis=confirmed"))
            let cg = OrderQuery.donChot(f, title: "x", dem: "cuoc-goi").queryString
            r.check("B26_P4_CUOC_GOI", cg.contains("dem=cuoc-goi") && cg.contains("basis=created"))
            let cu = try? JSONDecoder().decode(OrderQuery.self, from: Data(#"{"start":"2026-12-01","end":"2026-12-02","posIds":[],"group":"closed","sellerId":"","basis":"confirmed","q":"","title":"Đơn chốt","team":"all","product":"all","carrier":"","marketerId":"","mktOnly":false}"#.utf8))
            r.check("B26_P4_NAVMEMORY_CU", cu != nil && cu?.dem == nil && cu?.hrTeam == nil && cu?.queryString.contains("dem=") == false)
            let tq = OrderQuery(start: "2026-12-01", end: "2026-12-02", group: "shipping", basis: "confirmed").theoTongQuan().queryString
            var ca = OrderQuery(start: "2026-12-25", end: "2026-12-25", group: "closed", basis: "created", dem: "trong-ca", shift: "chieu")
            ca.carrier = "VTP"; ca.locStatus = ["17", "1"]
            let caQ = ca.queryString
            let locMa = API.encodeParam(#"[{"f":"status","m":"in","v":["17","1"]},{"f":"carrier","m":"in","v":["VTP"]}]"#)
            r.check("B26_P4_TRONG_CA_LOC", caQ.contains("shift=chieu") && caQ.contains("dem=trong-ca") && caQ.contains("loc=" + locMa))
            r.check("B26_P4_MA_CHOT", OrderQuery.maDaChot.count == 15 && !OrderQuery.maDaChot.contains("0") && !OrderQuery.maDaChot.contains("7"))
            r.check("B26_P4_THEO_TONG_QUAN", tq.contains("basis=created") && tq.contains("dem=tong-quan") && tq.contains("group=shipping"))
            let cP = DemoMode.offlineSeedReply(for: URLRequest(url: URL(string: "/api/raw/orders?posIds=&start=2026-11-01&end=2026-12-25&basis=created&group=closed&dem=tong-quan&only=total", relativeTo: URL(string: "https://posmegatech.com")!)!))
            let tot = try? JSONDecoder().decode(API.OrderTotal.self, from: cP.data)
            let cuTot = try? JSONDecoder().decode(API.OrderTotal.self, from: Data(#"{"page":1,"hasMore":false,"orders":[]}"#.utf8))
            do {
                var g = OrderQuery(start: "2026-12-01", end: "2026-12-25"); g.basis = "created"; g.dem = "trong-ca"; g.shift = "ca-1"; g.locStatus = OrderQuery.maDaChot; g.hrTeam = "t1"; g.posIds = ["p1"]
                var a = g; a.basis = "confirmed"; let ra = OrderFilterSheet.sauLoc(goc: g, moi: a)
                var b = g; b.group = "cancelled"; let rb = OrderFilterSheet.sauLoc(goc: g, moi: b)
                var c = g; c.start = "2026-12-10"; c.posIds = ["p2"]; let rc = OrderFilterSheet.sauLoc(goc: g, moi: c)
                r.check("B26_LOC_DON_BO_DEM", ra.dem == nil && ra.shift == nil && ra.locStatus == nil && ra.hrTeam == "t1" && ra.posIds == ["p1"] && ra.start == g.start
                    && rb.dem == "trong-ca" && rb.shift == "ca-1" && rb.locStatus == nil
                    && rc.dem == "trong-ca" && rc.shift == "ca-1" && rc.locStatus == OrderQuery.maDaChot && rc.start == "2026-12-10")
            }
            do {
                let v = OrderQuery(start: "2026-12-01", end: "2026-12-25", group: "closed").vaoChoXn(OrderQuery.maChuaXuat).queryString
                let c = OrderQuery.choXacNhan(start: "2026-12-01", end: "2026-12-25", posIds: []).queryString
                let d = OrderQuery.chuyenDi(start: "2026-12-01", end: "2026-12-25", posIds: ["p1"], title: "x", vdDept: "khac").queryString
                let h = OrderQuery.vanDon("returned", start: "2026-12-01", end: "2026-12-25", posIds: [], title: "x").queryString
                let loc17 = API.encodeParam(#"[{"f":"status","m":"in","v":["17"]}]"#)
                r.check("B27_BANG_A", v.contains("basis=confirmed") && v.contains("dem=vao-cho-xn") && !v.contains("group=") && v.contains(API.encodeParam(#""v":["17","1","8""#))
                    && c.contains("loc=\(loc17)") && !c.contains("group=") && c.contains("basis=created")
                    && d.contains("basis=sent") && d.contains("dem=chuyen-di") && d.contains("vdDept=khac") && !d.contains("group=")
                    && h.contains("group=returned") && h.contains("dem=chuyen-di")
                    && NhomKhach.theo("90+")?.group == "90+" && NhomKhach.theo("loyal")?.segment == "loyal")
            }
            r.check("B26_P4_ONLY_TOTAL", (tot?.total?.orders ?? 0) > 0 && tot?.total?.phones != nil && cuTot != nil && cuTot?.total == nil)
        }

        // Bản 26 F7: thẻ rút gọn 403 đọc được thành AppOrderCard (trạng thái thật).
        do {
            let b = Data(#"{"authorized":false,"id":"oxytetra:MT1","orderId":"MT1","posId":"oxytetra","posName":"Oxytetra","statusCode":2,"statusName":"Đang giao"}"#.utf8)
            let e = API.APIError(message: "x", status: 403, reason: .forbidden, body: b)
            let the = e.body.flatMap { try? JSONDecoder().decode(API.AppOrderCard.self, from: $0) }
            r.check("B26_F7_THE_403", the?.authorized == false && the?.statusName == "Đang giao" && the?.orderId == "MT1")
        }
        // Bản 26 F8: 6 cảm xúc nhanh đúng bộ máy chủ nhận.
        r.check("B26_F8_CAM_XUC", ChatStore.camXucMayChu == ["❤️", "👍", "😂", "😮", "😢", "😡"] && !ChatStore.camXucMayChu.contains("😆") && !ChatStore.camXucMayChu.contains("😠"))
        // Bản 26 F11: dòng thay đổi tuyển dụng đọc `col` khi thiếu `field`, giá trị số.
        do {
            let a = try? JSONDecoder().decode([API.RecruitEvent.Change].self, from: Data(#"[{"col":"Trạng thái","from":"Mới","to":"Hẹn"},{"field":"Lương","col":"x","from":7,"to":8.5}]"#.utf8))
            r.check("B26_F11_COL", a?.first?.field == "Trạng thái" && a?.last?.field == "Lương" && a?.last?.from == "7" && a?.last?.to == "8.5")
        }
        // Bản 26 F12: trackingCode là số vẫn đọc được.
        do {
            let h = try? JSONDecoder().decode(API.OrderSearchHit.self, from: Data(#"{"id":"a:1","orderId":"1","posId":"a","posName":"A","statusCode":2,"statusName":"Đang giao","net":100,"maskedPhone":"09xx","trackingCode":84123456789}"#.utf8))
            r.check("B26_F12_MA_SO", h?.trackingCode == "84123456789" && h?.orderId == "1")
        }
        // Bản 26 F14: gói số ảo don-chi-tiet mang khoá mới; raw/orders/detail không có.
        do {
            func goi(_ p: String) -> [String: Any]? {
                let rep = DemoMode.offlineSeedReply(for: URLRequest(url: URL(string: p, relativeTo: URL(string: "https://posmegatech.com")!)!))
                return (try? JSONSerialization.jsonObject(with: rep.data)) as? [String: Any]
            }
            let moi = goi("/api/app/don-chi-tiet?id=sieu-vo-gao%3AMT90101"), cu = goi("/api/raw/orders/detail?id=sieu-vo-gao%3AMT90101")
            let khoa = ["sellerAssignedAt", "warehouse", "receiver", "pancakeUrl"]
            r.check("B26_F14_GOI_TACH", moi.map { m in khoa.allSatisfy { m.keys.contains($0) } } == true && cu.map { c in khoa.allSatisfy { !c.keys.contains($0) } } == true)
        }

        // Bản 26 F5: /api/auth/me có `pages` thì canView theo pages; Mentor chưa gán team hiện đúng câu máy chủ.
        do {
            let co = try? JSONDecoder().decode(API.Me.self, from: Data(#"{"userId":"u1","email":"a@b.c","displayName":"NV","role":"mentor","title":null,"views":["calls"],"posIds":[],"team":"cskh","mfaEnabled":false,"status":"active","hasPassword":true,"providers":[],"pages":["care","cskh-overview"]}"#.utf8))
            let khong = try? JSONDecoder().decode(API.Me.self, from: Data(#"{"userId":"u1","email":"a@b.c","displayName":"NV","role":"staff","views":["calls"],"posIds":[],"team":"cskh"}"#.utf8))
            r.check("B26_F5_PAGES", co?.canView("care") == true && co?.canView("calls") == false && co?.canSeeCskhTab == true
                    && khong?.pages == nil && khong?.canView("calls") == true && khong?.canView("care") == false)
            r.check("B26_F5_MENTOR", API.laMentorChuaGan(Data(#"{"mentorReport":true,"rows":[]}"#.utf8)) && !API.laMentorChuaGan(Data(#"{"rows":[]}"#.utf8))
                    && LoadError.text(API.APIError(message: "Tài khoản Mentor này chưa được gán team.", status: 403, reason: .forbidden)) == API.cauMentor
                    && LoadError.text(API.APIError(message: "khác", status: 403, reason: .forbidden)) == "Tài khoản chưa được xem phần này")
        }

        // Bản 26 F3: kỳ dài máy chủ đang tính: 202 + x-thp-long, 202 + longJob, 409 "Kỳ dài đang tính"; mã khác thì không.
        do {
            let longJob = Data("{\"longJob\":{\"id\":\"j1\"}}".utf8), rong = Data("{}".utf8)
            let c409 = Data("{\"error\":\"Kỳ dài đang tính, thử lại sau 1 đến 2 phút.\"}".utf8)
            r.check("B26_F3_202_DAU", KyDai.laDangTinh(status: 202, thpLong: true, data: rong))
            r.check("B26_F3_202_LONGJOB", KyDai.laDangTinh(status: 202, thpLong: false, data: longJob))
            r.check("B26_F3_409", KyDai.laDangTinh(status: 409, thpLong: false, data: c409))
            r.check("B26_F3_KHAC", !KyDai.laDangTinh(status: 202, thpLong: false, data: rong) && !KyDai.laDangTinh(status: 409, thpLong: false, data: rong)
                    && !KyDai.laDangTinh(status: 200, thpLong: true, data: longJob))
        }

        // Build 21 T10: tab đã lưu của bản cũ (kể cả giá trị lạ) mở lên không lỗi; Sale / MKT lưu được.
        do {
            let saved = UserDefaults.standard.string(forKey: NavMemory.tabKey)
            var ok = true
            for (raw, want) in [("depts", AppTab.depts), ("home", .overview), ("more", .more), ("chat", .chat), ("sale", .sale), ("mkt", .mkt), ("khong-co", .overview), ("", .overview)] {
                UserDefaults.standard.set(raw, forKey: NavMemory.tabKey)
                if NavMemory.open == .last && NavMemory.launchTab != want { ok = false }
            }
            if let saved { UserDefaults.standard.set(saved, forKey: NavMemory.tabKey) } else { UserDefaults.standard.removeObject(forKey: NavMemory.tabKey) }
            let nav = AppNav()
            nav.main = .sale; nav.salePath = [.deptsList, .profile]
            nav.main = .cskh
            let kept = nav.salePath.count == 2
            nav.main = .sale
            let back = nav.main == .sale && nav.salePath.count == 2
            nav.main = .sale
            r.check("B21_T10_OLD_SAVED_TAB", ok)
            r.check("B21_T8_SALE_PATH_KEPT_AND_RESELECT_TOP", kept && back && nav.salePath.isEmpty && nav.path(for: .mkt).isEmpty)
        }

        // Build 21 K4: đổi ảnh khi đang phóng to (cùng cỡ, khác cỡ) thì mức nhỏ nhất vẫn vừa đúng bề ngang màn.
        // K1: cỡ ảnh như Zalo.
        MainActor.assumeIsolated {
            func img(_ w: CGFloat, _ h: CGFloat) -> UIImage {
                let f = UIGraphicsImageRendererFormat(); f.scale = 1
                return UIGraphicsImageRenderer(size: CGSize(width: w, height: h), format: f).image { c in UIColor.gray.setFill(); c.fill(CGRect(x: 0, y: 0, width: w, height: h)) }
            }
            func fitsAfterSwap(_ a: UIImage, _ b: UIImage) -> Bool {
                let sv = ZoomImage.FitScrollView(frame: CGRect(x: 0, y: 0, width: 440, height: 900))
                let iv = UIImageView(image: a)
                let co = ZoomImage.Coordinator()
                co.imageView = iv
                sv.delegate = co
                sv.addSubview(iv)
                sv.layoutIfNeeded()
                sv.zoomScale = sv.minimumZoomScale * 2.5
                sv.replaceImage(b, in: iv)
                sv.setZoomScale(sv.minimumZoomScale, animated: false)
                sv.layoutIfNeeded()
                let ok = abs(iv.frame.width - sv.bounds.width) < 0.5
                withExtendedLifetime(co) {}
                return ok
            }
            r.check("B21_K4_SWAP_SAME_SIZE", fitsAfterSwap(img(1080, 2000), img(1080, 2000)))
            r.check("B21_K4_SWAP_SMALL_TO_FULL", fitsAfterSwap(img(440, 3697), img(1080, 9076)))
            r.check("B21_K4_SWAP_FULL_TO_SMALL", fitsAfterSwap(img(1080, 9076), img(440, 3697)))
            let p = ChatPhotoSize.fit(720, 1040), l = ChatPhotoSize.fit(1200, 600), q = ChatPhotoSize.fit(900, 900), t = ChatPhotoSize.fit(600, 2400)
            r.check("B21_K1_SIZES", p.width == 224 && l.width == 246 && l.height == 123 && q == CGSize(width: 224, height: 224) && t == CGSize(width: 224, height: 448))
        }
        // Build 21 phần E: thẻ báo cáo bấm được (payload.baoCao), đọc mềm, ngày của thẻ, che số tiền, 8 bot demo.
        do {
            let cards = DemoReportBots.cards()
            r.check("B21_E_C2_FIVE_SAMPLE_CARDS", cards.count == 5 && cards.allSatisfy { ($0.baoCao?.shownMuc.count ?? 0) >= 3 })
            r.check("B21_E_C2_SAMPLE_ROW_COUNTS", cards.first { $0.baoCao?.loai == "sale" }?.baoCao?.muc.first { $0.id == "nguoi" }.map { ($0.dong?.count ?? 0) == 13 && $0.hien == 5 } == true)
            r.check("B21_E_C2_OLD_FIVE_ROWS_KEPT", cards.allSatisfy { !$0.rows.isEmpty && $0.rows.count <= 5 })
            let old = "{\"senderTag\":\"Bot\",\"title\":\"T\",\"intro\":\"i\",\"rows\":[{\"label\":\"a\",\"value\":\"1\"}],\"primaryTitle\":\"Mở\",\"primaryAction\":\"app://tong-quan\"}"
            let bad = "{\"senderTag\":\"Bot\",\"title\":\"T\",\"rows\":[],\"primaryTitle\":\"Mở\",\"primaryAction\":\"app://x\",\"baoCao\":{\"v\":2,\"tieuDe\":5}}"
            let odd = "{\"senderTag\":\"Bot\",\"title\":\"T\",\"rows\":[],\"primaryTitle\":\"Mở\",\"primaryAction\":\"app://x\",\"la\":1,\"baoCao\":{\"v\":1,\"loai\":\"sale\",\"tieuDe\":\"B\",\"moi\":true,\"muc\":[{\"id\":\"x\",\"kieu\":\"bieu-do\",\"ten\":\"?\"},{\"id\":\"d\",\"kieu\":\"dong\",\"ten\":\"D\",\"dong\":[{\"ten\":\"A\",\"so\":\"1 tr\",\"la\":[1]},{\"ten\":5}]}]},\"chuyenTu\":{\"ten\":\"Bot Sale\",\"luc\":\"2026-10-16T10:00:00Z\"}}"
            func dec(_ j: String) -> ZbsCardData? { (try? JSONDecoder().decode(Wire.CardWirePayload.self, from: Data(j.utf8))).flatMap { ZbsCardData(wire: $0, time: nil) } }
            r.check("B21_E_C2_OLD_CARD_NO_BAOCAO", dec(old).map { $0.baoCao == nil && $0.rows.count == 1 } == true)
            r.check("B21_E_C2_BROKEN_BAOCAO_FALLS_BACK", dec(bad).map { $0.baoCao == nil } == true)
            r.check("B21_E_C2_UNKNOWN_FIELDS_SKIPPED", dec(odd).map { $0.baoCao?.shownMuc.map(\.id) == ["d"] && $0.baoCao?.muc.last?.dong?.count == 1 } == true)
            r.check("B21_E_C9_CHUYEN_TU", dec(odd)?.chuyenTu?.ten == "Bot Sale")
            let p1 = BaoCaoLink("app://sale?period=today&ngay=2026-10-16")?.period
            let p2 = BaoCaoLink("app://van-don?period=month&ngay=2026-10-16")?.period
            let p3 = BaoCaoLink("app://cskh?period=yesterday&ngay=2026-10-15")?.period
            func rng(_ p: Period?) -> String { p.map { "\($0.range.0)|\($0.range.1)" } ?? "" }
            r.check("B21_E_C5_NGAY_TODAY", rng(p1) == "2026-10-16|2026-10-16")
            r.check("B21_E_C5_NGAY_MONTH", rng(p2) == "2026-10-01|2026-10-16")
            r.check("B21_E_C5_NGAY_YESTERDAY", rng(p3) == "2026-10-15|2026-10-15")
            r.check("B21_E_C5_NO_NGAY", BaoCaoLink("app://sale?period=month")?.period == .month)
            r.check("B21_E_C6_HOSTS", ["tong-quan", "sale", "sale-team", "cskh", "mkt", "van-don", "nhan-vien", "don", "hang", "viec", "la"].compactMap { BaoCaoLink("app://\($0)?period=today")?.pageName }.count == 11)
            r.check("B21_E_C6_ORDER_GROUPS", BaoCaoLink.orderTitle(group: "di", fallback: "") == "Đơn đi" && BaoCaoLink.orderTitle(group: "di-hoan", fallback: "") == "Đơn hoàn" && BaoCaoLink.orderTitle(group: "di-huy", fallback: "") == "Đơn hủy")
            r.check("B21_E_C10_MASK_MONEY", BaoCaoMask.apply("28 tr (−11 tr) · 16 đơn · TB 2.075k/đơn · 21,0%", hide: true) == "••• (•••) · 16 đơn · TB •••/đơn · 21,0%")
            r.check("B21_E_C10_NO_MASK_WHEN_OFF", BaoCaoMask.apply("28 tr", hide: false) == "28 tr")
            let team = DemoReportBots.teamCards()
            r.check("B21_E_TEAM_SIX_CARDS", team.count == 6 && team.allSatisfy { ($0.baoCao?.shownMuc.count ?? 0) >= 2 })
            r.check("B21_E_C6_TEAM_NAME_FROM_TIEUDE", BaoCaoCardView.linkTitle("app://sale-team?period=today&team=wt_mau&dept=sale", title: "Doanh số", tieuDe: "Team mẫu: báo cáo 17h") == "Team mẫu"
                    && BaoCaoCardView.linkTitle("app://sale-team?team=t1", title: "Sale Nông Nghiệp 1", tieuDe: "Báo cáo Sale 17h") == "Sale Nông Nghiệp 1"
                    && BaoCaoCardView.linkTitle("app://sale?period=today", title: "Doanh số", tieuDe: "Team mẫu: báo cáo") == "Doanh số")
            r.check("B21_E_C6_POS_ON_TEAM_AND_STAFF", BaoCaoLink("app://sale-team?team=t1&pos=bio-nano")?.pos == "bio-nano" && BaoCaoLink("app://nhan-vien?id=x&pos=megaroot")?.pos == "megaroot")
            let known: Set<String> = ["tong-quan", "sale", "sale-team", "cskh", "mkt", "van-don", "nhan-vien", "don", "hang", "viec"]
            let allDen = (cards + team).compactMap(\.baoCao).flatMap { b in
                b.muc.flatMap { m in (m.o ?? []).compactMap(\.den) + (m.dong ?? []).compactMap(\.den) } + (b.nut ?? []).map(\.den)
            }
            r.check("B21_E_ELEVEN_CARDS_LINKS_KNOWN", (cards + team).count == 11 && !allDen.isEmpty && allDen.allSatisfy { known.contains(BaoCaoLink($0)?.host ?? "") })
            let picks: [(id: String, name: String)] = [("p:a", "NV Mẫu A"), ("p:b", "NV Mẫu B"), ("r:c", "Nhóm C")]
            let allOk = BaoCaoForwardOutcome(picks: picks, ok: ["p:a", "p:b", "r:c"])
            r.check("B22_FWD_ALL_OK", allOk.close && allOk.notice == "Đã chuyển tiếp cho 3 người hoặc nhóm" && allOk.keep.isEmpty)
            let allBad = BaoCaoForwardOutcome(picks: picks, ok: [])
            r.check("B22_FWD_ALL_FAIL", !allBad.close && allBad.notice == "Chưa chuyển tiếp được, thử lại sau" && allBad.keep == ["p:a", "p:b", "r:c"])
            let some = BaoCaoForwardOutcome(picks: picks, ok: ["p:a"])
            r.check("B22_FWD_PARTIAL", !some.close && some.keep == ["p:b", "r:c"] && some.notice.contains("Đã gửi cho 1") && some.notice.contains("NV Mẫu B, Nhóm C") && !some.notice.contains("NV Mẫu A"))
            let tg = [BaoCaoForwardTarget(id: "p:lan", name: "NV Mẫu Lan", sub: "Sale", person: nil, roomId: "d1"),
                      BaoCaoForwardTarget(id: "p:minh", name: "NV Mẫu Minh", sub: "CSKH", person: nil, roomId: "d2"),
                      BaoCaoForwardTarget(id: "r:g", name: "Nhóm Mẫu", sub: "Nhóm", person: nil, roomId: "g1")]
            var chosenFw: Set<String> = []
            if let a = BaoCaoForwardSheet.visible(tg, search: "Lan").first { chosenFw.insert(a.id) }
            if let b = BaoCaoForwardSheet.visible(tg, search: "Minh").first { chosenFw.insert(b.id) }
            let fwPicks = BaoCaoForwardSheet.picks(tg, chosen: chosenFw)
            r.check("B22_FWD_PICKS_ACROSS_SEARCHES", BaoCaoForwardSheet.visible(tg, search: "Minh").count == 1 && fwPicks.map(\.id) == ["p:lan", "p:minh"])
            let bots = DemoReportBots.rooms(me: "me", ago: { Date.now.addingTimeInterval(-$0 * 60) })
            r.check("B21_E_C1_EIGHT_BOTS", bots.count == 8 && Set(bots.compactMap(\.bot)) == Set(BotDemo.ids) && bots.allSatisfy { $0.kind == .bot })
            let json = Data(#"{"id":"r1","kind":"rieng","name":"Bot Sale","members":[{"uid":"me","name":"Tôi"},{"uid":"bot-sale","name":"Bot Sale"}],"bot":"sale"}"#.utf8)
            let room = (try? JSONDecoder().decode(Wire.Room.self, from: json)).map { ChatRoom(wire: $0, me: "me") }
            r.check("B21_E_C1_ROOM_WIRE_BOT", room?.kind == .bot && room?.bot == "sale" && room?.name == "Bot Sale")
        }

        // 3. #4: `Fmt.reasonableDelta` chặn % nhảy vọt phi lý (+2440%) và kỳ trước của Tháng này trong DemoWorld có số liệu hợp lý.
        r.check("L6_4_SUPPRESS_SPIKE_PCT", Fmt.reasonableDelta(45_000_000, 1_770_000) == nil)
        r.check("L6_4_ALLOW_NORMAL_PCT", Fmt.reasonableDelta(45_000_000, 36_000_000) == "+25%")
        if let ovMonth = demoGet(&r, "L6_4_OV_MONTH", "/api/reports/overview?posIds=&start=\(monthStart)&end=\(today)&compare=previous&groupBy=day&team=all&employeeIds=&productSegment=all", as: API.Overview.self) {
            let cur = ovMonth.current.total.closedNet
            let prev = ovMonth.compare?.total.closedNet ?? 0
            r.check("L6_4_MONTH_PREV_NOT_TINY", prev > cur * 0.25)
        }

        // 4. #5 + #6: Tin mẫu phòng CSKH khớp đúng số cuộc gọi hôm nay của tab CSKH (12 cuộc, không còn 348 cuộc),
        //    và mọi tin gắn thẻ khách / thẻ đơn trong DemoChat đều có thời điểm gửi >= thời điểm đơn gần nhất của thẻ đó.
        MainActor.assumeIsolated {
            let demoChat = DemoChat.make(me: ChatPerson(id: "me", name: "Nguyễn Minh Mẫu · NV100", team: "all"))
            let cskhRoom = demoChat.rooms.first(where: { $0.id == "g-cskh" })
            let c1Text = cskhRoom?.messages.first(where: { $0.id == "c1" })?.text ?? ""
            r.check("L6_5_CSKH_MSG_MATCHES_12_CALLS", c1Text.contains("12 cuộc") && !c1Text.contains("348"))

            if let card01 = demoGet(&r, "L6_6_CARD01", "/api/app/khach-the?ref=ref_demo_svg_01", as: API.AppCustomerCard.self),
               let lastAtStr = card01.lastOrderAt,
               let lastOrdDate = Fmt.parseISOFlex(lastAtStr) {
                let cardMsgs = demoChat.rooms.flatMap(\.messages).filter {
                    if case .khach(let p) = $0.card { return p.ref == "ref_demo_svg_01" || p.ref == "ref_demo_01" }
                    return false
                }
                let allAfterOrder = !cardMsgs.isEmpty && cardMsgs.allSatisfy { $0.at >= lastOrdDate }
                r.check("L6_6_CARD_MSG_AFTER_LAST_ORDER", allAfterOrder)
            }
        }

        // 5. #7: Khách Mẫu Vĩnh Long 10 có cuộc gọi hôm nay -> `daysSinceNote == 0` (không còn ghi 11 ngày chưa chăm).
        if let careAll = demoGet(&r, "L6_7_CARE", "/api/reports/care?assigned=all&sort=note_old&minDays=0&q=Vinh%20Long%2010&page=1&posIds=", as: API.Care.self),
           let vl10 = careAll.rows.first(where: { ($0.name ?? "").contains("Vĩnh Long 10") }) {
            r.check("L6_7_VINH_LONG_10_ZERO_DAYS", vl10.daysSinceNote == 0)
        }

        // 6. #8: CSKH · Tháng này trả đủ `goiDuoc` và `khongNgheMay` cho mọi nhân sự, tổng Nghe + K.Nghe == Tổng cuộc gọi.
        if let callsMonth = demoGet(&r, "L6_8_CALLS_MONTH", "/api/reports/calls?start=\(monthStart)&end=\(today)&team=cskh&posIds=", as: API.Calls.self) {
            let total = callsMonth.staff.reduce(0) { $0 + Int($1.callCount) }
            let ans = callsMonth.staff.reduce(0) { $0 + Int($1.answeredCount) }
            let unans = callsMonth.staff.reduce(0) { $0 + Int($1.unansweredCount) }
            r.check("L6_8_MONTH_SPLIT_TWO_NUMBERS", total == 36 && ans > 0 && unans > 0 && (ans + unans) == total)
        }

        // 7. #9: SĐT che chuẩn hoá một kiểu duy nhất "•••" (không còn "●●●" hay "***").
        r.check("L6_9_MASKED_PHONE_UNIFIED_DOTS", Fmt.maskedPhone("090●●●1101") == "090•••1101" && Fmt.maskedPhone("098***5510") == "098•••5510")
    }

    private static func demoWorldLan7(_ r: inout Run) {
        let today = VNDate.string(DemoMode.sessionAnchorDate())
        let monthStart = String(today.prefix(7)) + "-01"

        // 0. Build >= 19 cho Lần 7.
        let buildNum = Int(Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "0") ?? 0
        r.check("L7_BUILD_19_PLUS", buildNum >= 19)

        // 1. B2 + B3: Giờ cuộc gọi Vĩnh Long 10 giữa danh sách cuộc gọi NV906, hồ sơ khách và thẻ khách khớp tuyệt đối 100% (neo cùng mốc phiên);
        //    lịch sử mua của Vĩnh Long 10 khớp cuộc gọi chốt đơn tái mua hôm nay ("Đã mua hàng · 2 lần mua", Đơn tạo / chốt 3 / 3, Mua thành công 2).
        let anchor1 = DemoMode.sessionAnchorDate()
        let anchor2 = DemoMode.sessionAnchorDate()
        r.check("L7_B2_SESSION_ANCHOR_STABLE", anchor1 == anchor2)

        if let nv906Hist = demoGet(&r, "L7_B2_NV906_HIST", "/api/app/cuoc-goi-nv?authorId=cskh-2&start=\(today)&end=\(today)&posIds=", as: API.StaffCallsS7Response.self),
           let detVL10 = demoGet(&r, "L7_B2_B3_VL10_DET", "/api/app/khach-chi-tiet?ref=ref_demo_10", as: API.CustomerDetail.self),
           let cardVL10 = demoGet(&r, "L7_B2_VL10_CARD", "/api/app/khach-the?ref=ref_demo_10", as: API.AppCustomerCard.self) {
            let nv906CallAt = nv906Hist.items.first(where: { $0.customerName.contains("Vĩnh Long 10") })?.createdAt ?? ""
            let profileCallAt = detVL10.calls?.first?.created_at ?? ""
            let cardCallAt = cardVL10.lastCallAt ?? ""
            r.check(
                "L7_B2_SAME_CALL_TIME_ACROSS_SCREENS",
                !nv906CallAt.isEmpty && nv906CallAt == profileCallAt && nv906CallAt == cardCallAt
            )

            if let st = detVL10.stats {
                r.check(
                    "L7_B3_VL10_STATS_CONSISTENT",
                    Int(st.orders) == 3 && Int(st.closedOrders) == 3 && Int(st.successOrders) == 2 && st.successNet > 0 && Int(st.returnedOrders) == 0 && Int(st.cancelledOrders) == 0
                )
            } else {
                r.check("L7_B3_VL10_STATS_CONSISTENT", false)
            }
            let topOrd = detVL10.orders.first
            r.check(
                "L7_B3_VL10_TODAY_REPEAT_ORDER",
                topOrd?.sourceOrderId == "MT90126"
                    && (topOrd?.createdAt ?? "").hasPrefix(today)
                    && topOrd?.statusCode == 1
                    && ((topOrd?.sellerName ?? "").contains("NV906"))
                    && (topOrd?.createdAt ?? "") >= profileCallAt
            )
        }

        // 2. B4: CSKH · Tháng này tách đủ 2 số Sim / Zalo (24 / 12) thay vì "Pancake CRM", cộng dồn đúng khi có cuộc gọi ghi trên máy.
        if let callsMonth = demoGet(&r, "L7_B4_CALLS_MONTH", "/api/reports/calls?start=\(monthStart)&end=\(today)&team=cskh&posIds=", as: API.Calls.self) {
            let allHaveChannels = !callsMonth.staff.isEmpty && callsMonth.staff.allSatisfy(\.hasChannelCounts)
            let simSum = callsMonth.staff.reduce(0) { $0 + Int($1.simCount) }
            let zaloSum = callsMonth.staff.reduce(0) { $0 + Int($1.zaloCount) }
            r.check("L7_B4_MONTH_SIM_ZALO_24_12", allHaveChannels && simSum == 24 && zaloSum == 12 && (simSum + zaloSum) == 36)

            let localZalo = LocalLoggedCall(
                id: "l7-b4-zalo",
                customerRef: "ref_demo_10",
                posId: "bio-nano",
                posName: "Bio Nano",
                customerName: "Khách Mẫu Vĩnh Long 10",
                maskedPhone: "098•••5510",
                channel: "Zalo",
                outcome: "Nghe máy",
                answered: true,
                note: "Gửi hướng dẫn qua Zalo",
                callbackHHMM: nil,
                createdAt: anchor1,
                hourVN: 9,
                authorId: "cskh-2",
                authorName: "NV906 - Phạm Thị Mai"
            )
            let merged = LocalCallLedger.mergedStaff(serverStaff: callsMonth.staff, localCalls: [localZalo], me: nil)
            let mergedSim = merged.reduce(0) { $0 + Int($1.simCount) }
            let mergedZalo = merged.reduce(0) { $0 + Int($1.zaloCount) }
            r.check("L7_B4_MERGED_LOCAL_CHANNEL", mergedSim == 24 && mergedZalo == 13)
        }

        // 3. B5: Giờ đồng bộ Pancake (`syncedAt`, `lastSyncAt`, `lastSeenAt`) không bao giờ vượt quá giờ máy hiện tại.
        let checkNow = Date.now
        if let ov = demoGet(&r, "L7_B5_OV", "/api/reports/overview?posIds=&start=\(today)&end=\(today)&team=all", as: API.Overview.self),
           let sec = demoGet(&r, "L7_B5_SEC", "/api/reports/sections?posIds=&start=\(today)&end=\(today)", as: API.Sections.self),
           let syncRows = demoGet(&r, "L7_B5_SYNC", "/api/sync/pos", as: [API.SyncPos].self),
           let sess = demoGet(&r, "L7_B5_SESS", "/api/auth/sessions", as: API.Sessions.self) {
            let ovDate = Fmt.parseISOFlex(ov.syncedAt ?? "")
            let secDate = Fmt.parseISOFlex(sec.syncedAt ?? "")
            let syncOk = !syncRows.isEmpty && syncRows.allSatisfy { row in
                guard let d = Fmt.parseISOFlex(row.lastSyncAt ?? "") else { return false }
                return d <= checkNow
            }
            let sessOk = !sess.sessions.isEmpty && sess.sessions.allSatisfy { s in
                guard let d = Fmt.parseISOFlex(s.lastSeenAt ?? "") else { return false }
                return d <= checkNow
            }
            r.check(
                "L7_B5_NO_FUTURE_SYNC_TIMESTAMPS",
                (ovDate != nil && ovDate! <= checkNow) && (secDate != nil && secDate! <= checkNow) && syncOk && sessOk
            )
        }

        // 4. B6: Số khách quá 20 ngày giữa Tổng quan (`/api/reports/cskh-badge`) và CSKH (`/api/reports/care`) thống nhất 100% (cả toàn bộ và lọc từng POS).
        for posScope in ["", "sieu-vo-gao", "mgt-apex", "thuy-san", "bio-nano", "megaroot", "oxytetra"] {
            if let badge = demoGet(&r, "L7_B6_BADGE_\(posScope.isEmpty ? "ALL" : posScope)", "/api/reports/cskh-badge?posIds=\(posScope)", as: API.CskhBadge.self),
               let care = demoGet(&r, "L7_B6_CARE_\(posScope.isEmpty ? "ALL" : posScope)", "/api/reports/care?posIds=\(posScope)&assigned=all&sort=note_old&minDays=0&q=&page=1&size=50", as: API.Care.self) {
                // 01/01/2027: huy hiệu over20 giờ là "Cần note", so với summary.can (thiếu thì cách cũ).
                r.check("L7_B6_OVER20_MATCH_\(posScope.isEmpty ? "ALL" : posScope)", Int(badge.over20) == Int(API.CanNote.so(care.summary)))
                if posScope.isEmpty {
                    r.check("L7_B6_OVER20_IS_TWO", Int(badge.over20) == 2)
                }
            }
        }

        // 5. B7: Hẹn gọi lại hôm nay ở CSKH rải đủ 4 khung giờ khác nhau, xếp tăng dần theo giờ.
        if let s2 = demoGet(&r, "L7_B7_S2", "/api/app/cskh-s2?day=\(today)&posIds=", as: API.CskhS2Addon.self) {
            let times = s2.callbacks.map(\.callbackAt)
            let distinct = Set(times)
            let resolved = times.compactMap { DemoMode.resolveCallbackDate($0, today: today) }
            let isAsc = resolved.count == times.count && zip(resolved, resolved.dropFirst()).allSatisfy { $0 < $1 }
            r.check("L7_B7_STAGGERED_4_CALLBACK_TIMES", times.count == 4 && distinct.count == 4 && isAsc)
        }
    }

    private static func demoWorldLan8(_ r: inout Run) {
        let today = VNDate.string(DemoMode.sessionAnchorDate())
        let monthStart = String(today.prefix(7)) + "-01"
        let start7 = VNDate.string(VNDate.add(-6, to: DemoMode.sessionAnchorDate()))
        let start90 = VNDate.string(VNDate.add(-89, to: DemoMode.sessionAnchorDate()))

        // 0. Build >= 20 cho Lần 8.
        let buildNum = Int(Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "0") ?? 0
        r.check("L8_BUILD_20_PLUS", buildNum >= 20)

        // 1. G1: Hàm dùng chung `API.isEndpointUnavailable` + kiểm tra Content-Type JSON + thông điệp `LoadError.text` rõ nguyên nhân.
        r.check("L8_G1_JSON_MIME_STD", API.isJSONContentType("application/json; charset=utf-8"))
        r.check("L8_G1_JSON_MIME_VENDOR", API.isJSONContentType("application/vnd.megatech.customer-detail+json"))
        r.check("L8_G1_HTML_MIME_REJECTED", !API.isJSONContentType("text/html; charset=utf-8") && !API.isJSONContentType(nil))

        r.check("L8_G1_UNAVAIL_404", API.isEndpointUnavailable(API.APIError(message: "", status: 404, reason: .notFound)))
        r.check("L8_G1_UNAVAIL_307", API.isEndpointUnavailable(API.APIError(message: "", status: 307, reason: .redirected(status: 307, location: "/login"))))
        r.check("L8_G1_UNAVAIL_PATH_MISMATCH", API.isEndpointUnavailable(API.APIError(message: "", status: 200, reason: .pathMismatch(requested: "/api/app/van-don-s3", final: "/login"))))
        r.check("L8_G1_UNAVAIL_HTML_200", API.isEndpointUnavailable(API.APIError(message: "", status: 200, reason: .nonJSONContentType("text/html"))))
        r.check("L8_G1_UNAVAIL_BAD_JSON_FALLBACK", API.isEndpointUnavailable(API.APIError(message: "", status: 200, reason: .invalidJSON(hasFallback: true))))
        r.check("L8_G1_NOT_UNAVAIL_BAD_JSON_NO_FALLBACK", !API.isEndpointUnavailable(API.APIError(message: "", status: 200, reason: .invalidJSON(hasFallback: false))))
        r.check("L8_G1_NOT_UNAVAIL_401", !API.isEndpointUnavailable(API.APIError(message: "", status: 401, reason: .unauthorized)))
        r.check("L8_G1_NOT_UNAVAIL_403", !API.isEndpointUnavailable(API.APIError(message: "", status: 403, reason: .forbidden)))
        r.check("L8_G1_NOT_UNAVAIL_503", !API.isEndpointUnavailable(API.APIError(message: "", status: 503, reason: .serverError)))
        r.check("L8_G1_405_OPT_IN", !API.isEndpointUnavailable(API.APIError(message: "", status: 405, reason: .methodNotAllowed)) && API.isEndpointUnavailable(API.APIError(message: "", status: 405, reason: .methodNotAllowed), allowMethodNotAllowed: true))

        let prevDemoForLoadErr = DemoMode.isActive
        DemoMode.isActive = false
        let errSlow = LoadError.text(URLError(.timedOut)) ?? ""
        let errForbidden = LoadError.text(API.APIError(message: "", status: 403, reason: .forbidden)) ?? ""
        let errExpired = LoadError.text(API.APIError(message: "", status: 401, reason: .unauthorized)) ?? ""
        let errUnsupported = LoadError.text(API.APIError(message: "", status: 307, reason: .redirected(status: 307, location: "/login"))) ?? ""
        DemoMode.isActive = prevDemoForLoadErr
        r.check(
            "L8_G1_LOAD_ERROR_REASONS",
            errSlow.contains("chậm")
                && errForbidden.contains("chưa được xem")
                && errExpired.contains("Phiên đã hết")
                && errUnsupported.contains("chưa hỗ trợ")
        )

        // 2. G2: Giải mã Wire.Room / Wire.Person thiếu và có `online` / `lastSeenAt`, không hiện trạng thái giả.
        if let wireRoomMissing = r.decode(
            "L8_G2_WIRE_ROOM_NO_PRESENCE",
            Wire.Room.self,
            #"{"id":"r1","kind":"rieng","name":"Đồng nghiệp A","members":[{"uid":"me","name":"Tôi"},{"uid":"u2","name":"Đồng nghiệp A"}]}"#
        ) {
            let room = ChatRoom(wire: wireRoomMissing, me: "me")
            r.check("L8_G2_ROOM_MISSING_PRESENCE_NIL", room.peerOnline == nil && room.peerLastSeenAt == nil && room.memberOnline.isEmpty && room.memberLastSeenAt.isEmpty)
        }
        if let wireRoomPresent = r.decode(
            "L8_G2_WIRE_ROOM_WITH_PRESENCE",
            Wire.Room.self,
            #"{"id":"r2","kind":"rieng","name":"Đồng nghiệp B","members":[{"uid":"me","name":"Tôi"},{"uid":"u3","name":"Đồng nghiệp B","online":false,"lastSeenAt":"2026-12-18T08:00:00Z"}]}"#
        ) {
            let room = ChatRoom(wire: wireRoomPresent, me: "me")
            let refNow = Fmt.parseISOFlex("2026-12-18T08:25:00Z")!
            let pres = Fmt.chatPresence(online: room.memberOnline["u3"], lastSeenAt: room.memberLastSeenAt["u3"], now: refNow)
            r.check("L8_G2_ROOM_REAL_PRESENCE_25M", pres?.isOnline == false && pres?.text == "Truy cập 25 phút trước")
        }

        // 3. G3.1: Giờ hẹn gọi lại trong Demo luôn ở tương lai so với giờ máy hiện tại (cả giờ thực lẫn 7 mốc đồng hồ giả lập suốt 24h).
        let realNow = Date.now
        if let s2 = demoGet(&r, "L8_G3_1_S2", "/api/app/cskh-s2?day=\(today)&posIds=", as: API.CskhS2Addon.self) {
            let cbDates = s2.callbacks.compactMap { DemoMode.resolveCallbackDate($0.callbackAt, today: today) }
            r.check(
                "L8_G3_1_LIVE_CALLBACKS_IN_FUTURE",
                cbDates.count == s2.callbacks.count && !cbDates.isEmpty && cbDates.allSatisfy { $0 > realNow }
            )
        }
        for hhmm in ["00:10", "08:30", "14:30", "19:15", "20:10", "22:25", "23:52"] {
            if let simNow = Fmt.parseISOFlex("2026-12-18T\(hhmm):00+07:00") {
                let slots = DemoMode.futureCallbackSlots(today: "2026-12-18", now: simNow)
                let dates = slots.compactMap { DemoMode.resolveCallbackDate($0, today: "2026-12-18") }
                let allFuture = dates.count == 4 && Set(slots).count == 4 && dates.allSatisfy { $0 > simNow }
                let ascending = zip(dates, dates.dropFirst()).allSatisfy { $0 < $1 }
                r.check("L8_G3_1_SIM_CLOCK_\(hhmm)", allFuture && ascending)
            }
        }

        // 4. G3.2: Không khách Demo nào có hẹn mới (`hen_goi_lai` ở cuộc mới nhất trong hồ sơ) mà vắng mặt trong danh sách Hẹn gọi lại.
        if let s2 = demoGet(&r, "L8_G3_2_S2", "/api/app/cskh-s2?day=\(today)&posIds=", as: API.CskhS2Addon.self) {
            let listRefs = Set(s2.callbacks.compactMap(\.customerRef))
            var profileCallbackRefs = Set<String>()
            for i in 1...16 {
                let ref = String(format: "ref_demo_%02d", i)
                if let det = demoGet(&r, "L8_G3_2_CUST_\(i)", "/api/app/khach-chi-tiet?ref=\(ref)", as: API.CustomerDetail.self) {
                    if det.calls?.first?.outcome == "hen_goi_lai" {
                        profileCallbackRefs.insert(ref)
                    }
                }
            }
            r.check("L8_G3_2_CALLBACK_SET_EXACT_MATCH", !listRefs.isEmpty && profileCallbackRefs == listRefs)
        }

        // 5. G3.3: Tin báo cáo đội CSKH không cộng cuộc gọi của tài khoản chủ (`owner-demo` / `NV100`).
        let prevDemoActive = DemoMode.isActive
        DemoMode.isActive = true
        let savedDrafts = CallDraftStore.load()
        CallDraftStore.save([])
        let baseSnap = DemoMode.zbsAlertSnapshot()
        let ownerCall = LocalLoggedCall(
            id: "l8-owner-call",
            customerRef: "ref_demo_01",
            posId: "sieu-vo-gao",
            posName: "Siêu Vô Gạo",
            customerName: "Khách Mẫu Đồng Tháp 01",
            maskedPhone: "090•••1101",
            channel: "Sim",
            outcome: "Nghe máy",
            answered: true,
            note: "Chủ hệ thống kiểm tra thử",
            callbackHHMM: nil,
            createdAt: .now,
            hourVN: 10,
            authorId: "owner-demo",
            authorName: "NV100 - Chủ Hệ Thống Mẫu"
        )
        CallDraftStore.save([ownerCall])
        let afterOwnerSnap = DemoMode.zbsAlertSnapshot()
        let staffCall = LocalLoggedCall(
            id: "l8-staff-call",
            customerRef: "ref_demo_03",
            posId: "thuy-san",
            posName: "Thủy sản Megatech",
            customerName: "Khách Mẫu An Giang 03",
            maskedPhone: "091•••2203",
            channel: "Zalo",
            outcome: "Nghe máy",
            answered: true,
            note: "Nhân viên CSKH chăm khách",
            callbackHHMM: nil,
            createdAt: .now,
            hourVN: 10,
            authorId: "cskh-1",
            authorName: "NV905 - Đặng Văn Bình"
        )
        CallDraftStore.save([staffCall, ownerCall])
        let afterStaffSnap = DemoMode.zbsAlertSnapshot()
        CallDraftStore.save(savedDrafts)
        DemoMode.isActive = prevDemoActive
        r.check(
            "L8_G3_3_OWNER_CALL_EXCLUDED_STAFF_INCLUDED",
            baseSnap.todayCskhCallCount == 12
                && afterOwnerSnap.todayCskhCallCount == 12
                && afterStaffSnap.todayCskhCallCount == 13
        )

        // 6. G3.4: Tổng MKT Demo khớp 100% giữa Tổng quan (`sections.mkt`), trang Marketing (`marketing/analytics`), Xếp hạng MKT (`reports/marketing`) và danh sách đơn theo Marketer ở mọi kỳ & POS.
        let mktPeriods: [(String, String, String)] = [
            ("TODAY", today, today),
            ("7D", start7, today),
            ("MONTH", monthStart, today),
            ("90D", start90, today),
        ]
        for (tag, s, e) in mktPeriods {
            for posScope in ["", "sieu-vo-gao"] {
                let pTag = posScope.isEmpty ? "ALL" : "SVG"
                if let sec = demoGet(&r, "L8_G3_4_SEC_\(tag)_\(pTag)", "/api/reports/sections?start=\(s)&end=\(e)&posIds=\(posScope)", as: API.Sections.self),
                   let ana = demoGet(&r, "L8_G3_4_ANA_\(tag)_\(pTag)", "/api/marketing/analytics?start=\(s)&end=\(e)&posIds=\(posScope)&bucket=auto", as: API.MktAnalytics.self),
                   let rnk = demoGet(&r, "L8_G3_4_RNK_\(tag)_\(pTag)", "/api/reports/marketing?start=\(s)&end=\(e)&posIds=\(posScope)&basis=confirmed&stage=confirmed&marketingTeamId=__all", as: API.MarketingRankReport.self) {
                    let peopleSum = ana.people.reduce(0.0) { $0 + $1.m.net }
                    let teamSum = ana.teams.reduce(0.0) { $0 + $1.m.net }
                    let prodSum = ana.products.reduce(0.0) { $0 + $1.m.net }
                    let timeSum = ana.timeline.reduce(0.0) { $0 + $1.m.net }
                    let rnkMarketerSum = rnk.byMarketer.reduce(0.0) { $0 + $1.n("net") }
                    let rnkTeamSum = rnk.byTeam.reduce(0.0) { $0 + $1.n("net") }
                    r.check(
                        "L8_G3_4_MKT_UNIFIED_\(tag)_\(pTag)",
                        abs(sec.mkt.net - ana.current.net) < 0.5
                            && abs(ana.current.net - rnk.summary.n("net")) < 0.5
                            && abs(ana.current.net - peopleSum) < 0.5
                            && abs(ana.current.net - teamSum) < 0.5
                            && abs(ana.current.net - prodSum) < 0.5
                            && abs(ana.current.net - timeSum) < 0.5
                            && abs(rnk.summary.n("net") - rnkMarketerSum) < 0.5
                            && abs(rnk.summary.n("net") - rnkTeamSum) < 0.5
                    )
                }
            }
        }
        if let m1Ana = demoGet(&r, "L8_G3_4_M1_ANA", "/api/marketing/analytics?start=\(monthStart)&end=\(today)&posIds=&bucket=auto&marketerId=mkt-1", as: API.MktAnalytics.self),
           let m1Orders = demoGet(&r, "L8_G3_4_M1_ORD", "/api/raw/orders?posIds=&withCarrier=1&start=\(monthStart)&end=\(today)&basis=confirmed&group=closed&marketerId=mkt-1&mkt=1&page=1&size=50", as: API.OrderPage.self) {
            let m1RowNet = m1Ana.people.first(where: { $0.id == "mkt-1" })?.m.net ?? -1
            let m1OrdSum = m1Orders.orders.reduce(0.0) { $0 + ($1.net ?? 0) }
            r.check(
                "L8_G3_4_MARKETER_FILTER_AND_ORDERS",
                abs(m1Ana.current.net - m1RowNet) < 0.5
                    && Int(m1Ana.current.closed) == m1Orders.orders.count
                    && abs(m1Ana.current.net - m1OrdSum) < 0.5
            )
        }
    }
}


// MARK: - Bản 26 phần H: giải mã JSON thật kiểu (số ảo) của máy chủ bằng JSONDecoder thật

/// Đọc thư mục ở biến môi trường `MEGATECH_MAU` (vd. .../json/sap-len): mỗi vai trò đọc `_duong.json`, bỏ dòng `ma` khác 200,
/// giải mã `<ten>.json` theo kiểu ở `kieu`. Kiểu chưa có trong bảng tra thì ca đó hỏng, không bỏ qua. Không có biến thì bỏ qua.
/// Chỉ in đường, kiểu, vị trí ô; không in giá trị.
extension DecodeSelfTest {
    static let bangMau: [String: (Data) throws -> Void] = [
        "Approvals": { _ = try JSONDecoder().decode(API.Approvals.self, from: $0) },
        "Audit": { _ = try JSONDecoder().decode(API.Audit.self, from: $0) },
        "Batches": { _ = try JSONDecoder().decode(API.Batches.self, from: $0) },
        "BotDanhSach": { _ = try JSONDecoder().decode(BotDanhSach.self, from: $0) },
        "BotSo": { _ = try JSONDecoder().decode(BotSo.self, from: $0) },
        "BotXem": { _ = try JSONDecoder().decode(BotXem.self, from: $0) },
        "Calls": { _ = try JSONDecoder().decode(API.Calls.self, from: $0) },
        "Care": { _ = try JSONDecoder().decode(API.Care.self, from: $0) },
        "CarrierDetailResponse": { _ = try JSONDecoder().decode(API.CarrierDetailResponse.self, from: $0) },
        "Config": { _ = try JSONDecoder().decode(API.Config.self, from: $0) },
        "CskhBadge": { _ = try JSONDecoder().decode(API.CskhBadge.self, from: $0) },
        "CskhOriginReport": { _ = try JSONDecoder().decode(API.CskhOriginReport.self, from: $0) },
        "CskhS2Addon": { _ = try JSONDecoder().decode(API.CskhS2Addon.self, from: $0) },
        "CustomerPage": { _ = try JSONDecoder().decode(API.CustomerPage.self, from: $0) },
        "HR.Overview": { _ = try JSONDecoder().decode(API.HR.Overview.self, from: $0) },
        "HrTeamList": { _ = try JSONDecoder().decode(API.HrTeamList.self, from: $0) },
        "Kpi2Report": { _ = try JSONDecoder().decode(API.Kpi2Report.self, from: $0) },
        "LoginStep": { _ = try JSONDecoder().decode(API.LoginStep.self, from: $0) },
        "Marketing": { _ = try JSONDecoder().decode(API.Marketing.self, from: $0) },
        "Me": { _ = try JSONDecoder().decode(API.Me.self, from: $0) },
        "MetricPrefsResponse": { _ = try JSONDecoder().decode(API.MetricPrefsResponse.self, from: $0) },
        "MktAnalytics": { _ = try JSONDecoder().decode(API.MktAnalytics.self, from: $0) },
        "MktTeams": { _ = try JSONDecoder().decode(API.MktTeams.self, from: $0) },
        "MyProfilePhase1": { _ = try JSONDecoder().decode(API.MyProfilePhase1.self, from: $0) },
        "OrderPage": { _ = try JSONDecoder().decode(API.OrderPage.self, from: $0) },
        "Overview": { _ = try JSONDecoder().decode(API.Overview.self, from: $0) },
        "PancakeRef": { _ = try JSONDecoder().decode(API.PancakeRef.self, from: $0) },
        "Pipeline": { _ = try JSONDecoder().decode(API.Pipeline.self, from: $0) },
        "ProductGroupsReport": { _ = try JSONDecoder().decode(API.ProductGroupsReport.self, from: $0) },
        "RecruitList": { _ = try JSONDecoder().decode(API.RecruitList.self, from: $0) },
        "Repurchase": { _ = try JSONDecoder().decode(API.Repurchase.self, from: $0) },
        "SatModules": { _ = try JSONDecoder().decode(API.SatModules.self, from: $0) },
        "Sections": { _ = try JSONDecoder().decode(API.Sections.self, from: $0) },
        "Security": { _ = try JSONDecoder().decode(API.Security.self, from: $0) },
        "SentTodayResponse": { _ = try JSONDecoder().decode(API.SentTodayResponse.self, from: $0) },
        "Sessions": { _ = try JSONDecoder().decode(API.Sessions.self, from: $0) },
        "Shift": { _ = try JSONDecoder().decode(API.Shift.self, from: $0) },
        "StaffCompare": { _ = try JSONDecoder().decode(API.StaffCompare.self, from: $0) },
        "StaffSettings": { _ = try JSONDecoder().decode(API.StaffSettings.self, from: $0) },
        "StaffTable": { _ = try JSONDecoder().decode(API.StaffTable.self, from: $0) },
        "StaffTenureReport": { _ = try JSONDecoder().decode(API.StaffTenureReport.self, from: $0) },
        "Targets": { _ = try JSONDecoder().decode(API.Targets.self, from: $0) },
        "Telegram": { _ = try JSONDecoder().decode(API.Telegram.self, from: $0) },
        "UnifiedFindResult": { _ = try JSONDecoder().decode(API.UnifiedFindResult.self, from: $0) },
        "VanDon": { _ = try JSONDecoder().decode(API.VanDon.self, from: $0) },
        "VanDonCarriersResponse": { _ = try JSONDecoder().decode(API.VanDonCarriersResponse.self, from: $0) },
        "VanDonS3Bundle": { _ = try JSONDecoder().decode(API.VanDonS3Bundle.self, from: $0) },
        "VoucherKiem": { _ = try JSONDecoder().decode(VoucherKiem.self, from: $0) },
        "[Employee]": { _ = try JSONDecoder().decode([API.Employee].self, from: $0) },
        "[SyncPos]": { _ = try JSONDecoder().decode([API.SyncPos].self, from: $0) },
        "[User]": { _ = try JSONDecoder().decode([API.User].self, from: $0) },
    ]
    // Voucher điện tử (02/01/2027): giải mã theo api.md, thứ tự nút, mã QR điện tử, thân gửi, số ảo tạo → kiểm sai khách → vẫn dùng → lịch sử → gỡ.
    private static func voucherDienTu(_ r: inout Run) {
        func dj(_ o: Any) -> Data { (try? JSONSerialization.data(withJSONObject: o)) ?? Data("{}".utf8) }
        func vd(_ path: String, _ method: String = "POST", _ body: [String: Any] = [:]) -> (Any, Int) {
            VoucherDemo.reply(path: path, method: method, q: [:], body: body)
        }
        VdtDemo.reset()
        if let d = r.decode("VDT_DS_DECODE", VdtDs.self, #"{"bat":true,"homNay":"2027-01-02","tao":true,"sua":false,"loai":[{"id":1,"ten":"Mẫu","dau":"AO27","tu":"2027-01-02","han":"2027-01-31","qua":"","coForm":true,"tt":"dang","muc":[{"tu":100,"tuHon":false,"den":200,"denHet":false,"giam":10},{"tu":200,"den":null,"giam":30}]},{"id":2,"ten":"Hết","coForm":true,"tt":"het","muc":[]},{"id":"3","ten":"Chưa form","coForm":false,"tt":"dang"},{"ten":"hỏng"}],"tong":{"tao":3,"chuaDung":1,"daDung":1,"saiKhach":1,"quaHan":0,"huy":1},"ds":[{"to":"1-1","ma":"AO27-AAAAAA","tt":"chua_dung","khach":null,"sdt":null,"tenPos":"Cửa hàng mẫu A","coAnh":true,"huyDuoc":true},{"to":"1-2","tt":"da_dung","don":5002,"coAnh":true,"saiKhach":true},{"ma":"thiếu to"}]}"#) {
            r.check("VDT_DS_LOAI", d.loai.count == 3 && d.loai[2].id == 3 && d.loai[0].muc.count == 2 && d.loai[0].qua == nil)
            r.check("VDT_DS_LOAI_TAO", d.loaiTao.map(\.id) == [1] && d.coNutTao)
            r.check("VDT_DS_HANG", d.ds.count == 2 && d.ds[1].don == "5002" && d.ds[0].phu == "Cửa hàng mẫu A")
            r.check("VDT_GUI_DUOC", d.ds[0].guiDuoc && !d.ds[1].guiDuoc)
            r.check("VDT_LOC", VdtLoc.tim(d.ds, .saiKhach, "").map(\.to) == ["1-2"] && VdtLoc.tim(d.ds, .tatCa, "aaaaaa").map(\.to) == ["1-1"]
                    && VdtLoc.tatCa.dem(d) == 3 && VdtLoc.huy.dem(d) == 1)
            r.check("VDT_MUC_CHU", d.loai[0].muc[1].chu == "Từ 200đ: giảm 30đ" && d.loai[0].muc[0].chu == "Từ 100đ đến dưới 200đ: giảm 10đ")
        }
        if let d = r.decode("VDT_DS_RONG", VdtDs.self, #"{"tao":false,"loai":[{"id":1,"ten":"Mẫu","coForm":true,"tt":"dang"}]}"#) {
            r.check("VDT_TAO_TAT", d.bat && !d.coNutTao && d.ds.isEmpty && d.tong == nil)
        }
        if let k = r.decode("VDT_KIEM_DECODE", VoucherKiem.self, #"{"mau":"xau","tieuDe":"Thông tin khách hàng không đúng","dong":[],"phatDuoc":false,"ma":"AO27-AAAAAA","dienTu":{"khachDung":false,"canhBao":["sai_khach"],"dungDuoc":true,"muc":[],"giam":null,"capCho":{"khach":"Khách Mẫu 1","sdt":"090•••111"}}}"#) {
            r.check("VDT_KIEM_CAP_CHO", k.dienTu?.capCho == "Khách Mẫu 1 · 090•••111" && k.dienTu?.khachDung == false)
            r.check("VDT_KIEM_KHONG_DINH_GIAY", !k.choDinh)
        }
        let capChu = try? JSONDecoder().decode(VdtKiem.self, from: Data(#"{"capCho":"Khách Mẫu 2","dungDuoc":true,"khachDung":true}"#.utf8))
        r.check("VDT_CAP_CHO_CHU", capChu?.capCho == "Khách Mẫu 2" && VdtLuong.nut(capChu) == .dung)
        // Thứ tự nút (api.md mục 4).
        r.check("VDT_NUT_THU_TU", VdtLuong.nut(nil) == .giay
                && VdtLuong.nut(VdtKiem(khachDung: true, canhBao: [], dungDuoc: false)) == .khongDung
                && VdtLuong.nut(VdtKiem(khachDung: nil, canhBao: [], dungDuoc: true)) == .chonKhach
                && VdtLuong.nut(VdtKiem(khachDung: true, canhBao: [], dungDuoc: true)) == .dung
                && VdtLuong.nut(VdtKiem(khachDung: false, canhBao: ["sai_khach"], dungDuoc: true)) == .vanDung
                && VdtLuong.nut(VdtKiem(khachDung: true, canhBao: ["qua_han"], dungDuoc: true)) == .vanDung)
        r.check("VDT_SAI_KHACH", VdtLuong.saiKhach(VdtKiem(khachDung: false, canhBao: [], dungDuoc: true)) && !VdtLuong.saiKhach(VdtKiem(khachDung: true, canhBao: ["qua_han"], dungDuoc: true)))
        r.check("VDT_NHAN_DUNG", VdtLuong.nhanDung(van: true, don: nil) == "Vẫn dùng" && VdtLuong.nhanDung(van: false, don: VoucherDon(id: "a:1", so: "1")) == "Dùng cho Đơn 1")
        r.check("VDT_CAU_GIAM", VdtChu.cauGiam(VdtKiem(khachDung: true, canhBao: [], dungDuoc: true, muc: [VdtMuc(tu: 1, giam: 1)])) == VdtChu.chuaDuMuc
                && VdtChu.cauGiam(VdtKiem(khachDung: true, canhBao: [], dungDuoc: true, giam: 5, cauGiam: "Giảm 5đ")) == "Giảm 5đ"
                && VdtChu.cauGiam(VdtKiem(khachDung: true, canhBao: [], dungDuoc: true)) == nil)
        r.check("VDT_GIA_TRI", VdtChu.giaTri("1.300.000đ") == 1_300_000 && VdtChu.giaTri("") == nil && VdtChu.giaTri("0") == nil && VdtChu.giaTriHien("1300000") == "1.300.000"
                && VdtChu.chuSo("1.300.0005") == "13000005" && VdtChu.giaTriHien(VdtChu.chuSo("1.300" + "0")) == "13.000"
                && VdtChu.chuSo("") == "" && VdtChu.chuSo("0") == "" && VdtChu.giaTriHien("") == "")
        r.check("VDT_TT_CHU", VdtChu.tt("chua_toi") == "Chưa tới ngày" && VdtChu.tt("huy") == "Đã huỷ" && VdtChu.tt("la") == "la" && VdtChu.ttMau("chua_dung") == "tot")
        // QR điện tử: DAU-6 ký tự, có thể toàn chữ.
        r.check("VDT_QR", VoucherMa.laQrVoucher("AO27-KPQMWX") && VoucherMa.laQrVoucher("AO27-Q3M8VT") && !VoucherMa.laQrVoucher("AO27-Q3M8") && !VoucherMa.laQrVoucher("https://x.vn/a"))
        // Thân gửi.
        let kh = VoucherChon.khach(VoucherKhach(ref: "ref-ao-1", ten: "Khách Mẫu 1"))
        let tao = VdtPaths.tao(bo: 1, chon: kh)
        r.check("VDT_THAN_TAO", tao["bo"] as? Int == 1 && tao["ref"] as? String == "ref-ao-1" && tao["sdt"] == nil && VdtPaths.tao(bo: nil, chon: kh)["bo"] == nil)
        let kiem = VdtPaths.kiem(ma: "AO27-Q3M8VT", chon: kh, giaTri: 1_300_000)
        r.check("VDT_THAN_KIEM", kiem["ma"] as? String == "AO27-Q3M8VT" && kiem["ref"] as? String == "ref-ao-1" && kiem["giaTri"] as? Int == 1_300_000
                && VdtPaths.kiem(ma: "X", chon: nil, giaTri: nil).count == 1)
        let dung = VdtPaths.dung(ma: "AO27-Q3M8VT", chon: kh, don: nil, vanDung: true, giaTri: nil)
        r.check("VDT_THAN_DUNG", dung["vanDung"] as? Bool == true && dung["don"] is NSNull && dung["giaTri"] == nil
                && VdtPaths.dung(ma: "X", chon: kh, don: "a:1", vanDung: false, giaTri: 5)["vanDung"] == nil)
        r.check("VDT_DUONG_ANH", VdtPaths.anh(to: "1-1", mat: "sau") == "/api/voucher/dien-tu/anh?to=1-1&mat=sau" && VdtPaths.mat == ["truoc", "sau"])
        r.check("VDT_MAY_CU", VdtMayChu.an(API.APIError(message: "", status: 404)) && VdtMayChu.an(API.APIError(message: "", status: 405))
                && VdtMayChu.an(API.APIError(message: "", status: 403)) && !VdtMayChu.an(API.APIError(message: "", status: 503)) && !VdtMayChu.an(URLError(.timedOut)))
        // Số ảo: danh sách, tạo mới, mở lại, kiểm sai khách, bị từ chối, vẫn dùng, lịch sử, gỡ, huỷ.
        let (g0, s0) = vd(VdtPaths.ds, "GET")
        let ds0 = try? JSONDecoder().decode(VdtDs.self, from: dj(g0))
        r.check("VDT_DEMO_DS", s0 == 200 && ds0?.ds.count == 4 && ds0?.coNutTao == true && ds0?.tong?.saiKhach == 1)
        let (t1, _) = vd(VdtPaths.ds, "POST", ["bo": 1, "ref": "ref-ao-2"])
        let kq1 = try? JSONDecoder().decode(VdtTaoKQ.self, from: dj(t1))
        r.check("VDT_DEMO_TAO", kq1?.ok == true && kq1?.moi == true && kq1?.moAnh == true && kq1?.voucher?.ma?.hasPrefix("AO27-") == true)
        let (t2, _) = vd(VdtPaths.ds, "POST", ["bo": 1, "ref": "ref-ao-2"])
        let kq2 = try? JSONDecoder().decode(VdtTaoKQ.self, from: dj(t2))
        r.check("VDT_DEMO_MO_LAI", kq2?.ok == true && kq2?.moi == false && kq2?.voucher?.to == kq1?.voucher?.to)
        let (k0, _) = vd("/api/voucher/kiem", "POST", ["ma": "Q3M8VT"])
        let kk0 = try? JSONDecoder().decode(VoucherKiem.self, from: dj(k0))
        r.check("VDT_DEMO_KIEM_CHON_KHACH", VdtLuong.nut(kk0?.dienTu) == .chonKhach)
        let (k1, _) = vd("/api/voucher/kiem", "POST", ["ma": "AO27-Q3M8VT", "ref": "ref-ao-2", "giaTri": 1_300_000])
        let kk1 = try? JSONDecoder().decode(VoucherKiem.self, from: dj(k1))
        r.check("VDT_DEMO_SAI_KHACH", VdtLuong.nut(kk1?.dienTu) == .vanDung && kk1?.tieuDe == "Thông tin khách hàng không đúng" && kk1?.dienTu?.capCho != nil && kk1?.dienTu?.giam != nil)
        let (k2, _) = vd("/api/voucher/kiem", "POST", ["ma": "AO27-Q3M8VT", "ref": "ref-ao-1"])
        let kk2 = try? JSONDecoder().decode(VoucherKiem.self, from: dj(k2))
        r.check("VDT_DEMO_DUNG_KHACH", VdtLuong.nut(kk2?.dienTu) == .dung && kk2?.mau == "tot")
        let (u0, _) = vd("/api/voucher/dinh", "POST", VdtPaths.dung(ma: "AO27-Q3M8VT", chon: .khach(VoucherKhach(ref: "ref-ao-2", ten: "Khách Mẫu 2")), don: nil, vanDung: false, giaTri: nil))
        let uu0 = try? JSONDecoder().decode(VoucherDinhKQ.self, from: dj(u0))
        r.check("VDT_DEMO_TU_CHOI", uu0.map(VdtLuong.phaiVanDung) == true)
        let (u1, _) = vd("/api/voucher/dinh", "POST", VdtPaths.dung(ma: "AO27-Q3M8VT", chon: .khach(VoucherKhach(ref: "ref-ao-2", ten: "Khách Mẫu 2")), don: nil, vanDung: true, giaTri: nil))
        let uu1 = try? JSONDecoder().decode(VoucherDinhKQ.self, from: dj(u1))
        r.check("VDT_DEMO_VAN_DUNG", uu1?.ok == true && uu1?.goDuoc == true && uu1?.to == "1-1")
        let (l1, _) = vd("/api/voucher/lich-su", "POST", ["to": "1-1"])
        let ll1 = try? JSONDecoder().decode(VoucherLichSu.self, from: dj(l1))
        r.check("VDT_DEMO_LICH_SU", ll1?.dong.first?.nhan == "Vẫn dùng khi sai khách" && (ll1?.dong.count ?? 0) >= 3)
        let (o1, _) = vd("/api/voucher/dinh", "POST", ["to": "1-1", "huy": true])
        r.check("VDT_DEMO_GO", (try? JSONDecoder().decode(VoucherDinhKQ.self, from: dj(o1)))?.ok == true)
        let (h1, _) = vd(VdtPaths.huy, "POST", VdtPaths.huy(to: "1-1"))
        let (h2, _) = vd(VdtPaths.huy, "POST", VdtPaths.huy(to: "1-1"))
        r.check("VDT_DEMO_HUY", (try? JSONDecoder().decode(VoucherDinhKQ.self, from: dj(h1)))?.ok == true
                && (try? JSONDecoder().decode(VoucherDinhKQ.self, from: dj(h2)))?.ok == false)
        // Tờ giấy vẫn do phần giấy trả lời; ảnh số ảo 404 qua đường JSON.
        let (p1, _) = vd("/api/voucher/kiem", "POST", ["ma": "AO-QT-TOT001"])
        r.check("VDT_DEMO_GIAY", (try? JSONDecoder().decode(VoucherKiem.self, from: dj(p1)))?.dienTu == nil)
        r.check("VDT_DEMO_ANH", vd(VdtPaths.anh, "GET").1 == 404 && VdtDemo.anh(to: "1-1")?.1 == "AO27-Q3M8VT")
        let a = VdtAnhMau.ve(mat: "sau", ten: "Khách Mẫu 1", ma: "AO27-Q3M8VT")
        r.check("VDT_ANH_MAU", a.size == CGSize(width: 1080, height: 1720))
        VdtDemo.reset()
    }

    private static func mauMayChu(_ r: inout Run) {
        #if DEBUG
        guard let goc = ProcessInfo.processInfo.environment["MEGATECH_MAU"], !goc.isEmpty else { return }
        let fm = FileManager.default
        guard let vais = try? fm.contentsOfDirectory(atPath: goc) else { r.check("MAU_THU_MUC", false); return }
        struct Dong: Decodable { let ten: String; let kieu: String; let duong: String; let ma: Int }
        var tong = 0, mentor = 0
        for vai in vais.sorted() {
            let d = (goc as NSString).appendingPathComponent(vai)
            guard let dd = fm.contents(atPath: d + "/_duong.json"), let ds = try? JSONDecoder().decode([Dong].self, from: dd) else { continue }
            for x in ds where x.ma == 200 {
                let duong = x.duong.split(separator: "?", maxSplits: 1).first.map(String.init) ?? x.duong
                let ten = "MAU_\(vai)_\(x.ten)"
                guard let data = fm.contents(atPath: "\(d)/\(x.ten).json") else { r.check(ten, false); continue }
                tong += 1
                guard let giai = bangMau[x.kieu] else { print("[MAU] \(vai) \(duong) kiểu chưa có trong bảng tra: \(x.kieu)"); r.check(ten, false); continue }
                do { try giai(data); r.check(ten, true) }
                catch let e as DecodingError {
                    // Mentor chưa gán team: app có đường lui riêng (hiện câu máy chủ), không tính là hỏng.
                    if API.laMentorChuaGan(data) { mentor += 1; r.check(ten, true); continue }
                    print("[MAU] \(vai) \(duong) \(x.kieu) \(API.giaiMaMoTa(e))")
                    r.check(ten, false)
                } catch { print("[MAU] \(vai) \(duong) \(x.kieu) lỗi khác"); r.check(ten, false) }
            }
        }
        print("MAU_TONG \(tong) JSON, \(mentor) gói Mentor chưa gán team")
        r.check("MAU_CO_JSON", tong > 0)
        #endif
    }
}
#endif
