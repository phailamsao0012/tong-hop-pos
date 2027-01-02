package vn.megatech.tonghoppos

import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.net.Uri
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.Request
import java.io.ByteArrayOutputStream
import java.io.File

// Voucher điện tử (plan 2027-01-02-voucher-dien-tu): nút Tạo, ảnh hai mặt, chia sẻ cả hai ảnh, chép mã, kiểm với khách đang mua
// (sai khách đỏ, vẫn dùng được), danh sách có lọc, huỷ, gỡ dùng nhầm, lịch sử. Logic thuần ở VoucherDienTuLogic.kt.
// Máy chủ cũ (GET /api/voucher/dien-tu 404 hoặc không phải JSON) thì ẩn hết phần này. Không lưu ảnh voucher lâu dài.

/** Danh sách và loại dùng chung cho màn Quét voucher, trang Voucher điện tử và hồ sơ khách. */
object VdtStore {
    var ds by mutableStateOf<VdtDs?>(null)
    /** Máy chủ cũ hoặc tài khoản không xem được: ẩn hết phần điện tử. */
    var an by mutableStateOf(false)
    var loi by mutableStateOf<String?>(null)
    var dangTai by mutableStateOf(false)
    suspend fun tai() {
        dangTai = true
        try {
            val j = Api.get(VdtPaths.DS)
            if (!VdtMayChu.hopLe(j)) { an = true; ds = null } else { ds = VdtDs.from(j); an = false }
            loi = null
        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { if (VdtMayChu.an(e)) { an = true; ds = null } else loi = loadErrorText(e) }
        finally { dangTai = false }
    }
    /** Lối vào theo quyền trang voucher trên /me (nhân viên CSKH có "voucher" trong phamVi.muc). */
    fun coQuyen() = VoucherAccess.coLoiVao(Auth.info)
}

/** Một mặt ảnh: bytes PNG để chia sẻ, bitmap để xem. */
class VdtAnh(val png: ByteArray, val bmp: Bitmap)

/** Tải một mặt ảnh (PNG 1080 x 1720). Bản thử: app tự vẽ ảnh mẫu. 404 = không có hoặc không được xem. */
suspend fun vdtTaiAnh(to: String, mat: String): VdtAnh = withContext(Dispatchers.IO) {
    if (Demo.role != null) {
        val (ten, ma) = DemoVdt.anh(to) ?: throw ApiError("Không thấy ảnh voucher.", 404)
        val b = DemoVdtAnh.ve(mat, ten, ma)
        val out = ByteArrayOutputStream(); b.compress(Bitmap.CompressFormat.PNG, 100, out)
        return@withContext VdtAnh(out.toByteArray(), b)
    }
    val req = Request.Builder().url(Api.base + VdtPaths.anh(to, mat)).header("Accept", "image/png").header("User-Agent", "MEGATECH-Android/${BuildConfig.VERSION_NAME}")
        .header("X-Megatech-Client", "android").header("X-Megatech-Device", Api.deviceName).header("Cache-Control", "no-store").get().build()
    Api.http.newCall(req).execute().use { res ->
        if (res.code == 401) throw ApiError("Phiên đăng nhập đã hết, đăng nhập lại.", 401)
        if (!res.isSuccessful) throw ApiError(if (res.code == 404) "Không mở được ảnh voucher này." else "Máy chủ trả lỗi ${res.code}.", res.code)
        val bytes = res.body.bytes()
        val b = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: throw ApiError("Ảnh voucher hỏng, thử lại.", 0)
        VdtAnh(bytes, b)
    }
}

/** Mở bảng Chia sẻ của máy với cả hai ảnh (Zalo nhận cùng lúc). Tệp tạm ghi đè tên cố định, mỗi lần chia sẻ xoá tệp cũ. */
fun vdtChiaSe(ctx: Context, anh: List<VdtAnh>) {
    val dir = File(ctx.cacheDir, "exports").apply { mkdirs() }
    dir.listFiles()?.filter { it.name.startsWith("voucher-") }?.forEach { it.delete() }
    val uris = ArrayList<Uri>()
    anh.forEachIndexed { i, a ->
        val f = File(dir, VdtChu.tepAnh(VdtPaths.MAT.getOrElse(i) { "mat$i" }))
        f.writeBytes(a.png)
        uris.add(FileProvider.getUriForFile(ctx, BuildConfig.APPLICATION_ID + ".files", f))
    }
    if (uris.isEmpty()) return
    val send = Intent(Intent.ACTION_SEND_MULTIPLE).setType("image/png").putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    send.clipData = ClipData.newRawUri("voucher", uris[0]).apply { uris.drop(1).forEach { u -> addItem(ClipData.Item(u)) } }
    ctx.startActivity(Intent.createChooser(send, "Gửi voucher cho khách"))
}

// ---------- Lối vào ở màn Quét voucher ----------

/** Khối "Voucher điện tử" đầu màn Quét voucher: nút Tạo voucher và Danh sách. Máy chủ cũ thì không hiện gì. */
@Composable fun VdtLoiVao() {
    val nav = LocalNav.current
    var tao by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { VdtStore.tai() }
    val d = VdtStore.ds ?: return
    if (VdtStore.an) return
    Panel {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconBox(Icons.Filled.ConfirmationNumber, C.brand); Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                T(VdtChu.TIEU_DE, 15.sp, FontWeight.Bold)
                d.tong?.let { t -> T("Chưa dùng ${Fmt.int(t.chuaDung.toDouble())} · Đã dùng ${Fmt.int(t.daDung.toDouble())}", 12.sp, color = C.inkSoft) }
            }
            TextButton({ nav.push(Screen.Page(VDT_TRANG)) }) { T("Danh sách ›", 13.sp, FontWeight.SemiBold, C.brand) }
        }
        if (d.coNutTao) PrimaryButton(VdtChu.TAO, Icons.Filled.ConfirmationNumber) { tao = true }
    }
    if (tao) VdtTaoSheet(null, null) { tao = false }
}

const val VDT_TRANG = "voucher-dien-tu"

// ---------- Tạo ----------

/**
 * Phiếu Tạo voucher: chọn khách (hồ sơ khách đặt sẵn số + cửa hàng thì tìm luôn), chọn loại nếu có nhiều, bấm Tạo.
 * Máy chủ sinh mã và gắn cho khách. Xong thì hiện ngay ảnh hai mặt để chia sẻ.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun VdtTaoSheet(sdt: String?, pos: String?, ref: String? = null, ten: String? = null, sdtChe: String? = null, dismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    val d = VdtStore.ds
    val loai = d?.loaiTao.orEmpty()
    var bo by remember { mutableStateOf(loai.firstOrNull()?.id) }
    var chon by remember { mutableStateOf<VoucherChon?>(ref?.let { VoucherChon.Khach(VoucherKhach(it, ten ?: "Khách", sdtChe ?: sdt, null, emptyList(), pos)) }) }
    var dangTao by remember { mutableStateOf(false) }
    var kq by remember { mutableStateOf<VdtTaoKQ?>(null) }
    var dangTimHoSo by remember { mutableStateOf(ref == null && !sdt.isNullOrEmpty()) }
    // Hồ sơ khách: tìm lại khách bằng số để lấy ref (nhân viên CSKH chỉ tạo được qua ref). Không ra đúng một khách thì để người dùng tự chọn.
    LaunchedEffect(sdt, pos) {
        if (ref != null || sdt.isNullOrEmpty()) return@LaunchedEffect
        try {
            VdtMayChu.khachHoSo(VoucherTimKhach.from(Api.send(VoucherDinhPaths.KHACH, "POST", VoucherDinhPaths.tim(sdt))), pos)?.let { chon = VoucherChon.Khach(it) }
        } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (_: Exception) {}
        dangTimHoSo = false
    }
    fun tao(c: VoucherChon) {
        if (dangTao) return
        dangTao = true
        scope.launch {
            val r = try { VdtTaoKQ.from(Api.send(VdtPaths.DS, "POST", VdtPaths.tao(if (loai.size > 1) bo else bo ?: loai.firstOrNull()?.id, c))) }
                catch (e: kotlinx.coroutines.CancellationException) { dangTao = false; throw e }
                catch (e: Exception) { VdtTaoKQ.loi(e) }
            dangTao = false
            kq = r
            if (r.ok) scope.launch { VdtStore.tai() }
        }
    }
    SafeSheet(dismiss) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                T(VdtChu.TAO, 18.sp, FontWeight.Bold, modifier = Modifier.weight(1f))
                TextButton(dismiss) { T("Đóng", 14.sp, FontWeight.SemiBold, C.brand) }
            }
            val r = kq
            val v = r?.voucher
            if (r != null) {
                VoucherHopTraLoi(r.mau, r.tieuDe, r.dong)
                if (v != null) { if (r.moAnh) VdtAnhNoiDung(v) { scope.launch { VdtStore.tai() } } else VdtDongVoucher(v) }
                if (!r.ok) TextButton({ kq = null }) { T("Thử lại", 14.sp, FontWeight.SemiBold, C.brand) }
                return@Column
            }
            if (d == null || !d.coNutTao) { T("Đang tạm ngừng tạo voucher mới.", 14.sp, color = C.inkSoft); return@Column }
            if (loai.size > 1) {
                T("Loại voucher", 13.sp, FontWeight.SemiBold, C.inkSoft)
                loai.forEach { l ->
                    Row(Modifier.fillMaxWidth().clickable { bo = l.id }, verticalAlignment = Alignment.CenterVertically) {
                        RadioButton(bo == l.id, { bo = l.id }); Column { T(l.ten, 14.sp, FontWeight.SemiBold); if (l.ngay.isNotEmpty()) T(l.ngay, 12.sp, color = C.inkSoft) }
                    }
                }
            } else loai.firstOrNull()?.let { l -> T(listOf(l.ten, l.ngay).filter { it.isNotEmpty() }.joinToString(" · "), 14.sp, FontWeight.SemiBold) }
            val c = chon
            if (c == null) {
                if (dangTimHoSo) Row(verticalAlignment = Alignment.CenterVertically) { CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp); Spacer(Modifier.width(8.dp)); T("Đang tìm khách…", 14.sp, color = C.inkSoft) }
                else VoucherTimKhachO(!dangTao, sdt.orEmpty(), "Tạo theo số này") { k, _ -> chon = k }
            } else {
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(C.cell).padding(12.dp)) { T("Khách", 12.sp, color = C.inkSoft); T(c.ten, 15.sp, FontWeight.SemiBold) }
                Button({ tao(c) }, Modifier.fillMaxWidth(), enabled = !dangTao, colors = ButtonDefaults.buttonColors(containerColor = C.brandDeep)) {
                    if (dangTao) CircularProgressIndicator(Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp) else T("Tạo mã", 15.sp, FontWeight.Bold, Color.White)
                }
                TextButton({ chon = null }, enabled = !dangTao) { T("Chọn khách khác", 14.sp, FontWeight.SemiBold, C.brand) }
            }
        }
    }
}

// ---------- Ảnh hai mặt, chia sẻ, chép mã, huỷ, gỡ, lịch sử ----------

/** Dòng chữ của một voucher: mã, trạng thái, loại, khách. */
@Composable fun VdtDongVoucher(v: VdtVoucher) {
    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(v.ma ?: "—", fontSize = 16.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace, color = C.ink, modifier = Modifier.weight(1f))
            VdtTag(v)
        }
        listOfNotNull(v.loai, v.phu.ifEmpty { null }).forEach { T(it, 13.sp, color = C.inkSoft) }
        if (v.saiKhach) T("Dùng sai khách", 13.sp, FontWeight.SemiBold, C.bad)
        v.don?.let { T("Đơn $it", 13.sp, color = C.inkSoft) }
    }
}

@Composable fun VdtTag(v: VdtVoucher) = Tag(v.ttChu, when (v.ttMau) { "tot" -> Tone.Green; "luu_y" -> Tone.Orange; "xau" -> Tone.Red; else -> Tone.Gray })

/** Ảnh hai mặt + Chia sẻ 2 ảnh + Chép mã + Lịch sử + Huỷ / Gỡ dùng nhầm. onDoi: sau khi huỷ, gỡ (tải lại danh sách). */
@Composable fun VdtAnhNoiDung(v: VdtVoucher, onDoi: () -> Unit) {
    val ctx = LocalContext.current
    val clip = LocalClipboardManager.current
    val scope = rememberCoroutineScope()
    var anh by remember(v.to) { mutableStateOf<List<VdtAnh>?>(null) }
    var loiAnh by remember(v.to) { mutableStateOf<String?>(null) }
    var lanTai by remember(v.to) { mutableIntStateOf(0) }
    var daChep by remember(v.to) { mutableStateOf(false) }
    var xemLs by remember { mutableStateOf(false) }
    var hoi by remember { mutableStateOf<String?>(null) }
    var dangGhi by remember { mutableStateOf(false) }
    var bao by remember(v.to) { mutableStateOf<VoucherDinhKQ?>(null) }
    val guiDuoc = v.guiDuoc && bao?.ok != true
    LaunchedEffect(v.to, lanTai, guiDuoc) {
        if (!guiDuoc) return@LaunchedEffect
        anh = null; loiAnh = null
        try { anh = VdtPaths.MAT.map { vdtTaiAnh(v.to, it) } }
        catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { loiAnh = VoucherLoi.cau(e) }
    }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        VdtDongVoucher(v)
        if (guiDuoc) {
            val a = anh
            if (a != null) Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                a.forEachIndexed { i, x ->
                    Image(x.bmp.asImageBitmap(), if (i == 0) "Mặt trước" else "Mặt sau", Modifier.width(200.dp).aspectRatio(1080f / 1720f).clip(RoundedCornerShape(12.dp)).border(1.dp, C.line, RoundedCornerShape(12.dp)), contentScale = ContentScale.Fit)
                }
            } else if (loiAnh != null) { T(loiAnh ?: "", 13.sp, color = C.bad); OutlineButton("Tải lại ảnh") { lanTai++ } }
            else Row(verticalAlignment = Alignment.CenterVertically) { CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp); Spacer(Modifier.width(8.dp)); T("Đang mở ảnh…", 14.sp, color = C.inkSoft) }
            if (a != null) PrimaryButton("Chia sẻ 2 ảnh", Icons.Filled.Share) { vdtChiaSe(ctx, a) }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            v.ma?.let { ma -> OutlinedButton({ clip.setText(AnnotatedString(ma)); daChep = true }) { Icon(Icons.Filled.ContentCopy, null, Modifier.size(16.dp), tint = C.brand); Spacer(Modifier.width(6.dp)); T(if (daChep) "Đã chép mã" else "Chép mã", 14.sp, FontWeight.SemiBold, C.brand) } }
            OutlinedButton({ xemLs = true }) { T("Lịch sử", 14.sp, FontWeight.SemiBold, C.brand) }
        }
        bao?.let { VoucherHopTraLoi(it.mau, it.tieuDe, it.dong) }
        if (bao == null) {
            if (v.huyDuoc) TextButton({ hoi = "huy" }) { T("Huỷ voucher", 14.sp, FontWeight.SemiBold, C.bad) }
            if (v.goDuoc) TextButton({ hoi = "go" }) { T("Gỡ, dùng nhầm", 14.sp, FontWeight.SemiBold, C.bad) }
        }
    }
    if (xemLs) VoucherLichSuSheet(v.to) { xemLs = false }
    hoi?.let { viec ->
        SafeAlert({ if (!dangGhi) hoi = null }, confirmButton = {
            TextButton({
                if (dangGhi) return@TextButton
                dangGhi = true
                scope.launch {
                    val r = try {
                        if (viec == "huy") VoucherDinhKQ.from(Api.send(VdtPaths.HUY, "POST", VdtPaths.huy(v.to)))
                        else VoucherDinhKQ.from(Api.send(VoucherDinhPaths.DINH, "POST", VoucherDinhPaths.goDinh(v.to)))
                    } catch (e: kotlinx.coroutines.CancellationException) { dangGhi = false; throw e }
                    catch (e: Exception) { VoucherDinhKQ.loi(e) }
                    dangGhi = false; hoi = null; bao = r
                    if (r.ok) onDoi()
                }
            }, enabled = !dangGhi) { T(if (dangGhi) "Đang gửi…" else if (viec == "huy") "Huỷ voucher" else "Gỡ", 14.sp, FontWeight.Bold, C.bad) }
        }, dismissButton = { TextButton({ hoi = null }, enabled = !dangGhi) { T("Thôi", 14.sp) } },
            title = { T(if (viec == "huy") "Huỷ voucher này?" else "Gỡ, dùng nhầm?", 17.sp, FontWeight.Bold) },
            text = { T(if (viec == "huy") VdtChu.HOI_HUY else "Mã về lại chưa dùng.", 14.sp) })
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable fun VdtAnhSheet(v: VdtVoucher, onDoi: () -> Unit, dismiss: () -> Unit) {
    SafeSheet(dismiss) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                T(VdtChu.TIEU_DE, 18.sp, FontWeight.Bold, modifier = Modifier.weight(1f))
                TextButton(dismiss) { T("Đóng", 14.sp, FontWeight.SemiBold, C.brand) }
            }
            VdtAnhNoiDung(v, onDoi)
        }
    }
}

// ---------- Trang Voucher điện tử ----------

@Composable fun VoucherDienTuScreen() {
    val scope = rememberCoroutineScope()
    var loc by remember { mutableStateOf(VdtLoc.TatCa) }
    var q by remember { mutableStateOf("") }
    var mo by remember { mutableStateOf<VdtVoucher?>(null) }
    var tao by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { VdtStore.tai() }
    SubPage(VdtChu.TIEU_DE, VdtStore.dangTai && VdtStore.ds != null, { scope.launch { VdtStore.tai() } }) {
        val d = VdtStore.ds
        if (VdtStore.an) { Panel { T("Máy chủ chưa có voucher điện tử.", 14.sp, color = C.inkSoft) }; return@SubPage }
        if (d == null) { ErrorLine(VdtStore.loi); if (VdtStore.loi != null) OutlineButton("Tải lại") { scope.launch { VdtStore.tai() } } else Thinking(); return@SubPage }
        TheXanh {
            T("Chưa dùng", 14.sp, color = Color.White.copy(alpha = .86f))
            T(Fmt.int((d.tong?.chuaDung ?: VdtLoc.ChuaDung.dem(d)).toDouble()), 34.sp, FontWeight.Bold, Color.White)
            d.tong?.let { t -> T("Đã tạo ${Fmt.int(t.tao.toDouble())} · Đã dùng ${Fmt.int(t.daDung.toDouble())} · Sai khách ${Fmt.int(t.saiKhach.toDouble())}", 13.sp, color = Color.White.copy(alpha = .86f)) }
            if (d.coNutTao) Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Color.White).clickable { tao = true }.padding(vertical = 12.dp),
                horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.ConfirmationNumber, null, tint = C.brandDeep); Spacer(Modifier.width(8.dp)); T(VdtChu.TAO, 15.sp, FontWeight.Bold, C.brandDeep)
            }
        }
        ChipRow { VdtLoc.entries.forEach { l -> Chip(l.nhan, loc == l, l.dem(d).takeIf { it > 0 }) { loc = l } } }
        OutlinedTextField(q, { q = it.take(40) }, Modifier.fillMaxWidth(), singleLine = true, placeholder = { T("Tìm mã, tên khách, số", 14.sp, color = C.inkSoft) })
        val hien = VdtLoc.tim(d.ds, loc, q)
        if (hien.isEmpty()) T("Chưa có voucher nào ở mục này.", 13.sp, color = C.inkSoft)
        hien.forEach { v -> Panel(onClick = { mo = v }) { VdtDongVoucher(v) } }
    }
    mo?.let { v -> VdtAnhSheet(v, { scope.launch { VdtStore.tai() } }) { mo = null } }
    if (tao) VdtTaoSheet(null, null) { tao = false }
}

// ---------- Kiểm với khách đang mua, Dùng / Vẫn dùng ----------

/**
 * Phần voucher điện tử trong thẻ kết quả kiểm mã. Chọn khách đang mua (và giá trị đơn) rồi kiểm lại: đúng khách xanh,
 * sai khách đỏ "Thông tin khách hàng không đúng" mà vẫn có nút "Vẫn dùng" (anh 02/01/2027: không chặn). Mức giảm theo máy chủ.
 * thay: lượt kiểm lại xong thì thẻ cha thay kết quả (cùng lượt). xong: dùng xong, thẻ cha giữ câu trả lời (gỡ, lịch sử như đính).
 */
@Composable fun VdtKiemPhan(k: VoucherKiem, lan: Int, conLa: (Int) -> Boolean, dangDung: Boolean, setDangDung: (Boolean) -> Unit,
                           thay: (VoucherKiem) -> Unit, xong: (VoucherDinhKQ) -> Unit) {
    val d = k.dienTu ?: return
    val ma = k.ma ?: return
    val scope = rememberCoroutineScope()
    var chon by remember(lan) { mutableStateOf<VoucherChon?>(null) }
    var don by remember(lan) { mutableStateOf<List<VoucherDon>>(emptyList()) }
    var gia by remember(lan) { mutableStateOf("") }  // chỉ chữ số; dấu chấm do VdtNhomSo vẽ
    var dangKiem by remember(lan) { mutableStateOf(false) }
    var tuChoi by remember(lan) { mutableStateOf<VoucherDinhKQ?>(null) }
    fun kiemLai(c: VoucherChon?) {
        if (dangKiem) return
        dangKiem = true; tuChoi = null
        scope.launch {
            val m = try { VoucherKiem.from(Api.send(VoucherPaths.KIEM, "POST", VdtPaths.kiem(ma, c, VdtChu.giaTri(gia)))) }
                catch (e: kotlinx.coroutines.CancellationException) { dangKiem = false; throw e }
                catch (e: Exception) { tuChoi = VoucherDinhKQ.loi(e); null }
            dangKiem = false
            if (m != null && conLa(lan) && !m.ma.isNullOrEmpty()) thay(m)
        }
    }
    fun dung(c: VoucherChon, dn: VoucherDon?, van: Boolean) {
        if (dangDung) return
        setDangDung(true)
        scope.launch {
            val r = try { VoucherDinhKQ.from(Api.send(VoucherDinhPaths.DINH, "POST", VdtPaths.dung(ma, c, dn?.id, van, dn?.giaTri ?: VdtChu.giaTri(gia)))) }
                catch (e: kotlinx.coroutines.CancellationException) { setDangDung(false); throw e }
                catch (e: Exception) { VoucherDinhKQ.loi(e) }
            setDangDung(false)
            if (!conLa(lan)) return@launch
            if (r.ok || r.canSua == "ma") { xong(r); return@launch }
            tuChoi = r
            if (VoucherDinhLuong.boChon(r)) chon = null
            don = VoucherDinhLuong.donMoi(r, don)
        }
    }
    val nut = VdtLuong.nut(d)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        listOfNotNull(d.loai, listOfNotNull(d.tu?.let(VoucherHan::hien), d.han?.let(VoucherHan::hien)).joinToString(" – ").ifEmpty { null }).joinToString(" · ").takeIf { it.isNotEmpty() }?.let { T(it, 13.sp, color = C.inkSoft) }
        d.capCho?.let { T("Mã cấp cho: $it", 14.sp, FontWeight.SemiBold, C.bad) }
        VdtChu.cauGiam(d)?.let { T(it, 16.sp, FontWeight.Bold, if (d.giam != null) C.good else C.warn) }
        if (d.muc.isNotEmpty()) Column(verticalArrangement = Arrangement.spacedBy(2.dp)) { d.muc.forEach { T(it.chu, 12.sp, color = C.inkSoft) } }
        if (nut == VdtNut.KhongDung) return@Column
        // Khách đang mua: chưa chọn thì tìm; chọn xong thì kiểm lại kèm khách và giá trị đơn.
        val c = chon
        if (c == null) {
            T("Khách đang mua", 15.sp, FontWeight.Bold)
            VoucherTimKhachO(!dangKiem && !dangDung, nhanMoi = "Dùng số này") { kc, ds -> chon = kc; don = ds; kiemLai(kc) }
        } else {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) { T("Khách đang mua", 12.sp, color = C.inkSoft); T(c.ten, 15.sp, FontWeight.SemiBold) }
                TextButton({ chon = null; don = emptyList(); tuChoi = null }, enabled = !dangDung) { T("Đổi", 14.sp, FontWeight.SemiBold, C.brand) }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(gia, { gia = VdtChu.chuSo(it) }, Modifier.weight(1f), singleLine = true, enabled = !dangDung,
                    visualTransformation = VdtNhomSo,
                    placeholder = { T("Tiền hàng trước giảm", 14.sp, color = C.inkSoft) }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
                Spacer(Modifier.width(8.dp))
                OutlinedButton({ kiemLai(c) }, enabled = !dangKiem && !dangDung) { T(if (dangKiem) "Đang kiểm…" else "Kiểm lại", 14.sp, FontWeight.SemiBold, C.brand) }
            }
        }
        val van = nut == VdtNut.VanDung || (tuChoi?.let(VdtLuong::phaiVanDung) == true)
        if (c != null && nut != VdtNut.ChonKhach && !dangKiem) {
            val mau = if (van) C.bad else C.brandDeep
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(if (van) C.bad.copy(alpha = .08f) else Color.Transparent).padding(if (van) 10.dp else 0.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (dangDung) Row(verticalAlignment = Alignment.CenterVertically) { CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp); Spacer(Modifier.width(8.dp)); T("Đang ghi…", 14.sp, color = C.inkSoft) }
                else {
                    don.forEach { dn -> Button({ dung(c, dn, van) }, Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = mau)) { T(VdtLuong.nhanDung(van, dn), 14.sp, FontWeight.Bold, Color.White) } }
                    if (don.isEmpty()) Button({ dung(c, null, van) }, Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = mau)) { T(VdtLuong.nhanDung(van, null), 15.sp, FontWeight.Bold, Color.White) }
                    else OutlinedButton({ dung(c, null, van) }, Modifier.fillMaxWidth()) { T(VdtLuong.nhanDung(van, null) + ", chờ đơn khác", 14.sp, FontWeight.SemiBold, if (van) C.bad else C.brand) }
                }
            }
        }
        tuChoi?.let { VoucherHopTraLoi(it.mau, it.tieuDe, it.dong) }
    }
}

// ---------- Ảnh số ảo (bản thử) ----------

/** Vẽ ảnh hai mặt mẫu 1080 x 1720 cho bản thử: nền dải xanh, tên khách và mã; mặt sau có ô vuông giả QR. Không phải form thật. */
object DemoVdtAnh {
    fun ve(mat: String, ten: String, ma: String): Bitmap {
        val w = 1080; val h = 1720
        val b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val cv = Canvas(b)
        val nen = Paint().apply { shader = LinearGradient(0f, 0f, w.toFloat(), h.toFloat(), 0xFF0D4D27.toInt(), 0xFF26803B.toInt(), Shader.TileMode.CLAMP) }
        cv.drawRect(0f, 0f, w.toFloat(), h.toFloat(), nen)
        val chu = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = android.graphics.Color.WHITE; textAlign = Paint.Align.CENTER; typeface = Typeface.DEFAULT_BOLD }
        chu.textSize = 84f; cv.drawText(if (mat == "truoc") "VOUCHER MẪU" else "MẶT SAU MẪU", w / 2f, 300f, chu)
        chu.textSize = 44f; chu.typeface = Typeface.DEFAULT; cv.drawText("Bản thử, không phải form thật", w / 2f, 380f, chu)
        val o = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = android.graphics.Color.WHITE }
        cv.drawRoundRect(RectF(60f, 1380f, w - 60f, 1660f), 36f, 36f, o)
        val den = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF0D4D27.toInt(); textSize = 56f; typeface = Typeface.DEFAULT_BOLD }
        if (mat == "truoc") {
            cv.drawText(ten.take(18), 100f, 1545f, den)
            den.textAlign = Paint.Align.RIGHT; den.typeface = Typeface.MONOSPACE
            cv.drawText(ma, w - 100f, 1545f, den)
        } else {
            // Ô giả QR: lưới ô vuông theo chữ của mã (chỉ để nhìn, không quét được).
            val x0 = 90f; val y0 = 1410f; val n = 21; val s = 220f / n
            val h0 = ma.hashCode()
            for (i in 0 until n) for (j in 0 until n) {
                val goc = (i < 7 && j < 7) || (i < 7 && j >= n - 7) || (i >= n - 7 && j < 7)
                val bat = if (goc) (i % 6 == 0 || j % 6 == 0 || (i in 2..4 && j in 2..4) || (i in 2..4 && j in n - 5..n - 3) || (i in n - 5..n - 3 && j in 2..4)) else ((h0 shr ((i * 7 + j) % 31)) and 1) == 1
                if (bat) cv.drawRect(x0 + j * s, y0 + i * s, x0 + (j + 1) * s, y0 + (i + 1) * s, den)
            }
            den.typeface = Typeface.MONOSPACE
            cv.drawText(ma, 360f, 1545f, den)
        }
        return b
    }
}

/** Ô "Tiền hàng trước giảm": giá trị là chữ số thô, chỉ lúc vẽ mới thêm dấu chấm nghìn. */
private object VdtNhomSo : VisualTransformation {
    override fun filter(text: AnnotatedString): TransformedText {
        val so = text.text
        return TransformedText(AnnotatedString(VdtChu.nhomSo(so)), object : OffsetMapping {
            override fun originalToTransformed(offset: Int) = VdtChu.viTriHien(so, offset)
            override fun transformedToOriginal(offset: Int) = VdtChu.viTriGoc(so, offset)
        })
    }
}
