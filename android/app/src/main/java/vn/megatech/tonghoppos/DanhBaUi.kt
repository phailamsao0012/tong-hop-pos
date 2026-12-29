package vn.megatech.tonghoppos

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Message
import androidx.compose.material.icons.filled.Apartment
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

// Danh bạ nội bộ (iPhone ChatExtras.swift ChatContacts) và bảng chọn người gửi danh thiếp (ChatRoom.swift ZaloSendContactSheet).
// 29/12: chép theo iPhone bản 32. Logic thuần ở ConLaiLogic.kt (DanhBa).

/** Một người: chữ cái đầu, tên, chức danh · team (PersonRow của iPhone). */
@Composable fun NguoiDong(p: ChatPerson, trailing: @Composable () -> Unit = {}, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = 60.dp).clickable { onClick() }.padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Avatar(p.name, 40.dp); Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            T(p.name, 15.5.sp, FontWeight.SemiBold, P.ink, 1)
            DanhBa.dongPhu(p).takeIf { it.isNotEmpty() }?.let { T(it, 12.5.sp, color = P.muted, maxLines = 1) }
        }
        trailing()
    }
}

/** Thanh đầu bảng: tiêu đề giữa, nút bên phải. */
@Composable private fun DauBang(title: String, action: String, go: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Spacer(Modifier.width(72.dp))
        T(title, 16.sp, FontWeight.Bold, P.ink, 1, Modifier.weight(1f), align = TextAlign.Center)
        TextButton(go, Modifier.width(72.dp)) { T(action, 14.sp, FontWeight.SemiBold, P.accent) }
    }
}

/**
 * Danh bạ công ty: tìm không dấu theo tên, phòng ban; nhóm theo team; chạm một người mở phòng chat riêng với người đó.
 * Ai xem được nhân sự hoặc Tổng quan thì có thêm dòng "Sơ đồ Phòng ban & Nhân sự".
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun DanhBaSheet(dismiss: () -> Unit) {
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    var q by remember { mutableStateOf("") }
    var mo by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { ChatStore.load() }
    val people = ChatStore.people.filter { it.id != ChatStore.me.id }
    val nhom = DanhBa.nhom(people, q)
    SafeSheet(dismiss, rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = P.bg) {
        DauBang(DanhBa.tieuDe(people.size), "Đóng", dismiss)
        Box(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) { SearchBox(q, "Tìm đồng nghiệp, phòng ban", onChange = { q = it }, onSubmit = {}) }
        LazyColumn(Modifier.fillMaxWidth().heightIn(max = 640.dp), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 28.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (DanhBa.thayPhongBan(Auth.isOwner) { Auth.canView(it) }) item {
                TheTrang(padding = PaddingValues(0.dp)) {
                    Row(Modifier.fillMaxWidth().clickable { dismiss(); nav.push(Screen.DeptsPage) }.padding(horizontal = 14.dp, vertical = 11.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(38.dp).clip(RoundedCornerShape(14.dp)).background(P.brand.copy(alpha = .14f)), contentAlignment = Alignment.Center) {
                            Icon(Icons.Filled.Apartment, null, Modifier.size(21.dp), tint = P.brand)
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            T("Sơ đồ Phòng ban & Nhân sự", 15.sp, FontWeight.SemiBold, P.ink)
                            T("Xem KPI và hiệu suất từng bộ phận", 12.sp, color = P.muted)
                        }
                    }
                }
            }
            if (nhom.isEmpty()) item {
                T(if (!ChatStore.loaded) "Đang tải danh bạ…" else if (q.isNotBlank()) "Không có ai khớp \"$q\"." else "Chưa có đồng nghiệp nào.", 13.sp, color = P.muted,
                    modifier = Modifier.fillMaxWidth().padding(24.dp), align = TextAlign.Center)
            }
            items(nhom, key = { it.first }) { (team, ds) ->
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    T(DanhBa.tenNhom(team, ds.size), 13.sp, FontWeight.SemiBold, P.muted, modifier = Modifier.padding(start = 4.dp, top = 6.dp))
                    TheTrang(padding = PaddingValues(0.dp)) {
                        ds.forEachIndexed { i, p ->
                            NguoiDong(p, trailing = {
                                if (p.id in ChatStore.blocked) T("Đã chặn", 11.5.sp, FontWeight.SemiBold, P.baoA)
                                else if (mo == p.id) T("…", 14.sp, FontWeight.Bold, P.muted)
                                else Icon(Icons.AutoMirrored.Filled.Message, "Nhắn tin", Modifier.size(18.dp), tint = P.brand.copy(alpha = .8f))
                            }) {
                                if (mo != null) return@NguoiDong
                                mo = p.id
                                scope.launch {
                                    val id = ChatStore.directRoom(p)
                                    mo = null
                                    if (id != null) { dismiss(); nav.push(Screen.ChatRoom(id)) } else Notice.show(ChatStore.problem ?: "Chưa mở được phòng chat.", true)
                                }
                            }
                            if (i < ds.lastIndex) Box(Modifier.padding(start = 68.dp).fillMaxWidth().height(1.dp).background(P.vien))
                        }
                    }
                }
            }
        }
    }
}

/** Gửi danh thiếp: chọn một đồng nghiệp, tìm không dấu. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun DanhThiepSheet(dismiss: () -> Unit, pick: (ChatPerson) -> Unit) {
    var q by remember { mutableStateOf("") }
    SafeSheet(dismiss, rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = P.bg) {
        DauBang("Gửi danh thiếp", "Huỷ", dismiss)
        Box(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) { SearchBox(q, "Tìm đồng nghiệp", onChange = { q = it }, onSubmit = {}) }
        val ds = ChatGroups.filter(ChatStore.people, q)
        LazyColumn(Modifier.fillMaxWidth().heightIn(max = 560.dp), contentPadding = PaddingValues(bottom = 28.dp)) {
            if (ds.isEmpty()) item { T("Không có ai khớp.", 13.sp, color = P.muted, modifier = Modifier.padding(16.dp)) }
            items(ds, key = { it.id }) { p -> NguoiDong(p) { pick(p); dismiss() } }
        }
    }
}
