import AVFoundation
import AVKit
import Observation
import SwiftUI
import UIKit

@Observable
final class PlaybackClock {
    var currentTime: Double = 0
    var duration: Double = 0
    var bufferedEnd: Double = 0
    var isPlaying: Bool = false
    var isBuffering: Bool = false
    var isReady: Bool = false
}

struct KlioVideoPlayerView: View {
    let file: FileItem
    let isActive: Bool
    let engine: KlioEngine
    let onControlsInteractionChanged: (Bool) -> Void
    let onToggleChrome: () -> Void

    @State private var player: AVPlayer?
    @State private var clock = PlaybackClock()
    @State private var poster: UIImage?
    @State private var errorMessage: String?
    @State private var isMuted = false
    @State private var rate: Float = 1.0
    @State private var pipController: AVPictureInPictureController?
    @State private var timeObserver: Any?
    @State private var statusObs: NSKeyValueObservation?
    @State private var bufferObs: NSKeyValueObservation?
    @State private var airplayObs: NSKeyValueObservation?
    @State private var skipFeedback: String?
    @State private var stallTask: Task<Void, Never>?

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()

            if let player {
                PlayerLayerHostView(player: player, onSetupPiP: { layer in
                    if AVPictureInPictureController.isPictureInPictureSupported(), pipController == nil {
                        pipController = AVPictureInPictureController(playerLayer: layer)
                    }
                })
                .ignoresSafeArea()
            }

            if !clock.isReady, let poster {
                Image(uiImage: poster)
                    .resizable()
                    .scaledToFit()
                    .ignoresSafeArea()
            }

            // Gesture zones: center tap toggles chrome, double-tap left/right jumps ±10s, long-press speeds to 2x
            HStack(spacing: 0) {
                Color.clear
                    .contentShape(Rectangle())
                    .onTapGesture(count: 2) { seek(by: -10) }
                    .onTapGesture(count: 1) { onToggleChrome() }

                Color.clear
                    .contentShape(Rectangle())
                    .onTapGesture(count: 2) { togglePlayPause() }
                    .onTapGesture(count: 1) { onToggleChrome() }
                    .onLongPressGesture(minimumDuration: 0.3, perform: {}, onPressingChanged: { pressing in
                        player?.rate = pressing ? 2.0 : (clock.isPlaying ? rate : 0)
                    })

                Color.clear
                    .contentShape(Rectangle())
                    .onTapGesture(count: 2) { seek(by: 10) }
                    .onTapGesture(count: 1) { onToggleChrome() }
            }

            if clock.isBuffering && errorMessage == nil {
                ProgressView()
                    .tint(.white)
                    .scaleEffect(1.2)
            }

            if let skipFeedback {
                Text(skipFeedback)
                    .font(.headline.weight(.semibold))
                    .monospacedDigit()
                    .foregroundStyle(.white)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 8)
                    .background(Color.black.opacity(0.65), in: Capsule())
                    .transition(.opacity)
            }

            if let errorMessage {
                VStack(spacing: 10) {
                    Image(systemName: "exclamationmark.triangle.fill")
                        .font(.title2)
                        .foregroundStyle(DS.Status.warningInk)
                    Text(errorMessage)
                        .font(.footnote)
                        .foregroundStyle(.white)
                        .multilineTextAlignment(.center)
                    Button("Réessayer") {
                        Task { await preparePlayer(useTempURL: true) }
                    }
                    .buttonStyle(.borderedProminent)
                }
                .padding(20)
                .background(Color.black.opacity(0.75), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .padding()
            }

            // Video transport scrubber docked neatly above bottom edge
            VStack {
                Spacer()
                VideoTransportBar(
                    clock: clock,
                    isMuted: $isMuted,
                    rate: $rate,
                    canPiP: pipController?.isPictureInPicturePossible ?? false,
                    onTogglePlay: togglePlayPause,
                    onSeek: seek(to:),
                    onScrubbingChanged: onControlsInteractionChanged,
                    onRateChanged: { newRate in
                        rate = newRate
                        if clock.isPlaying { player?.rate = newRate }
                    },
                    onToggleMute: {
                        isMuted.toggle()
                        player?.isMuted = isMuted
                    },
                    onTogglePiP: {
                        guard let pip = pipController else { return }
                        if pip.isPictureInPictureActive { pip.stopPictureInPicture() } else { pip.startPictureInPicture() }
                    }
                )
                .padding(.horizontal, 14)
                .padding(.bottom, 64)
            }
        }
        .task(id: "\(file.id)-\(isActive)") {
            if isActive {
                if poster == nil {
                    poster = await ThumbnailLoader.shared.loadThumbnail(
                        engine: engine,
                        file: file,
                        mode: .standardApi400,
                        isTrashed: false,
                        targetPixelSize: 800
                    )
                }
                await preparePlayer(useTempURL: false)
            } else {
                teardown()
            }
        }
        .onDisappear {
            teardown()
        }
    }

    private func preparePlayer(useTempURL: Bool) async {
        teardown()
        errorMessage = nil
        clock.isBuffering = true

        do {
            let urlStr: String
            if useTempURL {
                urlStr = try await engine.getTemporaryUrl(fileId: file.id)
            } else {
                urlStr = try await engine.mediaStreamUrl(fileId: file.id, mode: "download")
            }
            guard !Task.isCancelled, let url = URL(string: urlStr) else { return }

            try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
            try? AVAudioSession.sharedInstance().setActive(true)

            let asset = AVURLAsset(url: url)
            let item = AVPlayerItem(asset: asset)
            item.preferredForwardBufferDuration = 6.0

            let avPlayer = AVPlayer(playerItem: item)
            avPlayer.automaticallyWaitsToMinimizeStalling = true
            avPlayer.isMuted = isMuted
            avPlayer.allowsExternalPlayback = true

            statusObs = item.observe(\.status, options: [.new]) { itm, _ in
                Task { @MainActor in
                    if itm.status == .readyToPlay {
                        clock.isReady = true
                        clock.isBuffering = false
                        let dur = itm.duration.seconds
                        if dur.isFinite && dur > 0 { clock.duration = dur }
                    } else if itm.status == .failed {
                        errorMessage = itm.error?.localizedDescription ?? "Format vidéo non lisible par AVPlayer."
                        clock.isBuffering = false
                    }
                }
            }

            bufferObs = avPlayer.observe(\.timeControlStatus, options: [.new]) { pl, _ in
                Task { @MainActor in
                    clock.isPlaying = pl.timeControlStatus == .playing
                    clock.isBuffering = pl.timeControlStatus == .waitingToPlayAtSpecifiedRate
                    if clock.isBuffering {
                        startStallWatchdog()
                    } else {
                        stallTask?.cancel()
                    }
                }
            }

            airplayObs = avPlayer.observe(\.isExternalPlaybackActive, options: [.new]) { pl, _ in
                if pl.isExternalPlaybackActive && !useTempURL {
                    let pos = pl.currentTime().seconds
                    Task { @MainActor in
                        await preparePlayer(useTempURL: true)
                        if pos.isFinite && pos > 1 { seek(to: pos) }
                    }
                }
            }

            let interval = CMTime(seconds: 0.2, preferredTimescale: 600)
            timeObserver = avPlayer.addPeriodicTimeObserver(forInterval: interval, queue: .main) { time in
                let sec = time.seconds
                if sec.isFinite { clock.currentTime = sec }
                if let range = avPlayer.currentItem?.loadedTimeRanges.first?.timeRangeValue {
                    let end = (range.start + range.duration).seconds
                    if end.isFinite { clock.bufferedEnd = end }
                }
            }

            self.player = avPlayer
            avPlayer.playImmediately(atRate: rate)
        } catch {
            errorMessage = error.localizedDescription
            clock.isBuffering = false
        }
    }

    private func startStallWatchdog() {
        stallTask?.cancel()
        stallTask = Task {
            try? await Task.sleep(for: .seconds(15))
            guard !Task.isCancelled, clock.isBuffering else { return }
            let pos = clock.currentTime
            await preparePlayer(useTempURL: true)
            if pos > 1 { seek(to: pos) }
        }
    }

    private func togglePlayPause() {
        guard let player else { return }
        if player.timeControlStatus == .playing {
            player.pause()
            clock.isPlaying = false
        } else {
            player.playImmediately(atRate: rate)
            clock.isPlaying = true
        }
    }

    private func seek(to seconds: Double) {
        let clamped = max(0, min(clock.duration, seconds))
        player?.seek(to: CMTime(seconds: clamped, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero)
        clock.currentTime = clamped
    }

    private func seek(by delta: Double) {
        seek(to: clock.currentTime + delta)
        withAnimation(Motion.animation(DS.Spring.snappy)) {
            skipFeedback = delta > 0 ? "+\(Int(delta)) s" : "\(Int(delta)) s"
        }
        Task {
            try? await Task.sleep(for: .milliseconds(700))
            withAnimation(Motion.animation(DS.Spring.snappy)) {
                skipFeedback = nil
            }
        }
    }

    private func teardown() {
        stallTask?.cancel()
        stallTask = nil
        if let obs = timeObserver {
            player?.removeTimeObserver(obs)
            timeObserver = nil
        }
        statusObs?.invalidate()
        bufferObs?.invalidate()
        airplayObs?.invalidate()
        statusObs = nil
        bufferObs = nil
        airplayObs = nil
        player?.pause()
        player = nil
        pipController = nil
        clock.isPlaying = false
    }
}

private struct VideoTransportBar: View {
    let clock: PlaybackClock
    @Binding var isMuted: Bool
    @Binding var rate: Float
    let canPiP: Bool
    let onTogglePlay: () -> Void
    let onSeek: (Double) -> Void
    let onScrubbingChanged: (Bool) -> Void
    let onRateChanged: (Float) -> Void
    let onToggleMute: () -> Void
    let onTogglePiP: () -> Void

    @State private var scrubTime: Double = 0
    @State private var isScrubbing = false

    var body: some View {
        VStack(spacing: 8) {
            Slider(
                value: Binding(
                    get: { isScrubbing ? scrubTime : clock.currentTime },
                    set: { val in
                        scrubTime = val
                        onSeek(val)
                    }
                ),
                in: 0...max(1, clock.duration),
                onEditingChanged: { editing in
                    isScrubbing = editing
                    onScrubbingChanged(editing)
                }
            )
            .tint(DS.Surface.accent)

            HStack(spacing: 14) {
                Button(action: onTogglePlay) {
                    Image(systemName: clock.isPlaying ? "pause.fill" : "play.fill")
                        .font(.title3)
                        .foregroundStyle(.white)
                        .frame(width: 32, height: 32)
                }

                Text("\(KlioGridCell.formatDuration(isScrubbing ? scrubTime : clock.currentTime)) / \(KlioGridCell.formatDuration(clock.duration))")
                    .font(.caption.weight(.medium))
                    .monospacedDigit()
                    .foregroundStyle(.white.opacity(0.9))

                Spacer()

                Menu {
                    ForEach([Float(0.5), 1.0, 1.25, 1.5, 2.0], id: \.self) { r in
                        Button {
                            onRateChanged(r)
                        } label: {
                            Label("\(String(format: "%.2g", r))×", systemImage: rate == r ? "checkmark" : "speedometer")
                        }
                    }
                } label: {
                    Text("\(String(format: "%.2g", rate))×")
                        .font(.caption.weight(.semibold))
                        .monospacedDigit()
                        .foregroundStyle(.white)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(Color.white.opacity(0.14), in: Capsule())
                }

                Button(action: onToggleMute) {
                    Image(systemName: isMuted ? "speaker.slash.fill" : "speaker.wave.2.fill")
                        .font(.callout)
                        .foregroundStyle(.white)
                }

                if canPiP {
                    Button(action: onTogglePiP) {
                        Image(systemName: "pip.enter")
                            .font(.callout)
                            .foregroundStyle(.white)
                    }
                }

                AirPlayRouteButton()
                    .frame(width: 24, height: 24)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .floatingChrome(RoundedRectangle(cornerRadius: DS.Radius.panel, style: .continuous), interactive: true)
    }
}

private struct PlayerLayerHostView: UIViewRepresentable {
    let player: AVPlayer
    let onSetupPiP: (AVPlayerLayer) -> Void

    func makeUIView(context: Context) -> PlayerContainerUIView {
        let view = PlayerContainerUIView()
        view.playerLayer.videoGravity = .resizeAspect
        view.playerLayer.player = player
        onSetupPiP(view.playerLayer)
        return view
    }

    func updateUIView(_ uiView: PlayerContainerUIView, context: Context) {
        if uiView.playerLayer.player !== player {
            uiView.playerLayer.player = player
        }
    }

    final class PlayerContainerUIView: UIView {
        override class var layerClass: AnyClass { AVPlayerLayer.self }
        var playerLayer: AVPlayerLayer { layer as! AVPlayerLayer }
    }
}

private struct AirPlayRouteButton: UIViewRepresentable {
    func makeUIView(context: Context) -> AVRoutePickerView {
        let picker = AVRoutePickerView()
        picker.activeTintColor = UIColor(DS.Surface.accent)
        picker.tintColor = .white
        return picker
    }

    func updateUIView(_ uiView: AVRoutePickerView, context: Context) {}
}
