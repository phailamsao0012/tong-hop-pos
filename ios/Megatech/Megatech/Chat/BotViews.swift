import SwiftUI

// MARK: - Bản 23 mục C: các màn bot báo cáo (C1 danh sách, C2 cài đặt, C3 phím hỏi số, C4 tuỳ chọn phòng)

/// Câu báo nhỏ ở đáy màn, tự tắt sau 2,5 giây.
private struct BotBao: ViewModifier {
    @Binding var text: String?
    func body(content: Content) -> some View {
        content.overlay(alignment: .bottom) {
            if let text {
                Text(text).coChu(14, .medium).foregroundStyle(.white).multilineTextAlignment(.center)
                    .padding(.horizontal, 16).padding(.vertical, 11)
                    .background(Color.black.opacity(0.84), in: .capsule)
                    .padding(.horizontal, 24).padding(.bottom, 90)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                    .task(id: text) {
                        try? await Task.sleep(for: .milliseconds(2600))
                        withAnimation { self.text = nil }
                    }
                    .accessibilityAddTraits(.isStaticText)
            }
        }
        .animation(.easeOut(duration: 0.2), value: text)
    }
}
private extension View { func botBao(_ t: Binding<String?>) -> some View { modifier(BotBao(text: t)) } }

/// Tên nhóm mục nhỏ trên thẻ trắng, có chữ phụ bên phải.
private struct BotNhom<Phai: View>: View {
    let title: String
    @ViewBuilder var phai: Phai
    var body: some View {
        HStack {
            Text(title).coChu(14, .semibold).foregroundStyle(Palette.muted)
            Spacer()
            phai
        }
        .padding(.horizontal, 6).padding(.top, 6)
    }
}
private extension BotNhom where Phai == EmptyView {
    init(_ title: String) { self.title = title; self.phai = EmptyView() }
}

/// Ô hình lớn trên thẻ xanh: nền trắng, hình hai màu.
private struct BotOTrang: View {
    let icon: String
    var bao = false
    var size: CGFloat = 92
    var body: some View {
        Ico(icon, kieu: .haiMau, size: size * 0.5)
            .soMau(bao ? Palette.baoA : Palette.hinhA, bao ? Palette.baoB : Palette.hinhB)
            .frame(width: size, height: size)
            .background(.white, in: .rect(cornerRadius: size * 0.28, style: .continuous))
            .environment(\.colorScheme, .light)
            .accessibilityHidden(true)
    }
}

private func botAvatar(_ ten: String, size: CGFloat = 40) -> some View {
    Text(Fmt.initials(ten).isEmpty ? "?" : Fmt.initials(ten))
        .coChu(size * 0.36, .bold).foregroundStyle(Palette.hinhA)
        .frame(width: size, height: size)
        .background(Palette.oHinh, in: .circle)
        .accessibilityHidden(true)
}

// MARK: - C1. Danh sách bot

struct BotDanhSachView: View {
    @State private var bots = BotStore.shared
    @State private var hoiIm = false
    @State private var xemThu: BotMot?
    @State private var bao: String?
    @State private var dangDoi: Set<String> = []

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: MT.cardGap) {
                ChildHeader(title: "Bot báo cáo", eye: false)
                if let ds = bots.ds {
                    theXanh(ds)
                    if !ds.owner {
                        Text("Chỉ chủ hệ thống đổi được cài đặt bot. Bạn đang xem.")
                            .coChu(13.5).foregroundStyle(Palette.muted).chuTrenNen().padding(.horizontal, 6)
                    }
                    danhSach(ds)
                } else if bots.khongQuyen {
                    TrangRong("Chưa xem được bot báo cáo", icon: "lock.fill", mota: bots.loi ?? "Tài khoản này chưa được xem phần này.")
                        .cardSurface()
                } else if let loi = bots.loi {
                    StateView(error: loi) { await bots.tai(force: true) }
                } else {
                    TheXanhCho()
                    Skeleton(height: 380)
                }
            }
            .padding(MT.gutter)
        }
        .background(NenTren())
        .navigationTitle("Bot báo cáo")
        .navigationBarTitleDisplayMode(.inline)
        .brandNav()
        .childChrome()
        .task { await bots.tai(force: true) }
        .refreshable { await bots.tai(force: true) }
        .confirmationDialog("Tạm im tất cả bot", isPresented: $hoiIm, titleVisibility: .visible) {
            Button("1 giờ") { im(BotGio.iso(.now.addingTimeInterval(3600)), "1 giờ") }
            Button("Tới sáng mai (7h)") { im(BotGio.iso(BotGio.sangMai()), "tới 7h sáng mai") }
            Button("Tới khi bật lại") { im("vo-han", "tới khi bật lại") }
            Button("Huỷ", role: .cancel) {}
        } message: {
            Text("Trong lúc im, các bot không gửi báo cáo cho ai.")
        }
        .sheet(item: $xemThu) { b in
            BotXemThuSheet(bot: b, caiDat: b.caiDat).presentationDragIndicator(.visible)
        }
        .botBao($bao)
    }

    private func im(_ den: String?, _ nhan: String) {
        Task {
            do {
                try await bots.im(den)
                bao = den == nil ? "Đã bật lại tất cả bot" : "Đã tạm im tất cả bot \(nhan)"
            } catch {
                bao = (error as? API.APIError)?.message ?? "Chưa đổi được, thử lại sau"
            }
        }
    }

    /// Lượt kế tiếp: giờ sớm nhất của các bot đang chạy, và các bot gửi cùng giờ đó.
    private func luotKeTiep(_ ds: BotDanhSach) -> (Date, [BotMot])? {
        // Lịch chung gửi báo cáo đang tắt thì 5 bot báo cáo không gửi theo giờ: không tính vào lượt kế tiếp.
        let cap = ds.bots.filter { !ds.lichChungTat($0.id) }.compactMap { b in BotGio.keTiep(b, lich: ds.lich).map { ($0, b) } }
        guard let som = cap.map(\.0).min() else { return nil }
        return (som, cap.filter { abs($0.0.timeIntervalSince(som)) < 60 }.map(\.1))
    }

    private func theXanh(_ ds: BotDanhSach) -> some View {
        let luot = luotKeTiep(ds)
        let chay = ds.bots.filter { $0.caiDat.bat && !ds.lichChungTat($0.id) }.count
        let lichTat = ds.bots.contains { ds.lichChungTat($0.id) }
        let imChu = BotGio.im(ds.imDen)
        var chan: [TheXanhO] = []
        if let b = luot?.1.first ?? ds.bots.first(where: \.caiDat.bat) {
            chan.append(TheXanhO(icon: "eye", text: "Xem thử", action: { xemThu = b }, label: "Xem thử tin \(b.caiDat.ten) sẽ gửi"))
        }
        if ds.owner && ds.coIm {
            if imChu != nil {
                chan.append(TheXanhO(icon: "bell", text: "Bật lại", action: { im(nil, "") }, label: "Bật lại tất cả bot"))
            } else {
                chan.append(TheXanhO(icon: "moon.zzz.fill", text: "Tạm im tất cả", action: { hoiIm = true }))
            }
        }
        return VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    TheXanhNhan(text: imChu == nil ? "Lượt gửi kế tiếp" : "Bot đang tạm im", eye: false)
                    if let imChu {
                        Text(imChu.replacingOccurrences(of: "Đang im ", with: "")).coChu(30, .bold, design: .rounded).foregroundStyle(.white)
                            .lineLimit(2).minimumScaleFactor(0.7)
                    } else {
                        TheXanhSo(value: luot.map { BotGio.nhan($0.0).replacingOccurrences(of: " hôm nay", with: "") } ?? "Chưa có", money: false, size: 44)
                    }
                }
                Spacer(minLength: 8)
                if imChu == nil, let luot { TheXanhCumHinh(icons: luot.1.map { BotHinh.hinh(icon: $0.caiDat.icon, bot: $0.id) }) }
            }
            Text(imChu != nil ? "\(chay) bot đang chạy sẽ gửi lại sau khi hết im" : "\(chay) trên \(ds.bots.count) bot đang chạy\(lichTat ? " · lịch chung gửi báo cáo đang tắt" : luot.map { BotGio.nhan($0.0).hasSuffix("hôm nay") ? "" : " · \(BotGio.nhan($0.0))" } ?? "")")
                .coChu(14).foregroundStyle(.white.opacity(0.86)).padding(.bottom, chan.isEmpty ? 0 : 10)
            if !chan.isEmpty { TheXanhChan(items: chan) }
        }
        .theXanh()
        .accessibilityElement(children: .contain)
    }

    private func danhSach(_ ds: BotDanhSach) -> some View {
        VStack(spacing: 0) {
            ForEach(Array(ds.bots.enumerated()), id: \.element.id) { i, b in
                dong(b, ds: ds)
                if i < ds.bots.count - 1 { Rectangle().fill(Palette.mtRowDivider).frame(height: 1).padding(.leading, 78) }
            }
        }
        .cardSurface()
    }

    private func dong(_ b: BotMot, ds: BotDanhSach) -> some View {
        let muc = b.caiDat.phan.filter(\.bat).map { ds.tenMuc(b.id, $0.id) }.joined(separator: ", ")
        let tt = ds.trangThai(b)
        return HStack(spacing: 12) {
            NavigationLink {
                BotCaiDatView(id: b.id)
            } label: {
                HStack(spacing: 14) {
                    OHinh(BotHinh.hinh(icon: b.caiDat.icon, bot: b.id), size: 52, bao: BotHinh.bao(b.caiDat.mau))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(b.caiDat.ten).coChu(16.5, .semibold).foregroundStyle(Palette.ink).lineLimit(1)
                        if !muc.isEmpty { Text(muc).coChu(14).foregroundStyle(Palette.muted).lineLimit(1) }
                        if let tt {
                            Text(tt.chu).coChu(14, .semibold).foregroundStyle(tt.cam ? Palette.warn : Palette.muted).lineLimit(1)
                        } else {
                            Text(BotGio.moTa(b, lich: ds.lich)).coChu(14, .semibold)
                                .foregroundStyle(b.caiDat.bat ? Palette.mtBrandPrimary : Palette.muted).lineLimit(1)
                        }
                    }
                    Spacer(minLength: 0)
                }
                .padding(.vertical, 12).padding(.leading, 14)
                .contentShape(.rect)
            }
            .buttonStyle(.dongBam)
            Toggle(isOn: Binding(get: { b.caiDat.bat }, set: { batTat(b, $0) })) { EmptyView() }
                .labelsHidden().tint(Palette.mtBrandPrimary)
                .disabled(!ds.owner || dangDoi.contains(b.id))
                .padding(.trailing, 14)
                .accessibilityLabel("\(b.caiDat.ten) \(b.caiDat.bat ? "đang chạy" : "đang tắt")")
        }
    }

    private func batTat(_ b: BotMot, _ bat: Bool) {
        var c = b.caiDat
        c.bat = bat
        dangDoi.insert(b.id)
        Task {
            do {
                try await bots.luu(b.id, c)
                bao = bat ? "Đã bật \(b.caiDat.ten)" : "Đã tắt \(b.caiDat.ten)"
            } catch {
                bao = (error as? API.APIError)?.message ?? "Chưa lưu được, thử lại sau"
            }
            dangDoi.remove(b.id)
        }
    }
}

// MARK: - C2. Cài đặt một bot

struct BotCaiDatView: View {
    let id: String
    /// Mở từ Tuỳ chọn phòng (trong phiếu): không vẽ dải màu thanh trạng thái.
    var trongPhieu = false
    @State private var bots = BotStore.shared
    @State private var nhap: BotCaiDat?
    @State private var dangLuu = false
    @State private var loiLuu: String?
    @State private var bao: String?
    @State private var doiHinh = false
    @State private var xemThu = false
    @State private var themNguoi = false
    @State private var hoiRoi = false
    @State private var boNguoi: BotNguoi?
    @Environment(\.dismiss) private var dismiss

    private var bot: BotMot? { bots.bot(id) }
    private var ds: BotDanhSach? { bots.ds }
    private var goc: BotCaiDat? { bot?.caiDat }
    private var doi: Bool { nhap != nil && nhap != goc }
    private var chu: Bool { ds?.owner == true }

    var body: some View {
        Group {
            if let b = bot, let ds, let c = nhap ?? goc {
                noiDung(b, ds: ds, c: c)
            } else if let loi = bots.loi, bots.ds == nil {
                ScrollView { StateView(error: loi) { await bots.tai(force: true) }.padding(MT.gutter) }
            } else {
                ScrollView { VStack(spacing: 12) { TheXanhCho(); Skeleton(height: 300) }.padding(MT.gutter) }
            }
        }
        // Bản 25: mở như trang con thì nền khắc (NenTren); trong phiếu giữ nền trơn.
        .background { if trongPhieu { Palette.bg.ignoresSafeArea() } else { NenTren() } }
        .navigationTitle("Cài đặt bot")
        .navigationBarTitleDisplayMode(.inline)
        .modifier(DauManBot(trongPhieu: trongPhieu))
        .environment(\.trongThe, trongPhieu)  // phiếu nền trơn: chữ không cần quầng
        .task { await bots.tai() }
        .onChange(of: doi) { _, d in ChanVuotLui.khoa = d }
        .onDisappear { ChanVuotLui.khoa = false }
        .confirmationDialog("Có thay đổi chưa lưu", isPresented: $hoiRoi, titleVisibility: .visible) {
            Button("Lưu rồi quay lại") { Task { if await luu() { dismiss() } } }
            Button("Bỏ thay đổi", role: .destructive) { nhap = nil; ChanVuotLui.khoa = false; dismiss() }
            Button("Ở lại", role: .cancel) {}
        }
        .confirmationDialog("Bỏ người nhận", isPresented: Binding(get: { boNguoi != nil }, set: { if !$0 { boNguoi = nil } }), titleVisibility: .visible, presenting: boNguoi) { p in
            Button("Bỏ \(p.ten) khỏi \(bot?.caiDat.ten ?? "bot")", role: .destructive) { datNguoi(p, nhan: false) }
            Button("Huỷ", role: .cancel) {}
        } message: { _ in Text("Người này thôi nhận bot từ lượt kế tiếp.") }
        .sheet(isPresented: $doiHinh) {
            if let c = nhap ?? goc {
                BotDoiHinhSheet(ten: c.ten, icon: c.icon, bao: BotHinh.bao(c.mau), hinh: ds?.danhMuc?.hinh ?? [], botId: id) { ten, icon in
                    var n = nhap ?? c
                    n.ten = ten
                    n.icon = icon
                    nhap = n
                }
                .presentationDetents([.large]).presentationDragIndicator(.visible)
            }
        }
        .sheet(isPresented: $xemThu) {
            if let b = bot { BotXemThuSheet(bot: b, caiDat: nhap ?? b.caiDat).presentationDragIndicator(.visible) }
        }
        .sheet(isPresented: $themNguoi) {
            if let ds { BotThemNguoiSheet(bot: id, ds: ds) { p in datNguoi(p, nhan: true) }.presentationDetents([.medium, .large]) }
        }
        .botBao($bao)
    }

    // Đầu màn riêng: nút quay lại hỏi trước khi bỏ thay đổi chưa lưu.
    private var dauMan: some View {
        HStack(spacing: 6) {
            Button { if doi { hoiRoi = true } else { dismiss() } } label: {
                Image(systemName: "chevron.left").coChu(20, .semibold).foregroundStyle(Palette.ink)
                    .frame(width: 44, height: 44).contentShape(.rect)
            }
            .buttonStyle(.bam).accessibilityLabel("Quay lại").padding(.leading, -12)
            Text("Cài đặt bot").coChu(22, .bold).foregroundStyle(Palette.ink).chuTrenNen().accessibilityAddTraits(.isHeader)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func noiDung(_ b: BotMot, ds: BotDanhSach, c: BotCaiDat) -> some View {
        List {
            Group {
                dauMan
                theXanh(b, ds: ds, c: c)
                if !chu {
                    Text("Chỉ chủ hệ thống đổi được cài đặt. Bạn đang xem.").coChu(13.5).foregroundStyle(Palette.muted).chuTrenNen()
                }
            }
            .listRowInsets(EdgeInsets(top: 6, leading: 0, bottom: 6, trailing: 0))
            .listRowBackground(Color.clear).listRowSeparator(.hidden)

            mucSection(b, ds: ds, c: c)
            gioSection(b, ds: ds, c: c)
            nguoiSection(b, ds: ds)
            kieuSection(c)

            Section {
                HStack(alignment: .top, spacing: 12) {
                    Ico("bubble.left.and.bubble.right", kieu: .haiMau, size: 22).padding(.top, 1)
                    Text(BotGio.tomTat(BotMot.voi(b, c), ten: c.ten, lich: ds.lich, soNguoi: ds.soNguoi(b.id)))
                        .coChu(15.5).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                }
                .padding(.vertical, 6)
                .listRowBackground(Palette.mtSurfaceCard)
            }

            Section {
                if b.lanGui.isEmpty {
                    Text("Chưa gửi lần nào").coChu(15).foregroundStyle(Palette.muted).listRowBackground(Palette.mtSurfaceCard)
                } else {
                    ForEach(Array(b.lanGui.prefix(10).enumerated()), id: \.offset) { _, l in
                        BotDongLan(lan: l).listRowBackground(Palette.mtSurfaceCard)
                    }
                }
            } header: { Text("Đã gửi gần đây").coChu(14, .semibold).foregroundStyle(Palette.muted).chuTrenNen().textCase(nil) }

            Color.clear.frame(height: doi ? 96 : 8).listRowBackground(Color.clear).listRowSeparator(.hidden)
        }
        .listStyle(.insetGrouped)
        .contentMargins(.horizontal, MT.gutter, for: .scrollContent)
        .scrollContentBackground(.hidden)
        .environment(\.editMode, .constant(chu ? .active : .inactive))
        .tint(Palette.mtBrandPrimary)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if doi && chu { thanhLuu.transition(.move(edge: .bottom).combined(with: .opacity)) }
        }
        .animation(.spring(duration: 0.35, bounce: 0.15), value: doi)
    }

    private func theXanh(_ b: BotMot, ds: BotDanhSach, c: BotCaiDat) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 16) {
                Button { if chu { doiHinh = true } } label: {
                    BotOTrang(icon: BotHinh.hinh(icon: c.icon, bot: b.id), bao: BotHinh.bao(c.mau))
                        .overlay(alignment: .bottomTrailing) {
                            if chu {
                                Ico("pencil", kieu: .net).coChu(14, .bold).foregroundStyle(.white)
                                    .frame(width: 32, height: 32).background(Palette.mtBrandPrimary, in: .circle)
                                    .overlay { Circle().strokeBorder(.white, lineWidth: 2.5) }
                                    .offset(x: 8, y: 8)
                            }
                        }
                }
                .buttonStyle(.bam).disabled(!chu)
                .accessibilityLabel(chu ? "Đổi tên và hình của bot" : "Hình của bot")
                VStack(alignment: .leading, spacing: 8) {
                    Text(c.ten).coChu(22, .bold).foregroundStyle(.white).lineLimit(2).minimumScaleFactor(0.8)
                    HStack(spacing: 6) {
                        Circle().fill(c.bat ? Palette.accent : .white.opacity(0.5)).frame(width: 7, height: 7)
                        Text(BotGio.moTa(BotMot.voi(b, c), lich: ds.lich)).coChu(13.5, .semibold).foregroundStyle(.white).lineLimit(1)
                    }
                    .padding(.horizontal, 10).padding(.vertical, 6)
                    .background(.white.opacity(0.16), in: .capsule)
                }
                Spacer(minLength: 0)
            }
            .padding(.bottom, 6)
            TheXanhChan(items: [
                TheXanhO(icon: "eye", text: "Xem thử", action: { xemThu = true }),
                TheXanhO(icon: "paperplane.fill", text: "Gửi cho tôi", action: { guiChoToi(b, c) }, label: "Gửi thử bản đang chỉnh cho riêng tôi"),
            ])
        }
        .theXanh(bong: false)
    }

    @ViewBuilder private func mucSection(_ b: BotMot, ds: BotDanhSach, c: BotCaiDat) -> some View {
        let dm = ds.muc(b.id)
        Section {
            ForEach(c.phan) { p in
                let m = dm.first { $0.id == p.id }
                Toggle(isOn: Binding(get: { p.bat }, set: { batMuc(p.id, $0) })) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(m?.ten ?? p.id).coChu(16, .semibold).foregroundStyle(Palette.ink)
                        if let mt = m?.moTa, !mt.isEmpty { Text(mt).coChu(13.5).foregroundStyle(Palette.muted) }
                    }
                    .padding(.vertical, 4)
                }
                .disabled(!chu)
                .listRowBackground(Palette.mtSurfaceCard)
            }
            .onMove { from, to in
                guard chu else { return }
                var n = nhap ?? c
                n.phan.move(fromOffsets: from, toOffset: to)
                nhap = n
            }
        } header: {
            HStack {
                Text("Báo cáo những gì").coChu(14, .semibold).foregroundStyle(Palette.muted).chuTrenNen()
                Spacer()
                Text("\(c.phan.filter(\.bat).count) trên \(c.phan.count)").coChu(14, .semibold).foregroundStyle(Palette.muted).chuTrenNen()
            }
            .textCase(nil)
        } footer: {
            if chu { Text("Giữ và kéo ≡ để đổi thứ tự trong thẻ.").coChu(12.5).foregroundStyle(Palette.muted).chuTrenNen() }
        }
    }

    @ViewBuilder private func gioSection(_ b: BotMot, ds: BotDanhSach, c: BotCaiDat) -> some View {
        Section {
            VStack(alignment: .leading, spacing: 12) {
                if b.gio.isEmpty {
                    Text(BotGio.moTa(BotMot.voi(b, c), lich: ds.lich)).coChu(15).foregroundStyle(Palette.ink)
                    Text("Giờ của bot này theo lịch trên web.").coChu(13).foregroundStyle(Palette.muted)
                } else {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 62), spacing: 8)], spacing: 8) {
                        ForEach(b.gio, id: \.self) { g in
                            vien(BotGio.gon(g), chon: c.gio?.contains(g) ?? true) { chonGio(g, khung: b.gio) }
                                .accessibilityLabel("Gửi lúc \(BotGio.gon(g))")
                        }
                    }
                }
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 7), spacing: 8) {
                    ForEach(BotGio.thuThuTu, id: \.self) { t in
                        vien(BotGio.thuTen[t], chon: c.thu.contains(t), tron: true) { chonThu(t) }
                    }
                }
            }
            .padding(.vertical, 6)
            .listRowBackground(Palette.mtSurfaceCard)
        } header: { Text("Gửi lúc nào").coChu(14, .semibold).foregroundStyle(Palette.muted).chuTrenNen().textCase(nil) }
    }

    private func vien(_ t: String, chon: Bool, tron: Bool = false, _ act: @escaping () -> Void) -> some View {
        Button(action: act) {
            Text(t).coChu(15, .bold).foregroundStyle(chon ? .white : Palette.chuPhu)
                .lineLimit(1).minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity, minHeight: 46)
                .background(chon ? Palette.mtBrandPrimary : Palette.oHinh, in: .capsule)
                .contentShape(.capsule)
        }
        .buttonStyle(.bam)
        .disabled(!chu)
        .accessibilityAddTraits(chon ? .isSelected : [])
    }

    @ViewBuilder private func nguoiSection(_ b: BotMot, ds: BotDanhSach) -> some View {
        let nhan = ds.nguoiNhan(b.id)
        Section {
            ForEach(nhan) { p in
                HStack(spacing: 12) {
                    botAvatar(p.ten)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(p.ten).coChu(16, .semibold).foregroundStyle(Palette.ink).lineLimit(1)
                        if let ly = p.viSaoChuaNhan {
                            Text(ly).coChu(13.5, .medium).foregroundStyle(Palette.warn)
                        } else if let phu = p.phu, !phu.isEmpty {
                            Text(phu).coChu(13.5).foregroundStyle(Palette.muted).lineLimit(1)
                        }
                    }
                    Spacer(minLength: 4)
                    if chu {
                        Button { boNguoi = p } label: {
                            Ico("xmark.circle", kieu: .net).coChu(20).foregroundStyle(Palette.muted)
                                .frame(width: 44, height: 44).contentShape(.rect)
                        }
                        .buttonStyle(.bam).accessibilityLabel("Bỏ \(p.ten)")
                    }
                }
                .padding(.vertical, 2)
                .listRowBackground(Palette.mtSurfaceCard)
            }
            if nhan.isEmpty {
                Text("Chưa ai nhận bot này").coChu(15, .semibold).foregroundStyle(Palette.warn)
                    .listRowBackground(Palette.mtSurfaceCard)
            }
        } header: {
            HStack {
                Text("Gửi cho ai").coChu(14, .semibold).foregroundStyle(Palette.muted).chuTrenNen()
                Spacer()
                if chu {
                    Button { themNguoi = true } label: { Text("Thêm người").coChu(14.5, .bold).foregroundStyle(Palette.mtBrandPrimary).chuTrenNen() }
                }
            }
            .textCase(nil)
        } footer: {
            Text("Thêm, bỏ người có hiệu lực ngay, không cần bấm Lưu.").coChu(12.5).foregroundStyle(Palette.muted).chuTrenNen()
        }
    }

    @ViewBuilder private func kieuSection(_ c: BotCaiDat) -> some View {
        Section {
            MTSegmentedControl(selection: Binding(get: { c.kieu == "anh" ? "anh" : "the" }, set: { k in
                guard chu else { return }
                var n = nhap ?? c
                n.kieu = k
                nhap = n
            }), options: [("the", "Thẻ bấm được"), ("anh", "Ảnh")])
            .disabled(!chu)
            .listRowInsets(EdgeInsets())
            .listRowBackground(Color.clear)
        } header: { Text("Gửi kiểu gì").coChu(14, .semibold).foregroundStyle(Palette.muted).chuTrenNen().textCase(nil) }
    }

    private var thanhLuu: some View {
        VStack(spacing: 8) {
            if let loiLuu {
                Text(loiLuu).coChu(13.5, .medium).foregroundStyle(Palette.baoA).multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
            }
            HStack(spacing: 10) {
                Button("Bỏ") { withAnimation { nhap = nil; loiLuu = nil } }
                    .buttonStyle(NutPhuStyle()).frame(maxWidth: 130)
                    .disabled(dangLuu)
                Button { Task { _ = await luu() } } label: {
                    HStack(spacing: 8) {
                        if dangLuu { ProgressView().tint(.white) }
                        Text(dangLuu ? "Đang lưu" : "Lưu")
                    }
                }
                .buttonStyle(NutChinhStyle())
                .disabled(dangLuu)
            }
        }
        .padding(.horizontal, MT.gutter).padding(.top, 12).padding(.bottom, trongPhieu ? 8 : 22)
        .background(Palette.card)  // Bản 26: nền đặc, hoạ tiết nền trang không xuyên qua thanh Lưu
        .overlay(alignment: .top) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }
    }

    // MARK: Sửa bản nháp

    private func sua(_ f: (inout BotCaiDat) -> Void) {
        guard chu, var n = nhap ?? goc else { return }
        f(&n)
        nhap = n
        loiLuu = nil
    }

    private func batMuc(_ pid: String, _ bat: Bool) {
        guard let c = nhap ?? goc else { return }
        if !bat && c.phan.filter(\.bat).count <= 1 { bao = "Giữ ít nhất một mục"; return }
        sua { n in if let i = n.phan.firstIndex(where: { $0.id == pid }) { n.phan[i].bat = bat } }
    }

    private func chonGio(_ g: String, khung: [String]) {
        guard let c = nhap ?? goc else { return }
        var chon = c.gio ?? khung
        if chon.contains(g) {
            if chon.count <= 1 { bao = "Giữ ít nhất một giờ"; return }
            chon.removeAll { $0 == g }
        } else {
            chon.append(g)
        }
        chon.sort()
        // Chọn đủ mọi giờ của khung: gửi gio null như web.
        sua { $0.gio = Set(chon) == Set(khung) ? nil : chon }
    }

    private func chonThu(_ t: Int) {
        guard let c = nhap ?? goc else { return }
        if c.thu.contains(t) {
            if c.thu.count <= 1 { bao = "Giữ ít nhất một ngày"; return }
            sua { $0.thu.removeAll { $0 == t } }
        } else {
            sua { $0.thu.append(t); $0.thu.sort() }
        }
    }

    private func luu() async -> Bool {
        guard let n = nhap else { return true }
        dangLuu = true
        defer { dangLuu = false }
        do {
            try await bots.luu(id, n)
            nhap = nil
            loiLuu = nil
            bao = "Đã lưu \(n.ten)"
            return true
        } catch {
            // Giữ nguyên phần đang chỉnh, hiện nguyên câu lỗi của máy chủ.
            loiLuu = (error as? API.APIError)?.message ?? error.localizedDescription
            return false
        }
    }

    private func guiChoToi(_ b: BotMot, _ c: BotCaiDat) {
        Task {
            do {
                try await bots.thu(b.id, c)
                bao = "Đã gửi thử vào phòng \(c.ten) của bạn"
            } catch {
                bao = (error as? API.APIError)?.message ?? "Chưa gửi thử được"
            }
        }
    }

    private func datNguoi(_ p: BotNguoi, nhan: Bool) {
        Task {
            do {
                try await bots.datNguoi(bot: id, nguoi: p.id, nhan: nhan)
                bao = nhan ? "Đã thêm \(p.ten)" : "Đã bỏ \(p.ten)"
            } catch {
                bao = (error as? API.APIError)?.message ?? "Chưa đổi được người nhận"
            }
        }
    }
}

extension BotMot {
    /// Bản sao với cài đặt đang chỉnh (để tính giờ kế tiếp, câu tóm tắt trước khi lưu).
    static func voi(_ b: BotMot, _ c: BotCaiDat) -> BotMot { var x = b; x.caiDat = c; return x }
}

/// Một lượt đã gửi: giờ, số người nhận, số lỗi.
private struct BotDongLan: View {
    let lan: BotLan
    var body: some View {
        let d = GioSo.ngay(lan.at)
        HStack(spacing: 12) {
            Ico("clock.fill", kieu: .haiMau, size: 20)
            VStack(alignment: .leading, spacing: 2) {
                Text(d.map { "\(Fmt.hm($0)) \(VNDate.string($0) == VNDate.string(.now) ? "hôm nay" : Fmt.dm(VNDate.string($0)))" } ?? lan.at)
                    .coChu(15.5, .semibold).foregroundStyle(Palette.ink)
                Text("\(lan.nguoi ?? 0) người nhận · \(lan.kieu == "anh" ? "ảnh" : lan.kieu == "chu" ? "tin chữ" : "thẻ")").coChu(13.5).foregroundStyle(Palette.muted)
            }
            Spacer()
            if let loi = lan.loi, loi > 0 {
                Text("\(loi) chưa tới").coChu(13.5, .semibold).foregroundStyle(Palette.warn)
            }
        }
        .padding(.vertical, 3)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Đổi tên, hình (mau/bot-doi-hinh)

struct BotDoiHinhSheet: View {
    @State var ten: String
    @State var icon: String
    let bao: Bool
    let hinh: [BotHinhMuc]
    let botId: String
    var onLuu: (String, String) -> Void
    @Environment(\.dismiss) private var dismiss

    init(ten: String, icon: String, bao: Bool, hinh: [BotHinhMuc], botId: String, onLuu: @escaping (String, String) -> Void) {
        _ten = State(initialValue: ten)
        _icon = State(initialValue: icon)
        self.bao = bao
        self.hinh = hinh
        self.botId = botId
        self.onLuu = onLuu
    }

    private var tenGon: String { ten.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                OHinh(BotHinh.hinh(icon: icon, bot: botId), size: 110, bao: bao)
                    .frame(maxWidth: .infinity).padding(.top, 22)
                TextField("Tên bot", text: $ten)
                    .coChu(18, .semibold)
                    .padding(.horizontal, 18).frame(minHeight: 56)
                    .background(Palette.mtSurfaceCard, in: .rect(cornerRadius: 18, style: .continuous))
                    .overlay { RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(Palette.vien, lineWidth: 1) }
                    .submitLabel(.done)
                Text("Hình").coChu(14, .semibold).foregroundStyle(Palette.muted)
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: 5), spacing: 12) {
                    ForEach(hinh) { h in
                        Button { icon = h.id } label: {
                            OHinh(BotHinh.ten(h.id) ?? "square", size: 58, bao: bao)
                                .padding(4)
                                .overlay {
                                    RoundedRectangle(cornerRadius: 22, style: .continuous)
                                        .strokeBorder(icon == h.id ? Palette.mtBrandPrimary : .clear, lineWidth: 2.5)
                                }
                        }
                        .buttonStyle(.bam)
                        .accessibilityLabel(h.ten)
                        .accessibilityAddTraits(icon == h.id ? .isSelected : [])
                    }
                }
                Text("Màu của bot đặt trên web.").coChu(12.5).foregroundStyle(Palette.muted)
            }
            .padding(.horizontal, 20)
        }
        .safeAreaInset(edge: .bottom) {
            Button("Xong") { onLuu(tenGon, icon); dismiss() }
                .buttonStyle(NutChinhStyle())
                .disabled(tenGon.isEmpty)
                .padding(.horizontal, 20).padding(.bottom, 8)
        }
        .background(Palette.phieu).environment(\.trongThe, true)  // phiếu nền trơn: chữ không cần quầng
    }
}

// MARK: - Xem thử (mau/bot-xem-thu)

struct BotXemThuSheet: View {
    let bot: BotMot
    let caiDat: BotCaiDat
    @State private var bots = BotStore.shared
    @State private var xem: BotXem?
    @State private var loi: String?
    @State private var bao: String?

    private var danhMuc: [String] { bots.ds?.muc(bot.id).map(\.id) ?? caiDat.phan.map(\.id) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text("Tin sẽ gửi").coChu(24, .bold).foregroundStyle(Palette.ink).padding(.top, 22)
                Text(phu).coChu(14.5).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true)
                if let xem {
                    if let t = xem.the {
                        BaoCaoCardView(card: BotThe.zbs(ten: caiDat.ten, the: BotLoc.the(t, bat: caiDat.phanBat, danhMuc: danhMuc)),
                                       report: BotLoc.the(t, bat: caiDat.phanBat, danhMuc: danhMuc), messageId: "xem-\(bot.id)",
                                       timeText: GioSo.ngay(xem.luc).map { Fmt.hm($0) }, onOpen: { _, _ in })
                            .allowsHitTesting(false)
                    } else {
                        let tin = BotLoc.tin(xem.tin, bat: caiDat.phanBat)
                        if tin.isEmpty {
                            TrangRong("Chưa có tin để xem", icon: "bubble.left.and.bubble.right", mota: "Bot này chưa có lượt nào trong hôm nay.", gon: true)
                        }
                        ForEach(Array(tin.enumerated()), id: \.offset) { _, t in
                            Text(t.tin).coChu(15.5).foregroundStyle(Palette.ink)
                                .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                                .background(Palette.mtSurfaceCard, in: .rect(cornerRadius: 18, style: .continuous))
                        }
                    }
                } else if let loi {
                    StateView(error: loi) { await tai() }
                } else {
                    Skeleton(height: 220)
                    Skeleton(height: 120)
                }
            }
            .padding(.horizontal, 18)
        }
        .safeAreaInset(edge: .bottom) {
            NutChay(title: "Gửi thử cho tôi", icon: "paperplane.fill") {
                do {
                    try await bots.thu(bot.id, caiDat)
                    bao = "Đã gửi thử vào phòng \(caiDat.ten) của bạn"
                    return true
                } catch {
                    bao = (error as? API.APIError)?.message ?? "Chưa gửi thử được"
                    return false
                }
            }
            .padding(.horizontal, 18).padding(.bottom, 8)
        }
        .background(Palette.phieu).environment(\.trongThe, true)  // phiếu nền trơn: chữ không cần quầng
        .task { await tai() }
        .botBao($bao)
    }

    private var phu: String {
        let gio = GioSo.ngay(xem?.luc).map { " lúc \(Fmt.hm($0))" } ?? ""
        return "Thẻ của lượt gần nhất\(gio), chỉ gồm các mục đang chọn. Gửi thử chỉ tới riêng bạn."
    }

    private func tai() async {
        loi = nil
        do { xem = try await bots.xem(bot.id) } catch { loi = (error as? API.APIError)?.message ?? LoadError.text(error) ?? "Chưa tải được" }
    }
}

/// Thẻ báo cáo dựng từ dữ liệu bot để vẽ bằng BaoCaoCardView.
enum BotThe {
    static func zbs(ten: String, the: BaoCao) -> ZbsCardData {
        var z = ZbsCardData(senderTag: ten, title: the.tieuDe, intro: the.phu ?? "", rows: [], primaryTitle: "", primaryAction: "")
        z.baoCao = the
        return z
    }
}

// MARK: - Thêm người nhận

private struct BotThemNguoiSheet: View {
    let bot: String
    let ds: BotDanhSach
    var onChon: (BotNguoi) -> Void
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            let chua = ds.nguoi.filter { !$0.bots.contains(bot) }
            List {
                if chua.isEmpty {
                    Text("Mọi người trong danh sách đã nhận bot này.").coChu(15).foregroundStyle(Palette.muted)
                }
                ForEach(chua) { p in
                    Button { onChon(p); dismiss() } label: {
                        HStack(spacing: 12) {
                            botAvatar(p.ten)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(p.ten).coChu(16, .semibold).foregroundStyle(Palette.ink)
                                Text(p.viSaoChuaNhan ?? (p.phu?.isEmpty == false ? p.phu! : (p.qua == "zalo" ? "nhận qua Zalo" : "nhận qua app")))
                                    .coChu(13.5).foregroundStyle(p.viSaoChuaNhan == nil ? Palette.muted : Palette.warn)
                            }
                            Spacer()
                            Ico("plus.circle.fill").coChu(22).foregroundStyle(Palette.mtBrandPrimary)
                        }
                    }
                    .buttonStyle(.dongBam)
                }
            }
            .navigationTitle("Thêm người nhận").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Đóng") { dismiss() } } }
        }
    }
}

// MARK: - C3. Phím hỏi số trong phòng bot (mau/phong)

/// Một phím hỏi số: "Số bây giờ" (phan nil) hoặc một mục của bot.
struct BotPhim: Identifiable, Hashable {
    let phan: String?
    let ten: String
    var id: String { phan ?? "_tat-ca" }
    var icon: String {
        guard let p = phan else { return "clock.fill" }
        if p.contains("pos") || p.contains("du-an") { return "storefront" }
        if p.contains("team") || p.contains("nguoi") { return "person.2.fill" }
        if p.contains("chu-y") { return "exclamationmark.triangle.fill" }
        if p.contains("hang") { return "truck.box.fill" }
        if p.contains("chot") { return "chart.bar.fill" }
        return "banknote.fill"
    }
}

struct BotPhimHoi: View {
    let room: ChatRoom
    var onChon: (BotPhim) -> Void
    @State private var bots = BotStore.shared

    /// Phím của phòng: "Số bây giờ" và ba mục đầu đang bật. Chỉ bot báo cáo có khung giờ (5 bot), chưa bị máy chủ từ chối.
    static func phim(_ b: BotMot?, ds: BotDanhSach?, khong: Set<String>) -> [BotPhim] {
        guard let b, let ds, !b.gio.isEmpty, !khong.contains(b.id) else { return [] }
        let muc = b.caiDat.phan.filter(\.bat).prefix(3).map { BotPhim(phan: $0.id, ten: ds.tenMuc(b.id, $0.id)) }
        return [BotPhim(phan: nil, ten: "Số bây giờ")] + muc
    }

    var body: some View {
        let ds = BotPhimHoi.phim(bots.bot(room.bot), ds: bots.ds, khong: bots.khongHoiSo)
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
            ForEach(ds) { p in
                Button { onChon(p) } label: {
                    HStack(spacing: 9) {
                        Ico(p.icon, kieu: .haiMau, size: 21)
                        Text(p.ten).lineLimit(1).minimumScaleFactor(0.75)
                        Spacer(minLength: 0)
                    }
                }
                .buttonStyle(PhimHoiStyle())
                .accessibilityLabel(p.phan == nil ? "Hỏi số bây giờ" : "Hỏi số \(p.ten)")
            }
        }
        .padding(.horizontal, 14).padding(.top, 10).padding(.bottom, 6)
        .background(Palette.mtSurfaceCard)
        .overlay(alignment: .top) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }
    }
}

/// Phiếu số tới lúc bấm. Hỏi số không tạo tin; chỉ "Chuyển tiếp" mới đặt thẻ vào phòng bot (POST /bot/so) rồi mở bảng chuyển tiếp.
struct BotSoSheet: View {
    let roomId: String
    let botId: String
    let phim: BotPhim
    var onOpen: (String, String) -> Void
    @State private var bots = BotStore.shared
    @State private var store = ChatStore.shared
    @State private var so: BotSo?
    @State private var loi: String?
    @State private var dong = false
    @State private var chuyen: ChatMessage?
    @State private var bao: String?
    @Environment(\.dismiss) private var dismiss

    private var bot: BotMot? { bots.bot(botId) }

    private var the: BaoCao? {
        guard let t = so?.the else { return nil }
        let dm = bots.ds?.muc(botId).map(\.id) ?? []
        let bat = bot?.caiDat.phanBat ?? dm
        return phim.phan.map { BotLoc.motMuc(t, $0) } ?? BotLoc.the(t, bat: bat, danhMuc: dm)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 12) {
                    if let b = bot { OHinh(BotHinh.hinh(icon: b.caiDat.icon, bot: b.id), size: 44, bao: BotHinh.bao(b.caiDat.mau)) }
                    VStack(alignment: .leading, spacing: 2) {
                        Text(phim.ten).coChu(20, .bold).foregroundStyle(Palette.ink)
                        Text(dong ? "Máy chủ đang tính số, lần đầu có thể mất vài chục giây"
                             : GioSo.ngay(so?.luc).map { "Số tới \(Fmt.hm($0)) hôm nay · chưa gửi vào phòng" } ?? " ")
                            .coChu(13.5).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true)
                    }
                }
                .padding(.top, 22)
                if let the, !the.shownMuc.isEmpty {
                    BaoCaoCardView(card: BotThe.zbs(ten: bot?.caiDat.ten ?? "", the: the), report: the, messageId: "so-\(botId)",
                                   timeText: GioSo.ngay(so?.luc).map { Fmt.hm($0) },
                                   onOpen: { den, title in dismiss(); DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { onOpen(den, title) } })
                } else if so != nil {
                    TrangRong("Chưa có số cho mục này", icon: "chart.bar", mota: "Máy chủ chưa trả mục \(phim.ten) lúc này.", gon: true)
                } else if let loi {
                    StateView(error: loi) { await tai() }
                } else {
                    // Khung xương giữ đúng dáng thẻ: tiêu đề, ô số lớn, hai ô nhỏ, các dòng.
                    VStack(alignment: .leading, spacing: 10) {
                        Skeleton(height: 44)
                        Skeleton(height: 120)
                        HStack(spacing: 10) { Skeleton(height: 96); Skeleton(height: 96) }
                        Skeleton(height: 150)
                    }
                    .accessibilityLabel("Đang tính số")
                }
            }
            .padding(.horizontal, 18)
        }
        .safeAreaInset(edge: .bottom) {
            if the != nil {
                NutChay(title: "Chuyển tiếp", icon: "arrowshape.turn.up.right.fill") { await chuyenTiep() }
                    .padding(.horizontal, 18).padding(.bottom, 8)
            }
        }
        .background(Palette.phieu).environment(\.trongThe, true)  // phiếu nền trơn: chữ không cần quầng
        .task { await tai() }
        .sheet(item: $chuyen) { m in
            if case .zbs(let z)? = m.card, let r = z.baoCao {
                BaoCaoForwardSheet(roomId: roomId, message: m, report: r) { msg in
                    if let msg { bao = msg }
                }
                .presentationDragIndicator(.visible)
            }
        }
        .botBao($bao)
    }

    private func tai() async {
        loi = nil
        dong = true
        defer { dong = false }
        do {
            so = try await bots.so(botId)
        } catch let e as API.APIError where e.status == 403 || e.status == 404 {
            // Máy chủ không cho hỏi số bot này: phòng ẩn hàng phím (BotStore.khongHoiSo), phiếu đóng.
            loi = e.message
            try? await Task.sleep(for: .milliseconds(1200))
            dismiss()
        } catch {
            loi = (error as? API.APIError)?.message ?? LoadError.text(error) ?? "Chưa hỏi được số"
        }
    }

    /// Đặt thẻ vào phòng bot của chính người bấm, rồi mở bảng chuyển tiếp với tin đó.
    private func chuyenTiep() async -> Bool {
        guard let the else { return false }
        do {
            let r = try await bots.guiSo(botId)
            var z = BotThe.zbs(ten: bot?.caiDat.ten ?? "", the: the)
            z.timeText = GioSo.ngay(so?.luc).map { Fmt.hm($0) }
            let m = ChatMessage(id: r.msgId, senderId: "bot-\(botId)", text: "", at: .now, replyTo: nil, attachment: nil, card: .zbs(z), isBot: true)
            store.chenTinBot(r.roomId.isEmpty ? roomId : r.roomId, m)
            chuyen = m
            return true
        } catch {
            bao = (error as? API.APIError)?.message ?? "Chưa chuyển tiếp được, thử lại sau"
            return false
        }
    }
}

extension ChatStore {
    /// Thẻ số máy chủ vừa đặt vào phòng bot (POST /bot/so): thêm vào phòng nếu chưa có, để chuyển tiếp ngay.
    func chenTinBot(_ roomId: String, _ m: ChatMessage) {
        guard let i = index(roomId), !rooms[i].messages.contains(where: { $0.id == m.id }) else { return }
        rooms[i].messages.append(m)
    }
}

// MARK: - C4. Tuỳ chọn của phòng bot (mau/tuy-chon-1, tuy-chon-2)

struct BotTuyChonView: View {
    let roomId: String
    var onStartSearch: (() -> Void)?
    @State private var store = ChatStore.shared
    @State private var bots = BotStore.shared
    @State private var hoiXoa = false
    @State private var hoiTatBao = false
    @State private var hinhNen = false
    @State private var bao: String?
    @Environment(\.dismiss) private var dismiss

    private var room: ChatRoom? { store.rooms.first { $0.id == roomId } }

    var body: some View {
        ScrollView {
            if let room {
                let b = bots.bot(room.bot)
                VStack(alignment: .leading, spacing: MT.cardGap) {
                    theXanh(room, b)
                    nutNhanh(room)
                    if let b, let ds = bots.ds { tomTat(b, ds: ds) }
                    kho(room)
                    caNhan(room)
                    Button { hoiXoa = true } label: {
                        Label("Xoá lịch sử trên máy này", so: "trash")
                    }
                    .buttonStyle(NutXoaStyle())
                }
                .padding(MT.gutter)
            }
        }
        .background(Palette.bg)
        .navigationTitle("Tuỳ chọn")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .confirmationAction) { Button("Xong") { dismiss() }.fontWeight(.semibold) }
        }
        .task { await bots.tai() }
        .confirmationDialog("Xoá lịch sử trên máy này?", isPresented: $hoiXoa, titleVisibility: .visible) {
            Button("Xoá lịch sử", role: .destructive) {
                store.clearLocalHistory(roomId)
                bao = "Đã xoá lịch sử trên máy này"
            }
            Button("Huỷ", role: .cancel) {}
        } message: { Text("Chỉ xoá trên máy này. Bot vẫn gửi lượt sau như thường.") }
        .confirmationDialog("Tắt thông báo bot này", isPresented: $hoiTatBao, titleVisibility: .visible) {
            ForEach(["Trong 1 giờ", "Trong 4 giờ", "Cho đến 8:00 sáng", "Cho đến khi mở lại"], id: \.self) { opt in
                Button(opt) { store.muteWithLabel(roomId, label: opt) }
            }
            Button("Huỷ", role: .cancel) {}
        }
        .sheet(isPresented: $hinhNen) { ZaloWallpaperPickerSheet(roomId: roomId) }
        .botBao($bao)
    }

    private func theXanh(_ room: ChatRoom, _ b: BotMot?) -> some View {
        let coCaiDat = b != nil
        return VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 16) {
                BotOTrang(icon: bots.hinh(room), bao: bots.bao(room), size: 84)
                VStack(alignment: .leading, spacing: 4) {
                    Text(b?.caiDat.ten ?? room.name).coChu(22, .bold).foregroundStyle(.white).lineLimit(2).minimumScaleFactor(0.8)
                    Text(b.map { BotGio.moTa($0, lich: bots.ds?.lich) } ?? "Báo cáo tự động").coChu(14).foregroundStyle(.white.opacity(0.86))
                }
                Spacer(minLength: 0)
            }
            .padding(.bottom, coCaiDat ? 6 : 0)
            if let b {
                TheXanhChanLink(items: [
                    (icon: "gearshape.fill", text: "Cài đặt bot", dich: AnyView(BotCaiDatView(id: b.id, trongPhieu: true))),
                    (icon: "clock.arrow.circlepath", text: "Đã gửi", dich: AnyView(BotDaGuiView(bot: b))),
                ])
            }
        }
        .theXanh()
    }

    private func nutNhanh(_ room: ChatRoom) -> some View {
        HStack(alignment: .top, spacing: 0) {
            o("magnifyingglass", "Tìm tin", dang: false) { onStartSearch?() ?? dismiss() }
            o(room.pinnedRoom ? "pin.fill" : "pin", room.pinnedRoom ? "Bỏ ghim" : "Ghim", dang: room.pinnedRoom) { store.togglePinRoom(roomId) }
            o("paintbrush.fill", "Hình nền", dang: store.wallpaper(for: roomId) != .defaultMint) { hinhNen = true }
            o(room.muted ? "bell.slash.fill" : "bell.fill", room.muted ? "Bật báo" : "Tắt báo", dang: room.muted) {
                if room.muted { store.muteWithLabel(roomId, label: nil) } else { hoiTatBao = true }
            }
        }
        .padding(.vertical, 14)
        .cardSurface()
    }

    private func o(_ icon: String, _ t: String, dang: Bool, _ act: @escaping () -> Void) -> some View {
        Button(action: act) { OChucNang(title: t, icon: icon) }
            .buttonStyle(NutNhanhStyle())
            .accessibilityAddTraits(dang ? .isSelected : [])
    }

    private func tomTat(_ b: BotMot, ds: BotDanhSach) -> some View {
        let muc = b.caiDat.phan.filter(\.bat)
        let gio = BotGio.gioGui(b, lich: ds.lich)
        let nhan = ds.nguoiNhan(b.id)
        let so = ds.soNguoi(b.id), duoc = ds.soNhanDuoc(b.id)
        return VStack(spacing: 0) {
            NavigationLink { BotCaiDatView(id: b.id, trongPhieu: true) } label: {
                DongSo(icon: "checklist", title: "Báo cáo \(muc.count) mục", sub: muc.map { ds.tenMuc(b.id, $0.id) }.joined(separator: ", "), chevron: true)
            }.buttonStyle(.dongBam)
            Rectangle().fill(Palette.mtRowDivider).frame(height: 1).padding(.leading, 66)
            NavigationLink { BotCaiDatView(id: b.id, trongPhieu: true) } label: {
                DongSo(icon: "clock.fill", title: gio.isEmpty ? BotGio.moTa(b, lich: ds.lich) : gio.map(BotGio.gon).joined(separator: ", "),
                       sub: ds.trangThai(b).map(\.chu) ?? BotGio.keTiep(b, lich: ds.lich).map { "Kế tiếp \(BotGio.nhan($0))" }, chevron: true)
            }.buttonStyle(.dongBam)
            Rectangle().fill(Palette.mtRowDivider).frame(height: 1).padding(.leading, 66)
            NavigationLink { BotCaiDatView(id: b.id, trongPhieu: true) } label: {
                HStack(spacing: 0) {
                    DongSo(icon: "person.2.fill", title: duoc == 0 ? "Chưa ai nhận" : "Gửi cho \(so) người",
                           sub: so > duoc && duoc > 0 ? "\(so - duoc) người chưa nhận được" : nil, chevron: false)
                    HStack(spacing: -8) {
                        ForEach(nhan.prefix(3)) { p in botAvatar(p.ten, size: 32).overlay { Circle().strokeBorder(Palette.mtSurfaceCard, lineWidth: 2) } }
                    }
                    Image(systemName: "chevron.right").coChu(13, .semibold).foregroundStyle(Palette.muted).padding(.leading, 8)
                }
            }.buttonStyle(.dongBam)
            NavigationLink { BotCaiDatView(id: b.id, trongPhieu: true) } label: {
                Label("Cài đặt bot này", so: "slider.horizontal.3")
            }
            .buttonStyle(NutChinhStyle())
            .padding(.top, 10)
        }
        .padding(14)
        .cardSurface()
    }

    private func kho(_ room: ChatRoom) -> some View {
        let media = ChatMediaHelper.collect(from: room, hidden: store.hidden)
        let ghim = room.messages.filter { $0.pinned && !$0.recalled }.count
        let bang = room.messages.filter { m in
            guard !m.recalled else { return false }
            switch ChatRichCard.parse(m.text) { case .reminder?, .poll?: return true; default: return false }
        }.count
        return VStack(spacing: 0) {
            NavigationLink { ChatMediaVaultView(roomId: roomId) } label: { dongDem("photo.on.rectangle.angled", "Ảnh, file, link", media.totalCount) }.buttonStyle(.dongBam)
            Rectangle().fill(Palette.mtRowDivider).frame(height: 1).padding(.leading, 56)
            NavigationLink { ZaloPinnedMessagesScreen(roomId: roomId) } label: { dongDem("pin.fill", "Tin đã ghim", ghim) }.buttonStyle(.dongBam)
            Rectangle().fill(Palette.mtRowDivider).frame(height: 1).padding(.leading, 56)
            NavigationLink { ZaloGroupBoardScreen(roomId: roomId) } label: { dongDem("calendar.badge.clock", "Nhắc hẹn, bình chọn", bang) }.buttonStyle(.dongBam)
        }
        .cardSurface()
    }

    private func dongDem(_ icon: String, _ t: String, _ n: Int) -> some View {
        HStack(spacing: 14) {
            Ico(icon, kieu: .haiMau, size: 24).frame(width: 28)
            Text(t).coChu(16, .medium).foregroundStyle(Palette.ink)
            Spacer()
            Text("\(n)").coChu(15).foregroundStyle(Palette.muted).monospacedDigit()
            Image(systemName: "chevron.right").coChu(13, .semibold).foregroundStyle(Palette.muted)
        }
        .padding(.horizontal, 16)
        .contentShape(.rect)
    }

    private func caNhan(_ room: ChatRoom) -> some View {
        VStack(spacing: 0) {
            Menu {
                ForEach(ChatTag.allCases) { tag in
                    Button { store.setTag(tag, for: roomId) } label: {
                        Label(tag.title, so: store.tag(for: roomId) == tag ? "checkmark" : "bookmark.fill")
                    }
                }
                if store.tag(for: roomId) != nil {
                    Divider()
                    Button(role: .destructive) { store.setTag(nil, for: roomId) } label: { Label("Bỏ thẻ phân loại", so: "xmark.circle") }
                }
            } label: {
                HStack(spacing: 14) {
                    Ico("bookmark.fill", kieu: .haiMau, size: 24).frame(width: 28)
                    Text("Thẻ phân loại").coChu(16, .medium).foregroundStyle(Palette.ink)
                    Spacer()
                    if let tag = store.tag(for: roomId) {
                        Text(tag.title).coChu(13.5, .bold).foregroundStyle(tag.color)
                            .padding(.horizontal, 10).padding(.vertical, 4).background(tag.color.opacity(0.13), in: .capsule)
                    } else {
                        Text("Chưa gắn").coChu(15).foregroundStyle(Palette.muted)
                    }
                    Image(systemName: "chevron.right").coChu(13, .semibold).foregroundStyle(Palette.muted)
                }
                .padding(.horizontal, 16).frame(minHeight: 56).contentShape(.rect)
            }
            .buttonStyle(.dongBam)
            Rectangle().fill(Palette.mtRowDivider).frame(height: 1).padding(.leading, 56)
            Toggle(isOn: Binding(get: { store.hiddenRooms.contains(roomId) }, set: { an in
                if an { store.hideRoom(roomId) } else { store.hiddenRooms.remove(roomId) }
            })) {
                HStack(spacing: 14) {
                    Ico("eye.slash", kieu: .haiMau, size: 24).frame(width: 28)
                    Text("Ẩn khỏi danh sách").coChu(16, .medium).foregroundStyle(Palette.ink)
                }
            }
            .tint(Palette.mtBrandPrimary)
            .padding(.horizontal, 16).frame(minHeight: 56)
        }
        .cardSurface()
    }
}

/// Chân thẻ xanh có ô mở trang con (NavigationLink tới một màn, không qua Route).
private struct TheXanhChanLink: View {
    let items: [(icon: String, text: String, dich: AnyView)]
    var body: some View {
        HStack(spacing: 0) {
            ForEach(Array(items.enumerated()), id: \.offset) { i, o in
                if i > 0 { Rectangle().fill(.white.opacity(0.22)).frame(width: 1, height: 22) }
                NavigationLink { o.dich } label: {
                    HStack(spacing: 8) {
                        Ico(o.icon, kieu: .net).coChu(17)
                        Text(o.text).coChu(15, .semibold).lineLimit(1).minimumScaleFactor(0.75)
                    }
                    .foregroundStyle(.white).frame(maxWidth: .infinity, minHeight: 47).contentShape(.rect)
                }
                .buttonStyle(.bam)
            }
        }
        .frame(height: 47)
        .background(Color(hex: 0x042813).opacity(0.30))
        .padding(.horizontal, -17).padding(.bottom, -17)
    }
}

/// Các lượt bot đã gửi gần đây.
struct BotDaGuiView: View {
    let bot: BotMot
    var body: some View {
        List {
            if bot.lanGui.isEmpty {
                Text("Chưa gửi lần nào").coChu(15).foregroundStyle(Palette.muted).listRowBackground(Palette.mtSurfaceCard)
            }
            ForEach(Array(bot.lanGui.enumerated()), id: \.offset) { _, l in
                BotDongLan(lan: l).listRowBackground(Palette.mtSurfaceCard)
            }
        }
        .scrollContentBackground(.hidden)
        .background(Palette.bg)
        .navigationTitle("Đã gửi")
        .navigationBarTitleDisplayMode(.inline)
    }
}

/// Đầu màn của màn bot: trong luồng chính dùng childChrome; trong phiếu chỉ ẩn thanh điều hướng.
private struct DauManBot: ViewModifier {
    let trongPhieu: Bool
    func body(content: Content) -> some View {
        if trongPhieu {
            content.toolbar(.hidden, for: .navigationBar)
        } else {
            content.brandNav().childChrome()
        }
    }
}
