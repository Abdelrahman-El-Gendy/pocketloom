import SwiftUI
import Shared

/// Tab state the Compose screen pushes in; SwiftUI redraws when it changes.
final class TabBarModel: ObservableObject {
    @Published var titles: [String] = []
    @Published var icons: [String] = []
    @Published var selected = 0
    @Published var tint = Color.accentColor
    var onSelect: (Int) -> Void = { _ in }
}

/// Maps the project's icon names to SF Symbols. Unknown names get a plain dot.
private func symbol(for icon: String, selected: Bool) -> String {
    let base: String
    switch icon.lowercased() {
    case "home": base = "house"
    case "chart", "stats", "activity": base = "chart.bar"
    case "person", "user", "profile": base = "person"
    case "settings", "gear": base = "gearshape"
    case "search": base = "magnifyingglass"
    case "heart", "favorite": base = "heart"
    case "star": base = "star"
    case "bell", "notifications": base = "bell"
    case "list": base = "list.bullet"
    case "camera": base = "camera"
    case "map", "location": base = "map"
    case "message", "chat": base = "message"
    case "cart": base = "cart"
    default: base = "circle"
    }
    return selected ? "\(base).fill" : base
}

/// Liquid Glass on iOS 26 and later; a frosted material capsule before that.
private struct GlassCapsule: ViewModifier {
    @ViewBuilder
    func body(content: Content) -> some View {
        if #available(iOS 26.0, *) {
            content.glassEffect(.regular.interactive(), in: Capsule())
        } else {
            content
                .background(.ultraThinMaterial, in: Capsule())
                .overlay(Capsule().strokeBorder(Color.white.opacity(0.28), lineWidth: 0.5))
                .shadow(color: .black.opacity(0.12), radius: 12, y: 4)
        }
    }
}

struct GlassTabBar: View {
    @ObservedObject var model: TabBarModel

    var body: some View {
        HStack(spacing: 2) {
            ForEach(Array(model.titles.enumerated()), id: \.offset) { i, title in
                let on = i == model.selected
                Button {
                    model.onSelect(i)
                } label: {
                    VStack(spacing: 2) {
                        Image(systemName: symbol(for: i < model.icons.count ? model.icons[i] : "", selected: on))
                            .font(.system(size: 20, weight: .medium))
                            .frame(height: 24)
                        Text(title).font(.caption2.weight(on ? .semibold : .regular))
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
                    .foregroundStyle(on ? model.tint : Color.secondary)
                    .background {
                        if on { Capsule().fill(model.tint.opacity(0.16)) }
                    }
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(title)
                .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
            }
        }
        .padding(6)
        .modifier(GlassCapsule())
        .padding(.horizontal, 20)
        .padding(.bottom, 6)
        .frame(maxHeight: .infinity, alignment: .bottom)
    }
}

private func color(fromHex hex: String) -> Color? {
    var s = hex.trimmingCharacters(in: .whitespaces)
    if s.hasPrefix("#") { s.removeFirst() }
    guard s.count == 6, let v = UInt32(s, radix: 16) else { return nil }
    return Color(red: Double((v >> 16) & 255) / 255, green: Double((v >> 8) & 255) / 255, blue: Double(v & 255) / 255)
}

final class GlassTabBarImpl: NSObject, GlassTabBarView {
    private let model = TabBarModel()
    let controller: UIViewController

    override init() {
        let host = UIHostingController(rootView: GlassTabBar(model: model))
        // Transparent, so the app content shows through and under the glass.
        host.view.backgroundColor = .clear
        controller = host
        super.init()
    }

    func update(titles: [String], icons: [String], selected: Int32, tintHex: String, onSelect: @escaping (KotlinInt) -> Void) {
        model.titles = titles
        model.icons = icons
        model.selected = Int(selected)
        model.tint = color(fromHex: tintHex) ?? .accentColor
        model.onSelect = { onSelect(KotlinInt(int: Int32($0))) }
    }
}

final class GlassTabBarHostImpl: NSObject, GlassTabBarHost {
    func create() -> GlassTabBarView { GlassTabBarImpl() }
}
