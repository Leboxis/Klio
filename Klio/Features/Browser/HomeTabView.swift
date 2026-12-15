import SwiftUI

struct HomeTabView: View {
    @Environment(KlioStore.self) private var store
    @State private var activeCollection: SpecialCollection?

    private struct QuickSpace: Identifiable {
        let id: String
        let title: String
        let icon: String
        let tint: Color
        let collection: SpecialCollection
    }

    private let quickSpaces: [QuickSpace] = [
        QuickSpace(id: "recents", title: "Récents", icon: "clock.fill", tint: DS.Surface.accent, collection: .recents),
        QuickSpace(id: "last_mod", title: "Modifiés", icon: "sparkles", tint: DS.Status.okInk, collection: .lastModified),
        QuickSpace(id: "largest", title: "Plus gros", icon: "chart.bar.fill", tint: DS.Status.warningInk, collection: .largest),
        QuickSpace(id: "versions", title: "Versionnés", icon: "clock.arrow.circlepath", tint: Color.purple, collection: .mostVersions),
        QuickSpace(id: "shared", title: "Partagés", icon: "person.2.fill", tint: DS.Surface.accent, collection: .sharedWithMe),
        QuickSpace(id: "links", title: "Liens publics", icon: "link", tint: DS.Status.okInk, collection: .links),
        QuickSpace(id: "dropboxes", title: "Dépôts", icon: "tray.and.arrow.down.fill", tint: DS.Status.warningInk, collection: .dropboxes),
        QuickSpace(id: "trash", title: "Corbeille", icon: "trash.fill", tint: DS.Status.errorInk, collection: .trash),
    ]

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(quickSpaces) { space in
                            NavigationLink(value: space.collection) {
                                HStack(spacing: 6) {
                                    Image(systemName: space.icon)
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(space.tint)
                                    Text(space.title)
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(.primary)
                                }
                                .padding(.horizontal, 11)
                                .padding(.vertical, 7)
                                .background(DS.Surface.tray, in: Capsule())
                                .overlay {
                                    Capsule().strokeBorder(DS.Surface.hairline, lineWidth: 1)
                                }
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.horizontal, DS.Spacing.pageMargin)
                    .padding(.vertical, 8)
                }

                DirectoryBrowserView(
                    source: .directory(id: 1, title: store.driveInfo?.name ?? "Klio Drive"),
                    store: store
                )
            }
            .navigationDestination(for: SpecialCollection.self) { col in
                DirectoryBrowserView(source: .special(col), store: store)
            }
        }
    }
}
