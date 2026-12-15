import SwiftUI

struct DriveAdminView: View {
    @Environment(KlioStore.self) private var store

    @State private var settings: DriveSettings?
    @State private var users: [DriveUser] = []
    @State private var activities: [ActivityEntry] = []
    @State private var imports: [ExternalImport] = []
    @State private var isLoading = true

    var body: some View {
        List {
            if isLoading && settings == nil {
                ProgressView("Chargement…")
            }

            if let settings {
                Section("Paramètres du Drive") {
                    row("Recherche contenu", enabled: settings.canUseContentSearchLabel)
                    row("Office en ligne", enabled: settings.officeEnabled)
                    row("Liens publics", enabled: settings.publicLinksEnabled)
                    row("Dossiers privés", enabled: settings.privateFilesEnabled)
                    row("Rapports stockage", enabled: settings.storageReportEnabled)
                    if let days = settings.versioningDays {
                        LabeledContent("Rétention versions", value: "\(days) j")
                            .monospacedDigit()
                    }
                    if let tdays = settings.trashRetentionDays {
                        LabeledContent("Rétention corbeille", value: "\(tdays) j")
                            .monospacedDigit()
                    }
                }
            }

            if !users.isEmpty {
                Section("Utilisateurs (\(users.count))") {
                    ForEach(users, id: \.id) { u in
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(u.displayName).font(.subheadline.weight(.medium))
                                Text(u.email).font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer()
                            if let role = u.role {
                                StatusPill(text: role, kind: u.isLocked ? .error : .neutral)
                            }
                        }
                    }
                }
            }

            if !imports.isEmpty {
                Section("Imports externes") {
                    ForEach(imports, id: \.id) { imp in
                        HStack {
                            Text(imp.source ?? "Import #\(imp.id)")
                                .font(.subheadline)
                            Spacer()
                            StatusPill(text: imp.status, kind: imp.errorCount > 0 ? .warning : .ok)
                        }
                    }
                }
            }

            if !activities.isEmpty {
                Section("Journal d'activité récent") {
                    ForEach(activities.prefix(30), id: \.id) { act in
                        VStack(alignment: .leading, spacing: 3) {
                            HStack {
                                Text(act.action).font(.caption.weight(.semibold))
                                Spacer()
                                Text(Date(timeIntervalSince1970: TimeInterval(act.createdAt)).formatted(date: .abbreviated, time: .shortened))
                                    .font(.caption2)
                                    .monospacedDigit()
                                    .foregroundStyle(.secondary)
                            }
                            if let fname = act.fileName {
                                Text(fname).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                            }
                        }
                    }
                }
            }
        }
        .canvasBackground()
        .navigationTitle("Administration kDrive")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { await load() }
    }

    private func row(_ title: String, enabled: Bool) -> some View {
        HStack {
            Text(title)
            Spacer()
            StatusPill(text: enabled ? "Actif" : "Inactif", kind: enabled ? .ok : .neutral)
        }
    }

    private func load() async {
        isLoading = true
        defer { isLoading = false }
        async let s = try? store.engine.getDriveSettings()
        async let u = try? store.engine.listDriveUsers()
        async let a = try? store.engine.listDriveActivities(fileId: nil, cursor: nil, limit: 50)
        async let i = try? store.engine.listImports()
        settings = await s
        users = await u ?? []
        activities = await a ?? []
        imports = await i ?? []
    }
}

private extension DriveSettings {
    var canUseContentSearchLabel: Bool { aiEnabled }
}

struct ThumbnailInspectorView: View {
    @Environment(KlioStore.self) private var store
    @State private var items: [CachedThumbInfo] = []
    @State private var isLoading = true

    var body: some View {
        List {
            Section {
                Text("Dimensions réelles en pixels et taille disque des miniatures et aperçus HD reçus depuis l'API Infomaniak kDrive.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }

            if isLoading {
                ProgressView("Lecture du cache…")
            } else if items.isEmpty {
                ContentUnavailableView(
                    "Aucune miniature en cache",
                    systemImage: "photo",
                    description: Text("Ouvrez un dossier de photos ou vidéos puis revenez ici.")
                )
            } else {
                Section("\(items.count) miniature\(items.count > 1 ? "s" : "")") {
                    ForEach(items) { info in
                        HStack {
                            VStack(alignment: .leading, spacing: 3) {
                                HStack(spacing: 6) {
                                    Text("\(info.width) × \(info.height) px")
                                        .font(.subheadline.weight(.semibold))
                                        .monospacedDigit()
                                    if info.isHd {
                                        StatusPill(text: "HD /preview", kind: .ok)
                                    } else {
                                        StatusPill(text: "API 400", kind: .neutral)
                                    }
                                }
                                Text("Élément #\(info.fileId)\(info.isTrashed ? " · Corbeille" : "")")
                                    .font(.caption)
                                    .monospacedDigit()
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            Text(ByteCountFormatter.string(fromByteCount: Int64(info.byteCount), countStyle: .file))
                                .font(.caption.weight(.medium))
                                .monospacedDigit()
                                .foregroundStyle(.secondary)
                        }
                    }
                }
            }
        }
        .canvasBackground()
        .navigationTitle("Inspecteur miniatures")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { await load() }
    }

    private func load() async {
        isLoading = true
        items = await store.engine.inspectCachedThumbnails(limit: 120)
        isLoading = false
    }
}
