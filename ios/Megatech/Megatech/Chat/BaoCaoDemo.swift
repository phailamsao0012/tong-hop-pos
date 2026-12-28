import Foundation
import UIKit

#if DEBUG
// Build 21 phần E: 8 bot báo cáo cho chế độ demo. Năm thẻ Tổng quan, Sale, CSKH, Marketing, Vận đơn chép dạng dữ liệu máy chủ gửi
// (docs/plans/2026-12-16-sua-app-iphone/mau-the-bao-cao.json), tên người đã đổi thành "NV Mẫu …", mã người đổi thành mã demo.
// Ba bot Nhắc việc, Nhắc họp, Cảnh báo dùng thẻ gọn 5 dòng như Build 20 (thử app vẫn đọc thẻ cũ).
enum DemoReportBots {
    static func cards() -> [ZbsCardData] {
        guard let d = json.data(using: .utf8), let w = try? JSONDecoder().decode([Wire.CardWirePayload].self, from: d) else { return [] }
        return w.compactMap { ZbsCardData(wire: $0, time: nil) }
    }

    /// Thêm 23/12: 6 thẻ team và báo cáo tự chọn (docs/plans/2026-12-16-sua-app-iphone/mau-the-team.json), cùng kiểu dữ liệu, tên và mã người đã đổi.
    static func teamCards() -> [ZbsCardData] {
        guard let d = teamJson.data(using: .utf8), let w = try? JSONDecoder().decode([Wire.CardWirePayload].self, from: d) else { return [] }
        return w.compactMap { ZbsCardData(wire: $0, time: nil) }
    }

    static func rooms(me: String, ago: (Double) -> Date) -> [ChatRoom] {
        let cards = cards()
        let order = ["tong", "sale", "cskh", "mkt", "vandon"]
        var out: [ChatRoom] = []
        for (i, id) in order.enumerated() {
            guard let c = cards.first(where: { $0.baoCao?.loai == id }) else { continue }
            var r = ChatRoom(id: "bot-\(id)", kind: .bot, name: BotDemo.ten(id), memberIds: [me, "bot-\(id)"], messages: [
                ChatMessage(id: "rb-\(id)", senderId: "bot-\(id)", text: "", at: ago(Double(20 + i * 7)), replyTo: nil, attachment: nil, card: .zbs(c), isBot: true),
            ], unread: 1)
            // Thẻ team và báo cáo tự chọn của cùng bot, gửi trước thẻ chính.
            let extra = teamCards().enumerated().filter { $0.element.baoCao?.loai == id }
            r.messages.insert(contentsOf: extra.map { j, c in
                ChatMessage(id: "rb-\(id)-t\(j)", senderId: "bot-\(id)", text: "", at: ago(Double(200 + j * 15)), replyTo: nil, attachment: nil, card: .zbs(c), isBot: true)
            }.sorted { $0.at < $1.at }, at: 0)
            // Bản 23 (G): thẻ kiểu B mới nhất của phòng (Sale: thêm một thẻ khuôn cũ trước đó).
            let mauB: [(String, Double)] = id == "sale" ? [("cu", 30), ("sale", 8), ("thatSale", 2)] : id == "tong" ? [("tong", 8), ("thatTong", 3)]
                : id == "cskh" ? [("thatCskh", 4)] : id == "mkt" ? [("thatMkt", 5)] : id == "vandon" ? [("thatVandon", 6)] : []
            for (k, phut) in mauB {
                if let c = BaoCaoDemo.card(k) {
                    r.messages.append(ChatMessage(id: "rb-\(id)-b-\(k)", senderId: "bot-\(id)", text: "", at: ago(phut), replyTo: nil, attachment: nil, card: .zbs(c), isBot: true))
                }
            }
            r.messages.sort { $0.at < $1.at }
            r.bot = id
            (r.botIcon, r.botMau) = BotDemo.hinh(id)
            out.append(r)
        }
        let simple: [(String, String, [ZbsCardRowItem], String, String)] = [
            ("viec", "2 việc tới hạn hôm nay", [.init(label: "Gọi lại khách đại lý mẫu", value: "trước 16h"), .init(label: "Đối soát đơn hoàn tuần", value: "trước 18h", alert: true)], "Mở Tổng quan", "app://viec?period=today"),
            ("hop", "Họp giao ban lúc 9:30", [.init(label: "Phòng", value: "Phòng họp mẫu"), .init(label: "Người chủ trì", value: "NV Mẫu 01")], "Mở Tổng quan", "app://tong-quan?period=today"),
            ("canh-bao", "1 nhân viên 45 phút chưa có đơn", [.init(label: "NV Mẫu 05 SALE", value: "45 phút", alert: true), .init(label: "Số đang chờ chia", value: "6 số")], "Mở trang Sale", "app://sale?period=today"),
        ]
        for (i, s) in simple.enumerated() {
            let card = ZbsCardData(senderTag: BotDemo.ten(s.0), title: s.1, intro: "Tin tự động, số ảo", rows: s.2, primaryTitle: s.3, primaryAction: s.4)
            var r = ChatRoom(id: "bot-\(s.0)", kind: .bot, name: BotDemo.ten(s.0), memberIds: [me, "bot-\(s.0)"], messages: [
                ChatMessage(id: "rb-\(s.0)", senderId: "bot-\(s.0)", text: "", at: ago(Double(60 + i * 30)), replyTo: nil, attachment: nil, card: .zbs(card), isBot: true),
            ], unread: i == 2 ? 1 : 0)
            r.bot = s.0
            (r.botIcon, r.botMau) = BotDemo.hinh(s.0)
            out.append(r)
        }
        return out
    }

    /// Ảnh ngang mẫu 1200×600 cho K1.
    static func wideImage() -> Data? {
        let size = CGSize(width: 1200, height: 600)
        let f = UIGraphicsImageRendererFormat(); f.scale = 1
        let img = UIGraphicsImageRenderer(size: size, format: f).image { ctx in
            UIColor(red: 0.09, green: 0.41, blue: 0.2, alpha: 1).setFill(); ctx.fill(CGRect(origin: .zero, size: size))
            UIColor.white.withAlphaComponent(0.85).setFill()
            for i in 0..<8 { ctx.fill(CGRect(x: 80 + i * 135, y: 520 - (i * 47 % 300 + 80), width: 90, height: i * 47 % 300 + 80)) }
            ("ẢNH NGANG MẪU · DỮ LIỆU ẢO" as NSString).draw(at: CGPoint(x: 60, y: 40), withAttributes: [.font: UIFont.boldSystemFont(ofSize: 56), .foregroundColor: UIColor.white])
        }
        return img.jpegData(compressionQuality: 0.7)
    }

    static let json = #"""
[
 {
  "senderTag": "Bot Tổng quan",
  "title": "Báo cáo Tổng quan 17h thứ Sáu 16/10",
  "intro": "Số từ 0h tới 17h, so cùng giờ hôm qua",
  "rows": [
   {
    "label": "Doanh thu công ty",
    "value": "95 tr (+4 tr)"
   },
   {
    "label": "Sale",
    "value": "28 tr (−11 tr)"
   },
   {
    "label": "CSKH",
    "value": "67 tr (+15 tr)"
   },
   {
    "label": "MKT (DT New)",
    "value": "15 tr (−7 tr)"
   },
   {
    "label": "Cần chú ý",
    "value": "8 mục",
    "alert": true
   }
  ],
  "primaryTitle": "Mở Tổng quan",
  "primaryAction": "app://tong-quan?period=today&ngay=2026-10-16",
  "secondaryTitle": "Mở trang Sale",
  "secondaryAction": "app://sale?period=today&ngay=2026-10-16",
  "baoCao": {
   "v": 1,
   "loai": "tong",
   "ngay": "2026-10-16",
   "tieuDe": "Báo cáo Tổng quan 17h thứ Sáu 16/10",
   "phu": "Số từ 0h tới 17h, so cùng giờ hôm qua",
   "muc": [
    {
     "id": "so",
     "kieu": "o",
     "ten": "Số chính",
     "o": [
      {
       "nhan": "Doanh thu công ty",
       "so": "95 tr",
       "lech": "+4 tr",
       "sac": "tot",
       "phu": "76 đơn chốt",
       "den": "app://tong-quan?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "Sale",
       "so": "28 tr",
       "lech": "−11 tr",
       "sac": "xau",
       "phu": "Chưa đặt KPI tháng",
       "den": "app://sale?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "CSKH",
       "so": "67 tr",
       "lech": "+15 tr",
       "sac": "tot",
       "phu": "Chưa đặt KPI tháng",
       "den": "app://cskh?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "MKT (DT New)",
       "so": "15 tr",
       "lech": "−7 tr",
       "sac": "xau",
       "phu": "Chưa đặt KPI tháng",
       "den": "app://mkt?period=today&ngay=2026-10-16"
      }
     ]
    },
    {
     "id": "chu-y",
     "kieu": "chu-y",
     "ten": "Cần chú ý",
     "dong": [
      {
       "t": "Sale MGT - THUỶ SẢN: tỉ lệ chốt 21,9% (dưới 40%)",
       "den": "app://sale?period=today&ngay=2026-10-16&pos=thuy-san"
      },
      {
       "t": "Sale MGT - MYCOS SUIS: tỉ lệ chốt 27,3% (dưới 40%)",
       "den": "app://sale?period=today&ngay=2026-10-16&pos=oxytetra"
      },
      {
       "t": "Sale MGT - DOXY TYLO: tỉ lệ chốt 13,6% (dưới 40%)",
       "den": "app://sale?period=today&ngay=2026-10-16&pos=bio-nano"
      },
      {
       "t": "Sale MGT - GENTADOX: tỉ lệ chốt 10,0% (dưới 40%)",
       "den": "app://sale?period=today&ngay=2026-10-16&pos=sieu-vo-gao"
      },
      {
       "t": "NV Mẫu 01 SALE (Ngoài team): chốt 13% trên 23 số",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-690&dept=sale"
      },
      {
       "t": "MGT - DOXY TYLO: doanh thu giảm 41% so cùng giờ hôm qua",
       "den": "app://tong-quan?period=today&ngay=2026-10-16&pos=bio-nano"
      },
      {
       "t": "MGT - GENTADOX: doanh thu giảm 25% so cùng giờ hôm qua",
       "den": "app://tong-quan?period=today&ngay=2026-10-16&pos=sieu-vo-gao"
      },
      {
       "t": "MGT - MEGAROOT: doanh thu giảm 25% so cùng giờ hôm qua",
       "den": "app://tong-quan?period=today&ngay=2026-10-16&pos=megaroot"
      }
     ]
    },
    {
     "id": "pos",
     "kieu": "dong",
     "ten": "Doanh thu theo POS",
     "dong": [
      {
       "ten": "MGT - THUỶ SẢN",
       "so": "33 tr",
       "lech": "+2 tr",
       "sac": "tot",
       "phu": "16 đơn · TB 2.075k/đơn",
       "den": "app://tong-quan?period=today&ngay=2026-10-16&pos=thuy-san"
      },
      {
       "ten": "MGT - MYCOS SUIS",
       "so": "17 tr",
       "lech": "+12 tr",
       "sac": "tot",
       "phu": "14 đơn · TB 1.194k/đơn",
       "den": "app://tong-quan?period=today&ngay=2026-10-16&pos=oxytetra"
      },
      {
       "ten": "MGT - DOXY TYLO",
       "so": "12 tr",
       "lech": "−9 tr",
       "sac": "xau",
       "phu": "9 đơn · TB 1.378k/đơn",
       "den": "app://tong-quan?period=today&ngay=2026-10-16&pos=bio-nano"
      },
      {
       "ten": "MGT - APEX",
       "so": "11 tr",
       "lech": "+4 tr",
       "sac": "tot",
       "phu": "11 đơn · TB 1.035k/đơn",
       "den": "app://tong-quan?period=today&ngay=2026-10-16&pos=mgt-apex"
      },
      {
       "ten": "MGT - HÔ HẤP & COMBO 2",
       "so": "8 tr",
       "lech": "−150k",
       "sac": "xau",
       "phu": "9 đơn · TB 843k/đơn",
       "den": "app://tong-quan?period=today&ngay=2026-10-16&pos=ho-hap-combo-2"
      },
      {
       "ten": "MGT - GENTADOX",
       "so": "7 tr",
       "lech": "−2 tr",
       "sac": "xau",
       "phu": "10 đơn · TB 728k/đơn",
       "den": "app://tong-quan?period=today&ngay=2026-10-16&pos=sieu-vo-gao"
      },
      {
       "ten": "MGT - MEGAROOT",
       "so": "6 tr",
       "lech": "−2 tr",
       "sac": "xau",
       "phu": "7 đơn · TB 870k/đơn",
       "den": "app://tong-quan?period=today&ngay=2026-10-16&pos=megaroot"
      }
     ]
    }
   ],
   "ghiChu": "Doanh thu công ty = cộng các POS, theo ngày tạo đơn. KPI tháng: đã đạt từ đầu tháng ÷ KPI tháng.",
   "nut": [
    {
     "ten": "Mở Tổng quan",
     "den": "app://tong-quan?period=today&ngay=2026-10-16"
    },
    {
     "ten": "Mở trang Sale",
     "den": "app://sale?period=today&ngay=2026-10-16"
    }
   ]
  }
 },
 {
  "senderTag": "Bot Sale",
  "title": "Báo cáo Sale 17h thứ Sáu 16/10",
  "intro": "Số từ 0h tới 17h, so cùng giờ hôm qua",
  "rows": [
   {
    "label": "Doanh thu Sale",
    "value": "28 tr (−11 tr)"
   },
   {
    "label": "Tỉ lệ chốt",
    "value": "21,0% (−4,6%)",
    "alert": true
   },
   {
    "label": "Đơn đi (tháng)",
    "value": "86"
   },
   {
    "label": "Hoàn (tháng)",
    "value": "0"
   },
   {
    "label": "Hủy (tháng)",
    "value": "2"
   }
  ],
  "primaryTitle": "Mở trang Sale",
  "primaryAction": "app://sale?period=today&ngay=2026-10-16",
  "baoCao": {
   "v": 1,
   "loai": "sale",
   "ngay": "2026-10-16",
   "tieuDe": "Báo cáo Sale 17h thứ Sáu 16/10",
   "phu": "Số từ 0h tới 17h, so cùng giờ hôm qua",
   "muc": [
    {
     "id": "so",
     "kieu": "o",
     "ten": "Số chính",
     "o": [
      {
       "nhan": "Doanh thu Sale",
       "so": "28 tr",
       "lech": "−11 tr",
       "sac": "xau",
       "phu": "Chưa đặt KPI tháng",
       "den": "app://sale?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "Tỉ lệ chốt",
       "so": "21,0%",
       "lech": "−4,6%",
       "sac": "xau",
       "phu": "30/143 số đã chốt",
       "do": true,
       "den": "app://sale?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "Đơn đi (tháng)",
       "so": "86",
       "phu": "từ ngày 1 tới giờ này",
       "den": "app://don?period=month&ngay=2026-10-16&group=di&basis=confirmed&team=sale"
      },
      {
       "nhan": "Hoàn (tháng)",
       "so": "0",
       "phu": "0,0% đơn đi của Sale",
       "den": "app://don?period=month&ngay=2026-10-16&group=di-hoan&basis=confirmed&team=sale"
      },
      {
       "nhan": "Hủy (tháng)",
       "so": "2",
       "phu": "2,3% đơn đi của Sale",
       "den": "app://don?period=month&ngay=2026-10-16&group=di-huy&basis=confirmed&team=sale"
      }
     ]
    },
    {
     "id": "chu-y",
     "kieu": "chu-y",
     "ten": "Cần kèm",
     "dong": [
      {
       "t": "NV Mẫu 02 SALE (Ngoài team): chốt 13% trên 23 số",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-690&dept=sale"
      }
     ]
    },
    {
     "id": "pos",
     "kieu": "dong",
     "ten": "Sale theo POS",
     "dong": [
      {
       "ten": "MGT - THUỶ SẢN",
       "so": "7 tr",
       "lech": "−7 tr",
       "sac": "xau",
       "phu": "7 đơn · 32 số chia",
       "chip": {
        "t": "Chốt 21,9%",
        "xau": true
       },
       "den": "app://sale?period=today&ngay=2026-10-16&pos=thuy-san"
      },
      {
       "ten": "MGT - MYCOS SUIS",
       "so": "7 tr",
       "lech": "+5 tr",
       "sac": "tot",
       "phu": "6 đơn · 22 số chia",
       "chip": {
        "t": "Chốt 27,3%",
        "xau": true
       },
       "den": "app://sale?period=today&ngay=2026-10-16&pos=oxytetra"
      },
      {
       "ten": "MGT - APEX",
       "so": "5 tr",
       "lech": "+3 tr",
       "sac": "tot",
       "phu": "5 đơn · 16 số chia",
       "chip": {
        "t": "Chốt 31,3%"
       },
       "den": "app://sale?period=today&ngay=2026-10-16&pos=mgt-apex"
      },
      {
       "ten": "MGT - DOXY TYLO",
       "so": "3 tr",
       "lech": "−9 tr",
       "sac": "xau",
       "phu": "3 đơn · 22 số chia",
       "chip": {
        "t": "Chốt 13,6%",
        "xau": true
       },
       "den": "app://sale?period=today&ngay=2026-10-16&pos=bio-nano"
      },
      {
       "ten": "MGT - HÔ HẤP & COMBO 2",
       "so": "3 tr",
       "lech": "−120k",
       "sac": "xau",
       "phu": "4 đơn · 14 số chia",
       "chip": {
        "t": "Chốt 28,6%"
       },
       "den": "app://sale?period=today&ngay=2026-10-16&pos=ho-hap-combo-2"
      },
      {
       "ten": "MGT - MEGAROOT",
       "so": "2 tr",
       "lech": "+540k",
       "sac": "tot",
       "phu": "3 đơn · 17 số chia",
       "chip": {
        "t": "Chốt 17,6%"
       },
       "den": "app://sale?period=today&ngay=2026-10-16&pos=megaroot"
      },
      {
       "ten": "MGT - GENTADOX",
       "so": "960k",
       "lech": "−2 tr",
       "sac": "xau",
       "phu": "2 đơn · 20 số chia",
       "chip": {
        "t": "Chốt 10,0%",
        "xau": true
       },
       "den": "app://sale?period=today&ngay=2026-10-16&pos=sieu-vo-gao"
      }
     ]
    },
    {
     "id": "team",
     "kieu": "dong",
     "ten": "Sale theo team",
     "dong": [
      {
       "ten": "Ngoài team",
       "so": "28 tr",
       "phu": "30 đơn · 143 số chia",
       "chip": {
        "t": "Chốt 21,0%",
        "xau": true
       },
       "den": "app://sale?period=today&ngay=2026-10-16"
      },
      {
       "ten": "Sale Nông Nghiệp 1",
       "so": "0 tr",
       "phu": "Dòng thêm cho bản demo: mở bảng nhân viên lọc team, tháng này",
       "den": "app://sale-team?period=month&team=team-sale-1&dept=sale"
      }
     ]
    },
    {
     "id": "nguoi",
     "kieu": "dong",
     "ten": "Từng nhân viên Sale",
     "dong": [
      {
       "ten": "NV Mẫu 03 SALE",
       "so": "5 tr",
       "phu": "Ngoài team · 4 đơn · 7 số chia",
       "chip": {
        "t": "Chốt 57,1%"
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-715&dept=sale"
      },
      {
       "ten": "NV Mẫu 04 SALE",
       "so": "3 tr",
       "phu": "Ngoài team · 2 đơn · 10 số chia",
       "chip": {
        "t": "Chốt 20,0%"
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-919&dept=sale"
      },
      {
       "ten": "NV Mẫu 05 SALE",
       "so": "3 tr",
       "phu": "Ngoài team · 3 đơn · 11 số chia",
       "chip": {
        "t": "Chốt 27,3%"
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-573&dept=sale"
      },
      {
       "ten": "NV Mẫu 06 SALE",
       "so": "3 tr",
       "phu": "Ngoài team · 3 đơn · 13 số chia",
       "chip": {
        "t": "Chốt 23,1%"
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-081&dept=sale"
      },
      {
       "ten": "NV Mẫu 07 SALE",
       "so": "3 tr",
       "phu": "Ngoài team · 3 đơn · 10 số chia",
       "chip": {
        "t": "Chốt 30,0%"
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-402&dept=sale"
      },
      {
       "ten": "NV Mẫu 02 SALE",
       "so": "3 tr",
       "phu": "Ngoài team · 3 đơn · 23 số chia",
       "chip": {
        "t": "Chốt 13,0%",
        "xau": true
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-690&dept=sale"
      },
      {
       "ten": "NV Mẫu 08 SALE",
       "so": "2 tr",
       "phu": "Ngoài team · 3 đơn · 7 số chia",
       "chip": {
        "t": "Chốt 42,9%"
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-044&dept=sale"
      },
      {
       "ten": "NV Mẫu 09 SALE",
       "so": "2 tr",
       "phu": "Ngoài team · 2 đơn · 5 số chia",
       "chip": {
        "t": "Chốt 40,0%"
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-815&dept=sale"
      },
      {
       "ten": "NV Mẫu 10 SALE",
       "so": "2 tr",
       "phu": "Ngoài team · 2 đơn · 14 số chia",
       "chip": {
        "t": "Chốt 14,3%"
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-665&dept=sale"
      },
      {
       "ten": "NV Mẫu 11 SALE",
       "so": "2 tr",
       "phu": "Ngoài team · 2 đơn · 13 số chia",
       "chip": {
        "t": "Chốt 15,4%"
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-149&dept=sale"
      },
      {
       "ten": "NV Mẫu 12 SALE",
       "so": "1 tr",
       "phu": "Ngoài team · 2 đơn · 11 số chia",
       "chip": {
        "t": "Chốt 18,2%"
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-816&dept=sale"
      },
      {
       "ten": "NV Mẫu 13 SALE",
       "so": "280k",
       "phu": "Ngoài team · 1 đơn · 11 số chia",
       "chip": {
        "t": "Chốt 9,1%"
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-678&dept=sale"
      },
      {
       "ten": "NV Mẫu 14 SALE",
       "so": "0",
       "phu": "Ngoài team · 0 đơn · 8 số chia",
       "chip": {
        "t": "Chốt 0,0%"
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-676&dept=sale"
      }
     ],
     "hien": 5
    }
   ],
   "ghiChu": "Tỉ lệ chốt: đơn lên trong khoảng giờ đã chốt ÷ đơn lên (số chia). Đỏ: chốt dưới 40% (từ 20 số).",
   "nut": [
    {
     "ten": "Mở trang Sale",
     "den": "app://sale?period=today&ngay=2026-10-16"
    }
   ]
  }
 },
 {
  "senderTag": "Bot CSKH",
  "title": "Báo cáo CSKH 17h thứ Sáu 16/10",
  "intro": "Số từ 0h tới 17h, so cùng giờ hôm qua",
  "rows": [
   {
    "label": "Doanh thu CSKH",
    "value": "67 tr (+15 tr)"
   },
   {
    "label": "Đơn chốt",
    "value": "46 (+9)"
   },
   {
    "label": "Chốt đơn cũ",
    "value": "1 đơn"
   },
   {
    "label": "MGT - THUỶ SẢN",
    "value": "26 tr (+9 tr)"
   },
   {
    "label": "MGT - MYCOS SUIS",
    "value": "10 tr (+7 tr)"
   }
  ],
  "primaryTitle": "Mở trang CSKH",
  "primaryAction": "app://cskh?period=today&ngay=2026-10-16",
  "baoCao": {
   "v": 1,
   "loai": "cskh",
   "ngay": "2026-10-16",
   "tieuDe": "Báo cáo CSKH 17h thứ Sáu 16/10",
   "phu": "Số từ 0h tới 17h, so cùng giờ hôm qua",
   "muc": [
    {
     "id": "so",
     "kieu": "o",
     "ten": "Số chính",
     "o": [
      {
       "nhan": "Doanh thu CSKH",
       "so": "67 tr",
       "lech": "+15 tr",
       "sac": "tot",
       "phu": "Chưa đặt KPI tháng",
       "den": "app://cskh?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "Đơn chốt",
       "so": "46",
       "lech": "+9",
       "sac": "tot",
       "phu": "TB 1.455k/đơn",
       "den": "app://cskh?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "Chốt đơn cũ",
       "so": "1 đơn",
       "phu": "2 tr",
       "den": "app://cskh?period=today&ngay=2026-10-16"
      }
     ]
    },
    {
     "id": "pos",
     "kieu": "dong",
     "ten": "CSKH theo POS",
     "dong": [
      {
       "ten": "MGT - THUỶ SẢN",
       "so": "26 tr",
       "lech": "+9 tr",
       "sac": "tot",
       "phu": "9 đơn · TB 2.940k/đơn",
       "den": "app://cskh?period=today&ngay=2026-10-16&pos=thuy-san"
      },
      {
       "ten": "MGT - MYCOS SUIS",
       "so": "10 tr",
       "lech": "+7 tr",
       "sac": "tot",
       "phu": "8 đơn · TB 1.274k/đơn",
       "den": "app://cskh?period=today&ngay=2026-10-16&pos=oxytetra"
      },
      {
       "ten": "MGT - DOXY TYLO",
       "so": "9 tr",
       "lech": "+670k",
       "sac": "tot",
       "phu": "6 đơn · TB 1.505k/đơn",
       "den": "app://cskh?period=today&ngay=2026-10-16&pos=bio-nano"
      },
      {
       "ten": "MGT - APEX",
       "so": "6 tr",
       "lech": "+1 tr",
       "sac": "tot",
       "phu": "6 đơn · TB 1.077k/đơn",
       "den": "app://cskh?period=today&ngay=2026-10-16&pos=mgt-apex"
      },
      {
       "ten": "MGT - GENTADOX",
       "so": "6 tr",
       "lech": "−370k",
       "sac": "xau",
       "phu": "8 đơn · TB 790k/đơn",
       "den": "app://cskh?period=today&ngay=2026-10-16&pos=sieu-vo-gao"
      },
      {
       "ten": "MGT - HÔ HẤP & COMBO 2",
       "so": "5 tr",
       "lech": "−30k",
       "sac": "xau",
       "phu": "5 đơn · TB 956k/đơn",
       "den": "app://cskh?period=today&ngay=2026-10-16&pos=ho-hap-combo-2"
      },
      {
       "ten": "MGT - MEGAROOT",
       "so": "4 tr",
       "lech": "−3 tr",
       "sac": "xau",
       "phu": "4 đơn · TB 923k/đơn",
       "den": "app://cskh?period=today&ngay=2026-10-16&pos=megaroot"
      }
     ]
    },
    {
     "id": "team",
     "kieu": "dong",
     "ten": "CSKH theo team",
     "dong": [
      {
       "ten": "Ngoài team",
       "so": "67 tr",
       "phu": "46 đơn · TB 1.455k/đơn",
       "den": "app://cskh?period=today&ngay=2026-10-16"
      }
     ]
    },
    {
     "id": "nguoi",
     "kieu": "dong",
     "ten": "Từng nhân viên CSKH",
     "dong": [
      {
       "ten": "NV Mẫu 15 CSKH",
       "so": "14 tr",
       "phu": "Ngoài team · 8 đơn · TB 1.705k/đơn · đơn cũ +2 tr",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-761&dept=cskh"
      },
      {
       "ten": "NV Mẫu 16 CSKH",
       "so": "8 tr",
       "phu": "Ngoài team · 5 đơn · TB 1.684k/đơn",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-841&dept=cskh"
      },
      {
       "ten": "NV Mẫu 17 CSKH",
       "so": "8 tr",
       "phu": "Ngoài team · 3 đơn · TB 2.700k/đơn",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-467&dept=cskh"
      },
      {
       "ten": "NV Mẫu 18 CSKH",
       "so": "7 tr",
       "phu": "Ngoài team · 5 đơn · TB 1.358k/đơn",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-437&dept=cskh"
      },
      {
       "ten": "NV Mẫu 19 CSKH",
       "so": "6 tr",
       "phu": "Ngoài team · 5 đơn · TB 1.298k/đơn",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-393&dept=cskh"
      },
      {
       "ten": "NV Mẫu 20 CSKH",
       "so": "6 tr",
       "phu": "Ngoài team · 5 đơn · TB 1.266k/đơn",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-536&dept=cskh"
      },
      {
       "ten": "NV Mẫu 21 CSKH",
       "so": "5 tr",
       "phu": "Ngoài team · 4 đơn · TB 1.288k/đơn",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-957&dept=cskh"
      },
      {
       "ten": "NV Mẫu 22 CSKH",
       "so": "5 tr",
       "phu": "Ngoài team · 4 đơn · TB 1.213k/đơn",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-812&dept=cskh"
      },
      {
       "ten": "NV Mẫu 23 CSKH",
       "so": "4 tr",
       "phu": "Ngoài team · 3 đơn · TB 1.397k/đơn",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-202&dept=cskh"
      },
      {
       "ten": "NV Mẫu 24 CSKH",
       "so": "2 tr",
       "phu": "Ngoài team · 2 đơn · TB 960k/đơn",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-544&dept=cskh"
      },
      {
       "ten": "NV Mẫu 25 CSKH",
       "so": "560k",
       "phu": "Ngoài team · 1 đơn · TB 560k/đơn",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-385&dept=cskh"
      },
      {
       "ten": "NV Mẫu 26 CSKH",
       "so": "490k",
       "phu": "Ngoài team · 1 đơn · TB 490k/đơn",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-695&dept=cskh"
      }
     ],
     "hien": 5
    }
   ],
   "ghiChu": "Đơn: đơn chốt của nhân viên CSKH. CSKH không xét tỉ lệ chốt. Chốt đơn cũ: đơn tạo trước hôm nay, chốt trong khung giờ báo cáo; POS tính vào hôm nay, không cộng vào doanh thu ở trên.",
   "nut": [
    {
     "ten": "Mở trang CSKH",
     "den": "app://cskh?period=today&ngay=2026-10-16"
    }
   ]
  }
 },
 {
  "senderTag": "Bot Marketing",
  "title": "Báo cáo Marketing 17h thứ Sáu 16/10",
  "intro": "Số từ 0h tới 17h, so cùng giờ hôm qua",
  "rows": [
   {
    "label": "DT New",
    "value": "15 tr (−7 tr)"
   },
   {
    "label": "Số new",
    "value": "108 (+7)"
   },
   {
    "label": "Tỉ lệ chốt",
    "value": "24,1%",
    "alert": true
   },
   {
    "label": "Chi phí QC",
    "value": "–"
   },
   {
    "label": "Cần kèm",
    "value": "4 mục",
    "alert": true
   }
  ],
  "primaryTitle": "Mở trang Marketing",
  "primaryAction": "app://mkt?period=today&ngay=2026-10-16",
  "baoCao": {
   "v": 1,
   "loai": "mkt",
   "ngay": "2026-10-16",
   "tieuDe": "Báo cáo Marketing 17h thứ Sáu 16/10",
   "phu": "Số từ 0h tới 17h, so cùng giờ hôm qua",
   "muc": [
    {
     "id": "so",
     "kieu": "o",
     "ten": "Số chính",
     "o": [
      {
       "nhan": "DT New",
       "so": "15 tr",
       "lech": "−7 tr",
       "sac": "xau",
       "phu": "Chưa đặt KPI tháng",
       "den": "app://mkt?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "Số new",
       "so": "108",
       "lech": "+7",
       "sac": "tot",
       "phu": "TS 26 · MYCOS 19 · GENTA 15 · APEX 14 · DOXY 13 · ROOT 11 · HH2 10",
       "den": "app://mkt?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "Tỉ lệ chốt",
       "so": "24,1%",
       "phu": "đơn New chốt ÷ số new",
       "do": true,
       "den": "app://mkt?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "Chi phí QC",
       "so": "–",
       "phu": "chưa có chi phí",
       "den": "app://mkt?period=today&ngay=2026-10-16"
      }
     ]
    },
    {
     "id": "chu-y",
     "kieu": "chu-y",
     "ten": "Cần kèm",
     "dong": [
      {
       "t": "NV Mẫu 27 MKT (Team MKT 1): chốt 22% trên 23 số new",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-597&dept=mkt"
      },
      {
       "t": "NV Mẫu 28 MKT (Team MKT 1): chốt 23% trên 30 số new",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-471&dept=mkt"
      },
      {
       "t": "NV Mẫu 29 MKT (Team MKT 1): chốt 25% trên 32 số new",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-562&dept=mkt"
      },
      {
       "t": "NV Mẫu 30 MKT (Team MKT 1): chốt 26% trên 23 số new",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-280&dept=mkt"
      }
     ]
    },
    {
     "id": "team",
     "kieu": "dong",
     "ten": "Marketing theo team",
     "dong": [
      {
       "ten": "Team MKT 1",
       "so": "15 tr",
       "lech": "−7 tr",
       "sac": "xau",
       "phu": "Chi – · 108 số new (+7) · TS 26 · MYCOS 19 · GENTA 15 · APEX 14 · DOXY 13 · ROOT 11 · HH2 10",
       "chip": {
        "t": "Chốt 24,1%",
        "xau": true
       },
       "den": "app://mkt?period=today&ngay=2026-10-16"
      },
      {
       "ten": "Team MKT 2",
       "so": "0",
       "phu": "Chi – · 0 số new",
       "den": "app://mkt?period=today&ngay=2026-10-16"
      }
     ]
    },
    {
     "id": "san-pham",
     "kieu": "dong",
     "ten": "Tỉ lệ chốt theo sản phẩm",
     "dong": [
      {
       "ten": "Gentadox",
       "so": "17 đơn",
       "phu": "0 số new · Chi –",
       "den": "app://mkt?period=today&ngay=2026-10-16"
      },
      {
       "ten": "Phân bón Megaroot",
       "so": "3 đơn",
       "phu": "0 số new · Chi –",
       "den": "app://mkt?period=today&ngay=2026-10-16"
      },
      {
       "ten": "Phân bón Siêu Vô Gạo",
       "so": "2 đơn",
       "phu": "0 số new · Chi –",
       "den": "app://mkt?period=today&ngay=2026-10-16"
      },
      {
       "ten": "Sát trùng Bencid",
       "so": "1 đơn",
       "phu": "0 số new · Chi –",
       "den": "app://mkt?period=today&ngay=2026-10-16"
      },
      {
       "ten": "Chưa rõ sản phẩm",
       "so": "3 đơn",
       "phu": "108 số new · Chi –",
       "den": "app://mkt?period=today&ngay=2026-10-16"
      }
     ],
     "ghiChu": "Số new chia theo sản phẩm marketer chạy, là số ước tính"
    },
    {
     "id": "nguoi",
     "kieu": "dong",
     "ten": "Từng marketer",
     "dong": [
      {
       "ten": "NV Mẫu 30 MKT",
       "so": "5 tr",
       "phu": "Team MKT 1 · 23 số new · Chi –",
       "chip": {
        "t": "Chốt 26,1%",
        "xau": true
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-280&dept=mkt"
      },
      {
       "ten": "NV Mẫu 29 MKT",
       "so": "4 tr",
       "phu": "Team MKT 1 · 32 số new · Chi –",
       "chip": {
        "t": "Chốt 25,0%",
        "xau": true
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-562&dept=mkt"
      },
      {
       "ten": "NV Mẫu 27 MKT",
       "so": "4 tr",
       "phu": "Team MKT 1 · 23 số new · Chi –",
       "chip": {
        "t": "Chốt 21,7%",
        "xau": true
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-597&dept=mkt"
      },
      {
       "ten": "NV Mẫu 28 MKT",
       "so": "2 tr",
       "phu": "Team MKT 1 · 30 số new · Chi –",
       "chip": {
        "t": "Chốt 23,3%",
        "xau": true
       },
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-471&dept=mkt"
      }
     ]
    }
   ],
   "ghiChu": "DT New: doanh thu đơn New. Số new: số điện thoại mới chia cho Sale. Đỏ: chốt dưới 40% (từ 20 số new).",
   "nut": [
    {
     "ten": "Mở trang Marketing",
     "den": "app://mkt?period=today&ngay=2026-10-16"
    }
   ]
  }
 },
 {
  "senderTag": "Bot Vận đơn",
  "title": "Báo cáo Vận đơn 17h thứ Sáu 16/10",
  "intro": "Số từ 0h tới 17h, số tháng tính từ 01/10",
  "rows": [
   {
    "label": "Đơn chuyển đi hôm nay",
    "value": "76"
   },
   {
    "label": "Đơn chuyển đi (tháng)",
    "value": "78"
   },
   {
    "label": "Doanh số chuyển đi (tháng)",
    "value": "91 tr"
   },
   {
    "label": "Hoàn (tháng)",
    "value": "0"
   },
   {
    "label": "Hủy (tháng)",
    "value": "2"
   }
  ],
  "primaryTitle": "Mở trang Vận đơn",
  "primaryAction": "app://van-don?period=month&ngay=2026-10-16",
  "baoCao": {
   "v": 1,
   "loai": "vandon",
   "ngay": "2026-10-16",
   "tieuDe": "Báo cáo Vận đơn 17h thứ Sáu 16/10",
   "phu": "Số từ 0h tới 17h, số tháng tính từ 01/10",
   "muc": [
    {
     "id": "so",
     "kieu": "o",
     "ten": "Số chính",
     "o": [
      {
       "nhan": "Đơn chuyển đi hôm nay",
       "so": "76",
       "phu": "Doanh số chuyển đi 89 tr",
       "den": "app://van-don?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "Đơn chuyển đi (tháng)",
       "so": "78",
       "phu": "từ 01/10",
       "den": "app://van-don?period=month&ngay=2026-10-16"
      },
      {
       "nhan": "Doanh số chuyển đi (tháng)",
       "so": "91 tr",
       "phu": "từ 01/10",
       "den": "app://van-don?period=month&ngay=2026-10-16"
      },
      {
       "nhan": "Hoàn (tháng)",
       "so": "0",
       "phu": "0,0% đơn đi của Sale",
       "den": "app://don?period=month&ngay=2026-10-16&group=di-hoan&basis=confirmed&team=sale"
      },
      {
       "nhan": "Hủy (tháng)",
       "so": "2",
       "phu": "2,3% đơn đi của Sale",
       "den": "app://don?period=month&ngay=2026-10-16&group=di-huy&basis=confirmed&team=sale"
      }
     ]
    },
    {
     "id": "du-an",
     "kieu": "dong",
     "ten": "Theo dự án, từ 01/10",
     "dong": [
      {
       "ten": "MGT - THUỶ SẢN",
       "so": "22 đơn",
       "phu": "Sale 12 · CSKH 10 · 33 tr",
       "den": "app://van-don?period=month&ngay=2026-10-16&pos=thuy-san"
      },
      {
       "ten": "MGT - GENTADOX",
       "so": "15 đơn",
       "phu": "Sale 7 · CSKH 8 · 10 tr",
       "den": "app://van-don?period=month&ngay=2026-10-16&pos=sieu-vo-gao"
      },
      {
       "ten": "MGT - DOXY TYLO",
       "so": "13 đơn",
       "phu": "Sale 5 · CSKH 8 · 24 tr",
       "den": "app://van-don?period=month&ngay=2026-10-16&pos=bio-nano"
      },
      {
       "ten": "MGT - HÔ HẤP & COMBO 2",
       "so": "9 đơn",
       "phu": "Sale 4 · CSKH 5 · 7 tr",
       "den": "app://van-don?period=month&ngay=2026-10-16&pos=ho-hap-combo-2"
      },
      {
       "ten": "MGT - MYCOS SUIS",
       "so": "8 đơn",
       "phu": "Sale 4 · CSKH 4 · 6 tr",
       "den": "app://van-don?period=month&ngay=2026-10-16&pos=oxytetra"
      },
      {
       "ten": "MGT - MEGAROOT",
       "so": "7 đơn",
       "phu": "Sale 3 · CSKH 4 · 6 tr",
       "den": "app://van-don?period=month&ngay=2026-10-16&pos=megaroot"
      },
      {
       "ten": "MGT - APEX",
       "so": "4 đơn",
       "phu": "Sale 2 · CSKH 2 · 4 tr",
       "den": "app://van-don?period=month&ngay=2026-10-16&pos=mgt-apex"
      }
     ]
    },
    {
     "id": "hang",
     "kieu": "dong",
     "ten": "Theo hãng, trong khoảng giờ báo cáo",
     "dong": [
      {
       "ten": "Viettel Post",
       "so": "32 đơn",
       "phu": "42% · 36 tr",
       "den": "app://hang?period=today&ngay=2026-10-16&ma=VTP"
      },
      {
       "ten": "Shopee Express",
       "so": "26 đơn",
       "phu": "34% · 36 tr",
       "den": "app://hang?period=today&ngay=2026-10-16&ma=SPX"
      },
      {
       "ten": "J&T",
       "so": "14 đơn",
       "phu": "18% · 14 tr",
       "den": "app://hang?period=today&ngay=2026-10-16&ma=J%26T"
      },
      {
       "ten": "GHN",
       "so": "4 đơn",
       "phu": "5% · 3 tr",
       "den": "app://hang?period=today&ngay=2026-10-16&ma=GHN"
      }
     ]
    },
    {
     "id": "hang-thang",
     "kieu": "dong",
     "ten": "Theo hãng, từ 01/10",
     "dong": [
      {
       "ten": "Viettel Post",
       "so": "33 đơn",
       "phu": "Đã nhận 0 · Hoàn 0 · Hủy 0",
       "den": "app://hang?period=month&ngay=2026-10-16&ma=VTP"
      },
      {
       "ten": "Shopee Express",
       "so": "26 đơn",
       "phu": "Đã nhận 0 · Hoàn 0 · Hủy 0",
       "den": "app://hang?period=month&ngay=2026-10-16&ma=SPX"
      },
      {
       "ten": "J&T",
       "so": "14 đơn",
       "phu": "Đã nhận 0 · Hoàn 0 · Hủy 0",
       "den": "app://hang?period=month&ngay=2026-10-16&ma=J%26T"
      },
      {
       "ten": "GHN",
       "so": "5 đơn",
       "phu": "Đã nhận 0 · Hoàn 0 · Hủy 0",
       "den": "app://hang?period=month&ngay=2026-10-16&ma=GHN"
      }
     ]
    }
   ],
   "ghiChu": "Đơn chuyển đi: đơn giao cho hãng vận chuyển lần đầu, theo ngày chuyển đi, số riêng của Vận đơn, không cộng vào doanh thu. Đã nhận, Hoàn, Hủy theo hãng là trạng thái hiện tại.",
   "nut": [
    {
     "ten": "Mở trang Vận đơn",
     "den": "app://van-don?period=month&ngay=2026-10-16"
    }
   ]
  }
 }
]
"""#
}
extension DemoReportBots {
    static let teamJson = #"""
[
 {
  "senderTag": "Bot Sale",
  "title": "Team mẫu: báo cáo sáng thứ Bảy 17/10",
  "intro": "Số của ngày 16/10",
  "rows": [
   {
    "label": "Doanh số hôm qua",
    "value": "26,2 tr (+5%)"
   },
   {
    "label": "Đơn chốt",
    "value": "28 (+2)"
   },
   {
    "label": "Tỉ lệ chốt",
    "value": "31% (−6 điểm)",
    "alert": true
   },
   {
    "label": "TB đơn",
    "value": "936k (−2%)"
   },
   {
    "label": "KPI tháng 10",
    "value": "44% (chậm 49,9 tr)"
   }
  ],
  "primaryTitle": "Mở trang Sale",
  "primaryAction": "app://sale?period=yesterday&ngay=2026-10-16",
  "baoCao": {
   "v": 1,
   "loai": "sale",
   "ngay": "2026-10-16",
   "tieuDe": "Team mẫu: báo cáo sáng thứ Bảy 17/10",
   "phu": "Số của ngày 16/10",
   "muc": [
    {
     "id": "so",
     "kieu": "o",
     "ten": "Số chính",
     "o": [
      {
       "nhan": "Doanh số hôm qua",
       "so": "26,2 tr",
       "lech": "+5%",
       "sac": "tot",
       "den": "app://sale-team?period=yesterday&ngay=2026-10-16&team=wt_mau&dept=sale",
       "phu": "so hôm trước · +21% so thứ Sáu tuần trước"
      },
      {
       "nhan": "Đơn chốt",
       "so": "28",
       "lech": "+2",
       "sac": "tot",
       "den": "app://sale-team?period=yesterday&ngay=2026-10-16&team=wt_mau&dept=sale"
      },
      {
       "nhan": "Tỉ lệ chốt",
       "so": "31%",
       "lech": "−6 điểm",
       "sac": "xau",
       "den": "app://sale-team?period=yesterday&ngay=2026-10-16&team=wt_mau&dept=sale",
       "phu": "28/90 số đã chốt",
       "do": true
      },
      {
       "nhan": "TB đơn",
       "so": "936k",
       "lech": "−2%",
       "sac": "xau",
       "den": "app://sale-team?period=yesterday&ngay=2026-10-16&team=wt_mau&dept=sale"
      },
      {
       "nhan": "KPI tháng 10",
       "so": "44%",
       "lech": "chậm 49,9 tr",
       "sac": "xau",
       "phu": "288,2 tr/655 tr · cần 36,7 tr/ngày",
       "den": "app://sale-team?period=month&ngay=2026-10-16&team=wt_mau&dept=sale"
      }
     ]
    },
    {
     "id": "chu-y",
     "kieu": "chu-y",
     "ten": "Việc quá hạn: 1",
     "dong": [
      {
       "t": "NV Mẫu 32 SALE · Gọi lại khách cũ",
       "den": "app://viec?period=yesterday&ngay=2026-10-16"
      }
     ]
    },
    {
     "id": "toi-han",
     "kieu": "dong",
     "ten": "Tới hạn hôm nay: 1",
     "dong": [
      {
       "ten": "Gửi báo giá",
       "phu": "NV Mẫu 47 SALE",
       "den": "app://viec?period=yesterday&ngay=2026-10-16"
      }
     ]
    },
    {
     "id": "hop",
     "kieu": "dong",
     "ten": "Họp hôm nay",
     "dong": [
      {
       "ten": "Họp số 3 Họp team tuần"
      }
     ]
    },
    {
     "id": "chi-tieu",
     "kieu": "dong",
     "ten": "Chỉ tiêu tháng",
     "dong": [
      {
       "ten": "Số nhận",
       "so": "720/1.500",
       "chip": {
        "t": "48%",
        "xau": true
       },
       "den": "app://sale-team?period=month&ngay=2026-10-16&team=wt_mau&dept=sale"
      },
      {
       "ten": "Số đơn",
       "so": "310/550",
       "chip": {
        "t": "56%"
       },
       "den": "app://sale-team?period=month&ngay=2026-10-16&team=wt_mau&dept=sale"
      }
     ],
     "ghiChu": "Đỏ: chậm so với số ngày đã qua của tháng"
    },
    {
     "id": "nguoi",
     "kieu": "dong",
     "ten": "Từng nhân viên trong team",
     "dong": [
      {
       "ten": "NV Mẫu 41 SALE",
       "so": "4,7 tr",
       "den": "app://nhan-vien?period=yesterday&ngay=2026-10-16&id=demo-973&dept=sale",
       "phu": "4 đơn · KPI tháng 52% (51,3 tr/98,2 tr) · thiếu 46,9 tr"
      },
      {
       "ten": "NV Mẫu 47 SALE",
       "so": "3,2 tr",
       "den": "app://nhan-vien?period=yesterday&ngay=2026-10-16&id=demo-962&dept=sale",
       "phu": "2 đơn · KPI tháng 51% (35,4 tr/69,4 tr) · thiếu 34 tr"
      },
      {
       "ten": "NV Mẫu 31 SALE",
       "so": "3,2 tr",
       "den": "app://nhan-vien?period=yesterday&ngay=2026-10-16&id=demo-975&dept=sale",
       "phu": "3 đơn · KPI tháng 51% (34,9 tr/68,4 tr) · thiếu 33,5 tr"
      },
      {
       "ten": "NV Mẫu 34 SALE",
       "so": "3 tr",
       "den": "app://nhan-vien?period=yesterday&ngay=2026-10-16&id=demo-959&dept=sale",
       "phu": "3 đơn · chưa đặt KPI"
      },
      {
       "ten": "NV Mẫu 32 SALE",
       "so": "3 tr",
       "den": "app://nhan-vien?period=yesterday&ngay=2026-10-16&id=demo-961&dept=sale",
       "phu": "3 đơn · KPI tháng 51% (32,5 tr/64 tr) · thiếu 31,6 tr"
      },
      {
       "ten": "NV Mẫu 43 SALE",
       "so": "2,7 tr",
       "den": "app://nhan-vien?period=yesterday&ngay=2026-10-16&id=demo-979&dept=sale",
       "phu": "3 đơn · chưa đặt KPI"
      },
      {
       "ten": "NV Mẫu 46 SALE",
       "so": "2 tr",
       "den": "app://nhan-vien?period=yesterday&ngay=2026-10-16&id=demo-968&dept=sale",
       "phu": "3 đơn · chưa đặt KPI"
      },
      {
       "ten": "NV Mẫu 59 SALE",
       "so": "1,6 tr",
       "den": "app://nhan-vien?period=yesterday&ngay=2026-10-16&id=demo-978&dept=sale",
       "phu": "2 đơn · KPI tháng 48% (17,8 tr/37,4 tr) · thiếu 19,6 tr"
      },
      {
       "ten": "NV Mẫu 48 SALE",
       "so": "1,5 tr",
       "den": "app://nhan-vien?period=yesterday&ngay=2026-10-16&id=demo-963&dept=sale",
       "phu": "2 đơn · KPI tháng 47% (16,7 tr/35,4 tr) · thiếu 18,7 tr"
      },
      {
       "ten": "NV Mẫu 36 SALE",
       "so": "1,1 tr",
       "den": "app://nhan-vien?period=yesterday&ngay=2026-10-16&id=demo-980&dept=sale",
       "phu": "2 đơn · KPI tháng 45% (11,9 tr/26,6 tr) · thiếu 14,7 tr"
      },
      {
       "ten": "NV Mẫu 45 SALE",
       "so": "280k",
       "den": "app://nhan-vien?period=yesterday&ngay=2026-10-16&id=demo-981&dept=sale",
       "phu": "1 đơn · KPI tháng 29% (3,1 tr/10,6 tr) · thiếu 7,5 tr"
      },
      {
       "ten": "NV Mẫu 60 SALE",
       "so": "0",
       "den": "app://nhan-vien?period=yesterday&ngay=2026-10-16&id=demo-982&dept=sale",
       "phu": "0 đơn · KPI tháng 0% (0/5 tr) · thiếu 5 tr"
      }
     ],
     "hien": 10,
     "ghiChu": "Tổng team: 26,2 tr · 28 đơn · KPI tháng 288,2 tr/415 tr · thiếu 211,5 tr"
    },
    {
     "id": "tuan",
     "kieu": "dong",
     "ten": "7 ngày gần nhất",
     "dong": [
      {
       "ten": "Thứ Sáu 16/10",
       "so": "26,2 tr",
       "lech": "+21%",
       "sac": "tot",
       "phu": "so 09/10",
       "den": "app://sale-team?period=yesterday&ngay=2026-10-16&team=wt_mau&dept=sale"
      },
      {
       "ten": "Thứ Năm 15/10",
       "so": "24,9 tr",
       "lech": "+36%",
       "sac": "tot",
       "phu": "so 08/10",
       "den": "app://sale-team?period=yesterday&ngay=2026-10-15&team=wt_mau&dept=sale"
      },
      {
       "ten": "Thứ Tư 14/10",
       "so": "21,6 tr",
       "lech": "−31%",
       "sac": "xau",
       "phu": "so 07/10",
       "den": "app://sale-team?period=yesterday&ngay=2026-10-14&team=wt_mau&dept=sale"
      },
      {
       "ten": "Thứ Ba 13/10",
       "so": "18,3 tr",
       "lech": "−35%",
       "sac": "xau",
       "phu": "so 06/10",
       "den": "app://sale-team?period=yesterday&ngay=2026-10-13&team=wt_mau&dept=sale"
      },
      {
       "ten": "Thứ Hai 12/10",
       "so": "31,4 tr",
       "lech": "+26%",
       "sac": "tot",
       "phu": "so 05/10",
       "den": "app://sale-team?period=yesterday&ngay=2026-10-12&team=wt_mau&dept=sale"
      },
      {
       "ten": "Chủ nhật 11/10",
       "so": "28,2 tr",
       "lech": "+30%",
       "sac": "tot",
       "phu": "so 04/10",
       "den": "app://sale-team?period=yesterday&ngay=2026-10-11&team=wt_mau&dept=sale"
      },
      {
       "ten": "Thứ Bảy 10/10",
       "so": "24,9 tr",
       "lech": "+36%",
       "sac": "tot",
       "phu": "so 03/10",
       "den": "app://sale-team?period=yesterday&ngay=2026-10-10&team=wt_mau&dept=sale"
      }
     ],
     "hien": 3
    }
   ],
   "ghiChu": "Doanh số tính theo người có hậu tố SALE trong team · theo ngày tạo đơn",
   "nut": [
    {
     "ten": "Mở trang Sale",
     "den": "app://sale?period=yesterday&ngay=2026-10-16"
    }
   ]
  }
 },
 {
  "senderTag": "Bot Sale",
  "title": "Team mẫu: báo cáo 17h thứ Sáu 16/10",
  "intro": "Số từ 0h tới 17h",
  "rows": [
   {
    "label": "Doanh số tới 17h",
    "value": "26,2 tr (+5%)"
   },
   {
    "label": "Đơn chốt",
    "value": "28 (+2)"
   },
   {
    "label": "Tỉ lệ chốt",
    "value": "31% (−6 điểm)",
    "alert": true
   },
   {
    "label": "TB đơn",
    "value": "936k (−2%)"
   },
   {
    "label": "KPI tháng 10",
    "value": "44% (chậm 49,9 tr)"
   }
  ],
  "primaryTitle": "Mở trang Sale",
  "primaryAction": "app://sale?period=today&ngay=2026-10-16",
  "baoCao": {
   "v": 1,
   "loai": "sale",
   "ngay": "2026-10-16",
   "tieuDe": "Team mẫu: báo cáo 17h thứ Sáu 16/10",
   "phu": "Số từ 0h tới 17h",
   "muc": [
    {
     "id": "so",
     "kieu": "o",
     "ten": "Số chính",
     "o": [
      {
       "nhan": "Doanh số tới 17h",
       "so": "26,2 tr",
       "lech": "+5%",
       "sac": "tot",
       "den": "app://sale-team?period=today&ngay=2026-10-16&team=wt_mau&dept=sale",
       "phu": "so cùng giờ hôm qua · +21% so cùng giờ thứ Sáu tuần trước"
      },
      {
       "nhan": "Đơn chốt",
       "so": "28",
       "lech": "+2",
       "sac": "tot",
       "den": "app://sale-team?period=today&ngay=2026-10-16&team=wt_mau&dept=sale"
      },
      {
       "nhan": "Tỉ lệ chốt",
       "so": "31%",
       "lech": "−6 điểm",
       "sac": "xau",
       "den": "app://sale-team?period=today&ngay=2026-10-16&team=wt_mau&dept=sale",
       "phu": "28/90 số đã chốt",
       "do": true
      },
      {
       "nhan": "TB đơn",
       "so": "936k",
       "lech": "−2%",
       "sac": "xau",
       "den": "app://sale-team?period=today&ngay=2026-10-16&team=wt_mau&dept=sale"
      },
      {
       "nhan": "KPI tháng 10",
       "so": "44%",
       "lech": "chậm 49,9 tr",
       "sac": "xau",
       "phu": "288,2 tr/655 tr · cần 36,7 tr/ngày",
       "den": "app://sale-team?period=month&ngay=2026-10-16&team=wt_mau&dept=sale"
      }
     ]
    },
    {
     "id": "chu-y",
     "kieu": "chu-y",
     "ten": "Việc quá hạn: 1",
     "dong": [
      {
       "t": "NV Mẫu 32 SALE · Gọi lại khách cũ",
       "den": "app://viec?period=today&ngay=2026-10-16"
      }
     ]
    },
    {
     "id": "toi-han",
     "kieu": "dong",
     "ten": "Tới hạn hôm nay: 1",
     "dong": [
      {
       "ten": "Gửi báo giá",
       "phu": "NV Mẫu 47 SALE",
       "den": "app://viec?period=today&ngay=2026-10-16"
      }
     ]
    },
    {
     "id": "hop",
     "kieu": "dong",
     "ten": "Họp hôm nay",
     "dong": [
      {
       "ten": "Họp số 3 Họp team tuần"
      }
     ]
    },
    {
     "id": "chi-tieu",
     "kieu": "dong",
     "ten": "Chỉ tiêu tháng",
     "dong": [
      {
       "ten": "Số nhận",
       "so": "720/1.500",
       "chip": {
        "t": "48%",
        "xau": true
       },
       "den": "app://sale-team?period=month&ngay=2026-10-16&team=wt_mau&dept=sale"
      },
      {
       "ten": "Số đơn",
       "so": "310/550",
       "chip": {
        "t": "56%"
       },
       "den": "app://sale-team?period=month&ngay=2026-10-16&team=wt_mau&dept=sale"
      }
     ],
     "ghiChu": "Đỏ: chậm so với số ngày đã qua của tháng"
    },
    {
     "id": "nguoi",
     "kieu": "dong",
     "ten": "Từng nhân viên trong team",
     "dong": [
      {
       "ten": "NV Mẫu 41 SALE",
       "so": "4,7 tr",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-973&dept=sale",
       "phu": "4 đơn · KPI tháng 52% (51,3 tr/98,2 tr) · thiếu 46,9 tr"
      },
      {
       "ten": "NV Mẫu 47 SALE",
       "so": "3,2 tr",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-962&dept=sale",
       "phu": "2 đơn · KPI tháng 51% (35,4 tr/69,4 tr) · thiếu 34 tr"
      },
      {
       "ten": "NV Mẫu 31 SALE",
       "so": "3,2 tr",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-975&dept=sale",
       "phu": "3 đơn · KPI tháng 51% (34,9 tr/68,4 tr) · thiếu 33,5 tr"
      },
      {
       "ten": "NV Mẫu 34 SALE",
       "so": "3 tr",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-959&dept=sale",
       "phu": "3 đơn · chưa đặt KPI"
      },
      {
       "ten": "NV Mẫu 32 SALE",
       "so": "3 tr",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-961&dept=sale",
       "phu": "3 đơn · KPI tháng 51% (32,5 tr/64 tr) · thiếu 31,6 tr"
      },
      {
       "ten": "NV Mẫu 43 SALE",
       "so": "2,7 tr",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-979&dept=sale",
       "phu": "3 đơn · chưa đặt KPI"
      },
      {
       "ten": "NV Mẫu 46 SALE",
       "so": "2 tr",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-968&dept=sale",
       "phu": "3 đơn · chưa đặt KPI"
      },
      {
       "ten": "NV Mẫu 59 SALE",
       "so": "1,6 tr",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-978&dept=sale",
       "phu": "2 đơn · KPI tháng 48% (17,8 tr/37,4 tr) · thiếu 19,6 tr"
      },
      {
       "ten": "NV Mẫu 48 SALE",
       "so": "1,5 tr",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-963&dept=sale",
       "phu": "2 đơn · KPI tháng 47% (16,7 tr/35,4 tr) · thiếu 18,7 tr"
      },
      {
       "ten": "NV Mẫu 36 SALE",
       "so": "1,1 tr",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-980&dept=sale",
       "phu": "2 đơn · KPI tháng 45% (11,9 tr/26,6 tr) · thiếu 14,7 tr"
      },
      {
       "ten": "NV Mẫu 45 SALE",
       "so": "280k",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-981&dept=sale",
       "phu": "1 đơn · KPI tháng 29% (3,1 tr/10,6 tr) · thiếu 7,5 tr"
      },
      {
       "ten": "NV Mẫu 60 SALE",
       "so": "0",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-982&dept=sale",
       "phu": "0 đơn · KPI tháng 0% (0/5 tr) · thiếu 5 tr"
      }
     ],
     "hien": 10,
     "ghiChu": "Tổng team: 26,2 tr · 28 đơn · KPI tháng 288,2 tr/415 tr · thiếu 211,5 tr"
    },
    {
     "id": "tuan",
     "kieu": "dong",
     "ten": "7 ngày gần nhất, cùng tới 17h",
     "dong": [
      {
       "ten": "Thứ Sáu 16/10",
       "so": "26,2 tr",
       "lech": "+21%",
       "sac": "tot",
       "phu": "so 09/10",
       "den": "app://sale-team?period=today&ngay=2026-10-16&team=wt_mau&dept=sale"
      },
      {
       "ten": "Thứ Năm 15/10",
       "so": "24,9 tr",
       "lech": "+36%",
       "sac": "tot",
       "phu": "so 08/10"
      },
      {
       "ten": "Thứ Tư 14/10",
       "so": "21,6 tr",
       "lech": "−31%",
       "sac": "xau",
       "phu": "so 07/10"
      },
      {
       "ten": "Thứ Ba 13/10",
       "so": "18,3 tr",
       "lech": "−35%",
       "sac": "xau",
       "phu": "so 06/10"
      },
      {
       "ten": "Thứ Hai 12/10",
       "so": "31,4 tr",
       "lech": "+26%",
       "sac": "tot",
       "phu": "so 05/10"
      },
      {
       "ten": "Chủ nhật 11/10",
       "so": "28,2 tr",
       "lech": "+30%",
       "sac": "tot",
       "phu": "so 04/10"
      },
      {
       "ten": "Thứ Bảy 10/10",
       "so": "24,9 tr",
       "lech": "+36%",
       "sac": "tot",
       "phu": "so 03/10"
      }
     ],
     "hien": 3
    }
   ],
   "ghiChu": "Doanh số tính theo người có hậu tố SALE trong team · theo ngày tạo đơn",
   "nut": [
    {
     "ten": "Mở trang Sale",
     "den": "app://sale?period=today&ngay=2026-10-16"
    }
   ]
  }
 },
 {
  "senderTag": "Bot Sale",
  "title": "Báo cáo riêng Sale 17h thứ Sáu 16/10",
  "intro": "Số từ 0h tới 17h. Phạm vi: cả bộ phận · mọi POS",
  "rows": [
   {
    "label": "Doanh thu Sale",
    "value": "28 tr (−11 tr)"
   },
   {
    "label": "Đơn chốt",
    "value": "30"
   },
   {
    "label": "Số được chia",
    "value": "143"
   },
   {
    "label": "Tỉ lệ chốt",
    "value": "21,0% (−4,6%)",
    "alert": true
   },
   {
    "label": "KPI tháng",
    "value": "–"
   }
  ],
  "primaryTitle": "Mở trang Sale",
  "primaryAction": "app://sale?period=today&ngay=2026-10-16",
  "baoCao": {
   "v": 1,
   "loai": "sale",
   "ngay": "2026-10-16",
   "tieuDe": "Báo cáo riêng Sale 17h thứ Sáu 16/10",
   "phu": "Số từ 0h tới 17h. Phạm vi: cả bộ phận · mọi POS",
   "muc": [
    {
     "id": "so",
     "kieu": "o",
     "ten": "Số chính",
     "o": [
      {
       "nhan": "Doanh thu Sale",
       "so": "28 tr",
       "lech": "−11 tr",
       "sac": "xau",
       "den": "app://sale?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "Đơn chốt",
       "so": "30",
       "den": "app://sale?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "Số được chia",
       "so": "143",
       "phu": "đơn lên trong khoảng giờ",
       "den": "app://sale?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "Tỉ lệ chốt",
       "so": "21,0%",
       "lech": "−4,6%",
       "sac": "xau",
       "phu": "30/143 số đã chốt",
       "do": true,
       "den": "app://sale?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "KPI tháng",
       "so": "–",
       "phu": "chưa đặt KPI",
       "den": "app://sale?period=month&ngay=2026-10-16"
      }
     ]
    },
    {
     "id": "so-thang",
     "kieu": "o",
     "ten": "Hoàn, hủy từ đầu tháng",
     "o": [
      {
       "nhan": "Hoàn (tháng)",
       "so": "0,0%",
       "phu": "0/86 đơn đi · cả bộ phận Sale, từ ngày 1",
       "den": "app://don?period=month&ngay=2026-10-16&group=di-hoan&basis=confirmed&team=sale"
      },
      {
       "nhan": "Hủy (tháng)",
       "so": "2,3%",
       "phu": "2/86 đơn đi · cả bộ phận Sale, từ ngày 1",
       "den": "app://don?period=month&ngay=2026-10-16&group=di-huy&basis=confirmed&team=sale"
      }
     ]
    },
    {
     "id": "chu-y",
     "kieu": "chu-y",
     "ten": "Cần chú ý",
     "dong": [
      {
       "t": "Cần kèm: NV Mẫu 43 SALE · chốt 13% / 23 số",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-979&dept=sale"
      },
      {
       "t": "Sale MGT - THUỶ SẢN: chốt 21,9% (dưới 40%)",
       "den": "app://sale?period=today&ngay=2026-10-16&pos=thuy-san"
      },
      {
       "t": "Sale MGT - MYCOS SUIS: chốt 27,3% (dưới 40%)",
       "den": "app://sale?period=today&ngay=2026-10-16&pos=oxytetra"
      },
      {
       "t": "Sale MGT - DOXY TYLO: chốt 13,6% (dưới 40%)",
       "den": "app://sale?period=today&ngay=2026-10-16&pos=bio-nano"
      },
      {
       "t": "Sale MGT - GENTADOX: chốt 10,0% (dưới 40%)",
       "den": "app://sale?period=today&ngay=2026-10-16&pos=sieu-vo-gao"
      },
      {
       "t": "Sale NV Mẫu 43 SALE (Ngoài team): chốt 13% trên 23 số",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-979&dept=sale"
      }
     ]
    },
    {
     "id": "bang-1",
     "kieu": "dong",
     "ten": "Sale theo người",
     "dong": [
      {
       "ten": "NV Mẫu 41 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-973&dept=sale",
       "so": "5 tr",
       "chip": {
        "t": "Chốt 57%"
       },
       "phu": "Ngoài team · 4 đơn · 7 số chia"
      },
      {
       "ten": "NV Mẫu 47 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-962&dept=sale",
       "so": "3 tr",
       "chip": {
        "t": "Chốt 20%"
       },
       "phu": "Ngoài team · 2 đơn · 10 số chia"
      },
      {
       "ten": "NV Mẫu 31 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-975&dept=sale",
       "so": "3 tr",
       "chip": {
        "t": "Chốt 27%"
       },
       "phu": "Ngoài team · 3 đơn · 11 số chia"
      },
      {
       "ten": "NV Mẫu 34 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-959&dept=sale",
       "so": "3 tr",
       "chip": {
        "t": "Chốt 23%"
       },
       "phu": "Ngoài team · 3 đơn · 13 số chia"
      },
      {
       "ten": "NV Mẫu 32 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-961&dept=sale",
       "so": "3 tr",
       "chip": {
        "t": "Chốt 30%"
       },
       "phu": "Ngoài team · 3 đơn · 10 số chia"
      },
      {
       "ten": "NV Mẫu 43 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-979&dept=sale",
       "so": "3 tr",
       "chip": {
        "t": "Chốt 13%",
        "xau": true
       },
       "phu": "Ngoài team · 3 đơn · 23 số chia"
      },
      {
       "ten": "NV Mẫu 46 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-968&dept=sale",
       "so": "2 tr",
       "chip": {
        "t": "Chốt 43%"
       },
       "phu": "Ngoài team · 3 đơn · 7 số chia"
      },
      {
       "ten": "NV Mẫu 59 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-978&dept=sale",
       "so": "2 tr",
       "chip": {
        "t": "Chốt 40%"
       },
       "phu": "Ngoài team · 2 đơn · 5 số chia"
      },
      {
       "ten": "NV Mẫu 56 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-985&dept=sale",
       "so": "2 tr",
       "chip": {
        "t": "Chốt 14%"
       },
       "phu": "Ngoài team · 2 đơn · 14 số chia"
      },
      {
       "ten": "NV Mẫu 48 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-963&dept=sale",
       "so": "2 tr",
       "chip": {
        "t": "Chốt 15%"
       },
       "phu": "Ngoài team · 2 đơn · 13 số chia"
      },
      {
       "ten": "NV Mẫu 36 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-980&dept=sale",
       "so": "1 tr",
       "chip": {
        "t": "Chốt 18%"
       },
       "phu": "Ngoài team · 2 đơn · 11 số chia"
      },
      {
       "ten": "NV Mẫu 45 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-981&dept=sale",
       "so": "280k",
       "chip": {
        "t": "Chốt 9%"
       },
       "phu": "Ngoài team · 1 đơn · 11 số chia"
      },
      {
       "ten": "NV Mẫu 60 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-982&dept=sale",
       "so": "0",
       "chip": {
        "t": "Chốt 0%"
       },
       "phu": "Ngoài team · 0 đơn · 8 số chia"
      }
     ],
     "hien": 5
    },
    {
     "id": "bang-2",
     "kieu": "dong",
     "ten": "Top 5 Sale",
     "dong": [
      {
       "ten": "1. NV Mẫu 41 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-973&dept=sale",
       "so": "5 tr",
       "chip": {
        "t": "Chốt 57%"
       },
       "phu": "Ngoài team · 4 đơn · 7 số chia"
      },
      {
       "ten": "2. NV Mẫu 47 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-962&dept=sale",
       "so": "3 tr",
       "chip": {
        "t": "Chốt 20%"
       },
       "phu": "Ngoài team · 2 đơn · 10 số chia"
      },
      {
       "ten": "3. NV Mẫu 31 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-975&dept=sale",
       "so": "3 tr",
       "chip": {
        "t": "Chốt 27%"
       },
       "phu": "Ngoài team · 3 đơn · 11 số chia"
      },
      {
       "ten": "4. NV Mẫu 34 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-959&dept=sale",
       "so": "3 tr",
       "chip": {
        "t": "Chốt 23%"
       },
       "phu": "Ngoài team · 3 đơn · 13 số chia"
      },
      {
       "ten": "5. NV Mẫu 32 SALE",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-961&dept=sale",
       "so": "3 tr",
       "chip": {
        "t": "Chốt 30%"
       },
       "phu": "Ngoài team · 3 đơn · 10 số chia"
      }
     ]
    },
    {
     "id": "bang-3",
     "kieu": "dong",
     "ten": "Sale theo team",
     "dong": [
      {
       "ten": "Ngoài team",
       "den": "app://sale?period=today&ngay=2026-10-16",
       "so": "28 tr",
       "chip": {
        "t": "Chốt 21,0%",
        "xau": true
       },
       "phu": "30 đơn · 143 số chia"
      }
     ]
    },
    {
     "id": "bang-4",
     "kieu": "dong",
     "ten": "Sale theo POS",
     "dong": [
      {
       "ten": "MGT - THUỶ SẢN",
       "den": "app://sale?period=today&ngay=2026-10-16&pos=thuy-san",
       "so": "7 tr",
       "lech": "−7 tr",
       "sac": "xau",
       "chip": {
        "t": "Chốt 21,9%",
        "xau": true
       },
       "phu": "7 đơn"
      },
      {
       "ten": "MGT - MYCOS SUIS",
       "den": "app://sale?period=today&ngay=2026-10-16&pos=oxytetra",
       "so": "7 tr",
       "lech": "+5 tr",
       "sac": "tot",
       "chip": {
        "t": "Chốt 27,3%",
        "xau": true
       },
       "phu": "6 đơn"
      },
      {
       "ten": "MGT - APEX",
       "den": "app://sale?period=today&ngay=2026-10-16&pos=mgt-apex",
       "so": "5 tr",
       "lech": "+3 tr",
       "sac": "tot",
       "chip": {
        "t": "Chốt 31,3%"
       },
       "phu": "5 đơn"
      },
      {
       "ten": "MGT - DOXY TYLO",
       "den": "app://sale?period=today&ngay=2026-10-16&pos=bio-nano",
       "so": "3 tr",
       "lech": "−9 tr",
       "sac": "xau",
       "chip": {
        "t": "Chốt 13,6%",
        "xau": true
       },
       "phu": "3 đơn"
      },
      {
       "ten": "MGT - HÔ HẤP & COMBO 2",
       "den": "app://sale?period=today&ngay=2026-10-16&pos=ho-hap-combo-2",
       "so": "3 tr",
       "lech": "−120k",
       "sac": "xau",
       "chip": {
        "t": "Chốt 28,6%"
       },
       "phu": "4 đơn"
      },
      {
       "ten": "MGT - MEGAROOT",
       "den": "app://sale?period=today&ngay=2026-10-16&pos=megaroot",
       "so": "2 tr",
       "lech": "+540k",
       "sac": "tot",
       "chip": {
        "t": "Chốt 17,6%"
       },
       "phu": "3 đơn"
      },
      {
       "ten": "MGT - GENTADOX",
       "den": "app://sale?period=today&ngay=2026-10-16&pos=sieu-vo-gao",
       "so": "960k",
       "lech": "−2 tr",
       "sac": "xau",
       "chip": {
        "t": "Chốt 10,0%",
        "xau": true
       },
       "phu": "2 đơn"
      }
     ],
     "hien": 5
    }
   ],
   "ghiChu": "TL chốt Sale = đơn lên trong khoảng giờ đã chốt ÷ đơn lên (số được chia). KPI tháng: đã đạt từ ngày 1 ÷ KPI tháng (KPI đặt theo người / team, không chia theo POS). So hôm qua: cùng khoảng giờ hôm qua (báo cáo trọn ngày: trọn ngày trước). Doanh thu theo ngày tạo đơn, đã chốt là chốt.",
   "nut": [
    {
     "ten": "Mở trang Sale",
     "den": "app://sale?period=today&ngay=2026-10-16"
    }
   ]
  }
 },
 {
  "senderTag": "Bot CSKH",
  "title": "Báo cáo riêng CSKH 17h thứ Sáu 16/10",
  "intro": "Số từ 0h tới 17h. Phạm vi: cả bộ phận · mọi POS",
  "rows": [
   {
    "label": "Doanh thu CSKH",
    "value": "67 tr (+15 tr)"
   },
   {
    "label": "Đơn chốt",
    "value": "46"
   },
   {
    "label": "TB đơn",
    "value": "1.455k"
   },
   {
    "label": "KPI tháng",
    "value": "–"
   },
   {
    "label": "NV Mẫu 33 CSKH",
    "value": "14 tr"
   }
  ],
  "primaryTitle": "Mở trang CSKH",
  "primaryAction": "app://cskh?period=today&ngay=2026-10-16",
  "baoCao": {
   "v": 1,
   "loai": "cskh",
   "ngay": "2026-10-16",
   "tieuDe": "Báo cáo riêng CSKH 17h thứ Sáu 16/10",
   "phu": "Số từ 0h tới 17h. Phạm vi: cả bộ phận · mọi POS",
   "muc": [
    {
     "id": "so",
     "kieu": "o",
     "ten": "Số chính",
     "o": [
      {
       "nhan": "Doanh thu CSKH",
       "so": "67 tr",
       "lech": "+15 tr",
       "sac": "tot",
       "den": "app://cskh?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "Đơn chốt",
       "so": "46",
       "den": "app://cskh?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "TB đơn",
       "so": "1.455k",
       "phu": "doanh thu ÷ đơn",
       "den": "app://cskh?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "KPI tháng",
       "so": "–",
       "phu": "chưa đặt KPI",
       "den": "app://cskh?period=month&ngay=2026-10-16"
      }
     ]
    },
    {
     "id": "bang-1",
     "kieu": "dong",
     "ten": "CSKH theo người",
     "dong": [
      {
       "ten": "NV Mẫu 33 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-958&dept=cskh",
       "so": "14 tr",
       "phu": "Ngoài team · 8 đơn · TB 1.705k/đơn"
      },
      {
       "ten": "NV Mẫu 42 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-960&dept=cskh",
       "so": "8 tr",
       "phu": "Ngoài team · 5 đơn · TB 1.684k/đơn"
      },
      {
       "ten": "NV Mẫu 40 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-971&dept=cskh",
       "so": "8 tr",
       "phu": "Ngoài team · 3 đơn · TB 2.700k/đơn"
      },
      {
       "ten": "NV Mẫu 50 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-972&dept=cskh",
       "so": "7 tr",
       "phu": "Ngoài team · 5 đơn · TB 1.358k/đơn"
      },
      {
       "ten": "NV Mẫu 52 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-974&dept=cskh",
       "so": "6 tr",
       "phu": "Ngoài team · 5 đơn · TB 1.298k/đơn"
      },
      {
       "ten": "NV Mẫu 35 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-984&dept=cskh",
       "so": "6 tr",
       "phu": "Ngoài team · 5 đơn · TB 1.266k/đơn"
      },
      {
       "ten": "NV Mẫu 57 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-965&dept=cskh",
       "so": "5 tr",
       "phu": "Ngoài team · 4 đơn · TB 1.288k/đơn"
      },
      {
       "ten": "NV Mẫu 37 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-987&dept=cskh",
       "so": "5 tr",
       "phu": "Ngoài team · 4 đơn · TB 1.213k/đơn"
      },
      {
       "ten": "NV Mẫu 44 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-977&dept=cskh",
       "so": "4 tr",
       "phu": "Ngoài team · 3 đơn · TB 1.397k/đơn"
      },
      {
       "ten": "NV Mẫu 53 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-967&dept=cskh",
       "so": "2 tr",
       "phu": "Ngoài team · 2 đơn · TB 960k/đơn"
      },
      {
       "ten": "NV Mẫu 38 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-969&dept=cskh",
       "so": "560k",
       "phu": "Ngoài team · 1 đơn · TB 560k/đơn"
      },
      {
       "ten": "NV Mẫu 39 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-966&dept=cskh",
       "so": "490k",
       "phu": "Ngoài team · 1 đơn · TB 490k/đơn"
      }
     ],
     "hien": 5
    },
    {
     "id": "bang-2",
     "kieu": "dong",
     "ten": "Top 5 CSKH",
     "dong": [
      {
       "ten": "1. NV Mẫu 33 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-958&dept=cskh",
       "so": "14 tr",
       "phu": "Ngoài team · 8 đơn · TB 1.705k/đơn"
      },
      {
       "ten": "2. NV Mẫu 42 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-960&dept=cskh",
       "so": "8 tr",
       "phu": "Ngoài team · 5 đơn · TB 1.684k/đơn"
      },
      {
       "ten": "3. NV Mẫu 40 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-971&dept=cskh",
       "so": "8 tr",
       "phu": "Ngoài team · 3 đơn · TB 2.700k/đơn"
      },
      {
       "ten": "4. NV Mẫu 50 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-972&dept=cskh",
       "so": "7 tr",
       "phu": "Ngoài team · 5 đơn · TB 1.358k/đơn"
      },
      {
       "ten": "5. NV Mẫu 52 CSKH",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-974&dept=cskh",
       "so": "6 tr",
       "phu": "Ngoài team · 5 đơn · TB 1.298k/đơn"
      }
     ]
    },
    {
     "id": "bang-3",
     "kieu": "dong",
     "ten": "CSKH theo team",
     "dong": [
      {
       "ten": "Ngoài team",
       "den": "app://cskh?period=today&ngay=2026-10-16",
       "so": "67 tr",
       "phu": "46 đơn · TB 1.455k/đơn"
      }
     ]
    },
    {
     "id": "bang-4",
     "kieu": "dong",
     "ten": "CSKH theo POS",
     "dong": [
      {
       "ten": "MGT - THUỶ SẢN",
       "den": "app://cskh?period=today&ngay=2026-10-16&pos=thuy-san",
       "so": "26 tr",
       "lech": "+9 tr",
       "sac": "tot",
       "phu": "9 đơn · TB 2.940k/đơn"
      },
      {
       "ten": "MGT - MYCOS SUIS",
       "den": "app://cskh?period=today&ngay=2026-10-16&pos=oxytetra",
       "so": "10 tr",
       "lech": "+7 tr",
       "sac": "tot",
       "phu": "8 đơn · TB 1.274k/đơn"
      },
      {
       "ten": "MGT - DOXY TYLO",
       "den": "app://cskh?period=today&ngay=2026-10-16&pos=bio-nano",
       "so": "9 tr",
       "lech": "+670k",
       "sac": "tot",
       "phu": "6 đơn · TB 1.505k/đơn"
      },
      {
       "ten": "MGT - APEX",
       "den": "app://cskh?period=today&ngay=2026-10-16&pos=mgt-apex",
       "so": "6 tr",
       "lech": "+1 tr",
       "sac": "tot",
       "phu": "6 đơn · TB 1.077k/đơn"
      },
      {
       "ten": "MGT - GENTADOX",
       "den": "app://cskh?period=today&ngay=2026-10-16&pos=sieu-vo-gao",
       "so": "6 tr",
       "lech": "−370k",
       "sac": "xau",
       "phu": "8 đơn · TB 790k/đơn"
      },
      {
       "ten": "MGT - HÔ HẤP & COMBO 2",
       "den": "app://cskh?period=today&ngay=2026-10-16&pos=ho-hap-combo-2",
       "so": "5 tr",
       "lech": "−30k",
       "sac": "xau",
       "phu": "5 đơn · TB 956k/đơn"
      },
      {
       "ten": "MGT - MEGAROOT",
       "den": "app://cskh?period=today&ngay=2026-10-16&pos=megaroot",
       "so": "4 tr",
       "lech": "−3 tr",
       "sac": "xau",
       "phu": "4 đơn · TB 923k/đơn"
      }
     ],
     "hien": 5
    }
   ],
   "ghiChu": "KPI tháng: đã đạt từ ngày 1 ÷ KPI tháng (KPI đặt theo người / team, không chia theo POS). So hôm qua: cùng khoảng giờ hôm qua (báo cáo trọn ngày: trọn ngày trước). Doanh thu theo ngày tạo đơn, đã chốt là chốt.",
   "nut": [
    {
     "ten": "Mở trang CSKH",
     "den": "app://cskh?period=today&ngay=2026-10-16"
    }
   ]
  }
 },
 {
  "senderTag": "Bot Marketing",
  "title": "Báo cáo riêng Marketing 17h thứ Sáu 16/10",
  "intro": "Số từ 0h tới 17h. Phạm vi: cả bộ phận · mọi POS",
  "rows": [
   {
    "label": "DT New",
    "value": "15 tr (−7 tr)"
   },
   {
    "label": "Số new",
    "value": "108"
   },
   {
    "label": "TL chốt MKT",
    "value": "24,1%",
    "alert": true
   },
   {
    "label": "Chi phí QC",
    "value": "–"
   },
   {
    "label": "% chi phí / DT New",
    "value": "–"
   }
  ],
  "primaryTitle": "Mở trang Marketing",
  "primaryAction": "app://mkt?period=today&ngay=2026-10-16",
  "baoCao": {
   "v": 1,
   "loai": "mkt",
   "ngay": "2026-10-16",
   "tieuDe": "Báo cáo riêng Marketing 17h thứ Sáu 16/10",
   "phu": "Số từ 0h tới 17h. Phạm vi: cả bộ phận · mọi POS",
   "muc": [
    {
     "id": "so",
     "kieu": "o",
     "ten": "Số chính",
     "o": [
      {
       "nhan": "DT New",
       "so": "15 tr",
       "lech": "−7 tr",
       "sac": "xau",
       "den": "app://mkt?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "Số new",
       "so": "108",
       "den": "app://mkt?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "TL chốt MKT",
       "so": "24,1%",
       "phu": "26 đơn New / 108 số",
       "do": true,
       "den": "app://mkt?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "Chi phí QC",
       "so": "–",
       "phu": "chưa có chi phí",
       "den": "app://mkt?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "% chi phí / DT New",
       "so": "–",
       "phu": "chi phí QC ÷ DT New",
       "den": "app://mkt?period=today&ngay=2026-10-16"
      }
     ]
    },
    {
     "id": "chu-y",
     "kieu": "chu-y",
     "ten": "Cần chú ý",
     "dong": [
      {
       "t": "Cần kèm MKT: NV Mẫu 58 MKT · chốt 22% / 23 số new",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-964&dept=mkt"
      }
     ]
    },
    {
     "id": "bang-1",
     "kieu": "dong",
     "ten": "Marketing theo team",
     "dong": [
      {
       "ten": "Team MKT 1",
       "den": "app://mkt?period=today&ngay=2026-10-16",
       "so": "15 tr",
       "lech": "−7 tr",
       "sac": "xau",
       "chip": {
        "t": "Chốt 24,1%",
        "xau": true
       },
       "phu": "108 số new"
      },
      {
       "ten": "Team MKT 2",
       "den": "app://mkt?period=today&ngay=2026-10-16",
       "so": "0",
       "phu": "0 số new"
      }
     ]
    },
    {
     "id": "bang-2",
     "kieu": "dong",
     "ten": "Top 5 marketing",
     "dong": [
      {
       "ten": "1. NV Mẫu 54 MKT",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-983&dept=mkt",
       "so": "5 tr",
       "chip": {
        "t": "Chốt 26%",
        "xau": true
       },
       "phu": "Team MKT 1 · 23 số new"
      },
      {
       "ten": "2. NV Mẫu 51 MKT",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-976&dept=mkt",
       "so": "4 tr",
       "chip": {
        "t": "Chốt 25%",
        "xau": true
       },
       "phu": "Team MKT 1 · 32 số new"
      },
      {
       "ten": "3. NV Mẫu 58 MKT",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-964&dept=mkt",
       "so": "4 tr",
       "chip": {
        "t": "Chốt 22%",
        "xau": true
       },
       "phu": "Team MKT 1 · 23 số new"
      },
      {
       "ten": "4. NV Mẫu 49 MKT",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-986&dept=mkt",
       "so": "2 tr",
       "chip": {
        "t": "Chốt 23%",
        "xau": true
       },
       "phu": "Team MKT 1 · 30 số new"
      },
      {
       "ten": "5. NV Mẫu 55 MTK",
       "den": "app://nhan-vien?period=today&ngay=2026-10-16&id=demo-970&dept=mkt",
       "so": "0",
       "phu": "Team MKT 2 · 0 số new"
      }
     ]
    }
   ],
   "ghiChu": "Marketing: số new = SĐT mới chia cho Sale; TL chốt = đơn New chốt ÷ số new. Cộng số new các team có thể lớn hơn tổng (một SĐT về từ nhiều team). So hôm qua: cùng khoảng giờ hôm qua (báo cáo trọn ngày: trọn ngày trước). Doanh thu theo ngày tạo đơn, đã chốt là chốt.",
   "nut": [
    {
     "ten": "Mở trang Marketing",
     "den": "app://mkt?period=today&ngay=2026-10-16"
    }
   ]
  }
 },
 {
  "senderTag": "Bot Vận đơn",
  "title": "Báo cáo riêng Vận đơn 17h thứ Sáu 16/10",
  "intro": "Số từ 0h tới 17h. Phạm vi: mọi dự án",
  "rows": [
   {
    "label": "Đơn chuyển đi",
    "value": "76"
   },
   {
    "label": "Doanh số chuyển đi",
    "value": "89 tr"
   },
   {
    "label": "Viettel Post",
    "value": "32 đơn"
   },
   {
    "label": "Shopee Express",
    "value": "26 đơn"
   },
   {
    "label": "J&T",
    "value": "14 đơn"
   }
  ],
  "primaryTitle": "Mở trang Vận đơn",
  "primaryAction": "app://van-don?period=today&ngay=2026-10-16",
  "baoCao": {
   "v": 1,
   "loai": "vandon",
   "ngay": "2026-10-16",
   "tieuDe": "Báo cáo riêng Vận đơn 17h thứ Sáu 16/10",
   "phu": "Số từ 0h tới 17h. Phạm vi: mọi dự án",
   "muc": [
    {
     "id": "so",
     "kieu": "o",
     "ten": "Số chính",
     "o": [
      {
       "nhan": "Đơn chuyển đi",
       "so": "76",
       "phu": "số từ 0h tới 17h · mọi dự án",
       "den": "app://van-don?period=today&ngay=2026-10-16"
      },
      {
       "nhan": "Doanh số chuyển đi",
       "so": "89 tr",
       "phu": "số từ 0h tới 17h · mọi dự án",
       "den": "app://van-don?period=today&ngay=2026-10-16"
      }
     ]
    },
    {
     "id": "bang-1",
     "kieu": "dong",
     "ten": "Theo hãng vận chuyển",
     "dong": [
      {
       "ten": "Viettel Post",
       "den": "app://hang?period=today&ngay=2026-10-16&ma=VTP",
       "so": "32 đơn",
       "phu": "Doanh số 36 tr"
      },
      {
       "ten": "Shopee Express",
       "den": "app://hang?period=today&ngay=2026-10-16&ma=SPX",
       "so": "26 đơn",
       "phu": "Doanh số 36 tr"
      },
      {
       "ten": "J&T",
       "den": "app://hang?period=today&ngay=2026-10-16&ma=J%26T",
       "so": "14 đơn",
       "phu": "Doanh số 14 tr"
      },
      {
       "ten": "GHN",
       "den": "app://hang?period=today&ngay=2026-10-16&ma=GHN",
       "so": "4 đơn",
       "phu": "Doanh số 3 tr"
      }
     ]
    },
    {
     "id": "bang-2",
     "kieu": "dong",
     "ten": "Đơn xuất đi theo dự án · từ ngày 1",
     "dong": [
      {
       "ten": "MGT - THUỶ SẢN",
       "den": "app://van-don?period=month&ngay=2026-10-16&pos=thuy-san",
       "so": "22 đơn",
       "phu": "Sale 12 · CSKH 10 · Doanh số 33 tr"
      },
      {
       "ten": "MGT - GENTADOX",
       "den": "app://van-don?period=month&ngay=2026-10-16&pos=sieu-vo-gao",
       "so": "15 đơn",
       "phu": "Sale 7 · CSKH 8 · Doanh số 10 tr"
      },
      {
       "ten": "MGT - DOXY TYLO",
       "den": "app://van-don?period=month&ngay=2026-10-16&pos=bio-nano",
       "so": "13 đơn",
       "phu": "Sale 5 · CSKH 8 · Doanh số 24 tr"
      },
      {
       "ten": "MGT - HÔ HẤP & COMBO 2",
       "den": "app://van-don?period=month&ngay=2026-10-16&pos=ho-hap-combo-2",
       "so": "9 đơn",
       "phu": "Sale 4 · CSKH 5 · Doanh số 7 tr"
      },
      {
       "ten": "MGT - MYCOS SUIS",
       "den": "app://van-don?period=month&ngay=2026-10-16&pos=oxytetra",
       "so": "8 đơn",
       "phu": "Sale 4 · CSKH 4 · Doanh số 6 tr"
      },
      {
       "ten": "MGT - MEGAROOT",
       "den": "app://van-don?period=month&ngay=2026-10-16&pos=megaroot",
       "so": "7 đơn",
       "phu": "Sale 3 · CSKH 4 · Doanh số 6 tr"
      },
      {
       "ten": "MGT - APEX",
       "den": "app://van-don?period=month&ngay=2026-10-16&pos=mgt-apex",
       "so": "4 đơn",
       "phu": "Sale 2 · CSKH 2 · Doanh số 4 tr"
      }
     ],
     "hien": 5
    }
   ],
   "ghiChu": "Đơn chuyển đi, Doanh số chuyển đi: đơn giao cho hãng vận chuyển (theo ngày chuyển đi), số riêng của Vận đơn, không cộng vào doanh thu.",
   "nut": [
    {
     "ten": "Mở trang Vận đơn",
     "den": "app://van-don?period=today&ngay=2026-10-16"
    }
   ]
  }
 }
]
"""#
}
#endif

#if DEBUG
import SwiftUI

/// Kiểm thử vẽ (chỉ bản Debug): MEGATECH_CARD_DUMP=<thư mục> vẽ đủ 11 thẻ mẫu ra ảnh PNG, cỡ chữ thường và cỡ chữ lớn nhất,
/// rộng như iPhone Air, rồi thoát. Dùng để xem tận mắt cả 11 thẻ mà không phải cuộn từng phòng.
enum BaoCaoCardDump {
    @MainActor static func runAndExit(_ dir: String) {
        let cards = DemoReportBots.cards() + DemoReportBots.teamCards()
        var lines: [String] = []
        for (i, c) in cards.enumerated() {
            guard let r = c.baoCao else { lines.append("\(i) KHONG_CO_BAOCAO"); continue }
            for (tag, size) in [("thuong", DynamicTypeSize.large), ("lon", DynamicTypeSize.accessibility5)] {
                let v = BaoCaoCardView(card: c, report: r, messageId: "dump-\(i)", timeText: "17:00", onOpen: { _, _ in })
                    .environment(\.dynamicTypeSize, size)
                    .frame(width: 402 - 32)
                    .padding(16)
                    .background(Color(white: 0.93))
                let ren = ImageRenderer(content: v)
                ren.scale = size.isAccessibilitySize ? 1 : 2
                let name = String(format: "%02d-%@-%@.png", i + 1, r.loai, tag)
                if let png = ren.uiImage?.pngData() {
                    try? png.write(to: URL(fileURLWithPath: dir).appendingPathComponent(name))
                    lines.append("\(name) \(Int(ren.uiImage?.size.height ?? 0))")
                } else {
                    lines.append("\(name) LOI_VE")
                }
            }
        }
        print("CARD_DUMP " + lines.joined(separator: " | "))
        print("CARD_DUMP DONE \(cards.count)")
        exit(0)
    }
}
#endif
