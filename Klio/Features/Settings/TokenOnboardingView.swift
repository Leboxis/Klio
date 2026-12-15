import SwiftUI

struct TokenOnboardingView: View {
    @Environment(KlioStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var driveIdText: String
    @State private var tokenText = ""
    @State private var isConnecting = false
    @State private var errorMessage: String?

    init(initialDriveId: UInt64 = 871_043) {
        _driveIdText = State(initialValue: String(initialDriveId))
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 12) {
                            Image(systemName: "externaldrive.fill.badge.icloud")
                                .font(.system(size: 30, weight: .semibold))
                                .foregroundStyle(DS.Surface.accent)
                            Text("Klio")
                                .pageTitleStyle()
                        }
                        Text("Client personnel Infomaniak kDrive 120 Hz. Saisissez votre jeton d'API personnel pour accéder au Drive \(driveIdText).")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                    .padding(.top, 24)

                    VStack(alignment: .leading, spacing: 14) {
                        SectionOverline(title: "Connexion kDrive")

                        VStack(alignment: .leading, spacing: 6) {
                            Text("Numéro de Drive")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.secondary)
                            TextField("871043", text: $driveIdText)
                                .keyboardType(.numberPad)
                                .font(.body.monospacedDigit())
                                .padding(12)
                                .background(DS.Surface.tray, in: RoundedRectangle(cornerRadius: DS.Radius.inner, style: .continuous))
                                .overlay {
                                    RoundedRectangle(cornerRadius: DS.Radius.inner, style: .continuous)
                                        .strokeBorder(DS.Surface.control, lineWidth: 1)
                                }
                        }

                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text("Jeton API Infomaniak (Bearer)")
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(.secondary)
                                Spacer()
                                Button("Coller") {
                                    if let pasted = UIPasteboard.general.string {
                                        tokenText = pasted.trimmingCharacters(in: .whitespacesAndNewlines)
                                    }
                                }
                                .font(.caption.weight(.semibold))
                            }

                            SecureField("Collez votre token kDrive…", text: $tokenText)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .padding(12)
                                .background(DS.Surface.tray, in: RoundedRectangle(cornerRadius: DS.Radius.inner, style: .continuous))
                                .overlay {
                                    RoundedRectangle(cornerRadius: DS.Radius.inner, style: .continuous)
                                        .strokeBorder(DS.Surface.control, lineWidth: 1)
                                }
                        }

                        if let errorMessage {
                            HStack(spacing: 8) {
                                Image(systemName: "exclamationmark.triangle.fill")
                                    .foregroundStyle(DS.Status.errorInk)
                                Text(errorMessage)
                                    .font(.caption)
                                    .foregroundStyle(DS.Status.errorInk)
                            }
                            .padding(10)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(DS.Status.errorFill, in: RoundedRectangle(cornerRadius: DS.Radius.inner, style: .continuous))
                        }

                        Button {
                            Task { await connect() }
                        } label: {
                            HStack {
                                if isConnecting {
                                    ProgressView().tint(.white)
                                }
                                Text(isConnecting ? "Connexion au Drive…" : "Connecter le Drive")
                                    .font(.headline)
                            }
                            .frame(maxWidth: .infinity, minHeight: 46)
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(isConnecting || tokenText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }
                    .padding(16)
                    .panelSurface()
                }
                .padding(.horizontal, DS.Spacing.pageMargin)
            }
            .canvasBackground()
        }
    }

    private func connect() async {
        isConnecting = true
        errorMessage = nil
        defer { isConnecting = false }
        let did = UInt64(driveIdText.trimmingCharacters(in: .whitespacesAndNewlines)) ?? 871_043
        do {
            try await store.configureCredentials(token: tokenText, driveId: did)
            dismiss()
        } catch {
            errorMessage = (error as? KlioError)?.friendlyMessage ?? error.localizedDescription
        }
    }
}
