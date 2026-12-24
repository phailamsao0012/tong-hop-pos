import SwiftUI

#if DEBUG
// Bản 23 (G): thẻ mẫu kiểu B (sale, tong, cu và 5 thẻ that… tên ảo dài như thật), chép nguyên docs/plans/2026-12-23-nut-icon-app/mau-the-b.json (số ảo, tên ảo).
// `sale`, `tong` là khuôn mới (có tt, kpi, cot, c, nhom, tab); `cu` là khuôn cũ, không có trường mới nào.
enum BaoCaoDemo {
    static func the(_ khoa: String) -> BaoCao? {
        // "hon": thẻ sale đã bị web bỏ cot và c ở mục nguoi (thẻ quá cỡ), để xem một thẻ vừa bảng cột vừa bảng khuôn cũ.
        if khoa == "hon" {
            guard var o = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any],
                  var s = o["sale"] as? [String: Any], var muc = s["muc"] as? [[String: Any]],
                  let i = muc.firstIndex(where: { $0["id"] as? String == "nguoi" }) else { return nil }
            muc[i]["cot"] = nil
            muc[i]["dong"] = (muc[i]["dong"] as? [[String: Any]])?.map { var d = $0; d["c"] = nil; return d }
            s["muc"] = muc; o["sale"] = s
            return (try? JSONSerialization.data(withJSONObject: s)).flatMap { try? JSONDecoder().decode(BaoCao.self, from: $0) }
        }
        // "haiO": thẻ tự chọn Sale khuôn cũ có hai mục `o` (5 ô + 2 ô Hoàn, Hủy), tiêu đề và dòng phụ dài.
        if khoa == "haiO" {
            guard let o = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any],
                  var s = o["cu"] as? [String: Any], var muc = s["muc"] as? [[String: Any]],
                  let i = muc.firstIndex(where: { $0["kieu"] as? String == "o" }),
                  var cac = muc[i]["o"] as? [[String: Any]], cac.count == 5 else { return nil }
            let thang = Array(cac[3...4])
            cac = Array(cac[0...2]) + [["nhan": "Số chia", "so": "200", "phu": "số mới chia trong ngày"],
                                       ["nhan": "Đơn lên", "so": "84", "phu": "đơn vào Chờ xác nhận"]]
            muc[i]["o"] = cac
            muc.insert(["id": "so-thang", "kieu": "o", "ten": "Tháng này", "o": thang], at: i + 1)
            s["muc"] = muc
            s["tieuDe"] = "Báo cáo Sale tự chọn 15h thứ Tư 23/12 cho Ban giám đốc"
            s["phu"] = "Số từ 0h tới 15h. Phạm vi: Team Sale Hà Nội 1, Team Sale Miền Nam · POS Gentadox, Apex, Thuỷ sản, Doxy Tylo, Megaroot, Mycos Suis, Hô hấp 2"
            return (try? JSONSerialization.data(withJSONObject: s)).flatMap { try? JSONDecoder().decode(BaoCao.self, from: $0) }
        }
        guard let d = json.data(using: .utf8),
              let all = try? JSONDecoder().decode([String: Lenient<BaoCao>].self, from: d) else { return nil }
        return all[khoa]?.value
    }
    static func card(_ khoa: String) -> ZbsCardData? {
        guard let b = the(khoa) else { return nil }
        let ten = ["tong": "Bot Tổng quan", "sale": "Bot Sale", "cskh": "Bot CSKH", "mkt": "Bot Marketing", "vandon": "Bot Vận đơn"][b.loai] ?? "Bot"
        return ZbsCardData(senderTag: ten, title: b.tieuDe, intro: b.phu ?? "", rows: [],
                           primaryTitle: b.nut?.first?.ten ?? "", primaryAction: b.nut?.first?.den ?? "", baoCao: b)
    }

    static let json = #"""
{
 "sale": {
  "v": 1,
  "loai": "sale",
  "ngay": "2026-12-23",
  "tieuDe": "Báo cáo Sale 15h thứ Tư 23/12",
  "phu": "Số từ 0h tới 15h, so cùng giờ hôm qua",
  "muc": [
   {
    "id": "so",
    "kieu": "o",
    "ten": "Số chính",
    "o": [
     {
      "nhan": "Doanh thu Sale",
      "so": "128 tr",
      "lech": "+12 tr",
      "sac": "tot",
      "tt": "tot",
      "phu": "KPI tháng 58% · 890 tr/1,53 tỷ",
      "kpi": {
       "dat": 58.2,
       "can": 74.2,
       "cham": true,
       "t": "890 tr/1,53 tỷ"
      },
      "den": "app://sale?period=today&ngay=2026-12-23"
     },
     {
      "nhan": "Tỉ lệ chốt",
      "so": "38,5%",
      "lech": "−2,1%",
      "sac": "xau",
      "phu": "77/200 số đã chốt",
      "do": true,
      "tt": "xau",
      "ly": "dưới 40%",
      "den": "app://sale?period=today&ngay=2026-12-23"
     },
     {
      "nhan": "Đơn đi (tháng)",
      "so": "1.240",
      "phu": "từ ngày 1 tới giờ này",
      "den": "app://don?period=month&ngay=2026-12-23&group=di&basis=confirmed&team=sale"
     },
     {
      "nhan": "Hoàn (tháng)",
      "so": "62",
      "phu": "5,0% đơn đi của Sale",
      "den": "app://don?period=month&ngay=2026-12-23&group=di-hoan&basis=confirmed&team=sale"
     },
     {
      "nhan": "Hủy (tháng)",
      "so": "68",
      "phu": "5,5% đơn đi của Sale",
      "do": true,
      "tt": "xau",
      "ly": "từ 5% là đỏ",
      "den": "app://don?period=month&ngay=2026-12-23&group=di-huy&basis=confirmed&team=sale"
     }
    ]
   },
   {
    "id": "chu-y",
    "kieu": "chu-y",
    "ten": "Cần kèm",
    "dong": [
     {
      "t": "Nhân viên D (Team 2): chốt 25% trên 24 số",
      "ten": "Nhân viên D",
      "nhom": "Team 2",
      "so": "25% / 24 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-d&dept=sale"
     },
     {
      "t": "Nhân viên G (Team 3): chốt 31% trên 26 số",
      "ten": "Nhân viên G",
      "nhom": "Team 3",
      "so": "31% / 26 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-g&dept=sale"
     },
     {
      "t": "Nhân viên H (Team 2): chốt 35% trên 20 số",
      "ten": "Nhân viên H",
      "nhom": "Team 2",
      "so": "35% / 20 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-h&dept=sale"
     },
     {
      "t": "Nhân viên E (Team 1): chốt 37% trên 27 số",
      "ten": "Nhân viên E",
      "nhom": "Team 1",
      "so": "37% / 27 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-e&dept=sale"
     }
    ]
   },
   {
    "id": "pos",
    "kieu": "dong",
    "ten": "Sale theo POS",
    "tab": "POS",
    "cot": [
     "POS",
     "Doanh thu",
     "So hôm qua",
     "Đơn",
     "Số chia",
     "Chốt"
    ],
    "dong": [
     {
      "ten": "POS A",
      "so": "52 tr",
      "lech": "+8 tr",
      "sac": "tot",
      "phu": "31 đơn · 68 số chia",
      "chip": {
       "t": "Chốt 45,6%"
      },
      "tt": "tot",
      "c": [
       {
        "t": "52 tr"
       },
       {
        "t": "+8 tr",
        "sac": "tot"
       },
       {
        "t": "31"
       },
       {
        "t": "68"
       },
       {
        "t": "45,6%"
       }
      ],
      "den": "app://sale?period=today&ngay=2026-12-23&pos=pos-a"
     },
     {
      "ten": "POS B",
      "so": "41 tr",
      "lech": "−3 tr",
      "sac": "xau",
      "phu": "24 đơn · 80 số chia",
      "chip": {
       "t": "Chốt 30,0%",
       "xau": true
      },
      "tt": "xau",
      "c": [
       {
        "t": "41 tr"
       },
       {
        "t": "−3 tr",
        "sac": "theo-doi"
       },
       {
        "t": "24"
       },
       {
        "t": "80"
       },
       {
        "t": "30,0%",
        "nen": true
       }
      ],
      "den": "app://sale?period=today&ngay=2026-12-23&pos=pos-b"
     },
     {
      "ten": "POS C",
      "so": "35 tr",
      "lech": "−4 tr",
      "sac": "xau",
      "phu": "22 đơn · 52 số chia",
      "chip": {
       "t": "Chốt 42,3%"
      },
      "tt": "theo-doi",
      "c": [
       {
        "t": "35 tr"
       },
       {
        "t": "−4 tr",
        "sac": "theo-doi"
       },
       {
        "t": "22"
       },
       {
        "t": "52"
       },
       {
        "t": "42,3%"
       }
      ],
      "den": "app://sale?period=today&ngay=2026-12-23&pos=pos-c"
     }
    ]
   },
   {
    "id": "team",
    "kieu": "dong",
    "ten": "Sale theo team",
    "tab": "Team",
    "cot": [
     "Team",
     "Doanh thu",
     "Đơn",
     "Số chia",
     "Chốt",
     "KPI"
    ],
    "dong": [
     {
      "ten": "Team 1",
      "so": "61 tr",
      "phu": "37 đơn · 80 số chia · KPI tháng 71%",
      "chip": {
       "t": "Chốt 46,3%"
      },
      "c": [
       {
        "t": "61 tr"
       },
       {
        "t": "37"
       },
       {
        "t": "80"
       },
       {
        "t": "46,3%"
       },
       {
        "t": "71%"
       }
      ],
      "den": "app://sale-team?period=today&ngay=2026-12-23&team=team-1&dept=sale"
     },
     {
      "ten": "Team 2",
      "so": "39 tr",
      "phu": "24 đơn · 66 số chia · KPI tháng 52%",
      "chip": {
       "t": "Chốt 36,4%",
       "xau": true
      },
      "tt": "xau",
      "c": [
       {
        "t": "39 tr"
       },
       {
        "t": "24"
       },
       {
        "t": "66"
       },
       {
        "t": "36,4%",
        "nen": true
       },
       {
        "t": "52%"
       }
      ],
      "den": "app://sale-team?period=today&ngay=2026-12-23&team=team-2&dept=sale"
     },
     {
      "ten": "Team 3",
      "so": "28 tr",
      "phu": "16 đơn · 54 số chia · KPI tháng 49%",
      "chip": {
       "t": "Chốt 29,6%",
       "xau": true
      },
      "tt": "xau",
      "c": [
       {
        "t": "28 tr"
       },
       {
        "t": "16"
       },
       {
        "t": "54"
       },
       {
        "t": "29,6%",
        "nen": true
       },
       {
        "t": "49%"
       }
      ],
      "den": "app://sale-team?period=today&ngay=2026-12-23&team=team-3&dept=sale"
     }
    ]
   },
   {
    "id": "nguoi",
    "kieu": "dong",
    "ten": "Từng nhân viên Sale",
    "tab": "Nhân viên",
    "hien": 5,
    "cot": [
     "Nhân viên",
     "Doanh thu",
     "Đơn",
     "Số chia",
     "Chốt"
    ],
    "dong": [
     {
      "ten": "Nhân viên A",
      "nhom": "Team 1",
      "so": "24 tr",
      "phu": "Team 1 · 14 đơn · 26 số chia",
      "chip": {
       "t": "Chốt 53,8%"
      },
      "c": [
       {
        "t": "24 tr"
       },
       {
        "t": "14"
       },
       {
        "t": "26"
       },
       {
        "t": "53,8%"
       }
      ],
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-a&dept=sale"
     },
     {
      "ten": "Nhân viên B",
      "nhom": "Team 1",
      "so": "21 tr",
      "phu": "Team 1 · 13 đơn · 27 số chia",
      "chip": {
       "t": "Chốt 48,1%"
      },
      "c": [
       {
        "t": "21 tr"
       },
       {
        "t": "13"
       },
       {
        "t": "27"
       },
       {
        "t": "48,1%"
       }
      ],
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-b&dept=sale"
     },
     {
      "ten": "Nhân viên C",
      "nhom": "Team 2",
      "so": "18 tr",
      "phu": "Team 2 · 11 đơn · 22 số chia",
      "chip": {
       "t": "Chốt 50,0%"
      },
      "c": [
       {
        "t": "18 tr"
       },
       {
        "t": "11"
       },
       {
        "t": "22"
       },
       {
        "t": "50,0%"
       }
      ],
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-c&dept=sale"
     },
     {
      "ten": "Nhân viên E",
      "nhom": "Team 1",
      "so": "16 tr",
      "phu": "Team 1 · 10 đơn · 27 số chia",
      "chip": {
       "t": "Chốt 37,0%",
       "xau": true
      },
      "tt": "xau",
      "c": [
       {
        "t": "16 tr"
       },
       {
        "t": "10"
       },
       {
        "t": "27"
       },
       {
        "t": "37,0%",
        "nen": true
       }
      ],
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-e&dept=sale"
     },
     {
      "ten": "Nhân viên F",
      "nhom": "Team 3",
      "so": "14 tr",
      "phu": "Team 3 · 8 đơn · 20 số chia",
      "chip": {
       "t": "Chốt 40,0%"
      },
      "c": [
       {
        "t": "14 tr"
       },
       {
        "t": "8"
       },
       {
        "t": "20"
       },
       {
        "t": "40,0%"
       }
      ],
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-f&dept=sale"
     },
     {
      "ten": "Nhân viên D",
      "nhom": "Team 2",
      "so": "12 tr",
      "phu": "Team 2 · 6 đơn · 24 số chia",
      "chip": {
       "t": "Chốt 25,0%",
       "xau": true
      },
      "tt": "xau",
      "c": [
       {
        "t": "12 tr"
       },
       {
        "t": "6"
       },
       {
        "t": "24"
       },
       {
        "t": "25,0%",
        "nen": true
       }
      ],
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-d&dept=sale"
     },
     {
      "ten": "Nhân viên G",
      "nhom": "Team 3",
      "so": "11 tr",
      "phu": "Team 3 · 8 đơn · 26 số chia",
      "chip": {
       "t": "Chốt 30,8%",
       "xau": true
      },
      "tt": "xau",
      "c": [
       {
        "t": "11 tr"
       },
       {
        "t": "8"
       },
       {
        "t": "26"
       },
       {
        "t": "30,8%",
        "nen": true
       }
      ],
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-g&dept=sale"
     },
     {
      "ten": "Nhân viên H",
      "nhom": "Team 2",
      "so": "9 tr",
      "phu": "Team 2 · 7 đơn · 20 số chia",
      "chip": {
       "t": "Chốt 35,0%",
       "xau": true
      },
      "tt": "xau",
      "c": [
       {
        "t": "9 tr"
       },
       {
        "t": "7"
       },
       {
        "t": "20"
       },
       {
        "t": "35,0%",
        "nen": true
       }
      ],
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-h&dept=sale"
     },
     {
      "ten": "Nhân viên I",
      "nhom": "Team 3",
      "so": "3 tr",
      "phu": "Team 3 · 0 đơn · 8 số chia",
      "chip": {
       "t": "Chốt 0,0%"
      },
      "c": [
       {
        "t": "3 tr"
       },
       {
        "t": "0"
       },
       {
        "t": "8"
       },
       {
        "t": "0,0%"
       }
      ],
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-i&dept=sale"
     }
    ]
   }
  ],
  "ghiChu": "Tỉ lệ chốt: đơn lên trong khoảng giờ đã chốt ÷ đơn lên (số chia). Đỏ: chốt dưới 40% (từ 20 số).",
  "nut": [
   {
    "ten": "Mở trang Sale",
    "den": "app://sale?period=today&ngay=2026-12-23"
   }
  ]
 },
 "tong": {
  "v": 1,
  "loai": "tong",
  "ngay": "2026-12-23",
  "tieuDe": "Báo cáo Tổng quan 15h thứ Tư 23/12",
  "phu": "Số từ 0h tới 15h, so cùng giờ hôm qua",
  "muc": [
   {
    "id": "so",
    "kieu": "o",
    "ten": "Số chính",
    "o": [
     {
      "nhan": "Doanh thu công ty",
      "so": "286 tr",
      "lech": "+21 tr",
      "sac": "tot",
      "tt": "tot",
      "phu": "171 đơn chốt",
      "den": "app://tong-quan?period=today&ngay=2026-12-23"
     },
     {
      "nhan": "Sale",
      "so": "128 tr",
      "lech": "+12 tr",
      "sac": "tot",
      "tt": "tot",
      "phu": "KPI tháng 58% · 890 tr/1,53 tỷ",
      "kpi": {
       "dat": 58.2,
       "can": 74.2,
       "cham": true,
       "t": "890 tr/1,53 tỷ"
      },
      "den": "app://sale?period=today&ngay=2026-12-23"
     },
     {
      "nhan": "CSKH",
      "so": "121 tr",
      "lech": "−6 tr",
      "sac": "xau",
      "tt": "theo-doi",
      "phu": "KPI tháng 77% · 1,02 tỷ/1,32 tỷ",
      "kpi": {
       "dat": 77.3,
       "can": 74.2,
       "t": "1,02 tỷ/1,32 tỷ"
      },
      "den": "app://cskh?period=today&ngay=2026-12-23"
     },
     {
      "nhan": "MKT (DT New)",
      "so": "96 tr",
      "lech": "+9 tr",
      "sac": "tot",
      "tt": "tot",
      "phu": "KPI tháng 63% · 756 tr/1,2 tỷ",
      "kpi": {
       "dat": 63,
       "can": 74.2,
       "cham": true,
       "t": "756 tr/1,2 tỷ"
      },
      "den": "app://mkt?period=today&ngay=2026-12-23"
     }
    ]
   },
   {
    "id": "chu-y",
    "kieu": "chu-y",
    "ten": "Cần chú ý",
    "dong": [
     {
      "t": "Sale POS B: tỉ lệ chốt 30,0% (dưới 40%)",
      "ten": "Sale · POS B",
      "so": "chốt 30,0%",
      "den": "app://sale?period=today&ngay=2026-12-23&pos=pos-b"
     },
     {
      "t": "Sale Nhân viên D (Team 2): chốt 25% trên 24 số",
      "ten": "Sale · Nhân viên D",
      "nhom": "Team 2",
      "so": "chốt 25% / 24 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-d&dept=sale"
     },
     {
      "t": "Sale Nhân viên G (Team 3): chốt 31% trên 26 số",
      "ten": "Sale · Nhân viên G",
      "nhom": "Team 3",
      "so": "chốt 31% / 26 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-g&dept=sale"
     },
     {
      "t": "Sale Nhân viên H (Team 2): chốt 35% trên 20 số",
      "ten": "Sale · Nhân viên H",
      "nhom": "Team 2",
      "so": "chốt 35% / 20 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-h&dept=sale"
     },
     {
      "t": "Sale: tỉ lệ hủy 5,5% trên đơn đi (từ 5% là đỏ)",
      "ten": "Sale · tỉ lệ hủy",
      "so": "5,5%",
      "den": "app://don?period=month&ngay=2026-12-23&group=di-huy&basis=confirmed&team=sale"
     },
     {
      "t": "POS C: doanh thu giảm 24% so cùng giờ hôm qua",
      "ten": "POS C · doanh thu",
      "so": "▼ 24%",
      "den": "app://tong-quan?period=today&ngay=2026-12-23&pos=pos-c"
     }
    ]
   },
   {
    "id": "pos",
    "kieu": "dong",
    "ten": "Doanh thu theo POS",
    "tab": "POS",
    "cot": [
     "POS",
     "Doanh thu",
     "So hôm qua",
     "Đơn",
     "TB đơn"
    ],
    "dong": [
     {
      "ten": "POS A",
      "so": "121 tr",
      "lech": "+28 tr",
      "sac": "tot",
      "phu": "70 đơn · TB 1.729k/đơn",
      "tt": "tot",
      "c": [
       {
        "t": "121 tr"
       },
       {
        "t": "+28 tr",
        "sac": "tot"
       },
       {
        "t": "70"
       },
       {
        "t": "1.729k"
       }
      ],
      "den": "app://tong-quan?period=today&ngay=2026-12-23&pos=pos-a"
     },
     {
      "ten": "POS B",
      "so": "93 tr",
      "lech": "+16 tr",
      "sac": "tot",
      "phu": "58 đơn · TB 1.603k/đơn",
      "tt": "tot",
      "c": [
       {
        "t": "93 tr"
       },
       {
        "t": "+16 tr",
        "sac": "tot"
       },
       {
        "t": "58"
       },
       {
        "t": "1.603k"
       }
      ],
      "den": "app://tong-quan?period=today&ngay=2026-12-23&pos=pos-b"
     },
     {
      "ten": "POS C",
      "so": "72 tr",
      "lech": "−23 tr",
      "sac": "xau",
      "phu": "43 đơn · TB 1.674k/đơn",
      "tt": "xau",
      "c": [
       {
        "t": "72 tr"
       },
       {
        "t": "−23 tr",
        "sac": "xau"
       },
       {
        "t": "43"
       },
       {
        "t": "1.674k"
       }
      ],
      "den": "app://tong-quan?period=today&ngay=2026-12-23&pos=pos-c"
     }
    ]
   }
  ],
  "ghiChu": "Doanh thu công ty = cộng các POS, theo ngày tạo đơn. KPI tháng: đã đạt từ đầu tháng ÷ KPI tháng.",
  "nut": [
   {
    "ten": "Mở Tổng quan",
    "den": "app://tong-quan?period=today&ngay=2026-12-23"
   },
   {
    "ten": "Mở trang Sale",
    "den": "app://sale?period=today&ngay=2026-12-23"
   }
  ]
 },
 "cu": {
  "v": 1,
  "loai": "sale",
  "ngay": "2026-12-23",
  "tieuDe": "Báo cáo Sale 15h thứ Tư 23/12",
  "phu": "Số từ 0h tới 15h, so cùng giờ hôm qua",
  "muc": [
   {
    "id": "so",
    "kieu": "o",
    "ten": "Số chính",
    "o": [
     {
      "nhan": "Doanh thu Sale",
      "so": "128 tr",
      "lech": "+12 tr",
      "sac": "tot",
      "phu": "KPI tháng 58% · 890 tr/1,53 tỷ",
      "den": "app://sale?period=today&ngay=2026-12-23"
     },
     {
      "nhan": "Tỉ lệ chốt",
      "so": "38,5%",
      "lech": "−2,1%",
      "sac": "xau",
      "phu": "77/200 số đã chốt",
      "do": true,
      "den": "app://sale?period=today&ngay=2026-12-23"
     },
     {
      "nhan": "Đơn đi (tháng)",
      "so": "1.240",
      "phu": "từ ngày 1 tới giờ này",
      "den": "app://don?period=month&ngay=2026-12-23&group=di&basis=confirmed&team=sale"
     },
     {
      "nhan": "Hoàn (tháng)",
      "so": "62",
      "phu": "5,0% đơn đi của Sale",
      "den": "app://don?period=month&ngay=2026-12-23&group=di-hoan&basis=confirmed&team=sale"
     },
     {
      "nhan": "Hủy (tháng)",
      "so": "68",
      "phu": "5,5% đơn đi của Sale",
      "do": true,
      "den": "app://don?period=month&ngay=2026-12-23&group=di-huy&basis=confirmed&team=sale"
     }
    ]
   },
   {
    "id": "chu-y",
    "kieu": "chu-y",
    "ten": "Cần kèm",
    "dong": [
     {
      "t": "Nhân viên D (Team 2): chốt 25% trên 24 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-d&dept=sale"
     },
     {
      "t": "Nhân viên G (Team 3): chốt 31% trên 26 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-g&dept=sale"
     },
     {
      "t": "Nhân viên H (Team 2): chốt 35% trên 20 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-h&dept=sale"
     },
     {
      "t": "Nhân viên E (Team 1): chốt 37% trên 27 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-e&dept=sale"
     }
    ]
   },
   {
    "id": "pos",
    "kieu": "dong",
    "ten": "Sale theo POS",
    "dong": [
     {
      "ten": "POS A",
      "so": "52 tr",
      "lech": "+8 tr",
      "sac": "tot",
      "phu": "31 đơn · 68 số chia",
      "chip": {
       "t": "Chốt 45,6%"
      },
      "den": "app://sale?period=today&ngay=2026-12-23&pos=pos-a"
     },
     {
      "ten": "POS B",
      "so": "41 tr",
      "lech": "−3 tr",
      "sac": "xau",
      "phu": "24 đơn · 80 số chia",
      "chip": {
       "t": "Chốt 30,0%",
       "xau": true
      },
      "den": "app://sale?period=today&ngay=2026-12-23&pos=pos-b"
     },
     {
      "ten": "POS C",
      "so": "35 tr",
      "lech": "−4 tr",
      "sac": "xau",
      "phu": "22 đơn · 52 số chia",
      "chip": {
       "t": "Chốt 42,3%"
      },
      "den": "app://sale?period=today&ngay=2026-12-23&pos=pos-c"
     }
    ]
   },
   {
    "id": "team",
    "kieu": "dong",
    "ten": "Sale theo team",
    "dong": [
     {
      "ten": "Team 1",
      "so": "61 tr",
      "phu": "37 đơn · 80 số chia · KPI tháng 71%",
      "chip": {
       "t": "Chốt 46,3%"
      },
      "den": "app://sale-team?period=today&ngay=2026-12-23&team=team-1&dept=sale"
     },
     {
      "ten": "Team 2",
      "so": "39 tr",
      "phu": "24 đơn · 66 số chia · KPI tháng 52%",
      "chip": {
       "t": "Chốt 36,4%",
       "xau": true
      },
      "den": "app://sale-team?period=today&ngay=2026-12-23&team=team-2&dept=sale"
     },
     {
      "ten": "Team 3",
      "so": "28 tr",
      "phu": "16 đơn · 54 số chia · KPI tháng 49%",
      "chip": {
       "t": "Chốt 29,6%",
       "xau": true
      },
      "den": "app://sale-team?period=today&ngay=2026-12-23&team=team-3&dept=sale"
     }
    ]
   },
   {
    "id": "nguoi",
    "kieu": "dong",
    "ten": "Từng nhân viên Sale",
    "hien": 5,
    "dong": [
     {
      "ten": "Nhân viên A",
      "so": "24 tr",
      "phu": "Team 1 · 14 đơn · 26 số chia",
      "chip": {
       "t": "Chốt 53,8%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-a&dept=sale"
     },
     {
      "ten": "Nhân viên B",
      "so": "21 tr",
      "phu": "Team 1 · 13 đơn · 27 số chia",
      "chip": {
       "t": "Chốt 48,1%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-b&dept=sale"
     },
     {
      "ten": "Nhân viên C",
      "so": "18 tr",
      "phu": "Team 2 · 11 đơn · 22 số chia",
      "chip": {
       "t": "Chốt 50,0%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-c&dept=sale"
     },
     {
      "ten": "Nhân viên E",
      "so": "16 tr",
      "phu": "Team 1 · 10 đơn · 27 số chia",
      "chip": {
       "t": "Chốt 37,0%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-e&dept=sale"
     },
     {
      "ten": "Nhân viên F",
      "so": "14 tr",
      "phu": "Team 3 · 8 đơn · 20 số chia",
      "chip": {
       "t": "Chốt 40,0%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-f&dept=sale"
     },
     {
      "ten": "Nhân viên D",
      "so": "12 tr",
      "phu": "Team 2 · 6 đơn · 24 số chia",
      "chip": {
       "t": "Chốt 25,0%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-d&dept=sale"
     },
     {
      "ten": "Nhân viên G",
      "so": "11 tr",
      "phu": "Team 3 · 8 đơn · 26 số chia",
      "chip": {
       "t": "Chốt 30,8%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-g&dept=sale"
     },
     {
      "ten": "Nhân viên H",
      "so": "9 tr",
      "phu": "Team 2 · 7 đơn · 20 số chia",
      "chip": {
       "t": "Chốt 35,0%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-h&dept=sale"
     },
     {
      "ten": "Nhân viên I",
      "so": "3 tr",
      "phu": "Team 3 · 0 đơn · 8 số chia",
      "chip": {
       "t": "Chốt 0,0%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=nv-i&dept=sale"
     }
    ]
   }
  ],
  "ghiChu": "Tỉ lệ chốt: đơn lên trong khoảng giờ đã chốt ÷ đơn lên (số chia). Đỏ: chốt dưới 40% (từ 20 số).",
  "nut": [
   {
    "ten": "Mở trang Sale",
    "den": "app://sale?period=today&ngay=2026-12-23"
   }
  ]
 },
 "thatTong": {
  "v": 1,
  "loai": "tong",
  "ngay": "2026-12-23",
  "tieuDe": "Báo cáo Tổng quan 15h thứ Tư 23/12",
  "phu": "Số từ 0h tới 15h, so cùng giờ hôm qua",
  "muc": [
   {
    "id": "so",
    "kieu": "o",
    "ten": "Số chính",
    "o": [
     {
      "nhan": "Doanh thu công ty",
      "so": "1,94 tỷ",
      "lech": "−185 tr",
      "sac": "xau",
      "phu": "640 đơn chốt",
      "den": "app://tong-quan?period=today&ngay=2026-12-23",
      "tt": "theo-doi"
     },
     {
      "nhan": "Sale",
      "so": "924 tr",
      "lech": "+65 tr",
      "sac": "tot",
      "phu": "KPI tháng 58% · 8,9 tỷ/15,3 tỷ",
      "den": "app://sale?period=today&ngay=2026-12-23",
      "tt": "tot",
      "kpi": {
       "dat": 58.2,
       "can": 74.2,
       "cham": true,
       "t": "8,9 tỷ/15,3 tỷ"
      }
     },
     {
      "nhan": "CSKH",
      "so": "739 tr",
      "lech": "−46 tr",
      "sac": "xau",
      "phu": "KPI tháng 80% · 7,2 tỷ/9 tỷ",
      "den": "app://cskh?period=today&ngay=2026-12-23",
      "tt": "theo-doi",
      "kpi": {
       "dat": 80,
       "can": 74.2,
       "t": "7,2 tỷ/9 tỷ"
      }
     },
     {
      "nhan": "MKT (DT New)",
      "so": "232 tr",
      "lech": "−18 tr",
      "sac": "xau",
      "phu": "KPI tháng 81% · 5 tỷ/6,2 tỷ",
      "den": "app://mkt?period=today&ngay=2026-12-23",
      "tt": "theo-doi",
      "kpi": {
       "dat": 80.6,
       "can": 74.2,
       "t": "5 tỷ/6,2 tỷ"
      }
     }
    ]
   },
   {
    "id": "chu-y",
    "kieu": "chu-y",
    "ten": "Cần chú ý",
    "dong": [
     {
      "t": "Sale MGT - APEX: tỉ lệ chốt 33,3% (dưới 40%)",
      "den": "app://sale?period=today&ngay=2026-12-23&pos=mgt-apex",
      "ten": "Sale · Apex",
      "so": "chốt 33,3%"
     },
     {
      "t": "Sale MGT - MEGAROOT: tỉ lệ chốt 33,1% (dưới 40%)",
      "den": "app://sale?period=today&ngay=2026-12-23&pos=megaroot",
      "ten": "Sale · Megaroot",
      "so": "chốt 33,1%"
     },
     {
      "t": "Sale Đỗ Minh Giả Lập 5 SALE (Team Sale Gia Cầm): chốt 25% trên 40 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000004&dept=sale",
      "ten": "Đỗ Minh Giả Lập 5 SALE",
      "nhom": "Team Sale Gia Cầm",
      "so": "chốt 25% / 40 số"
     },
     {
      "t": "Sale Nguyễn Thị Mẫu 13 SALE (Team Sale Miền Nam): chốt 25% trên 48 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000012&dept=sale",
      "ten": "Nguyễn Thị Mẫu 13 SALE",
      "nhom": "Team Sale Miền Nam",
      "so": "chốt 25% / 48 số"
     },
     {
      "t": "Sale Lê Hoàng Ảo 33 SALE (Team Sale Miền Nam): chốt 30% trên 23 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000032&dept=sale",
      "ten": "Lê Hoàng Ảo 33 SALE",
      "nhom": "Team Sale Miền Nam",
      "so": "chốt 30% / 23 số"
     },
     {
      "t": "Sale: tỉ lệ hủy 5,5% trên đơn đi (từ 5% là đỏ)",
      "den": "app://don?period=month&ngay=2026-12-23&group=di-huy&basis=confirmed&team=sale",
      "ten": "Sale · tỉ lệ hủy",
      "so": "5,5%"
     },
     {
      "t": "Team MKT Mới: chi 5 tr mà chưa ra doanh thu New",
      "den": "app://mkt?period=today&ngay=2026-12-23",
      "ten": "Team MKT Mới",
      "so": "chi 5 tr, chưa ra DT New"
     },
     {
      "t": "MGT - THUỶ SẢN: doanh thu giảm 37% so cùng giờ hôm qua",
      "den": "app://tong-quan?period=today&ngay=2026-12-23&pos=thuy-san",
      "ten": "Thuỷ sản · doanh thu",
      "so": "▼ 37%"
     }
    ]
   },
   {
    "id": "pos",
    "kieu": "dong",
    "ten": "Doanh thu theo POS",
    "dong": [
     {
      "ten": "MGT - GENTADOX",
      "so": "102 tr",
      "phu": "42 đơn · TB 2.427k/đơn",
      "lech": "−18 tr",
      "sac": "xau",
      "den": "app://tong-quan?period=today&ngay=2026-12-23&pos=sieu-vo-gao",
      "tt": "theo-doi",
      "ngan": "Gentadox",
      "c": [
       {
        "t": "102 tr"
       },
       {
        "t": "−18 tr",
        "sac": "theo-doi"
       },
       {
        "t": "42"
       },
       {
        "t": "2.427k"
       }
      ]
     },
     {
      "ten": "MGT - APEX",
      "so": "67 tr",
      "phu": "28 đơn · TB 2.395k/đơn",
      "lech": "−17 tr",
      "sac": "xau",
      "den": "app://tong-quan?period=today&ngay=2026-12-23&pos=mgt-apex",
      "tt": "theo-doi",
      "ngan": "Apex",
      "c": [
       {
        "t": "67 tr"
       },
       {
        "t": "−17 tr",
        "sac": "theo-doi"
       },
       {
        "t": "28"
       },
       {
        "t": "2.395k"
       }
      ]
     },
     {
      "ten": "MGT - THUỶ SẢN",
      "so": "248 tr",
      "phu": "103 đơn · TB 2.408k/đơn",
      "lech": "−149 tr",
      "sac": "xau",
      "den": "app://tong-quan?period=today&ngay=2026-12-23&pos=thuy-san",
      "tt": "xau",
      "ngan": "Thuỷ sản",
      "c": [
       {
        "t": "248 tr"
       },
       {
        "t": "−149 tr",
        "sac": "xau"
       },
       {
        "t": "103"
       },
       {
        "t": "2.408k"
       }
      ]
     },
     {
      "ten": "MGT - DOXY TYLO",
      "so": "205 tr",
      "phu": "85 đơn · TB 2.414k/đơn",
      "lech": "−26 tr",
      "sac": "xau",
      "den": "app://tong-quan?period=today&ngay=2026-12-23&pos=bio-nano",
      "tt": "theo-doi",
      "ngan": "Doxy Tylo",
      "c": [
       {
        "t": "205 tr"
       },
       {
        "t": "−26 tr",
        "sac": "theo-doi"
       },
       {
        "t": "85"
       },
       {
        "t": "2.414k"
       }
      ]
     },
     {
      "ten": "MGT - MEGAROOT",
      "so": "179 tr",
      "phu": "75 đơn · TB 2.391k/đơn",
      "lech": "+6 tr",
      "sac": "tot",
      "den": "app://tong-quan?period=today&ngay=2026-12-23&pos=megaroot",
      "tt": "tot",
      "ngan": "Megaroot",
      "c": [
       {
        "t": "179 tr"
       },
       {
        "t": "+6 tr",
        "sac": "tot"
       },
       {
        "t": "75"
       },
       {
        "t": "2.391k"
       }
      ]
     },
     {
      "ten": "MGT - MYCOS SUIS",
      "so": "267 tr",
      "phu": "111 đơn · TB 2.403k/đơn",
      "lech": "−10 tr",
      "sac": "xau",
      "den": "app://tong-quan?period=today&ngay=2026-12-23&pos=oxytetra",
      "tt": "theo-doi",
      "ngan": "Mycos Suis",
      "c": [
       {
        "t": "267 tr"
       },
       {
        "t": "−10 tr",
        "sac": "theo-doi"
       },
       {
        "t": "111"
       },
       {
        "t": "2.403k"
       }
      ]
     },
     {
      "ten": "MGT - HÔ HẤP & COMBO 2",
      "so": "267 tr",
      "phu": "111 đơn · TB 2.407k/đơn",
      "lech": "+37 tr",
      "sac": "tot",
      "den": "app://tong-quan?period=today&ngay=2026-12-23&pos=ho-hap-combo-2",
      "tt": "tot",
      "ngan": "Hô hấp 2",
      "c": [
       {
        "t": "267 tr"
       },
       {
        "t": "+37 tr",
        "sac": "tot"
       },
       {
        "t": "111"
       },
       {
        "t": "2.407k"
       }
      ]
     }
    ],
    "cot": [
     "POS",
     "Doanh thu",
     "So hôm qua",
     "Đơn",
     "TB đơn"
    ],
    "tab": "POS"
   }
  ],
  "nut": [
   {
    "ten": "Mở Tổng quan",
    "den": "app://tong-quan?period=today&ngay=2026-12-23"
   },
   {
    "ten": "Mở trang Sale",
    "den": "app://sale?period=today&ngay=2026-12-23"
   }
  ],
  "ghiChu": "Doanh thu công ty = cộng các POS, theo ngày tạo đơn. KPI tháng: đã đạt từ đầu tháng ÷ KPI tháng."
 },
 "thatSale": {
  "v": 1,
  "loai": "sale",
  "ngay": "2026-12-23",
  "tieuDe": "Báo cáo Sale 15h thứ Tư 23/12",
  "phu": "Số từ 0h tới 15h, so cùng giờ hôm qua",
  "muc": [
   {
    "id": "so",
    "kieu": "o",
    "ten": "Số chính",
    "o": [
     {
      "nhan": "Doanh thu Sale",
      "so": "924 tr",
      "lech": "+65 tr",
      "sac": "tot",
      "phu": "KPI tháng 58% · 8,9 tỷ/15,3 tỷ",
      "den": "app://sale?period=today&ngay=2026-12-23",
      "tt": "tot",
      "kpi": {
       "dat": 58.2,
       "can": 74.2,
       "cham": true,
       "t": "8,9 tỷ/15,3 tỷ"
      }
     },
     {
      "nhan": "Tỉ lệ chốt",
      "so": "44,0%",
      "lech": "−1,0%",
      "sac": "xau",
      "phu": "378/860 số đã chốt",
      "den": "app://sale?period=today&ngay=2026-12-23",
      "tt": "theo-doi"
     },
     {
      "nhan": "Đơn đi (tháng)",
      "so": "12.400",
      "phu": "từ ngày 1 tới giờ này",
      "den": "app://don?period=month&ngay=2026-12-23&group=di&basis=confirmed&team=sale"
     },
     {
      "nhan": "Hoàn (tháng)",
      "so": "620",
      "phu": "5,0% đơn đi của Sale",
      "den": "app://don?period=month&ngay=2026-12-23&group=di-hoan&basis=confirmed&team=sale"
     },
     {
      "nhan": "Hủy (tháng)",
      "so": "680",
      "phu": "5,5% đơn đi của Sale",
      "do": true,
      "den": "app://don?period=month&ngay=2026-12-23&group=di-huy&basis=confirmed&team=sale",
      "tt": "xau",
      "ly": "từ 5% là đỏ"
     }
    ]
   },
   {
    "id": "chu-y",
    "kieu": "chu-y",
    "ten": "Cần kèm",
    "dong": [
     {
      "t": "Đỗ Minh Giả Lập 5 SALE (Team Sale Gia Cầm): chốt 25% trên 40 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000004&dept=sale",
      "ten": "Đỗ Minh Giả Lập 5 SALE",
      "nhom": "Team Sale Gia Cầm",
      "so": "25% / 40 số"
     },
     {
      "t": "Nguyễn Thị Mẫu 13 SALE (Team Sale Miền Nam): chốt 25% trên 48 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000012&dept=sale",
      "ten": "Nguyễn Thị Mẫu 13 SALE",
      "nhom": "Team Sale Miền Nam",
      "so": "25% / 48 số"
     },
     {
      "t": "Lê Hoàng Ảo 33 SALE (Team Sale Miền Nam): chốt 30% trên 23 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000032&dept=sale",
      "ten": "Lê Hoàng Ảo 33 SALE",
      "nhom": "Team Sale Miền Nam",
      "so": "30% / 23 số"
     },
     {
      "t": "Đỗ Minh Giả Lập 29 SALE (Team Sale Thuỷ Sản): chốt 32% trên 47 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000028&dept=sale",
      "ten": "Đỗ Minh Giả Lập 29 SALE",
      "nhom": "Team Sale Thuỷ Sản",
      "so": "32% / 47 số"
     },
     {
      "t": "Đỗ Minh Giả Lập 23 SALE (Team Sale Miền Nam): chốt 33% trên 52 số",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000022&dept=sale",
      "ten": "Đỗ Minh Giả Lập 23 SALE",
      "nhom": "Team Sale Miền Nam",
      "so": "33% / 52 số"
     }
    ]
   },
   {
    "id": "pos",
    "kieu": "dong",
    "ten": "Sale theo POS",
    "dong": [
     {
      "ten": "MGT - GENTADOX",
      "so": "100 tr",
      "phu": "20 đơn · 47 số chia",
      "lech": "+30 tr",
      "sac": "tot",
      "chip": {
       "t": "Chốt 46,8%"
      },
      "den": "app://sale?period=today&ngay=2026-12-23&pos=sieu-vo-gao",
      "tt": "tot",
      "ngan": "Gentadox",
      "c": [
       {
        "t": "100 tr"
       },
       {
        "t": "+30 tr",
        "sac": "tot"
       },
       {
        "t": "20"
       },
       {
        "t": "47"
       },
       {
        "t": "46,8%"
       }
      ]
     },
     {
      "ten": "MGT - APEX",
      "so": "167 tr",
      "phu": "28 đơn · 66 số chia",
      "lech": "−37 tr",
      "sac": "xau",
      "chip": {
       "t": "Chốt 33,3%",
       "xau": true
      },
      "den": "app://sale?period=today&ngay=2026-12-23&pos=mgt-apex",
      "tt": "xau",
      "ngan": "Apex",
      "c": [
       {
        "t": "167 tr"
       },
       {
        "t": "−37 tr",
        "sac": "theo-doi"
       },
       {
        "t": "28"
       },
       {
        "t": "66"
       },
       {
        "t": "33,3%",
        "nen": true
       }
      ]
     },
     {
      "ten": "MGT - THUỶ SẢN",
      "so": "163 tr",
      "phu": "20 đơn · 47 số chia",
      "lech": "−64 tr",
      "sac": "xau",
      "chip": {
       "t": "Chốt 46,8%"
      },
      "den": "app://sale?period=today&ngay=2026-12-23&pos=thuy-san",
      "tt": "theo-doi",
      "ngan": "Thuỷ sản",
      "c": [
       {
        "t": "163 tr"
       },
       {
        "t": "−64 tr",
        "sac": "theo-doi"
       },
       {
        "t": "20"
       },
       {
        "t": "47"
       },
       {
        "t": "46,8%"
       }
      ]
     },
     {
      "ten": "MGT - DOXY TYLO",
      "so": "158 tr",
      "phu": "100 đơn · 239 số chia",
      "lech": "−72 tr",
      "sac": "xau",
      "chip": {
       "t": "Chốt 46,9%"
      },
      "den": "app://sale?period=today&ngay=2026-12-23&pos=bio-nano",
      "tt": "theo-doi",
      "ngan": "Doxy Tylo",
      "c": [
       {
        "t": "158 tr"
       },
       {
        "t": "−72 tr",
        "sac": "theo-doi"
       },
       {
        "t": "100"
       },
       {
        "t": "239"
       },
       {
        "t": "46,9%"
       }
      ]
     },
     {
      "ten": "MGT - MEGAROOT",
      "so": "142 tr",
      "phu": "52 đơn · 124 số chia",
      "lech": "+25 tr",
      "sac": "tot",
      "chip": {
       "t": "Chốt 33,1%",
       "xau": true
      },
      "den": "app://sale?period=today&ngay=2026-12-23&pos=megaroot",
      "tt": "xau",
      "ngan": "Megaroot",
      "c": [
       {
        "t": "142 tr"
       },
       {
        "t": "+25 tr",
        "sac": "tot"
       },
       {
        "t": "52"
       },
       {
        "t": "124"
       },
       {
        "t": "33,1%",
        "nen": true
       }
      ]
     },
     {
      "ten": "MGT - MYCOS SUIS",
      "so": "136 tr",
      "phu": "91 đơn · 216 số chia",
      "lech": "+6 tr",
      "sac": "tot",
      "chip": {
       "t": "Chốt 47,2%"
      },
      "den": "app://sale?period=today&ngay=2026-12-23&pos=oxytetra",
      "tt": "tot",
      "ngan": "Mycos Suis",
      "c": [
       {
        "t": "136 tr"
       },
       {
        "t": "+6 tr",
        "sac": "tot"
       },
       {
        "t": "91"
       },
       {
        "t": "216"
       },
       {
        "t": "47,2%"
       }
      ]
     },
     {
      "ten": "MGT - HÔ HẤP & COMBO 2",
      "so": "58 tr",
      "phu": "51 đơn · 121 số chia",
      "lech": "−23 tr",
      "sac": "xau",
      "chip": {
       "t": "Chốt 47,1%"
      },
      "den": "app://sale?period=today&ngay=2026-12-23&pos=ho-hap-combo-2",
      "tt": "theo-doi",
      "ngan": "Hô hấp 2",
      "c": [
       {
        "t": "58 tr"
       },
       {
        "t": "−23 tr",
        "sac": "theo-doi"
       },
       {
        "t": "51"
       },
       {
        "t": "121"
       },
       {
        "t": "47,1%"
       }
      ]
     }
    ],
    "cot": [
     "POS",
     "Doanh thu",
     "So hôm qua",
     "Đơn",
     "Số chia",
     "Chốt"
    ],
    "tab": "POS"
   },
   {
    "id": "team",
    "kieu": "dong",
    "ten": "Sale theo team",
    "dong": [
     {
      "ten": "Team Sale Hà Nội 1",
      "so": "84 tr",
      "phu": "148 đơn · 250 số chia · KPI tháng 40%",
      "chip": {
       "t": "Chốt 54,8%"
      },
      "den": "app://sale?period=today&ngay=2026-12-23",
      "c": [
       {
        "t": "84 tr"
       },
       {
        "t": "148"
       },
       {
        "t": "250"
       },
       {
        "t": "54,8%"
       },
       {
        "t": "40%"
       }
      ]
     },
     {
      "ten": "Team Sale Hà Nội 2",
      "so": "179 tr",
      "phu": "112 đơn · 222 số chia · KPI tháng 53%",
      "chip": {
       "t": "Chốt 45,9%"
      },
      "den": "app://sale?period=today&ngay=2026-12-23",
      "c": [
       {
        "t": "179 tr"
       },
       {
        "t": "112"
       },
       {
        "t": "222"
       },
       {
        "t": "45,9%"
       },
       {
        "t": "53%"
       }
      ]
     },
     {
      "ten": "Team Sale Miền Nam",
      "so": "173 tr",
      "phu": "129 đơn · 292 số chia · KPI tháng 67%",
      "chip": {
       "t": "Chốt 41,1%"
      },
      "den": "app://sale?period=today&ngay=2026-12-23",
      "c": [
       {
        "t": "173 tr"
       },
       {
        "t": "129"
       },
       {
        "t": "292"
       },
       {
        "t": "41,1%"
       },
       {
        "t": "67%"
       }
      ]
     },
     {
      "ten": "Team Sale Thuỷ Sản",
      "so": "153 tr",
      "phu": "127 đơn · 270 số chia · KPI tháng 80%",
      "chip": {
       "t": "Chốt 42,6%"
      },
      "den": "app://sale?period=today&ngay=2026-12-23",
      "c": [
       {
        "t": "153 tr"
       },
       {
        "t": "127"
       },
       {
        "t": "270"
       },
       {
        "t": "42,6%"
       },
       {
        "t": "80%"
       }
      ]
     },
     {
      "ten": "Team Sale Gia Cầm",
      "so": "158 tr",
      "phu": "90 đơn · 196 số chia · KPI tháng 93%",
      "chip": {
       "t": "Chốt 40,3%"
      },
      "den": "app://sale?period=today&ngay=2026-12-23",
      "c": [
       {
        "t": "158 tr"
       },
       {
        "t": "90"
       },
       {
        "t": "196"
       },
       {
        "t": "40,3%"
       },
       {
        "t": "93%"
       }
      ]
     }
    ],
    "cot": [
     "Team",
     "Doanh thu",
     "Đơn",
     "Số chia",
     "Chốt",
     "KPI"
    ],
    "tab": "Team"
   },
   {
    "id": "nguoi",
    "kieu": "dong",
    "ten": "Từng nhân viên Sale",
    "dong": [
     {
      "ten": "Phạm Thị Thử Nghiệm 10 SALE",
      "so": "42 tr",
      "phu": "Team Sale Gia Cầm · 12 đơn · 29 số chia",
      "chip": {
       "t": "Chốt 34,5%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000009&dept=sale",
      "tt": "xau",
      "nhom": "Team Sale Gia Cầm",
      "c": [
       {
        "t": "42 tr"
       },
       {
        "t": "12"
       },
       {
        "t": "29"
       },
       {
        "t": "34,5%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Nguyễn Thị Mẫu 25 SALE",
      "so": "40 tr",
      "phu": "Team Sale Gia Cầm · 32 đơn · 47 số chia",
      "chip": {
       "t": "Chốt 61,7%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000024&dept=sale",
      "nhom": "Team Sale Gia Cầm",
      "c": [
       {
        "t": "40 tr"
       },
       {
        "t": "32"
       },
       {
        "t": "47"
       },
       {
        "t": "61,7%"
       }
      ]
     },
     {
      "ten": "Đỗ Minh Giả Lập 17 SALE",
      "so": "40 tr",
      "phu": "Team Sale Hà Nội 2 · 22 đơn · 48 số chia",
      "chip": {
       "t": "Chốt 41,7%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000016&dept=sale",
      "nhom": "Team Sale Hà Nội 2",
      "c": [
       {
        "t": "40 tr"
       },
       {
        "t": "22"
       },
       {
        "t": "48"
       },
       {
        "t": "41,7%"
       }
      ]
     },
     {
      "ten": "Nguyễn Thị Mẫu 19 SALE",
      "so": "33 tr",
      "phu": "Team Sale Thuỷ Sản · 21 đơn · 50 số chia",
      "chip": {
       "t": "Chốt 40,0%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000018&dept=sale",
      "nhom": "Team Sale Thuỷ Sản",
      "c": [
       {
        "t": "33 tr"
       },
       {
        "t": "21"
       },
       {
        "t": "50"
       },
       {
        "t": "40,0%"
       }
      ]
     },
     {
      "ten": "Phạm Thị Thử Nghiệm 34 SALE",
      "so": "33 tr",
      "phu": "Team Sale Thuỷ Sản · 10 đơn · 14 số chia",
      "chip": {
       "t": "Chốt 57,1%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000033&dept=sale",
      "nhom": "Team Sale Thuỷ Sản",
      "c": [
       {
        "t": "33 tr"
       },
       {
        "t": "10"
       },
       {
        "t": "14"
       },
       {
        "t": "57,1%"
       }
      ]
     },
     {
      "ten": "Phạm Thị Thử Nghiệm 28 SALE",
      "so": "33 tr",
      "phu": "Team Sale Miền Nam · 19 đơn · 42 số chia",
      "chip": {
       "t": "Chốt 42,9%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000027&dept=sale",
      "nhom": "Team Sale Miền Nam",
      "c": [
       {
        "t": "33 tr"
       },
       {
        "t": "19"
       },
       {
        "t": "42"
       },
       {
        "t": "42,9%"
       }
      ]
     },
     {
      "ten": "Lê Hoàng Ảo 3 SALE",
      "so": "32 tr",
      "phu": "Team Sale Miền Nam · 21 đơn · 42 số chia",
      "chip": {
       "t": "Chốt 45,2%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000002&dept=sale",
      "nhom": "Team Sale Miền Nam",
      "c": [
       {
        "t": "32 tr"
       },
       {
        "t": "21"
       },
       {
        "t": "42"
       },
       {
        "t": "45,2%"
       }
      ]
     },
     {
      "ten": "Đỗ Minh Giả Lập 5 SALE",
      "so": "32 tr",
      "phu": "Team Sale Gia Cầm · 11 đơn · 40 số chia",
      "chip": {
       "t": "Chốt 25,0%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000004&dept=sale",
      "tt": "xau",
      "nhom": "Team Sale Gia Cầm",
      "c": [
       {
        "t": "32 tr"
       },
       {
        "t": "11"
       },
       {
        "t": "40"
       },
       {
        "t": "25,0%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Nguyễn Thị Mẫu 7 SALE",
      "so": "31 tr",
      "phu": "Team Sale Hà Nội 2 · 28 đơn · 49 số chia",
      "chip": {
       "t": "Chốt 53,1%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000006&dept=sale",
      "nhom": "Team Sale Hà Nội 2",
      "c": [
       {
        "t": "31 tr"
       },
       {
        "t": "28"
       },
       {
        "t": "49"
       },
       {
        "t": "53,1%"
       }
      ]
     },
     {
      "ten": "Đỗ Minh Giả Lập 23 SALE",
      "so": "30 tr",
      "phu": "Team Sale Miền Nam · 17 đơn · 52 số chia",
      "chip": {
       "t": "Chốt 32,7%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000022&dept=sale",
      "tt": "xau",
      "nhom": "Team Sale Miền Nam",
      "c": [
       {
        "t": "30 tr"
       },
       {
        "t": "17"
       },
       {
        "t": "52"
       },
       {
        "t": "32,7%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Lê Hoàng Ảo 27 SALE",
      "so": "30 tr",
      "phu": "Team Sale Hà Nội 2 · 4 đơn · 15 số chia",
      "chip": {
       "t": "Chốt 20,0%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000026&dept=sale",
      "nhom": "Team Sale Hà Nội 2",
      "c": [
       {
        "t": "30 tr"
       },
       {
        "t": "4"
       },
       {
        "t": "15"
       },
       {
        "t": "20,0%"
       }
      ]
     },
     {
      "ten": "Phạm Thị Thử Nghiệm 16 SALE",
      "so": "30 tr",
      "phu": "Team Sale Hà Nội 1 · 12 đơn · 25 số chia",
      "chip": {
       "t": "Chốt 44,0%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000015&dept=sale",
      "nhom": "Team Sale Hà Nội 1",
      "c": [
       {
        "t": "30 tr"
       },
       {
        "t": "12"
       },
       {
        "t": "25"
       },
       {
        "t": "44,0%"
       }
      ]
     },
     {
      "ten": "Trần Văn Ví Dụ 32 SALE",
      "so": "28 tr",
      "phu": "Team Sale Hà Nội 2 · 15 đơn · 20 số chia",
      "chip": {
       "t": "Chốt 65,0%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000031&dept=sale",
      "nhom": "Team Sale Hà Nội 2",
      "c": [
       {
        "t": "28 tr"
       },
       {
        "t": "15"
       },
       {
        "t": "20"
       },
       {
        "t": "65,0%"
       }
      ]
     },
     {
      "ten": "Trần Văn Ví Dụ 14 SALE",
      "so": "26 tr",
      "phu": "Team Sale Thuỷ Sản · 25 đơn · 39 số chia",
      "chip": {
       "t": "Chốt 64,1%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000013&dept=sale",
      "nhom": "Team Sale Thuỷ Sản",
      "c": [
       {
        "t": "26 tr"
       },
       {
        "t": "25"
       },
       {
        "t": "39"
       },
       {
        "t": "64,1%"
       }
      ]
     },
     {
      "ten": "Vũ Thị Hình Mẫu Dài 18 SALE",
      "so": "25 tr",
      "phu": "Team Sale Miền Nam · 19 đơn · 37 số chia",
      "chip": {
       "t": "Chốt 45,9%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000017&dept=sale",
      "nhom": "Team Sale Miền Nam",
      "c": [
       {
        "t": "25 tr"
       },
       {
        "t": "19"
       },
       {
        "t": "37"
       },
       {
        "t": "45,9%"
       }
      ]
     },
     {
      "ten": "Vũ Thị Hình Mẫu Dài 12 SALE",
      "so": "22 tr",
      "phu": "Team Sale Hà Nội 2 · 16 đơn · 34 số chia",
      "chip": {
       "t": "Chốt 44,1%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000011&dept=sale",
      "nhom": "Team Sale Hà Nội 2",
      "c": [
       {
        "t": "22 tr"
       },
       {
        "t": "16"
       },
       {
        "t": "34"
       },
       {
        "t": "44,1%"
       }
      ]
     },
     {
      "ten": "Phạm Thị Thử Nghiệm 4 SALE",
      "so": "20 tr",
      "phu": "Team Sale Thuỷ Sản · 17 đơn · 45 số chia",
      "chip": {
       "t": "Chốt 33,3%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000003&dept=sale",
      "tt": "xau",
      "nhom": "Team Sale Thuỷ Sản",
      "c": [
       {
        "t": "20 tr"
       },
       {
        "t": "17"
       },
       {
        "t": "45"
       },
       {
        "t": "33,3%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Đỗ Minh Giả Lập 29 SALE",
      "so": "20 tr",
      "phu": "Team Sale Thuỷ Sản · 18 đơn · 47 số chia",
      "chip": {
       "t": "Chốt 31,9%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000028&dept=sale",
      "tt": "xau",
      "nhom": "Team Sale Thuỷ Sản",
      "c": [
       {
        "t": "20 tr"
       },
       {
        "t": "18"
       },
       {
        "t": "47"
       },
       {
        "t": "31,9%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Trần Văn Ví Dụ 8 SALE",
      "so": "20 tr",
      "phu": "Team Sale Miền Nam · 31 đơn · 48 số chia",
      "chip": {
       "t": "Chốt 62,5%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000007&dept=sale",
      "nhom": "Team Sale Miền Nam",
      "c": [
       {
        "t": "20 tr"
       },
       {
        "t": "31"
       },
       {
        "t": "48"
       },
       {
        "t": "62,5%"
       }
      ]
     },
     {
      "ten": "Nguyễn Thị Mẫu 13 SALE",
      "so": "20 tr",
      "phu": "Team Sale Miền Nam · 13 đơn · 48 số chia",
      "chip": {
       "t": "Chốt 25,0%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000012&dept=sale",
      "tt": "xau",
      "nhom": "Team Sale Miền Nam",
      "c": [
       {
        "t": "20 tr"
       },
       {
        "t": "13"
       },
       {
        "t": "48"
       },
       {
        "t": "25,0%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Lê Hoàng Ảo 15 SALE",
      "so": "20 tr",
      "phu": "Team Sale Gia Cầm · 11 đơn · 28 số chia",
      "chip": {
       "t": "Chốt 35,7%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000014&dept=sale",
      "tt": "xau",
      "nhom": "Team Sale Gia Cầm",
      "c": [
       {
        "t": "20 tr"
       },
       {
        "t": "11"
       },
       {
        "t": "28"
       },
       {
        "t": "35,7%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Trần Văn Ví Dụ 20 SALE",
      "so": "18 tr",
      "phu": "Team Sale Gia Cầm · 14 đơn · 35 số chia",
      "chip": {
       "t": "Chốt 37,1%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000019&dept=sale",
      "tt": "xau",
      "nhom": "Team Sale Gia Cầm",
      "c": [
       {
        "t": "18 tr"
       },
       {
        "t": "14"
       },
       {
        "t": "35"
       },
       {
        "t": "37,1%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Trần Văn Ví Dụ 2 SALE",
      "so": "18 tr",
      "phu": "Team Sale Hà Nội 2 · 21 đơn · 41 số chia",
      "chip": {
       "t": "Chốt 46,3%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000001&dept=sale",
      "nhom": "Team Sale Hà Nội 2",
      "c": [
       {
        "t": "18 tr"
       },
       {
        "t": "21"
       },
       {
        "t": "41"
       },
       {
        "t": "46,3%"
       }
      ]
     },
     {
      "ten": "Nguyễn Thị Mẫu 1 SALE",
      "so": "17 tr",
      "phu": "Team Sale Hà Nội 1 · 9 đơn · 12 số chia",
      "chip": {
       "t": "Chốt 66,7%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000000&dept=sale",
      "nhom": "Team Sale Hà Nội 1",
      "c": [
       {
        "t": "17 tr"
       },
       {
        "t": "9"
       },
       {
        "t": "12"
       },
       {
        "t": "66,7%"
       }
      ]
     },
     {
      "ten": "Lê Hoàng Ảo 33 SALE",
      "so": "13 tr",
      "phu": "Team Sale Miền Nam · 9 đơn · 23 số chia",
      "chip": {
       "t": "Chốt 30,4%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000032&dept=sale",
      "tt": "xau",
      "nhom": "Team Sale Miền Nam",
      "c": [
       {
        "t": "13 tr"
       },
       {
        "t": "9"
       },
       {
        "t": "23"
       },
       {
        "t": "30,4%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Phạm Thị Thử Nghiệm 22 SALE",
      "so": "11 tr",
      "phu": "Team Sale Hà Nội 2 · 6 đơn · 15 số chia",
      "chip": {
       "t": "Chốt 40,0%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000021&dept=sale",
      "nhom": "Team Sale Hà Nội 2",
      "c": [
       {
        "t": "11 tr"
       },
       {
        "t": "6"
       },
       {
        "t": "15"
       },
       {
        "t": "40,0%"
       }
      ]
     },
     {
      "ten": "Lê Hoàng Ảo 9 SALE",
      "so": "11 tr",
      "phu": "Team Sale Thuỷ Sản · 18 đơn · 45 số chia",
      "chip": {
       "t": "Chốt 37,8%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000008&dept=sale",
      "tt": "xau",
      "nhom": "Team Sale Thuỷ Sản",
      "c": [
       {
        "t": "11 tr"
       },
       {
        "t": "18"
       },
       {
        "t": "45"
       },
       {
        "t": "37,8%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Vũ Thị Hình Mẫu Dài 24 SALE",
      "so": "11 tr",
      "phu": "Team Sale Thuỷ Sản · 18 đơn · 30 số chia",
      "chip": {
       "t": "Chốt 50,0%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000023&dept=sale",
      "nhom": "Team Sale Thuỷ Sản",
      "c": [
       {
        "t": "11 tr"
       },
       {
        "t": "18"
       },
       {
        "t": "30"
       },
       {
        "t": "50,0%"
       }
      ]
     },
     {
      "ten": "Vũ Thị Hình Mẫu Dài 6 SALE",
      "so": "10 tr",
      "phu": "Team Sale Hà Nội 1 · 31 đơn · 49 số chia",
      "chip": {
       "t": "Chốt 59,2%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000005&dept=sale",
      "nhom": "Team Sale Hà Nội 1",
      "c": [
       {
        "t": "10 tr"
       },
       {
        "t": "31"
       },
       {
        "t": "49"
       },
       {
        "t": "59,2%"
       }
      ]
     },
     {
      "ten": "Lê Hoàng Ảo 21 SALE",
      "so": "9 tr",
      "phu": "Team Sale Hà Nội 1 · 29 đơn · 44 số chia",
      "chip": {
       "t": "Chốt 61,4%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000020&dept=sale",
      "nhom": "Team Sale Hà Nội 1",
      "c": [
       {
        "t": "9 tr"
       },
       {
        "t": "29"
       },
       {
        "t": "44"
       },
       {
        "t": "61,4%"
       }
      ]
     }
    ],
    "hien": 5,
    "ghiChu": "Còn 4 dòng, xem ở trang Sale",
    "cot": [
     "Nhân viên",
     "Doanh thu",
     "Đơn",
     "Số chia",
     "Chốt"
    ],
    "tab": "Nhân viên"
   }
  ],
  "nut": [
   {
    "ten": "Mở trang Sale",
    "den": "app://sale?period=today&ngay=2026-12-23"
   }
  ],
  "ghiChu": "Tỉ lệ chốt: đơn lên trong khoảng giờ đã chốt ÷ đơn lên (số chia). Đỏ: chốt dưới 40% (từ 20 số)."
 },
 "thatCskh": {
  "v": 1,
  "loai": "cskh",
  "ngay": "2026-12-23",
  "tieuDe": "Báo cáo CSKH 15h thứ Tư 23/12",
  "phu": "Số từ 0h tới 15h, so cùng giờ hôm qua",
  "muc": [
   {
    "id": "so",
    "kieu": "o",
    "ten": "Số chính",
    "o": [
     {
      "nhan": "Doanh thu CSKH",
      "so": "739 tr",
      "lech": "−46 tr",
      "sac": "xau",
      "phu": "KPI tháng 80% · 7,2 tỷ/9 tỷ",
      "den": "app://cskh?period=today&ngay=2026-12-23",
      "tt": "theo-doi",
      "kpi": {
       "dat": 80,
       "can": 74.2,
       "t": "7,2 tỷ/9 tỷ"
      }
     },
     {
      "nhan": "Đơn chốt",
      "so": "310",
      "lech": "+15",
      "sac": "tot",
      "phu": "TB 2.384k/đơn",
      "den": "app://cskh?period=today&ngay=2026-12-23",
      "tt": "tot"
     },
     {
      "nhan": "Chốt đơn cũ",
      "so": "14 đơn",
      "phu": "61 tr",
      "den": "app://cskh?period=today&ngay=2026-12-23"
     }
    ]
   },
   {
    "id": "pos",
    "kieu": "dong",
    "ten": "CSKH theo POS",
    "dong": [
     {
      "ten": "MGT - GENTADOX",
      "so": "77 tr",
      "phu": "30 đơn · TB 2.568k/đơn",
      "lech": "+6 tr",
      "sac": "tot",
      "den": "app://cskh?period=today&ngay=2026-12-23&pos=sieu-vo-gao",
      "tt": "tot",
      "ngan": "Gentadox",
      "c": [
       {
        "t": "77 tr"
       },
       {
        "t": "+6 tr",
        "sac": "tot"
       },
       {
        "t": "30"
       },
       {
        "t": "2.568k"
       }
      ]
     },
     {
      "ten": "MGT - APEX",
      "so": "85 tr",
      "phu": "33 đơn · TB 2.563k/đơn",
      "lech": "−22 tr",
      "sac": "xau",
      "den": "app://cskh?period=today&ngay=2026-12-23&pos=mgt-apex",
      "tt": "theo-doi",
      "ngan": "Apex",
      "c": [
       {
        "t": "85 tr"
       },
       {
        "t": "−22 tr",
        "sac": "theo-doi"
       },
       {
        "t": "33"
       },
       {
        "t": "2.563k"
       }
      ]
     },
     {
      "ten": "MGT - THUỶ SẢN",
      "so": "50 tr",
      "phu": "19 đơn · TB 2.642k/đơn",
      "lech": "−13 tr",
      "sac": "xau",
      "den": "app://cskh?period=today&ngay=2026-12-23&pos=thuy-san",
      "tt": "theo-doi",
      "ngan": "Thuỷ sản",
      "c": [
       {
        "t": "50 tr"
       },
       {
        "t": "−13 tr",
        "sac": "theo-doi"
       },
       {
        "t": "19"
       },
       {
        "t": "2.642k"
       }
      ]
     },
     {
      "ten": "MGT - DOXY TYLO",
      "so": "61 tr",
      "phu": "23 đơn · TB 2.640k/đơn",
      "lech": "+13 tr",
      "sac": "tot",
      "den": "app://cskh?period=today&ngay=2026-12-23&pos=bio-nano",
      "tt": "tot",
      "ngan": "Doxy Tylo",
      "c": [
       {
        "t": "61 tr"
       },
       {
        "t": "+13 tr",
        "sac": "tot"
       },
       {
        "t": "23"
       },
       {
        "t": "2.640k"
       }
      ]
     },
     {
      "ten": "MGT - MEGAROOT",
      "so": "47 tr",
      "phu": "18 đơn · TB 2.634k/đơn",
      "lech": "−23 tr",
      "sac": "xau",
      "den": "app://cskh?period=today&ngay=2026-12-23&pos=megaroot",
      "tt": "theo-doi",
      "ngan": "Megaroot",
      "c": [
       {
        "t": "47 tr"
       },
       {
        "t": "−23 tr",
        "sac": "theo-doi"
       },
       {
        "t": "18"
       },
       {
        "t": "2.634k"
       }
      ]
     },
     {
      "ten": "MGT - MYCOS SUIS",
      "so": "129 tr",
      "phu": "50 đơn · TB 2.586k/đơn",
      "lech": "−22 tr",
      "sac": "xau",
      "den": "app://cskh?period=today&ngay=2026-12-23&pos=oxytetra",
      "tt": "theo-doi",
      "ngan": "Mycos Suis",
      "c": [
       {
        "t": "129 tr"
       },
       {
        "t": "−22 tr",
        "sac": "theo-doi"
       },
       {
        "t": "50"
       },
       {
        "t": "2.586k"
       }
      ]
     },
     {
      "ten": "MGT - HÔ HẤP & COMBO 2",
      "so": "115 tr",
      "phu": "44 đơn · TB 2.606k/đơn",
      "lech": "−49 tr",
      "sac": "xau",
      "den": "app://cskh?period=today&ngay=2026-12-23&pos=ho-hap-combo-2",
      "tt": "theo-doi",
      "ngan": "Hô hấp 2",
      "c": [
       {
        "t": "115 tr"
       },
       {
        "t": "−49 tr",
        "sac": "theo-doi"
       },
       {
        "t": "44"
       },
       {
        "t": "2.606k"
       }
      ]
     }
    ],
    "cot": [
     "POS",
     "Doanh thu",
     "So hôm qua",
     "Đơn",
     "TB đơn"
    ],
    "tab": "POS"
   },
   {
    "id": "team",
    "kieu": "dong",
    "ten": "CSKH theo team",
    "dong": [
     {
      "ten": "Team CSKH Hà Nội 1",
      "so": "60 tr",
      "phu": "40 đơn · TB 1.500k/đơn · KPI tháng 60%",
      "den": "app://cskh?period=today&ngay=2026-12-23",
      "c": [
       {
        "t": "60 tr"
       },
       {
        "t": "40"
       },
       {
        "t": "1.500k"
       },
       {
        "t": "60%"
       }
      ]
     },
     {
      "ten": "Team CSKH Hà Nội 2",
      "so": "95 tr",
      "phu": "52 đơn · TB 1.827k/đơn · KPI tháng 100%",
      "den": "app://cskh?period=today&ngay=2026-12-23",
      "c": [
       {
        "t": "95 tr"
       },
       {
        "t": "52"
       },
       {
        "t": "1.827k"
       },
       {
        "t": "100%"
       }
      ]
     },
     {
      "ten": "Team CSKH Thú Y",
      "so": "130 tr",
      "phu": "64 đơn · TB 2.031k/đơn · KPI tháng 140%",
      "den": "app://cskh?period=today&ngay=2026-12-23",
      "c": [
       {
        "t": "130 tr"
       },
       {
        "t": "64"
       },
       {
        "t": "2.031k"
       },
       {
        "t": "140%"
       }
      ]
     },
     {
      "ten": "Ngoài team",
      "so": "165 tr",
      "phu": "76 đơn · TB 2.171k/đơn",
      "den": "app://cskh?period=today&ngay=2026-12-23",
      "c": [
       {
        "t": "165 tr"
       },
       {
        "t": "76"
       },
       {
        "t": "2.171k"
       },
       {
        "t": "–"
       }
      ]
     }
    ],
    "cot": [
     "Team",
     "Doanh thu",
     "Đơn",
     "TB đơn",
     "KPI"
    ],
    "tab": "Team"
   },
   {
    "id": "nguoi",
    "kieu": "dong",
    "ten": "Từng nhân viên CSKH",
    "dong": [
     {
      "ten": "Nguyễn Thị Mẫu 7 CSKH",
      "so": "31 tr",
      "phu": "Team CSKH Hà Nội 2 · 9 đơn · TB 3.486k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000043&dept=cskh",
      "nhom": "Team CSKH Hà Nội 2",
      "c": [
       {
        "t": "31 tr"
       },
       {
        "t": "9"
       },
       {
        "t": "3.486k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Lê Hoàng Ảo 27 CSKH",
      "so": "31 tr",
      "phu": "Team CSKH Hà Nội 2 · 5 đơn · TB 6.274k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000063&dept=cskh",
      "nhom": "Team CSKH Hà Nội 2",
      "c": [
       {
        "t": "31 tr"
       },
       {
        "t": "5"
       },
       {
        "t": "6.274k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Nguyễn Thị Mẫu 19 CSKH",
      "so": "30 tr",
      "phu": "Team CSKH Hà Nội 2 · 15 đơn · TB 2.031k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000055&dept=cskh",
      "nhom": "Team CSKH Hà Nội 2",
      "c": [
       {
        "t": "30 tr"
       },
       {
        "t": "15"
       },
       {
        "t": "2.031k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Đỗ Minh Giả Lập 23 CSKH",
      "so": "30 tr",
      "phu": "Team CSKH Hà Nội 2 · 3 đơn · TB 9.982k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000059&dept=cskh",
      "nhom": "Team CSKH Hà Nội 2",
      "c": [
       {
        "t": "30 tr"
       },
       {
        "t": "3"
       },
       {
        "t": "9.982k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Trần Văn Ví Dụ 32 CSKH",
      "so": "26 tr",
      "phu": "Team CSKH Hà Nội 1 · 8 đơn · TB 3.279k/đơn · đơn cũ +9 tr",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000068&dept=cskh",
      "nhom": "Team CSKH Hà Nội 1",
      "c": [
       {
        "t": "26 tr"
       },
       {
        "t": "8"
       },
       {
        "t": "3.279k"
       },
       {
        "t": "+9 tr"
       }
      ]
     },
     {
      "ten": "Vũ Thị Hình Mẫu Dài 18 CSKH",
      "so": "26 tr",
      "phu": "Team CSKH Hà Nội 1 · 14 đơn · TB 1.870k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000054&dept=cskh",
      "nhom": "Team CSKH Hà Nội 1",
      "c": [
       {
        "t": "26 tr"
       },
       {
        "t": "14"
       },
       {
        "t": "1.870k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Lê Hoàng Ảo 15 CSKH",
      "so": "25 tr",
      "phu": "Team CSKH Hà Nội 2 · 6 đơn · TB 4.115k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000051&dept=cskh",
      "nhom": "Team CSKH Hà Nội 2",
      "c": [
       {
        "t": "25 tr"
       },
       {
        "t": "6"
       },
       {
        "t": "4.115k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Trần Văn Ví Dụ 20 CSKH",
      "so": "23 tr",
      "phu": "Team CSKH Hà Nội 1 · 15 đơn · TB 1.562k/đơn · đơn cũ +8 tr",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000056&dept=cskh",
      "nhom": "Team CSKH Hà Nội 1",
      "c": [
       {
        "t": "23 tr"
       },
       {
        "t": "15"
       },
       {
        "t": "1.562k"
       },
       {
        "t": "+8 tr"
       }
      ]
     },
     {
      "ten": "Đỗ Minh Giả Lập 29 CSKH",
      "so": "23 tr",
      "phu": "Team CSKH Hà Nội 2 · 5 đơn · TB 4.649k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000065&dept=cskh",
      "nhom": "Team CSKH Hà Nội 2",
      "c": [
       {
        "t": "23 tr"
       },
       {
        "t": "5"
       },
       {
        "t": "4.649k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Phạm Thị Thử Nghiệm 22 CSKH",
      "so": "21 tr",
      "phu": "Team CSKH Hà Nội 1 · 12 đơn · TB 1.753k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000058&dept=cskh",
      "nhom": "Team CSKH Hà Nội 1",
      "c": [
       {
        "t": "21 tr"
       },
       {
        "t": "12"
       },
       {
        "t": "1.753k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Vũ Thị Hình Mẫu Dài 6 CSKH",
      "so": "20 tr",
      "phu": "Team CSKH Hà Nội 1 · 13 đơn · TB 1.517k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000042&dept=cskh",
      "nhom": "Team CSKH Hà Nội 1",
      "c": [
       {
        "t": "20 tr"
       },
       {
        "t": "13"
       },
       {
        "t": "1.517k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Trần Văn Ví Dụ 14 CSKH",
      "so": "19 tr",
      "phu": "Team CSKH Hà Nội 1 · 5 đơn · TB 3.850k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000050&dept=cskh",
      "nhom": "Team CSKH Hà Nội 1",
      "c": [
       {
        "t": "19 tr"
       },
       {
        "t": "5"
       },
       {
        "t": "3.850k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Phạm Thị Thử Nghiệm 10 CSKH",
      "so": "19 tr",
      "phu": "Team CSKH Hà Nội 1 · 10 đơn · TB 1.865k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000046&dept=cskh",
      "nhom": "Team CSKH Hà Nội 1",
      "c": [
       {
        "t": "19 tr"
       },
       {
        "t": "10"
       },
       {
        "t": "1.865k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Đỗ Minh Giả Lập 11 CSKH",
      "so": "18 tr",
      "phu": "Team CSKH Hà Nội 2 · 13 đơn · TB 1.400k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000047&dept=cskh",
      "nhom": "Team CSKH Hà Nội 2",
      "c": [
       {
        "t": "18 tr"
       },
       {
        "t": "13"
       },
       {
        "t": "1.400k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Vũ Thị Hình Mẫu Dài 30 CSKH",
      "so": "17 tr",
      "phu": "Team CSKH Hà Nội 1 · 16 đơn · TB 1.043k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000066&dept=cskh",
      "nhom": "Team CSKH Hà Nội 1",
      "c": [
       {
        "t": "17 tr"
       },
       {
        "t": "16"
       },
       {
        "t": "1.043k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Đỗ Minh Giả Lập 17 CSKH",
      "so": "16 tr",
      "phu": "Team CSKH Hà Nội 2 · 3 đơn · TB 5.292k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000053&dept=cskh",
      "nhom": "Team CSKH Hà Nội 2",
      "c": [
       {
        "t": "16 tr"
       },
       {
        "t": "3"
       },
       {
        "t": "5.292k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Nguyễn Thị Mẫu 31 CSKH",
      "so": "16 tr",
      "phu": "Team CSKH Hà Nội 2 · 11 đơn · TB 1.425k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000067&dept=cskh",
      "nhom": "Team CSKH Hà Nội 2",
      "c": [
       {
        "t": "16 tr"
       },
       {
        "t": "11"
       },
       {
        "t": "1.425k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Lê Hoàng Ảo 33 CSKH",
      "so": "15 tr",
      "phu": "Team CSKH Hà Nội 2 · 3 đơn · TB 5.164k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000069&dept=cskh",
      "nhom": "Team CSKH Hà Nội 2",
      "c": [
       {
        "t": "15 tr"
       },
       {
        "t": "3"
       },
       {
        "t": "5.164k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Vũ Thị Hình Mẫu Dài 12 CSKH",
      "so": "14 tr",
      "phu": "Team CSKH Hà Nội 1 · 13 đơn · TB 1.067k/đơn · đơn cũ +7 tr",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000048&dept=cskh",
      "nhom": "Team CSKH Hà Nội 1",
      "c": [
       {
        "t": "14 tr"
       },
       {
        "t": "13"
       },
       {
        "t": "1.067k"
       },
       {
        "t": "+7 tr"
       }
      ]
     },
     {
      "ten": "Phạm Thị Thử Nghiệm 16 CSKH",
      "so": "10 tr",
      "phu": "Team CSKH Hà Nội 1 · 11 đơn · TB 916k/đơn · đơn cũ +7 tr",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000052&dept=cskh",
      "nhom": "Team CSKH Hà Nội 1",
      "c": [
       {
        "t": "10 tr"
       },
       {
        "t": "11"
       },
       {
        "t": "916k"
       },
       {
        "t": "+7 tr"
       }
      ]
     },
     {
      "ten": "Phạm Thị Thử Nghiệm 34 CSKH",
      "so": "10 tr",
      "phu": "Team CSKH Hà Nội 1 · 13 đơn · TB 762k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000070&dept=cskh",
      "nhom": "Team CSKH Hà Nội 1",
      "c": [
       {
        "t": "10 tr"
       },
       {
        "t": "13"
       },
       {
        "t": "762k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Phạm Thị Thử Nghiệm 4 CSKH",
      "so": "9 tr",
      "phu": "Team CSKH Hà Nội 1 · 11 đơn · TB 817k/đơn · đơn cũ +6 tr",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000040&dept=cskh",
      "nhom": "Team CSKH Hà Nội 1",
      "c": [
       {
        "t": "9 tr"
       },
       {
        "t": "11"
       },
       {
        "t": "817k"
       },
       {
        "t": "+6 tr"
       }
      ]
     },
     {
      "ten": "Trần Văn Ví Dụ 8 CSKH",
      "so": "9 tr",
      "phu": "Team CSKH Hà Nội 1 · 8 đơn · TB 1.077k/đơn · đơn cũ +6 tr",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000044&dept=cskh",
      "nhom": "Team CSKH Hà Nội 1",
      "c": [
       {
        "t": "9 tr"
       },
       {
        "t": "8"
       },
       {
        "t": "1.077k"
       },
       {
        "t": "+6 tr"
       }
      ]
     },
     {
      "ten": "Lê Hoàng Ảo 9 CSKH",
      "so": "8 tr",
      "phu": "Team CSKH Hà Nội 2 · 11 đơn · TB 726k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000045&dept=cskh",
      "nhom": "Team CSKH Hà Nội 2",
      "c": [
       {
        "t": "8 tr"
       },
       {
        "t": "11"
       },
       {
        "t": "726k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Vũ Thị Hình Mẫu Dài 24 CSKH",
      "so": "7 tr",
      "phu": "Team CSKH Hà Nội 1 · 3 đơn · TB 2.360k/đơn · đơn cũ +8 tr",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000060&dept=cskh",
      "nhom": "Team CSKH Hà Nội 1",
      "c": [
       {
        "t": "7 tr"
       },
       {
        "t": "3"
       },
       {
        "t": "2.360k"
       },
       {
        "t": "+8 tr"
       }
      ]
     },
     {
      "ten": "Đỗ Minh Giả Lập 5 CSKH",
      "so": "7 tr",
      "phu": "Team CSKH Hà Nội 2 · 9 đơn · TB 785k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000041&dept=cskh",
      "nhom": "Team CSKH Hà Nội 2",
      "c": [
       {
        "t": "7 tr"
       },
       {
        "t": "9"
       },
       {
        "t": "785k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Phạm Thị Thử Nghiệm 28 CSKH",
      "so": "7 tr",
      "phu": "Team CSKH Hà Nội 1 · 5 đơn · TB 1.402k/đơn · đơn cũ +8 tr",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000064&dept=cskh",
      "nhom": "Team CSKH Hà Nội 1",
      "c": [
       {
        "t": "7 tr"
       },
       {
        "t": "5"
       },
       {
        "t": "1.402k"
       },
       {
        "t": "+8 tr"
       }
      ]
     },
     {
      "ten": "Nguyễn Thị Mẫu 25 CSKH",
      "so": "6 tr",
      "phu": "Team CSKH Hà Nội 2 · 3 đơn · TB 2.082k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000061&dept=cskh",
      "nhom": "Team CSKH Hà Nội 2",
      "c": [
       {
        "t": "6 tr"
       },
       {
        "t": "3"
       },
       {
        "t": "2.082k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Nguyễn Thị Mẫu 13 CSKH",
      "so": "4 tr",
      "phu": "Team CSKH Hà Nội 2 · 6 đơn · TB 630k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000049&dept=cskh",
      "nhom": "Team CSKH Hà Nội 2",
      "c": [
       {
        "t": "4 tr"
       },
       {
        "t": "6"
       },
       {
        "t": "630k"
       },
       {
        "t": "–"
       }
      ]
     },
     {
      "ten": "Lê Hoàng Ảo 21 CSKH",
      "so": "4 tr",
      "phu": "Team CSKH Hà Nội 2 · 13 đơn · TB 289k/đơn",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000057&dept=cskh",
      "nhom": "Team CSKH Hà Nội 2",
      "c": [
       {
        "t": "4 tr"
       },
       {
        "t": "13"
       },
       {
        "t": "289k"
       },
       {
        "t": "–"
       }
      ]
     }
    ],
    "hien": 5,
    "ghiChu": "Còn 1 dòng, xem ở trang CSKH",
    "cot": [
     "Nhân viên",
     "Doanh thu",
     "Đơn",
     "TB đơn",
     "Đơn cũ"
    ],
    "tab": "Nhân viên"
   }
  ],
  "nut": [
   {
    "ten": "Mở trang CSKH",
    "den": "app://cskh?period=today&ngay=2026-12-23"
   }
  ],
  "ghiChu": "Đơn: đơn chốt của nhân viên CSKH. CSKH không xét tỉ lệ chốt. Chốt đơn cũ: đơn tạo trước hôm nay, chốt trong khung giờ báo cáo; POS tính vào hôm nay, không cộng vào doanh thu ở trên."
 },
 "thatMkt": {
  "v": 1,
  "loai": "mkt",
  "ngay": "2026-12-23",
  "tieuDe": "Báo cáo Marketing 15h thứ Tư 23/12",
  "phu": "Số từ 0h tới 15h, so cùng giờ hôm qua",
  "muc": [
   {
    "id": "so",
    "kieu": "o",
    "ten": "Số chính",
    "o": [
     {
      "nhan": "DT New",
      "so": "232 tr",
      "lech": "−18 tr",
      "sac": "xau",
      "phu": "KPI tháng 81% · 5 tỷ/6,2 tỷ",
      "den": "app://mkt?period=today&ngay=2026-12-23",
      "tt": "theo-doi",
      "kpi": {
       "dat": 80.6,
       "can": 74.2,
       "t": "5 tỷ/6,2 tỷ"
      }
     },
     {
      "nhan": "Số new",
      "so": "880",
      "lech": "−30",
      "sac": "xau",
      "phu": "GENTA 310 · MYCOS 240 · HH2 180 · APEX 90 · DOXY 60",
      "den": "app://mkt?period=today&ngay=2026-12-23",
      "tt": "theo-doi"
     },
     {
      "nhan": "Tỉ lệ chốt",
      "so": "38,5%",
      "phu": "đơn New chốt ÷ số new",
      "do": true,
      "den": "app://mkt?period=today&ngay=2026-12-23",
      "tt": "xau",
      "ly": "dưới 40%"
     },
     {
      "nhan": "Chi phí QC",
      "so": "96 tr",
      "phu": "41% DT New",
      "den": "app://mkt?period=today&ngay=2026-12-23"
     }
    ]
   },
   {
    "id": "chu-y",
    "kieu": "chu-y",
    "ten": "Cần kèm",
    "dong": [
     {
      "t": "Lê Hoàng Ảo 15 MKT (Team MKT 2): chốt 31% trên 84 số new",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000093&dept=mkt",
      "ten": "Lê Hoàng Ảo 15 MKT",
      "nhom": "Team MKT 2",
      "so": "31% / 84 số new"
     },
     {
      "t": "Lê Hoàng Ảo 3 MKT (Team MKT 2): chốt 31% trên 29 số new",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000081&dept=mkt",
      "ten": "Lê Hoàng Ảo 3 MKT",
      "nhom": "Team MKT 2",
      "so": "31% / 29 số new"
     },
     {
      "t": "Nguyễn Thị Mẫu 13 MKT (Team MKT 2): chốt 35% trên 62 số new",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000091&dept=mkt",
      "ten": "Nguyễn Thị Mẫu 13 MKT",
      "nhom": "Team MKT 2",
      "so": "35% / 62 số new"
     },
     {
      "t": "Lê Hoàng Ảo 9 MKT (Team MKT 2): chốt 36% trên 90 số new",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000087&dept=mkt",
      "ten": "Lê Hoàng Ảo 9 MKT",
      "nhom": "Team MKT 2",
      "so": "36% / 90 số new"
     },
     {
      "t": "Vũ Thị Hình Mẫu Dài 6 MKT (Team MKT 1): chốt 37% trên 46 số new",
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000084&dept=mkt",
      "ten": "Vũ Thị Hình Mẫu Dài 6 MKT",
      "nhom": "Team MKT 1",
      "so": "37% / 46 số new"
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
      "so": "110 tr",
      "phu": "Chi 38 tr · 360 số new (+20) · GENTA 100 · MYCOS 80",
      "lech": "+14 tr",
      "sac": "tot",
      "chip": {
       "t": "Chốt 44,4%"
      },
      "den": "app://mkt?period=today&ngay=2026-12-23",
      "tt": "tot",
      "c": [
       {
        "t": "110 tr"
       },
       {
        "t": "+14 tr",
        "sac": "tot"
       },
       {
        "t": "38 tr"
       },
       {
        "t": "360"
       },
       {
        "t": "44,4%"
       }
      ]
     },
     {
      "ten": "Team MKT 2",
      "so": "82 tr",
      "phu": "Chi 31 tr · 300 số new (−30) · GENTA 101 · MYCOS 80",
      "lech": "−17 tr",
      "sac": "xau",
      "chip": {
       "t": "Chốt 35,0%",
       "xau": true
      },
      "den": "app://mkt?period=today&ngay=2026-12-23",
      "tt": "xau",
      "c": [
       {
        "t": "82 tr"
       },
       {
        "t": "−17 tr",
        "sac": "theo-doi"
       },
       {
        "t": "31 tr"
       },
       {
        "t": "300"
       },
       {
        "t": "35,0%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Team MKT Thuỷ Sản",
      "so": "40 tr",
      "phu": "Chi 22 tr · 190 số new (−10) · GENTA 102 · MYCOS 80",
      "lech": "−15 tr",
      "sac": "xau",
      "chip": {
       "t": "Chốt 36,8%",
       "xau": true
      },
      "den": "app://mkt?period=today&ngay=2026-12-23",
      "tt": "xau",
      "c": [
       {
        "t": "40 tr"
       },
       {
        "t": "−15 tr",
        "sac": "theo-doi"
       },
       {
        "t": "22 tr"
       },
       {
        "t": "190"
       },
       {
        "t": "36,8%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Team MKT Mới",
      "so": "0",
      "phu": "Chi 5 tr · 30 số new · GENTA 103 · MYCOS 80",
      "chip": {
       "t": "Chốt 13,3%",
       "xau": true
      },
      "den": "app://mkt?period=today&ngay=2026-12-23",
      "tt": "xau",
      "c": [
       {
        "t": "0"
       },
       {
        "t": "–"
       },
       {
        "t": "5 tr"
       },
       {
        "t": "30"
       },
       {
        "t": "13,3%",
        "nen": true
       }
      ]
     }
    ],
    "cot": [
     "Team",
     "DT New",
     "So hôm qua",
     "Chi",
     "Số new",
     "Chốt"
    ],
    "tab": "Team"
   },
   {
    "id": "san-pham",
    "kieu": "dong",
    "ten": "Tỉ lệ chốt theo sản phẩm",
    "dong": [
     {
      "ten": "Sản phẩm mẫu A gói 100g",
      "so": "20 đơn",
      "phu": "60 số new · Chi 4 tr",
      "chip": {
       "t": "Chốt 33,3%",
       "xau": true
      },
      "den": "app://mkt?period=today&ngay=2026-12-23",
      "tt": "xau",
      "c": [
       {
        "t": "20"
       },
       {
        "t": "60"
       },
       {
        "t": "4 tr"
       },
       {
        "t": "33,3%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Sản phẩm mẫu B gói 1kg",
      "so": "29 đơn",
      "phu": "85 số new · Chi 7 tr",
      "chip": {
       "t": "Chốt 34,1%",
       "xau": true
      },
      "den": "app://mkt?period=today&ngay=2026-12-23",
      "tt": "xau",
      "c": [
       {
        "t": "29"
       },
       {
        "t": "85"
       },
       {
        "t": "7 tr"
       },
       {
        "t": "34,1%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Sản phẩm mẫu C chai 500ml *",
      "so": "38 đơn",
      "phu": "110 số new · Chi 10 tr",
      "chip": {
       "t": "Chốt 34,5%",
       "xau": true
      },
      "den": "app://mkt?period=today&ngay=2026-12-23",
      "tt": "xau",
      "c": [
       {
        "t": "38"
       },
       {
        "t": "110"
       },
       {
        "t": "10 tr"
       },
       {
        "t": "34,5%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Sản phẩm mẫu D can 1 lít",
      "so": "47 đơn",
      "phu": "135 số new · Chi 13 tr",
      "chip": {
       "t": "Chốt 34,8%",
       "xau": true
      },
      "den": "app://mkt?period=today&ngay=2026-12-23",
      "tt": "xau",
      "c": [
       {
        "t": "47"
       },
       {
        "t": "135"
       },
       {
        "t": "13 tr"
       },
       {
        "t": "34,8%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Sản phẩm mẫu E bộ đôi",
      "so": "56 đơn",
      "phu": "160 số new · Chi 16 tr",
      "chip": {
       "t": "Chốt 35,0%",
       "xau": true
      },
      "den": "app://mkt?period=today&ngay=2026-12-23",
      "tt": "xau",
      "c": [
       {
        "t": "56"
       },
       {
        "t": "160"
       },
       {
        "t": "16 tr"
       },
       {
        "t": "35,0%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Sản phẩm mẫu F gói 250g",
      "so": "65 đơn",
      "phu": "185 số new · Chi 19 tr",
      "chip": {
       "t": "Chốt 35,1%",
       "xau": true
      },
      "den": "app://mkt?period=today&ngay=2026-12-23",
      "tt": "xau",
      "c": [
       {
        "t": "65"
       },
       {
        "t": "185"
       },
       {
        "t": "19 tr"
       },
       {
        "t": "35,1%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Sản phẩm mẫu G men vi sinh",
      "so": "74 đơn",
      "phu": "210 số new · Chi 22 tr",
      "chip": {
       "t": "Chốt 35,2%",
       "xau": true
      },
      "den": "app://mkt?period=today&ngay=2026-12-23",
      "tt": "xau",
      "c": [
       {
        "t": "74"
       },
       {
        "t": "210"
       },
       {
        "t": "22 tr"
       },
       {
        "t": "35,2%",
        "nen": true
       }
      ]
     }
    ],
    "hien": 6,
    "ghiChu": "Số new chia theo sản phẩm marketer chạy, là số ước tính · * theo ngày gần nhất có chi phí · Một SĐT về từ nhiều team thì tính cho từng team, nên cộng các team có thể lớn hơn tổng. Số ảo dùng để thử chữ dài.",
    "cot": [
     "Sản phẩm",
     "Đơn chốt",
     "Số new",
     "Chi",
     "Chốt"
    ],
    "tab": "Sản phẩm"
   },
   {
    "id": "nguoi",
    "kieu": "dong",
    "ten": "Từng marketer",
    "dong": [
     {
      "ten": "Vũ Thị Hình Mẫu Dài 12 MKT",
      "so": "34 tr",
      "phu": "Team MKT 1 · 98 số new · Chi 10 tr",
      "chip": {
       "t": "Chốt 37,8%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000090&dept=mkt",
      "tt": "xau",
      "nhom": "Team MKT 1",
      "c": [
       {
        "t": "34 tr"
       },
       {
        "t": "98"
       },
       {
        "t": "10 tr"
       },
       {
        "t": "37,8%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Nguyễn Thị Mẫu 13 MKT",
      "so": "33 tr",
      "phu": "Team MKT 2 · 62 số new · Chi 11 tr",
      "chip": {
       "t": "Chốt 35,5%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000091&dept=mkt",
      "tt": "xau",
      "nhom": "Team MKT 2",
      "c": [
       {
        "t": "33 tr"
       },
       {
        "t": "62"
       },
       {
        "t": "11 tr"
       },
       {
        "t": "35,5%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Trần Văn Ví Dụ 2 MKT",
      "so": "32 tr",
      "phu": "Team MKT 1 · 106 số new · Chi 3 tr",
      "chip": {
       "t": "Chốt 40,6%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000080&dept=mkt",
      "nhom": "Team MKT 1",
      "c": [
       {
        "t": "32 tr"
       },
       {
        "t": "106"
       },
       {
        "t": "3 tr"
       },
       {
        "t": "40,6%"
       }
      ]
     },
     {
      "ten": "Nguyễn Thị Mẫu 7 MKT",
      "so": "32 tr",
      "phu": "Team MKT 2 · 26 số new · Chi 4 tr",
      "chip": {
       "t": "Chốt 50,0%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000085&dept=mkt",
      "nhom": "Team MKT 2",
      "c": [
       {
        "t": "32 tr"
       },
       {
        "t": "26"
       },
       {
        "t": "4 tr"
       },
       {
        "t": "50,0%"
       }
      ]
     },
     {
      "ten": "Trần Văn Ví Dụ 14 MKT",
      "so": "30 tr",
      "phu": "Team MKT 1 · 25 số new · Chi 5 tr",
      "chip": {
       "t": "Chốt 48,0%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000092&dept=mkt",
      "nhom": "Team MKT 1",
      "c": [
       {
        "t": "30 tr"
       },
       {
        "t": "25"
       },
       {
        "t": "5 tr"
       },
       {
        "t": "48,0%"
       }
      ]
     },
     {
      "ten": "Trần Văn Ví Dụ 8 MKT",
      "so": "30 tr",
      "phu": "Team MKT 1 · 87 số new · Chi 6 tr",
      "chip": {
       "t": "Chốt 54,0%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000086&dept=mkt",
      "nhom": "Team MKT 1",
      "c": [
       {
        "t": "30 tr"
       },
       {
        "t": "87"
       },
       {
        "t": "6 tr"
       },
       {
        "t": "54,0%"
       }
      ]
     },
     {
      "ten": "Lê Hoàng Ảo 15 MKT",
      "so": "28 tr",
      "phu": "Team MKT 2 · 84 số new · Chi 11 tr",
      "chip": {
       "t": "Chốt 31,0%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000093&dept=mkt",
      "tt": "xau",
      "nhom": "Team MKT 2",
      "c": [
       {
        "t": "28 tr"
       },
       {
        "t": "84"
       },
       {
        "t": "11 tr"
       },
       {
        "t": "31,0%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Phạm Thị Thử Nghiệm 4 MKT",
      "so": "23 tr",
      "phu": "Team MKT 1 · 25 số new · Chi 4 tr",
      "chip": {
       "t": "Chốt 40,0%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000082&dept=mkt",
      "nhom": "Team MKT 1",
      "c": [
       {
        "t": "23 tr"
       },
       {
        "t": "25"
       },
       {
        "t": "4 tr"
       },
       {
        "t": "40,0%"
       }
      ]
     },
     {
      "ten": "Đỗ Minh Giả Lập 11 MKT",
      "so": "23 tr",
      "phu": "Team MKT 2 · 83 số new · Chi 8 tr",
      "chip": {
       "t": "Chốt 47,0%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000089&dept=mkt",
      "nhom": "Team MKT 2",
      "c": [
       {
        "t": "23 tr"
       },
       {
        "t": "83"
       },
       {
        "t": "8 tr"
       },
       {
        "t": "47,0%"
       }
      ]
     },
     {
      "ten": "Lê Hoàng Ảo 3 MKT",
      "so": "22 tr",
      "phu": "Team MKT 2 · 29 số new · Chi 4 tr",
      "chip": {
       "t": "Chốt 31,0%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000081&dept=mkt",
      "tt": "xau",
      "nhom": "Team MKT 2",
      "c": [
       {
        "t": "22 tr"
       },
       {
        "t": "29"
       },
       {
        "t": "4 tr"
       },
       {
        "t": "31,0%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Lê Hoàng Ảo 9 MKT",
      "so": "21 tr",
      "phu": "Team MKT 2 · 90 số new · Chi 8 tr",
      "chip": {
       "t": "Chốt 35,6%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000087&dept=mkt",
      "tt": "xau",
      "nhom": "Team MKT 2",
      "c": [
       {
        "t": "21 tr"
       },
       {
        "t": "90"
       },
       {
        "t": "8 tr"
       },
       {
        "t": "35,6%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Phạm Thị Thử Nghiệm 10 MKT",
      "so": "19 tr",
      "phu": "Team MKT 1 · 55 số new · Chi 6 tr",
      "chip": {
       "t": "Chốt 41,8%"
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000088&dept=mkt",
      "nhom": "Team MKT 1",
      "c": [
       {
        "t": "19 tr"
       },
       {
        "t": "55"
       },
       {
        "t": "6 tr"
       },
       {
        "t": "41,8%"
       }
      ]
     },
     {
      "ten": "Đỗ Minh Giả Lập 5 MKT",
      "so": "6 tr",
      "phu": "Team MKT 2 · 61 số new · Chi 11 tr",
      "chip": {
       "t": "Chốt 37,7%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000083&dept=mkt",
      "tt": "xau",
      "nhom": "Team MKT 2",
      "c": [
       {
        "t": "6 tr"
       },
       {
        "t": "61"
       },
       {
        "t": "11 tr"
       },
       {
        "t": "37,7%",
        "nen": true
       }
      ]
     },
     {
      "ten": "Vũ Thị Hình Mẫu Dài 6 MKT",
      "so": "4 tr",
      "phu": "Team MKT 1 · 46 số new · Chi 2 tr",
      "chip": {
       "t": "Chốt 37,0%",
       "xau": true
      },
      "den": "app://nhan-vien?period=today&ngay=2026-12-23&id=aaaaaaaa-0000-4000-8000-abcdef000084&dept=mkt",
      "tt": "xau",
      "nhom": "Team MKT 1",
      "c": [
       {
        "t": "4 tr"
       },
       {
        "t": "46"
       },
       {
        "t": "2 tr"
       },
       {
        "t": "37,0%",
        "nen": true
       }
      ]
     }
    ],
    "hien": 5,
    "cot": [
     "Marketer",
     "DT New",
     "Số new",
     "Chi",
     "Chốt"
    ],
    "tab": "Marketer"
   }
  ],
  "nut": [
   {
    "ten": "Mở trang Marketing",
    "den": "app://mkt?period=today&ngay=2026-12-23"
   }
  ],
  "ghiChu": "DT New: doanh thu đơn New. Số new: số điện thoại mới chia cho Sale. Đỏ: chốt dưới 40% (từ 20 số new)."
 },
 "thatVandon": {
  "v": 1,
  "loai": "vandon",
  "ngay": "2026-12-23",
  "tieuDe": "Báo cáo Vận đơn 15h thứ Tư 23/12",
  "phu": "Số từ 0h tới 15h, số tháng tính từ 01/12",
  "muc": [
   {
    "id": "so",
    "kieu": "o",
    "ten": "Số chính",
    "o": [
     {
      "nhan": "Đơn chuyển đi hôm nay",
      "so": "410",
      "phu": "Doanh số chuyển đi 980 tr",
      "den": "app://van-don?period=today&ngay=2026-12-23"
     },
     {
      "nhan": "Đơn chuyển đi (tháng)",
      "so": "12.412",
      "phu": "từ 01/12",
      "den": "app://van-don?period=month&ngay=2026-12-23"
     },
     {
      "nhan": "Doanh số chuyển đi (tháng)",
      "so": "22 tỷ",
      "phu": "từ 01/12",
      "den": "app://van-don?period=month&ngay=2026-12-23"
     },
     {
      "nhan": "Hoàn (tháng)",
      "so": "620",
      "phu": "5,0% đơn đi của Sale",
      "den": "app://don?period=month&ngay=2026-12-23&group=di-hoan&basis=confirmed&team=sale"
     },
     {
      "nhan": "Hủy (tháng)",
      "so": "680",
      "phu": "5,5% đơn đi của Sale",
      "do": true,
      "den": "app://don?period=month&ngay=2026-12-23&group=di-huy&basis=confirmed&team=sale",
      "tt": "xau",
      "ly": "từ 5% là đỏ"
     }
    ]
   },
   {
    "id": "du-an",
    "kieu": "dong",
    "ten": "Theo dự án, từ 01/12",
    "dong": [
     {
      "ten": "MGT - GENTADOX",
      "so": "1.600 đơn",
      "phu": "Sale 900 · CSKH 700 · 2,1 tỷ",
      "den": "app://van-don?period=month&ngay=2026-12-23&pos=sieu-vo-gao",
      "ngan": "Gentadox",
      "c": [
       {
        "t": "1.600"
       },
       {
        "t": "900"
       },
       {
        "t": "700"
       },
       {
        "t": "0"
       },
       {
        "t": "2,1 tỷ"
       }
      ]
     },
     {
      "ten": "MGT - APEX",
      "so": "1.812 đơn",
      "phu": "Sale 1.010 · CSKH 790 · Khác 12 · 2,5 tỷ",
      "den": "app://van-don?period=month&ngay=2026-12-23&pos=mgt-apex",
      "ngan": "Apex",
      "c": [
       {
        "t": "1.812"
       },
       {
        "t": "1.010"
       },
       {
        "t": "790"
       },
       {
        "t": "12"
       },
       {
        "t": "2,5 tỷ"
       }
      ]
     },
     {
      "ten": "MGT - THUỶ SẢN",
      "so": "2.000 đơn",
      "phu": "Sale 1.120 · CSKH 880 · 2,9 tỷ",
      "den": "app://van-don?period=month&ngay=2026-12-23&pos=thuy-san",
      "ngan": "Thuỷ sản",
      "c": [
       {
        "t": "2.000"
       },
       {
        "t": "1.120"
       },
       {
        "t": "880"
       },
       {
        "t": "0"
       },
       {
        "t": "2,9 tỷ"
       }
      ]
     },
     {
      "ten": "MGT - DOXY TYLO",
      "so": "2.200 đơn",
      "phu": "Sale 1.230 · CSKH 970 · 3,3 tỷ",
      "den": "app://van-don?period=month&ngay=2026-12-23&pos=bio-nano",
      "ngan": "Doxy Tylo",
      "c": [
       {
        "t": "2.200"
       },
       {
        "t": "1.230"
       },
       {
        "t": "970"
       },
       {
        "t": "0"
       },
       {
        "t": "3,3 tỷ"
       }
      ]
     },
     {
      "ten": "MGT - MEGAROOT",
      "so": "2.400 đơn",
      "phu": "Sale 1.340 · CSKH 1.060 · 3,7 tỷ",
      "den": "app://van-don?period=month&ngay=2026-12-23&pos=megaroot",
      "ngan": "Megaroot",
      "c": [
       {
        "t": "2.400"
       },
       {
        "t": "1.340"
       },
       {
        "t": "1.060"
       },
       {
        "t": "0"
       },
       {
        "t": "3,7 tỷ"
       }
      ]
     },
     {
      "ten": "MGT - MYCOS SUIS",
      "so": "2.600 đơn",
      "phu": "Sale 1.450 · CSKH 1.150 · 4,1 tỷ",
      "den": "app://van-don?period=month&ngay=2026-12-23&pos=oxytetra",
      "ngan": "Mycos Suis",
      "c": [
       {
        "t": "2.600"
       },
       {
        "t": "1.450"
       },
       {
        "t": "1.150"
       },
       {
        "t": "0"
       },
       {
        "t": "4,1 tỷ"
       }
      ]
     },
     {
      "ten": "MGT - HÔ HẤP & COMBO 2",
      "so": "2.800 đơn",
      "phu": "Sale 1.560 · CSKH 1.240 · 4,5 tỷ",
      "den": "app://van-don?period=month&ngay=2026-12-23&pos=ho-hap-combo-2",
      "ngan": "Hô hấp 2",
      "c": [
       {
        "t": "2.800"
       },
       {
        "t": "1.560"
       },
       {
        "t": "1.240"
       },
       {
        "t": "0"
       },
       {
        "t": "4,5 tỷ"
       }
      ]
     }
    ],
    "ghiChu": "Khác gồm 12 đơn: Kho 12",
    "cot": [
     "Dự án",
     "Chuyển đi",
     "Sale",
     "CSKH",
     "Khác",
     "DS chuyển đi"
    ],
    "tab": "Dự án"
   },
   {
    "id": "hang",
    "kieu": "dong",
    "ten": "Theo hãng, trong khoảng giờ báo cáo",
    "dong": [
     {
      "ten": "Viettel Post",
      "so": "250 đơn",
      "phu": "61% · 600 tr",
      "den": "app://hang?period=today&ngay=2026-12-23&ma=VTP",
      "c": [
       {
        "t": "250"
       },
       {
        "t": "61%"
       },
       {
        "t": "600 tr"
       }
      ]
     },
     {
      "ten": "Shopee Express",
      "so": "120 đơn",
      "phu": "29% · 290 tr",
      "den": "app://hang?period=today&ngay=2026-12-23&ma=SPX",
      "c": [
       {
        "t": "120"
       },
       {
        "t": "29%"
       },
       {
        "t": "290 tr"
       }
      ]
     },
     {
      "ten": "GHN",
      "so": "40 đơn",
      "phu": "10%",
      "den": "app://hang?period=today&ngay=2026-12-23&ma=GHN",
      "c": [
       {
        "t": "40"
       },
       {
        "t": "10%"
       },
       {
        "t": "–"
       }
      ]
     }
    ],
    "cot": [
     "Hãng",
     "Chuyển đi",
     "Tỉ trọng",
     "DS chuyển đi"
    ],
    "tab": "Hãng"
   },
   {
    "id": "hang-thang",
    "kieu": "dong",
    "ten": "Theo hãng, từ 01/12",
    "dong": [
     {
      "ten": "Viettel Post",
      "so": "7.600 đơn",
      "phu": "Đã nhận 6.100 · Hoàn 380 · Hủy 410",
      "den": "app://hang?period=month&ngay=2026-12-23&ma=VTP",
      "c": [
       {
        "t": "7.600"
       },
       {
        "t": "6.100"
       },
       {
        "t": "380"
       },
       {
        "t": "410"
       }
      ]
     },
     {
      "ten": "Shopee Express",
      "so": "3.900 đơn",
      "phu": "Đã nhận 3.100 · Hoàn 200 · Hủy 230",
      "den": "app://hang?period=month&ngay=2026-12-23&ma=SPX",
      "c": [
       {
        "t": "3.900"
       },
       {
        "t": "3.100"
       },
       {
        "t": "200"
       },
       {
        "t": "230"
       }
      ]
     },
     {
      "ten": "GHN",
      "so": "900 đơn",
      "phu": "Đã nhận 700 · Hoàn 40 · Hủy 40",
      "den": "app://hang?period=month&ngay=2026-12-23&ma=GHN",
      "c": [
       {
        "t": "900"
       },
       {
        "t": "700"
       },
       {
        "t": "40"
       },
       {
        "t": "40"
       }
      ]
     }
    ],
    "cot": [
     "Hãng",
     "Chuyển đi",
     "Đã nhận",
     "Hoàn",
     "Hủy"
    ],
    "tab": "Hãng tháng"
   }
  ],
  "nut": [
   {
    "ten": "Mở trang Vận đơn",
    "den": "app://van-don?period=month&ngay=2026-12-23"
   }
  ],
  "ghiChu": "Đơn chuyển đi: đơn giao cho hãng vận chuyển lần đầu, theo ngày chuyển đi, số riêng của Vận đơn, không cộng vào doanh thu. Đã nhận, Hoàn, Hủy theo hãng là trạng thái hiện tại."
 }
}
"""#
}

/// Kiểm thử vẽ (chỉ Debug): MEGATECH_CARD_DUMP_B=<thư mục> vẽ từng tab của ba thẻ mẫu, sáng, tối, cỡ chữ lớn nhất, che số tiền,
/// rộng như máy 375 pt và 17 Pro Max (440 pt), rồi thoát.
enum BaoCaoDumpB {
    @MainActor static func runAndExit(_ dir: String) {
        var lines: [String] = []
        let ud = UserDefaults.standard
        let anCu = ud.bool(forKey: "thp_hide_money")
        let ui = BaoCaoUIState.shared
        for khoa in ["sale", "tong", "cu", "hon", "haiO", "thatTong", "thatSale", "thatCskh", "thatMkt", "thatVandon"] {
            guard let c = BaoCaoDemo.card(khoa), let r = c.baoCao else { lines.append("\(khoa) KHONG_DOC_DUOC"); continue }
            let tabs = r.tabs.isEmpty ? [nil] : r.tabs.map { Optional($0.id) }
            for (ti, tab) in tabs.enumerated() where khoa != "hon" || tab == "nguoi" || tab == "team" {
                let kieu: [(String, CGFloat, ColorScheme, DynamicTypeSize, Bool, Bool)] = [
                    ("375-sang", 375, .light, .large, false, false),
                    ("440-sang", 440, .light, .large, false, ti == 2 && khoa != "tong"),
                    ("375-toi", 375, .dark, .large, false, false),
                    ("375-chulon", 375, .light, .accessibility5, false, false),
                    ("375-cheso", 375, .light, .large, true, false),
                ]
                for (tag, w, scheme, size, an, chuThich) in kieu where !khoa.hasPrefix("that") || tag == "375-sang" || tag == "440-sang" || tag == "375-chulon" {
                    let mid = "dumpb-\(khoa)"
                    if let tab { ui.tab["\(mid)|tab"] = tab }
                    if chuThich { ui.chuThich.insert(mid) } else { ui.chuThich.remove(mid) }
                    ud.set(an, forKey: "thp_hide_money")
                    let v = BaoCaoCardView(card: c, report: r, messageId: mid, timeText: "15:00", onOpen: { _, _ in }, onForward: {})
                        .environment(\.dynamicTypeSize, size)
                        .environment(\.colorScheme, scheme)
                        // Đúng bề rộng thẻ trong phòng chat: màn hình trừ 14 pt mỗi bên (đo trên máy ảo).
                        .frame(width: w - 28)
                        .padding(14)
                        .background(scheme == .dark ? Color(hex: 0x08120F) : Color(hex: 0xF2F6F3))
                    let ren = ImageRenderer(content: v)
                    ren.scale = size.isAccessibilitySize ? 1.5 : 2
                    let name = "\(khoa)-\(ti + 1)-\(tab ?? "so")-\(tag).png"
                    if let png = ren.uiImage?.pngData() {
                        try? png.write(to: URL(fileURLWithPath: dir).appendingPathComponent(name))
                        lines.append("\(name) \(Int(ren.uiImage?.size.height ?? 0))")
                    } else { lines.append("\(name) LOI_VE") }
                }
            }
        }
        ud.set(anCu, forKey: "thp_hide_money")
        print("CARD_DUMP_B " + lines.joined(separator: " | "))
        print("CARD_DUMP_B DONE")
        exit(0)
    }
}
#endif
