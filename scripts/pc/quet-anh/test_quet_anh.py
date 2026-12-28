"""Test luật vật nuôi bằng điểm giả (không cần mô hình): python -m unittest discover scripts/pc/quet-anh"""

import os
import sys
import unittest

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
import quet_anh  # noqa: E402


class LivestockRule(unittest.TestCase):
    def test_vat_nuoi_cao_hon_mau_me_thi_cho_qua(self):
        out = quet_anh.apply_livestock_rule({"mau_me": 0.3, "bao_luc": 0.2, "vu_khi": 0.4, "vat_nuoi": 0.5})
        self.assertEqual(out["mau_me"], 0.0)
        self.assertEqual(out["bao_luc"], 0.0)
        self.assertEqual(out["vu_khi"], 0.4)  # vũ khí vẫn giữ

    def test_mau_me_nguoi_cao_hon_thi_giu(self):
        out = quet_anh.apply_livestock_rule({"mau_me": 0.6, "bao_luc": 0.3, "vu_khi": 0.0, "vat_nuoi": 0.2})
        self.assertEqual(out["mau_me"], 0.6)
        self.assertEqual(out["bao_luc"], 0.3)

    def test_khong_co_nhom_vat_nuoi(self):
        out = quet_anh.apply_livestock_rule({"mau_me": 0.1, "bao_luc": 0.1, "vu_khi": 0.1})
        self.assertEqual(out["mau_me"], 0.1)

    def test_clip_scores_qua_luat(self):
        # Ảnh gần câu vật nuôi hơn câu máu me → sau luật, máu me = 0.
        groups = ["mau_me", "vat_nuoi", "binh_thuong"]
        text = np.eye(3, 8, dtype=np.float32)
        img = np.array([0.5, 0.8, 0.1, 0, 0, 0, 0, 0], dtype=np.float32)
        c = quet_anh.apply_livestock_rule(quet_anh.clip_scores(img, text, groups))
        self.assertEqual(c["mau_me"], 0.0)
        self.assertIn("vat_nuoi", quet_anh.CLIP_PROMPTS)


if __name__ == "__main__":
    unittest.main()
