import SwiftUI

struct TagsTabView: View {
    @Environment(KlioStore.self) private var store

    @State private var selectedTagIds: Set<UInt64> = []
    @State private var matchAllTags = true
    @State private var showCreateSheet = false
    @State private var newTagName = ""
    @State private var newTagColor = "#389BFF"
    @State private var editTarget: Category?
    @State private var openIntersection = false

    private let palette = ["#389BFF", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#06B6D4", "#64748B"]

    var body: some View {
        NavigationStack {
            ZStack(alignment: .bottom) {
                DS.Surface.canvas.ignoresSafeArea()

                ScrollView {
                    LazyVStack(spacing: 16) {
                        if !selectedTagIds.isEmpty {
                            intersectionBar
                        }

                        if store.categories.isEmpty {
                            ContentUnavailableView(
                                "Aucun tag kDrive",
                                systemImage: "tag",
                                description: Text("Créez un tag pour organiser vos photos, vidéos et documents.")
                            )
                            .padding(.top, 48)
                        } else {
                            VStack(spacing: 0) {
                                ForEach(Array(store.categories.enumerated()), id: \.element.id) { index, cat in
                                    tagRow(cat)
                                    if index < store.categories.count - 1 {
                                        Divider()
                                            .overlay(DS.Surface.hairline)
                                            .padding(.leading, 48)
                                    }
                                }
                            }
                            .panelSurface()
                            .padding(.horizontal, DS.Spacing.pageMargin)
                        }
                    }
                    .padding(.top, 8)
                    .padding(.bottom, 28)
                }
                .refreshable {
                    if let fresh = try? await store.engine.listCategories() {
                        store.categories = fresh
                    }
                }
            }
            .navigationTitle("Tags")
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    if !selectedTagIds.isEmpty {
                        Button("Effacer") {
                            selectedTagIds.removeAll()
                        }
                    }
                    Button {
                        newTagName = ""
                        newTagColor = palette.first ?? "#389BFF"
                        showCreateSheet = true
                    } label: {
                        Image(systemName: "plus")
                    }
                }
            }
            .navigationDestination(for: CategoryRoute.self) { route in
                DirectoryBrowserView(source: .category(id: route.id, name: route.name), store: store)
            }
            .navigationDestination(isPresented: $openIntersection) {
                DirectoryBrowserView(
                    source: .categoriesIntersection(ids: Array(selectedTagIds).sorted(), matchAll: matchAllTags),
                    store: store
                )
            }
            .sheet(isPresented: $showCreateSheet) {
                categoryEditorSheet(title: "Nouveau tag", initialName: "", initialColor: "#389BFF") { name, color in
                    Task {
                        do {
                            let created = try await store.engine.createCategory(name: name, color: color)
                            store.categories.append(created)
                        } catch {
                            store.showError("Création impossible", error: error)
                        }
                    }
                }
            }
            .sheet(item: $editTarget) { cat in
                categoryEditorSheet(
                    title: "Modifier le tag",
                    initialName: cat.name,
                    initialColor: cat.color ?? "#389BFF"
                ) { name, color in
                    Task {
                        do {
                            let updated = try await store.engine.updateCategory(catId: cat.id, name: name, color: color)
                            if let idx = store.categories.firstIndex(where: { $0.id == cat.id }) {
                                store.categories[idx] = updated
                            }
                        } catch {
                            store.showError("Modification impossible", error: error)
                        }
                    }
                }
            }
        }
    }

    private var intersectionBar: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("\(selectedTagIds.count) tag\(selectedTagIds.count > 1 ? "s" : "") sélectionné\(selectedTagIds.count > 1 ? "s" : "")")
                    .font(.subheadline.weight(.semibold))
                    .monospacedDigit()
                Spacer()
                DSSegmentedPicker(
                    selection: $matchAllTags,
                    options: [
                        (true, "ET (tous)", nil),
                        (false, "OU (au moins un)", nil),
                    ]
                )
                .frame(width: 200)
            }

            Button {
                openIntersection = true
            } label: {
                Label("Explorer l'intersection", systemImage: "magnifyingglass")
                    .font(.subheadline.weight(.semibold))
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
        }
        .padding(12)
        .panelSurface()
        .padding(.horizontal, DS.Spacing.pageMargin)
    }

    private func tagRow(_ cat: Category) -> some View {
        let isPicked = selectedTagIds.contains(cat.id)
        return HStack(spacing: 12) {
            Button {
                if isPicked {
                    selectedTagIds.remove(cat.id)
                } else {
                    selectedTagIds.insert(cat.id)
                }
            } label: {
                Image(systemName: isPicked ? "checkmark.circle.fill" : "circle")
                    .font(.title3)
                    .foregroundStyle(isPicked ? DS.Surface.accent : Color.secondary)
            }
            .buttonStyle(.plain)

            NavigationLink(value: CategoryRoute(id: cat.id, name: cat.name)) {
                HStack(spacing: 10) {
                    Circle()
                        .fill(Color(klioHex: cat.color ?? "#389BFF"))
                        .frame(width: 11, height: 11)
                    Text(cat.name)
                        .font(.body.weight(.medium))
                        .foregroundStyle(.primary)
                    Spacer()
                    if let uses = cat.userUses {
                        Text("\(uses)")
                            .font(.caption.weight(.medium))
                            .monospacedDigit()
                            .foregroundStyle(.secondary)
                    }
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.tertiary)
                }
                .padding(.vertical, 12)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
        .padding(.horizontal, 14)
        .contextMenu {
            Button { editTarget = cat } label: {
                Label("Modifier", systemImage: "pencil")
            }
            if !cat.isPredefined {
                Button(role: .destructive) {
                    Task {
                        do {
                            try await store.engine.deleteCategory(catId: cat.id)
                            store.categories.removeAll { $0.id == cat.id }
                            selectedTagIds.remove(cat.id)
                        } catch {
                            store.showError("Suppression impossible", error: error)
                        }
                    }
                } label: {
                    Label("Supprimer", systemImage: "trash")
                }
            }
        }
    }

    private func categoryEditorSheet(
        title: String,
        initialName: String,
        initialColor: String,
        onSave: @escaping (String, String) -> Void
    ) -> some View {
        TagEditorFormSheet(title: title, initialName: initialName, initialColor: initialColor, palette: palette, onSave: onSave)
    }
}

private struct CategoryRoute: Hashable {
    let id: UInt64
    let name: String
}

private struct TagEditorFormSheet: View {
    let title: String
    @State var name: String
    @State var color: String
    let palette: [String]
    let onSave: (String, String) -> Void
    @Environment(\.dismiss) private var dismiss

    init(title: String, initialName: String, initialColor: String, palette: [String], onSave: @escaping (String, String) -> Void) {
        self.title = title
        _name = State(initialValue: initialName)
        _color = State(initialValue: initialColor)
        self.palette = palette
        self.onSave = onSave
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Nom") {
                    TextField("Nom du tag", text: $name)
                }
                Section("Couleur") {
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 4), spacing: 14) {
                        ForEach(palette, id: \.self) { hex in
                            Button {
                                color = hex
                            } label: {
                                Circle()
                                    .fill(Color(klioHex: hex))
                                    .frame(width: 34, height: 34)
                                    .overlay {
                                        if color.caseInsensitiveCompare(hex) == .orderedSame {
                                            Image(systemName: "checkmark")
                                                .font(.caption.weight(.bold))
                                                .foregroundStyle(.white)
                                        }
                                    }
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.vertical, 6)
                }
            }
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Annuler") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Enregistrer") {
                        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
                        guard !trimmed.isEmpty else { return }
                        onSave(trimmed, color)
                        dismiss()
                    }
                    .disabled(name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
        .presentationDetents([.medium])
    }
}

struct QuickTagsSheet: View {
    @Environment(KlioStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let file: FileItem
    let onChanged: ([UInt64]) -> Void

    @State private var activeIds: Set<UInt64>
    @State private var busyId: UInt64?

    init(file: FileItem, onChanged: @escaping ([UInt64]) -> Void) {
        self.file = file
        self.onChanged = onChanged
        _activeIds = State(initialValue: Set(file.categoryIds))
    }

    var body: some View {
        NavigationStack {
            List {
                ForEach(store.categories, id: \.id) { cat in
                    let has = activeIds.contains(cat.id)
                    Button {
                        toggle(cat.id, assign: !has)
                    } label: {
                        HStack(spacing: 12) {
                            Circle()
                                .fill(Color(klioHex: cat.color ?? "#389BFF"))
                                .frame(width: 10, height: 10)
                            Text(cat.name)
                                .foregroundStyle(.primary)
                            Spacer()
                            if busyId == cat.id {
                                ProgressView().controlSize(.small)
                            } else if has {
                                Image(systemName: "checkmark")
                                    .font(.callout.weight(.semibold))
                                    .foregroundStyle(DS.Surface.accent)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Tags · \(file.name)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Terminé") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium, .large])
    }

    private func toggle(_ catId: UInt64, assign: Bool) {
        busyId = catId
        Task {
            do {
                try await store.engine.setFileCategory(fileId: file.id, catId: catId, assign: assign)
                if assign { activeIds.insert(catId) } else { activeIds.remove(catId) }
                onChanged(Array(activeIds))
            } catch {
                store.showError("Tag impossible", error: error)
            }
            busyId = nil
        }
    }
}

struct BulkTagsSheet: View {
    @Environment(KlioStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let fileIds: [UInt64]
    let onDone: () -> Void

    var body: some View {
        NavigationStack {
            List {
                ForEach(store.categories, id: \.id) { cat in
                    HStack {
                        Circle()
                            .fill(Color(klioHex: cat.color ?? "#389BFF"))
                            .frame(width: 10, height: 10)
                        Text(cat.name)
                        Spacer()
                        Button("Ajouter") {
                            Task {
                                try? await store.engine.setFilesCategory(fileIds: fileIds, catId: cat.id, assign: true)
                                onDone()
                                dismiss()
                            }
                        }
                        .buttonStyle(.bordered)
                        .controlSize(.small)
                    }
                }
            }
            .navigationTitle("Taguer \(fileIds.count) éléments")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Fermer") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium])
    }
}
