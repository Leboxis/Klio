import SwiftUI

struct SettingsTabView: View {
    @Environment(KlioStore.self) private var store

    @State private var showTokenSheet = false
    @State private var cacheStats: CacheStats?
    @State private var drives: [DriveInfo] = []
    @State private var waking = false
    @State private var copiedSource = false

    private let sourceURLString = "https://raw.githubusercontent.com/Leboxis/Klio/main/source.json"

    var body: some View {
        @Bindable var bindStore = store
        NavigationStack {
            List {
                accountSection
                storageSection
                gridQualitySection(bindStore: bindStore)
                cacheSection
                adminSection
                securitySection(bindStore: bindStore)
                sidestoreSection
            }
            .canvasBackground()
            .navigationTitle("Réglages")
            .sheet(isPresented: $showTokenSheet) {
                TokenOnboardingView(initialDriveId: store.driveId)
            }
            .refreshable {
                await store.bootstrap()
                refreshLocalStats()
            }
            .task {
                refreshLocalStats()
                drives = (try? await store.engine.listAccessibleDrives()) ?? []
            }
        }
    }

    private var accountSection: some View {
        Section("Compte & kDrive \(store.driveId)") {
            if let profile = store.userProfile {
                VStack(alignment: .leading, spacing: 2) {
                    Text(profile.displayName).font(.headline)
                    Text(profile.email).font(.caption).foregroundStyle(.secondary)
                }
            }

            if let info = store.driveInfo {
                LabeledContent("Drive", value: info.name)
                if let pack = info.pack {
                    LabeledContent("Offre", value: pack)
                }
                LabeledContent("ID actif", value: "\(info.id)")
                    .monospacedDigit()
            }

            if drives.count > 1 {
                Menu("Changer de kDrive") {
                    ForEach(drives, id: \.id) { drv in
                        Button {
                            Task {
                                if let tok = KeychainVault.loadToken() {
                                    try? await store.configureCredentials(token: tok, driveId: drv.id)
                                }
                            }
                        } label: {
                            Label("\(drv.name) (#\(drv.id))", systemImage: drv.id == store.driveId ? "checkmark" : "externaldrive")
                        }
                    }
                }
            }

            Button {
                waking = true
                Task {
                    _ = try? await store.engine.wakeDrive()
                    waking = false
                }
            } label: {
                HStack {
                    Label("Réveiller le Drive", systemImage: "bolt.fill")
                    Spacer()
                    if waking { ProgressView().controlSize(.small) }
                }
            }

            Button("Mettre à jour le token") {
                showTokenSheet = true
            }

            Button("Déconnecter ce Drive", role: .destructive) {
                store.disconnectToken()
            }
        }
    }

    private var storageSection: some View {
        Section("Stockage & Corbeille") {
            NavigationLink {
                StorageStatsView()
            } label: {
                Label("Analyse du stockage", systemImage: "chart.pie")
            }

            NavigationLink {
                DirectoryBrowserView(source: .special(.largest), store: store)
            } label: {
                Label("Plus gros fichiers", systemImage: "arrow.up.right.square")
            }

            NavigationLink {
                DirectoryBrowserView(source: .special(.trash), store: store)
            } label: {
                HStack {
                    Label("Corbeille", systemImage: "trash")
                    Spacer()
                    if let tc = store.trashCount, tc.count > 0 {
                        StatusPill(text: "\(tc.count)", kind: .neutral)
                    }
                }
            }
        }
    }

    private func gridQualitySection(bindStore: Bindable<KlioStore>) -> some View {
        Section {
            Picker("Qualité des miniatures", selection: Binding(
                get: { store.thumbQualityMode },
                set: { store.thumbQualityMode = $0 }
            )) {
                Text("Retina HD (/preview 1200 px)").tag(ThumbQualityMode.maxPreviewRetina)
                Text("Ultra Max API (/preview 4096 px)").tag(ThumbQualityMode.maxPreviewUltra)
                Text("Standard API (400 × 400 px)").tag(ThumbQualityMode.standardApi400)
            }

            Picker("Colonnes en grille", selection: Binding(
                get: { store.gridColumns },
                set: { store.gridColumns = $0 }
            )) {
                Text("2 colonnes (Grand)").tag(2)
                Text("3 colonnes (Équilibré)").tag(3)
                Text("4 colonnes (Dense)").tag(4)
            }

            Picker("Plafond cache disque", selection: Binding(
                get: { store.thumbCacheLimitMB },
                set: { store.thumbCacheLimitMB = $0 }
            )) {
                Text("256 Mo").tag(256)
                Text("512 Mo").tag(512)
                Text("1 Go").tag(1024)
                Text("2 Go").tag(2048)
            }
        } header: {
            Text("Grille & Résolution maximale")
        } footer: {
            Text("Les photos utilisent /preview haute résolution et les vidéos utilisent la miniature maximale autorisée par l'API kDrive (400 × 400 px).")
        }
    }

    private var cacheSection: some View {
        Section("Cache & Diagnostics") {
            if let stats = cacheStats {
                LabeledContent("Miniatures sur disque",
                               value: ByteCountFormatter.string(fromByteCount: Int64(stats.thumbDiskBytes), countStyle: .file))
                    .monospacedDigit()
                LabeledContent("Miniatures en RAM", value: "\(stats.thumbRamEntries)")
                    .monospacedDigit()
                LabeledContent("Métadonnées indexées", value: "\(stats.dbCachedFiles)")
                    .monospacedDigit()
            }

            NavigationLink {
                ThumbnailInspectorView()
            } label: {
                Label("Inspecteur des miniatures", systemImage: "viewfinder")
            }

            Button(role: .destructive) {
                Task {
                    try? await store.engine.purgeCaches()
                    ThumbnailLoader.shared.clearMemory()
                    refreshLocalStats()
                }
            } label: {
                Label("Purger tout le cache local", systemImage: "trash.slash")
            }
        }
    }

    private var adminSection: some View {
        Section("Administration") {
            NavigationLink {
                DriveAdminView()
            } label: {
                Label("Paramètres, utilisateurs & journal", systemImage: "slider.horizontal.3")
            }
        }
    }

    private func securitySection(bindStore: Bindable<KlioStore>) -> some View {
        Section("Sécurité") {
            Toggle(isOn: Binding(
                get: { store.isAppLockEnabled },
                set: { store.setAppLock($0) }
            )) {
                Label("Verrouiller avec Face ID", systemImage: "faceid")
            }
        }
    }

    private var sidestoreSection: some View {
        Section("SideStore & Version") {
            let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0.1"
            let build = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "1"
            LabeledContent("Version", value: "\(version) (\(build))")
                .monospacedDigit()

            Button {
                UIPasteboard.general.string = sourceURLString
                copiedSource = true
                Task {
                    try? await Task.sleep(for: .seconds(2))
                    copiedSource = false
                }
            } label: {
                HStack {
                    Label("Copier source.json SideStore", systemImage: "doc.on.doc")
                    Spacer()
                    if copiedSource {
                        StatusPill(text: "Copié", kind: .ok)
                    }
                }
            }

            if let deepURL = URL(string: "sidestore://source?url=\(sourceURLString)") {
                Link(destination: deepURL) {
                    Label("Ajouter la source dans SideStore", systemImage: "arrow.down.app")
                }
            }
        }
    }

    private func refreshLocalStats() {
        cacheStats = store.engine.cacheStats()
    }
}
