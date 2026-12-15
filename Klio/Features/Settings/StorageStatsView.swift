import SwiftUI

struct StorageStatsView: View {
    @Environment(KlioStore.self) private var store

    @State private var analytics: StorageAnalytics?
    @State private var isLoading = true
    @State private var errorMessage: String?

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                if isLoading && analytics == nil {
                    ProgressView("Analyse du stockage…")
                        .padding(.top, 48)
                } else if let errorMessage, analytics == nil {
                    ContentUnavailableView {
                        Label("Analyse indisponible", systemImage: "externaldrive.badge.exclamationmark")
                    } description: {
                        Text(errorMessage)
                    } actions: {
                        Button("Réessayer") { Task { await load() } }
                            .buttonStyle(.borderedProminent)
                    }
                    .padding(.top, 40)
                } else if let analytics {
                    quotaCard(analytics)
                    categoriesCard(analytics)
                    if !analytics.history.isEmpty {
                        historyCard(analytics.history)
                    }
                }
            }
            .padding(.horizontal, DS.Spacing.pageMargin)
            .padding(.vertical, 12)
        }
        .canvasBackground()
        .navigationTitle("Stockage kDrive")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { await load() }
    }

    private func quotaCard(_ a: StorageAnalytics) -> some View {
        let ratio = a.driveSize > 0 ? min(1.0, Double(a.usedSize) / Double(a.driveSize)) : 0
        return VStack(alignment: .leading, spacing: 10) {
            SectionOverline(title: "Quota du Drive")
            HStack(alignment: .firstTextBaseline) {
                Text(ByteCountFormatter.string(fromByteCount: Int64(a.usedSize), countStyle: .file))
                    .font(.title2.weight(.semibold))
                    .monospacedDigit()
                Text("sur \(ByteCountFormatter.string(fromByteCount: Int64(a.driveSize), countStyle: .file))")
                    .font(.subheadline)
                    .monospacedDigit()
                    .foregroundStyle(.secondary)
                Spacer()
                Text("\(Int((ratio * 100).rounded())) %")
                    .font(.subheadline.weight(.semibold))
                    .monospacedDigit()
                    .foregroundStyle(DS.Surface.accent)
            }

            ProgressView(value: ratio)
                .tint(ratio > 0.9 ? DS.Status.errorInk : DS.Surface.accent)
        }
        .padding(14)
        .panelSurface()
    }

    private func categoriesCard(_ a: StorageAnalytics) -> some View {
        let maxCat = max(1, a.categories.map(\.totalBytes).max() ?? 1)
        return VStack(alignment: .leading, spacing: 12) {
            SectionOverline(title: "Répartition (50 plus gros fichiers)")
            ForEach(a.categories, id: \.key) { cat in
                VStack(alignment: .leading, spacing: 5) {
                    HStack {
                        Circle()
                            .fill(Color(klioHex: cat.color))
                            .frame(width: 9, height: 9)
                        Text(cat.label)
                            .font(.subheadline.weight(.medium))
                        Spacer()
                        Text("\(cat.fileCount) · \(ByteCountFormatter.string(fromByteCount: Int64(cat.totalBytes), countStyle: .file))")
                            .font(.caption.weight(.medium))
                            .monospacedDigit()
                            .foregroundStyle(.secondary)
                    }
                    GeometryReader { geo in
                        let w = geo.size.width * CGFloat(Double(cat.totalBytes) / Double(maxCat))
                        RoundedRectangle(cornerRadius: 4, style: .continuous)
                            .fill(DS.Surface.tray)
                            .overlay(alignment: .leading) {
                                RoundedRectangle(cornerRadius: 4, style: .continuous)
                                    .fill(Color(klioHex: cat.color))
                                    .frame(width: max(4, w))
                            }
                    }
                    .frame(height: 7)
                }
            }
        }
        .padding(14)
        .panelSurface()
    }

    private func historyCard(_ points: [StorageHistoryPoint]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionOverline(title: "Historique 30 jours")
            ForEach(points.suffix(7).reversed(), id: \.timestamp) { pt in
                HStack {
                    Text(Date(timeIntervalSince1970: TimeInterval(pt.timestamp)).formatted(date: .abbreviated, time: .omitted))
                        .font(.caption)
                        .monospacedDigit()
                        .foregroundStyle(.secondary)
                    Spacer()
                    Text("Fichiers : \(ByteCountFormatter.string(fromByteCount: Int64(pt.filesBytes), countStyle: .file))")
                        .font(.caption.weight(.medium))
                        .monospacedDigit()
                }
            }
        }
        .padding(14)
        .panelSurface()
    }

    private func load() async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            analytics = try await store.engine.getStorageAnalytics()
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
