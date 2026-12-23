import SwiftUI

#if DEBUG
// Bản 23 (G): ba thẻ mẫu kiểu B, chép nguyên docs/plans/2026-12-23-nut-icon-app/mau-the-b.json (số ảo, tên ảo).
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
        guard let d = json.data(using: .utf8),
              let all = try? JSONDecoder().decode([String: Lenient<BaoCao>].self, from: d) else { return nil }
        return all[khoa]?.value
    }
    static func card(_ khoa: String) -> ZbsCardData? {
        guard let b = the(khoa) else { return nil }
        let ten = b.loai == "tong" ? "Bot Tổng quan" : "Bot Sale"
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
        for khoa in ["sale", "tong", "cu", "hon"] {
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
                for (tag, w, scheme, size, an, chuThich) in kieu {
                    let mid = "dumpb-\(khoa)"
                    if let tab { ui.tab["\(mid)|tab"] = tab }
                    if chuThich { ui.chuThich.insert(mid) } else { ui.chuThich.remove(mid) }
                    ud.set(an, forKey: "thp_hide_money")
                    let v = BaoCaoCardView(card: c, report: r, messageId: mid, timeText: "15:00", onOpen: { _, _ in }, onForward: {})
                        .environment(\.dynamicTypeSize, size)
                        .environment(\.colorScheme, scheme)
                        .frame(width: w - 24)
                        .padding(12)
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
