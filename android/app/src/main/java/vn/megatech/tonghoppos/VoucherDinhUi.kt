package vn.megatech.tonghoppos

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

// Voucher phần 2 (iPhone VoucherDinh.swift, VoucherHan.swift): khối đính cho khách, gỡ đính, lịch sử tờ, thẻ hạn dùng.
// Logic thuần ở VoucherDinh.kt. App chỉ hiện tieuDe + dong máy chủ gửi.

/** Ô câu trả lời của máy chủ (tiêu đề + dòng, màu theo mau). */
@Composable fun VoucherHopTraLoi(mau: String?, tieuDe: String, dong: List<String>) {
    val m = VoucherMau.of(mau)
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(voucherMauChu(m).copy(alpha = .1f)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        T(tieuDe, 16.sp, FontWeight.Bold, voucherMauChu(m)); dong.forEach { T(it, 14.sp) }
    }
}

/**
 * Sau khi kiểm ra "chưa dùng": tìm khách, chọn, chọn đơn hôm nay hoặc chờ đơn. Một chạm là gửi.
 * Máy chủ đã ghi (ok) hoặc bảo lấy mã khác: gọi xong(), thẻ cha hiện câu trả lời và khối này đóng lại.
 */
@Composable fun VoucherKhoiDinh(ma: String, dangDinh: Boolean, setDangDinh: (Boolean) -> Unit, xong: (VoucherDinhKQ) -> Unit) {
    val scope = rememberCoroutineScope()
    var chon by remember { mutableStateOf<VoucherChon?>(null) }
    var don by remember { mutableStateOf<List<VoucherDon>>(emptyList()) }
    var tuChoi by remember { mutableStateOf<VoucherDinhKQ?>(null) }
    fun gui(c: VoucherChon, donId: String?) {
        if (dangDinh) return
        setDangDinh(true)
        scope.launch {
            val r = try { VoucherDinhKQ.from(Api.send(VoucherDinhPaths.DINH, "POST", VoucherDinhPaths.dinh(ma, c, donId))) }
                catch (e: kotlinx.coroutines.CancellationException) { setDangDinh(false); throw e }
                // Rớt mạng: gửi lại cùng mã cùng khách là an toàn, nên giữ nguyên lựa chọn để bấm lại.
                catch (e: Exception) { VoucherDinhKQ.loi(e) }
            setDangDinh(false)
            if (VoucherDinhLuong.xong(r)) { xong(r); return@launch }
            tuChoi = r
            if (VoucherDinhLuong.boChon(r)) chon = null
            don = VoucherDinhLuong.donMoi(r, don)
        }
    }

    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(C.cell).padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        T("Đính cho khách", 16.sp, FontWeight.Bold)
        val c = chon
        if (c == null) {
            VoucherTimKhachO(!dangDinh) { k, ds -> tuChoi = null; don = ds; chon = k }
        } else {
            T(c.ten, 15.sp, FontWeight.SemiBold)
            if (dangDinh) Row(verticalAlignment = Alignment.CenterVertically) { CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp); Spacer(Modifier.width(8.dp)); T("Đang đính…", 14.sp, color = C.inkSoft) }
            else {
                don.forEach { d ->
                    Button({ gui(c, d.id) }, Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = C.brandDeep)) { T("Đính và gắn ${d.nhan}", 14.sp, FontWeight.Bold, Color.White) }
                }
                if (don.isEmpty()) Button({ gui(c, null) }, Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = C.brandDeep)) { T("Đính cho khách này", 14.sp, FontWeight.Bold, Color.White) }
                else OutlinedButton({ gui(c, null) }, Modifier.fillMaxWidth()) { T("Đính, chờ đơn khác", 14.sp, FontWeight.SemiBold, C.brand) }
                T(if (don.isEmpty()) "Đơn của khách về web thì tự gắn." else "Chờ đơn: đơn sau của khách về web thì tự gắn.", 12.sp, color = C.inkSoft)
                TextButton({ chon = null; tuChoi = null }) { T("Chọn khách khác", 14.sp, FontWeight.SemiBold, C.brand) }
            }
        }
        tuChoi?.let { VoucherHopTraLoi(it.mau, it.tieuDe, it.dong) }
    }
}

/**
 * Ô tìm khách dùng chung (đính voucher giấy, tạo và kiểm voucher điện tử): gõ vài số hoặc vài chữ, chọn một khách
 * hoặc số mới + cửa hàng. Gõ dừng 400 ms rồi mới hỏi máy chủ. q đặt sẵn (hồ sơ khách) thì tìm luôn.
 */
@Composable fun VoucherTimKhachO(enabled: Boolean, qDau: String = "", nhanMoi: String = "Đính theo số này", chon: (VoucherChon, List<VoucherDon>) -> Unit) {
    val focus = LocalFocusManager.current
    var q by remember { mutableStateOf(qDau) }
    var kq by remember { mutableStateOf<VoucherTimKhach?>(null) }
    var dangTim by remember { mutableStateOf(false) }
    var loiTim by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(q) {
        val s = q.trim()
        if (!VoucherTim.du(s)) { kq = null; loiTim = null; dangTim = false; return@LaunchedEffect }
        delay(VoucherTim.CHO_MS)
        dangTim = true
        try { kq = VoucherTimKhach.from(Api.send(VoucherDinhPaths.KHACH, "POST", VoucherDinhPaths.tim(s))); loiTim = null }
        catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { kq = null; loiTim = VoucherLoi.cau(e) }
        finally { dangTim = false }
    }
    fun chonKhach(c: VoucherChon, ds: List<VoucherDon>) { focus.clearFocus(); chon(c, ds) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        T("Gõ vài số điện thoại hoặc vài chữ đầu tên khách.", 13.sp, color = C.inkSoft)
        Row(verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(q, { q = it.take(VoucherTim.DAI_TOI_DA) }, Modifier.weight(1f), enabled = enabled, singleLine = true,
                placeholder = { T("Số điện thoại hoặc tên", 15.sp, color = C.inkSoft) },
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, autoCorrectEnabled = false, imeAction = ImeAction.Search),
                textStyle = LocalTextStyle.current.copy(fontSize = 17.sp, fontWeight = FontWeight.SemiBold))
            if (dangTim) { Spacer(Modifier.width(8.dp)); CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp) }
        }
        loiTim?.let { T(it, 13.sp, color = C.bad) }
        kq?.let { r ->
            r.khach.forEach { k ->
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(C.card).clickable(enabled = enabled) { chonKhach(VoucherChon.Khach(k), k.don) }.padding(horizontal = 12.dp, vertical = 10.dp)) {
                    T(k.ten, 15.sp, FontWeight.SemiBold)
                    if (k.phu.isNotEmpty()) T(k.phu, 13.sp, color = C.inkSoft)
                }
            }
            r.soMoi?.let { s ->
                T("Chưa có khách số ${s.sdt}. Chọn cửa hàng để ${nhanMoi.replaceFirstChar { it.lowercase() }}.", 13.sp, color = C.inkSoft)
                s.pos.forEach { p -> OutlinedButton({ chonKhach(VoucherChon.Moi(s.sdt, p), emptyList()) }, Modifier.fillMaxWidth(), enabled = enabled) { T("$nhanMoi · ${p.ten}", 14.sp, FontWeight.SemiBold, C.brand) } }
            }
            if (r.khach.isEmpty() && r.soMoi == null) T(r.goiY ?: "Không thấy khách nào. Gõ thêm số hoặc chữ.", 13.sp, color = C.inkSoft)
        }
    }
}

/** Phần dưới thẻ kết quả (Bản 30): mã đang đính cho ai, khối đính, câu trả lời, gỡ đính, lịch sử tờ. */
@Composable fun VoucherDinhPhan(k: VoucherKiem, lan: Int, dinhKQ: VoucherDinhKQ?, setDinhKQ: (VoucherDinhKQ?) -> Unit,
                                dangDinh: Boolean, setDangDinh: (Boolean) -> Unit, dangGoDinh: Boolean, setDangGoDinh: (Boolean) -> Unit,
                                conLa: (Int) -> Boolean, nhanGo: String = "Gỡ đính", xemLichSu: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    var hoiGo by remember(lan) { mutableStateOf(false) }
    var loiGo by remember(lan) { mutableStateOf<String?>(null) }
    VoucherDinhLuong.dangDinh(k.dinh, dinhKQ)?.dongHien?.takeIf { it.isNotEmpty() }?.let { ds ->
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) { T("Đang đính", 13.sp, FontWeight.SemiBold, C.inkSoft); ds.forEach { T(it, 14.sp) } }
    }
    val ma = k.ma
    // Mỗi lượt kiểm một khối mới: chữ tìm và khách đã chọn của tờ trước không sót sang tờ sau.
    if (k.choDinh && dinhKQ == null && ma != null) key(lan) {
        VoucherKhoiDinh(ma, dangDinh, setDangDinh) { r -> if (conLa(lan)) setDinhKQ(r) }
    }
    dinhKQ?.let { VoucherHopTraLoi(it.mau, it.tieuDe, it.dong) }
    val to = dinhKQ?.to ?: k.to
    val goDuoc = dinhKQ?.goDuoc ?: k.goDuoc
    val goNhac = if (dinhKQ != null) dinhKQ.goNhac else k.goNhac
    if (goDuoc && to != null) {
        if (hoiGo) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(C.bad.copy(alpha = .08f)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            T((if (nhanGo == "Gỡ đính") "Gỡ đính mã này khỏi khách?" else "$nhanGo?") + " Mã về lại chưa dùng.", 14.sp, FontWeight.SemiBold)
            loiGo?.let { T(it, 13.sp, color = C.bad) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton({
                    if (dangGoDinh) return@OutlinedButton
                    setDangGoDinh(true); loiGo = null
                    scope.launch {
                        try {
                            val r = VoucherDinhKQ.from(Api.send(VoucherDinhPaths.DINH, "POST", VoucherDinhPaths.goDinh(to)))
                            if (conLa(lan)) { if (r.ok) { setDinhKQ(r); hoiGo = false } else loiGo = (listOf(r.tieuDe) + r.dong).joinToString(" ") }
                        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
                        catch (e: Exception) { if (conLa(lan)) loiGo = VoucherLoi.cau(e) }
                        finally { setDangGoDinh(false) }
                    }
                }, Modifier.weight(1f), enabled = !dangGoDinh) { T(if (dangGoDinh) "Đang gỡ…" else nhanGo, 14.sp, FontWeight.SemiBold, C.bad) }
                OutlinedButton({ hoiGo = false; loiGo = null }, Modifier.weight(1f), enabled = !dangGoDinh) { T("Thôi", 14.sp, FontWeight.SemiBold) }
            }
        } else OutlinedButton({ hoiGo = true }) { Icon(Icons.AutoMirrored.Filled.Undo, null, Modifier.size(16.dp), tint = C.bad); Spacer(Modifier.width(6.dp)); T(nhanGo, 14.sp, FontWeight.SemiBold, C.bad) }
    } else if (!goNhac.isNullOrEmpty()) T(goNhac, 13.sp, color = C.inkSoft)
    if (to != null) OutlinedButton({ xemLichSu(to) }) { Icon(Icons.Filled.History, null, Modifier.size(16.dp), tint = C.brand); Spacer(Modifier.width(6.dp)); T("Lịch sử tờ này", 14.sp, FontWeight.SemiBold, C.brand) }
}

/** Lịch sử một tờ: mới nhất ở trên. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun VoucherLichSuSheet(to: String, dismiss: () -> Unit) {
    val l = load("voucher-lich-su", to) { VoucherLichSu.from(Api.send(VoucherDinhPaths.LICH_SU, "POST", VoucherDinhPaths.lichSu(to))) }
    SafeSheet(dismiss) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                T("Lịch sử tờ này", 18.sp, FontWeight.Bold, modifier = Modifier.weight(1f))
                TextButton(dismiss) { T("Đóng", 14.sp, FontWeight.SemiBold, C.brand) }
            }
            val ls = l.data
            if (ls != null) {
                ls.ma?.let { Text(it, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, fontFamily = FontFamily.Monospace, color = C.ink) }
                ls.qua?.let { T(it, 14.sp, color = C.inkSoft) }
                T("Mới nhất ở trên", 12.sp, FontWeight.SemiBold, C.inkSoft)
                if (ls.dong.isEmpty()) T("Chưa có dòng nào.", 14.sp, color = C.inkSoft)
                ls.dong.forEach { e ->
                    Row(verticalAlignment = Alignment.Top) {
                        Box(Modifier.padding(top = 6.dp).size(9.dp).clip(CircleShape).background(voucherMauChu(VoucherMau.of(e.mau))))
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Row { T(e.nhan, 15.sp, FontWeight.SemiBold, modifier = Modifier.weight(1f)); T(e.luc, 12.sp, color = C.inkSoft) }
                            e.phu.forEach { T(it, 13.sp, color = C.inkSoft) }
                        }
                    }
                }
            } else if (l.error != null) {
                T(l.error ?: "", 14.sp, color = C.bad)
                OutlineButton("Tải lại") { l.reload() }
            } else Box(Modifier.fillMaxWidth().padding(20.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        }
    }
}

// ---------- Hạn dùng voucher ----------

/** Thẻ "Hạn dùng voucher" (GET /api/voucher/bo). Chủ hệ thống (sua) đổi được hạn; chữ in trên tờ không đổi theo. Lỗi hay máy chủ cũ thì ẩn. */
@Composable fun VoucherHanThe() {
    val scope = rememberCoroutineScope()
    var ds by remember { mutableStateOf<VoucherBoDs?>(null) }
    var moPhieu by remember { mutableStateOf(false) }
    var bao by remember { mutableStateOf<String?>(null) }
    suspend fun tai() {
        ds = try { VoucherBoDs.from(Api.get(VoucherPaths.BO)).takeIf { it.hien } }
            catch (e: kotlinx.coroutines.CancellationException) { throw e }
            catch (_: Exception) { null }
    }
    LaunchedEffect(Unit) { tai() }
    val d = ds ?: return
    Panel {
        Row(verticalAlignment = Alignment.CenterVertically) {
            T("Hạn dùng voucher", 15.sp, FontWeight.SemiBold, modifier = Modifier.weight(1f))
            if (d.sua) OutlinedButton({ moPhieu = true }) { T("Đổi hạn", 13.sp, FontWeight.SemiBold, C.brand) }
        }
        val dau = d.bo.first()
        if (VoucherHan.cungHan(d.bo)) {
            HanDong(VoucherHan.dong(dau), dau.conNgay < 0)
            T("Áp dụng cho cả ${d.bo.size} loại quà.", 12.sp, color = C.inkSoft)
        } else d.bo.forEach { b -> Column { T(b.ten, 13.sp, FontWeight.SemiBold); HanDong(VoucherHan.dong(b), b.conNgay < 0) } }
        bao?.let { Row(verticalAlignment = Alignment.CenterVertically) { Icon(Icons.Filled.CheckCircle, null, Modifier.size(16.dp), tint = C.good); Spacer(Modifier.width(6.dp)); T(it, 13.sp, FontWeight.SemiBold, C.good) } }
    }
    if (moPhieu) VoucherDoiHanDialog(d, { moPhieu = false }) {
        moPhieu = false; bao = "Đã đổi hạn dùng"
        scope.launch { tai(); delay(4000); bao = null }
    }
}

@Composable private fun HanDong(s: String, het: Boolean) = T(s, 14.sp, if (het) FontWeight.SemiBold else FontWeight.Normal, if (het) C.bad else C.ink)

/** Phiếu đổi hạn: chọn ngày, phạm vi (cả các loại quà hoặc một loại), cảnh báo không chặn lưu. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun VoucherDoiHanDialog(ds: VoucherBoDs, dismiss: () -> Unit, xong: () -> Unit) {
    val scope = rememberCoroutineScope()
    val homNay = ds.homNay?.takeIf { VoucherHan.ngayHopLe(it) } ?: VNDate.today().toString()
    var ngay by remember { mutableStateOf(VoucherHan.macDinh(ds, homNay)) }
    var chon by remember { mutableStateOf<Int?>(null) }
    var dangGui by remember { mutableStateOf(false) }
    var loi by remember { mutableStateOf<String?>(null) }
    var moLich by remember { mutableStateOf(false) }
    SafeAlert({ if (!dangGui) dismiss() }, confirmButton = {
        TextButton({
            if (dangGui) return@TextButton
            dangGui = true; loi = null
            scope.launch {
                try {
                    val r = Api.send(VoucherPaths.BO, "POST", VoucherHan.than(ngay, chon))
                    if (r["ok"].b) xong() else loi = r["error"].str ?: "Chưa đổi được hạn dùng."
                } catch (e: kotlinx.coroutines.CancellationException) { throw e }
                catch (e: Exception) { loi = VoucherLoi.cau(e) }
                finally { dangGui = false }
            }
        }, enabled = !dangGui) { T(if (dangGui) "Đang lưu…" else "Lưu hạn mới", 14.sp, FontWeight.Bold, C.brand) }
    }, dismissButton = { TextButton({ dismiss() }, enabled = !dangGui) { T("Đóng", 14.sp) } }, title = { T("Đổi hạn dùng", 17.sp, FontWeight.Bold) }, text = {
        Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton({ moLich = true }, Modifier.fillMaxWidth()) { T("Hạn mới: đến hết ${VoucherHan.hien(ngay)}", 15.sp, FontWeight.SemiBold) }
            if (ds.bo.size >= 2) {
                T("Phạm vi", 13.sp, FontWeight.SemiBold, C.inkSoft)
                (listOf<Pair<Int?, String>>(null to "Cả ${ds.bo.size} loại quà") + ds.bo.map { it.id to it.ten }).forEach { (id, ten) ->
                    Row(Modifier.fillMaxWidth().clickable { chon = id }, verticalAlignment = Alignment.CenterVertically) { RadioButton(chon == id, { chon = id }); T(ten, 14.sp) }
                }
            }
            VoucherHan.canhBao(ngay, homNay, VoucherHan.dangDung(ds, chon)).forEach { c ->
                Row(verticalAlignment = Alignment.Top) { Icon(Icons.Filled.Warning, null, Modifier.size(16.dp), tint = C.warn); Spacer(Modifier.width(6.dp)); T(c.cau, 13.sp, color = C.warn) }
            }
            T("Chữ in trên tờ không đổi theo.", 13.sp, color = C.inkSoft)
            loi?.let { T(it, 13.sp, FontWeight.SemiBold, C.bad) }
        }
    })
    if (moLich) {
        // Ngày chọn theo lịch UTC của DatePicker, đổi thẳng sang "yyyy-MM-dd" (không lệch ngày theo múi giờ máy).
        val st = rememberDatePickerState(initialSelectedDateMillis = LocalDate.parse(ngay).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli())
        SafeDatePicker({ moLich = false }, confirmButton = {
            TextButton({ st.selectedDateMillis?.let { ngay = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString() }; moLich = false }) { T("Chọn", 14.sp, FontWeight.Bold, C.brand) }
        }, dismissButton = { TextButton({ moLich = false }) { T("Huỷ", 14.sp) } }) { DatePicker(st) }
    }
}
