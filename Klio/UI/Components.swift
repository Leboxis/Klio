import SwiftUI

struct SectionOverline: View {
    let title: String

    var body: some View {
        Text(title.uppercased())
            .font(.system(size: 11, weight: .semibold))
            .tracking(0.66)
            .foregroundStyle(.secondary)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
    }
}

struct StatusPill: View {
    enum Kind {
        case neutral, ok, warning, error

        var fill: Color {
            switch self {
            case .neutral: return Color.secondary.opacity(0.12)
            case .ok: return DS.Status.okFill
            case .warning: return DS.Status.warningFill
            case .error: return DS.Status.errorFill
            }
        }

        var ink: Color {
            switch self {
            case .neutral: return Color.secondary
            case .ok: return DS.Status.okInk
            case .warning: return DS.Status.warningInk
            case .error: return DS.Status.errorInk
            }
        }
    }

    let text: String
    let kind: Kind

    var body: some View {
        Text(text)
            .font(.caption2.weight(.semibold))
            .monospacedDigit()
            .foregroundStyle(kind.ink)
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(kind.fill, in: Capsule())
    }
}

struct DSSegmentedPicker<Value: Hashable>: View {
    @Binding var selection: Value
    let options: [(value: Value, label: String, icon: String?)]
    @Namespace private var pillNamespace
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(selection: Binding<Value>, options: [(Value, String, String?)]) {
        self._selection = selection
        self.options = options.map { (value: $0.0, label: $0.1, icon: $0.2) }
    }

    var body: some View {
        HStack(spacing: 3) {
            ForEach(Array(options.enumerated()), id: \.offset) { _, option in
                let isSelected = selection == option.value
                Button {
                    guard selection != option.value else { return }
                    if reduceMotion {
                        selection = option.value
                    } else {
                        withAnimation(DS.Spring.snappy) {
                            selection = option.value
                        }
                    }
                } label: {
                    HStack(spacing: 5) {
                        if let icon = option.icon {
                            Image(systemName: icon)
                                .font(.caption.weight(.semibold))
                        }
                        Text(option.label)
                            .font(.footnote.weight(isSelected ? .semibold : .medium))
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                    .foregroundStyle(isSelected ? Color.primary : Color.secondary)
                    .frame(maxWidth: .infinity, minHeight: 32)
                    .padding(.horizontal, 8)
                    .background {
                        if isSelected {
                            RoundedRectangle(cornerRadius: DS.Radius.inner, style: .continuous)
                                .fill(DS.Surface.card)
                                .overlay {
                                    RoundedRectangle(cornerRadius: DS.Radius.inner, style: .continuous)
                                        .strokeBorder(DS.Surface.hairline, lineWidth: 1)
                                }
                                .matchedGeometryEffect(id: "active-pill", in: pillNamespace)
                        }
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(isSelected ? .isSelected : [])
            }
        }
        .padding(3)
        .background(DS.Surface.tray, in: RoundedRectangle(cornerRadius: DS.Radius.inner + 3, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: DS.Radius.inner + 3, style: .continuous)
                .strokeBorder(DS.Surface.hairline, lineWidth: 1)
        }
    }
}

struct ErrorBanner: View {
    let title: String
    let message: String
    var onRetry: (() -> Void)?
    let onDismiss: () -> Void

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: "exclamationmark.triangle.fill")
                .font(.callout.weight(.semibold))
                .foregroundStyle(DS.Status.errorInk)

            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.primary)
                if !message.isEmpty {
                    Text(message)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .lineLimit(2)
                }
            }

            Spacer(minLength: 4)

            if let onRetry {
                Button("Réessayer", action: onRetry)
                    .font(.footnote.weight(.semibold))
                    .buttonStyle(.borderedProminent)
                    .controlSize(.small)
            }

            Button(action: onDismiss) {
                Image(systemName: "xmark")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.secondary)
                    .frame(width: 28, height: 28)
                    .contentShape(Circle())
            }
            .buttonStyle(.plain)
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .floatingChrome(RoundedRectangle(cornerRadius: DS.Radius.card, style: .continuous), interactive: true)
        .padding(.horizontal, DS.Spacing.pageMargin)
        .transition(.move(edge: .top).combined(with: .opacity))
        .sensoryFeedback(.error, trigger: message)
    }
}

struct UndoToastBanner: View {
    let label: String
    let onUndo: () -> Void
    let onDismiss: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: "arrow.uturn.backward.circle.fill")
                .font(.title3)
                .foregroundStyle(DS.Surface.accent)

            Text(label)
                .font(.footnote.weight(.medium))
                .lineLimit(1)

            Spacer(minLength: 4)

            Button("Annuler", action: onUndo)
                .font(.footnote.weight(.semibold))
                .foregroundStyle(DS.Surface.accent)

            Button(action: onDismiss) {
                Image(systemName: "xmark")
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(.secondary)
                    .frame(width: 24, height: 24)
            }
            .buttonStyle(.plain)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .floatingChrome(Capsule(), interactive: true)
        .padding(.horizontal, DS.Spacing.pageMargin)
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }
}

struct SkeletonGridView: View {
    let columns: Int
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var pulse = false

    var body: some View {
        let gridCols = Array(repeating: GridItem(.flexible(), spacing: DS.Spacing.gridGap), count: max(2, columns))
        LazyVGrid(columns: gridCols, spacing: DS.Spacing.gridGap) {
            ForEach(0..<12, id: \.self) { _ in
                RoundedRectangle(cornerRadius: DS.Radius.gridCell, style: .continuous)
                    .fill(DS.Surface.tray)
                    .aspectRatio(1.0, contentMode: .fit)
                    .overlay {
                        RoundedRectangle(cornerRadius: DS.Radius.gridCell, style: .continuous)
                            .strokeBorder(DS.Surface.hairline, lineWidth: 1)
                    }
                    .opacity(reduceMotion ? 1.0 : (pulse ? 0.55 : 1.0))
            }
        }
        .padding(.horizontal, DS.Spacing.pageMargin)
        .onAppear {
            guard !reduceMotion else { return }
            withAnimation(.easeInOut(duration: 0.95).repeatForever(autoreverses: true)) {
                pulse = true
            }
        }
    }
}
