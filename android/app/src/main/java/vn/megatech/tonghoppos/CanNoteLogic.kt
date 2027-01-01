package vn.megatech.tonghoppos

// 01/01/2027 (web 837b6024, lib/reports/can-note.ts): "Cần note" = khách chưa note lần nào hoặc quá 20 ngày, và từng mua kháng sinh.
// Máy chủ đếm cùng một biểu thức ở ba chỗ: cskh-badge `over20` (Tổng quan), care `summary.can` và `can` từng người (ô CSKH),
// care `canNote=1` (danh sách, `total`). App chỉ đọc đúng trường đó; máy chủ cũ thiếu `can` thì tính như cũ (quá 20 ngày + chưa note).
// Logic thuần, có bài kiểm JVM (CanNoteTest).

object CanNote {
    const val NHAN = "Cần note"
    /** Trang mở sẵn ô Cần note (Tổng quan, Thông báo, tab CSKH bấm vào số). */
    const val TRANG = "care-can"
    const val HAN_NGAY = 20

    /** Số Cần note của cả bộ lọc (care summary). */
    fun so(summary: J): Double = summary["can"].dn ?: (summary["over20"].d + summary["neverNoted"].d)
    /** Số Cần note của một người (care staff[]). */
    fun soNguoi(nv: J): Double = nv["can"].dn ?: (nv["over20"].d + nv["neverNoted"].d)
    fun coTruong(summary: J): Boolean = summary["can"].dn != null
    /** Số trên ô: đang chọn một người thì số người đó; không thì summary (bằng `total` của danh sách canNote=1). */
    fun soO(summary: J, nguoi: J?): Double = nguoi?.let { soNguoi(it) } ?: so(summary)
    /** Huy hiệu Tổng quan (cskh-badge): `over20` giờ là số Cần note. */
    fun huyHieu(badge: J): Double = badge["over20"].d

    fun careCanNote(prio: String) = prio == "20"

    /**
     * Đường /api/reports/care. canNote=1 đi kèm minDays=20: máy chủ mới lọc đúng biểu thức của ô `can`
     * (minDays 20 trùng phần "chưa note hoặc quá 20 ngày"), máy chủ cũ bỏ qua canNote vẫn ra danh sách cũ.
     */
    fun carePath(assigned: String, sort: String, minDays: Int, q: String, page: Int, posIds: List<String> = emptyList(), canNote: Boolean = false): String =
        "/api/reports/care?posIds=${posIds.joinToString(",") { Q.enc(it) }}&assigned=${assigned.ifEmpty { "all" }}&sort=$sort&minDays=$minDays&q=${Q.enc(q)}&page=$page&size=50" +
            if (canNote) "&canNote=1" else ""

    fun dongTongQuan(n: Double) = "$NHAN ${Fmt.int(n)} khách"
    fun dongKhachCam(n: Double) = "$NHAN ${Fmt.int(n)} khách ›"
}
