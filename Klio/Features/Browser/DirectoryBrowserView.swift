import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

struct DirectoryDestination: Hashable {
    let id: UInt64
    let title: String
    let isTrashed: Bool
}

struct DirectoryBrowserView: View {
    @Environment(KlioStore.self) private var store
    @State private var vm: FileBrowserViewModel
    @State private var pathDestination: DirectoryDestination?
    @State private var docPreviewFile: FileItem?

    // Modals & pickers
    @State private var showNewFolderAlert = false
    @State private var newFolderName = ""
    @State private var newFolderColor = "#389BFF"
    @State private var showNewFileAlert = false
    @State private var newFileName = ""
    @State private var newFileType = "txt"
    @State private var renameTarget: FileItem?
    @State private var renameText = ""
    @State private var tagTarget: FileItem?
    @State private var bulkTagSheet = false
    @State private var showPhotoPicker = false
    @State private var selectedPhotos: [PhotosPickerItem] = []
    @State private var showFileImporter = false
    @State private var confirmEmptyTrash = false
    @State private var moveDestinationParent: FileItem?

    init(source: BrowserSource, store: KlioStore) {
        _vm = State(initialValue: FileBrowserViewModel(source: source, store: store))
    }

    var body: some View {
        @Bindable var bindStore = store
        @Bindable var bindVM = vm
        ZStack(alignment: .bottom) {
            DS.Surface.canvas.ignoresSafeArea()

            ScrollView {
                LazyVStack(spacing: 12, pinnedViews: []) {
                    controlsStrip
                    if vm.hasMore && !vm.isFullIndexLoaded, case .directory = vm.source {
                        largeFolderBanner
                    }

                    if vm.isLoading && vm.visibleItems.isEmpty {
                        SkeletonGridView(columns: store.gridColumns)
                    } else if let err = vm.errorMessage, vm.visibleItems.isEmpty {
                        ContentUnavailableView {
                            Label("Chargement interrompu", systemImage: "exclamationmark.triangle")
                        } description: {
                            Text(err)
                        } actions: {
                            Button("Réessayer") {
                                Task { await vm.reload(forceNetwork: true) }
                            }
                            .buttonStyle(.borderedProminent)
                        }
                        .padding(.top, 48)
                    } else if vm.visibleItems.isEmpty {
                        ContentUnavailableView(
                            vm.searchText.isEmpty ? "Dossier vide" : "Aucun résultat",
                            systemImage: vm.searchText.isEmpty ? "folder" : "magnifyingglass",
                            description: Text(vm.searchText.isEmpty
                                ? "Ajoutez des médias ou créez un dossier."
                                : "Aucun élément ne correspond à « \(vm.searchText) ».")
                        )
                        .padding(.top, 48)
                    } else if store.presentationMode == .grid {
                        gridBody
                    } else {
                        listBody
                    }

                    if vm.isLoadingMore {
                        ProgressView("Chargement…")
                            .padding(.vertical, 16)
                    }
                }
                .padding(.bottom, vm.isSelecting ? 84 : 24)
            }
            .refreshable {
                await vm.reload(forceNetwork: true)
            }

            if vm.isSelecting && !vm.selectedIds.isEmpty {
                bulkActionBar
            }
        }
        .navigationTitle(vm.source.title)
        .navigationBarTitleDisplayMode(.inline)
        .searchable(text: $bindVM.searchText, placement: .navigationBarDrawer(displayMode: .automatic), prompt: "Rechercher dans kDrive…")
        .toolbar { toolbarItems }
        .navigationDestination(item: $pathDestination) { dest in
            DirectoryBrowserView(
                source: dest.isTrashed
                    ? .trashedDirectory(id: dest.id, title: dest.title)
                    : .directory(id: dest.id, title: dest.title),
                store: store
            )
        }
        .sheet(item: $docPreviewFile) { file in
            DocumentQuickView(file: file)
        }
        .sheet(item: $tagTarget) { file in
            QuickTagsSheet(file: file) { updatedIds in
                if let idx = vm.rawItems.firstIndex(where: { $0.id == file.id }) {
                    vm.rawItems[idx].categoryIds = updatedIds
                    vm.recomputeVisible()
                }
            }
        }
        .sheet(isPresented: $bulkTagSheet) {
            BulkTagsSheet(fileIds: Array(vm.selectedIds)) {
                Task { await vm.reload(forceNetwork: true) }
            }
        }
        .sheet(item: $moveDestinationParent) { file in
            FolderPickerSheet(title: "Déplacer « \(file.name) »") { destDirId in
                Task {
                    do {
                        let res = try await store.engine.moveFile(fileId: file.id, destDirId: destDirId, conflict: "rename")
                        vm.removeLocally(fileId: file.id)
                        store.presentUndo(cancelId: res.cancelId, validUntil: res.validUntil, message: "Déplacé")
                    } catch {
                        store.showError("Déplacement impossible", error: error)
                    }
                }
            }
        }
        .photosPicker(isPresented: $showPhotoPicker, selection: $selectedPhotos, maxSelectionCount: 25, matching: .any(of: [.images, .videos]))
        .onChange(of: selectedPhotos) { _, items in
            guard !items.isEmpty, let dirId = vm.source.directoryId else { return }
            let picked = items
            selectedPhotos = []
            Task { await uploadPickedPhotos(picked, to: dirId) }
        }
        .fileImporter(isPresented: $showFileImporter, allowedContentTypes: [.item], allowsMultipleSelection: true) { res in
            guard let dirId = vm.source.directoryId else { return }
            if case .success(let urls) = res {
                for url in urls {
                    store.enqueueUpload(url: url, parentId: dirId)
                }
            }
        }
        .alert("Nouveau dossier", isPresented: $showNewFolderAlert) {
            TextField("Nom du dossier", text: $newFolderName)
            Button("Créer") { createFolder() }
            Button("Annuler", role: .cancel) { newFolderName = "" }
        }
        .alert("Nouveau fichier", isPresented: $showNewFileAlert) {
            TextField("Nom (sans extension)", text: $newFileName)
            Button("Créer .\(newFileType)") { createFile() }
            Button("Annuler", role: .cancel) { newFileName = "" }
        }
        .alert("Renommer", isPresented: Binding(
            get: { renameTarget != nil },
            set: { if !$0 { renameTarget = nil } }
        )) {
            TextField("Nouveau nom", text: $renameText)
            Button("Enregistrer") { performRename() }
            Button("Annuler", role: .cancel) { renameTarget = nil }
        }
        .confirmationDialog("Vider définitivement la corbeille ?", isPresented: $confirmEmptyTrash, titleVisibility: .visible) {
            Button("Vider la corbeille", role: .destructive) {
                Task {
                    try? await store.engine.emptyTrash()
                    await vm.reload(forceNetwork: true)
                    store.trashCount = try? await store.engine.getTrashCount()
                }
            }
            Button("Annuler", role: .cancel) {}
        }
        .task(id: store.dataRevision) {
            await vm.reload(forceNetwork: false)
        }
    }

    // MARK: - Subviews

    private var controlsStrip: some View {
        VStack(spacing: 8) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(MediaTypeFilter.allCases) { filter in
                        let active = vm.mediaFilter == filter
                        Button {
                            withAnimation(Motion.animation(DS.Spring.snappy)) {
                                vm.mediaFilter = filter
                            }
                        } label: {
                            Text(filter.label)
                                .font(.footnote.weight(active ? .semibold : .medium))
                                .foregroundStyle(active ? Color.white : Color.primary)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 6)
                                .background(
                                    active ? DS.Surface.accent : DS.Surface.tray,
                                    in: Capsule()
                                )
                                .overlay {
                                    if !active {
                                        Capsule().strokeBorder(DS.Surface.hairline, lineWidth: 1)
                                    }
                                }
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, DS.Spacing.pageMargin)
            }

            HStack(spacing: 10) {
                Text("\(vm.visibleItems.count) élément\(vm.visibleItems.count > 1 ? "s" : "")")
                    .font(.caption.weight(.medium))
                    .monospacedDigit()
                    .foregroundStyle(.secondary)

                Spacer()

                if !vm.visibleMediaFiles.isEmpty {
                    Button {
                        Task { await vm.pickRandomAndOpen() }
                    } label: {
                        Label("Hasard", systemImage: "shuffle")
                            .font(.caption.weight(.semibold))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 5)
                            .background(DS.Surface.tray, in: Capsule())
                            .overlay { Capsule().strokeBorder(DS.Surface.hairline, lineWidth: 1) }
                    }
                    .buttonStyle(.plain)
                }

                if store.presentationMode == .grid {
                    Menu {
                        ForEach([2, 3, 4], id: \.self) { cols in
                            Button {
                                store.gridColumns = cols
                            } label: {
                                Label("\(cols) colonnes", systemImage: store.gridColumns == cols ? "checkmark" : "square.grid.2x2")
                            }
                        }
                    } label: {
                        Text("\(store.gridColumns) col")
                            .font(.caption.weight(.semibold))
                            .monospacedDigit()
                            .padding(.horizontal, 9)
                            .padding(.vertical, 5)
                            .background(DS.Surface.tray, in: Capsule())
                            .overlay { Capsule().strokeBorder(DS.Surface.hairline, lineWidth: 1) }
                    }
                }

                DSSegmentedPicker(
                    selection: Binding(
                        get: { store.presentationMode },
                        set: { store.presentationMode = $0 }
                    ),
                    options: [
                        (.grid, "Grille", "square.grid.2x2"),
                        (.list, "Liste", "list.bullet"),
                    ]
                )
                .frame(width: 164)
            }
            .padding(.horizontal, DS.Spacing.pageMargin)
        }
        .padding(.top, 4)
    }

    private var largeFolderBanner: some View {
        HStack(spacing: 10) {
            Image(systemName: "bolt.horizontal.fill")
                .foregroundStyle(DS.Surface.accent)
            Text("Grand dossier détecté : pré-indexer tout pour filtrer instantanément à 120 Hz.")
                .font(.caption)
                .foregroundStyle(.secondary)
            Spacer()
            Button {
                Task { await vm.loadFullDirectoryIndex() }
            } label: {
                if vm.isIndexingFullFolder {
                    ProgressView().controlSize(.small)
                } else {
                    Text("Tout charger")
                        .font(.caption.weight(.semibold))
                }
            }
            .buttonStyle(.bordered)
            .controlSize(.small)
        }
        .padding(10)
        .panelSurface(radius: DS.Radius.card)
        .padding(.horizontal, DS.Spacing.pageMargin)
    }

    private var gridBody: some View {
        let cols = Array(repeating: GridItem(.flexible(), spacing: DS.Spacing.gridGap), count: store.gridColumns)
        let targetPx = store.gridColumns <= 2 ? 1200 : (store.gridColumns == 3 ? 800 : 540)
        return LazyVGrid(columns: cols, spacing: DS.Spacing.gridGap) {
            ForEach(Array(vm.visibleItems.enumerated()), id: \.element.id) { index, file in
                KlioGridCell(
                    file: file,
                    driveId: store.driveId,
                    isTrashed: vm.source.isTrash,
                    thumbMode: store.thumbQualityMode,
                    targetPixelSize: targetPx,
                    isSelecting: vm.isSelecting,
                    isSelected: vm.selectedIds.contains(file.id),
                    videoDuration: vm.videoMetaById[file.id]?.durationSecs,
                    categories: file.categoryIds.compactMap { store.category(for: $0) },
                    engine: store.engine,
                    onTap: { handleTap(file) },
                    onToggleFavorite: { toggleFav(file) },
                    onInspect: { store.inspectorFile = file },
                    onRename: {
                        renameText = file.name
                        renameTarget = file
                    },
                    onTrash: { trash(file) },
                    onTag: { tagTarget = file }
                )
                .equatable()
                .onAppear {
                    if index >= max(0, vm.visibleItems.count - 30) {
                        Task { await vm.loadNextPageIfNeeded(currentItem: file) }
                    }
                    if index % 8 == 0 {
                        let lookahead = Array(vm.visibleItems.dropFirst(index + 1).prefix(24))
                        ThumbnailLoader.shared.updatePrefetch(
                            engine: store.engine,
                            files: lookahead,
                            mode: store.thumbQualityMode,
                            isTrashed: vm.source.isTrash,
                            targetPixelSize: targetPx
                        )
                    }
                }
            }
        }
        .padding(.horizontal, DS.Spacing.pageMargin)
    }

    private var listBody: some View {
        LazyVStack(spacing: 0) {
            ForEach(Array(vm.visibleItems.enumerated()), id: \.element.id) { index, file in
                VStack(spacing: 0) {
                    KlioListRow(
                        file: file,
                        isTrashed: vm.source.isTrash,
                        thumbMode: store.thumbQualityMode,
                        isSelecting: vm.isSelecting,
                        isSelected: vm.selectedIds.contains(file.id),
                        videoDuration: vm.videoMetaById[file.id]?.durationSecs,
                        categories: file.categoryIds.compactMap { store.category(for: $0) },
                        engine: store.engine,
                        onTap: { handleTap(file) },
                        onToggleFavorite: { toggleFav(file) },
                        onInspect: { store.inspectorFile = file },
                        onRename: {
                            renameText = file.name
                            renameTarget = file
                        },
                        onTrash: { trash(file) },
                        onTag: { tagTarget = file }
                    )
                    .equatable()
                    Divider()
                        .overlay(DS.Surface.hairline)
                        .padding(.leading, 76)
                }
                .onAppear {
                    if index >= max(0, vm.visibleItems.count - 30) {
                        Task { await vm.loadNextPageIfNeeded(currentItem: file) }
                    }
                }
            }
        }
    }

    private var bulkActionBar: some View {
        HStack(spacing: 14) {
            Text("\(vm.selectedIds.count) sélectionné\(vm.selectedIds.count > 1 ? "s" : "")")
                .font(.footnote.weight(.semibold))
                .monospacedDigit()
            Spacer()
            Button {
                bulkTagSheet = true
            } label: {
                Image(systemName: "tag")
            }
            Button {
                Task { await downloadBulkArchive() }
            } label: {
                Image(systemName: "arrow.down.circle")
            }
            Button(role: .destructive) {
                Task { await trashSelected() }
            } label: {
                Image(systemName: "trash")
            }
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 12)
        .floatingChrome(Capsule(), interactive: true)
        .padding(.horizontal, DS.Spacing.pageMargin)
        .padding(.bottom, 10)
    }

    @ToolbarContentBuilder
    private var toolbarItems: some ToolbarContent {
        ToolbarItemGroup(placement: .topBarTrailing) {
            if vm.source == .special(.trash) && !vm.visibleItems.isEmpty {
                Button("Vider", role: .destructive) {
                    confirmEmptyTrash = true
                }
            }

            if !store.activeTransfers.isEmpty {
                Button {
                    store.showTransferSheet = true
                } label: {
                    Image(systemName: store.activeTransfers.contains { $0.status == "running" }
                          ? "arrow.up.arrow.down.circle.fill"
                          : "checkmark.circle")
                }
            }

            Menu {
                ForEach(FileSortField.allCases) { field in
                    Button {
                        vm.sortField = field
                    } label: {
                        Label(field.label, systemImage: vm.sortField == field ? "checkmark" : "arrow.up.arrow.down")
                    }
                }
                Divider()
                Button {
                    vm.sortDescending.toggle()
                } label: {
                    Label(vm.sortDescending ? "Décroissant" : "Croissant",
                          systemImage: vm.sortDescending ? "arrow.down" : "arrow.up")
                }
                Divider()
                Button {
                    withAnimation(Motion.animation(DS.Spring.snappy)) {
                        vm.isSelecting.toggle()
                        if !vm.isSelecting { vm.selectedIds.removeAll() }
                    }
                } label: {
                    Label(vm.isSelecting ? "Terminer la sélection" : "Sélectionner", systemImage: "checkmark.circle")
                }
            } label: {
                Image(systemName: "ellipsis.circle")
            }

            if let _ = vm.source.directoryId, !vm.source.isTrash {
                Menu {
                    Button { showPhotoPicker = true } label: {
                        Label("Importer photos / vidéos", systemImage: "photo.on.rectangle.angled")
                    }
                    Button { showFileImporter = true } label: {
                        Label("Importer fichiers", systemImage: "doc.badge.plus")
                    }
                    Divider()
                    Button { showNewFolderAlert = true } label: {
                        Label("Nouveau dossier", systemImage: "folder.badge.plus")
                    }
                    Button {
                        newFileType = "txt"
                        showNewFileAlert = true
                    } label: {
                        Label("Nouvelle note (.txt)", systemImage: "doc.plaintext")
                    }
                } label: {
                    Image(systemName: "plus")
                }
            }
        }
    }

    // MARK: - Actions

    private func handleTap(_ file: FileItem) {
        if vm.isSelecting {
            vm.toggleSelect(file.id)
            return
        }
        if file.kind == "dir" {
            pathDestination = DirectoryDestination(id: file.id, title: file.name, isTrashed: vm.source.isTrash)
        } else if file.mediaKind == .image || file.mediaKind == .animatedImage || file.mediaKind == .video {
            vm.openMediaViewer(startingAt: file)
        } else {
            docPreviewFile = file
        }
    }

    private func toggleFav(_ file: FileItem) {
        Task {
            if let updated = await store.toggleFavorite(file) {
                vm.applyLocalFavoriteUpdate(fileId: file.id, favorite: updated.isFavorite)
            }
        }
    }

    private func trash(_ file: FileItem) {
        Task {
            if await store.trashFile(file) {
                vm.removeLocally(fileId: file.id)
            }
        }
    }

    private func createFolder() {
        let name = newFolderName.trimmingCharacters(in: .whitespacesAndNewlines)
        newFolderName = ""
        guard !name.isEmpty, let dirId = vm.source.directoryId else { return }
        Task {
            do {
                _ = try await store.engine.createDirectory(parentId: dirId, name: name, color: newFolderColor)
                await vm.reload(forceNetwork: true)
            } catch {
                store.showError("Création impossible", error: error)
            }
        }
    }

    private func createFile() {
        let name = newFileName.trimmingCharacters(in: .whitespacesAndNewlines)
        newFileName = ""
        guard !name.isEmpty, let dirId = vm.source.directoryId else { return }
        Task {
            do {
                _ = try await store.engine.createEmptyFile(parentId: dirId, name: name, fileType: newFileType)
                await vm.reload(forceNetwork: true)
            } catch {
                store.showError("Création impossible", error: error)
            }
        }
    }

    private func performRename() {
        guard let target = renameTarget else { return }
        let newName = renameText.trimmingCharacters(in: .whitespacesAndNewlines)
        renameTarget = nil
        guard !newName.isEmpty, newName != target.name else { return }
        Task {
            do {
                let res = try await store.engine.renameFile(fileId: target.id, name: newName)
                store.presentUndo(cancelId: res.cancelId, validUntil: res.validUntil, message: "Renommé en « \(newName) »")
                await vm.reload(forceNetwork: true)
            } catch {
                store.showError("Renommage impossible", error: error)
            }
        }
    }

    private func trashSelected() async {
        let ids = Array(vm.selectedIds)
        for id in ids {
            if let item = vm.visibleItems.first(where: { $0.id == id }) {
                _ = await store.trashFile(item)
                vm.removeLocally(fileId: id)
            }
        }
        vm.isSelecting = false
    }

    private func downloadBulkArchive() async {
        let ids = Array(vm.selectedIds)
        guard !ids.isEmpty else { return }
        do {
            let archive = try await store.engine.buildArchive(fileIds: ids)
            if let url = URL(string: archive.downloadUrl) {
                await UIApplication.shared.open(url)
            }
        } catch {
            store.showError("Archive ZIP impossible", error: error)
        }
    }

    private func uploadPickedPhotos(_ items: [PhotosPickerItem], to dirId: UInt64) async {
        for (idx, item) in items.enumerated() {
            if let data = try? await item.loadTransferable(type: Data.self) {
                let ext = item.supportedContentTypes.first?.preferredFilenameExtension ?? "jpg"
                let name = "IMG_\(Int(Date().timeIntervalSince1970))_\(idx).\(ext)"
                let tmp = FileManager.default.temporaryDirectory.appendingPathComponent(name)
                try? data.write(to: tmp)
                store.enqueueUpload(url: tmp, parentId: dirId, customName: name)
            }
        }
    }
}
