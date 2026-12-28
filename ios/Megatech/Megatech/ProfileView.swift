import SwiftUI
import PhotosUI
import UIKit

/// Ảnh đại diện cắt tròn dùng chung ở tab Thêm và Trang Cá nhân Pha 1 (E1 / E3.5).
struct ProfileAvatarCircle: View {
    @AppStorage("thp_cached_avatar_data_url") private var cachedDataUrl = ""
    let name: String
    var dataUrlOverride: String? = nil
    var size: CGFloat = 56

    private var activeImage: UIImage? {
        let raw = (dataUrlOverride?.isEmpty == false ? dataUrlOverride : nil) ?? (cachedDataUrl.isEmpty ? nil : cachedDataUrl)
        guard let raw, let comma = raw.firstIndex(of: ",") else { return nil }
        let b64 = String(raw[raw.index(after: comma)...])
        guard let data = Data(base64Encoded: b64) else { return nil }
        return UIImage(data: data)
    }

    var body: some View {
        if let img = activeImage {
            Image(uiImage: img)
                .resizable()
                .scaledToFill()
                .frame(width: size, height: size)
                .clipShape(Circle())
                .overlay { Circle().strokeBorder(Palette.mtCardBorder, lineWidth: 1.5) }
        } else {
            Avatar(name: name, size: size)
        }
    }
}

/// Trang Cá nhân Pha 1 (E1 + E2.2 + E3.5):
/// 1. Ảnh đại diện: chụp hoặc chọn ảnh, cắt tròn, lưu ngay.
/// 2. Tên kèm mã nhân viên ("Nguyễn A · NVxxx"): mặc định theo POS, không sửa.
/// 3. Hồ sơ công việc (chỉ xem): Bộ phận, Team, Vai trò, Mentor, Leader, POS đang làm.
/// 4. Liên hệ (SĐT & Email): phải xin duyệt; khi chưa duyệt giữ số/email cũ và hiện nhãn "Đang chờ duyệt".
/// 5. Bảo mật: công tắc "Yêu cầu Face ID khi mở app", đổi mật khẩu, đổi PIN 6 số.
struct ProfileView: View {
    @Environment(AuthModel.self) private var auth
    @AppStorage(AppLock.requireOnLaunchKey) private var requireFaceIDOnLaunch = true
    @State private var profile: API.MyProfilePhase1?
    @State private var loading = false
    @State private var error: String?
    @State private var notice: String?

    // Chọn / chụp / cắt tròn ảnh đại diện
    @State private var pickedPhoto: PhotosPickerItem?
    @State private var showCamera = false
    @State private var cropSourceImage: UIImage?
    @State private var savingAvatar = false

    // Xin duyệt đổi SĐT / Email & Bảo mật
    @State private var showContactRequestSheet = false
    @State private var showPinVerifyForContact = false
    @State private var showPinVerifyForToggle = false
    @State private var showPasswordSheet = false
    @State private var showPinSetupSheet = false
    @State private var togglingFaceID = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                ChildHeader(title: "Trang cá nhân", eye: false)

                if let notice {
                    HStack(spacing: 8) {
                        Ico("checkmark.circle.fill").foregroundStyle(Palette.good)
                        Text(notice).mtFont(.caption).fontWeight(.semibold).foregroundStyle(Palette.ink)
                        Spacer()
                    }
                    .padding(12)
                    .background(Palette.goodSoft, in: .rect(cornerRadius: 14))
                }

                if let error, profile == nil {
                    StateView(error: error) { await load() }
                } else if let error {
                    // Bản 26 F4: đã có hồ sơ mà thao tác (ảnh đại diện, yêu cầu đổi) hỏng thì vẫn báo bằng dải ngắn ở đầu trang.
                    HStack(spacing: 8) {
                        Ico("exclamationmark.triangle.fill").foregroundStyle(Palette.bad)
                        Text(error).mtFont(.caption).fontWeight(.semibold).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                        Spacer(minLength: 4)
                        Button { self.error = nil } label: { Image(systemName: "xmark").font(.caption.weight(.bold)).foregroundStyle(Palette.muted).frame(width: 44, height: 44) }
                            .accessibilityLabel("Ẩn thông báo lỗi")
                    }
                    .padding(.leading, 12)
                    .background(Palette.badSoft, in: .rect(cornerRadius: 14))
                    .accessibilityElement(children: .combine)
                }

                avatarAndImmutableNameCard

                if let p = profile {
                    workProfileCard(p)
                    contactApprovalCard(p)
                } else if loading {
                    Skeleton(height: 160)
                    Skeleton(height: 140)
                }

                securitySectionCard
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 28)
        }
        .navigationTitle("Trang cá nhân")
        .navigationBarTitleDisplayMode(.inline)
        .brandNav()
        .childChrome()
        .refreshable { await load() }
        .task { await load() }
        .onChange(of: pickedPhoto) { _, item in
            guard let item else { return }
            Task {
                if let data = try? await item.loadTransferable(type: Data.self),
                   let uiImage = UIImage(data: data) {
                    cropSourceImage = uiImage
                }
                pickedPhoto = nil
            }
        }
        .fullScreenCover(isPresented: $showCamera) {
            ProfileCameraPicker { img in
                cropSourceImage = img
            }
            .ignoresSafeArea()
        }
        .sheet(item: Binding(
            get: { cropSourceImage.map { CropBox(image: $0) } },
            set: { if $0 == nil { cropSourceImage = nil } }
        )) { box in
            CircularAvatarCropSheet(source: box.image) { dataUrl in
                cropSourceImage = nil
                Task { await uploadAvatar(dataUrl) }
            }
        }
        .sheet(isPresented: $showContactRequestSheet) {
            if let p = profile {
                ContactChangeRequestSheet(currentPhone: p.phone ?? "", currentEmail: p.email) { updated, msg in
                    profile = updated
                    notice = msg
                }
            }
        }
        .sheet(isPresented: $showPasswordSheet) {
            PasswordSheet { msg in
                notice = msg
                Task {
                    try? await Task.sleep(for: .seconds(1.2))
                    await auth.logout()
                }
            }
        }
        .sheet(isPresented: $showPinSetupSheet) {
            PinSetupSheet { msg in notice = msg }
        }
        .sheet(isPresented: $showPinVerifyForToggle) {
            PinVerifySheet(title: "Xác nhận tắt \(AppLock.biometryName)") {
                requireFaceIDOnLaunch = false
                notice = "Đã tắt yêu cầu \(AppLock.biometryName) khi mở app."
            }
        }
        .sheet(isPresented: $showPinVerifyForContact) {
            PinVerifySheet(title: "Xác nhận xin đổi SĐT / Email") {
                showContactRequestSheet = true
            }
        }
    }

    private struct CropBox: Identifiable {
        let id = UUID()
        let image: UIImage
    }

    // MARK: 1. Ảnh đại diện & Tên kèm mã NV không sửa

    private var avatarAndImmutableNameCard: some View {
        let displayName = profile?.displayName ?? auth.me?.displayName ?? "MEGATECH"
        let lockedName = profile?.immutableName ?? displayName
        return Panel {
            VStack(spacing: 12) {
                ZStack(alignment: .bottomTrailing) {
                    ProfileAvatarCircle(
                        name: displayName,
                        dataUrlOverride: profile?.avatarDataUrl,
                        size: 86
                    )
                    PhotosPicker(selection: $pickedPhoto, matching: .images) {
                        Ico("camera.fill")
                            .font(.system(size: 13, weight: .bold))
                            .foregroundStyle(.white)
                            .frame(width: 30, height: 30)
                            .background(Palette.accent, in: Circle())
                            .overlay { Circle().strokeBorder(Palette.card, lineWidth: 2) }
                    }
                    .buttonStyle(.bam)
                    .disabled(savingAvatar)
                }

                VStack(spacing: 4) {
                    HStack(spacing: 6) {
                        Text(lockedName)
                            .font(.system(size: 19, weight: .bold))
                            .foregroundStyle(Palette.ink)
                        Ico("lock.fill")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(Palette.muted)
                    }
                    Text("Tên mặc định trên POS kèm mã nhân viên · Không chỉnh sửa")
                        .mtFont(.caption)
                        .foregroundStyle(Palette.muted)
                        .multilineTextAlignment(.center)
                }

                HStack(spacing: 10) {
                    PhotosPicker(selection: $pickedPhoto, matching: .images) {
                        Label(savingAvatar ? "Đang lưu ảnh…" : "Chọn ảnh", so: "photo.on.rectangle")
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(Palette.accent)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .background(Color.brandSoft, in: .capsule)
                    }
                    .buttonStyle(.bam)
                    .disabled(savingAvatar)

                    if UIImagePickerController.isSourceTypeAvailable(.camera) {
                        Button {
                            showCamera = true
                        } label: {
                            Label("Chụp ảnh", so: "camera")
                                .font(.system(size: 13, weight: .semibold))
                                .foregroundStyle(Palette.ink)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .background(Palette.wash, in: .capsule)
                        }
                        .buttonStyle(.bam)
                        .disabled(savingAvatar)
                    }

                    if (profile?.avatarDataUrl ?? SessionStore.cachedAvatarDataUrl) != nil {
                        Button {
                            Task { await uploadAvatar(nil) }
                        } label: {
                            Ico("trash")
                                .font(.system(size: 13, weight: .semibold))
                                .foregroundStyle(Color.bad)
                                .padding(8)
                                .background(Palette.badSoft, in: Circle())
                        }
                        .buttonStyle(.bam)
                        .disabled(savingAvatar)
                        .accessibilityLabel("Xoá ảnh đại diện")
                    }
                }
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 4)
        }
    }

    // MARK: 2. Hồ sơ công việc (Chỉ xem)

    private func workProfileCard(_ p: API.MyProfilePhase1) -> some View {
        Panel {
            HStack {
                Text("Hồ sơ công việc").mtFont(.cardHeader).foregroundStyle(Palette.ink)
                Spacer()
                Tag(text: "Chỉ xem", tone: .gray)
            }
            VStack(spacing: 10) {
                readOnlyRow(icon: "number", label: "Mã nhân viên", value: p.employeeCode ?? "Chưa gắn mã NV")
                Divider()
                readOnlyRow(icon: "building.2", label: "Bộ phận", value: p.department)
                Divider()
                readOnlyRow(icon: "person.3", label: "Team", value: p.teamName ?? "Chưa phân team")
                Divider()
                readOnlyRow(icon: "person.badge.shield.checkmark", label: "Vai trò", value: p.roleLabel)
                Divider()
                readOnlyRow(icon: "person.crop.circle.badge.checkmark", label: "Mentor", value: p.mentorName ?? "—")
                Divider()
                readOnlyRow(icon: "star.circle", label: "Trưởng nhóm (Leader)", value: p.leaderName ?? "—")
                Divider()
                readOnlyRow(
                    icon: "storefront",
                    label: "POS đang làm",
                    value: p.posNames.isEmpty ? "Chưa phân POS" : p.posNames.joined(separator: ", ")
                )
            }
            .padding(.top, 4)
        }
    }

    // MARK: 3. Số điện thoại & Email (Phải xin duyệt)

    private func contactApprovalCard(_ p: API.MyProfilePhase1) -> some View {
        Panel {
            HStack {
                Text("Số điện thoại & Email").mtFont(.cardHeader).foregroundStyle(Palette.ink)
                Spacer()
                if p.pendingRequest != nil {
                    Tag(text: "Đang chờ duyệt", tone: .orange)
                } else {
                    Tag(text: "Cần duyệt khi đổi", tone: .blue)
                }
            }

            VStack(spacing: 10) {
                readOnlyRow(icon: "phone.fill", label: "Số điện thoại hiện tại", value: p.phone.map { Fmt.maskedPhone($0) } ?? "Chưa cập nhật")
                Divider()
                readOnlyRow(icon: "envelope.fill", label: "Email hiện tại", value: Fmt.maskedEmail(p.email))
            }
            .padding(.top, 4)

            if let req = p.pendingRequest {
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 6) {
                        Ico("clock.badge.exclamationmark")
                            .foregroundStyle(Color.warn)
                        Text("Yêu cầu thay đổi đang chờ Chủ hệ thống / HR duyệt")
                            .font(.system(size: 13, weight: .bold))
                            .foregroundStyle(Palette.ink)
                    }
                    if let newPhone = req.phone, !newPhone.isEmpty {
                        Text("• SĐT xin đổi: \(Fmt.maskedPhone(newPhone))")
                            .mtFont(.caption).foregroundStyle(Palette.ink)
                    }
                    if let newEmail = req.email, !newEmail.isEmpty {
                        Text("• Email xin đổi: \(Fmt.maskedEmail(newEmail)) (cần bấm mã xác nhận gửi tới email mới)")
                            .mtFont(.caption).foregroundStyle(Palette.ink)
                    }
                    Text("Gửi lúc \(Fmt.dateTime(req.requestedAt)) · Khi chưa duyệt hệ thống vẫn giữ thông tin cũ ở trên.")
                        .mtFont(.caption).foregroundStyle(Palette.muted)
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.warnSoft, in: .rect(cornerRadius: 14))
                .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(Color.warn.opacity(0.35), lineWidth: 1) }
            }

            Button {
                Task { await openContactRequestWithVerification() }
            } label: {
                HStack(spacing: 6) {
                    Ico("square.and.pencil")
                    Text(p.pendingRequest == nil ? "Gửi yêu cầu đổi SĐT / Email" : "Cập nhật yêu cầu đang chờ duyệt")
                }
                .font(.system(size: 14, weight: .bold))
                .foregroundStyle(Palette.accent)
                .frame(maxWidth: .infinity, minHeight: 42)
                .background(Color.brandSoft, in: .rect(cornerRadius: 14))
            }
            .buttonStyle(.bam)
            .padding(.top, 4)
        }
    }

    // MARK: 4. Bảo mật (E1 + E2.2 + E3.5)

    private var securitySectionCard: some View {
        Panel {
            Text("Bảo mật tài khoản & Thiết bị").mtFont(.cardHeader).foregroundStyle(Palette.ink)

            VStack(spacing: 12) {
                HStack(spacing: 12) {
                    OHinh("faceid", size: 36)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Yêu cầu \(AppLock.biometryName) khi mở app")
                            .mtFont(.body).fontWeight(.semibold).foregroundStyle(Palette.ink)
                        Text(requireFaceIDOnLaunch
                             ? "Đang BẬT · Hỏi khi mở app và khi quay lại từ nền"
                             : "Đang TẮT · Mở thẳng dưới 2 giây; thao tác nhạy cảm vẫn hỏi \(AppLock.biometryName)")
                            .mtFont(.caption).foregroundStyle(Palette.muted)
                    }
                    Spacer(minLength: 4)
                    Toggle("", isOn: Binding(
                        get: { requireFaceIDOnLaunch },
                        set: { next in
                            if next {
                                requireFaceIDOnLaunch = true
                                notice = "Đã bật yêu cầu \(AppLock.biometryName) khi mở app."
                            } else if !togglingFaceID {
                                Task { await confirmDisableFaceID() }
                            }
                        }
                    ))
                    .labelsHidden()
                    .tint(Palette.good)
                }

                Divider()

                Button {
                    showPasswordSheet = true
                } label: {
                    actionRow(icon: "key.fill", tint: Palette.ink, title: "Đổi mật khẩu đăng nhập", badge: nil)
                }
                .buttonStyle(.bam)

                Divider()

                Button {
                    showPinSetupSheet = true
                } label: {
                    actionRow(
                        icon: "number.square.fill",
                        tint: Palette.info,
                        title: AppPinStore.hasPin ? "Đổi mã PIN ứng dụng (6 số)" : "Thiết lập mã PIN ứng dụng (6 số)",
                        badge: AppPinStore.hasPin ? "Đã cài" : "Chưa cài"
                    )
                }
                .buttonStyle(.bam)

                Divider()

                NavigationLink(value: Route.page("security")) {
                    actionRow(icon: "lock.shield.fill", tint: Palette.good, title: "Xác thực 2 lớp & Phiên đăng nhập", badge: nil)
                }
                .buttonStyle(.bam)
            }
            .padding(.top, 4)
        }
    }

    private func readOnlyRow(icon: String, label: String, value: String) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Ico(icon)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(Palette.muted)
                .frame(width: 20, alignment: .center)
                .padding(.top, 2)
            Text(label)
                .mtFont(.caption)
                .foregroundStyle(Palette.muted)
            Spacer(minLength: 8)
            Text(value)
                .mtFont(.body)
                .fontWeight(.semibold)
                .foregroundStyle(Palette.ink)
                .multilineTextAlignment(.trailing)
        }
    }

    private func actionRow(icon: String, tint: Color, title: String, badge: String?) -> some View {
        HStack(spacing: 10) {
            OHinh(icon, size: 36)
            Text(title)
                .mtFont(.body)
                .foregroundStyle(Palette.ink)
            Spacer()
            if let badge {
                Tag(text: badge, tone: AppPinStore.hasPin ? .green : .gray)
            }
            Image(systemName: "chevron.right")
                .font(.caption.weight(.bold))
                .foregroundStyle(Palette.muted)
        }
        .contentShape(.rect)
    }

    // MARK: Actions

    @MainActor private func load() async {
        loading = true
        defer { loading = false }
        do {
            let p = try await API.myProfile()
            profile = p
            if let avatar = p.avatarDataUrl {
                SessionStore.cachedAvatarDataUrl = avatar
            }
            error = nil
        } catch {
            self.error = LoadError.text(error) ?? error.localizedDescription
        }
    }

    @MainActor private func uploadAvatar(_ dataUrl: String?) async {
        savingAvatar = true
        defer { savingAvatar = false }
        do {
            let res = try await API.saveAvatar(dataUrl: dataUrl)
            profile = res.profile
            SessionStore.cachedAvatarDataUrl = res.profile.avatarDataUrl
            notice = dataUrl == nil ? "Đã xoá ảnh đại diện." : "Đã lưu ảnh đại diện mới."
        } catch {
            self.error = error.localizedDescription
        }
    }

    @MainActor private func confirmDisableFaceID() async {
        togglingFaceID = true
        defer { togglingFaceID = false }
        let ok = await AppLock.verifySensitiveAction("Xác nhận tắt yêu cầu \(AppLock.biometryName) khi mở app")
        if ok {
            requireFaceIDOnLaunch = false
            notice = "Đã tắt yêu cầu \(AppLock.biometryName) khi mở app."
        } else if AppPinStore.hasPin {
            showPinVerifyForToggle = true
        }
    }

    @MainActor private func openContactRequestWithVerification() async {
        let ok = await AppLock.verifySensitiveAction("Xác nhận danh tính trước khi gửi yêu cầu đổi SĐT / Email")
        if ok {
            showContactRequestSheet = true
        } else if AppPinStore.hasPin {
            showPinVerifyForContact = true
        }
    }
}

// MARK: Cắt tròn ảnh đại diện (240×240 JPEG Data URL)

private struct CircularAvatarCropSheet: View {
    let source: UIImage
    let onSave: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var scale: CGFloat = 1.0
    @State private var offset: CGSize = .zero
    @State private var dragBase: CGSize = .zero

    var body: some View {
        NavigationStack {
            VStack(spacing: 20) {
                Text("Kéo hoặc phóng ảnh vào khung tròn")
                    .mtFont(.body)
                    .foregroundStyle(Palette.muted)
                    .padding(.top, 12)

                ZStack {
                    Image(uiImage: source)
                        .resizable()
                        .scaledToFill()
                        .scaleEffect(scale)
                        .offset(offset)
                        .frame(width: 240, height: 240)
                        .clipShape(Circle())
                        .overlay { Circle().strokeBorder(Palette.accent, lineWidth: 3) }
                        .contentShape(Circle())
                        .gesture(
                            DragGesture()
                                .onChanged { g in
                                    offset = CGSize(width: dragBase.width + g.translation.width, height: dragBase.height + g.translation.height)
                                }
                                .onEnded { _ in dragBase = offset }
                        )
                }

                HStack(spacing: 12) {
                    Ico("minus.magnifyingglass").foregroundStyle(Palette.muted)
                    Slider(value: $scale, in: 1.0...2.6)
                        .tint(Palette.accent)
                    Ico("plus.magnifyingglass").foregroundStyle(Palette.muted)
                }
                .padding(.horizontal, 32)

                Spacer()
            }
            .padding(20)
            .background(Palette.bg)
            .navigationTitle("Cắt tròn ảnh đại diện")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Huỷ") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Lưu ngay") {
                        if let url = renderCircularDataUrl() {
                            dismiss()
                            onSave(url)
                        }
                    }
                    .fontWeight(.bold)
                }
            }
        }
        .presentationDetents([.medium, .large])
    }

    private func renderCircularDataUrl() -> String? {
        let targetSize = CGSize(width: 240, height: 240)
        let format = UIGraphicsImageRendererFormat.default()
        format.scale = 1.0
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: targetSize, format: format)
        let rendered = renderer.image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(origin: .zero, size: targetSize))

            let imgSize = source.size
            guard imgSize.width > 0, imgSize.height > 0 else { return }
            let fillRatio = max(targetSize.width / imgSize.width, targetSize.height / imgSize.height) * scale
            let drawW = imgSize.width * fillRatio
            let drawH = imgSize.height * fillRatio
            let drawX = (targetSize.width - drawW) / 2 + offset.width
            let drawY = (targetSize.height - drawH) / 2 + offset.height
            source.draw(in: CGRect(x: drawX, y: drawY, width: drawW, height: drawH))
        }
        var quality: CGFloat = 0.82
        var jpeg = rendered.jpegData(compressionQuality: quality)
        while let d = jpeg, d.count > 120_000, quality > 0.35 {
            quality -= 0.15
            jpeg = rendered.jpegData(compressionQuality: quality)
        }
        guard let finalData = jpeg else { return nil }
        return "data:image/jpeg;base64," + finalData.base64EncodedString()
    }
}

// MARK: Chụp ảnh bằng Camera

private struct ProfileCameraPicker: UIViewControllerRepresentable {
    let onPicked: (UIImage) -> Void
    @Environment(\.dismiss) private var dismiss

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.cameraDevice = .front
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ uiViewController: UIImagePickerController, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator(onPicked: onPicked, dismiss: dismiss) }

    final class Coordinator: NSObject, UINavigationControllerDelegate, UIImagePickerControllerDelegate {
        let onPicked: (UIImage) -> Void
        let dismiss: DismissAction
        init(onPicked: @escaping (UIImage) -> Void, dismiss: DismissAction) {
            self.onPicked = onPicked
            self.dismiss = dismiss
        }
        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let img = info[.originalImage] as? UIImage {
                onPicked(img)
            }
            dismiss()
        }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
            dismiss()
        }
    }
}

// MARK: Sheet gửi yêu cầu duyệt đổi SĐT / Email

private struct ContactChangeRequestSheet: View {
    let currentPhone: String
    let currentEmail: String
    let onSubmitted: (API.MyProfilePhase1, String) -> Void
    @Environment(\.dismiss) private var dismiss

    @State private var nextPhone = ""
    @State private var nextEmail = ""
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                Section("Thông tin đang áp dụng") {
                    LabeledContent("SĐT hiện tại", value: currentPhone.isEmpty ? "Chưa có" : currentPhone)
                    LabeledContent("Email hiện tại", value: currentEmail)
                }
                Section("Thông tin mới xin duyệt (nhập mục cần đổi)") {
                    TextField("Số điện thoại mới (10–11 số)", text: $nextPhone)
                        .keyboardType(.phonePad)
                    TextField("Email mới", text: $nextEmail)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                }
                if let error {
                    Text(error).font(.caption).foregroundStyle(Color.bad)
                }
                Section {
                    Text("Chủ hệ thống hoặc HR sẽ duyệt yêu cầu trên web. Riêng email mới phải bấm thêm mã xác nhận gửi tới hộp thư mới. Trong lúc chờ duyệt, hệ thống vẫn giữ nguyên SĐT/email cũ và gắn nhãn \"Đang chờ duyệt\".")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Xin đổi SĐT / Email")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Huỷ") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(busy ? "Đang gửi…" : "Gửi duyệt") {
                        Task { await submit() }
                    }
                    .disabled(busy || (nextPhone.trimmingCharacters(in: .whitespaces).isEmpty && nextEmail.trimmingCharacters(in: .whitespaces).isEmpty))
                }
            }
        }
        .presentationDetents([.medium, .large])
    }

    @MainActor private func submit() async {
        busy = true
        error = nil
        defer { busy = false }
        do {
            let p = nextPhone.trimmingCharacters(in: .whitespaces)
            let e = nextEmail.trimmingCharacters(in: .whitespaces)
            let res = try await API.requestContactChange(
                phone: p.isEmpty ? nil : p,
                email: e.isEmpty ? nil : e
            )
            dismiss()
            onSubmitted(res.profile, res.message ?? "Đã gửi yêu cầu đổi thông tin liên hệ (Đang chờ duyệt).")
        } catch {
            self.error = error.localizedDescription
        }
    }
}
