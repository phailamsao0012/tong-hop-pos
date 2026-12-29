package vn.megatech.tonghoppos

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// Nhân sự có trang con như iPhone (HRViews.swift HRHome): Tổng quan · Danh sách · Sơ đồ · Duyệt · Tuyển dụng (khi canView("recruit")).
// Ai thấy mục Nhân sự (Auth.canView("people")) thì thấy cả ba; nút duyệt chỉ hiện ở yêu cầu máy chủ báo can_decide.

/** Gốc trang Nhân sự: chip trang con, số trên chip Duyệt là yêu cầu đang chờ mà người dùng duyệt được. */
@Composable fun HrHomeScreen() {
    // Mặc định Tổng quan quân số như iPhone; chạm số ở Tổng quan mở Danh sách lọc sẵn chi nhánh / phòng.
    var page by rememberSaveable { mutableStateOf("overview") }
    var locOffice by rememberSaveable { mutableStateOf("") }
    var locDept by rememberSaveable { mutableStateOf("") }
    var locStatus by rememberSaveable { mutableStateOf("working") }
    var locLan by rememberSaveable { mutableIntStateOf(0) }
    val pending = load("hr-approvals-badge") { HrChange.list(Api.get(HrMorePaths.approvals("pending"))) }
    val badge = pending.data?.let { HrApprovals.mine(it).size } ?: 0
    val tabs: @Composable () -> Unit = {
        ChipRow {
            Chip("Tổng quan", page == "overview") { page = "overview" }
            Chip("Danh sách", page == "list") { page = "list" }
            Chip("Sơ đồ", page == "org") { page = "org" }
            Chip("Duyệt", page == "approvals", badge = badge) { page = "approvals" }
            if (Auth.canView("recruit")) Chip("Tuyển dụng", page == "recruit") { page = "recruit" }
        }
    }
    when (page) {
        "org" -> HrOrgPage(tabs)
        "approvals" -> HrApprovalsPage(tabs) { pending.reload() }
        "recruit" -> if (Auth.canView("recruit")) RecruitScreen(tabs) else HrPeopleScreen(tabs)
        "list" -> key(locLan) { HrPeopleScreen(tabs, locOffice, locDept, locStatus) }
        else -> HrOverviewPage(tabs, badge) { p, office, dept ->
            // "list-thu_viec": ô Thử việc ở Tổng quan mở Danh sách lọc sẵn trạng thái thử việc.
            if (p == "list" || p == "list-thu_viec") { locOffice = office; locDept = dept; locStatus = if (p == "list") "working" else "thu_viec"; locLan++ }
            page = if (p == "list-thu_viec") "list" else p
        }
    }
}

private fun kindIcon(kind: String?): ImageVector = when (kind) { "board" -> Icons.Filled.AccountBalance; "team" -> Icons.Filled.Groups; else -> Icons.Filled.Business }

// ---------- Sơ đồ ----------

@Composable fun HrOrgPage(tabs: @Composable () -> Unit = {}) {
    val nav = LocalNav.current
    var q by rememberSaveable { mutableStateOf("") }
    var open by remember { mutableStateOf(setOf<String>()) }
    val l = load("hr-org") { HrOrg.from(Api.get(HrMorePaths.ORG)) }
    SubPage("Nhân sự", l.loading && l.data != null, { l.reload() }) {
        tabs()
        PageTitle("Sơ đồ tổ chức", "Chạm một phòng để xem người trong đó", trailing = {
            OutlineButton(if (open.isEmpty()) "Mở hết" else "Thu gọn") { open = if (open.isEmpty()) l.data.orEmpty().map { it.id }.toSet() else emptySet() }
        })
        SearchBox(q, "Tìm người hoặc phòng ban", Modifier.fillMaxWidth(), { q = it }, {})
        val units = l.data
        if (units == null) { ErrorLine(l.error); if (l.error == null) { Skeleton(60.dp); Skeleton(220.dp) } else OutlineButton("Thử lại") { l.reload() }; return@SubPage }
        if (q.isBlank()) {
            val totals = HrOrg.headcounts(units)
            if (units.isEmpty()) Panel { T("Chưa có phòng ban nào.", 14.sp, color = C.inkSoft) }
            HrOrg.branches(units).forEach { b ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(if (b.id == "__none") Icons.Filled.AccountBalance else Icons.Filled.Apartment, null, tint = C.brand, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(6.dp))
                    T(b.name, 14.sp, FontWeight.SemiBold, modifier = Modifier.weight(1f)); T("${b.units.size} phòng / team", 11.sp, color = C.inkSoft)
                }
                val rows = HrOrg.lines(b.units, open)
                Panel(0.dp) {
                    Column {
                        rows.forEachIndexed { i, line ->
                            val u = line.unit; val m = line.member
                            if (u != null) OrgUnitRow(u, line.depth, totals[u.id] ?: u.members.size, u.id in open) { open = if (u.id in open) open - u.id else open + u.id }
                            else if (m != null) OrgMemberRow(m, line.depth, line.isHead) { nav.push(Screen.HrPerson(m.id)) }
                            if (i < rows.lastIndex) Divider0((line.depth * 14 + 12).dp)
                        }
                    }
                }
            }
        } else {
            val (us, people) = HrOrg.matches(units, q)
            if (us.isEmpty() && people.isEmpty()) Panel { T("Không thấy người hay phòng nào khớp.", 14.sp, color = C.inkSoft) }
            if (us.isNotEmpty()) {
                SectionHead("Phòng ban", "${us.size}")
                Panel(0.dp) {
                    Column {
                        us.forEachIndexed { i, u ->
                            // Mở đường đi từ gốc tới phòng này rồi quay về cây.
                            Row(Modifier.fillMaxWidth().clickable { open = open + HrOrg.pathTo(units, u.id); q = "" }.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                                KindBadge(u.kind); Spacer(Modifier.width(8.dp))
                                Column(Modifier.weight(1f)) { T(u.name, 14.sp); T(listOfNotNull(u.officeName, "${u.members.size} người").joinToString(" · "), 11.sp, color = C.inkSoft) }
                                Icon(Icons.Filled.ChevronRight, null, tint = C.inkSoft)
                            }
                            if (i < us.lastIndex) Divider0(46.dp)
                        }
                    }
                }
            }
            if (people.isNotEmpty()) {
                SectionHead("Nhân sự", "${people.size} người")
                Panel(0.dp) {
                    Column {
                        people.forEachIndexed { i, (m, unit) ->
                            Row(Modifier.fillMaxWidth().clickable { nav.push(Screen.HrPerson(m.id)) }.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                                Avatar(m.fullName ?: "?", 30.dp); Spacer(Modifier.width(8.dp))
                                Column(Modifier.weight(1f)) { T(m.name, 14.sp); T(listOfNotNull(m.titleName ?: m.levelName, unit).joinToString(" · "), 11.sp, color = C.inkSoft, maxLines = 1) }
                                Icon(Icons.Filled.ChevronRight, null, tint = C.inkSoft)
                            }
                            if (i < people.lastIndex) Divider0(48.dp)
                        }
                    }
                }
            }
        }
    }
}

@Composable private fun KindBadge(kind: String?) {
    Box(Modifier.size(28.dp).clip(CircleShape).background(C.brandSoft), contentAlignment = Alignment.Center) { Icon(kindIcon(kind), null, tint = C.brand, modifier = Modifier.size(16.dp)) }
}

@Composable private fun OrgUnitRow(u: HrOrgUnit, depth: Int, total: Int, isOpen: Boolean, toggle: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable { toggle() }.padding(start = (10 + depth * 14).dp, end = 12.dp, top = 9.dp, bottom = 9.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(if (isOpen) Icons.Filled.KeyboardArrowDown else Icons.Filled.ChevronRight, null, tint = C.inkSoft, modifier = Modifier.size(14.dp)); Spacer(Modifier.width(6.dp))
        KindBadge(u.kind); Spacer(Modifier.width(8.dp))
        Column(Modifier.weight(1f)) {
            T(u.name, 14.sp, maxLines = 1)
            T(u.headId?.let { "Phụ trách: ${HrText.displayName(u.headName)}" } ?: "Chưa có người phụ trách", 11.sp, color = C.inkSoft, maxLines = 1)
        }
        Spacer(Modifier.width(4.dp)); T("$total người", 11.sp)
    }
}

@Composable private fun OrgMemberRow(m: HrMember, depth: Int, head: Boolean, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable { onClick() }.padding(start = (10 + depth * 14 + 20).dp, end = 12.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Avatar(m.fullName ?: "?", 28.dp, if (head) C.good else C.brand); Spacer(Modifier.width(8.dp))
        Column(Modifier.weight(1f)) {
            T(m.name, 12.sp, if (head) FontWeight.Bold else FontWeight.Medium, maxLines = 1)
            if (m.sub.isNotEmpty()) T(m.sub, 11.sp, color = C.inkSoft, maxLines = 1)
        }
        if (head) { Tag("Phụ trách", Tone.Green); Spacer(Modifier.width(4.dp)) }
        Icon(Icons.Filled.ChevronRight, null, tint = C.inkSoft, modifier = Modifier.size(16.dp))
    }
}

// ---------- Duyệt thay đổi ----------

@Composable fun HrApprovalsPage(tabs: @Composable () -> Unit = {}, changed: () -> Unit = {}) {
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    var tab by rememberSaveable { mutableStateOf("pending") }
    val pending: Loader<List<HrChange>?> = load("hr-approvals", "pending") { HrChange.list(Api.get(HrMorePaths.approvals("pending"))) }
    val done: Loader<List<HrChange>?> = load("hr-approvals", "done", tab == "done") { if (tab == "done") HrChange.list(Api.get(HrMorePaths.approvals("done"))) else null }
    var confirmIds by remember { mutableStateOf<List<String>?>(null) }
    var rejecting by remember { mutableStateOf<Pair<List<String>, String>?>(null) }
    var busy by remember { mutableStateOf(setOf<String>()) }
    var toast by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var toastTick by remember { mutableIntStateOf(0) }
    LaunchedEffect(toastTick) { if (toast != null) { delay(5000); toast = null } }

    fun decide(ids: List<String>, approve: Boolean, note: String? = null) {
        busy = busy + ids
        scope.launch {
            try {
                val r = Api.send(HrMorePaths.APPROVALS, "POST", HrMorePaths.decideBody(ids, approve, note))
                toast = HrApprovals.toast(r["done"].i, r["skipped"].i, approve)
            } catch (e: kotlinx.coroutines.CancellationException) { throw e }
            catch (e: Exception) { toast = false to ((e as? ApiError)?.message ?: loadErrorText(e) ?: "Không gửi được") }
            busy = busy - ids.toSet(); toastTick++
            pending.reload(); done.reload(); changed()
        }
    }

    val l = if (tab == "done") done else pending
    SubPage("Nhân sự", l.loading && l.data != null, { pending.reload(); done.reload(); changed() }) {
        tabs()
        PageTitle("Duyệt thay đổi", "Đổi chức vụ, trạng thái do HR gửi lên")
        pending.data?.let { p ->
            Panel { T("Yêu cầu đang chờ", 12.sp, color = C.inkSoft); T("${Fmt.int(p.size.toDouble())} yêu cầu", 24.sp, FontWeight.Bold); T("Phạm vi nhân sự được xem · Chờ duyệt", 11.sp, color = C.inkSoft) }
        }
        Segmented(tab, listOf("pending" to "Chờ duyệt", "done" to "Đã xử lý")) { tab = it }
        toast?.let { (ok, text) ->
            val tint = if (ok) C.good else C.bad
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(tint.copy(alpha = .1f)).padding(start = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(if (ok) Icons.Filled.CheckCircle else Icons.Filled.Warning, null, tint = tint, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp))
                T(text, 13.sp, color = tint, modifier = Modifier.weight(1f))
                IconButton({ toast = null }) { Icon(Icons.Filled.Close, "Đóng thông báo", tint = tint, modifier = Modifier.size(16.dp)) }
            }
        }
        val list = l.data
        if (list == null) { ErrorLine(l.error); if (l.error == null) { Skeleton(130.dp); Skeleton(130.dp) } else OutlineButton("Thử lại") { l.reload() }; return@SubPage }
        val mine = HrApprovals.mine(pending.data.orEmpty())
        if (tab == "pending" && mine.isNotEmpty()) Box(Modifier.alpha(if (busy.isEmpty()) 1f else .5f)) {
            PrimaryButton("Duyệt tất cả (${mine.size})", Icons.Filled.CheckCircle, C.good) { if (busy.isEmpty()) confirmIds = mine.map { it.id } }
        }
        if (list.isEmpty()) Panel { T(if (tab == "done") "Chưa có yêu cầu nào được xử lý." else "Không có yêu cầu nào đang chờ duyệt.", 14.sp, color = C.inkSoft) }
        list.forEach { r ->
            ChangeCard(r, r.id in busy, { r.employeeId?.let { nav.push(Screen.HrPerson(it)) } }, { confirmIds = listOf(r.id) }, { rejecting = listOf(r.id) to (r.summary ?: r.kindText) })
        }
    }

    confirmIds?.let { ids ->
        SafeAlert({ confirmIds = null },
            confirmButton = { TextButton({ confirmIds = null; decide(ids, true) }) { T(if (ids.size > 1) "Duyệt ${ids.size} yêu cầu" else "Duyệt", 14.sp, FontWeight.Bold, C.good) } },
            dismissButton = { TextButton({ confirmIds = null }) { T("Huỷ") } },
            title = { T("Duyệt thay đổi?", 17.sp, FontWeight.Bold) }, text = { T(HrApprovals.confirmText(ids.size), 14.sp) })
    }
    rejecting?.let { (ids, title) -> RejectSheet(title, { rejecting = null }) { note -> rejecting = null; decide(ids, false, note) } }
}

@Composable private fun ChangeCard(r: HrChange, working: Boolean, openPerson: () -> Unit, approve: () -> Unit, reject: () -> Unit) {
    val (stText, stTone) = HrText.state(r.state)
    val rejected = r.state == "rejected"
    Panel(12.dp, Modifier.alpha(if (working) .5f else 1f)) {
        Row(Modifier.fillMaxWidth().then(if (r.employeeId != null) Modifier.clickable { openPerson() } else Modifier), verticalAlignment = Alignment.CenterVertically) {
            Avatar(r.employeeName ?: "?", 36.dp); Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) { T(r.name, 14.sp, FontWeight.SemiBold, maxLines = 1); Tag(r.kindText, Tone.Blue) }
            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(3.dp)) { Tag(stText, hrTone(stTone)); T(Fmt.ago(r.requestedAt), 11.sp, color = C.inkSoft) }
        }
        T(r.summary ?: "—", 14.sp)
        T("Gửi bởi ${r.requestedByName ?: "—"} · ${Fmt.dateTime(r.requestedAt)}", 11.sp, color = C.inkSoft)
        if (r.state == "pending") {
            if (r.canDecide) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).background(C.good).clickable(enabled = !working) { approve() }.padding(vertical = 10.dp), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.Check, null, tint = Color.White, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(5.dp)); T("Duyệt", 14.sp, FontWeight.SemiBold, Color.White)
                }
                Row(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).border(1.5.dp, C.bad.copy(alpha = .5f), RoundedCornerShape(10.dp)).clickable(enabled = !working) { reject() }.padding(vertical = 10.dp), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.Close, null, tint = C.bad, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(5.dp)); T("Từ chối", 14.sp, FontWeight.SemiBold, C.bad)
                }
            } else T("Chờ ${r.approverName ?: "người có quyền"} duyệt", 11.sp, color = C.inkSoft)
        } else {
            HrApprovals.decidedLine(r) { Fmt.dateTime(it) }?.let { T(it, 11.sp, color = C.inkSoft) }
            HrApprovals.noteLine(r)?.let { T(it, 11.sp, color = if (rejected) C.bad else C.inkSoft) }
        }
    }
}

/** Hỏi lý do từ chối (bắt buộc, HR sẽ thấy để sửa lại). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable private fun RejectSheet(title: String, dismiss: () -> Unit, send: (String) -> Unit) {
    var note by remember { mutableStateOf("") }
    SafeSheet(dismiss) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(bottom = 24.dp).imePadding(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            T("Từ chối thay đổi", 17.sp, FontWeight.Bold)
            T(title, 13.sp, color = C.inkSoft)
            OutlinedTextField(note, { note = it }, Modifier.fillMaxWidth(), label = { T("Lý do (bắt buộc)", 12.sp) }, minLines = 3)
            T("HR sẽ thấy lý do này để sửa lại yêu cầu.", 11.sp, color = C.inkSoft)
            val ok = note.isNotBlank()
            Box(Modifier.alpha(if (ok) 1f else .5f)) { PrimaryButton("Từ chối", Icons.Filled.Close, C.bad) { if (ok) send(note.trim()) } }
        }
    }
}
