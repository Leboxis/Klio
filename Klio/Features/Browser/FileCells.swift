import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

struct KlioGridCell: View, Equatable {
    let file: FileItem
    let driveId: UInt64
    let isTrashed: Bool
    let thumbMode: ThumbQualityMode
    let targetPixelSize: Int
    let isSelecting: Bool
    let isSelected: Bool
    let videoDuration: Double?
    let categories: [Category]

    let engine: KlioEngine
    let onTap: () -> Void
    let onToggleFavorite: () -> Void
    let onInspect: () -> Void
    let onRename: () -> Void
    let onTrash: () -> Void
    let onTag: () -> Void

    static func == (lhs: KlioGridCell, rhs: KlioGridCell) -> Bool {
        lhs.file == rhs.file
            && lhs.isTrashed == rhs.isTrashed
            && lhs.thumbMode == rhs.thumbMode
            && lhs.targetPixelSize == rhs.targetPixelSize
            && lhs.isSelecting == rhs.isSelecting
            && lhs.isSelected == rhs.isSelected
            && lhs.videoDuration == rhs.videoDuration
            && lhs.categories == rhs.categories
    }

    @State private var thumbImage: UIImage?
    @State private var loadFailed = false

    var body: some View {
        Button(action: onTap) {
            ZStack(alignment: .bottomLeading) {
                GeometryReader { geo in
                    let side = geo.size.width
                    ZStack {
                        if file.kind == "dir" {
                            folderGraphic
                        } else if let img = loadedImage {
                            Image(uiImage: img)
                                .resizable()
                                .scaledToFill()
                                .frame(width: side, height: side)
                                .clipped()
                        } else {
                            filePlaceholder
                        }
                    }
                    .frame(width: side, height: side)
                }
                .aspectRatio(1.0, contentMode: .fit)
                .background(DS.Surface.tray)
                .clipShape(RoundedRectangle(cornerRadius: DS.Radius.gridCell, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: DS.Radius.gridCell, style: .continuous)
                        .strokeBorder(
                            isSelected ? DS.Surface.accent : DS.Surface.hairline,
                            lineWidth: isSelected ? 2 : 1
                        )
                }

                // Top overlays: favorite / selection
                VStack {
                    HStack {
                        if file.isFavorite {
                            Image(systemName: "heart.fill")
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(.white)
                                .padding(5)
                                .background(Color.black.opacity(0.48), in: Circle())
                        }
                        Spacer()
                        if isSelecting {
                            Image(systemName: isSelected ? "checkmark.circle.fill" : "circle")
                                .font(.title3.weight(.semibold))
                                .foregroundStyle(isSelected ? DS.Surface.accent : .white)
                                .background(Circle().fill(isSelected ? Color.white : Color.black.opacity(0.35)))
                        } else if file.isLocked {
                            Image(systemName: "lock.fill")
                                .font(.caption2)
                                .foregroundStyle(.white)
                                .padding(5)
                                .background(Color.black.opacity(0.48), in: Circle())
                        }
                    }
                    Spacer()

                    // Bottom overlays: video duration pill OR folder name / tag dots
                    HStack(alignment: .bottom, spacing: 4) {
                        if file.kind == "dir" {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(file.name)
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(.primary)
                                    .lineLimit(2)
                                if !categories.isEmpty {
                                    tagDotsRow
                                }
                            }
                            .padding(.horizontal, 8)
                            .padding(.vertical, 6)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(.ultraThinMaterial)
                        } else {
                            if !categories.isEmpty {
                                tagDotsRow
                                    .padding(.horizontal, 6)
                                    .padding(.vertical, 4)
                                    .background(Color.black.opacity(0.48), in: Capsule())
                            }
                            Spacer(minLength: 4)
                            if file.mediaKind == .video {
                                HStack(spacing: 3) {
                                    Image(systemName: "play.fill")
                                        .font(.system(size: 8, weight: .bold))
                                    if let dur = videoDuration {
                                        Text(Self.formatDuration(dur))
                                            .font(.system(size: 10, weight: .semibold))
                                            .monospacedDigit()
                                    }
                                }
                                .foregroundStyle(.white)
                                .padding(.horizontal, 6)
                                .padding(.vertical, 3)
                                .background(Color.black.opacity(0.58), in: Capsule())
                            } else if file.mediaKind == .animatedImage {
                                Text("GIF")
                                    .font(.system(size: 9, weight: .bold))
                                    .foregroundStyle(.white)
                                    .padding(.horizontal, 5)
                                    .padding(.vertical, 2)
                                    .background(Color.black.opacity(0.58), in: Capsule())
                            }
                        }
                    }
                    .padding(file.kind == "dir" ? 0 : 6)
                }
                .padding(file.kind == "dir" ? 6 : 0)
            }
            .mediaZoomSource(id: file.id, enabled: file.mediaKind == .image || file.mediaKind == .animatedImage || file.mediaKind == .video)
        }
        .pressable(0.97)
        .contextMenu { contextItems }
        .task(id: "\(file.id)-\(thumbMode)-\(targetPixelSize)") {
            guard shouldFetchThumb else { return }
            if let hit = ThumbnailLoader.shared.memoryImage(for: file.id, mode: thumbMode, isTrashed: isTrashed) {
                thumbImage = hit
                return
            }
            let img = await ThumbnailLoader.shared.loadThumbnail(
                engine: engine,
                file: file,
                mode: thumbMode,
                isTrashed: isTrashed,
                targetPixelSize: targetPixelSize
            )
            if !Task.isCancelled {
                thumbImage = img
                loadFailed = (img == nil)
            }
        }
    }

    private var loadedImage: UIImage? {
        thumbImage ?? ThumbnailLoader.shared.memoryImage(for: file.id, mode: thumbMode, isTrashed: isTrashed)
    }

    private var shouldFetchThumb: Bool {
        file.kind != "dir" && (file.hasThumbnail || file.mediaKind == .image || file.mediaKind == .animatedImage || file.mediaKind == .video)
    }

    private var folderGraphic: some View {
        ZStack {
            DS.Surface.tray
            Image(systemName: "folder.fill")
                .font(.system(size: 42, weight: .medium))
                .foregroundStyle(file.color.map { Color(klioHex: $0) } ?? DS.Surface.accent)
                .offset(y: -12)
        }
    }

    private var filePlaceholder: some View {
        VStack(spacing: 6) {
            Image(systemName: Self.symbol(for: file.mediaKind))
                .font(.title2.weight(.medium))
                .foregroundStyle(.secondary)
            Text(file.name)
                .font(.caption2.weight(.medium))
                .foregroundStyle(.secondary)
                .lineLimit(2)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 6)
        }
    }

    private var tagDotsRow: some View {
        HStack(spacing: 3) {
            ForEach(categories.prefix(3), id: \.id) { cat in
                Circle()
                    .fill(Color(klioHex: cat.color ?? "#389BFF"))
                    .frame(width: 6, height: 6)
            }
        }
    }

    @ViewBuilder
    private var contextItems: some View {
        if !isTrashed {
            Button {
                onToggleFavorite()
            } label: {
                Label(file.isFavorite ? "Retirer des favoris" : "Ajouter aux favoris",
                      systemImage: file.isFavorite ? "heart.slash" : "heart")
            }
            Button { onTag() } label: {
                Label("Gérer les tags", systemImage: "tag")
            }
            Button { onRename() } label: {
                Label("Renommer", systemImage: "pencil")
            }
        }
        Button { onInspect() } label: {
            Label("Infos, partage & versions", systemImage: "info.circle")
        }
        if !isTrashed {
            Divider()
            Button(role: .destructive) { onTrash() } label: {
                Label("Mettre à la corbeille", systemImage: "trash")
            }
        }
    }

    static func symbol(for kind: MediaKind) -> String {
        switch kind {
        case .folder: return "folder.fill"
        case .image, .animatedImage: return "photo"
        case .video: return "film"
        case .audio: return "waveform"
        case .pdf: return "doc.richtext"
        case .text: return "doc.plaintext"
        case .document: return "doc.text"
        case .archive: return "archivebox"
        case .other: return "doc"
        }
    }

    static func formatDuration(_ secs: Double) -> String {
        let total = max(0, Int(secs.rounded()))
        let h = total / 3600
        let m = (total % 3600) / 60
        let s = total % 60
        if h > 0 {
            return String(format: "%d:%02d:%02d", h, m, s)
        }
        return String(format: "%d:%02d", m, s)
    }
}

struct KlioListRow: View, Equatable {
    let file: FileItem
    let isTrashed: Bool
    let thumbMode: ThumbQualityMode
    let isSelecting: Bool
    let isSelected: Bool
    let videoDuration: Double?
    let categories: [Category]

    let engine: KlioEngine
    let onTap: () -> Void
    let onToggleFavorite: () -> Void
    let onInspect: () -> Void
    let onRename: () -> Void
    let onTrash: () -> Void
    let onTag: () -> Void

    static func == (lhs: KlioListRow, rhs: KlioListRow) -> Bool {
        lhs.file == rhs.file
            && lhs.isTrashed == rhs.isTrashed
            && lhs.thumbMode == rhs.thumbMode
            && lhs.isSelecting == rhs.isSelecting
            && lhs.isSelected == rhs.isSelected
            && lhs.videoDuration == rhs.videoDuration
            && lhs.categories == rhs.categories
    }

    @State private var thumbImage: UIImage?

    var body: some View {
        Button(action: onTap) {
            HStack(spacing: 12) {
                if isSelecting {
                    Image(systemName: isSelected ? "checkmark.circle.fill" : "circle")
                        .font(.title3)
                        .foregroundStyle(isSelected ? DS.Surface.accent : .secondary)
                }

                ZStack {
                    if file.kind == "dir" {
                        RoundedRectangle(cornerRadius: DS.Radius.listThumb, style: .continuous)
                            .fill(DS.Surface.tray)
                        Image(systemName: "folder.fill")
                            .font(.title3)
                            .foregroundStyle(file.color.map { Color(klioHex: $0) } ?? DS.Surface.accent)
                    } else if let img = loadedImage {
                        Image(uiImage: img)
                            .resizable()
                            .scaledToFill()
                            .clipShape(RoundedRectangle(cornerRadius: DS.Radius.listThumb, style: .continuous))
                    } else {
                        RoundedRectangle(cornerRadius: DS.Radius.listThumb, style: .continuous)
                            .fill(DS.Surface.tray)
                        Image(systemName: KlioGridCell.symbol(for: file.mediaKind))
                            .font(.body)
                            .foregroundStyle(.secondary)
                    }
                }
                .frame(width: 48, height: 48)
                .overlay {
                    RoundedRectangle(cornerRadius: DS.Radius.listThumb, style: .continuous)
                        .strokeBorder(DS.Surface.hairline, lineWidth: 1)
                }

                VStack(alignment: .leading, spacing: 3) {
                    Text(file.name)
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(.primary)
                        .lineLimit(1)

                    HStack(spacing: 6) {
                        if file.kind != "dir" && !file.formattedSize.isEmpty {
                            Text(file.formattedSize)
                                .monospacedDigit()
                        }
                        if let dur = videoDuration {
                            Text("· \(KlioGridCell.formatDuration(dur))")
                                .monospacedDigit()
                        }
                        if let ts = file.lastModifiedAt ?? file.addedAt {
                            Text("· \(Date(timeIntervalSince1970: TimeInterval(ts)).formatted(date: .abbreviated, time: .omitted))")
                                .monospacedDigit()
                        }
                    }
                    .font(.caption)
                    .foregroundStyle(.secondary)
                }

                Spacer(minLength: 6)

                if !categories.isEmpty {
                    HStack(spacing: 4) {
                        ForEach(categories.prefix(3), id: \.id) { cat in
                            Circle()
                                .fill(Color(klioHex: cat.color ?? "#389BFF"))
                                .frame(width: 7, height: 7)
                        }
                    }
                }

                if file.isFavorite {
                    Image(systemName: "heart.fill")
                        .font(.caption)
                        .foregroundStyle(DS.Status.errorInk)
                }

                if file.kind == "dir" {
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.tertiary)
                }
            }
            .padding(.horizontal, DS.Spacing.pageMargin)
            .padding(.vertical, 8)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .contextMenu {
            if !isTrashed {
                Button { onToggleFavorite() } label: {
                    Label(file.isFavorite ? "Retirer des favoris" : "Ajouter aux favoris",
                          systemImage: file.isFavorite ? "heart.slash" : "heart")
                }
                Button { onTag() } label: { Label("Tags", systemImage: "tag") }
                Button { onRename() } label: { Label("Renommer", systemImage: "pencil") }
            }
            Button { onInspect() } label: { Label("Infos & Partage", systemImage: "info.circle") }
            if !isTrashed {
                Button(role: .destructive) { onTrash() } label: {
                    Label("Corbeille", systemImage: "trash")
                }
            }
        }
        .task(id: "\(file.id)-\(thumbMode)-list") {
            guard file.kind != "dir",
                  (file.hasThumbnail || file.mediaKind == .image || file.mediaKind == .animatedImage || file.mediaKind == .video) else {
                return
            }
            if let hit = ThumbnailLoader.shared.memoryImage(for: file.id, mode: thumbMode, isTrashed: isTrashed) {
                thumbImage = hit
                return
            }
            let img = await ThumbnailLoader.shared.loadThumbnail(
                engine: engine,
                file: file,
                mode: thumbMode,
                isTrashed: isTrashed,
                targetPixelSize: 192
            )
            if !Task.isCancelled { thumbImage = img }
        }
    }

    private var loadedImage: UIImage? {
        thumbImage ?? ThumbnailLoader.shared.memoryImage(for: file.id, mode: thumbMode, isTrashed: isTrashed)
    }
}
