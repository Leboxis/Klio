import SwiftUI

struct MediaViewerOverlay: View {
    @Environment(KlioStore.self) private var store

    let presentation: MediaViewerPresentation
    let onClose: () -> Void

    @State private var files: [FileItem]
    @State private var selectedFileId: UInt64?
    @State private var showChrome = true
    @State private var isZoomed = false
    @State private var isControlsInteracting = false
    @State private var dragOffsetY: CGFloat = 0
    @State private var tagTarget: FileItem?
    @State private var isDownloading = false

    init(presentation: MediaViewerPresentation, onClose: @escaping () -> Void) {
        self.presentation = presentation
        self.onClose = onClose
        _files = State(initialValue: presentation.files)
        let initial = presentation.files.indices.contains(presentation.startIndex)
            ? presentation.files[presentation.startIndex].id
            : presentation.files.first?.id
        _selectedFileId = State(initialValue: initial)
    }

    private var currentIndex: Int {
        guard let id = selectedFileId else { return 0 }
        return files.firstIndex(where: { $0.id == id }) ?? 0
    }

    private var currentFile: FileItem? {
        files.indices.contains(currentIndex) ? files[currentIndex] : nil
    }

    var body: some View {
        ZStack {
            Color.black
                .opacity(max(0.25, 1.0 - abs(dragOffsetY) / 480.0))
                .ignoresSafeArea()

            // Virtualized horizontal LazyHStack paging — O(1) memory even for 10,000+ media items
            ScrollView(.horizontal) {
                LazyHStack(spacing: 0) {
                    ForEach(files, id: \.id) { file in
                        MediaPageCell(
                            file: file,
                            isActive: file.id == selectedFileId,
                            isTrashed: presentation.isTrashed,
                            thumbMode: store.thumbQualityMode,
                            engine: store.engine,
                            onZoomChanged: { zoomed in isZoomed = zoomed },
                            onControlsInteractionChanged: { active in isControlsInteracting = active },
                            onToggleChrome: {
                                withAnimation(Motion.animation(DS.Spring.snappy)) {
                                    showChrome.toggle()
                                }
                            }
                        )
                        .containerRelativeFrame([.horizontal, .vertical])
                        .id(file.id)
                    }
                }
                .scrollTargetLayout()
            }
            .scrollIndicators(.hidden)
            .scrollTargetBehavior(.paging)
            .scrollPosition(id: $selectedFileId)
            .scrollDisabled(isZoomed || isControlsInteracting)
            .offset(y: dragOffsetY)
            .simultaneousGesture(dismissDragGesture)
            .ignoresSafeArea()

            if showChrome, let currentFile {
                chromeOverlay(for: currentFile)
            }
        }
        .statusBarHidden(!showChrome)
        .persistentSystemOverlays(showChrome ? .automatic : .hidden)
        .sheet(item: $tagTarget) { file in
            QuickTagsSheet(file: file) { updatedIds in
                if let idx = files.firstIndex(where: { $0.id == file.id }) {
                    files[idx].categoryIds = updatedIds
                }
            }
        }
        .onChange(of: selectedFileId) { _, newId in
            isZoomed = false
            guard let newId, let idx = files.firstIndex(where: { $0.id == newId }) else { return }
            preloadNeighbors(around: idx)
            if idx >= max(0, files.count - 4), let loadMore = presentation.loadMoreHandler {
                Task {
                    let updated = await loadMore()
                    if !updated.isEmpty && updated.count > files.count {
                        files = updated
                    }
                }
            }
        }
        .onAppear {
            preloadNeighbors(around: currentIndex)
        }
    }

    private func chromeOverlay(for file: FileItem) -> some View {
        VStack {
            HStack(spacing: 10) {
                Button(action: onClose) {
                    Image(systemName: "xmark")
                        .font(.callout.weight(.semibold))
                        .foregroundStyle(.white)
                        .frame(width: 36, height: 36)
                        .floatingChrome(Circle(), interactive: true)
                }

                VStack(alignment: .leading, spacing: 1) {
                    Text(file.name)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                    Text("\(currentIndex + 1) / \(files.count) · \(file.formattedSize)")
                        .font(.caption2.weight(.medium))
                        .monospacedDigit()
                        .foregroundStyle(.white.opacity(0.72))
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
                .floatingChrome(Capsule(), interactive: false)

                Spacer(minLength: 4)

                HStack(spacing: 6) {
                    Button {
                        Task {
                            if let updated = await store.toggleFavorite(file),
                               let idx = files.firstIndex(where: { $0.id == file.id }) {
                                files[idx] = updated
                            }
                        }
                    } label: {
                        Image(systemName: file.isFavorite ? "heart.fill" : "heart")
                            .foregroundStyle(file.isFavorite ? Color.red : .white)
                            .frame(width: 34, height: 34)
                    }

                    Button {
                        tagTarget = file
                    } label: {
                        Image(systemName: "tag")
                            .foregroundStyle(.white)
                            .frame(width: 34, height: 34)
                    }

                    Button {
                        store.inspectorFile = file
                    } label: {
                        Image(systemName: "info.circle")
                            .foregroundStyle(.white)
                            .frame(width: 34, height: 34)
                    }

                    Button {
                        Task { await downloadAndShare(file) }
                    } label: {
                        if isDownloading {
                            ProgressView().tint(.white).frame(width: 34, height: 34)
                        } else {
                            Image(systemName: "square.and.arrow.up")
                                .foregroundStyle(.white)
                                .frame(width: 34, height: 34)
                        }
                    }
                }
                .padding(.horizontal, 6)
                .floatingChrome(Capsule(), interactive: true)
            }
            .padding(.horizontal, 14)
            .padding(.top, 8)

            Spacer()
        }
        .transition(.opacity)
    }

    private var dismissDragGesture: some Gesture {
        DragGesture(minimumDistance: 14)
            .onChanged { value in
                guard !isZoomed, !isControlsInteracting else { return }
                let absY = abs(value.translation.height)
                let absX = abs(value.translation.width)
                if absY > absX * 1.25 {
                    dragOffsetY = value.translation.height
                }
            }
            .onEnded { value in
                guard !isZoomed, !isControlsInteracting else {
                    withAnimation(Motion.animation(DS.Spring.snappy)) { dragOffsetY = 0 }
                    return
                }
                if abs(value.translation.height) > 130 || abs(value.predictedEndTranslation.height) > 260 {
                    onClose()
                } else {
                    withAnimation(Motion.animation(DS.Spring.snappy)) {
                        dragOffsetY = 0
                    }
                }
            }
    }

    private func preloadNeighbors(around idx: Int) {
        let candidates = [idx - 1, idx + 1, idx + 2].filter { files.indices.contains($0) }.map { files[$0] }
        ThumbnailLoader.shared.updatePrefetch(
            engine: store.engine,
            files: candidates,
            mode: store.thumbQualityMode,
            isTrashed: presentation.isTrashed,
            targetPixelSize: 1200
        )
    }

    private func downloadAndShare(_ file: FileItem) async {
        isDownloading = true
        defer { isDownloading = false }
        if let url = await store.enqueueDownload(file: file) {
            let av = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            UIApplication.shared.connectedScenes
                .compactMap { $0 as? UIWindowScene }
                .first?.windows.first?.rootViewController?
                .present(av, animated: true)
        }
    }
}

private struct MediaPageCell: View {
    let file: FileItem
    let isActive: Bool
    let isTrashed: Bool
    let thumbMode: ThumbQualityMode
    let engine: KlioEngine
    let onZoomChanged: (Bool) -> Void
    let onControlsInteractionChanged: (Bool) -> Void
    let onToggleChrome: () -> Void

    var body: some View {
        if file.mediaKind == .video {
            KlioVideoPlayerView(
                file: file,
                isActive: isActive,
                engine: engine,
                onControlsInteractionChanged: onControlsInteractionChanged,
                onToggleChrome: onToggleChrome
            )
        } else {
            ZoomablePhotoView(
                file: file,
                isTrashed: isTrashed,
                isActive: isActive,
                thumbMode: thumbMode,
                engine: engine,
                onZoomChanged: onZoomChanged,
                onSingleTap: onToggleChrome
            )
            .equatable()
        }
    }
}
