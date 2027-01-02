package vn.megatech.tonghoppos

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// Đợt 4, chép từ iPhone: Quét voucher (Voucher.swift), mục Khác (Tabs.swift MoreHome), Cài đặt trên máy này (AppSettings.swift),
// Trang cá nhân (ProfileView.swift), Nhân sự (HRViews.swift), Tìm mọi thứ (GlobalSearch.swift). Logic thuần ở Dot4Logic.kt.

fun hrTone(k: String) = when (k) { "green" -> Tone.Green; "orange" -> Tone.Orange; "blue" -> Tone.Blue; "purple" -> Tone.Purple; "red" -> Tone.Red; else -> Tone.Gray }
fun voucherMauChu(m: VoucherMau) = when (m) { VoucherMau.Tot -> C.good; VoucherMau.LuuY -> C.warn; VoucherMau.Xau -> C.bad; VoucherMau.Thuong -> C.inkSoft }
private fun mauHinh(m: VoucherMau) = when (m) { VoucherMau.Tot -> Icons.Filled.Verified; VoucherMau.LuuY -> Icons.Filled.Warning; VoucherMau.Xau -> Icons.Filled.Cancel; VoucherMau.Thuong -> Icons.Filled.Help }

object VoucherAccess {
    /** Lối vào: quyền trang "voucher" trên /me, hoặc phamVi.muc có "voucher" (tài khoản giới hạn). */
    fun coLoiVao(me: MeInfo?): Boolean = me != null && (me.canView("voucher") || me.phamVi?.muc?.contains("voucher") == true)
}

// ---------- Voucher ----------

/** Thẻ "Kiểm mã voucher" ở màn Của tôi (phamVi.muc có "voucher"). */
@Composable fun VoucherCuaToiCard() {
    val nav = LocalNav.current
    Panel(onClick = { nav.push(Screen.Page("voucher")) }) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconBox(Icons.Filled.QrCodeScanner, C.brand); Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) { T("Kiểm mã voucher", 15.sp, FontWeight.Bold); T("Quét QR hoặc gõ 6 ký tự cuối, phát tờ cho đơn", 12.sp, color = C.inkSoft) }
            Icon(Icons.Filled.ChevronRight, null, tint = C.inkSoft)
        }
    }
}

/** Màn Quét voucher. Không lưu mã xuống máy, không ghi mã ra log. */
@Composable fun VoucherScreen() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val clip = LocalClipboardManager.current
    val focus = LocalFocusManager.current
    val donFocus = remember { FocusRequester() }
    var khongQuyen by remember { mutableStateOf(false) }
    var lyDo by remember { mutableStateOf<String?>(null) }
    var dangHoi by remember { mutableStateOf(false) }
    var ketQua by remember { mutableStateOf<VoucherKiem?>(null) }
    var goTay by remember { mutableStateOf("") }
    var soDon by remember { mutableStateOf(TextFieldValue("")) }
    var dangPhat by remember { mutableStateOf(false) }
    var phat by remember { mutableStateOf<VoucherPhat?>(null) }
    var chonPos by remember { mutableStateOf<List<VoucherCuaHang>?>(null) }
    var daChep by remember { mutableStateOf(false) }
    var hoiGo by remember { mutableStateOf(false) }
    var dangGo by remember { mutableStateOf(false) }
    var daGo by remember { mutableStateOf<VoucherPhat?>(null) }
    var loiGo by remember { mutableStateOf<String?>(null) }
    var hong by remember { mutableStateOf<String?>(null) }
    val luot = remember { VoucherLuot() }
    // Bản 30: đính cho khách, gỡ đính, lịch sử tờ.
    var dinhKQ by remember { mutableStateOf<VoucherDinhKQ?>(null) }
    var dangDinh by remember { mutableStateOf(false) }
    var dangGoDinh by remember { mutableStateOf(false) }
    var xemLichSu by remember { mutableStateOf<String?>(null) }
    val dangGhi = dangPhat || dangGo || dangDinh || dangGoDinh

    suspend fun hoiQuyen() {
        try { Api.get(VoucherPaths.BO); khongQuyen = false; lyDo = null }
        catch (e: ApiError) { if (e.code == 403) { khongQuyen = true; lyDo = e.message } else khongQuyen = false }
        catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (_: Exception) { khongQuyen = false }
    }
    suspend fun kiem(q: String) {
        val lan = luot.moi()
        dangHoi = true; ketQua = null; phat = null; soDon = TextFieldValue(""); daChep = false; hoiGo = false; daGo = null; hong = null; loiGo = null; dinhKQ = null
        var hongMoi: String? = null
        val kq = try {
            // Kiểm bằng POST, mã nằm trong thân. Máy chủ cũ chưa có POST (404/405) thì dùng GET cũ.
            try { VoucherKiem.from(Api.send(VoucherPaths.KIEM, "POST", mapOf("ma" to q))) }
            catch (e: ApiError) { if (e.code == 404 || e.code == 405) VoucherKiem.from(Api.get(VoucherPaths.kiemCu(q))) else throw e }
        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { if (VoucherLoi.thuLai(e)) hongMoi = q; VoucherLoi.kiem(e) }
        if (!luot.conLa(lan)) return
        ketQua = kq; hong = hongMoi; dangHoi = false
    }
    suspend fun guiPhat(k: VoucherKiem, pos: String?) {
        val ma = k.ma ?: return
        if (soDon.text.isEmpty() || dangPhat) return
        focus.clearFocus()
        val lan = luot.so
        dangPhat = true
        val p = try { VoucherPhat.from(Api.send(VoucherPaths.PHAT, "POST", VoucherPaths.phatBody(ma, soDon.text, pos))) }
            catch (e: kotlinx.coroutines.CancellationException) { dangPhat = false; throw e }
            catch (e: Exception) { VoucherLoi.phat(e) }
        dangPhat = false
        if (!luot.conLa(lan)) return
        phat = p
        if (p.phaiChonPos) chonPos = p.chonPos
        // Số đơn sai: bôi đen cả ô để gõ đè.
        if (p.suaDon) { soDon = soDon.copy(selection = TextRange(0, soDon.text.length)); runCatching { donFocus.requestFocus() } }
    }
    suspend fun guiGo(p: VoucherPhat) {
        val to = p.to ?: return
        if (dangGo) return
        val lan = luot.so
        dangGo = true; loiGo = null
        try {
            val r = VoucherPhat.from(Api.send(VoucherPaths.PHAT, "POST", VoucherPaths.goBody(to)))
            if (luot.conLa(lan)) { if (r.ok) { daGo = r; hoiGo = false; phat = null } else loiGo = (listOf(r.tieuDe) + r.dong).joinToString(" ") }
        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { if (luot.conLa(lan)) loiGo = VoucherLoi.cau(e) }
        finally { dangGo = false }
    }
    // Đính hay gỡ đính xong: hỏi lại máy chủ để dòng đầu thẻ đổi theo (không còn "Chưa dùng, đính được cho khách").
    // Hỏi lại lỗi thì giữ dòng cũ; câu trả lời đính vẫn hiện ở dưới.
    fun lamMoiDau(lan: Int) {
        val ma = ketQua?.ma ?: return
        scope.launch {
            val m = try { VoucherKiem.from(Api.send(VoucherPaths.KIEM, "POST", mapOf("ma" to ma))) }
                catch (e: kotlinx.coroutines.CancellationException) { throw e }
                catch (_: Exception) { null }
            if (m != null && luot.conLa(lan) && VoucherDinhLuong.thayDau(ketQua, m)) ketQua = m
        }
    }
    fun quetLai() {
        if (dangGhi) return
        luot.moi()
        dangHoi = false; hong = null; loiGo = null; ketQua = null; phat = null; goTay = ""; soDon = TextFieldValue(""); daChep = false; hoiGo = false; daGo = null; dinhKQ = null
    }
    fun quet() {
        val act = ctx as? FragmentActivity ?: return
        if (!VoucherMa.quetDuoc(dangHoi, dangGhi)) return
        val opts = GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build()
        AppLock.expectExternal()
        try {
            GmsBarcodeScanning.getClient(act, opts).startScan()
                .addOnSuccessListener { b ->
                    AppLock.finishExternal()
                    val q = VoucherMa.tuQR(b.rawValue ?: "")
                    // QR của thứ khác (mã vận đơn, link): nhắc, không gọi máy chủ.
                    if (q == null) Notice.show("QR này không phải voucher", true) else scope.launch { kiem(q) }
                }
                .addOnCanceledListener { AppLock.finishExternal() }
                .addOnFailureListener { AppLock.finishExternal(); Notice.show("Không mở được máy quét. Gõ 6 ký tự cuối của mã ở dưới.", true) }
        } catch (_: RuntimeException) { AppLock.finishExternal(); Notice.show("Không mở được máy quét. Gõ 6 ký tự cuối của mã ở dưới.", true) }
    }
    // Bỏ tờ đang xem và mở máy quét luôn cho tờ tiếp (iPhone quetLai bật lại camera).
    fun quetTiep() { if (dangGhi) return; quetLai(); quet() }
    fun kiemGoTay() {
        val q = goTay.trim()
        if (!VoucherMa.kiemDuoc(q, dangHoi, dangGhi)) return
        focus.clearFocus()
        scope.launch { kiem(q) }
    }
    LaunchedEffect(Unit) { hoiQuyen() }

    SubPage("Quét voucher") {
        if (khongQuyen) {
            Panel {
                Icon(Icons.Filled.Lock, null, tint = C.inkSoft)
                T("Chưa dùng được Quét voucher", 16.sp, FontWeight.Bold)
                T(lyDo ?: "Tài khoản này chưa được mở trang voucher.", 13.sp, color = C.inkSoft)
                OutlineButton("Kiểm lại quyền") { scope.launch { hoiQuyen() } }
            }
            return@SubPage
        }
        // 02/01/2027: voucher điện tử (nút Tạo voucher, Danh sách). Máy chủ cũ thì khối này không hiện.
        VdtLoiVao()
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(C.brandDeep).padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            T("Quét QR trên voucher", 18.sp, FontWeight.Bold, Color.White)
            T("Ô QR ở mặt sau của tờ, mã chữ ở mặt trước. Máy quét của Google mở ra, đưa ô QR vào giữa khung.", 13.sp, color = Color.White.copy(alpha = .85f))
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Color.White).clickable(enabled = !dangGhi && !dangHoi) { quet() }.padding(vertical = 13.dp),
                horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.QrCodeScanner, null, tint = C.brandDeep); Spacer(Modifier.width(8.dp))
                T(if (ketQua == null) "Mở máy quét" else "Quét tờ khác", 15.sp, FontWeight.Bold, C.brandDeep)
            }
        }
        if (dangHoi) Row(verticalAlignment = Alignment.CenterVertically) { CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp); Spacer(Modifier.width(10.dp)); T("Đang kiểm mã…", 14.sp, color = C.inkSoft) }
        val k = ketQua
        if (k != null && !dangHoi) {
            val m = k.kieu
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min).clip(RoundedCornerShape(18.dp)).background(C.card).border(1.dp, C.line, RoundedCornerShape(18.dp))) {
                Box(Modifier.width(5.dp).fillMaxHeight().background(voucherMauChu(m)))
                Column(Modifier.weight(1f).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.Top) {
                        Box(Modifier.size(48.dp).clip(RoundedCornerShape(14.dp)).background(voucherMauChu(m).copy(alpha = .12f)), contentAlignment = Alignment.Center) { Icon(mauHinh(m), null, tint = voucherMauChu(m)) }
                        Spacer(Modifier.width(12.dp))
                        Column { T(k.tieuDe, 20.sp, FontWeight.Bold, voucherMauChu(m)); k.ma?.takeIf { it.isNotEmpty() }?.let { Text(it, fontSize = 14.sp, fontFamily = FontFamily.Monospace, color = C.inkSoft) } }
                    }
                    k.dong.forEach { T(it, 15.sp) }
                    val h = hong
                    if (h != null) OutlineButton("Kiểm lại") { scope.launch { kiem(h) } }
                    else if (k.coGhiChu) OutlineButton(if (daChep) "Đã chép, dán vào ghi chú đơn Pancake" else "Chép ghi chú đơn") { clip.setText(AnnotatedString(k.ghiChu ?: "")); daChep = true }
                    // Phát xong thì ẩn ô số đơn (như web): chỉ còn câu trả lời và nút gỡ.
                    if (k.choPhat && daGo == null && phat?.ok != true && phat?.layToKhac != true) {
                        T("Số đơn của gói hàng", 14.sp, FontWeight.SemiBold, C.inkSoft)
                        OutlinedTextField(soDon, { v -> soDon = v.copy(text = VoucherMa.locDon(v.text)); if (phat?.ok != true) phat = null }, Modifier.fillMaxWidth().focusRequester(donFocus),
                            enabled = !dangPhat, singleLine = true, placeholder = { T("Số đơn của gói hàng", 15.sp, color = C.inkSoft) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done),
                            keyboardActions = KeyboardActions(onDone = { scope.launch { guiPhat(k, null) } }), textStyle = LocalTextStyle.current.copy(fontSize = 18.sp, fontWeight = FontWeight.SemiBold))
                        Button({ scope.launch { guiPhat(k, null) } }, Modifier.fillMaxWidth(), enabled = soDon.text.isNotEmpty() && !dangPhat, colors = ButtonDefaults.buttonColors(containerColor = C.brandDeep)) {
                            if (dangPhat) CircularProgressIndicator(Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp) else T("Phát tờ này", 15.sp, FontWeight.Bold, Color.White)
                        }
                    }
                    val p = phat
                    if (p != null && daGo == null) {
                        KqPhat(p)
                        if (p.goDuoc) {
                            if (hoiGo) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(C.bad.copy(alpha = .08f)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                T("Gỡ tờ này khỏi đơn ${soDon.text}? Tờ về lại chưa phát.", 14.sp, FontWeight.SemiBold)
                                loiGo?.let { T(it, 13.sp, color = C.bad) }
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedButton({ scope.launch { guiGo(p) } }, Modifier.weight(1f), enabled = !dangGo) { T(if (dangGo) "Đang gỡ…" else "Gỡ khỏi đơn", 14.sp, FontWeight.SemiBold, C.bad) }
                                    OutlinedButton({ hoiGo = false }, Modifier.weight(1f), enabled = !dangGo) { T("Thôi", 14.sp, FontWeight.SemiBold) }
                                }
                            } else OutlineButton("Gỡ khỏi đơn này") { hoiGo = true }
                        }
                    }
                    daGo?.let { KqPhat(it) }
                    // Voucher điện tử: chọn khách đang mua, giá trị đơn, Dùng / Vẫn dùng. Dùng xong thì phần dưới (gỡ, lịch sử) như đính.
                    if (k.dienTu != null && dinhKQ?.ok != true) VdtKiemPhan(k, luot.so, { luot.conLa(it) }, dangDinh, { dangDinh = it }, { m -> ketQua = m }) { r -> dinhKQ = r; if (r.ok) lamMoiDau(luot.so) }
                    VoucherDinhPhan(k, luot.so, dinhKQ, { dinhKQ = it; if (it?.ok == true) lamMoiDau(luot.so) }, dangDinh, { dangDinh = it }, dangGoDinh, { dangGoDinh = it }, { luot.conLa(it) },
                        if (k.dienTu != null) "Gỡ, dùng nhầm" else "Gỡ đính") { xemLichSu = it }
                }
            }
            if (dangGhi) OutlineButton("Đang ghi…") {}
            else {
                if (VoucherMa.quetTiepLaChinh(phat?.ok == true, dinhKQ?.ok == true)) PrimaryButton("Quét tờ tiếp theo", Icons.Filled.QrCodeScanner) { quetTiep() }
                else OutlineButton("Quét tờ khác") { quetTiep() }
                TextButton({ quetLai() }, Modifier.fillMaxWidth()) { T("Bỏ tờ này, gõ mã khác", 14.sp, FontWeight.SemiBold, C.brand) }
            }
        }
        Panel {
            T("QR mờ, không quét được?", 15.sp, FontWeight.SemiBold)
            T("Gõ 6 ký tự cuối của mã ở mặt trước.", 13.sp, color = C.inkSoft)
            Row(verticalAlignment = Alignment.CenterVertically) {
                // Không lọc chữ: gõ có dấu thì máy chủ nhắc tắt bộ gõ tiếng Việt.
                OutlinedTextField(goTay, { goTay = it.take(40) }, Modifier.weight(1f), enabled = !dangGhi, singleLine = true, placeholder = { T("6 ký tự cuối", 15.sp, color = C.inkSoft) },
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, autoCorrectEnabled = false, imeAction = ImeAction.Search),
                    keyboardActions = KeyboardActions(onSearch = { kiemGoTay() }), textStyle = LocalTextStyle.current.copy(fontSize = 20.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace))
                Spacer(Modifier.width(8.dp))
                Button({ kiemGoTay() }, enabled = VoucherMa.kiemDuoc(goTay, dangHoi, dangGhi), colors = ButtonDefaults.buttonColors(containerColor = C.brandDeep)) { T("Kiểm", 15.sp, FontWeight.Bold, Color.White) }
            }
        }
        // Bản 28: hạn dùng theo loại quà; chủ hệ thống đổi được hạn.
        VoucherHanThe()
    }
    xemLichSu?.let { to -> VoucherLichSuSheet(to) { xemLichSu = null } }
    chonPos?.let { ds ->
        AlertDialog({ chonPos = null }, confirmButton = {}, dismissButton = { TextButton({ chonPos = null }) { T("Huỷ") } }, title = { T("Chọn cửa hàng", 17.sp, FontWeight.Bold) }, text = {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                ds.forEach { c ->
                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).clickable { chonPos = null; ketQua?.let { k -> scope.launch { guiPhat(k, c.pos) } } }.padding(10.dp)) {
                        T(c.ten, 16.sp, FontWeight.SemiBold); c.khach?.takeIf { it.isNotEmpty() }?.let { T(it, 13.sp, color = C.inkSoft) }
                    }
                }
            }
        })
    }
}

@Composable private fun KqPhat(p: VoucherPhat) {
    val m = VoucherMau.of(p.mau)
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(voucherMauChu(m).copy(alpha = .1f)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        T(p.tieuDe, 16.sp, FontWeight.Bold, voucherMauChu(m)); p.dong.forEach { T(it, 14.sp) }
    }
}

// ---------- Mục Khác ----------

@Composable fun MoreRow(icon: ImageVector, tint: Color, title: String, sub: String?, danger: Boolean = false, external: Boolean = false, badge: Int = 0, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable { onClick() }.padding(horizontal = 14.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        IconBox(icon, tint, 36.dp); Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            // 29/12: chép theo iPhone bản 32 (MoreSettingsRowLabel): tên 14,5 đậm, dòng phụ 12 chữ mờ.
            T(title, 14.5.sp, FontWeight.Bold, if (danger) C.bad else P.ink)
            if (sub != null) T(sub, 12.sp, color = P.muted, maxLines = 2)
        }
        if (badge > 0) { Box(Modifier.clip(CircleShape).background(C.bad).padding(horizontal = 6.dp, vertical = 1.dp)) { T("$badge", 11.sp, FontWeight.Bold, Color.White) }; Spacer(Modifier.width(6.dp)) }
        Icon(if (external) Icons.Filled.OpenInNew else Icons.Filled.ChevronRight, null, Modifier.size(16.dp), tint = C.inkSoft)
    }
}

/** Một nhóm dòng trong một thẻ, có đường kẻ giữa các dòng. */
class MoreEntry(val icon: ImageVector, val tint: Color, val title: String, val sub: String?, val danger: Boolean = false, val badge: Int = 0, val onClick: () -> Unit)

@Composable private fun MoreGroup(title: String, rows: List<MoreEntry>) {
    if (rows.isEmpty()) return
    // 29/12: chép theo iPhone bản 32 (groupedSection): tên nhóm 13,5 đậm chữ mờ, các dòng trong thẻ trắng bản 23.
    T(title, 13.5.sp, FontWeight.Bold, P.muted, modifier = Modifier.padding(horizontal = 4.dp).padding(top = 2.dp))
    TheTrang(padding = PaddingValues(0.dp)) { rows.forEachIndexed { i, r -> MoreRow(r.icon, r.tint, r.title, r.sub, r.danger, badge = r.badge, onClick = r.onClick); if (i < rows.lastIndex) MoreVach() } }
}

/** Vạch ngăn giữa các dòng của mục Khác (lề trái 62 như iPhone). */
@Composable private fun MoreVach() { Box(Modifier.padding(start = 62.dp).fillMaxWidth().height(1.dp).background(P.vien)) }

/** Tab Khác như iPhone MoreHome: thẻ tài khoản, báo cáo & tra cứu, hệ thống & cài đặt, phiên đăng nhập, liên kết. */
@Composable fun MoreTab() {
    val nav = LocalNav.current; val scope = rememberCoroutineScope(); val ctx = LocalContext.current
    val me = Auth.info
    val modules = load("modules") { runCatching { Api.get(HrPaths.MODULES)["modules"].list }.getOrDefault(emptyList()) }
    val hr = modules.data?.firstOrNull { it["id"].s == "hr" }
    TabPage(header = { BigHeader("Khác", "Báo cáo chuyên sâu và hệ thống") }) {
        if (me != null) {
            // 29/12: chép theo iPhone bản 32 (profileHero): thẻ xanh duy nhất của màn Khác, chữ trắng, ảnh chữ cái nền trắng 18%.
            val chuc = me.title?.takeIf { it.isNotEmpty() } ?: when (me.role) { "owner" -> "Chủ hệ thống"; "director" -> "Giám đốc"; "lead" -> "Trưởng nhóm"; else -> "Nhân viên" }
            val (ten, dong) = HoSoThe.tach(me.displayName, chuc)
            TheXanh(onClick = { nav.push(Screen.Profile) }) {
                Row(Modifier.fillMaxWidth().heightIn(min = 58.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(54.dp).clip(CircleShape).background(Color.White.copy(alpha = .18f)), contentAlignment = Alignment.Center) {
                        T(HoSoThe.chuCai(ten), 19.sp, FontWeight.Bold, Color.White)
                    }
                    Spacer(Modifier.width(14.dp))
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) { T(ten, 18.sp, FontWeight.Bold, Color.White, 1); if (Demo.role != null) { Spacer(Modifier.width(8.dp)); Tag("Số ảo", Tone.Orange) } }
                        if (dong.isNotEmpty()) T(dong, 14.sp, color = Color.White.copy(alpha = .86f), maxLines = 2)
                        T("Trang cá nhân, hồ sơ công việc, bảo mật", 13.sp, FontWeight.Medium, Color.White.copy(alpha = .86f), 1)
                    }
                    Icon(Icons.Filled.ChevronRight, null, tint = Color.White.copy(alpha = .86f))
                }
            }
        }
        AppUpdateBanner()
        if (me?.mucGioiHan == null) TheTrang(padding = PaddingValues(0.dp)) { ScanQrRow(ctx as FragmentActivity) }
        MoreGroup("Kho Báo cáo & Tra cứu chuyên sâu", buildList {
            if (Auth.canView("monthly")) add(MoreEntry(Icons.Filled.CalendarMonth, C.good, "Báo cáo chốt cuối tháng", "Tổng hợp doanh thu, đơn chốt và tỷ lệ hoàn theo từng tháng") { nav.push(Screen.Page("monthly")) })
            if (Auth.canView("custom")) add(MoreEntry(Icons.Filled.Tune, C.blue, "Báo cáo tuỳ chỉnh", "Phân tích và đối chiếu số liệu theo khoảng ngày bất kỳ") { nav.push(Screen.Page("custom")) })
            if (Auth.canView("customers")) add(MoreEntry(Icons.Filled.Badge, C.blue, "Tra cứu Hồ sơ khách hàng", "Tìm theo SĐT hoặc tên, xem lịch sử đơn và tổng chi tiêu trọn đời") { nav.push(Screen.Page("customers")) })
            if (Auth.canView("raw-orders")) add(MoreEntry(Icons.Filled.Storage, C.purple, "Đối soát Đơn nguồn Pancake", "Kiểm tra danh sách đơn gốc đồng bộ trực tiếp từ ${Pos.order.size} cửa hàng") { nav.push(Screen.Page("raw-orders")) })
            if (VoucherAccess.coLoiVao(me)) add(MoreEntry(Icons.Filled.QrCodeScanner, C.brand, "Kiểm mã voucher", "Quét QR hoặc gõ mã, phát tờ cho đơn") { nav.push(Screen.Page("voucher")) })
            add(MoreEntry(Icons.Filled.TravelExplore, C.good, "Tìm mọi thứ", "Khách và đơn theo SĐT, tên, mã đơn, mã vận đơn trong phạm vi của bạn") { nav.push(Screen.Search) })
        })
        MoreGroup("Nhân sự", buildList {
            if (Auth.canView("people")) add(MoreEntry(Icons.Filled.Groups, C.purple, "Nhân sự", if (hr?.get("status")?.s == "down") "Mất kết nối web nhân sự, thử lại sau" else "Danh sách nhân sự và hồ sơ từng người", badge = hr?.get("badge")?.i ?: 0) { nav.push(Screen.Page("hr")) })
            if (Auth.canView("recruit")) add(MoreEntry(Icons.Filled.PersonAdd, C.blue, "Tuyển dụng", "Ứng viên theo vị trí và trạng thái") { nav.push(Screen.Page("recruit")) })
        })
        MoreGroup("Hệ thống, Cách tính & Bảo mật", buildList {
            if (Auth.canView("config")) add(MoreEntry(Icons.Filled.Settings, C.good, "Cấu hình ${Pos.order.size} POS & Cảnh báo Telegram", "Quản lý kết nối shop Pancake, lịch đồng bộ, phân quyền & bot") { nav.push(Screen.Page("config")) })
            if (Auth.canView("metrics")) add(MoreEntry(Icons.Filled.Calculate, C.warn, "Quy tắc cách tính số liệu", "Thiết lập công thức tỷ lệ chốt, mốc tính hoàn và đơn thành công") { nav.push(Screen.Page("metrics")) })
            if (Auth.canView("security")) add(MoreEntry(Icons.Filled.Shield, C.blue, "Bảo mật & Xác thực 2 lớp", "Đổi mật khẩu, mã 2FA, passkey và quản lý thiết bị đăng nhập") { nav.push(Screen.Page("security")) })
            if (Auth.canView("audit")) add(MoreEntry(Icons.Filled.Assignment, C.purple, "Nhật ký hoạt động hệ thống", "Tra cứu lịch sử đăng nhập, thao tác và xuất file của nhân sự") { nav.push(Screen.Page("audit")) })
            add(MoreEntry(Icons.Filled.PhoneAndroid, C.brand, "Cài đặt hiển thị trên máy này", "Ẩn số tiền, khoá vân tay / khuôn mặt, nhớ đăng nhập") { nav.push(Screen.Page("app-settings")) })
        })
        MoreGroup("Phiên đăng nhập & Tài khoản", listOf(
            MoreEntry(Icons.AutoMirrored.Filled.Logout, C.bad, "Đăng xuất", "Kết thúc phiên làm việc hiện tại trên thiết bị này", danger = true) { scope.launch { Auth.signOut() } },
            MoreEntry(Icons.Filled.PersonRemove, C.bad, "Xoá tài khoản", "Yêu cầu đóng và xoá vĩnh viễn tài khoản khỏi hệ thống", danger = true) { nav.push(Screen.DeleteAccount) },
        ))
        // Bản debug: đổi vai trò số ảo để xem giao diện từng vai trò.
        if (BuildConfig.DEBUG && Demo.role != null) {
            T("Bản thử · số ảo", 13.5.sp, FontWeight.Bold, P.muted, modifier = Modifier.padding(horizontal = 4.dp))
            TheTrang(padding = PaddingValues(0.dp)) {
                DemoData.ROLES.forEach { r ->
                    Row(Modifier.fillMaxWidth().clickable { Demo.set(r); AppPos.reset(); scope.launch { Auth.restore() } }.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        T(DemoData.roleTitle(r), 14.sp, if (Demo.role == r) FontWeight.Bold else FontWeight.Normal, modifier = Modifier.weight(1f))
                        if (Demo.role == r) Icon(Icons.Filled.Check, null, tint = C.brand)
                    }
                }
            }
        }
        TheTrang(padding = PaddingValues(0.dp)) {
            MoreRow(Icons.Filled.PrivacyTip, C.brand, "Chính sách bảo mật & Quyền riêng tư", "Xem cam kết bảo vệ dữ liệu trên web MEGATECH", external = true) { openUrl(ctx, Api.base + "/privacy") }
            MoreVach()
            MoreRow(Icons.Filled.Description, C.inkSoft, "Giấy phép", "Thành phần bên thứ ba trong app") { nav.push(Screen.Page("giay-phep")) }
        }
        T("Phiên bản ${BuildConfig.VERSION_NAME} (Build ${BuildConfig.VERSION_CODE}) · MEGATECH POS Operations", 10.sp, color = C.inkSoft, modifier = Modifier.fillMaxWidth(), align = TextAlign.Center)
    }
}

@Composable fun LicenseScreen() {
    SubPage("Giấy phép") {
        Panel {
            T("Bộ icon", 17.sp, FontWeight.Bold)
            T("Material Icons của Google, giấy phép Apache 2.0.", 15.sp)
            T("Máy quét QR: Google Play services (ML Kit code scanner).", 14.sp, color = C.inkSoft)
        }
    }
}

// ---------- Cài đặt trên máy này ----------

@Composable fun AppSettingsScreen() {
    val ctx = LocalContext.current
    LaunchedEffect(Unit) { HideMoney.load() }
    var nho by remember { mutableStateOf(Api.remember) }
    SubPage("Cài đặt trên máy này") {
        T("Chỉ lưu trên máy này, không đổi gì trên web.", 13.sp, color = C.inkSoft)
        T("Hiển thị", 13.sp, FontWeight.Bold, C.inkSoft)
        Panel(0.dp) {
            Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                IconBox(if (HideMoney.on) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, C.brand, 36.dp); Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) { T("Ẩn số tiền", 14.sp, FontWeight.Bold); T("Thay số tiền bằng ••• trên mọi màn. Bấm con mắt ở đầu màn cũng đổi được.", 12.sp, color = C.inkSoft) }
                Switch(HideMoney.on, { HideMoney.toggle() }, colors = SwitchDefaults.colors(checkedTrackColor = C.good))
            }
            Divider0(62.dp)
            Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                IconBox(Icons.Filled.DarkMode, C.purple, 36.dp); Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) { T("Giao diện Sáng / Tối", 14.sp, FontWeight.Bold); T("Theo cài đặt của máy (đang ${if (Theme.dark) "Tối" else "Sáng"}). Đổi trong Cài đặt Android › Màn hình.", 12.sp, color = C.inkSoft) }
            }
        }
        T("Khoá app", 13.sp, FontWeight.Bold, C.inkSoft)
        Panel(0.dp) {
            Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                IconBox(Icons.Filled.Fingerprint, C.good, 36.dp); Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    T("Khoá khi ra khỏi app", 14.sp, FontWeight.Bold)
                    T(if (AppLock.canUse) "Luôn bật · Mở bằng vân tay, khuôn mặt hoặc mã khoá màn hình của máy." else "Máy chưa cài vân tay / khoá màn hình: mở lại bằng mật khẩu MEGATECH.", 12.sp, color = C.inkSoft)
                }
                Tag("Luôn bật", Tone.Green)
            }
            Divider0(62.dp)
            MoreRow(Icons.Filled.Lock, C.brand, "Khoá ngay", "Che số liệu cho tới khi xác thực lại") { if (Api.session != null) AppLock.locked = true else Notice.show("Bản thử số ảo không có phiên để khoá.") }
            Divider0(62.dp)
            Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                IconBox(Icons.Filled.Devices, C.blue, 36.dp); Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) { T("Nhớ đăng nhập trên máy này", 14.sp, FontWeight.Bold); T("Tắt thì đóng app là phải đăng nhập lại. Phiên lưu được mã hoá trong kho khoá của máy.", 12.sp, color = C.inkSoft) }
                Switch(nho, { nho = it; Api.remember = it }, colors = SwitchDefaults.colors(checkedTrackColor = C.good))
            }
        }
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(C.brandSoft).padding(12.dp)) {
            Icon(Icons.Filled.Info, null, tint = C.good); Spacer(Modifier.width(10.dp))
            T("Đổi mật khẩu, mã 2 lớp và thiết bị đăng nhập nằm ở Khác › Bảo mật & Xác thực 2 lớp.", 12.sp)
        }
        OutlineButton("Mở cài đặt app của Android") {
            runCatching { ctx.startActivity(android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:" + ctx.packageName))) }
        }
    }
}

// ---------- Trang cá nhân ----------

@Composable fun ProfileScreen() {
    val nav = LocalNav.current; val scope = rememberCoroutineScope()
    var notice by remember { mutableStateOf<String?>(null) }
    var askContact by remember { mutableStateOf(false) }
    var password by remember { mutableStateOf(false) }
    val l = load("ho-so") {
        try { MyProfile.from(Api.get("/api/app/ca-nhan")) }
        catch (e: ApiError) { if (e.code == 404 || e.code == 405) Auth.info?.let { MyProfile.fromMe(it) } else throw e }
    }
    val p = l.data
    SubPage("Trang cá nhân", l.loading && l.data != null, { l.reload() }) {
        notice?.let { Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(C.brandSoft).padding(12.dp), verticalAlignment = Alignment.CenterVertically) { Icon(Icons.Filled.CheckCircle, null, tint = C.good); Spacer(Modifier.width(8.dp)); T(it, 12.sp, FontWeight.SemiBold) } }
        ErrorLine(l.error)
        val name = p?.displayName ?: Auth.info?.displayName ?: "MEGATECH"
        Panel {
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Avatar(name, 86.dp)
                Row(verticalAlignment = Alignment.CenterVertically) { T(p?.immutableName ?: name, 19.sp, FontWeight.Bold); Spacer(Modifier.width(6.dp)); Icon(Icons.Filled.Lock, null, Modifier.size(14.dp), tint = C.inkSoft) }
                T("Tên mặc định trên POS kèm mã nhân viên · Không chỉnh sửa", 12.sp, color = C.inkSoft, align = TextAlign.Center)
            }
        }
        if (p == null) { if (l.loading) { Skeleton(160.dp); Skeleton(140.dp) } else if (l.error != null) OutlineButton("Tải lại") { l.reload() } }
        else {
            Panel {
                Row(verticalAlignment = Alignment.CenterVertically) { T("Hồ sơ công việc", 15.sp, FontWeight.Bold, modifier = Modifier.weight(1f)); Tag("Chỉ xem", Tone.Gray) }
                ReadRow(Icons.Filled.Tag, "Mã nhân viên", p.employeeCode ?: "Chưa gắn mã NV"); Divider0()
                ReadRow(Icons.Filled.Business, "Bộ phận", p.department); Divider0()
                ReadRow(Icons.Filled.Groups, "Team", p.teamName ?: "Chưa phân team"); Divider0()
                ReadRow(Icons.Filled.AdminPanelSettings, "Vai trò", p.roleLabel); Divider0()
                ReadRow(Icons.Filled.SupervisorAccount, "Mentor", p.mentorName ?: "—"); Divider0()
                ReadRow(Icons.Filled.Star, "Trưởng nhóm (Leader)", p.leaderName ?: "—"); Divider0()
                ReadRow(Icons.Filled.Storefront, "POS đang làm", if (p.posNames.isEmpty()) "Chưa phân POS" else p.posNames.joinToString(", "))
            }
            Panel {
                Row(verticalAlignment = Alignment.CenterVertically) { T("Số điện thoại & Email", 15.sp, FontWeight.Bold, modifier = Modifier.weight(1f)); if (p.pending != null) Tag("Đang chờ duyệt", Tone.Orange) else Tag("Cần duyệt khi đổi", Tone.Blue) }
                ReadRow(Icons.Filled.Phone, "Số điện thoại hiện tại", p.phone?.let { Mask.phone(it) } ?: "Chưa cập nhật"); Divider0()
                ReadRow(Icons.Filled.Email, "Email hiện tại", Mask.email(p.email))
                p.pending?.let { r ->
                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(C.warn.copy(alpha = .1f)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        T("Yêu cầu thay đổi đang chờ Chủ hệ thống / HR duyệt", 13.sp, FontWeight.Bold)
                        r.phone?.takeIf { it.isNotEmpty() }?.let { T("• SĐT xin đổi: ${Mask.phone(it)}", 12.sp) }
                        r.email?.takeIf { it.isNotEmpty() }?.let { T("• Email xin đổi: ${Mask.email(it)} (cần bấm mã xác nhận gửi tới email mới)", 12.sp) }
                        T("Gửi lúc ${Fmt.dateTime(r.requestedAt)} · Khi chưa duyệt hệ thống vẫn giữ thông tin cũ ở trên.", 11.sp, color = C.inkSoft)
                    }
                }
                OutlineButton(if (p.pending == null) "Gửi yêu cầu đổi SĐT / Email" else "Cập nhật yêu cầu đang chờ duyệt") { askContact = true }
            }
        }
        Panel(0.dp) {
            T("Bảo mật tài khoản & Thiết bị", 15.sp, FontWeight.Bold, modifier = Modifier.padding(start = 14.dp, top = 14.dp))
            MoreRow(Icons.Filled.Fingerprint, C.good, "Khoá app bằng vân tay / khuôn mặt", "Luôn bật trên Android · Cài đặt trên máy này") { nav.push(Screen.Page("app-settings")) }
            Divider0(62.dp)
            MoreRow(Icons.Filled.Key, C.ink, "Đổi mật khẩu đăng nhập", null) { password = true }
            Divider0(62.dp)
            MoreRow(Icons.Filled.Shield, C.good, "Xác thực 2 lớp & Phiên đăng nhập", null) { nav.push(Screen.Page("security")) }
        }
    }
    if (password) PasswordDialog({ password = false }) { password = false; notice = "Đã đổi mật khẩu. Đăng nhập lại để tiếp tục."; scope.launch { delay(1200); Auth.signOut() } }
    if (askContact && p != null) ContactChangeDialog(p, { askContact = false }) { msg -> askContact = false; notice = msg; l.reload() }
}

@Composable private fun ReadRow(icon: ImageVector, label: String, value: String) {
    Row(verticalAlignment = Alignment.Top) {
        Icon(icon, null, Modifier.size(16.dp), tint = C.inkSoft); Spacer(Modifier.width(10.dp))
        T(label, 12.sp, color = C.inkSoft, modifier = Modifier.weight(1f))
        Spacer(Modifier.width(8.dp))
        T(value, 13.sp, FontWeight.SemiBold, align = TextAlign.End, modifier = Modifier.widthIn(max = 220.dp))
    }
}

/** Xin đổi SĐT / Email: Chủ hệ thống hoặc HR duyệt trên web. Bản thử không gửi đi đâu. */
@Composable private fun ContactChangeDialog(p: MyProfile, dismiss: () -> Unit, done: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    var phone by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    AlertDialog(dismiss, title = { T("Xin đổi SĐT / Email", 17.sp, FontWeight.Bold) }, text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            T("Đang áp dụng: ${p.phone?.let { Mask.phone(it) } ?: "Chưa có SĐT"} · ${Mask.email(p.email)}", 12.sp, color = C.inkSoft)
            OutlinedTextField(phone, { phone = it.filter { c -> c.isDigit() }.take(11) }, singleLine = true, label = { T("Số điện thoại mới (10–11 số)", 12.sp) }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone))
            OutlinedTextField(email, { email = it.trim() }, singleLine = true, label = { T("Email mới", 12.sp) }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, autoCorrectEnabled = false))
            error?.let { T(it, 12.sp, color = C.bad) }
            T("Chủ hệ thống hoặc HR sẽ duyệt yêu cầu trên web. Riêng email mới phải bấm thêm mã xác nhận gửi tới hộp thư mới. Trong lúc chờ duyệt, hệ thống vẫn giữ nguyên SĐT/email cũ.", 11.sp, color = C.inkSoft)
        }
    }, confirmButton = {
        TextButton({
            busy = true; error = null
            scope.launch {
                try {
                    val r = Api.send("/api/app/ca-nhan", "POST", buildMap { put("action", "request_contact_change"); if (phone.isNotEmpty()) put("phone", phone); if (email.isNotEmpty()) put("email", email) })
                    if (r["ok"].b) done(r["message"].sn ?: "Đã gửi yêu cầu đổi thông tin liên hệ (Đang chờ duyệt).") else error = r["message"].sn ?: "Chưa gửi được."
                } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { error = e.message ?: "Chưa gửi được." }
                busy = false
            }
        }, enabled = !busy && (phone.isNotEmpty() || email.isNotEmpty())) { T(if (busy) "Đang gửi…" else "Gửi duyệt", 14.sp, FontWeight.Bold, C.brand) }
    }, dismissButton = { TextButton(dismiss) { T("Huỷ") } })
}

// ---------- Nhân sự ----------

/** Danh sách nhân sự (web nhân sự qua web tổng). App chỉ hiện trường máy chủ gửi, không có trường nhạy cảm. */
@Composable fun HrPeopleScreen(tabs: @Composable () -> Unit = {}, office0: String = "", dept0: String = "", status0: String = "working") {
    val nav = LocalNav.current
    var q by rememberSaveable { mutableStateOf("") }
    var office by rememberSaveable { mutableStateOf(office0) }
    var status by rememberSaveable { mutableStateOf(status0) }
    var dept by rememberSaveable { mutableStateOf(dept0) }
    val f = HrFilter(q, office, status, dept)
    var deptMenu by remember { mutableStateOf(false) }
    val l = load("hr-people") { HrPeople.from(Api.get(HrPaths.PEOPLE)) }
    SubPage("Nhân sự", l.loading && l.data != null, { l.reload() }) {
        tabs()
        SearchBox(q, "Tìm theo tên, mã nhân sự, số điện thoại", Modifier.fillMaxWidth(), { q = it }, {})
        val d = l.data
        if (d == null) { ErrorLine(l.error); if (l.error == null) { Skeleton(44.dp); Skeleton(300.dp) } else OutlineButton("Thử lại") { l.reload() }; return@SubPage }
        ChipRow {
            Chip("Mọi chi nhánh", office.isEmpty()) { office = "" }
            d.offices.forEach { o -> Chip(o.name, office == o.id) { office = o.id } }
            if (HrText.hasNoOffice(d) || office == "__none") Chip("Chưa rõ chi nhánh", office == "__none") { office = "__none" }
        }
        val depth = HrText.depths(d.departments.map { it.id to it.parentId })
        ChipRow {
            Box {
                Chip(if (dept == "__none") "Chưa xếp phòng" else d.departments.firstOrNull { it.id == dept }?.name ?: "Mọi phòng ban", dept.isNotEmpty(), chevron = true) { deptMenu = true }
                DropdownMenu(deptMenu, { deptMenu = false }) {
                    DropdownMenuItem({ T("Mọi phòng ban") }, { dept = ""; deptMenu = false })
                    DropdownMenuItem({ T("Chưa xếp phòng") }, { dept = "__none"; deptMenu = false })
                    d.departments.forEach { x -> DropdownMenuItem({ T("· ".repeat(minOf(3, depth[x.id] ?: 0)) + x.name) }, { dept = x.id; deptMenu = false }) }
                }
            }
            HrText.STATUSES.forEach { (k, label) -> Chip(label, status == k) { status = k } }
        }
        val list = HrText.rows(d, f)
        val live = d.departments.map { it.id }.toSet()
        val offices = d.offices.associate { it.id to it.name }
        Panel { T("Danh sách nhân sự", 12.sp, color = C.inkSoft); T("${Fmt.int(list.size.toDouble())} người", 24.sp, FontWeight.Bold); T("Theo bộ lọc chi nhánh · Trạng thái · Phòng ban đang chọn", 11.sp, color = C.inkSoft) }
        if (list.isEmpty()) Panel {
            T(if (f.dangLoc) "Không có ai khớp bộ lọc" else "Chưa có nhân sự", 15.sp, FontWeight.Bold)
            if (f.dangLoc) OutlineButton("Bỏ lọc") { q = ""; office = ""; status = "working"; dept = "" }
        } else Panel(0.dp) {
            list.forEachIndexed { i, p ->
                val (role, warn) = HrText.roleLine(p, live) { Fmt.day(it) }
                val sub = listOfNotNull(p.code, p.officeId?.let { offices[it] }).filter { it.isNotEmpty() }.joinToString(" · ")
                Row(Modifier.fillMaxWidth().clickable { nav.push(Screen.HrPerson(p.id)) }.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Avatar(p.name, 40.dp, hrTone(HrText.tone(p.status)).color); Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Row { T(p.name, 14.sp, FontWeight.SemiBold, maxLines = 1); p.nickname?.takeIf { it.isNotEmpty() }?.let { T(" ($it)", 12.sp, color = C.inkSoft, maxLines = 1) } }
                        T(role, 12.sp, color = if (warn) C.warn else C.inkSoft)
                        if (sub.isNotEmpty()) T(sub, 12.sp, color = C.inkSoft)
                    }
                    Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Tag(p.statusLabel ?: p.status ?: "—", hrTone(HrText.tone(p.status)))
                        if (p.concurrent > 0) T("+${p.concurrent} kiêm nhiệm", 11.sp, color = C.brand)
                    }
                    Icon(Icons.Filled.ChevronRight, null, tint = C.inkSoft)
                }
                if (i < list.lastIndex) Divider0(64.dp)
            }
        }
    }
}

@Composable private fun HrBrief(b: J, note: String?) {
    val nav = LocalNav.current
    Row(Modifier.fillMaxWidth().clickable { nav.push(Screen.HrPerson(b["id"].s)) }.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Avatar(b["full_name"].s.ifEmpty { "?" }, 32.dp); Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            T(HrText.displayName(b["full_name"].str), 13.sp, maxLines = 1)
            val sub = listOfNotNull(note, b["role_label"].str).filter { it.isNotEmpty() }.joinToString(" · ")
            if (sub.isNotEmpty()) T(sub, 11.sp, color = C.inkSoft, maxLines = 1)
        }
        Icon(Icons.Filled.ChevronRight, null, tint = C.inkSoft)
    }
}

@Composable fun HrPersonScreen(id: String) {
    val ctx = LocalContext.current
    LaunchedEffect(Unit) { HideMoney.load() }
    val l = load("hr-person", id) { Api.get(HrPaths.person(id)) }
    SubPage("Hồ sơ nhân sự", l.loading && l.data != null, { l.reload() }) {
        val d = l.data
        if (d == null) { ErrorLine(l.error); if (l.error == null) { Skeleton(120.dp); Skeleton(200.dp) }; return@SubPage }
        val e = d["employee"]
        val name = HrText.displayName(e["full_name"].str, e["code"].str)
        Panel {
            Row(verticalAlignment = Alignment.Top) {
                Avatar(name, 56.dp, hrTone(HrText.tone(e["status"].str)).color); Spacer(Modifier.width(12.dp))
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    T(name, 16.sp, FontWeight.Bold)
                    val sub = listOfNotNull(e["code"].str, e["nickname"].str?.takeIf { it.isNotEmpty() }?.let { "“$it”" }).joinToString(" · ")
                    if (sub.isNotEmpty()) T(sub, 12.sp, color = C.inkSoft)
                    val line = e["role_label"].str?.takeIf { it.isNotEmpty() } ?: if (e["status"].str == "da_nghi") e["left_on"].str?.let { "Đã nghỉ từ ${Fmt.day(it)}" } else "Chưa xếp phòng"
                    if (line != null) Box(Modifier.clip(RoundedCornerShape(6.dp)).background(C.purple.copy(alpha = .1f)).padding(6.dp)) { T(line, 13.sp) }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { Tag(e["status_label"].str ?: e["status"].str ?: "—", hrTone(HrText.tone(e["status"].str))); e["office_name"].str?.takeIf { it.isNotEmpty() }?.let { Tag(it, Tone.Blue, dot = true) } }
                }
            }
            val dial = HrText.dial(e["phone"].str)
            val mail = e["email"].str?.trim().orEmpty()
            // SĐT đã che (có •) thì không gọi được: không hiện nút.
            val callable = dial != null && e["phone"].s.none { it == '•' }
            if (callable || mail.isNotEmpty()) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (callable) { OutlineButton("Gọi") { openUrl(ctx, "tel:$dial") }; OutlineButton("Nhắn SMS") { openUrl(ctx, "sms:$dial") } }
                if (mail.isNotEmpty()) OutlineButton("Email") { openUrl(ctx, "mailto:$mail") }
            }
        }
        val perf = d["performance"]
        if (perf.isObject) {
            val thang = perf["month"].s.let { if (it.length >= 7) "${it.substring(5, 7)}/${it.take(4)}" else it }
            Row(verticalAlignment = Alignment.CenterVertically) { T("Bán hàng tháng $thang", 15.sp, FontWeight.Bold, modifier = Modifier.weight(1f)); Hint("Từ dữ liệu POS") }
            T("Tài khoản POS đang xem · Mọi POS · Tổng từ trước tới nay không cộng nhiều tài khoản", 11.sp, color = C.inkSoft)
            Panel {
                T("Doanh thu đơn chốt tháng $thang", 12.sp, color = C.inkSoft)
                T(if (HideMoney.on) "•••" else perf["revenue"].dn?.let { Fmt.shortMoney(it) } ?: "—", 26.sp, FontWeight.Bold)
                val delta = perf["revenue"].dn?.let { r -> Fmt.delta(r, perf["prevSameDays"].dn) }
                T("Cùng kỳ tháng trước (cùng số ngày): ${if (HideMoney.on) "•••" else Fmt.shortMoney(perf["prevSameDays"].d)}" + (delta?.let { " · $it" } ?: ""), 12.sp, color = C.inkSoft)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Panel(12.dp, Modifier.weight(1f)) { T("Đơn chốt trong tháng", 11.sp, color = C.inkSoft); T(Fmt.int(perf["closedOrders"].d), 18.sp, FontWeight.Bold) }
                Panel(12.dp, Modifier.weight(1f)) { T("Hạng doanh thu trong bộ phận", 11.sp, color = C.inkSoft); T(perf["rank"].dn?.let { "${it.toInt()}/${perf["peers"].i}" } ?: "—", 18.sp, FontWeight.Bold) }
            }
            val lt = perf["lifetime"]
            Panel(12.dp) { T("Doanh thu đơn chốt từ trước tới nay", 11.sp, color = C.inkSoft); T(if (HideMoney.on) "•••" else Fmt.shortMoney(lt["revenue"].d), 18.sp, FontWeight.Bold); T("${Fmt.int(lt["closedOrders"].d)} đơn chốt" + (lt["firstDay"].str?.let { " · từ ${Fmt.day(it)}" } ?: ""), 11.sp, color = C.inkSoft) }
            val pts = perf["series"].list.map { "T" + it["month"].s.takeLast(2) to it["revenue"].d }
            if (pts.isNotEmpty() && !HideMoney.on) Panel { Row { T("Doanh thu 6 tháng", 13.sp, FontWeight.Bold, modifier = Modifier.weight(1f)); Hint("Doanh thu đơn chốt theo tháng") }; BarChart(pts, money = true) }
        }
        Panel {
            T("Thông tin chung", 14.sp, FontWeight.Bold)
            val joined = e["joined_on"].str?.let { j -> Fmt.day(j) + (HrText.SOURCES[e["joined_source"].str ?: ""]?.let { " ($it)" } ?: "") }
            listOf("Mã nhân sự" to e["code"].str, "Số điện thoại" to e["phone"].str, "Email" to e["email"].str, "Giới tính" to HrText.gender(e["gender"].str),
                "Ngày sinh" to e["birth_date"].str?.let { Fmt.day(it) }, "Chi nhánh" to e["office_name"].str, "Trình độ" to e["education"].str, "Ngày vào" to joined,
                "Chính thức từ" to e["official_on"].str?.let { Fmt.day(it) }, "Hợp đồng" to HrText.contract(e["contract_type"].str), "Ngày nghỉ" to e["left_on"].str?.let { Fmt.day(it) },
                "Lý do nghỉ" to (e["leave_reason_label"].str ?: e["leave_reason"].str), "Ghi chú" to e["note"].str)
                .forEach { (k, v) -> if (!v.isNullOrEmpty()) Row { T(k, 12.sp, color = C.inkSoft, modifier = Modifier.width(120.dp)); T(v, 13.sp, modifier = Modifier.weight(1f)) } }
        }
        val asg = d["assignments"].list
        if (asg.isNotEmpty()) Panel {
            T("Vai trò & chức vụ", 14.sp, FontWeight.Bold)
            asg.forEach { a ->
                val open = a["open"].bn ?: a["end_on"].isNull
                val title = listOfNotNull(a["level_name"].str, a["title_name"].str).filter { it.isNotEmpty() }.joinToString(" · ")
                Row(verticalAlignment = Alignment.Top) {
                    Column(Modifier.weight(1f)) {
                        T(title.ifEmpty { "Chưa ghi chức danh" }, 13.sp, color = if (open) C.ink else C.inkSoft)
                        a["department_name"].str?.takeIf { it.isNotEmpty() }?.let { T(it, 11.sp, color = C.inkSoft) }
                        T("${a["start_on"].str?.let { Fmt.day(it) } ?: "—"} – ${a["end_on"].str?.let { Fmt.day(it) } ?: "nay"}", 11.sp, color = C.inkSoft)
                        a["manager_name"].str?.takeIf { it.isNotEmpty() }?.let { T("Quản lý trực tiếp: $it", 11.sp, color = C.inkSoft) }
                    }
                    if (!open) Tag("Đã kết thúc", Tone.Gray) else if (a["is_primary"].b) Tag("Chính", Tone.Green) else Tag("Kiêm nhiệm", Tone.Blue)
                }
            }
        }
        val chain = d["chain"].list; val reports = d["reports"].list
        if (chain.isNotEmpty() || reports.isNotEmpty()) Panel {
            if (chain.isNotEmpty()) { T("Báo cáo cho", 14.sp, FontWeight.Bold); chain.forEachIndexed { i, b -> HrBrief(b, if (i == 0) "Quản lý trực tiếp" else "Cấp trên") } }
            if (reports.isNotEmpty()) { if (chain.isNotEmpty()) Divider0(); T("Cấp dưới trực tiếp · ${reports.size} người", 14.sp, FontWeight.Bold); reports.forEach { HrBrief(it, null) } }
        }
        val hist = d["statusHistory"].list
        if (hist.isNotEmpty()) Panel {
            T("Lịch sử trạng thái", 14.sp, FontWeight.Bold)
            hist.forEach { s ->
                Row(verticalAlignment = Alignment.Top) {
                    Box(Modifier.padding(top = 5.dp).size(9.dp).clip(CircleShape).background(hrTone(HrText.tone(s["status"].str)).color)); Spacer(Modifier.width(10.dp))
                    Column {
                        T(s["status_label"].str ?: s["status"].str ?: "—", 13.sp)
                        T(s["effective_on"].str?.let { "Từ ${Fmt.day(it)}" } ?: "Chưa ghi ngày", 11.sp, color = C.inkSoft)
                        s["reason"].str?.takeIf { it.isNotEmpty() }?.let { T("Lý do: $it", 11.sp, color = C.inkSoft) }
                        s["note"].str?.takeIf { it.isNotEmpty() }?.let { T(it, 11.sp, color = C.inkSoft) }
                    }
                }
            }
        }
        val reqs = d["requests"].list
        if (reqs.isNotEmpty()) Panel {
            T("Yêu cầu thay đổi gần đây", 14.sp, FontWeight.Bold)
            reqs.take(10).forEach { r ->
                val (st, tone) = HrText.state(r["state"].str)
                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Row(verticalAlignment = Alignment.Top) { T(r["summary"].str ?: HrText.kind(r["kind"].str), 13.sp, modifier = Modifier.weight(1f)); Tag(st, hrTone(tone)) }
                    T("Gửi bởi ${r["requested_by_name"].str ?: "—"} · ${Fmt.dateTime(r["requested_at"].str)}", 11.sp, color = C.inkSoft)
                    r["decided_by_name"].str?.takeIf { it.isNotEmpty() }?.let { T("${if (r["state"].str == "rejected") "Từ chối" else "Duyệt"} bởi $it · ${Fmt.dateTime(r["decided_at"].str)}", 11.sp, color = C.inkSoft) }
                }
            }
            T("Duyệt hay từ chối yêu cầu nhân sự làm trên web nhân sự.", 11.sp, color = C.inkSoft)
        }
    }
}

// ---------- Tìm mọi thứ ----------

/** Màn tìm thống nhất (/api/app/khach-tim): khách và đơn theo SĐT, tên, mã đơn, mã vận đơn, đúng quyền POS và cấp bậc. */
@Composable fun GlobalSearchScreen() {
    val nav = LocalNav.current
    val focus = remember { FocusRequester() }
    var query by rememberSaveable { mutableStateOf("") }
    var result by remember { mutableStateOf<SearchResult?>(null) }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var tick by remember { mutableIntStateOf(0) }
    LaunchedEffect(Unit) { HideMoney.load(); delay(120); runCatching { focus.requestFocus() } }
    LaunchedEffect(query, tick, AppPos.pos) {
        val q = query.trim()
        if (!GlobalSearchLogic.canSearch(q)) { result = null; error = null; loading = false; return@LaunchedEffect }
        delay(250)
        loading = true
        try { result = SearchResult.from(Api.get(GlobalSearchLogic.path(q, AppPos.pos))); error = null }
        catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { error = loadErrorText(e) }
        finally { loading = false }
    }
    Column(Modifier.fillMaxSize().background(C.cream).imePadding()) {
        Row(Modifier.fillMaxWidth().background(C.card).statusBarsPadding().padding(horizontal = 8.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton({ nav.pop() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Đóng", tint = C.ink) }
            OutlinedTextField(query, { query = it }, Modifier.weight(1f).focusRequester(focus), singleLine = true, placeholder = { T("SĐT, tên khách, mã đơn, mã vận đơn…", 14.sp, color = C.inkSoft, maxLines = 1) },
                leadingIcon = { Icon(Icons.Filled.Search, null, tint = C.good) },
                trailingIcon = { if (loading) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp) else if (query.isNotEmpty()) IconButton({ query = "" }) { Icon(Icons.Filled.Cancel, "Xoá chữ", tint = C.inkSoft) } },
                keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { tick++ }))
        }
        val q = query.trim()
        val r = result
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            T("Phạm vi: ${if (AppPos.pos.isEmpty()) "Mọi POS được cấp" else "POS " + Pos.name(AppPos.pos)} · theo quyền tài khoản", 12.sp, color = C.inkSoft)
            if (!GlobalSearchLogic.canSearch(q)) Panel {
                T("Tìm nhanh toàn hệ thống theo quyền tài khoản", 14.sp, FontWeight.Bold)
                T("• Gõ 3–10 số điện thoại để tìm hồ sơ khách & đơn gần nhất\n• Gõ họ tên khách hàng (có dấu hoặc không dấu)\n• Gõ mã đơn hàng hoặc mã vận đơn (VTP, SPX, J&T, GHN, GHTK)", 13.sp, color = C.inkSoft)
            } else if (error != null && r == null) Panel { ErrorLine(error); OutlineButton("Thử lại") { tick++ } }
            else if (r != null && r.customers.isEmpty() && r.orders.isEmpty()) { if (!loading) Panel {
                T("Không tìm thấy khách hoặc đơn hàng khớp \"$q\"", 14.sp, FontWeight.SemiBold)
                T("Kết quả chỉ hiển thị trong phạm vi POS và cấp bậc của bạn.", 12.sp, color = C.inkSoft)
            } }
            else if (r != null) {
                if (r.customers.isNotEmpty()) Panel(0.dp) {
                    T("KHÁCH HÀNG (${r.customers.size})", 12.sp, FontWeight.Bold, C.inkSoft, modifier = Modifier.padding(start = 14.dp, top = 12.dp))
                    r.customers.forEachIndexed { i, c ->
                        val phone = c.fallbackPhone
                        Row(Modifier.fillMaxWidth().then(if (phone != null) Modifier.clickable { nav.push(Screen.Customer(c.posId, phone)) } else Modifier).padding(horizontal = 14.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                            Avatar(c.name, 38.dp, DeptColor.cskh); Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Row { T(c.name, 14.sp, FontWeight.SemiBold, maxLines = 1, modifier = Modifier.weight(1f)); T("${Fmt.int(c.orderCount)} đơn tạo", 12.sp, FontWeight.Bold, C.good) }
                                T(listOfNotNull(c.maskedPhone, c.posName, c.assignedName).filter { it.isNotEmpty() }.joinToString(" · "), 12.sp, color = C.inkSoft, maxLines = 1)
                                if (phone == null) T("Mở hồ sơ từ đơn của khách bên dưới", 11.sp, color = C.inkSoft)
                            }
                            if (phone != null) Icon(Icons.Filled.ChevronRight, null, tint = C.inkSoft)
                        }
                        if (i < r.customers.lastIndex) Divider0(62.dp)
                    }
                }
                if (r.orders.isNotEmpty()) Panel(0.dp) {
                    T("ĐƠN HÀNG (${r.orders.size})", 12.sp, FontWeight.Bold, C.inkSoft, modifier = Modifier.padding(start = 14.dp, top = 12.dp))
                    r.orders.forEachIndexed { i, o ->
                        Column(Modifier.fillMaxWidth().clickable { nav.push(Screen.Order(o.id)) }.padding(horizontal = 14.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("#${o.orderId}", fontSize = 14.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace, color = C.ink); Spacer(Modifier.width(6.dp))
                                Tag(o.statusName, statusTone(o.statusCode)); Spacer(Modifier.weight(1f))
                                T(if (HideMoney.on) "•••" else Fmt.shortMoney(o.net), 14.sp, FontWeight.Bold)
                            }
                            T(listOfNotNull(o.customerName ?: "Khách hàng", o.maskedPhone, o.posName).filter { it.isNotEmpty() }.joinToString(" · "), 12.sp, color = C.inkSoft, maxLines = 1)
                            if (o.carrierName != null || !o.trackingCode.isNullOrEmpty()) T(listOfNotNull(o.carrierName, o.trackingCode).joinToString(" · "), 12.sp, FontWeight.Medium, C.inkSoft)
                        }
                        if (i < r.orders.lastIndex) Divider0()
                    }
                }
            } else if (loading) Skeleton(160.dp)
        }
    }
}
