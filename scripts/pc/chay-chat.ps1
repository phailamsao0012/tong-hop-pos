# Máy chủ nhắn tin trong app MEGATECH (plan 2026-12-12-nhan-tin-trong-app, C10): tiến trình riêng, cổng 127.0.0.1:8795.
# Ra ngoài qua đường hầm thp-pc ở https://chat.posmegatech.com (thêm 1 dòng ingress + 1 CNAME, xem docs/plans/2026-12-12-nhan-tin-trong-app/pc.md).
#   - DB riêng C:\thp\chat\chat.sqlite, tệp C:\thp\chat\tep, sao lưu đêm 2h30 vào C:\thp\chat\sao-luu (không chạm DB web tổng).
#   - Khoá CHAT_SHARED_SECRET (giống web tổng) ở C:\thp\bi-mat\chat.vars; tạo lần đầu bằng -TaoKhoa rồi chép đúng dòng đó vào file khoá của web tổng.
#   - Khoá APNs (thông báo màn khoá): thêm APNS_KEY_ID, APNS_TEAM_ID, APNS_KEY_FILE vào chat.vars khi anh có file .p8; thiếu thì chat vẫn chạy.
# Chạy từ thư mục bản build (có dist\chat\server.js, build bằng pnpm build:chat):
#   powershell -ExecutionPolicy Bypass -File scripts\pc\chay-chat.ps1 -TaoKhoa   (lần đầu)
#   powershell -ExecutionPolicy Bypass -File scripts\pc\chay-chat.ps1           (các lần sau; tự chạy lại khi dừng)
param([switch]$TaoKhoa)
$ErrorActionPreference = 'Stop'
$Repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$Dir = 'C:\thp\chat'
$Vars = 'C:\thp\bi-mat\chat.vars'
New-Item -ItemType Directory -Force -Path $Dir, (Join-Path $Dir 'tep'), (Join-Path $Dir 'sao-luu'), (Split-Path $Vars) | Out-Null

if ($TaoKhoa -or -not (Test-Path $Vars)) {
  if (Test-Path $Vars) { Write-Host "Đã có $Vars, giữ nguyên (xoá tay nếu muốn tạo lại)." }
  else {
    $b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
    $secret = [Convert]::ToBase64String($b).TrimEnd('=').Replace('+','-').Replace('/','_')
    @(
      '# Khoá máy chủ nhắn tin. Dòng CHAT_SHARED_SECRET phải giống hệt trong file khoá của web tổng.',
      "CHAT_SHARED_SECRET=$secret",
      '# Khi có khoá APNs (.p8): bỏ dấu # ở 3 dòng dưới và điền.',
      '# APNS_KEY_ID=',
      '# APNS_TEAM_ID=',
      '# APNS_KEY_FILE=C:\thp\bi-mat\AuthKey.p8'
    ) | Set-Content -Encoding UTF8 $Vars
    Write-Host "Đã tạo $Vars. Chép dòng CHAT_SHARED_SECRET sang file khoá web tổng rồi khởi động lại web; đưa file này vào bản sao lưu mã hoá trên Drive."
  }
}

foreach ($line in Get-Content $Vars) {
  if ($line -match '^\s*([A-Z_][A-Z0-9_]*)=(.*)$') { Set-Item -Path "Env:$($Matches[1])" -Value $Matches[2].Trim() }
}
if (-not $env:CHAT_SHARED_SECRET -or $env:CHAT_SHARED_SECRET.Length -lt 16) { throw "Thiếu CHAT_SHARED_SECRET trong $Vars." }
$env:CHAT_DB = Join-Path $Dir 'chat.sqlite'
$env:CHAT_FILES_DIR = Join-Path $Dir 'tep'
$env:CHAT_BACKUP_DIR = Join-Path $Dir 'sao-luu'
$env:CHAT_PORT = '8795'
$env:CHAT_WEB_URL = 'http://127.0.0.1:8787'

while ($true) {
  Write-Host "$(Get-Date -Format s) chạy máy chủ nhắn tin ở http://127.0.0.1:8795"
  $p = Start-Process -FilePath 'node' -ArgumentList @('--max-old-space-size=512', (Join-Path $Repo 'dist\chat\server.js')) -WorkingDirectory $Repo -NoNewWindow -PassThru
  $p.WaitForExit()
  Write-Host "$(Get-Date -Format s) máy chủ nhắn tin dừng (mã $($p.ExitCode)), chạy lại sau 5 giây"
  Start-Sleep -Seconds 5
}
