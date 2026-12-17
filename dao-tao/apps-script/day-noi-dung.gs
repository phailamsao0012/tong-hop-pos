/**
 * MEGATECH · Web đào tạo Thú y 5 ngày (daotao.posmegatech.com)
 * Đẩy nội dung từ Google Sheet "MEGATECH TỔNG - THÚ Y" sang web đào tạo mà không cần mở quyền công khai file.
 *
 * Cách cài đặt (chỉ làm 1 lần):
 * 1. Mở Google Sheet → Tiện ích mở rộng → Apps Script → thêm tệp mới `DaoTaoThuy.gs` và dán toàn bộ mã này.
 * 2. Vào Cài đặt dự án (biểu tượng bánh răng) → Thuộc tính tập lệnh (Script Properties), thêm 2 thuộc tính:
 *    - DAO_TAO_URL       : https://daotao.posmegatech.com/api/sheet
 *    - DAO_TAO_SHEET_KEY : <khoá SHEET_KEY do quản trị hệ thống cấp>
 * 3. Chọn hàm `dtCaiDatTuDong` trên thanh công cụ → bấm Chạy → cấp quyền.
 * 4. Tải lại Google Sheet sẽ thấy menu "Đào tạo → Đẩy lên web ngay".
 */

var DT_GIOI_HAN_ANH_BYTE = 200 * 1024;

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Đào tạo')
    .addItem('Đẩy lên web ngay', 'dtDayLenWebNgay')
    .addItem('Cài tự động đẩy mỗi 1 giờ', 'dtCaiDatTuDong')
    .addToUi();
}

/** Chạy 1 lần để đặt lịch gửi tự động mỗi 1 giờ và gửi ngay bản đầu tiên. */
function dtCaiDatTuDong() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'dtDayNoiDung') {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('dtDayNoiDung').timeBased().everyHours(1).create();
  var kq = dtDayNoiDung();
  Logger.log(kq);
  return kq;
}

/** Gọi từ menu "Đào tạo → Đẩy lên web ngay". */
function dtDayLenWebNgay() {
  var ui = SpreadsheetApp.getUi();
  try {
    var kq = dtDayNoiDung();
    ui.alert('Đào tạo Megatech', kq, ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('Chưa đẩy được lên web', String(e && e.message ? e.message : e), ui.ButtonSet.OK);
  }
}

/** Thu thập toàn bộ các tab và đẩy sang POST /api/sheet. */
function dtDayNoiDung() {
  var props = PropertiesService.getScriptProperties();
  var url = (props.getProperty('DAO_TAO_URL') || '').trim();
  var key = (props.getProperty('DAO_TAO_SHEET_KEY') || '').trim();
  if (!url || !key) {
    throw new Error('Thiếu thuộc tính DAO_TAO_URL hoặc DAO_TAO_SHEET_KEY trong Script Properties.');
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tabs = [];

  ss.getSheets().forEach(function (sh) {
    var range = sh.getDataRange();
    var hang = range.getDisplayValues();
    if (!hang || hang.length === 0) return;

    var anh = dtDocAnhTrongTab(range);
    var mucTab = {
      ten: sh.getName(),
      gid: sh.getSheetId(),
      hang: hang,
    };
    if (anh.length > 0) {
      mucTab.anh = anh;
    }
    tabs.push(mucTab);
  });

  var payload = {
    file: {
      id: ss.getId(),
      ten: ss.getName(),
    },
    guiLuc: Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone() || 'Asia/Ho_Chi_Minh', "yyyy-MM-dd'T'HH:mm:ssXXX"),
    tabs: tabs,
  };

  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json; charset=utf-8',
    muteHttpExceptions: true,
    headers: {
      'X-Sheet-Key': key,
    },
    payload: JSON.stringify(payload),
  });

  var code = res.getResponseCode();
  var body = res.getContentText();
  if (code !== 200) {
    throw new Error('Máy chủ trả mã ' + code + ': ' + body);
  }
  return 'Đã đồng bộ ' + tabs.length + ' tab lên web đào tạo (' + body + ')';
}

/** Đọc CellImage trong ô nếu có: ưu tiên getContentUrl(), không có thì xuất ảnh nén ≤ 200 KB base64. */
function dtDocAnhTrongTab(range) {
  var ds = [];
  var values;
  try {
    values = range.getValues();
  } catch (_e) {
    return ds;
  }
  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    for (var c = 0; c < row.length; c++) {
      var val = row[c];
      if (!val || typeof val !== 'object') continue;
      if (typeof val.getContentUrl === 'function') {
        try {
          var link = val.getContentUrl();
          if (link && /^https?:\/\//i.test(link)) {
            ds.push({ hang: r + 1, cot: c + 1, url: link });
            continue;
          }
        } catch (_err) {
          /* thử lấy blob nén bên dưới */
        }
      }
      if (typeof val.getAs === 'function') {
        try {
          var blob = val.getAs('image/jpeg');
          var bytes = blob.getBytes();
          if (bytes && bytes.length > 0 && bytes.length <= DT_GIOI_HAN_ANH_BYTE) {
            ds.push({
              hang: r + 1,
              cot: c + 1,
              mime: 'image/jpeg',
              base64: Utilities.base64Encode(bytes),
            });
          }
        } catch (_err2) {
          /* bỏ qua nếu không trích xuất được */
        }
      }
    }
  }
  return ds;
}
