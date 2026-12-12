# Máy quét ảnh cho nhắn tin trong app (plan 2026-12-12-nhan-tin-trong-app, mục 9a): chạy trên PC, 0 đồng, ảnh không ra ngoài.
# Nghe 127.0.0.1:8797 (8796 để dành cho THP Order), chỉ máy chủ nhắn tin gọi. Máy quét tắt thì ảnh mới vào hàng "Ảnh chờ kiểm" (không lọt), trang Cài đặt báo "Máy quét ảnh đang tắt".
# RAM ~500–700 MB (đỉnh lúc khởi động ~900 MB), 1 luồng CPU, ưu tiên thấp (BelowNormal) để không giành máy với web tổng.
#   powershell -ExecutionPolicy Bypass -File scripts\pc\chay-quet-anh.ps1 -CaiDat   (lần đầu: cài gói Python + tải mô hình ~600 MB)
#   powershell -ExecutionPolicy Bypass -File scripts\pc\chay-quet-anh.ps1           (các lần sau; tự chạy lại khi dừng)
param([switch]$CaiDat)
$ErrorActionPreference = 'Stop'
$Here = Join-Path $PSScriptRoot 'quet-anh'
$Models = 'C:\thp\quet-anh\mo-hinh'
$Py = (Get-Command python -ErrorAction SilentlyContinue).Source
if (-not $Py) { throw 'Chưa có Python 3.10+ trên PC (cài từ python.org, tick "Add to PATH").' }

if ($CaiDat -or -not (Test-Path (Join-Path $Models 'clip-vision.onnx'))) {
  & $Py -m pip install --upgrade onnxruntime tokenizers numpy pillow
  if ($LASTEXITCODE -ne 0) { throw 'Cài gói Python lỗi.' }
  & $Py -X utf8 (Join-Path $Here 'tai_mo_hinh.py') $Models
  if ($LASTEXITCODE -ne 0) { throw 'Tải mô hình lỗi, chạy lại lệnh -CaiDat.' }
}

$env:QUET_ANH_MO_HINH = $Models
$env:QUET_ANH_PORT = '8797'
$env:OMP_NUM_THREADS = '1'
$env:PYTHONIOENCODING = 'utf-8'
while ($true) {
  Write-Host "$(Get-Date -Format s) chạy máy quét ảnh ở http://127.0.0.1:8797"
  $p = Start-Process -FilePath $Py -ArgumentList @('-I', '-X', 'utf8', (Join-Path $Here 'quet_anh.py')) -NoNewWindow -PassThru
  try { $p.PriorityClass = 'BelowNormal' } catch { }
  $p.WaitForExit()
  Write-Host "$(Get-Date -Format s) máy quét ảnh dừng (mã $($p.ExitCode)), chạy lại sau 10 giây"
  Start-Sleep -Seconds 10
}
