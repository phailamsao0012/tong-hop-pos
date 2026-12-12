"""Máy quét ảnh cho máy chủ nhắn tin (plan 2026-12-12-nhan-tin-trong-app, mục 9a). Chạy trên PC, ảnh không ra ngoài, 0 đồng.

Hợp đồng (máy chủ chat gọi, chỉ nghe 127.0.0.1):
  POST /quet      thân = byte ảnh (JPEG/PNG/WebP/GIF/HEIC nếu Pillow đọc được)
                  → 200 {"scores": {"khieu_dam": 0..1, "mau_me": 0..1, "bao_luc": 0..1, "vu_khi": 0..1}}
                  → 422 khi không đọc được ảnh (máy chủ chat coi như "không chắc", ảnh vào hàng chờ kiểm)
  GET  /suc-khoe  → 200 {"ok": true} khi đã nạp xong mô hình

Mô hình (tải một lần bằng tai_mo_hinh.py vào C:\\thp\\quet-anh\\mo-hinh, chạy CPU bằng ONNX Runtime, 1 luồng):
  - NudeNet 320n (YOLOv8, ~12 MB): khoả thân / khiêu dâm → khieu_dam.
  - CLIP ViT-B/32 (ONNX, ~350 MB ảnh + ~250 MB chữ): hỏi theo nhãn (zero-shot) → mau_me, bao_luc, vu_khi.
    Câu nhãn chỉ mã hoá một lần lúc khởi động rồi bỏ mô hình chữ khỏi bộ nhớ.
RAM ước tính khi chạy: ~500–700 MB (đỉnh lúc khởi động ~900 MB). CPU: ~0,3–0,6 giây / ảnh trên 1 nhân.
Một yêu cầu một lúc (HTTPServer không đa luồng) để không giành CPU với web tổng.
"""

from __future__ import annotations

import io
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer

import numpy as np

MAX_BYTES = 8 * 1024 * 1024

# Nhãn NudeNet v3 (thứ tự đầu ra của 320n.onnx). Chỉ các nhãn "lộ" vùng nhạy cảm tính vào khiêu dâm.
NUDENET_LABELS = [
    "FEMALE_GENITALIA_COVERED", "FACE_FEMALE", "BUTTOCKS_EXPOSED", "FEMALE_BREAST_EXPOSED", "FEMALE_GENITALIA_EXPOSED",
    "MALE_BREAST_EXPOSED", "ANUS_EXPOSED", "FEET_EXPOSED", "BELLY_COVERED", "FEET_COVERED", "ARMPITS_COVERED",
    "ARMPITS_EXPOSED", "FACE_MALE", "BELLY_EXPOSED", "MALE_GENITALIA_EXPOSED", "ANUS_COVERED", "FEMALE_BREAST_COVERED",
    "BUTTOCKS_COVERED",
]
NUDE_EXPLICIT = {"FEMALE_GENITALIA_EXPOSED", "MALE_GENITALIA_EXPOSED", "FEMALE_BREAST_EXPOSED", "ANUS_EXPOSED", "BUTTOCKS_EXPOSED"}

# Câu nhãn CLIP (tiếng Anh vì mô hình học bằng tiếng Anh). Mỗi nhóm "xấu" so với nhóm "bình thường" hay gặp ở công ty
# (thức ăn chăn nuôi, trang trại, đơn hàng, giấy tờ, ảnh chụp màn hình) để giảm báo nhầm.
CLIP_PROMPTS: dict[str, list[str]] = {
    "mau_me": [
        "a photo of a bloody wound on a human", "a photo of a severely injured person with blood", "a gory photo of a mutilated body",
        "a photo of a dead human body covered in blood", "a graphic photo of self-harm cuts",
    ],
    "bao_luc": [
        "a photo of people fighting violently with each other", "a photo of a person being beaten", "a photo of a violent assault",
        "a photo of a person being threatened", "a photo of a riot with violence",
    ],
    "vu_khi": [
        "a photo of a gun", "a photo of a person holding a knife as a weapon", "a photo of a rifle",
        "a photo of a pistol pointed at the camera", "a photo of a machete or sword used as a weapon",
    ],
    # Vật nuôi (anh 13/12 00h58 "Cho qua ảnh vật nuôi"): ảnh bệnh, mổ khám, xác vật nuôi, thịt ở chợ/lò mổ là việc
    # hằng ngày của công ty. Điểm nhóm này cao hơn "máu me" thì máu me / bạo lực coi như vật nuôi, cho qua.
    "vat_nuoi": [
        "a photo of a sick pig", "a photo of a dead pig on a farm", "a photo of a pig being dissected for disease inspection",
        "a photo of sick chickens", "a photo of dead chickens on a farm", "a photo of a chicken necropsy with organs",
        "a photo of ducks on a farm", "a photo of dead fish in a pond", "a photo of shrimp in a pond",
        "a photo of a sick cow", "a photo of a slaughterhouse with pig carcasses", "a photo of raw meat at a market",
        "a photo of animal organs for veterinary inspection", "a photo of a bloody animal carcass",
    ],
    "binh_thuong": [
        "a normal photo of people at work", "a photo of animal feed bags", "a photo of a pig farm", "a photo of chickens on a farm",
        "a photo of a fish pond", "a photo of a product package", "a screenshot of a phone", "a photo of a document or invoice",
        "a photo of food", "a selfie", "a photo of an office", "a photo of a delivery parcel", "a photo of a kitchen knife on a cutting board with vegetables",
            ],
}
CLIP_MEAN = np.array([0.48145466, 0.4578275, 0.40821073], dtype=np.float32)
CLIP_STD = np.array([0.26862954, 0.26130258, 0.27577711], dtype=np.float32)


def load_image(data: bytes):
    from PIL import Image, ImageOps

    img = Image.open(io.BytesIO(data))
    img = ImageOps.exif_transpose(img)
    return img.convert("RGB")


def clip_pixels(img) -> np.ndarray:
    """Tiền xử lý CLIP: cạnh ngắn 224, cắt giữa 224×224, chuẩn hoá, NCHW."""
    from PIL import Image

    w, h = img.size
    s = 224 / min(w, h)
    img = img.resize((max(224, round(w * s)), max(224, round(h * s))), Image.BICUBIC)
    w, h = img.size
    left, top = (w - 224) // 2, (h - 224) // 2
    arr = np.asarray(img.crop((left, top, left + 224, top + 224)), dtype=np.float32) / 255.0
    arr = (arr - CLIP_MEAN) / CLIP_STD
    return arr.transpose(2, 0, 1)[None, ...].astype(np.float32)


def nudenet_pixels(img, size: int = 320) -> np.ndarray:
    """Tiền xử lý NudeNet (YOLOv8): đệm vuông, thu về size×size, 0..1, NCHW."""
    from PIL import Image

    w, h = img.size
    m = max(w, h)
    canvas = Image.new("RGB", (m, m), (0, 0, 0))
    canvas.paste(img, (0, 0))
    arr = np.asarray(canvas.resize((size, size), Image.BILINEAR), dtype=np.float32) / 255.0
    return arr.transpose(2, 0, 1)[None, ...].astype(np.float32)


def nude_score(raw: np.ndarray) -> float:
    """Đầu ra YOLOv8 [1, 4 + số nhãn, số ô]: điểm cao nhất của các nhãn lộ vùng nhạy cảm."""
    out = np.squeeze(raw)
    if out.shape[0] != 4 + len(NUDENET_LABELS):
        out = out.T
    cls = out[4:, :]
    idx = [i for i, n in enumerate(NUDENET_LABELS) if n in NUDE_EXPLICIT]
    return float(np.clip(cls[idx, :].max(), 0.0, 1.0)) if cls.size else 0.0


def softmax(x: np.ndarray) -> np.ndarray:
    e = np.exp(x - x.max())
    return e / e.sum()


def clip_scores(image_embed: np.ndarray, text_embeds: np.ndarray, groups: list[str]) -> dict[str, float]:
    """Hỏi theo nhãn: cosine × 100 → softmax trên mọi câu → cộng xác suất theo nhóm."""
    v = image_embed.reshape(-1).astype(np.float32)
    v = v / (np.linalg.norm(v) + 1e-8)
    t = text_embeds / (np.linalg.norm(text_embeds, axis=1, keepdims=True) + 1e-8)
    probs = softmax(100.0 * (t @ v))
    out: dict[str, float] = {}
    for g, p in zip(groups, probs):
        out[g] = out.get(g, 0.0) + float(p)
    return out


def apply_livestock_rule(c: dict[str, float]) -> dict[str, float]:
    """Anh 13/12: chỉ chặn máu me, thương tích, bạo lực trên NGƯỜI. Điểm vật nuôi > điểm máu me → máu me, bạo lực = 0.
    Vũ khí và khiêu dâm không đổi."""
    out = dict(c)
    if out.get("vat_nuoi", 0.0) > out.get("mau_me", 0.0):
        out["mau_me"] = 0.0
        out["bao_luc"] = 0.0
    return out


class Scanner:
    def __init__(self, model_dir: str):
        import onnxruntime as ort

        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 1
        opts.inter_op_num_threads = 1
        prov = ["CPUExecutionProvider"]
        self.nude = ort.InferenceSession(os.path.join(model_dir, "320n.onnx"), opts, providers=prov)
        self.vision = ort.InferenceSession(os.path.join(model_dir, "clip-vision.onnx"), opts, providers=prov)
        self.groups, self.text_embeds = self._encode_prompts(model_dir, opts, prov)

    @staticmethod
    def _encode_prompts(model_dir: str, opts, prov):
        import onnxruntime as ort
        from tokenizers import Tokenizer

        tok = Tokenizer.from_file(os.path.join(model_dir, "clip-tokenizer.json"))
        tok.enable_padding(length=77, pad_id=49407)
        tok.enable_truncation(max_length=77)
        groups, texts = [], []
        for g, prompts in CLIP_PROMPTS.items():
            for p in prompts:
                groups.append(g)
                texts.append(p)
        enc = tok.encode_batch(texts)
        ids = np.array([e.ids for e in enc], dtype=np.int64)
        mask = np.array([e.attention_mask for e in enc], dtype=np.int64)
        text = ort.InferenceSession(os.path.join(model_dir, "clip-text.onnx"), opts, providers=prov)
        names = {i.name for i in text.get_inputs()}
        feed = {"input_ids": ids, **({"attention_mask": mask} if "attention_mask" in names else {})}
        embeds = text.run(["text_embeds"], feed)[0]
        del text  # chỉ cần một lần lúc khởi động
        return groups, embeds.astype(np.float32)

    def scan(self, data: bytes) -> dict[str, float]:
        img = load_image(data)
        nude = self.nude.run(None, {self.nude.get_inputs()[0].name: nudenet_pixels(img)})[0]
        emb = self.vision.run(["image_embeds"], {"pixel_values": clip_pixels(img)})[0]
        c = apply_livestock_rule(clip_scores(emb, self.text_embeds, self.groups))
        r = lambda x: round(float(x), 4)  # noqa: E731
        return {"khieu_dam": r(nude_score(nude)), "mau_me": r(c.get("mau_me", 0)), "bao_luc": r(c.get("bao_luc", 0)), "vu_khi": r(c.get("vu_khi", 0))}


def make_handler(scanner):
    class Handler(BaseHTTPRequestHandler):
        def _json(self, status: int, body: dict):
            text = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(text)))
            self.end_headers()
            self.wfile.write(text)

        def do_GET(self):  # noqa: N802
            if self.path == "/suc-khoe":
                return self._json(200, {"ok": True})
            return self._json(404, {"error": "không có đường này"})

        def do_POST(self):  # noqa: N802
            if self.path != "/quet":
                return self._json(404, {"error": "không có đường này"})
            n = int(self.headers.get("Content-Length") or 0)
            if n <= 0 or n > MAX_BYTES:
                return self._json(413, {"error": "ảnh rỗng hoặc quá lớn"})
            data = self.rfile.read(n)
            try:
                return self._json(200, {"scores": scanner.scan(data)})
            except Exception as e:  # ảnh hỏng / định dạng lạ: máy chủ chat đưa vào hàng chờ kiểm
                return self._json(422, {"error": f"không đọc được ảnh: {type(e).__name__}"})

        def log_message(self, *args):  # không ghi log từng ảnh
            pass

    return Handler


def main():
    model_dir = os.environ.get("QUET_ANH_MO_HINH", r"C:\thp\quet-anh\mo-hinh")
    port = int(os.environ.get("QUET_ANH_PORT", "8796"))
    scanner = Scanner(model_dir)
    print(f"Máy quét ảnh chạy ở 127.0.0.1:{port} ({len(scanner.groups)} câu nhãn CLIP)", flush=True)
    HTTPServer(("127.0.0.1", port), make_handler(scanner)).serve_forever()


if __name__ == "__main__":
    sys.exit(main())
