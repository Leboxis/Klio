import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

enum Motion {
    nonisolated(unsafe) private static var reduceMotion = false

    static func publish(reduceMotion: Bool) {
        self.reduceMotion = reduceMotion
    }

    static var isReduced: Bool { reduceMotion }

    static func animation(_ animation: Animation) -> Animation? {
        reduceMotion ? nil : animation
    }

    @MainActor
    static func withoutNavigationAnimation(_ action: () -> Void) {
        var tx = Transaction()
        tx.animation = nil
        tx.disablesAnimations = true
        #if canImport(UIKit)
        let freeze = UIDevice.current.userInterfaceIdiom != .pad
        if freeze { UIView.setAnimationsEnabled(false) }
        withTransaction(tx, action)
        if freeze {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.04) {
                UIView.setAnimationsEnabled(true)
            }
        }
        #else
        withTransaction(tx, action)
        #endif
    }
}

extension View {
    func reduceMotionGate() -> some View {
        modifier(ReduceMotionGate())
    }

    func pressable(_ scale: CGFloat = 0.98) -> some View {
        modifier(PressableModifier(scale: scale))
    }

    func mediaZoomSource(id: UInt64, enabled: Bool) -> some View {
        modifier(MediaZoomSourceModifier(id: id, enabled: enabled))
    }
}

private struct ReduceMotionGate: ViewModifier {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .onAppear { Motion.publish(reduceMotion: reduceMotion) }
            .onChange(of: reduceMotion) { _, newValue in
                Motion.publish(reduceMotion: newValue)
            }
    }
}

private struct PressableModifier: ViewModifier {
    let scale: CGFloat
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content.buttonStyle(PressableButtonStyle(scale: reduceMotion ? 1.0 : scale))
    }
}

private struct PressableButtonStyle: ButtonStyle {
    let scale: CGFloat

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? scale : 1.0)
            .animation(Motion.animation(DS.Spring.micro), value: configuration.isPressed)
    }
}

private struct MediaZoomNamespaceKey: EnvironmentKey {
    static let defaultValue: Namespace.ID? = nil
}

private struct ActiveTabKey: EnvironmentKey {
    static let defaultValue: Bool = true
}

extension EnvironmentValues {
    var mediaZoomNamespace: Namespace.ID? {
        get { self[MediaZoomNamespaceKey.self] }
        set { self[MediaZoomNamespaceKey.self] = newValue }
    }

    var isActiveTab: Bool {
        get { self[ActiveTabKey.self] }
        set { self[ActiveTabKey.self] = newValue }
    }
}

private struct MediaZoomSourceModifier: ViewModifier {
    let id: UInt64
    let enabled: Bool
    @Environment(\.mediaZoomNamespace) private var namespace
    @Environment(\.isActiveTab) private var isActiveTab

    func body(content: Content) -> some View {
        if enabled, isActiveTab, let namespace {
            content.matchedTransitionSource(id: id, in: namespace)
        } else {
            content
        }
    }
}
