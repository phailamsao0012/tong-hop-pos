package vn.megatech.tonghoppos

import kotlin.math.abs
import kotlin.math.pow

// Tệp thuần (không android.*, không compose): logic của thẻ xanh, thanh dưới và chuyển động logo.
// 29/12: chép theo iPhone bản 32 (TongQuan23.swift, TheXanh.swift, MainTabBar.swift, LogoMotion.swift). Có bài kiểm JVM.

/** Doanh thu công ty = tổng total.revenue các POS của /api/reports/pancake-ref (như DoanhThuCongTy của iPhone). Không lấy Sale cộng CSKH. */
object DoanhThuCongTy {
    /** Phần số dùng của một POS: pancake nếu có, không thì web (RefPos.part của iPhone). */
    fun part(p: J): J = if (p["pancake"].isNull) p["web"] else p["pancake"]
    fun tong(rows: List<J>): Double = rows.sumOf { part(it)["total"]["revenue"].d }
    /** (số kỳ này, chênh so kỳ trước hoặc null). So kỳ trước chỉ khi máy chủ báo đã cắt cùng giờ (prevCutoff). */
    fun tinh(r: J): Pair<Double, Double?> {
        val now = tong(r["current"].list)
        val prev = r["previous"].list
        if (r["prevCutoff"].bn != true || prev.isEmpty()) return now to null
        return now to (now - tong(prev))
    }
    /** Đơn chốt cộng dồn theo giờ (đường nhỏ ở góc thẻ). */
    fun congDon(hourly: List<J>): List<Double> { var s = 0.0; return hourly.map { s += it["closed"].d; s } }
    /** Số giờ đã qua tính tới giờ h (giờ Việt Nam): hôm nay chỉ vẽ tới giờ hiện tại. */
    fun denGio(hourly: List<J>, h: Int): Int {
        val i = hourly.indexOfFirst { (it["hour"].s.take(2).toIntOrNull() ?: 0) > h }
        return if (i < 0) hourly.size else i
    }
    /** Chuỗi chênh lệch: "+1,2 tr ₫" hoặc "−1,2 tr ₫" (dấu trừ dài như iPhone). */
    fun chenh(c: Double): String = (if (c >= 0) "+" else "−") + Fmt.shortMoney(abs(c))
}

/** Chiều của chuỗi chênh lệch: 1 tăng, -1 giảm, 0 không đổi (chieuChenh của iPhone). */
fun chieuChenh(text: String): Int {
    val t = text.trim()
    val digits = t.filter { it.isDigit() }
    if (digits.isEmpty() || digits.all { it == '0' }) return 0
    return if (t.startsWith("-") || t.startsWith("−")) -1 else 1
}

/** Số MKT trên app (SoMkt của iPhone): DT New = newNet, lấy từ marketing analytics rồi tới sections; thiếu newNet thì "Doanh thu MKT" với net. */
object SoMkt {
    data class Ket(val nhan: String, val so: Double?, val laNew: Boolean)
    fun chon(a: J?, s: J?): Ket {
        a?.get("newNet")?.dn?.let { return Ket("DT New", it, true) }
        s?.get("newNet")?.dn?.let { return Ket("DT New", it, true) }
        return Ket("Doanh thu MKT", a?.get("net")?.dn ?: s?.get("net")?.dn, false)
    }
}

/** Ô hay dùng ở Tổng quan (LuoiChucNang.tatCa của iPhone): id, tên, theo thứ tự mặc định; chỉ ô tài khoản được mở. */
object OHayDung {
    data class O(val id: String, val title: String)
    fun tatCa(canView: (String) -> Boolean, coVoucher: Boolean): List<O> = buildList {
        if (coVoucher) add(O("voucher", "Quét voucher"))
        if (canView("customers")) add(O("khach", "Khách hàng"))
        if (canView("raw-orders")) add(O("don", "Đơn hàng"))
        if (canView("calls")) add(O("goi", "Cuộc gọi"))
        if (canView("compare")) add(O("nv", "Nhân viên"))
        if (canView("shift")) add(O("ca", "Trong ca"))
        if (canView("monthly")) add(O("thang", "Cuối tháng"))
        if (canView("batches")) add(O("data", "Data Sale"))
        if (canView("custom")) add(O("tuy", "Báo cáo tuỳ chỉnh"))
        if (canView("repurchase")) add(O("mua", "Mua lại"))
        if (canView("dormant")) add(O("lau", "Khách lâu chưa mua"))
    }
    /** Ở Tổng quan: 7 ô đầu, ô thứ 8 là "Xem tất cả". */
    fun dangDung(all: List<O>): List<O> = all.take(7)
}

/** Kích thước thanh dưới (MainBar của iPhone), đơn vị dp. */
object MainBarDims {
    const val height = 82f
    const val edge = 25f
    const val bump = 2f
    const val dot = 46f
    const val dotTop = 8f
    const val inset = 6f
    /** Bề ngang một mục. */
    fun slot(width: Float, count: Int): Float = (width - inset * 2) / maxOf(1, count)
    /** Tâm chấm của mục thứ index. */
    fun cx(width: Float, count: Int, index: Int): Float = inset + slot(width, count) * (maxOf(0, index) + 0.5f)
    /** Cỡ chữ nhãn: hơn 5 mục thì 10, không thì 11. */
    fun labelSize(count: Int): Float = if (count > 5) 10f else 11f
    /** Số trên chấm đỏ: quá 99 thì "99+". */
    fun badge(n: Int): String? = when { n <= 0 -> null; n > 99 -> "99+"; else -> "$n" }
}

/** Tâm trạng linh vật trên màn đăng nhập (MascotMood của iPhone). */
enum class MascotMood { Idle, Watch, Cover, Peek, Happy, Sad }

/** Chọn tâm trạng và hướng nhìn của linh vật theo ô đang gõ (LoginView.mood / gaze của iPhone). */
object MascotPick {
    enum class Field { Email, Password, Code }
    fun mood(feel: MascotMood?, focus: Field?, showPassword: Boolean): MascotMood = feel ?: when (focus) {
        Field.Password -> if (showPassword) MascotMood.Peek else MascotMood.Cover
        Field.Email, Field.Code -> MascotMood.Watch
        null -> MascotMood.Idle
    }
    /** Cả nhà nhìn xuống ô đang gõ, đầu quay theo độ dài chữ; mỗi trục -1…1. */
    fun gaze(focus: Field?, emailLen: Int, codeLen: Int): Pair<Float, Float> = when (focus) {
        Field.Email -> (-0.8f + 1.6f * minOf(1f, emailLen / 26f)) to 0.8f
        Field.Code -> (-0.7f + 1.4f * minOf(codeLen, 6) / 6f) to 0.8f
        else -> 0f to 0f
    }
}

/** Easing và keyframe kiểu CSS (Motion của iPhone, LogoMotion.swift). */
object Motion {
    fun clamp(v: Double): Double = if (v < 0) 0.0 else if (v > 1) 1.0 else v
    fun span(t: Double, a: Double, b: Double): Double = clamp((t - a) / (b - a))
    /** Đường cong cubic-bezier(x1, y1, x2, y2) của CSS. */
    fun bezier(x1: Double, y1: Double, x2: Double, y2: Double, x: Double): Double {
        if (x <= 0) return 0.0
        if (x >= 1) return 1.0
        fun curve(t: Double, p1: Double, p2: Double): Double { val u = 1 - t; return 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t }
        var lo = 0.0; var hi = 1.0; var t = x
        repeat(24) {
            val v = curve(t, x1, x2)
            if (abs(v - x) < 1e-6) return curve(t, y1, y2)
            if (v < x) lo = t else hi = t
            t = (lo + hi) / 2
        }
        return curve(t, y1, y2)
    }
    fun cssEase(x: Double) = bezier(0.25, 0.1, 0.25, 1.0, x)
    fun cssEaseInOut(x: Double) = bezier(0.42, 0.0, 0.58, 1.0, x)
    fun cssEaseOut(x: Double) = bezier(0.0, 0.0, 0.58, 1.0, x)
    fun easeOutCubic(x: Double) = 1 - (1 - x).pow(3)
    /** Giá trị theo các mốc keyframe [(vị trí 0…1, giá trị)]; mỗi đoạn dùng `ease` như CSS. */
    fun keyframes(u: Double, frames: List<Pair<Double, Double>>, ease: (Double) -> Double): Double {
        val first = frames.firstOrNull() ?: return 0.0
        if (u <= first.first) return first.second
        for (i in 1 until frames.size) {
            if (u <= frames[i].first) {
                val a = frames[i - 1]; val b = frames[i]
                val k = if (b.first > a.first) ease((u - a.first) / (b.first - a.first)) else 1.0
                return a.second + (b.second - a.second) * k
            }
        }
        return frames.last().second
    }
    /** Tiến độ 0…1 trong vòng hiện tại của animation lặp mãi; null khi chưa hết thời gian trễ. */
    fun loop(t: Double, period: Double, delay: Double = 0.0): Double? { val x = t - delay; return if (x < 0) null else (x % period) / period }
    /** Tiến độ 0…1 của animation chạy `count` lần sau `delay`; null khi chưa chạy hoặc đã xong. */
    fun pass(t: Double, dur: Double, delay: Double = 0.0, count: Double = 1.0): Double? {
        val x = t - delay
        return if (x < 0 || x >= dur * count) null else (x % dur) / dur
    }
}
