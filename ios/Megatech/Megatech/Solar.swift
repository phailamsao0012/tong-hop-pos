import SwiftUI

// Bộ icon Solar (480 Design, giấy phép CC BY 4.0, https://creativecommons.org/licenses/by/4.0/), plan bản 23 mục A2.
// Assets.xcassets/Solar dựng bằng docs/plans/2026-12-23-nut-icon-app/dung-icon.py:
//   so_<hình> nét một màu, so_<hình>_dac đặc một màu, so_<hình>_dac_b + so_<hình>_dac_a hai màu (b vẽ trước, a đè lên).
// Mã app vẫn gọi icon bằng tên SF Symbol hoặc "ic_m_*"; tên có trong bảng thì vẽ bằng Solar, còn lại (chevron, dấu tích…) giữ SF Symbol.

enum SoKieu { case net, dac, haiMau }

enum Solar {
    /// Tên đang dùng trong app → (hình Solar, kiểu mặc định). Nguồn: bang-icon.json của plan, thêm vài tên plan chưa có.
    static let map: [String: (String, SoKieu)] = [
        "eye": ("eye", .net),
        "eye.fill": ("eye", .dac),
        "mic": ("microphone_3", .net),
        "phone.badge.waveform.fill": ("phone_calling", .dac),
        "alarm.fill": ("alarm", .dac),
        "arrow.clockwise": ("restart", .net),
        "arrow.counterclockwise": ("restart", .net),
        "arrow.down": ("arrow_down", .net),
        "arrow.down.right": ("arrow_right_down", .net),
        "arrow.left": ("arrow_left", .net),
        "arrow.left.arrow.right": ("round_transfer_horizontal", .net),
        "arrow.left.arrow.right.square": ("round_transfer_horizontal", .net),
        "arrow.left.square.fill": ("logout_2", .dac),
        "arrow.right.square.fill": ("square_arrow_right_up", .dac),
        "arrow.triangle.2.circlepath": ("refresh", .net),
        "arrow.triangle.2.circlepath.circle.fill": ("refresh_circle", .dac),
        "arrow.triangle.2.circlepath.icloud.fill": ("cloud_upload", .dac),
        "arrow.triangle.swap": ("round_transfer_horizontal", .net),
        "arrow.up": ("arrow_up", .net),
        "arrow.up.arrow.down": ("sort_vertical", .net),
        "arrow.up.right": ("arrow_right_up", .net),
        "arrow.up.right.square": ("square_arrow_right_up", .net),
        "arrow.uturn.backward": ("undo_left_round", .net),
        "arrow.uturn.backward.circle.fill": ("undo_left_round", .dac),
        "arrowshape.turn.up.left.fill": ("reply", .dac),
        "arrowshape.turn.up.right": ("forward", .net),
        "arrowshape.turn.up.right.fill": ("forward", .dac),
        "bag.fill": ("bag_4", .dac),
        "banknote": ("wad_of_money", .net),
        "banknote.fill": ("wad_of_money", .dac),
        "bell": ("bell", .net),
        "bell.badge": ("bell_bing", .net),
        "bell.badge.fill": ("bell_bing", .dac),
        "bell.fill": ("bell", .dac),
        "bell.slash": ("bell_off", .net),
        "bell.slash.fill": ("bell_off", .dac),
        "bolt.fill": ("bolt", .dac),
        "bolt.horizontal.circle.fill": ("bolt_circle", .dac),
        "bookmark.fill": ("bookmark", .dac),
        "bot_canh": ("siren_rounded", .net),
        "bot_hop": ("calendar", .net),
        "bot_viec": ("clipboard_check", .net),
        "bubble.left.and.bubble.right": ("chat_round_line", .net),
        "bubble.left.and.exclamationmark.bubble.right": ("chat_round_unread", .net),
        "building.2": ("buildings_2", .net),
        "building.2.crop.circle.fill": ("buildings_2", .dac),
        "building.2.fill": ("buildings_2", .dac),
        "building.columns.fill": ("buildings_2", .dac),
        "calendar": ("calendar", .net),
        "calendar.badge.clock": ("calendar_date", .net),
        "calendar.badge.plus": ("calendar_add", .net),
        "calendar.day.timeline.left": ("calendar_mark", .net),
        "camera": ("camera", .net),
        "camera.badge.ellipsis": ("camera", .net),
        "camera.fill": ("camera", .dac),
        "cart": ("cart_large_2", .net),
        "cart.fill": ("cart_large_2", .dac),
        "chart.bar": ("chart_2", .net),
        "chart.bar.doc.horizontal.fill": ("document_text", .dac),
        "chart.bar.fill": ("chart_2", .dac),
        "chart.bar.xaxis": ("chart_2", .net),
        "chart.line.uptrend.xyaxis": ("graph_up", .net),
        "chart.pie": ("pie_chart_2", .net),
        "chart.pie.fill": ("pie_chart_2", .dac),
        "chart.xyaxis.line": ("graph_up", .net),
        "checklist": ("clipboard_check", .net),
        "checkmark.circle.fill": ("check_circle", .dac),
        "checkmark.message.fill": ("chat_round_check", .dac),
        "checkmark.seal": ("verified_check", .net),
        "checkmark.seal.fill": ("verified_check", .dac),
        "checkmark.shield.fill": ("shield_check", .dac),
        "checkmark.square.fill": ("check_square", .dac),
        "clock.arrow.circlepath": ("history", .net),
        "clock.badge.checkmark.fill": ("clock_circle", .dac),
        "clock.badge.exclamationmark": ("alarm", .net),
        "clock.badge.exclamationmark.fill": ("alarm", .dac),
        "clock.fill": ("clock_circle", .dac),
        "creditcard.fill": ("card", .dac),
        "crown.fill": ("crown", .dac),
        "cylinder.split.1x2": ("database", .net),
        "cylinder.split.1x2.fill": ("database", .dac),
        "delete.left": ("backspace", .net),
        "doc": ("document", .net),
        "doc.fill": ("document", .dac),
        "doc.on.doc": ("copy", .net),
        "doc.on.doc.fill": ("copy", .dac),
        "doc.text.fill": ("document_text", .dac),
        "doc.text.magnifyingglass": ("document_text", .net),
        "ellipsis.bubble": ("chat_round_dots", .net),
        "envelope.badge": ("letter_unread", .net),
        "envelope.badge.fill": ("letter_unread", .dac),
        "envelope.fill": ("letter", .dac),
        "envelope.open": ("letter_opened", .net),
        "envelope.open.fill": ("letter_opened", .dac),
        "exclamationmark.bubble.fill": ("chat_round_unread", .dac),
        "exclamationmark.circle.fill": ("danger_circle", .dac),
        "exclamationmark.shield.fill": ("shield_cross", .dac),
        "exclamationmark.triangle": ("danger_triangle", .net),
        "exclamationmark.triangle.fill": ("danger_triangle", .dac),
        "eye.slash": ("eye_closed", .net),
        "face.smiling": ("smile_circle", .net),
        "flame.fill": ("fire", .dac),
        "folder": ("folder", .net),
        "gearshape.2.fill": ("settings", .dac),
        "gearshape.fill": ("settings", .dac),
        "hand.raised": ("forbidden_circle", .net),
        "hand.raised.fill": ("forbidden_circle", .dac),
        "hand.raised.shield.fill": ("shield_keyhole", .dac),
        "hand.raised.slash": ("forbidden_circle", .net),
        "hand.raised.slash.fill": ("forbidden_circle", .dac),
        "hand.tap.fill": ("widget", .dac),
        "headphones": ("headphones_round_sound", .net),
        "heart": ("heart", .net),
        "hourglass": ("hourglass", .net),
        "house.fill": ("home_2", .dac),
        "ic_m_aov": ("tag_price", .dac),
        "ic_m_calls": ("phone_calling_rounded", .dac),
        "ic_m_cancelled": ("close_circle", .dac),
        "ic_m_closed": ("check_circle", .dac),
        "ic_m_customers": ("users_group_rounded", .dac),
        "ic_m_kpi": ("target", .dac),
        "ic_m_marketing": ("megaphone", .dac),
        "ic_m_orders": ("bag_4", .dac),
        "ic_m_products": ("box", .dac),
        "ic_m_rate": ("pie_chart_2", .dac),
        "ic_m_returned": ("undo_left_round", .dac),
        "ic_m_revenue": ("wad_of_money", .dac),
        "ic_m_shipping": ("truck", .dac),
        "ic_m_staff": ("user_check_rounded", .dac),
        "ic_m_time": ("clock_circle", .dac),
        "ic_m_upsell": ("graph_up", .dac),
        "info.circle": ("info_circle", .net),
        "info.circle.fill": ("info_circle", .dac),
        "iphone": ("smartphone", .net),
        "iphone.slash": ("smartphone", .net),
        "key.fill": ("key_minimalistic_square", .dac),
        "keyboard": ("keyboard", .net),
        "leaf.fill": ("leaf", .dac),
        "lightbulb.fill": ("lightbulb_minimalistic", .dac),
        "line.3.horizontal": ("hamburger_menu", .net),
        "line.3.horizontal.decrease": ("sort_vertical", .net),
        "line.3.horizontal.decrease.circle": ("filter", .net),
        "line.3.horizontal.decrease.circle.fill": ("filter", .dac),
        "link": ("link_minimalistic_2", .net),
        "list.bullet": ("list", .net),
        "list.bullet.clipboard": ("clipboard_list", .net),
        "list.bullet.clipboard.fill": ("clipboard_list", .dac),
        "list.bullet.rectangle": ("clipboard_text", .net),
        "list.number": ("clipboard_list", .net),
        "lock.doc.fill": ("document", .dac),
        "lock.fill": ("lock_keyhole", .dac),
        "lock.shield.fill": ("shield_keyhole", .dac),
        "magnifyingglass": ("magnifer", .net),
        "magnifyingglass.circle": ("magnifer", .net),
        "mappin": ("map_point", .net),
        "medal.fill": ("medal_ribbon_star", .dac),
        "megaphone": ("megaphone", .net),
        "megaphone.fill": ("megaphone", .dac),
        "message.fill": ("chat_round_dots", .dac),
        "mic.fill": ("microphone_3", .dac),
        "minus.circle": ("close_circle", .net),
        "minus.circle.fill": ("close_circle", .dac),
        "minus.magnifyingglass": ("magnifer_zoom_out", .net),
        "moon.zzz.fill": ("moon_sleep", .dac),
        "number": ("hashtag", .net),
        "number.square.fill": ("hashtag_square", .dac),
        "paintbrush": ("palette", .net),
        "paintbrush.fill": ("palette", .dac),
        "paperplane.fill": ("plain_2", .dac),
        "pencil": ("pen", .net),
        "person": ("user_rounded", .net),
        "person.2": ("users_group_rounded", .net),
        "person.2.badge.gearshape.fill": ("user_id", .dac),
        "person.2.crop.square.stack.fill": ("users_group_rounded", .dac),
        "person.2.fill": ("users_group_rounded", .dac),
        "person.2.wave.2.fill": ("headphones_round_sound", .dac),
        "person.3": ("users_group_two_rounded", .net),
        "person.3.fill": ("users_group_two_rounded", .dac),
        "person.3.sequence.fill": ("users_group_two_rounded", .dac),
        "person.badge.key.fill": ("key_square_2", .dac),
        "person.badge.plus": ("user_plus_rounded", .net),
        "person.badge.shield.checkmark": ("shield_user", .net),
        "person.badge.shield.checkmark.fill": ("shield_user", .dac),
        "person.crop.circle": ("user_circle", .net),
        "person.crop.circle.badge.checkmark": ("user_check_rounded", .net),
        "person.crop.circle.badge.exclamationmark": ("user_block_rounded", .net),
        "person.crop.circle.badge.minus": ("user_minus_rounded", .net),
        "person.crop.rectangle.fill": ("user_id", .dac),
        "person.crop.rectangle.stack": ("user_id", .net),
        "person.crop.rectangle.stack.fill": ("user_id", .dac),
        "person.fill": ("user_rounded", .dac),
        "person.fill.xmark": ("user_cross_rounded", .net),
        "person.text.rectangle": ("user_id", .net),
        "person.text.rectangle.fill": ("user_id", .dac),
        "person.wave.2.fill": ("user_speak_rounded", .dac),
        "phone": ("phone", .net),
        "phone.arrow.down.left.fill": ("incoming_call", .dac),
        "phone.arrow.up.right": ("outgoing_call", .net),
        "phone.arrow.up.right.fill": ("outgoing_call", .dac),
        "phone.badge.plus": ("phone_calling", .net),
        "phone.down.fill": ("end_call", .dac),
        "phone.down.waves.left.and.right": ("end_call", .net),
        "phone.fill": ("phone", .dac),
        "photo": ("gallery", .net),
        "photo.fill": ("gallery", .dac),
        "photo.on.rectangle": ("gallery_wide", .net),
        "photo.on.rectangle.angled": ("gallery_wide", .net),
        "pin": ("pin", .net),
        "pin.fill": ("pin", .dac),
        "pin.slash": ("pin_off", .net),
        "pin.slash.fill": ("pin_off", .dac),
        "plus.app.fill": ("add_square", .dac),
        "plus.circle.fill": ("add_circle", .dac),
        "plus.magnifyingglass": ("magnifer_zoom_in", .net),
        "point.3.connected.trianglepath.dotted": ("share_circle", .net),
        "qrcode.viewfinder": ("qr_code", .net),
        "questionmark.circle": ("info_circle", .net),
        "quote.opening": ("chat_square", .net),
        "rectangle.3.group.fill": ("widget", .dac),
        "rectangle.portrait.and.arrow.right": ("logout_2", .net),
        "safari.fill": ("compass", .dac),
        "scope": ("target", .net),
        "shippingbox": ("box", .net),
        "shippingbox.and.arrow.backward": ("box", .net),
        "shippingbox.fill": ("box", .dac),
        "slider.horizontal.3": ("tuning_2", .net),
        "sparkle.magnifyingglass": ("magnifer_zoom_in", .net),
        "sparkles": ("stars_minimalistic", .net),
        "square.and.arrow.down": ("download_minimalistic", .net),
        "square.and.arrow.up": ("share", .net),
        "square.and.pencil": ("pen_new_square", .net),
        "square.grid.2x2": ("widget", .net),
        "square.grid.2x2.fill": ("widget", .dac),
        "square.stack.3d.up.fill": ("database", .dac),
        "square.text.square.fill": ("document_text", .dac),
        "star.circle": ("star_circle", .net),
        "star.circle.fill": ("star_circle", .dac),
        "storefront": ("shop_2", .net),
        "sum": ("calculator", .net),
        "tablecells": ("window_frame", .net),
        "tablecells.fill": ("window_frame", .dac),
        "target": ("target", .net),
        "text.justify.left": ("text", .net),
        "trash": ("trash_bin_trash", .net),
        "trash.fill": ("trash_bin_trash", .dac),
        "tray": ("inbox", .net),
        "tray.full": ("inbox", .net),
        "tray.full.fill": ("inbox", .dac),
        "trophy.fill": ("cup_star", .dac),
        "truck.box": ("truck", .net),
        "truck.box.fill": ("truck", .dac),
        "wallet.pass.fill": ("card", .dac),
        "wifi.exclamationmark": ("cloud_cross", .net),
        "wifi.slash": ("cloud_cross", .net),
        "xmark.circle": ("close_circle", .net),
        "xmark.circle.fill": ("close_circle", .dac),
        "xmark.shield.fill": ("shield_cross", .dac),
    ]
    /// Hình hai màu không có lớp phụ thì chỉ vẽ lớp chính.
    private static var coLopB: [String: Bool] = [:]
    static func lookup(_ name: String) -> (String, SoKieu)? {
        if let v = map[name] { return v }
        if name.hasPrefix("so_") { return (String(name.dropFirst(3)), .net) }
        return nil
    }
    static func asset(_ hinh: String, _ kieu: SoKieu) -> String {
        switch kieu {
        case .net: return "so_" + hinh
        case .dac: return "so_" + hinh + "_dac"
        case .haiMau: return "so_" + hinh + "_dac_a"
        }
    }
    @MainActor static func hasB(_ hinh: String) -> Bool {
        if let v = coLopB[hinh] { return v }
        let v = UIImage(named: "so_" + hinh + "_dac_b") != nil
        coLopB[hinh] = v
        return v
    }
    /// Ảnh một lớp (nét hoặc đặc), dùng cho Label trong menu và thanh dưới.
    static func image(_ name: String, kieu: SoKieu? = nil) -> Image {
        guard let (hinh, k) = lookup(name) else { return Image(systemName: name) }
        let kk = kieu ?? k
        return Image(decorative: asset(hinh, kk == .haiMau ? .dac : kk)).renderingMode(.template)
    }
}

private struct SoKieuKey: EnvironmentKey { static let defaultValue: SoKieu? = nil }
private struct SoMauKey: EnvironmentKey { static let defaultValue: (Color, Color)? = nil }
extension EnvironmentValues {
    /// Ép kiểu icon cho mọi Ico bên trong (ô chứa hình, nút nhanh: hai màu).
    var soKieu: SoKieu? { get { self[SoKieuKey.self] } set { self[SoKieuKey.self] = newValue } }
    /// Hai màu (chính, phụ) cho icon hai màu; nil = hinhA / hinhB.
    var soMau: (Color, Color)? { get { self[SoMauKey.self] } set { self[SoMauKey.self] = newValue } }
}
extension View {
    func soKieu(_ k: SoKieu?) -> some View { environment(\.soKieu, k) }
    func soMau(_ a: Color, _ b: Color) -> some View { environment(\.soMau, (a, b)) }
}

/// Icon của app. Không truyền size thì lớn theo .font như SF Symbol (đo bằng một ký hiệu ẩn), nên chỗ gọi cũ giữ nguyên cỡ.
struct Ico: View {
    let name: String
    var kieu: SoKieu? = nil
    var size: CGFloat? = nil
    @Environment(\.soKieu) private var envKieu
    @Environment(\.soMau) private var envMau
    init(_ name: String, kieu: SoKieu? = nil, size: CGFloat? = nil) { self.name = name; self.kieu = kieu; self.size = size }
    var body: some View {
        if let (hinh, k) = Solar.lookup(name) {
            let kk = kieu ?? envKieu ?? k
            if let size {
                shape(hinh, kk).frame(width: size, height: size)
            } else {
                Image(systemName: "square").hidden()
                    .overlay { shape(hinh, kk).scaleEffect(1.18) }
            }
        } else {
            Image(systemName: name)
        }
    }
    @ViewBuilder private func shape(_ hinh: String, _ kk: SoKieu) -> some View {
        switch kk {
        case .haiMau:
            let mau = envMau ?? (Palette.hinhA, Palette.hinhB)
            ZStack {
                if Solar.hasB(hinh) { Image(decorative: "so_" + hinh + "_dac_b").renderingMode(.template).resizable().scaledToFit().foregroundStyle(mau.1) }
                Image(decorative: "so_" + hinh + "_dac_a").renderingMode(.template).resizable().scaledToFit().foregroundStyle(mau.0)
            }
        default:
            Image(decorative: Solar.asset(hinh, kk)).renderingMode(.template).resizable().scaledToFit()
        }
    }
}

extension Label where Title == Text, Icon == Image {
    /// Label có icon Solar, dùng được cả trong Menu và contextMenu.
    init(_ title: String, so name: String) { self.init { Text(title) } icon: { Solar.image(name) } }
}
