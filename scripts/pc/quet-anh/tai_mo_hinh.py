"""Tải mô hình cho máy quét ảnh một lần (plan 2026-12-12-nhan-tin-trong-app, mục 9a). Chạy trên PC:

    python scripts\\pc\\quet-anh\\tai_mo_hinh.py            (mặc định vào C:\\thp\\quet-anh\\mo-hinh)
    python scripts\\pc\\quet-anh\\tai_mo_hinh.py D:\\noi-khac

Tệp đã có đủ cỡ thì bỏ qua. Tải vào tệp .tam rồi mới đổi tên, đứt mạng giữa chừng không để lại tệp hỏng.
Tổng ~600 MB, không mất tiền. Nguồn: bản phát hành NudeNet trên GitHub và CLIP ViT-B/32 bản ONNX trên Hugging Face.
"""

from __future__ import annotations

import os
import sys
import urllib.request

HF = "https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/main"
FILES = [
    ("320n.onnx", "https://github.com/notAI-tech/NudeNet/releases/download/v3.4-weights/320n.onnx", 5_000_000),
    ("clip-vision.onnx", f"{HF}/onnx/vision_model.onnx", 100_000_000),
    ("clip-text.onnx", f"{HF}/onnx/text_model.onnx", 100_000_000),
    ("clip-tokenizer.json", f"{HF}/tokenizer.json", 500_000),
]


def fetch(url: str, dest: str) -> None:
    tmp = dest + ".tam"
    req = urllib.request.Request(url, headers={"User-Agent": "quet-anh-setup"})
    with urllib.request.urlopen(req, timeout=60) as res, open(tmp, "wb") as out:
        total = int(res.headers.get("Content-Length") or 0)
        done = 0
        while True:
            chunk = res.read(1 << 20)
            if not chunk:
                break
            out.write(chunk)
            done += len(chunk)
            if total:
                print(f"\r  {os.path.basename(dest)}: {done * 100 // total}%", end="", flush=True)
    print()
    if total and done != total:
        os.remove(tmp)
        raise RuntimeError(f"Tải thiếu {os.path.basename(dest)} ({done}/{total} byte), chạy lại.")
    os.replace(tmp, dest)


def main() -> None:
    out_dir = sys.argv[1] if len(sys.argv) > 1 else r"C:\thp\quet-anh\mo-hinh"
    os.makedirs(out_dir, exist_ok=True)
    for name, url, min_size in FILES:
        dest = os.path.join(out_dir, name)
        if os.path.exists(dest) and os.path.getsize(dest) >= min_size:
            print(f"Đã có {name}, bỏ qua.")
            continue
        print(f"Tải {name}…")
        fetch(url, dest)
        if os.path.getsize(dest) < min_size:
            raise RuntimeError(f"{name} nhỏ bất thường, kiểm lại đường tải.")
    print(f"Xong. Mô hình ở {out_dir}.")


if __name__ == "__main__":
    main()
