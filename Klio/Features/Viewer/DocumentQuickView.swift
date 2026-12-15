import AVFoundation
import PDFKit
import SwiftUI

struct DocumentQuickView: View {
    @Environment(KlioStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let file: FileItem

    @State private var pdfData: Data?
    @State private var textContent: String = ""
    @State private var originalText: String = ""
    @State private var isLoading = true
    @State private var isSaving = false
    @State private var errorMessage: String?
    @State private var audioPlayer: AVPlayer?
    @State private var isAudioPlaying = false

    var body: some View {
        NavigationStack {
            Group {
                if isLoading {
                    ProgressView("Chargement…")
                } else if let errorMessage {
                    ContentUnavailableView {
                        Label("Aperçu indisponible", systemImage: "doc.questionmark")
                    } description: {
                        Text(errorMessage)
                    } actions: {
                        Button("Télécharger / Partager") {
                            Task {
                                if let url = await store.enqueueDownload(file: file) {
                                    shareLocalFile(url)
                                }
                            }
                        }
                        .buttonStyle(.borderedProminent)
                    }
                } else if let pdfData, let doc = PDFDocument(data: pdfData) {
                    PDFKitRepresentable(document: doc)
                        .ignoresSafeArea(edges: .bottom)
                } else if file.mediaKind == .text {
                    TextEditor(text: $textContent)
                        .font(.system(.callout, design: .monospaced))
                        .padding(12)
                        .canvasBackground()
                } else if file.mediaKind == .audio {
                    VStack(spacing: 18) {
                        Image(systemName: "waveform.circle.fill")
                            .font(.system(size: 64))
                            .foregroundStyle(DS.Surface.accent)
                        Text(file.name)
                            .font(.headline)
                            .multilineTextAlignment(.center)
                        Text(file.formattedSize)
                            .font(.caption)
                            .monospacedDigit()
                            .foregroundStyle(.secondary)
                        Button {
                            if isAudioPlaying {
                                audioPlayer?.pause()
                                isAudioPlaying = false
                            } else {
                                audioPlayer?.play()
                                isAudioPlaying = true
                            }
                        } label: {
                            Label(isAudioPlaying ? "Pause" : "Lire", systemImage: isAudioPlaying ? "pause.fill" : "play.fill")
                                .frame(minWidth: 140)
                        }
                        .buttonStyle(.borderedProminent)
                    }
                    .padding()
                } else {
                    ContentUnavailableView(
                        file.name,
                        systemImage: KlioGridCell.symbol(for: file.mediaKind),
                        description: Text("Téléchargez le fichier pour l'ouvrir dans une app compatible.")
                    )
                }
            }
            .navigationTitle(file.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Fermer") { dismiss() }
                }
                ToolbarItemGroup(placement: .topBarTrailing) {
                    if file.mediaKind == .text && textContent != originalText {
                        Button {
                            Task { await saveText() }
                        } label: {
                            if isSaving { ProgressView().controlSize(.small) } else { Text("Enregistrer") }
                        }
                    }
                    Button {
                        store.inspectorFile = file
                    } label: {
                        Image(systemName: "info.circle")
                    }
                    Button {
                        Task {
                            if let url = await store.enqueueDownload(file: file) {
                                shareLocalFile(url)
                            }
                        }
                    } label: {
                        Image(systemName: "square.and.arrow.up")
                    }
                }
            }
        }
        .task { await load() }
        .onDisappear { audioPlayer?.pause() }
    }

    private func load() async {
        isLoading = true
        defer { isLoading = false }
        do {
            switch file.mediaKind {
            case .pdf:
                if let urlStr = try? await store.engine.mediaStreamUrl(fileId: file.id, mode: "download"),
                   let url = URL(string: urlStr) {
                    let (data, _) = try await URLSession.shared.data(from: url)
                    pdfData = data
                }
            case .document:
                let converted = try await store.engine.fetchPreviewDocument(fileId: file.id, convertAs: "pdf", password: nil)
                pdfData = converted
            case .text:
                let txt = try await store.engine.fetchTextContent(fileId: file.id)
                textContent = txt
                originalText = txt
            case .audio:
                let urlStr = try await store.engine.mediaStreamUrl(fileId: file.id, mode: "download")
                if let url = URL(string: urlStr) {
                    let player = AVPlayer(url: url)
                    self.audioPlayer = player
                    player.play()
                    isAudioPlaying = true
                }
            default:
                errorMessage = "Format : \(file.extensionType ?? file.mimeType ?? "fichier")"
            }
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func saveText() async {
        isSaving = true
        defer { isSaving = false }
        do {
            _ = try await store.engine.updateTextFile(fileId: file.id, content: textContent)
            originalText = textContent
            store.dataRevision += 1
        } catch {
            store.showError("Sauvegarde impossible", error: error)
        }
    }

    private func shareLocalFile(_ url: URL) {
        let av = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .first?.windows.first?.rootViewController?
            .present(av, animated: true)
    }
}

private struct PDFKitRepresentable: UIViewRepresentable {
    let document: PDFDocument

    func makeUIView(context: Context) -> PDFView {
        let view = PDFView()
        view.autoScales = true
        view.document = document
        return view
    }

    func updateUIView(_ uiView: PDFView, context: Context) {
        if uiView.document !== document {
            uiView.document = document
        }
    }
}
