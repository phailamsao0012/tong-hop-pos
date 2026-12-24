import SwiftUI
import QuickLook

/// Tuyển dụng (ảnh 6.2): 4 ô tổng, lọc vị trí và trạng thái, tìm, danh sách ứng viên có avatar và chip, thêm ứng viên (mở sheet).
struct RecruitView: View {
    /// Nhúng trong trang Nhân sự (dùng thanh tiêu đề của trang đó).
    var embedded = false
    @State private var data: API.RecruitList?
    @State private var error: String?
    @State private var tab = "overview"
    @State private var status = ""
    @State private var position = ""
    @State private var q = ""
    @State private var sort = "new"
    @State private var limit = 80
    static let statusOrder = ["new", "review", "booked", "interviewed", "passed", "trial", "failed", "rejected"]
    static func tone(_ s: String) -> Tone { switch s { case "new": return .blue; case "review", "booked": return .orange; case "interviewed": return .purple; case "passed", "trial": return .green; case "failed", "rejected": return .red; default: return .gray } }
    private var positions: [String] { Array(Set((data?.candidates ?? []).compactMap { $0.position?.isEmpty == false ? $0.position : nil })).sorted() }
    private var rows: [API.Candidate] {
        let t = SearchText.fold(q.trimmingCharacters(in: .whitespaces))
        let digits = q.filter(\.isNumber)
        let activeStatuses: Set<String> = status.isEmpty ? [] : Set(status.split(separator: ",").map(String.init))
        let r = (data?.candidates ?? []).filter { c in
            (activeStatuses.isEmpty || activeStatuses.contains(c.status)) &&
            (position.isEmpty || c.position == position) &&
            (t.isEmpty ||
             SearchText.fold(c.name).contains(t) ||
             (c.phone ?? "").lowercased().contains(t) ||
             (!digits.isEmpty && (c.phone ?? "").filter(\.isNumber).contains(digits)) ||
             SearchText.fold(c.position ?? "").contains(t) ||
             SearchText.fold(c.handler ?? "").contains(t))
        }
        return sort == "new"
            ? r.sorted { $0.updatedAt > $1.updatedAt }
            : r.sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
    }
    private func statusTitle(_ labels: [String: String]) -> String {
        switch status {
        case "": return "Tất cả"
        case "new,review": return "Đang xét duyệt"
        case "booked,interviewed": return "Phỏng vấn"
        case "passed,trial": return "Đã tuyển"
        default:
            return status.split(separator: ",").map { labels[String($0)] ?? String($0) }.joined(separator: " + ")
        }
    }
    private func count(_ keys: [String]) -> Int { (data?.candidates ?? []).filter { keys.contains($0.status) }.count }
    var body: some View {
        if embedded { page } else { page.navigationTitle("Tuyển dụng").navigationBarTitleDisplayMode(.inline).brandNav() }
    }
    private var page: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                PageTitle(title: "Tuyển dụng", subtitle: "Đúng người, đúng việc. Kiến tạo đội ngũ mạnh.", trailing: AnyView(
                    Menu {
                        ForEach(data?.sources ?? []) { s in
                            if let url = URL(string: "https://docs.google.com/spreadsheets/d/\(s.fileId)") {
                                Link(destination: url) { Label(s.fileName, so: "tablecells") }
                            }
                        }
                    } label: {
                        Image(systemName: "plus").mtFont(.cardHeader).foregroundStyle(.white).frame(width: 44, height: 44).background(Color.brandDeep, in: .circle)
                    }))
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        FilterChip(label: "Tổng quan", on: tab == "overview") { tab = "overview" }
                        FilterChip(label: "Ứng viên", on: tab == "list") { status = ""; tab = "list" }
                        FilterChip(label: "Vị trí tuyển", on: tab == "positions") { tab = "positions" }
                        FilterChip(label: "Lịch phỏng vấn", on: tab == "interviews") { tab = "interviews"; status = "booked" }
                    }
                }
                if let error, data == nil { Label(error, so: "wifi.exclamationmark").foregroundStyle(Color.bad).chuTrenNen() }
                if let d = data {
                    if tab == "overview" || tab == "positions" {
                        MTMetricHeroCard(label: "Tổng ứng viên", value: Fmt.int(Double(d.candidates.count)) + " ứng viên",
                            scope: "Nguồn tuyển dụng được cấp · Tất cả trạng thái",
                            action: { status = ""; tab = "list" })
                        MTStatCell(label: "Tỷ lệ tuyển", value: "—", note: "Chưa có tỷ lệ từ máy chủ")
                        LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                            Button { status = ""; tab = "list" } label: { StatCard(icon: "person.text.rectangle.fill", tint: .good, label: "Tổng ứng viên", value: Fmt.int(Double(d.candidates.count)), sub: "Từ \(d.sources?.count ?? 4) file Google Sheets") }
                            Button { status = "new,review"; tab = "list" } label: { StatCard(icon: "hourglass", tint: .warn, label: "Đang xét duyệt", value: Fmt.int(Double(count(["new", "review"]))), sub: "Mới nhận + đang xem") }
                            Button { status = "booked,interviewed"; tab = "list" } label: { StatCard(icon: "person.wave.2.fill", tint: Palette.info, label: "Phỏng vấn", value: Fmt.int(Double(count(["booked", "interviewed"]))), sub: "Đã book + đã đến PV") }
                            Button { status = "passed,trial"; tab = "list" } label: { StatCard(icon: "checkmark.circle.fill", tint: .good, label: "Đã tuyển", value: Fmt.int(Double(count(["passed", "trial"]))), sub: "Pass PV + thử việc") }
                        }.buttonStyle(.bam)
                    }
                    if tab == "positions" {
                        Panel { Text("Vị trí tuyển dụng").mtFont(.body); ForEach(positions, id: \.self) { p in let n = d.candidates.filter { $0.position == p }.count; Button { position = p; tab = "list" } label: { HStack { Text(p).mtFont(.body).foregroundStyle(Color.ink); Spacer(); Text("\(n) ứng viên").mtFont(.body); Image(systemName: "chevron.right").mtFont(.caption).foregroundStyle(Color.inkSoft) }.padding(.vertical, 6).contentShape(.rect) }.buttonStyle(.bam); Divider() } }
                    } else {
                        HStack(spacing: 10) {
                            VStack(alignment: .leading, spacing: 4) { Text("Vị trí tuyển dụng").mtFont(.caption).foregroundStyle(Color.inkSoft).chuTrenNen(); Menu { Button("Tất cả vị trí") { position = "" }; ForEach(positions, id: \.self) { p in Button(p) { position = p } } } label: { SelectBox(text: position.isEmpty ? "Tất cả vị trí" : position) } }
                            VStack(alignment: .leading, spacing: 4) {
                                Text("Trạng thái").mtFont(.caption).foregroundStyle(Color.inkSoft).chuTrenNen()
                                Menu {
                                    Button("Tất cả") { status = "" }
                                    Divider()
                                    Button("Đang xét duyệt") { status = "new,review" }
                                    Button("Phỏng vấn") { status = "booked,interviewed" }
                                    Button("Đã tuyển") { status = "passed,trial" }
                                    Divider()
                                    ForEach(Self.statusOrder, id: \.self) { s in Button(d.statusLabels[s] ?? s) { status = s } }
                                } label: { SelectBox(text: statusTitle(d.statusLabels)) }
                            }
                        }
                        HStack(spacing: 8) {
                            HStack(spacing: 6) {
                                Ico("magnifyingglass").mtFont(.caption).foregroundStyle(Color.inkSoft)
                                TextField("Tìm theo tên, SĐT, vị trí, người phụ trách", text: $q)
                                    .mtFont(.body).textInputAutocapitalization(.never).autocorrectionDisabled()
                                    .padding(.vertical, 9)
                                if !q.isEmpty {
                                    Button { q = "" } label: {
                                        Ico("xmark.circle.fill").foregroundStyle(Color.inkSoft)
                                            .frame(width: 44, height: 44).contentShape(.rect)
                                    }
                                    .buttonStyle(.bam)
                                    .accessibilityLabel("Xóa chữ đã gõ")
                                }
                            }
                            .padding(.leading, 10).padding(.trailing, q.isEmpty ? 10 : 2)
                            .frame(minHeight: 44)
                            .background(Color.card, in: .rect(cornerRadius: MT.rCell)).overlay(RoundedRectangle(cornerRadius: MT.rCell).stroke(Color.mtCardBorder))
                            Button { sort = sort == "new" ? "name" : "new" } label: { HStack(spacing: 4) { Ico("arrow.up.arrow.down").mtFont(.caption); Text(sort == "new" ? "Mới nhất" : "Tên A–Z").mtFont(.caption) }.foregroundStyle(Color.ink).padding(.horizontal, 10).frame(minHeight: 44).background(Color.card, in: .rect(cornerRadius: MT.rCell)).overlay(RoundedRectangle(cornerRadius: MT.rCell).stroke(Color.mtCardBorder)) }.buttonStyle(.bam)
                        }
                        SectionHead(title: "Danh sách ứng viên", action: "\(rows.count) người")
                        VStack(spacing: 10) {
                            ForEach(rows.prefix(limit)) { c in
                                let posText = (c.position ?? "").isEmpty ? "Chưa ghi vị trí" : (c.position ?? "")
                                let dateText = (c.receivedOn ?? "").isEmpty ? Fmt.day(c.firstSeenAt) : (c.receivedOn ?? "")
                                NavigationLink { CandidateView(id: c.id, labels: d.statusLabels).brandNav() } label: {
                                    HStack(spacing: 10) {
                                        Avatar(name: c.name, size: 42, tint: Self.tone(c.status).color)
                                        VStack(alignment: .leading, spacing: 2) {
                                            Text(c.name).mtFont(.body).foregroundStyle(Color.ink).lineLimit(1)
                                            Text(posText).mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1)
                                            Text("Ứng tuyển: \(dateText)").mtFont(.caption).foregroundStyle(Color.inkSoft)
                                        }
                                        Spacer()
                                        VStack(alignment: .trailing, spacing: 4) {
                                            Tag(text: d.statusLabels[c.status] ?? c.status, tone: Self.tone(c.status))
                                            Text("Cập nhật \(Fmt.ago(c.updatedAt))").mtFont(.caption).foregroundStyle(Color.inkSoft)
                                            if c.cvViewable == true { HStack(spacing: 3) { Ico("doc.fill").mtFont(.caption); Text("Có CV") }.mtFont(.caption).foregroundStyle(Color.brand) }
                                        }
                                        Image(systemName: "chevron.right").mtFont(.caption).foregroundStyle(Color.inkSoft)
                                    }.padding(MT.cardPad).background(Color.mtSurfaceCard, in: .rect(cornerRadius: MT.rCard)).overlay(RoundedRectangle(cornerRadius: MT.rCard).stroke(Color.mtCardBorder)).cardShadow()
                                }.buttonStyle(.bam)
                            }
                            if rows.count > limit {
                                Button { limit += 80 } label: {
                                    Text("Xem thêm (\(Fmt.int(Double(rows.count - limit))) ứng viên)")
                                        .mtFont(.body).fontWeight(.semibold).foregroundStyle(Color.brand)
                                        .frame(maxWidth: .infinity, minHeight: 44)
                                        .background(Color.card, in: .rect(cornerRadius: MT.rCell))
                                        .overlay(RoundedRectangle(cornerRadius: MT.rCell).stroke(Color.mtCardBorder))
                                }.buttonStyle(.bam)
                            }
                            if rows.isEmpty {
                                let dangLoc = !status.isEmpty || !position.isEmpty || !q.isEmpty
                                TrangRong(title: dangLoc ? "Không có ứng viên khớp bộ lọc" : "Chưa có ứng viên", icon: "person.crop.rectangle.stack", gon: true) {
                                    if dangLoc { Button("Bỏ lọc") { status = ""; position = ""; q = "" }.buttonStyle(NutPhuStyle(full: false, nho: true)) }
                                }.cardSurface()
                            }
                        }
                        if let s = d.sources?.first, let u = URL(string: "https://docs.google.com/spreadsheets/d/\(s.fileId)") {
                            Link(destination: u) { HStack(spacing: 8) { Image(systemName: "plus"); Text("Thêm ứng viên mới (mở Google Sheet)") }.mtFont(.body).foregroundStyle(.white).frame(maxWidth: .infinity).padding(.vertical, 13).background(Color.brandDeep, in: .rect(cornerRadius: 14)) }
                        }
                    }
                } else if error == nil { SkeletonGrid(tiles: 4); Skeleton(height: 200) }
            }.padding(16)
        }
        .onChange(of: "\(status)|\(position)|\(q)|\(tab)") { _, _ in limit = 80 }
        .refreshable { await load() }
        .task { await load() }
    }
    @MainActor private func load() async { do { data = try await API.recruit(); error = nil } catch { self.error = error.localizedDescription } }
}

struct CandidateView: View {
    let id: String; let labels: [String: String]
    @State private var d: API.CandidateDetail?
    @State private var error: String?
    @State private var showCv = false
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if let error { Label(error, so: "wifi.exclamationmark").foregroundStyle(Color.bad).chuTrenNen() }
                if let d {
                    let c = d.candidate
                    Panel {
                        HStack(spacing: 12) {
                            Avatar(name: c.name, size: 56, tint: RecruitView.tone(c.status).color)
                            VStack(alignment: .leading, spacing: 4) {
                                Text(c.name).mtFont(.cardHeader).foregroundStyle(Color.ink)
                                Text([c.position, c.team, c.birthYear.map { "sinh \($0)" }].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")).mtFont(.caption).foregroundStyle(Color.inkSoft)
                                Tag(text: labels[c.status] ?? c.status, tone: RecruitView.tone(c.status))
                            }
                            Spacer()
                        }
                        HStack(spacing: 8) {
                            if let p = c.phone, !p.isEmpty, let u = URL(string: "tel:\(p.filter(\.isNumber))") { Link(destination: u) { ActionPill(icon: "phone.fill", text: "Gọi", tint: .good) } }
                            if d.cv?.viewable == true { Button { showCv = true } label: { ActionPill(icon: "doc.text.fill", text: "Xem CV", tint: .brand) }.buttonStyle(.bam) }
                            else if let u = c.cvUrl.flatMap(URL.init) { Link(destination: u) { ActionPill(icon: "link", text: "Link CV", tint: .brand) } }
                        }.padding(.top, 8)
                    }
                    Panel {
                        Text("Thông tin trên sheet").mtFont(.body)
                        if let h = c.handler, !h.isEmpty { InfoRow(k: "Người phụ trách", v: h) }
                        if let r = c.receivedOn, !r.isEmpty { InfoRow(k: "Ngày nhận", v: r) }
                        if let p = c.phone, !p.isEmpty { InfoRow(k: "SĐT", v: p) }
                        ForEach(c.data.keys.sorted(), id: \.self) { k in if let v = c.data[k], !v.isEmpty, v.count < 400 { InfoRow(k: k, v: v) } }
                        InfoRow(k: "Nguồn", v: "\(c.fileName) › \(c.tab) · dòng \(c.rowNum)")
                    }
                    if !d.events.isEmpty {
                        Panel {
                            Text("Lịch sử cập nhật").mtFont(.body)
                            ForEach(Array(d.events.enumerated()), id: \.element.id) { i, e in
                                HStack(alignment: .top, spacing: 10) {
                                    VStack(spacing: 0) { Circle().fill(e.kind == "new" ? Color.good : e.kind == "delete" ? Color.bad : Color.mtBrandPrimary).frame(width: 9, height: 9).padding(.top, 4); if i < d.events.count - 1 { Rectangle().fill(Color.mtCardBorder).frame(width: 2).frame(maxHeight: .infinity) } }
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(e.kind == "new" ? "Ứng viên mới" : e.kind == "delete" ? "Bị xóa khỏi sheet" : e.kind == "cv" ? "Có CV" : "Cập nhật").mtFont(.body).foregroundStyle(Color.ink)
                                        ForEach(Array(e.changes.enumerated()), id: \.offset) { _, ch in Text("\(ch.field ?? ""): \(ch.from ?? "—") → \(ch.to ?? "—")").mtFont(.caption).foregroundStyle(Color.inkSoft) }
                                        Text(Fmt.dateTime(e.createdAt)).mtFont(.caption).foregroundStyle(Color.inkSoft)
                                    }.padding(.bottom, 8)
                                }
                            }
                        }
                    }
                } else if error == nil { Skeleton(height: 120); Skeleton(height: 200) }
            }.padding(16)
        }
        .navigationTitle("Ứng viên").navigationBarTitleDisplayMode(.inline).brandNav()
        .sheet(isPresented: $showCv) {
            CvPreview(path: "/api/recruit/cv?id=\(id.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? id)", name: d?.cv?.name ?? "CV", logName: "CV-ung-vien-\(id)")
        }
        .task { do { d = try await API.candidate(id: id) } catch { self.error = error.localizedDescription } }
    }
}
struct InfoRow: View { let k: String; let v: String; var body: some View { HStack(alignment: .top) { Text(k).mtFont(.caption).foregroundStyle(Color.inkSoft).frame(width: 110, alignment: .leading); Text(v).mtFont(.caption).foregroundStyle(Color.ink).textSelection(.enabled); Spacer() }.padding(.vertical, 3) } }

/// Xem CV ngay trong app: tải file bằng phiên đăng nhập của app (không mở web) về thư mục tạm rồi hiện bằng Quick Look;
/// nút chia sẻ để lưu vào Tệp hoặc gửi đi. Đóng thì xoá file tạm.
struct CvPreview: View {
    /// logName: tên ghi vào nhật ký khi chia sẻ (mã ứng viên), không dùng tên file gốc vì thường có họ tên ứng viên.
    let path: String; let name: String; let logName: String
    @Environment(\.dismiss) private var dismiss
    @State private var file: URL?
    @State private var sharing: URL?
    @State private var error: String?
    var body: some View {
        NavigationStack {
            Group {
                if let file { QuickLookView(url: file).ignoresSafeArea(edges: .bottom) }
                else if let error { TrangRong("Không mở được CV", icon: "exclamationmark.triangle", mota: error, bao: true).environment(\.trongThe, true) }
                else { Skeleton(height: 320).padding(16).frame(maxHeight: .infinity, alignment: .top) }
            }
            .navigationTitle(name).navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Đóng") { dismiss() } }
                if let file { ToolbarItem(placement: .primaryAction) { Button { sharing = file; API.logExport(view: "recruit", file: file.pathExtension.isEmpty ? logName : logName + "." + file.pathExtension, rows: 1) } label: { Ico("square.and.arrow.up") }.accessibilityLabel("Chia sẻ CV") } }
            }
        }
        .sheet(item: $sharing) { u in ShareFile(url: u) }
        .task { do { file = try await API.download(path, filename: name) } catch { if !Task.isCancelled { self.error = error.localizedDescription } } }
        .onDisappear { if let file { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) } }
    }
}

/// Quick Look (PDF, Word, ảnh…) bọc cho SwiftUI.
struct QuickLookView: UIViewControllerRepresentable {
    let url: URL
    func makeCoordinator() -> Coordinator { Coordinator(url: url) }
    func makeUIViewController(context: Context) -> QLPreviewController {
        let vc = QLPreviewController()
        vc.dataSource = context.coordinator
        return vc
    }
    func updateUIViewController(_ vc: QLPreviewController, context: Context) {
        if context.coordinator.url != url { context.coordinator.url = url; vc.reloadData() }
    }
    final class Coordinator: NSObject, QLPreviewControllerDataSource {
        var url: URL
        init(url: URL) { self.url = url }
        func numberOfPreviewItems(in controller: QLPreviewController) -> Int { 1 }
        func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem { url as NSURL }
    }
}
