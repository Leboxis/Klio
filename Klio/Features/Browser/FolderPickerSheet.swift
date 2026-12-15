import SwiftUI

struct FolderPickerSheet: View {
    @Environment(KlioStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let title: String
    let onSelect: (UInt64) -> Void

    @State private var stack: [(id: UInt64, name: String)] = [(1, "Racine")]
    @State private var folders: [FileItem] = []
    @State private var isLoading = false

    private var currentDir: (id: UInt64, name: String) {
        stack.last ?? (1, "Racine")
    }

    var body: some View {
        NavigationStack {
            List {
                if stack.count > 1 {
                    Button {
                        stack.removeLast()
                        Task { await loadFolders() }
                    } label: {
                        Label("Dossier parent", systemImage: "arrow.uturn.backward")
                    }
                }

                if isLoading {
                    ProgressView("Chargement…")
                } else if folders.isEmpty {
                    Text("Aucun sous-dossier ici")
                        .foregroundStyle(.secondary)
                } else {
                    ForEach(folders, id: \.id) { folder in
                        Button {
                            stack.append((folder.id, folder.name))
                            Task { await loadFolders() }
                        } label: {
                            HStack {
                                Image(systemName: "folder.fill")
                                    .foregroundStyle(folder.color.map { Color(klioHex: $0) } ?? DS.Surface.accent)
                                Text(folder.name)
                                    .foregroundStyle(.primary)
                                Spacer()
                                Image(systemName: "chevron.right")
                                    .font(.caption)
                                    .foregroundStyle(.tertiary)
                            }
                        }
                    }
                }
            }
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Annuler") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Ici (\(currentDir.name))") {
                        onSelect(currentDir.id)
                        dismiss()
                    }
                }
            }
            .task { await loadFolders() }
        }
        .presentationDetents([.medium, .large])
    }

    private func loadFolders() async {
        isLoading = true
        defer { isLoading = false }
        if let page = try? await store.engine.listDirectory(
            dirId: currentDir.id,
            cursor: nil,
            limit: 200,
            orderBy: "name",
            orderDir: "asc"
        ) {
            folders = page.files.filter { $0.kind == "dir" }
        }
    }
}
