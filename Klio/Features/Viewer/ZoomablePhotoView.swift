import ImageIO
import SwiftUI
import UIKit

struct ZoomablePhotoView: View, Equatable {
    let file: FileItem
    let isTrashed: Bool
    let isActive: Bool
    let thumbMode: ThumbQualityMode
    let engine: KlioEngine
    let onZoomChanged: (Bool) -> Void
    let onSingleTap: () -> Void

    static func == (lhs: ZoomablePhotoView, rhs: ZoomablePhotoView) -> Bool {
        lhs.file == rhs.file
            && lhs.isTrashed == rhs.isTrashed
            && lhs.isActive == rhs.isActive
            && lhs.thumbMode == rhs.thumbMode
    }

    @State private var displayImage: UIImage?
    @State private var animatedFrames: [UIImage] = []
    @State private var animatedDuration: Double = 1.0
    @State private var isLoadingFull = false

    var body: some View {
        ZStack {
            if !animatedFrames.isEmpty {
                AnimatedFramesRepresentable(frames: animatedFrames, duration: animatedDuration)
                    .ignoresSafeArea()
                    .onTapGesture { onSingleTap() }
            } else if let img = displayImage {
                ZoomableScrollImageRepresentable(
                    image: img,
                    onZoomChanged: onZoomChanged,
                    onSingleTap: onSingleTap
                )
                .ignoresSafeArea()
            } else {
                ProgressView()
                    .tint(.white)
            }

            if isLoadingFull && displayImage != nil {
                VStack {
                    Spacer()
                    HStack {
                        Spacer()
                        ProgressView()
                            .controlSize(.small)
                            .tint(.white)
                            .padding(10)
                    }
                }
                .padding(.bottom, 76)
            }
        }
        .task(id: "\(file.id)-\(isActive)") {
            // Instant thumbnail placeholder so swiping at 120Hz shows immediate imagery
            if displayImage == nil {
                if let mem = ThumbnailLoader.shared.memoryImage(for: file.id, mode: thumbMode, isTrashed: isTrashed) {
                    displayImage = mem
                } else {
                    displayImage = await ThumbnailLoader.shared.loadThumbnail(
                        engine: engine,
                        file: file,
                        mode: thumbMode,
                        isTrashed: isTrashed,
                        targetPixelSize: 1200
                    )
                }
            }

            guard isActive, !isTrashed else { return }
            isLoadingFull = true
            defer { isLoadingFull = false }

            if file.mediaKind == .animatedImage {
                if let urlStr = try? await engine.mediaStreamUrl(fileId: file.id, mode: "download"),
                   let url = URL(string: urlStr),
                   let (data, _) = try? await URLSession.shared.data(from: url) {
                    let parsed = Self.decodeAnimatedGIF(data: data)
                    if !Task.isCancelled, !parsed.frames.isEmpty {
                        animatedFrames = parsed.frames
                        animatedDuration = parsed.duration
                        return
                    }
                }
            }

            if let payload = try? await engine.fetchHdPreview(
                fileId: file.id,
                width: 4096,
                height: 4096,
                quality: 95
            ) {
                if Task.isCancelled { return }
                let decoded = await Task.detached(priority: .userInitiated) {
                    UIImage(data: payload.bytes)?.preparingForDisplay() ?? UIImage(data: payload.bytes)
                }.value
                if let decoded, !Task.isCancelled {
                    displayImage = decoded
                }
            }
        }
    }

    private static func decodeAnimatedGIF(data: Data) -> (frames: [UIImage], duration: Double) {
        guard let src = CGImageSourceCreateWithData(data as CFData, nil) else {
            return ([], 1.0)
        }
        let count = min(CGImageSourceGetCount(src), 180)
        guard count > 1 else { return ([], 1.0) }
        var frames: [UIImage] = []
        var total = 0.0
        for i in 0..<count {
            if let cg = CGImageSourceCreateImageAtIndex(src, i, nil) {
                frames.append(UIImage(cgImage: cg))
                let props = CGImageSourceCopyPropertiesAtIndex(src, i, nil) as? [CFString: Any]
                let gif = props?[kCGImagePropertyGIFDictionary] as? [CFString: Any]
                let delay = (gif?[kCGImagePropertyGIFUnclampedDelayTime] as? Double)
                    ?? (gif?[kCGImagePropertyGIFDelayTime] as? Double)
                    ?? 0.08
                total += max(0.02, delay)
            }
        }
        return (frames, max(0.2, total))
    }
}

private struct ZoomableScrollImageRepresentable: UIViewRepresentable {
    let image: UIImage
    let onZoomChanged: (Bool) -> Void
    let onSingleTap: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> UIScrollView {
        let scroll = UIScrollView()
        scroll.delegate = context.coordinator
        scroll.minimumZoomScale = 1.0
        scroll.maximumZoomScale = 6.0
        scroll.showsVerticalScrollIndicator = false
        scroll.showsHorizontalScrollIndicator = false
        scroll.bouncesZoom = true
        scroll.backgroundColor = .clear

        let imageView = UIImageView(image: image)
        imageView.contentMode = .scaleAspectFit
        imageView.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(imageView)

        NSLayoutConstraint.activate([
            imageView.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor),
            imageView.heightAnchor.constraint(equalTo: scroll.frameLayoutGuide.heightAnchor),
            imageView.centerXAnchor.constraint(equalTo: scroll.contentLayoutGuide.centerXAnchor),
            imageView.centerYAnchor.constraint(equalTo: scroll.contentLayoutGuide.centerYAnchor),
        ])

        let doubleTap = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.handleDoubleTap(_:)))
        doubleTap.numberOfTapsRequired = 2
        scroll.addGestureRecognizer(doubleTap)

        let singleTap = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.handleSingleTap))
        singleTap.numberOfTapsRequired = 1
        singleTap.require(toFail: doubleTap)
        scroll.addGestureRecognizer(singleTap)

        context.coordinator.imageView = imageView
        context.coordinator.scrollView = scroll
        return scroll
    }

    func updateUIView(_ scroll: UIScrollView, context: Context) {
        context.coordinator.parent = self
        if context.coordinator.imageView?.image !== image {
            context.coordinator.imageView?.image = image
        }
    }

    final class Coordinator: NSObject, UIScrollViewDelegate {
        var parent: ZoomableScrollImageRepresentable
        weak var imageView: UIImageView?
        weak var scrollView: UIScrollView?

        init(_ parent: ZoomableScrollImageRepresentable) {
            self.parent = parent
        }

        func viewForZooming(in scrollView: UIScrollView) -> UIView? {
            imageView
        }

        func scrollViewDidZoom(_ scrollView: UIScrollView) {
            parent.onZoomChanged(scrollView.zoomScale > 1.02)
        }

        @objc func handleSingleTap() {
            parent.onSingleTap()
        }

        @objc func handleDoubleTap(_ gesture: UITapGestureRecognizer) {
            guard let scroll = scrollView, let imgView = imageView else { return }
            if scroll.zoomScale > 1.05 {
                scroll.setZoomScale(1.0, animated: true)
            } else {
                let pt = gesture.location(in: imgView)
                let size = CGSize(
                    width: scroll.bounds.width / 2.6,
                    height: scroll.bounds.height / 2.6
                )
                let rect = CGRect(x: pt.x - size.width / 2, y: pt.y - size.height / 2, width: size.width, height: size.height)
                scroll.zoom(to: rect, animated: true)
            }
        }
    }
}

private struct AnimatedFramesRepresentable: UIViewRepresentable {
    let frames: [UIImage]
    let duration: Double

    func makeUIView(context: Context) -> UIImageView {
        let iv = UIImageView()
        iv.contentMode = .scaleAspectFit
        iv.animationImages = frames
        iv.animationDuration = duration
        iv.startAnimating()
        return iv
    }

    func updateUIView(_ uiView: UIImageView, context: Context) {
        if uiView.animationImages?.count != frames.count {
            uiView.stopAnimating()
            uiView.animationImages = frames
            uiView.animationDuration = duration
            uiView.startAnimating()
        }
    }
}
