#!/bin/zsh
# Cài bản thử "M Test" lên iPhone qua wifi (anh Vũ 12/12/2026: mỗi lần sửa cài thẳng, không đẩy TestFlight liên tục).
# Bundle ID riêng vn.megatech.tonghoppos.test nên nằm song song với app MEGATECH từ TestFlight; biểu tượng có nhãn TEST.
# Ký bằng team trả phí (hồ sơ phát triển), bản Debug (thông báo đẩy môi trường sandbox). iPhone phải mở khoá, cùng wifi với Mac.
# Chạy: ./ios/cai-ban-test.sh          (iPhone thật)
#       ./ios/cai-ban-test.sh --sim    (máy ảo iPhone Air trên Mac, anh 13/12/2026 không dùng được iPhone; xem ở khung iOS Simulator)
#       Máy ảo vẫn ký (chạy cục bộ) để có quyền thông báo đẩy: Mac chip Apple nhận được thông báo APNs sandbox trên máy ảo.
set -e
cd "$(dirname "$0")/Megatech"
BUNDLE=vn.megatech.tonghoppos.test
OVR=(PRODUCT_BUNDLE_IDENTIFIER=$BUNDLE INFOPLIST_KEY_CFBundleDisplayName="M Test" ASSETCATALOG_COMPILER_APPICON_NAME=AppIcon-Test)
if [ "$1" = "--sim" ]; then
  SIM=${SIM_NAME:-iPhone Air}
  # Có thể có nhiều máy ảo cùng tên (vd iPhone Air iOS 26.3 và 27.2): chọn theo UDID, lấy iOS mới nhất (Mac báo 14/12/2026).
  UDID=$(xcrun simctl list devices available -j | /usr/bin/python3 -c '
import json,sys,re
name=sys.argv[1]; best=None
for rt,devs in json.load(sys.stdin)["devices"].items():
    m=re.search(r"iOS-(\d+)-(\d+)",rt)
    if not m: continue
    v=(int(m.group(1)),int(m.group(2)))
    for d in devs:
        if d["name"]==name and (best is None or v>best[0]): best=(v,d["udid"])
print(best[1] if best else "")' "$SIM")
  if [ -z "$UDID" ]; then echo "✗ Không thấy máy ảo $SIM."; exit 1; fi
  echo "→ Bật máy ảo $SIM ($UDID)…"
  xcrun simctl boot "$UDID" 2>/dev/null || true
  # Xcode 27 đổi Simulator.app thành Device Hub (com.apple.dt.Devices); mở cửa sổ để anh thấy máy ảo.
  open -b com.apple.dt.Devices 2>/dev/null || open -a Simulator 2>/dev/null || true
  APP=/tmp/mttest-sim/Build/Products/Debug-iphonesimulator/Megatech.app
  rm -rf "$APP"
  echo "→ Build bản M Test cho máy ảo…"
  xcodebuild -project Megatech.xcodeproj -scheme Megatech -configuration Debug -destination "platform=iOS Simulator,id=$UDID" \
    -derivedDataPath /tmp/mttest-sim -allowProvisioningUpdates "${OVR[@]}" \
    build > /tmp/mttest-build.log 2>&1 || { grep -E "error:" /tmp/mttest-build.log | head -20; echo "✗ Build lỗi (chi tiết /tmp/mttest-build.log), không cài."; exit 1; }
  xcrun simctl install "$UDID" "$APP"
  xcrun simctl launch "$UDID" $BUNDLE >/dev/null && echo "✓ Đã cài và mở M Test trên máy ảo $SIM."
  rm -rf /tmp/mttest-sim/Build/Intermediates.noindex
  exit 0
fi
echo "→ Tìm iPhone (cáp hoặc wifi)…"
# Đọc JSON thay vì cắt cột: tên máy có dấu hoặc Hostname trống làm lệch cột (Mac báo 15/12/2026).
xcrun devicectl list devices -j /tmp/mttest-dev.json >/dev/null 2>&1 || true
read DEV HW <<< "$(/usr/bin/python3 -c '
import json
try: d=json.load(open("/tmp/mttest-dev.json"))["result"]["devices"]
except Exception: d=[]
for x in d:
    hp=x.get("hardwareProperties",{}); cp=x.get("connectionProperties",{})
    if hp.get("platform")=="iOS" and hp.get("reality")=="physical" and cp.get("pairingState")=="paired":
        print(x.get("identifier",""), hp.get("udid","")); break
')"
if [ -z "$DEV" ]; then echo "✗ Không thấy iPhone. Mở khoá iPhone, cắm cáp hoặc cùng wifi với Mac (đã ghép đôi trong Xcode > Devices)."; exit 1; fi
# Build theo UDID phần cứng để Xcode tự đăng ký máy mới vào tài khoản dev và hồ sơ ký.
if [ -n "$HW" ]; then DEST="platform=iOS,id=$HW"; else DEST="generic/platform=iOS"; fi
APP=/tmp/mttest/Build/Products/Debug-iphoneos/Megatech.app
rm -rf "$APP"  # tránh cài nhầm bản cũ khi build lỗi
echo "→ Build bản M Test (1–3 phút)…"
xcodebuild -project Megatech.xcodeproj -scheme Megatech -configuration Debug -destination "$DEST" \
  -derivedDataPath /tmp/mttest -allowProvisioningUpdates -allowProvisioningDeviceRegistration \
  "${OVR[@]}" build > /tmp/mttest-build.log 2>&1 || { grep -E "error:" /tmp/mttest-build.log | head -20; echo "✗ Build lỗi (chi tiết /tmp/mttest-build.log), không cài."; exit 1; }
grep -E "BUILD" /tmp/mttest-build.log | tail -1
echo "→ Cài lên iPhone…"
xcrun devicectl device install app --device "$DEV" "$APP" 2>&1 | grep -E "installationURL|ERROR" || true
xcrun devicectl device process launch --device "$DEV" $BUNDLE >/dev/null 2>&1 && echo "✓ Đã cài và mở M Test." || echo "✓ Đã cài M Test (mở tay trên iPhone)."
# Dọn bản build để không đầy ổ Mac (ổ còn ít chỗ trống).
rm -rf /tmp/mttest/Build/Intermediates.noindex
