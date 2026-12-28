# Bản xem thử trên posmegatech.com (anh Vũ 07/12/2026): tiến trình thứ hai, cùng bản build với web thật, chỉ số liệu ảo.
# Người có cookie xem thử (vào bằng https://posmegatech.com/xem-thu) được máy chủ thật chuyển sang đây (pc/xem-thu.ts).
#   - DEMO_MODE=1: Pancake và web nhân sự là bản giả (lib/demo/), không có khoá Pancake / Zalo / Telegram / Brevo / Drive.
#   - DB ảo riêng ở C:\thp\xem-thu\ (tạo lần đầu bằng scripts/pc/tao-db-xem-thu.mjs). Không bao giờ trỏ vào DB thật.
#   - Khoá riêng: C:\thp\xem-thu\xem-thu.vars chỉ có AUTH_SECRET MỚI (khác web thật), DEMO_MODE, THP_XEM_THU, THP_DEMO_PASSWORD,
#     PANCAKE_POS_API_KEY=demo (chữ giả để đồng bộ Pancake ảo chạy, như bản demo trên Cloudflare).
#     Tạo lần đầu bằng -TaoKhoa; bản sao khoá cất ở C:\thp\bi-mat\xem-thu.vars (luật khoá bí mật AGENTS.md).
#   - Chỉ nghe 127.0.0.1:8790, 2 luồng đọc, tối đa 768 MB, ưu tiên thấp hơn web thật (BelowNormal).
# Chạy từ thư mục bản build đang chạy web thật (cùng thư mục với chay-node.ps1), ví dụ:
#   powershell -ExecutionPolicy Bypass -File scripts\pc\chay-node-xem-thu.ps1 -TaoKhoa   (lần đầu)
#   powershell -ExecutionPolicy Bypass -File scripts\pc\chay-node-xem-thu.ps1           (các lần sau; tự chạy lại khi dừng)
param([switch]$TaoKhoa)
$ErrorActionPreference = 'Stop'
$Repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$Dir = 'C:\thp\xem-thu'
$Db = Join-Path $Dir 'd1.sqlite'
$Vars = Join-Path $Dir 'xem-thu.vars'
$BiMat = 'C:\thp\bi-mat\xem-thu.vars'
New-Item -ItemType Directory -Force -Path $Dir | Out-Null

if ($TaoKhoa -or -not (Test-Path $Vars)) {
  if (Test-Path $Vars) { Write-Host "Đã có $Vars, giữ nguyên (xoá tay nếu muốn tạo lại)."; }
  else {
    $rand = { param($n) $b = New-Object byte[] $n; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b).TrimEnd('=').Replace('+','-').Replace('/','_') }
    $secret = & $rand 48
    $pass = (& $rand 9)
    @(
      '# Bản xem thử (số ảo). KHÔNG chép khoá web thật vào đây.',
      "AUTH_SECRET=$secret",
      'DEMO_MODE=1',
      '# Pancake giả (lib/demo/fake-pancake.ts) cần có chữ này để chạy đồng bộ ảo; không phải khoá thật.',
      'PANCAKE_POS_API_KEY=demo',
      'THP_XEM_THU=1',
      "THP_DEMO_PASSWORD=$pass",
      'CRM_URL=',
      'GOOGLE_CLIENT_ID=',
      'MAIL_FROM='
    ) | Set-Content -Encoding UTF8 $Vars
    New-Item -ItemType Directory -Force -Path (Split-Path $BiMat) | Out-Null
    Copy-Item $Vars $BiMat -Force
    Write-Host "Đã tạo khoá xem thử: $Vars (bản sao $BiMat). Mật khẩu tài khoản xem thử nằm ở dòng THP_DEMO_PASSWORD."
    Write-Host 'Nhớ đưa C:\thp\bi-mat\xem-thu.vars vào bản sao lưu mã hoá trên Drive như các khoá khác.'
  }
}

# Chặn nhầm: khoá xem thử phải có DEMO_MODE=1 và không có khoá web thật.
$text = Get-Content -Raw $Vars
if ($text -notmatch '(?m)^DEMO_MODE=1\s*$') { throw "Thiếu DEMO_MODE=1 trong $Vars, không chạy." }
if ($text -match '(?m)^PANCAKE_POS_API_KEY=(?!demo\s*$)') { throw "$Vars có khoá Pancake thật, không chạy." }
if ($text -match '(?m)^(PANCAKE_(?!POS_API_KEY=)|POS_|TELEGRAM|ZALO|BREVO|GOOGLE_DRIVE|DRIVE_|ANTHROPIC)') { throw "$Vars có khoá web thật, không chạy." }

if (-not (Test-Path $Db)) { Push-Location $Repo; try { node scripts/pc/tao-db-xem-thu.mjs $Db } finally { Pop-Location } }

$env:THP_DB = $Db
$env:THP_DO_DB = Join-Path $Dir 'do.sqlite'
$env:THP_VARS = $Vars
$env:THP_DIST = Join-Path $Repo 'dist'
$env:PORT = '8790'
$env:HOST = '127.0.0.1'
$env:THP_READERS = '2'
$env:THP_XEM_THU_PORT = '0'
$env:THP_RESTART_FILE = 'C:\thp\khoi-dong-lai-web-8790.txt'
Remove-Item Env:THP_READ_ONLY -ErrorAction SilentlyContinue

while ($true) {
  Write-Host "$(Get-Date -Format s) chạy bản xem thử ở http://127.0.0.1:8790"
  $p = Start-Process -FilePath 'node' -ArgumentList @('--max-old-space-size=768', (Join-Path $Repo 'dist\pc\server.js')) -WorkingDirectory $Repo -NoNewWindow -PassThru
  try { $p.PriorityClass = 'BelowNormal' } catch { }
  $p.WaitForExit()
  Write-Host "$(Get-Date -Format s) bản xem thử dừng (mã $($p.ExitCode)), chạy lại sau 5 giây"
  Start-Sleep -Seconds 5
}
