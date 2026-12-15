import SwiftUI

struct FavoritesTabView: View {
    @Environment(KlioStore.self) private var store

    var body: some View {
        NavigationStack {
            DirectoryBrowserView(
                source: .special(.favorites),
                store: store
            )
        }
    }
}
