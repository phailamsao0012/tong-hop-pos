#!/bin/zsh
# Cài bản thử "M Test" lên iPhone qua wifi (anh Vũ 12/12/2026: mỗi lần sửa cài thẳng, không đẩy TestFlight liên tục).
# Bundle ID riêng vn.megatech.tonghoppos.test nên nằm song song với app MEGATECH từ TestFlight; biểu tượng có nhãn TEST.
# Ký bằng team trả phí (hồ sơ phát triển), bản Debug (thông báo đẩy môi trường sandbox). iPhone phải mở khoá, cùng wifi với Mac.
# Chạy: ./ios/cai-ban-test.sh
set -e
cd "$(dirname "$0")/Megatech"
BUNDLE=vn.megatech.tonghoppos.test
echo "→ Tìm iPhone (cáp hoặc wifi)…"
DEV=$(xcrun devicectl list devices 2>/dev/null | awk '/iPhone/ && /available|connected/ {print $3; exit}')
if [ -z "$DEV" ]; then echo "✗ Không thấy iPhone. Mở khoá iPhone, cùng wifi với Mac (đã ghép đôi trong Xcode > Devices)."; exit 1; fi
APP=/tmp/mttest/Build/Products/Debug-iphoneos/Megatech.app
rm -rf "$APP"  # tránh cài nhầm bản cũ khi build lỗi
echo "→ Build bản M Test (1–3 phút)…"
xcodebuild -project Megatech.xcodeproj -scheme Megatech -configuration Debug -destination 'generic/platform=iOS' \
  -derivedDataPath /tmp/mttest -allowProvisioningUpdates \
  PRODUCT_BUNDLE_IDENTIFIER=$BUNDLE INFOPLIST_KEY_CFBundleDisplayName="M Test" ASSETCATALOG_COMPILER_APPICON_NAME=AppIcon-Test \
  build > /tmp/mttest-build.log 2>&1 || { grep -E "error:" /tmp/mttest-build.log | head -20; echo "✗ Build lỗi (chi tiết /tmp/mttest-build.log), không cài."; exit 1; }
grep -E "BUILD" /tmp/mttest-build.log | tail -1
echo "→ Cài lên iPhone…"
xcrun devicectl device install app --device "$DEV" "$APP" 2>&1 | grep -E "installationURL|ERROR" || true
xcrun devicectl device process launch --device "$DEV" $BUNDLE >/dev/null 2>&1 && echo "✓ Đã cài và mở M Test." || echo "✓ Đã cài M Test (mở tay trên iPhone)."
# Dọn bản build để không đầy ổ Mac (ổ còn ít chỗ trống).
rm -rf /tmp/mttest/Build/Intermediates.noindex
