import Foundation
import ImageIO
import UIKit

/// High-frequency 120Hz thumbnail & max-resolution preview pipeline.
///
/// L1: UIImage memory cache (`NSCache` bounded to 180 MB) holding GPU-prepared bitmaps.
/// L2: Rust `ThumbCache` (64 MB RAM + up to 2 GB disk, zero re-compression).
/// Network misses wait 16ms before fetching so 120Hz flicks through 5,000+ items
/// cancel off-screen requests before acquiring HTTP permits.
final class ThumbnailLoader: @unchecked Sendable {
    static let shared = ThumbnailLoader()

    private let memCache: NSCache<NSString, UIImage> = {
        let c = NSCache<NSString, UIImage>()
        c.countLimit = 1800
        c.totalCostLimit = 180 * 1024 * 1024
        return c
    }()

    private let lock = NSLock()
    private var prefetchTask: Task<Void, Never>?
    private var pendingPrefetch: [(file: FileItem, isTrashed: Bool, targetPx: Int)] = []

    private init() {}

    func memoryImage(for fileId: UInt64, mode: ThumbQualityMode, isTrashed: Bool) -> UIImage? {
        memCache.object(forKey: cacheKey(fileId: fileId, mode: mode, isTrashed: isTrashed))
    }

    func loadThumbnail(
        engine: KlioEngine,
        file: FileItem,
        mode: ThumbQualityMode,
        isTrashed: Bool = false,
        targetPixelSize: Int = 720
    ) async -> UIImage? {
        let key = cacheKey(fileId: file.id, mode: mode, isTrashed: isTrashed)
        if let hit = memCache.object(forKey: key) {
            return hit
        }

        let isImage = file.mediaKind == .image || file.mediaKind == .animatedImage

        // 1. Instant Rust L1/L2 cache check (zero network delay)
        if let cached = await engine.getCachedThumbnail(
            fileId: file.id,
            isImage: isImage,
            isTrashed: isTrashed,
            mode: mode
        ) {
            if let img = await Self.decodeOffMain(data: cached.bytes, maxPixelSize: targetPixelSize) {
                let cost = img.cgImage.map { $0.bytesPerRow * $0.height } ?? 128_000
                memCache.setObject(img, forKey: key, cost: cost)
                return img
            }
        }

        // 2. Coalesce rapid 120Hz scroll-by before hitting the network
        try? await Task.sleep(for: .milliseconds(16))
        if Task.isCancelled { return nil }

        do {
            let payload = try await engine.fetchThumbnail(
                fileId: file.id,
                isImage: isImage,
                isTrashed: isTrashed,
                mode: mode
            )
            if Task.isCancelled { return nil }
            guard let img = await Self.decodeOffMain(data: payload.bytes, maxPixelSize: targetPixelSize) else {
                return nil
            }
            let cost = img.cgImage.map { $0.bytesPerRow * $0.height } ?? 128_000
            memCache.setObject(img, forKey: key, cost: cost)
            return img
        } catch {
            return nil
        }
    }

    func updatePrefetch(
        engine: KlioEngine,
        files: [FileItem],
        mode: ThumbQualityMode,
        isTrashed: Bool = false,
        targetPixelSize: Int = 720
    ) {
        let filtered = files
            .filter { $0.kind != "dir" && ($0.hasThumbnail || $0.mediaKind == .image || $0.mediaKind == .animatedImage || $0.mediaKind == .video) }
            .filter { memCache.object(forKey: cacheKey(fileId: $0.id, mode: mode, isTrashed: isTrashed)) == nil }
            .prefix(24)
            .map { (file: $0, isTrashed: isTrashed, targetPx: targetPixelSize) }

        lock.lock()
        pendingPrefetch = Array(filtered)
        let shouldStart = prefetchTask == nil && !pendingPrefetch.isEmpty
        if shouldStart {
            prefetchTask = Task.detached(priority: .utility) { [weak self] in
                await self?.drainPrefetch(engine: engine, mode: mode)
            }
        }
        lock.unlock()
    }

    func cancelPrefetch() {
        lock.lock()
        pendingPrefetch.removeAll()
        prefetchTask?.cancel()
        prefetchTask = nil
        lock.unlock()
    }

    func clearMemory() {
        memCache.removeAllObjects()
        cancelPrefetch()
    }

    private func drainPrefetch(engine: KlioEngine, mode: ThumbQualityMode) async {
        while !Task.isCancelled {
            lock.lock()
            let next = pendingPrefetch.isEmpty ? nil : pendingPrefetch.removeFirst()
            lock.unlock()
            guard let item = next else { break }
            _ = await loadThumbnail(
                engine: engine,
                file: item.file,
                mode: mode,
                isTrashed: item.isTrashed,
                targetPixelSize: item.targetPx
            )
        }
        lock.lock()
        prefetchTask = nil
        lock.unlock()
    }

    private func cacheKey(fileId: UInt64, mode: ThumbQualityMode, isTrashed: Bool) -> NSString {
        let m: String
        switch mode {
        case .maxPreviewRetina: m = "r"
        case .maxPreviewUltra: m = "u"
        case .standardApi400: m = "s"
        }
        return "\(fileId)_\(m)_\(isTrashed ? 1 : 0)" as NSString
    }

    private static func decodeOffMain(data: Data, maxPixelSize: Int) async -> UIImage? {
        guard !data.isEmpty else { return nil }
        return await Task.detached(priority: .userInitiated) {
            let srcOpts = [kCGImageSourceShouldCache: false] as CFDictionary
            if let source = CGImageSourceCreateWithData(data as CFData, srcOpts) {
                let thumbOpts: [CFString: Any] = [
                    kCGImageSourceCreateThumbnailFromImageAlways: true,
                    kCGImageSourceCreateThumbnailWithTransform: true,
                    kCGImageSourceShouldCacheImmediately: true,
                    kCGImageSourceThumbnailMaxPixelSize: max(256, maxPixelSize),
                ]
                if let cgImage = CGImageSourceCreateThumbnailAtIndex(source, 0, thumbOpts as CFDictionary) {
                    return UIImage(cgImage: cgImage)
                }
            }
            guard let img = UIImage(data: data) else { return nil }
            return img.preparingForDisplay() ?? img
        }.value
    }
}
