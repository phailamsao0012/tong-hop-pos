import SwiftUI

// Hiệu ứng động dùng chung: số chạy khi đổi kỳ, thanh mọc từ 0 khi xuất hiện, nội dung mờ dần khi tải,
// khung xương nhấp nháy khi chờ. Tôn trọng "Giảm chuyển động" trong Cài đặt trợ năng.

/// Thanh tỷ lệ mọc từ 0 khi hiện ra và trượt mượt khi giá trị đổi.
struct Bar: View {
    let value: Double            // 0…1
    var tint: Color = .brand
    var height: CGFloat = 6
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduce
    /// Bản 29: dòng thứ mấy của bảng xếp hạng thì mọc trễ thêm (\.treDong, BieuDoSong.swift); mặc định 0.
    @Environment(\.treDong) private var tre
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(tint.opacity(0.15))
                Capsule().fill(tint).frame(width: max(0, g.size.width * (shown || reduce ? min(1, max(0, value)) : 0)))
            }
        }
        .frame(height: height)
        .onAppear { if reduce { shown = true } else { withAnimation(.spring(duration: 0.7, bounce: 0.15).delay(0.05 + tre)) { shown = true } } }
        .animation(reduce ? nil : .spring(duration: 0.6, bounce: 0.1), value: value)
    }
}

/// Số hiển thị đổi bằng hiệu ứng cuộn chữ số.
struct Rolling: ViewModifier {
    let key: String
    @Environment(\.accessibilityReduceMotion) private var reduce
    func body(content: Content) -> some View {
        content.contentTransition(reduce ? .identity : .numericText()).animation(reduce ? nil : .snappy(duration: 0.45), value: key)
    }
}
extension View { func rolling(_ key: String) -> some View { modifier(Rolling(key: key)) } }

/// Nội dung trồi lên và rõ dần khi dữ liệu về.
struct Reveal: ViewModifier {
    @State private var on = false
    @Environment(\.accessibilityReduceMotion) private var reduce
    func body(content: Content) -> some View {
        content.opacity(on || reduce ? 1 : 0).offset(y: on || reduce ? 0 : 10)
            .onAppear { withAnimation(reduce ? nil : .easeOut(duration: 0.35)) { on = true } }
    }
}
extension View { func reveal() -> some View { modifier(Reveal()) } }

// Bản 23 (D6): bỏ hẳn hiệu ứng dải màu "AI đang nghĩ" (ThinkingLoader, ThinkingBorder, thinkingGlow). Đang tải dùng khung xám
// đúng dáng khuôn thật (Skeleton, SkeletonGrid); đang làm việc trên nút dùng vòng tải nhỏ (dangTai).

/// Giới hạn tốc độ khung hình cho hiệu ứng trang trí chạy liên tục: mặc định 60 FPS ở bản phát hành (bản 32: 30 FPS thấy giật), vẫn dưới 120 Hz để mát máy trên
/// màn ProMotion 120Hz; bản DEBUG vẫn nhận biến môi trường MEGATECH_FPS (ví dụ 20) khi chạy trên CI.
enum FrameCap {
    static let interval: Double? = {
        #if DEBUG
        if let s = ProcessInfo.processInfo.environment["MEGATECH_FPS"], let f = Double(s), f > 0 { return 1 / f }
        #endif
        return 1.0 / 60.0
    }()
}

/// Đang làm việc (nút đang gửi, thẻ đang tải lại): vòng tải nhỏ ở góc, giữ nguyên nội dung cũ.
struct DangTai: ViewModifier {
    let on: Bool
    func body(content: Content) -> some View {
        content.overlay(alignment: .trailing) {
            if on { ProgressView().controlSize(.small).padding(.trailing, 12).transition(.opacity).accessibilityLabel("Đang tải") }
        }
        .animation(.easeInOut(duration: 0.2), value: on)
    }
}
/// Khung xương khi chờ dữ liệu: nền trung tính, vệt sáng nhạt quét ngang 1,4 giây một lượt; khối lớn vẽ dáng thẻ danh sách.
struct Skeleton: View {
    var height: CGFloat = 96
    @Environment(\.accessibilityReduceMotion) private var reduce
    /// Bản 32 (anh 28/12 "animation chưa mượt"): vệt sáng chạy bằng hiệu ứng lặp của hệ thống (Core Animation, theo tần số màn),
    /// thay cho TimelineView giới hạn 30 khung/giây vẽ lại cả khối mỗi nhịp, vốn thấy giật trên màn 120 Hz.
    @State private var quet = false
    var body: some View {
        Group {
            if height >= 100 {
                // Bản 23 (D6): khối lớn đang tải vẽ đúng dáng thẻ danh sách thật: thẻ trắng, dòng tên mục, các dòng có ô hình, hai dòng chữ, số bên phải.
                theCho
                    .overlay { vet(0.10) }
                    .clipShape(.rect(cornerRadius: MT.rCard, style: .continuous))
            } else {
                RoundedRectangle(cornerRadius: MT.rCell).fill(Palette.mtSurfaceCell)
                    .overlay { vet(0.12) }
                    .clipShape(.rect(cornerRadius: MT.rCell))
            }
        }
        .frame(height: height).accessibilityLabel("Đang tải")
        .onAppear {
            guard !reduce else { return }
            withAnimation(.linear(duration: 1.4).repeatForever(autoreverses: false)) { quet = true }
        }
    }
    /// Vệt sáng rộng 80% khung, đi từ -0,8 tới 1,0 bề ngang.
    private func vet(_ dam: Double) -> some View {
        GeometryReader { g in
            LinearGradient(colors: [.clear, Palette.mtTextSecondary.opacity(reduce ? 0 : dam), .clear], startPoint: .leading, endPoint: .trailing)
                .frame(width: g.size.width * 0.8)
                .offset(x: (quet ? 1.0 : -0.8) * g.size.width)
        }
        .allowsHitTesting(false)
    }
    private var theCho: some View {
        let dong = max(1, Int((height - 52) / 58))
        return VStack(alignment: .leading, spacing: 0) {
            Capsule().fill(Palette.mtSurfaceCell).frame(width: 130, height: 13).padding(.bottom, 14)
            ForEach(0..<dong, id: \.self) { _ in
                HStack(spacing: 12) {
                    RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Palette.mtSurfaceCell).frame(width: 38, height: 38)
                    VStack(alignment: .leading, spacing: 7) {
                        Capsule().fill(Palette.mtSurfaceCell).frame(width: 120, height: 11)
                        Capsule().fill(Palette.mtSurfaceCell).frame(width: 80, height: 9)
                    }
                    Spacer(minLength: 8)
                    Capsule().fill(Palette.mtSurfaceCell).frame(width: 48, height: 12)
                }
                .frame(height: 58)
            }
            Spacer(minLength: 0)
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(Palette.mtSurfaceCard, in: .rect(cornerRadius: MT.rCard, style: .continuous))
    }
}
/// Chờ số lần đầu: dòng chữ đang tải + các thẻ số khung xám (redacted, đúng dáng thẻ KPI sắp hiện), không có quầng sáng chạy.
struct SkeletonGrid: View {
    var tiles = 4
    var body: some View {
        VStack(spacing: 8) {
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
                ForEach(0..<tiles, id: \.self) { _ in
                    KpiCard(icon: "chart.bar.fill", tint: Palette.gray, label: "Đang tải số liệu", value: "123.456.789", note: "so với kỳ trước")
                        .redacted(reason: .placeholder)
                }
            }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        }
    }
}

/// Đang tải lại (vẫn giữ chỗ số cũ): số trong thẻ KPI, bảng bộ phận, ô POS thành khung xám (loadingPlaceholder).
private struct ThinkingKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues { var thinking: Bool { get { self[ThinkingKey.self] } set { self[ThinkingKey.self] = newValue } } }
extension View { func dangTai(_ on: Bool) -> some View { modifier(DangTai(on: on)) } }

/// Đang tải lại (vẫn giữ chỗ của số cũ): chữ / số thành khung xám (redacted) thay cho viền dải màu chạy có quầng mờ quanh thẻ.
extension View {
    func loadingPlaceholder(_ on: Bool) -> some View {
        modifier(LoadingPlaceholder(on: on))
    }
}

private struct LoadingPlaceholder: ViewModifier {
    let on: Bool
    @Environment(\.accessibilityReduceMotion) private var reduce
    func body(content: Content) -> some View {
        content.redacted(reason: on ? .placeholder : []).animation(reduce ? nil : .easeInOut(duration: 0.25), value: on)
    }
}
