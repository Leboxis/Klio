import Foundation
import Observation
import SwiftUI

enum FileSortField: String, CaseIterable, Identifiable {
    case defaultOrder = "default"
    case lastModified = "last_modified_at"
    case name = "name"
    case size = "size"
    case addedAt = "added_at"

    var id: String { rawValue }

    var label: String {
        switch self {
        case .defaultOrder: return "Par défaut"
        case .lastModified: return "Date de modification"
        case .name: return "Nom"
        case .size: return "Taille"
        case .addedAt: return "Date d'ajout"
        }
    }
}

enum MediaTypeFilter: String, CaseIterable, Identifiable {
    case all
    case photos
    case videos
    case audio
    case documents

    var id: String { rawValue }

    var label: String {
        switch self {
        case .all: return "Tout"
        case .photos: return "Photos"
        case .videos: return "Vidéos"
        case .audio: return "Audio"
        case .documents: return "Documents"
        }
    }

    var apiTypes: [String] {
        switch self {
        case .all: return []
        case .photos: return ["image"]
        case .videos: return ["video"]
        case .audio: return ["audio"]
        case .documents: return ["pdf", "text", "presentation", "spreadsheet", "archive"]
        }
    }

    func matches(_ file: FileItem) -> Bool {
        switch self {
        case .all:
            return true
        case .photos:
            return file.mediaKind == .image || file.mediaKind == .animatedImage
        case .videos:
            return file.mediaKind == .video
        case .audio:
            return file.mediaKind == .audio
        case .documents:
            return matchesDocument(file.mediaKind)
        }
    }

    private func matchesDocument(_ kind: MediaKind) -> Bool {
        switch kind {
        case .pdf, .text, .document, .archive, .other:
            return true
        case .folder, .image, .animatedImage, .video, .audio:
            return false
        }
    }
}

enum BrowserSource: Equatable {
    case directory(id: UInt64, title: String)
    case special(SpecialCollection)
    case category(id: UInt64, name: String)
    case categoriesIntersection(ids: [UInt64], matchAll: Bool)
    case trashedDirectory(id: UInt64, title: String)

    var title: String {
        switch self {
        case .directory(_, let t): return t
        case .special(let c):
            switch c {
            case .favorites: return "Favoris"
            case .recents: return "Récents"
            case .lastModified: return "Modifiés récemment"
            case .largest: return "Plus gros fichiers"
            case .mostVersions: return "Plus versionnés"
            case .sharedWithMe: return "Partagés avec moi"
            case .myShared: return "Mes partages"
            case .links: return "Liens publics"
            case .dropboxes: return "Boîtes de dépôt"
            case .trash: return "Corbeille"
            }
        case .category(_, let name): return name
        case .categoriesIntersection: return "Tags croisés"
        case .trashedDirectory(_, let t): return t
        }
    }

    var isTrash: Bool {
        switch self {
        case .special(.trash), .trashedDirectory: return true
        default: return false
        }
    }

    var directoryId: UInt64? {
        switch self {
        case .directory(let id, _): return id
        case .trashedDirectory(let id, _): return id
        default: return nil
        }
    }
}

@Observable
@MainActor
final class FileBrowserViewModel {
    let source: BrowserSource
    private let store: KlioStore

    var rawItems: [FileItem] = []
    var visibleItems: [FileItem] = []
    var videoMetaById: [UInt64: VideoMeta] = [:]

    var isLoading = false
    var isLoadingMore = false
    var isIndexingFullFolder = false
    var isFullIndexLoaded = false
    var hasMore = false
    var cursor: String?
    var errorMessage: String?

    var searchText = "" {
        didSet { scheduleSearchOrFilter() }
    }
    var mediaFilter: MediaTypeFilter = .all {
        didSet {
            recomputeVisible()
            if !searchText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                scheduleSearchOrFilter()
            }
        }
    }
    var sortField: FileSortField = .defaultOrder {
        didSet { Task { await reload(forceNetwork: true) } }
    }
    var sortDescending = true {
        didSet { Task { await reload(forceNetwork: true) } }
    }

    // Multi-selection for bulk actions
    var isSelecting = false
    var selectedIds: Set<UInt64> = []

    // Remote search results when query is non-empty
    private var serverSearchResults: [FileItem]?
    private var searchTask: Task<Void, Never>?
    private var loadGeneration = 0

    init(source: BrowserSource, store: KlioStore) {
        self.source = source
        self.store = store
        loadInstantFromCache()
    }

    func loadInstantFromCache() {
        switch source {
        case .directory(let id, _):
            if let cached = try? store.engine.cachedDirectoryFiles(
                dirId: id,
                orderBy: sortField.rawValue,
                desc: sortDescending
            ), !cached.isEmpty {
                rawItems = cached
                recomputeVisible()
            }
        case .special(let col):
            let key = String(describing: col).lowercased()
            if let cached = try? store.engine.cachedSpecialView(key: key), !cached.files.isEmpty {
                rawItems = cached.files
                cursor = cached.cursor
                hasMore = cached.hasMore
                recomputeVisible()
            }
        default:
            break
        }
    }

    func reload(forceNetwork: Bool = false) async {
        guard store.hasToken else { return }
        if !forceNetwork && rawItems.isEmpty {
            loadInstantFromCache()
        }
        loadGeneration += 1
        let gen = loadGeneration
        isLoading = rawItems.isEmpty
        errorMessage = nil
        isFullIndexLoaded = false

        do {
            let page = try await fetchPage(cursor: nil, limit: 250)
            guard gen == loadGeneration else { return }
            rawItems = page.files
            cursor = page.cursor
            hasMore = page.hasMore
            isLoading = false
            recomputeVisible()
            hydrateVideoMeta(for: Array(page.files.prefix(40)))
        } catch {
            guard gen == loadGeneration else { return }
            isLoading = false
            errorMessage = error.localizedDescription
        }
    }

    func loadNextPageIfNeeded(currentItem: FileItem) async {
        guard hasMore, !isLoadingMore, !isLoading, serverSearchResults == nil else { return }
        guard let idx = visibleItems.firstIndex(where: { $0.id == currentItem.id }),
              idx >= max(0, visibleItems.count - 30) else {
            return
        }
        await loadNextPage()
    }

    @discardableResult
    func loadNextPage() async -> [FileItem] {
        guard hasMore, !isLoadingMore, let cur = cursor else { return [] }
        isLoadingMore = true
        let gen = loadGeneration
        defer { isLoadingMore = false }

        do {
            let page = try await fetchPage(cursor: cur, limit: 250)
            guard gen == loadGeneration else { return [] }
            let existing = Set(rawItems.map(\.id))
            let fresh = page.files.filter { !existing.contains($0.id) }
            rawItems.append(contentsOf: fresh)
            cursor = page.cursor
            hasMore = page.hasMore
            recomputeVisible()
            hydrateVideoMeta(for: Array(fresh.prefix(40)))
            return visibleMediaFiles
        } catch {
            errorMessage = error.localizedDescription
            return []
        }
    }

    /// Loads up to 25,000 items into Rust RAM + redb cache for instant local filtering/sorting on massive media folders.
    func loadFullDirectoryIndex() async {
        guard case .directory(let dirId, _) = source, !isIndexingFullFolder else { return }
        isIndexingFullFolder = true
        defer { isIndexingFullFolder = false }
        do {
            let all = try await store.engine.ensureFullDirectoryIndex(dirId: dirId, forceRefresh: true)
            rawItems = all
            hasMore = false
            cursor = nil
            isFullIndexLoaded = true
            recomputeVisible()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func fetchPage(cursor: String?, limit: UInt32) async throws -> PagedFiles {
        let ob = sortField == .defaultOrder ? "default" : sortField.rawValue
        let od = sortDescending ? "desc" : "asc"

        switch source {
        case .directory(let id, _):
            return try await store.engine.listDirectory(
                dirId: id,
                cursor: cursor,
                limit: limit,
                orderBy: ob,
                orderDir: od
            )
        case .special(let col):
            return try await store.engine.listSpecialCollection(
                collection: col,
                cursor: cursor,
                limit: limit,
                orderBy: sortField == .defaultOrder ? nil : ob,
                orderDir: sortField == .defaultOrder ? nil : od
            )
        case .category(let id, _):
            return try await store.engine.listCategoryFiles(catId: id, cursor: cursor, limit: limit)
        case .categoriesIntersection(let ids, let matchAll):
            let filter = SearchFilter(
                query: nil,
                scope: nil,
                directoryId: nil,
                categoryIds: ids,
                categoryModeAnd: matchAll,
                types: mediaFilter.apiTypes,
                extensions: [],
                modifiedAt: nil,
                modifiedAfter: nil,
                modifiedBefore: nil,
                orderBy: sortField == .lastModified ? "last_modified_at" : nil,
                orderDir: od,
                target: .all
            )
            return try await store.engine.searchFiles(filter: filter, cursor: cursor, limit: limit)
        case .trashedDirectory(let id, _):
            return try await store.engine.listTrashDirectory(dirId: id, cursor: cursor, limit: limit)
        }
    }

    private func scheduleSearchOrFilter() {
        searchTask?.cancel()
        let q = searchText.trimmingCharacters(in: .whitespacesAndNewlines)
        if q.isEmpty {
            serverSearchResults = nil
            recomputeVisible()
            return
        }
        recomputeVisible()
        guard q.count >= 2 else { return }
        searchTask = Task {
            try? await Task.sleep(for: .milliseconds(260))
            guard !Task.isCancelled else { return }
            let target: SearchTarget
            switch source {
            case .special(.favorites): target = .favorites
            case .special(.trash), .trashedDirectory: target = .trash
            case .special(.links): target = .links
            case .special(.dropboxes): target = .dropboxes
            case .special(.sharedWithMe): target = .sharedWithMe
            case .special(.myShared): target = .myShared
            default: target = .all
            }
            let filter = SearchFilter(
                query: q,
                scope: "filename",
                directoryId: source.directoryId,
                categoryIds: [],
                categoryModeAnd: true,
                types: mediaFilter.apiTypes,
                extensions: [],
                modifiedAt: nil,
                modifiedAfter: nil,
                modifiedBefore: nil,
                orderBy: "relevance",
                orderDir: "desc",
                target: target
            )
            if let page = try? await store.engine.searchFiles(filter: filter, cursor: nil, limit: 200) {
                guard !Task.isCancelled else { return }
                serverSearchResults = page.files
                recomputeVisible()
            }
        }
    }

    func recomputeVisible() {
        let base = serverSearchResults ?? rawItems
        let q = searchText.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()

        var filtered = base.filter { item in
            if mediaFilter != .all && item.kind == "dir" { return false }
            if !mediaFilter.matches(item) { return false }
            if !q.isEmpty && serverSearchResults == nil {
                return item.name.lowercased().contains(q)
            }
            return true
        }

        if sortField != .defaultOrder {
            filtered.sort { a, b in
                if (a.kind == "dir") != (b.kind == "dir") {
                    return a.kind == "dir"
                }
                let cmp: Bool
                switch sortField {
                case .name:
                    cmp = a.name.localizedStandardCompare(b.name) == .orderedAscending
                case .size:
                    cmp = (a.size ?? 0) < (b.size ?? 0)
                case .addedAt:
                    cmp = (a.addedAt ?? a.createdAt ?? 0) < (b.addedAt ?? b.createdAt ?? 0)
                case .lastModified, .defaultOrder:
                    cmp = (a.lastModifiedAt ?? 0) < (b.lastModifiedAt ?? 0)
                }
                return sortDescending ? !cmp : cmp
            }
        }
        visibleItems = filtered
    }

    var visibleMediaFiles: [FileItem] {
        visibleItems.filter {
            $0.mediaKind == .image || $0.mediaKind == .animatedImage || $0.mediaKind == .video
        }
    }

    func openMediaViewer(startingAt file: FileItem) {
        let media = visibleMediaFiles
        guard let idx = media.firstIndex(where: { $0.id == file.id }) else { return }
        store.activeViewer = MediaViewerPresentation(
            files: media,
            startIndex: idx,
            isTrashed: source.isTrash,
            loadMoreHandler: { [weak self] in
                await self?.loadNextPage() ?? []
            }
        )
    }

    func pickRandomAndOpen() async {
        let viewName: String
        switch source {
        case .directory: viewName = "drive"
        case .special(.favorites): viewName = "favorites"
        case .special(.recents): viewName = "recents"
        case .special(.trash), .trashedDirectory: viewName = "trash"
        case .category: viewName = "category"
        case .categoriesIntersection: viewName = "categories_cross"
        default:
            if let rnd = visibleMediaFiles.randomElement() {
                openMediaViewer(startingAt: rnd)
            }
            return
        }
        let catId: UInt64? = if case .category(let id, _) = source { id } else { nil }
        let catIds: [UInt64]? = if case .categoriesIntersection(let ids, _) = source { ids } else { nil }
        if let picked = try? await store.engine.pickRandomMedia(
            view: viewName,
            dirId: source.directoryId,
            categoryId: catId,
            categoryIds: catIds,
            query: nil
        ) {
            if !visibleItems.contains(where: { $0.id == picked.id }) {
                rawItems.insert(picked, at: 0)
                recomputeVisible()
            }
            openMediaViewer(startingAt: picked)
        }
    }

    func toggleSelect(_ id: UInt64) {
        if selectedIds.contains(id) {
            selectedIds.remove(id)
        } else {
            selectedIds.insert(id)
        }
    }

    func applyLocalFavoriteUpdate(fileId: UInt64, favorite: Bool) {
        if let i = rawItems.firstIndex(where: { $0.id == fileId }) {
            rawItems[i].isFavorite = favorite
        }
        recomputeVisible()
    }

    func removeLocally(fileId: UInt64) {
        rawItems.removeAll { $0.id == fileId }
        selectedIds.remove(fileId)
        recomputeVisible()
    }

    private func hydrateVideoMeta(for items: [FileItem]) {
        let videoIds = items.filter { $0.mediaKind == .video }.map(\.id)
        guard !videoIds.isEmpty else { return }
        let cached = store.engine.cachedVideoMetaBatch(fileIds: videoIds)
        for (id, meta) in cached {
            videoMetaById[id] = meta
        }
    }
}
