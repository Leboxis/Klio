import SwiftUI

struct TransferSheet: View {
    @Environment(KlioStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                if store.activeTransfers.isEmpty {
                    ContentUnavailableView("Aucun transfert", systemImage: "arrow.up.arrow.down")
                } else {
                    ForEach(store.activeTransfers, id: \.id) { tx in
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Image(systemName: tx.kind == "upload" ? "arrow.up.circle.fill" : "arrow.down.circle.fill")
                                    .foregroundStyle(DS.Surface.accent)
                                Text(tx.name)
                                    .font(.subheadline.weight(.medium))
                                    .lineLimit(1)
                                Spacer()
                                StatusPill(
                                    text: statusLabel(tx.status),
                                    kind: tx.status == "done" ? .ok : (tx.status == "error" ? .error : .neutral)
                                )
                            }

                            if tx.status == "running" {
                                ProgressView(value: Double(tx.loaded), total: Double(max(1, tx.total)))
                                HStack {
                                    Text("\(ByteCountFormatter.string(fromByteCount: Int64(tx.loaded), countStyle: .file)) / \(ByteCountFormatter.string(fromByteCount: Int64(tx.total), countStyle: .file))")
                                        .font(.caption2)
                                        .monospacedDigit()
                                        .foregroundStyle(.secondary)
                                    Spacer()
                                    Button("Annuler", role: .destructive) {
                                        _ = store.engine.cancelTransfer(id: tx.id)
                                        store.refreshTransfers()
                                    }
                                    .font(.caption.weight(.semibold))
                                }
                            } else if let err = tx.error {
                                Text(err)
                                    .font(.caption)
                                    .foregroundStyle(DS.Status.errorInk)
                            }
                        }
                        .padding(.vertical, 4)
                    }
                }
            }
            .navigationTitle("Transferts")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    if !store.activeTransfers.isEmpty {
                        Button("Effacer terminés") {
                            store.engine.clearFinishedTransfers()
                            store.refreshTransfers()
                        }
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Fermer") { dismiss() }
                }
            }
            .onAppear { store.refreshTransfers() }
        }
        .presentationDetents([.medium, .large])
    }

    private func statusLabel(_ status: String) -> String {
        switch status {
        case "running": return "En cours"
        case "done": return "Terminé"
        case "cancelled": return "Annulé"
        default: return "Erreur"
        }
    }
}
