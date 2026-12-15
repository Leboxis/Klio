import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

/// Klio calibrated precision design tokens (Light: #FFFFFF/#FAFAFA, Dark: #18181A/#1E1F22/#26272B).
/// Pure black (#000000) is strictly reserved for the full-screen media cinema viewer.
enum DS {
    enum Surface {
        static var canvas: Color { resolved(light: 0xFFFFFF, dark: 0x18181A) }
        static var tray: Color { resolved(light: 0xFAFAFA, dark: 0x1E1F22) }
        static var card: Color { resolved(light: 0xFFFFFF, dark: 0x26272B) }
        static var elevated: Color { resolved(light: 0xF4F4F6, dark: 0x2D2E33) }
        static var hairline: Color { separator(light: 0.07, dark: 0.08) }
        static var control: Color { separator(light: 0.11, dark: 0.13) }
        static var accent: Color { resolved(light: 0x007AFF, dark: 0x389BFF) }
        static var accentSoft: Color {
            Color(uiColor: UIColor { traits in
                let isDark = traits.userInterfaceStyle == .dark
                return isDark
                    ? UIColor(red: 0.22, green: 0.61, blue: 1.0, alpha: 0.16)
                    : UIColor(red: 0.0, green: 0.48, blue: 1.0, alpha: 0.10)
            })
        }
    }

    enum Status {
        static var okFill: Color { resolved(light: 0xE7F6EC, dark: 0x1D2F24) }
        static var okInk: Color { resolved(light: 0x1B7F3B, dark: 0x7BD99B) }
        static var warningFill: Color { resolved(light: 0xFEF3C7, dark: 0x332712) }
        static var warningInk: Color { resolved(light: 0xA65A00, dark: 0xFFC466) }
        static var errorFill: Color { resolved(light: 0xFDE9E9, dark: 0x3A1D1B) }
        static var errorInk: Color { resolved(light: 0xB3261E, dark: 0xFF8A80) }
    }

    enum Radius {
        static let card: CGFloat = 14
        static let panel: CGFloat = 16
        static let inner: CGFloat = 8
        static let compact: CGFloat = 6
        static let gridCell: CGFloat = 10
        static let listThumb: CGFloat = 8
    }

    enum Spacing {
        static let gridGap: CGFloat = 8
        static let tightGap: CGFloat = 3
        static let pageMargin: CGFloat = 16
        static let sectionGap: CGFloat = 18
    }

    enum Spring {
        static let snappy = Animation.spring(duration: 0.28, bounce: 0.08)
        static let gentle = Animation.spring(duration: 0.36, bounce: 0.06)
        static let micro = Animation.easeOut(duration: 0.10)
    }

    private static func resolved(light: UInt32, dark: UInt32) -> Color {
        Color(uiColor: UIColor { traits in
            let hex = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(
                red: CGFloat((hex >> 16) & 0xFF) / 255,
                green: CGFloat((hex >> 8) & 0xFF) / 255,
                blue: CGFloat(hex & 0xFF) / 255,
                alpha: 1
            )
        })
    }

    private static func separator(light: CGFloat, dark: CGFloat) -> Color {
        Color(uiColor: UIColor { traits in
            let bump: CGFloat = traits.accessibilityContrast == .high ? 0.06 : 0
            let isDark = traits.userInterfaceStyle == .dark
            return (isDark ? UIColor.white : UIColor.black)
                .withAlphaComponent((isDark ? dark : light) + bump)
        })
    }
}

extension View {
    func canvasBackground(_ color: Color = DS.Surface.canvas) -> some View {
        scrollContentBackground(.hidden)
            .background(color.ignoresSafeArea())
    }

    func panelSurface(radius: CGFloat = DS.Radius.panel) -> some View {
        background(DS.Surface.card, in: RoundedRectangle(cornerRadius: radius, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: radius, style: .continuous)
                    .strokeBorder(DS.Surface.hairline, lineWidth: 1)
            }
    }

    func floatingChrome<S: InsettableShape>(_ shape: S, interactive: Bool = true) -> some View {
        modifier(GlassChromeModifier(shape: shape, interactive: interactive))
    }

    func pageTitleStyle() -> some View {
        font(.system(size: 26, weight: .semibold))
            .tracking(-0.65)
    }

    func sectionHeadingStyle() -> some View {
        font(.system(size: 16, weight: .semibold))
            .tracking(-0.32)
    }
}

private struct GlassChromeModifier<S: InsettableShape>: ViewModifier {
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Environment(\.colorSchemeContrast) private var contrast
    let shape: S
    let interactive: Bool

    func body(content: Content) -> some View {
        if reduceTransparency {
            content
                .background(DS.Surface.card, in: shape)
                .overlay {
                    shape.strokeBorder(
                        contrast == .increased ? DS.Surface.control : DS.Surface.hairline,
                        lineWidth: 1
                    )
                }
        } else {
            content.glassEffect(interactive ? .regular.interactive() : .regular, in: shape)
        }
    }
}

extension Color {
    init(klioHex hex: String) {
        let cleaned = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var int: UInt64 = 0
        Scanner(string: cleaned).scanHexInt64(&int)
        let r, g, b: UInt64
        switch cleaned.count {
        case 3:
            (r, g, b) = ((int >> 8) * 17, (int >> 4 & 0xF) * 17, (int & 0xF) * 17)
        case 6:
            (r, g, b) = (int >> 16, int >> 8 & 0xFF, int & 0xFF)
        default:
            (r, g, b) = (0x38, 0x9B, 0xFF)
        }
        self.init(
            .sRGB,
            red: Double(r) / 255,
            green: Double(g) / 255,
            blue: Double(b) / 255,
            opacity: 1
        )
    }
}
