import SwiftUI

struct RootTabView: View {
    @Environment(KlioStore.self) private var store

    var body: some View {
        @Bindable var bindStore = store
        ZStack {
            if !store.hasToken {
                TokenOnboardingView(initialDriveId: store.driveId)
            } else if store.isAppLockEnabled && !store.isUnlocked {
                lockView
            } else {
                TabView(selection: $bindStore.selectedTab) {
                    Tab(AppTab.home.title, systemImage: AppTab.home.symbol, value: AppTab.home) {
                        HomeTabView()
                            .environment(\.isActiveTab, store.selectedTab == .home)
                    }

                    Tab(AppTab.favorites.title, systemImage: AppTab.favorites.symbol, value: AppTab.favorites) {
                        FavoritesTabView()
                            .environment(\.isActiveTab, store.selectedTab == .favorites)
                    }

                    Tab(AppTab.tags.title, systemImage: AppTab.tags.symbol, value: AppTab.tags) {
                        TagsTabView()
                            .environment(\.isActiveTab, store.selectedTab == .tags)
                    }

                    Tab(AppTab.settings.title, systemImage: AppTab.settings.symbol, value: AppTab.settings) {
                        SettingsTabView()
                            .environment(\.isActiveTab, store.selectedTab == .settings)
                    }
                }
                .tint(DS.Surface.accent)
            }

            // Global non-blocking top ErrorBanner
            if let err = store.errorBanner {
                VStack {
                    ErrorBanner(title: err.title, message: err.message) {
                        withAnimation(Motion.animation(DS.Spring.snappy)) {
                            store.errorBanner = nil
                        }
                    }
                    .padding(.top, 8)
                    Spacer()
                }
            }

            // Global bottom UndoToastBanner
            if let undo = store.undoBanner {
                VStack {
                    Spacer()
                    UndoToastBanner(
                        label: undo.message,
                        onUndo: { Task { await store.triggerUndo() } },
                        onDismiss: {
                            withAnimation(Motion.animation(DS.Spring.snappy)) {
                                store.undoBanner = nil
                            }
                        }
                    )
                    .padding(.bottom, 68)
                }
            }
        }
        .sheet(item: $bindStore.inspectorFile) { file in
            FileInspectorSheet(file: file)
        }
        .sheet(isPresented: $bindStore.showTransferSheet) {
            TransferSheet()
        }
        .fullScreenCover(item: $bindStore.activeViewer) { presentation in
            MediaViewerOverlay(presentation: presentation) {
                store.activeViewer = nil
            }
        }
    }

    private var lockView: some View {
        VStack(spacing: 18) {
            Image(systemName: "lock.shield.fill")
                .font(.system(size: 52))
                .foregroundStyle(DS.Surface.accent)
            Text("Klio est verrouillé")
                .pageTitleStyle()
            Text("Déverrouillez avec Face ID pour accéder à votre Drive.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
            Button("Déverrouiller") {
                Task { _ = await store.authenticateBiometrics() }
            }
            .buttonStyle(.borderedProminent)
            .controlSize(.large)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .canvasBackground()
        .task {
            _ = await store.authenticateBiometrics()
        }
    }
}
