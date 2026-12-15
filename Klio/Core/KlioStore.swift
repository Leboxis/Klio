import Foundation
import LocalAuthentication
import Observation
import SwiftUI

enum AppTab: String, CaseIterable, Hashable {
    case home
    case favorites
    case tags
    case settings

    var title: String {
        switch self {
        case .home: return "Accueil"
        case .favorites: return "Favoris"
        case .tags: return "Tags"
        case .settings: return "Réglages"
        }
    }

    var symbol: String {
        switch self {
        case .home: return "folder"
        case .favorites: return "heart"
        case .tags: return "tag"
        case .settings: return "gearshape"
        }
    }
}

enum ViewPresentationMode: String, CaseIterable {
    case grid
    case list
}

struct UndoBannerState: Identifiable, Equatable {
    let id = UUID()
    let cancelId: String
    let message: String
    let validUntil: Int64?
}

struct MediaViewerPresentation: Identifiable {
    let id = UUID()
    let files: [FileItem]
    let startIndex: Int
    let isTrashed: Bool
    var loadMoreHandler: (() async -> [FileItem])?
}

@Observable
@MainActor
final class KlioStore {
    let engine: KlioEngine

    var selectedTab: AppTab = .home
    var driveId: UInt64
    var hasToken: Bool
    var driveInfo: DriveInfo?
    var userProfile: UserProfile?
    var categories: [Category] = []
    var trashCount: TrashCount?

    // View & Thumb preferences (persisted in UserDefaults)
    var presentationMode: ViewPresentationMode {
        didSet { UserDefaults.standard.set(presentationMode.rawValue, forKey: "klio.presentationMode") }
    }
    var gridColumns: Int {
        didSet { UserDefaults.standard.set(gridColumns, forKey: "klio.gridColumns") }
    }
    var thumbQualityMode: ThumbQualityMode {
        didSet {
            let raw: String
            switch thumbQualityMode {
            case .maxPreviewRetina: raw = "retina"
            case .maxPreviewUltra: raw = "ultra"
            case .standardApi400: raw = "api400"
            }
            UserDefaults.standard.set(raw, forKey: "klio.thumbQuality")
            ThumbnailLoader.shared.clearMemory()
        }
    }
    var thumbCacheLimitMB: Int {
        didSet {
            UserDefaults.standard.set(thumbCacheLimitMB, forKey: "klio.thumbCacheLimitMB")
            engine.setThumbCacheLimitMb(limitMb: UInt64(thumbCacheLimitMB))
        }
    }

    // Security / Face ID lock
    var isAppLockEnabled: Bool
    var isUnlocked: Bool

    // Global banners & transfers
    var errorBanner: (title: String, message: String)?
    var undoBanner: UndoBannerState?
    var activeTransfers: [TransferProgress] = []
    var showTransferSheet = false
    var activeViewer: MediaViewerPresentation?
    var inspectorFile: FileItem?
    var dataRevision: Int = 0

    private var undoTimerTask: Task<Void, Never>?
    private var transferPollTask: Task<Void, Never>?

    init() {
        let fm = FileManager.default
        let appSupport = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? fm.temporaryDirectory
        let caches = fm.urls(for: .cachesDirectory, in: .userDomainMask).first
            ?? fm.temporaryDirectory

        let dataDir = appSupport.appendingPathComponent("KlioData", isDirectory: true).path
        let cacheDir = caches.appendingPathComponent("KlioCache", isDirectory: true).path

        let storedDriveId = KeychainVault.loadDriveId(defaultId: defaultDriveId())
        let storedToken = KeychainVault.loadToken()
        let lockEnabled = KeychainVault.isAppLockEnabled()

        self.driveId = storedDriveId
        self.hasToken = storedToken != nil
        self.isAppLockEnabled = lockEnabled
        self.isUnlocked = !lockEnabled

        let rawMode = UserDefaults.standard.string(forKey: "klio.presentationMode") ?? "grid"
        self.presentationMode = ViewPresentationMode(rawValue: rawMode) ?? .grid

        let cols = UserDefaults.standard.integer(forKey: "klio.gridColumns")
        self.gridColumns = (2...4).contains(cols) ? cols : 3

        let rawQual = UserDefaults.standard.string(forKey: "klio.thumbQuality") ?? "retina"
        switch rawQual {
        case "ultra": self.thumbQualityMode = .maxPreviewUltra
        case "api400": self.thumbQualityMode = .standardApi400
        default: self.thumbQualityMode = .maxPreviewRetina
        }

        let limitMB = UserDefaults.standard.integer(forKey: "klio.thumbCacheLimitMB")
        self.thumbCacheLimitMB = limitMB >= 64 ? limitMB : 1024

        do {
            self.engine = try KlioEngine(
                dataDir: dataDir,
                cacheDir: cacheDir,
                driveId: storedDriveId,
                token: storedToken
            )
            self.engine.setThumbCacheLimitMb(limitMb: UInt64(self.thumbCacheLimitMB))
            if let cachedCats = try? self.engine.cachedCategories() {
                self.categories = cachedCats
            }
        } catch {
            fatalError("Impossible d'initialiser le moteur Rust Klio : \(error)")
        }
    }

    func bootstrap() async {
        guard hasToken else { return }
        _ = try? await engine.ensureMediaProxy()
        async let driveTask: DriveInfo? = try? engine.getDriveInfo()
        async let profileTask: UserProfile? = try? engine.getProfile()
        async let catsTask: [Category]? = try? engine.listCategories()
        async let trashTask: TrashCount? = try? engine.getTrashCount()

        let (d, p, c, t) = await (driveTask, profileTask, catsTask, trashTask)
        if let d { driveInfo = d }
        if let p { userProfile = p }
        if let c { categories = c }
        if let t { trashCount = t }
    }

    func configureCredentials(token: String, driveId: UInt64) async throws {
        let cleaned = token.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleaned.isEmpty else {
            throw KlioError.InvalidInput(message: "Le jeton kDrive ne peut pas être vide.")
        }
        let targetDrive = driveId > 0 ? driveId : defaultDriveId()

        engine.setDriveId(driveId: targetDrive)
        engine.setToken(token: cleaned)

        let info = try await engine.getDriveInfo()
        KeychainVault.saveToken(cleaned)
        KeychainVault.saveDriveId(targetDrive)

        self.driveId = targetDrive
        self.hasToken = true
        self.driveInfo = info
        dataRevision += 1
        await bootstrap()
    }

    func disconnectToken() {
        KeychainVault.deleteToken()
        engine.setToken(token: nil)
        hasToken = false
        driveInfo = nil
        userProfile = nil
        dataRevision += 1
    }

    func authenticateBiometrics() async -> Bool {
        let context = LAContext()
        var err: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &err) else {
            isUnlocked = true
            return true
        }
        do {
            let ok = try await context.evaluatePolicy(
                .deviceOwnerAuthentication,
                localizedReason: "Déverrouiller votre kDrive Klio"
            )
            if ok {
                isUnlocked = true
            }
            return ok
        } catch {
            return false
        }
    }

    func setAppLock(_ enabled: Bool) {
        isAppLockEnabled = enabled
        KeychainVault.setAppLockEnabled(enabled)
        if !enabled { isUnlocked = true }
    }

    func showError(_ title: String, error: Error) {
        if let klioErr = error as? KlioError {
            errorBanner = (title, klioErr.friendlyMessage)
        } else {
            errorBanner = (title, error.localizedDescription)
        }
    }

    func presentUndo(cancelId: String?, validUntil: Int64?, message: String) {
        guard let cancelId, !cancelId.isEmpty else { return }
        undoTimerTask?.cancel()
        withAnimation(Motion.animation(DS.Spring.snappy)) {
            undoBanner = UndoBannerState(cancelId: cancelId, message: message, validUntil: validUntil)
        }
        undoTimerTask = Task {
            try? await Task.sleep(for: .seconds(8))
            guard !Task.isCancelled else { return }
            withAnimation(Motion.animation(DS.Spring.snappy)) {
                undoBanner = nil
            }
        }
    }

    func triggerUndo() async {
        guard let banner = undoBanner else { return }
        undoTimerTask?.cancel()
        undoBanner = nil
        do {
            try await engine.cancelActions(cancelIds: [banner.cancelId])
            dataRevision += 1
        } catch {
            showError("Annulation impossible", error: error)
        }
    }

    func toggleFavorite(_ file: FileItem) async -> FileItem? {
        let target = !file.isFavorite
        do {
            try await engine.setFavorite(fileId: file.id, favorite: target)
            dataRevision += 1
            var copy = file
            copy.isFavorite = target
            return copy
        } catch {
            showError("Favori impossible", error: error)
            return nil
        }
    }

    func trashFile(_ file: FileItem) async -> Bool {
        do {
            let res = try await engine.trashFile(fileId: file.id)
            dataRevision += 1
            presentUndo(cancelId: res.cancelId, validUntil: res.validUntil, message: "« \(file.name) » mis à la corbeille")
            trashCount = try? await engine.getTrashCount()
            return true
        } catch {
            showError("Suppression impossible", error: error)
            return false
        }
    }

    func enqueueUpload(url: URL, parentId: UInt64, customName: String? = nil) {
        let tid = "up-\(UUID().uuidString.prefix(8))"
        startTransferPolling()
        Task {
            let accessed = url.startAccessingSecurityScopedResource()
            defer { if accessed { url.stopAccessingSecurityScopedResource() } }

            // Copy to temp staging if file isn't directly readable by Rust thread
            let tmpDir = FileManager.default.temporaryDirectory.appendingPathComponent("KlioUploads", isDirectory: true)
            try? FileManager.default.createDirectory(at: tmpDir, withIntermediateDirectories: true)
            let stagedName = customName ?? url.lastPathComponent
            let stagedURL = tmpDir.appendingPathComponent("\(tid)_\(stagedName)")
            do {
                if FileManager.default.fileExists(atPath: stagedURL.path) {
                    try FileManager.default.removeItem(at: stagedURL)
                }
                try FileManager.default.copyItem(at: url, to: stagedURL)
                defer { try? FileManager.default.removeItem(at: stagedURL) }
                _ = try await engine.uploadFile(
                    transferId: tid,
                    localPath: stagedURL.path,
                    parentId: parentId,
                    fileName: stagedName,
                    conflict: "rename"
                )
                dataRevision += 1
            } catch {
                showError("Envoi échoué", error: error)
            }
            refreshTransfers()
        }
    }

    func enqueueDownload(file: FileItem) async -> URL? {
        let tid = "dl-\(UUID().uuidString.prefix(8))"
        startTransferPolling()
        do {
            let path = try await engine.downloadFile(
                transferId: tid,
                fileId: file.id,
                fileName: file.name,
                destDir: nil
            )
            refreshTransfers()
            return URL(fileURLWithPath: path)
        } catch {
            refreshTransfers()
            showError("Téléchargement échoué", error: error)
            return nil
        }
    }

    func refreshTransfers() {
        activeTransfers = engine.listTransfers()
    }

    func startTransferPolling() {
        guard transferPollTask == nil else { return }
        transferPollTask = Task {
            while !Task.isCancelled {
                refreshTransfers()
                let hasRunning = activeTransfers.contains { $0.status == "running" }
                if !hasRunning && !activeTransfers.isEmpty {
                    break
                }
                try? await Task.sleep(for: .milliseconds(220))
                if activeTransfers.isEmpty { break }
            }
            transferPollTask = nil
        }
    }

    func category(for id: UInt64) -> Category? {
        categories.first { $0.id == id }
    }
}
