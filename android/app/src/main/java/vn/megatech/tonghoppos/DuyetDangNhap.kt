package vn.megatech.tonghoppos

import java.time.Instant

// Duyệt đăng nhập máy tính (iPhone Approvals.swift): đọc mã QR, chữ trên tấm duyệt, kết quả, hạn của yêu cầu.
// Tệp thuần (không android.*): bài kiểm JVM chạy được.

data class DuyetYeuCau(val id: String, val kind: String, val device: String?, val place: String?, val ip: String?,
                       val createdAt: String?, val expiresAt: String?, val choices: List<Int>) {
    val laQr get() = kind == "qr"
    companion object {
        fun from(j: J): DuyetYeuCau? {
            val id = j["id"].str?.takeIf { it.isNotEmpty() } ?: return null
            return DuyetYeuCau(id, j["kind"].str ?: "approve", j["device"].str, j["place"].str, j["ip"].str, j["createdAt"].str, j["expiresAt"].str,
                j["choices"].list.mapNotNull { (it.v as? Number)?.toInt() })
        }
    }
}

/** Kết quả hiện ngay trong tấm duyệt (như iPhone), bấm "Xong" mới đóng. */
data class DuyetKetQua(val ok: Boolean, val cau: String)

object DuyetDangNhap {
    /** Như ApprovalCenter.qrId của iPhone: lấy id sau "/qr/", chỉ chữ số ASCII, - và _, ít nhất 6 ký tự. */
    fun qrId(text: String): String? {
        val i = text.indexOf("/qr/"); if (i < 0) return null
        val id = text.substring(i + 4).takeWhile { (it in 'a'..'z') || (it in 'A'..'Z') || (it in '0'..'9') || it == '-' || it == '_' }
        return id.takeIf { it.length >= 6 }
    }
    /** Tiêu đề như iPhone: quét QR = "Đăng nhập trên máy tính?"; bước hai sau mật khẩu = "Có người đang đăng nhập?". */
    fun tieuDe(y: DuyetYeuCau) = if (y.laQr) "Đăng nhập trên máy tính?" else "Có người đang đăng nhập?"
    fun dongPhu(y: DuyetYeuCau, ago: String?) = listOfNotNull(y.place, y.ip?.let { "IP $it" }, ago).joinToString(" · ")
    fun cachDen(y: DuyetYeuCau) = if (y.laQr) "Quét mã QR trên màn đăng nhập web" else "Vừa nhập đúng mật khẩu tài khoản của bạn"
    /** Giây còn lại tới expiresAt; máy chủ không gửi hạn thì null (không đếm). */
    fun conLai(y: DuyetYeuCau, now: Instant): Long? {
        val h = y.expiresAt?.let { runCatching { Instant.parse(it) }.getOrNull() } ?: return null
        return (h.epochSecond - now.epochSecond).coerceAtLeast(0)
    }
    fun hetHan(y: DuyetYeuCau, now: Instant) = conLai(y, now) == 0L
    fun demNguoc(giay: Long) = if (giay >= 60) "Còn ${giay / 60} phút ${giay % 60} giây" else "Còn $giay giây"
    const val HET_HAN = "Yêu cầu đã hết hạn. Quét lại mã trên máy tính."
    /** Nút xác nhận bật khi đã chọn số, không đang gửi, chưa hết hạn. */
    fun xacNhanDuoc(pick: Int?, busy: Boolean, hetHan: Boolean) = pick != null && !busy && !hetHan
    /** Câu kết quả theo status máy chủ (như iPhone send()). */
    fun ketQua(status: String?): DuyetKetQua = when (status) {
        "approved" -> DuyetKetQua(true, "Đã cho máy tính đăng nhập")
        "wrong-number" -> DuyetKetQua(false, "Sai số — đã chặn yêu cầu. Nếu bạn không đăng nhập, hãy đổi mật khẩu.")
        else -> DuyetKetQua(false, "Đã chặn")
    }
    fun than(id: String, number: Int?, approve: Boolean): Map<String, Any?> = mapOf("id" to id, "number" to number, "decision" to if (approve) "approve" else "deny")
    /** Xác thực vân tay bị huỷ hay lỗi: nhắc thử lại, không đóng tấm. */
    const val CHUA_XAC_THUC = "Chưa xác thực được. Bấm Xác nhận để thử lại."
}
