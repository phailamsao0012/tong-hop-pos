package vn.megatech.tonghoppos

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class HrMoreTest {
    private fun call(path: String, role: String = "owner", method: String = "GET", b: JSONObject? = null) =
        DemoData.respond(role, path, method, java.time.LocalDate.of(2026, 12, 28), b)
    private fun j(path: String, method: String = "GET", b: JSONObject? = null): J { val r = call(path, method = method, b = b); assertEquals(r.body, 200, r.code); return J.parse(r.body) }

    @Test fun soDoNhomChiNhanhDemNguoiVaTraiCay() {
        val units = HrOrg.from(j(HrMorePaths.ORG))
        val br = HrOrg.branches(units)
        assertEquals(listOf("__none", "hn", "tn"), br.map { it.id })
        assertEquals("Chung · chưa gắn chi nhánh", br[0].name)
        val c = HrOrg.headcounts(units)
        // Phòng Sale gồm cả team con, Leader không bị đếm hai lần.
        assertEquals(3, c["d-sale"]); assertEquals(3, c["d-sale-1"]); assertEquals(3, c["d-cskh"]); assertEquals(0, c["d-bgd"])
        val hn = br[1].units
        assertEquals(listOf("u:d-sale"), HrOrg.lines(hn, emptySet()).map { it.id })
        val open = HrOrg.lines(hn, setOf("d-sale"))
        assertEquals(listOf("u:d-sale", "m:d-sale:hr-3", "u:d-sale-1"), open.map { it.id })
        assertTrue(open[1].isHead); assertEquals(1, open[2].depth)
        val kiem = units.first { it.id == "d-cskh" }.members.first { it.id == "hr-3" }
        assertEquals("Hỗ trợ CSKH · kiêm nhiệm", kiem.sub)
        assertEquals(setOf("d-sale-1", "d-sale"), HrOrg.pathTo(units, "d-sale-1"))
    }

    @Test fun soDoTimKhongDauVaVongLap() {
        val units = HrOrg.from(j(HrMorePaths.ORG))
        val (us, people) = HrOrg.matches(units, "leader mau")
        assertTrue(us.isEmpty()); assertEquals(1, people.size); assertEquals("Phòng Sale", people[0].second)
        assertEquals(listOf("d-cskh"), HrOrg.matches(units, "phong cskh").first.map { it.id })
        assertTrue(HrOrg.matches(units, "  ").second.isEmpty())
        // Cha–con vòng lặp không treo, phòng vẫn hiện.
        val a = HrOrgUnit("a", "A", "b", null, null, null, null, null, listOf(HrMember("p", "P", null, null, true)))
        val b = HrOrgUnit("b", "B", "a", null, null, null, null, null, emptyList())
        assertEquals(1, HrOrg.headcounts(listOf(a, b))["a"])
        assertEquals(listOf("u:a"), HrOrg.lines(listOf(a, b), emptySet()).map { it.id })
        assertEquals(listOf("u:a", "m:a:p", "u:b"), HrOrg.lines(listOf(a, b), setOf("a", "b")).map { it.id })
        assertEquals(setOf("a", "b"), HrOrg.pathTo(listOf(a, b), "a"))
    }

    @Test fun duyetVaTuChoiBangSoAo() {
        DemoDot4.reset()
        val p = HrChange.list(j(HrMorePaths.approvals("pending")))
        assertEquals(3, p.size); assertEquals(2, HrApprovals.mine(p).size)
        assertEquals("Đổi trạng thái", p[0].kindText); assertEquals("NV Mẫu 2", p[0].name)
        assertEquals(mapOf("ids" to listOf("rq-1"), "decision" to "reject", "note" to "Sai ngày"), HrMorePaths.decideBody(listOf("rq-1"), false, " Sai ngày "))
        assertFalse(HrMorePaths.decideBody(listOf("x"), true, null).containsKey("note"))
        val body = JSONObject().put("ids", JSONArray(listOf("rq-1", "rq-3"))).put("decision", "approve")
        val r = j(HrMorePaths.APPROVALS, "POST", body)
        assertEquals(1, r["done"].i); assertEquals(1, r["skipped"].i)
        assertEquals(false to "Đã duyệt 0 yêu cầu.", HrApprovals.toast(0, 0, true))
        assertEquals(true, HrApprovals.toast(r["done"].i, r["skipped"].i, true).first)
        assertTrue(HrApprovals.toast(1, 1, true).second.contains("Bỏ qua 1 yêu cầu"))
        val rej = JSONObject().put("ids", JSONArray(listOf("rq-2"))).put("decision", "reject").put("note", "Sai phòng")
        j(HrMorePaths.APPROVALS, "POST", rej)
        assertEquals(listOf("rq-3"), HrChange.list(j(HrMorePaths.approvals("pending"))).map { it.id })
        val d = HrChange.list(j(HrMorePaths.approvals("done")))
        val r2 = d.first { it.id == "rq-2" }
        assertEquals("rejected", r2.state); assertFalse(r2.canDecide)
        assertEquals("Lý do: Sai phòng", HrApprovals.noteLine(r2))
        assertEquals("Từ chối bởi Chủ Mẫu · 28/12/2026", HrApprovals.decidedLine(r2) { Fmt.day(it) })
        assertEquals("Cả 2 thay đổi được áp dụng ngay vào hồ sơ nhân sự.", HrApprovals.confirmText(2))
        // Chỉ chủ hệ thống (số ảo owner) xem được.
        assertEquals(403, call(HrMorePaths.ORG, role = "nv-cskh").code)
        assertEquals(403, call(HrMorePaths.approvals("pending"), role = "lead-sale").code)
        DemoDot4.reset()
    }
}
