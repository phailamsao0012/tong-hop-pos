"""Tải mô hình cho máy quét ảnh một lần (plan 2026-12-12-nhan-tin-trong-app, mục 9a). Chạy trên PC:

    python scripts\\pc\\quet-anh\\tai_mo_hinh.py            (mặc định vào C:\\thp\\quet-anh\\mo-hinh)
    python scripts\\pc\\quet-anh\\tai_mo_hinh.py D:\\noi-khac

Tệp đã có đủ cỡ thì bỏ qua. Tải vào tệp .tam rồi mới đổi tên, đứt mạng giữa chừng không để lại tệp hỏng.
Tổng ~600 MB, không mất tiền. Nguồn: bản phát hành NudeNet trên GitHub và CLIP ViT-B/32 bản ONNX trên Hugging Face.
"""

from __future__ import annotations

import hashlib
import json
import os
import sys
import urllib.request

HF = "https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/main"
# NudeNet: đường release thường bị GitHub bắt đăng nhập (trả trang HTML ~45 KB), nên tải qua API GitHub (asset công khai).
NUDENET_RELEASE_API = "https://api.github.com/repos/notAI-tech/NudeNet/releases/tags/v3.4-weights"
NUDENET_SIZE = 12_150_158  # cỡ đúng của 320n.onnx (PC đo 13/12/2026)
# (tên tệp, nguồn, cỡ tối thiểu, cỡ đúng nếu biết). Nguồn "github-api:<tên asset>" = tải asset qua API GitHub.
FILES = [
    ("320n.onnx", "github-api:320n.onnx", 5_000_000, NUDENET_SIZE),
    ("clip-vision.onnx", f"{HF}/onnx/vision_model.onnx", 100_000_000, None),
    ("clip-text.onnx", f"{HF}/onnx/text_model.onnx", 100_000_000, None),
    ("clip-tokenizer.json", f"{HF}/tokenizer.json", 500_000, None),
]


def github_asset_url(name: str) -> str:
    req = urllib.request.Request(NUDENET_RELEASE_API, headers={"User-Agent": "quet-anh-setup", "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(req, timeout=60) as res:
        release = json.load(res)
    for asset in release.get("assets", []):
        if asset.get("name") == name:
            return asset["url"]
    raise RuntimeError(f"Không thấy {name} trong bản phát hành NudeNet.")


def looks_like_html(path: str) -> bool:
    with open(path, "rb") as f:
        head = f.read(512).lstrip().lower()
    return head.startswith(b"<!doctype") or head.startswith(b"<html") or b"<html" in head


def sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch(url: str, dest: str) -> None:
    tmp = dest + ".tam"
    headers = {"User-Agent": "quet-anh-setup"}
    if url.startswith("github-api:"):
        url = github_asset_url(url.split(":", 1)[1])
        headers["Accept"] = "application/octet-stream"  # API GitHub trả byte tệp, không trả trang đăng nhập
    req = urllib.request.Request(url, headers=headers)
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
    if looks_like_html(tmp):
        os.remove(tmp)
        raise RuntimeError(f"{os.path.basename(dest)}: máy chủ trả trang web thay vì tệp (cần đăng nhập?), kiểm lại đường tải.")
    os.replace(tmp, dest)


def ok_file(path: str, min_size: int, exact: int | None) -> bool:
    if not os.path.exists(path) or looks_like_html(path):
        return False
    size = os.path.getsize(path)
    return size == exact if exact else size >= min_size


def main() -> None:
    out_dir = sys.argv[1] if len(sys.argv) > 1 else r"C:\thp\quet-anh\mo-hinh"
    os.makedirs(out_dir, exist_ok=True)
    for name, url, min_size, exact in FILES:
        dest = os.path.join(out_dir, name)
        if ok_file(dest, min_size, exact):
            print(f"Đã có {name}, bỏ qua.")
            continue
        print(f"Tải {name}…")
        fetch(url, dest)
        if not ok_file(dest, min_size, exact):
            size = os.path.getsize(dest)
            os.remove(dest)
            raise RuntimeError(f"{name} sai cỡ ({size} byte), đã xoá; kiểm lại đường tải.")
        print(f"  {name}: {os.path.getsize(dest)} byte, sha256 {sha256(dest)}")
    print(f"Xong. Mô hình ở {out_dir}.")


if __name__ == "__main__":
    main()
