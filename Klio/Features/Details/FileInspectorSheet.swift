import SwiftUI

struct FileInspectorSheet: View {
    @Environment(KlioStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    enum TabSection: String, CaseIterable {
        case info = "Infos"
        case share = "Partage"
        case versions = "Versions"
        case comments = "Notes"
        case activity = "Activité"
    }

    let file: FileItem

    @State private var section: TabSection = .info
    @State private var detailedFile: FileItem?
    @State private var dirCount: DirectoryCount?
    @State private var fileHash: String?
    @State private var shareLink: ShareLink?
    @State private var dropbox: DropboxInfo?
    @State private var access: FileAccessSummary?
    @State private var versions: [FileVersion] = []
    @State private var comments: [FileComment] = []
    @State private var activities: [ActivityEntry] = []

    @State private var isLoading = false
    @State private var inviteEmail = ""
    @State private var newComment = ""
    @State private var linkPassword = ""
    @State private var linkRight = "public"
    @State private var showMovePicker = false
    @State private var showCopyPicker = false

    private var activeFile: FileItem { detailedFile ?? file }

    var body: some View {
        NavigationStack {
            VStack(spacing: 12) {
                DSSegmentedPicker(
                    selection: $section,
                    options: TabSection.allCases.map { ($0, $0.rawValue, nil) }
                )
                .padding(.horizontal, DS.Spacing.pageMargin)

                ScrollView {
                    VStack(spacing: 14) {
                        switch section {
                        case .info: infoSection
                        case .share: shareSection
                        case .versions: versionsSection
                        case .comments: commentsSection
                        case .activity: activitySection
                        }
                    }
                    .padding(.horizontal, DS.Spacing.pageMargin)
                    .padding(.bottom, 28)
                }
            }
            .canvasBackground()
            .navigationTitle(activeFile.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Fermer") { dismiss() }
                }
            }
            .sheet(isPresented: $showMovePicker) {
                FolderPickerSheet(title: "Déplacer vers…") { destId in
                    Task {
                        do {
                            let res = try await store.engine.moveFile(fileId: file.id, destDirId: destId, conflict: "rename")
                            store.dataRevision += 1
                            store.presentUndo(cancelId: res.cancelId, validUntil: res.validUntil, message: "Élément déplacé")
                            dismiss()
                        } catch {
                            store.showError("Déplacement impossible", error: error)
                        }
                    }
                }
            }
            .sheet(isPresented: $showCopyPicker) {
                FolderPickerSheet(title: "Copier vers…") { destId in
                    Task {
                        do {
                            _ = try await store.engine.copyFile(fileId: file.id, destDirId: destId)
                            store.dataRevision += 1
                            dismiss()
                        } catch {
                            store.showError("Copie impossible", error: error)
                        }
                    }
                }
            }
            .task { await loadInitial() }
            .onChange(of: section) { _, newSec in
                Task { await loadSection(newSec) }
            }
        }
        .presentationDetents([.large])
    }

    // MARK: - Sections

    private var infoSection: some View {
        VStack(spacing: 14) {
            VStack(spacing: 0) {
                infoRow("Identifiant", "#\(activeFile.id)", monospaced: true)
                hairline
                infoRow("Type", activeFile.kind == "dir" ? "Dossier" : (activeFile.mimeType ?? activeFile.extensionType ?? "Fichier"))
                if activeFile.kind != "dir" {
                    hairline
                    infoRow("Taille", activeFile.formattedSize, monospaced: true)
                }
                if let count = dirCount {
                    hairline
                    infoRow("Contenu", "\(count.files) fichiers · \(count.directories) dossiers", monospaced: true)
                    if let totalSz = count.totalSize {
                        hairline
                        infoRow("Taille totale", ByteCountFormatter.string(fromByteCount: Int64(totalSz), countStyle: .file), monospaced: true)
                    }
                }
                if let path = activeFile.path {
                    hairline
                    infoRow("Chemin", path)
                }
                if let ts = activeFile.lastModifiedAt {
                    hairline
                    infoRow("Modifié", Date(timeIntervalSince1970: TimeInterval(ts)).formatted(date: .abbreviated, time: .shortened), monospaced: true)
                }
                if let scan = activeFile.scanStatus {
                    hairline
                    infoRow("Analyse", scan)
                }
                if let hash = fileHash {
                    hairline
                    infoRow("Empreinte", hash, monospaced: true)
                }
            }
            .panelSurface()

            VStack(spacing: 8) {
                if activeFile.kind != "dir" && fileHash == nil {
                    actionButton("Calculer l'empreinte (Hash)", icon: "number") {
                        Task { fileHash = try? await store.engine.getFileHash(fileId: file.id) }
                    }
                }
                actionButton("Déplacer vers un dossier", icon: "folder") {
                    showMovePicker = true
                }
                actionButton("Copier vers un dossier", icon: "doc.on.doc") {
                    showCopyPicker = true
                }
                actionButton("Dupliquer sur place", icon: "plus.square.on.square") {
                    Task {
                        do {
                            _ = try await store.engine.duplicateFile(fileId: file.id, name: nil)
                            store.dataRevision += 1
                            dismiss()
                        } catch {
                            store.showError("Duplication impossible", error: error)
                        }
                    }
                }
                if activeFile.isLocked {
                    actionButton("Déverrouiller le fichier", icon: "lock.open") {
                        Task {
                            try? await store.engine.unlockFile(fileId: file.id)
                            detailedFile = try? await store.engine.getFile(fileId: file.id)
                        }
                    }
                }
                if activeFile.mediaKind == .document {
                    actionButton("Convertir (format natif Infomaniak)", icon: "wand.and.stars") {
                        Task {
                            do {
                                _ = try await store.engine.convertFile(fileId: file.id)
                                store.dataRevision += 1
                            } catch {
                                store.showError("Conversion impossible", error: error)
                            }
                        }
                    }
                }
            }
        }
    }

    private var shareSection: some View {
        VStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 10) {
                SectionOverline(title: "Lien public")

                if let link = shareLink {
                    Text(link.url)
                        .font(.caption)
                        .foregroundStyle(DS.Surface.accent)
                        .lineLimit(2)

                    HStack(spacing: 10) {
                        Button("Copier le lien") {
                            UIPasteboard.general.string = link.url
                        }
                        .buttonStyle(.borderedProminent)
                        .controlSize(.small)

                        Button("Révoquer", role: .destructive) {
                            Task {
                                try? await store.engine.deleteShareLink(fileId: file.id)
                                shareLink = nil
                            }
                        }
                        .buttonStyle(.bordered)
                        .controlSize(.small)

                        Spacer()
                        StatusPill(text: "\(link.viewsCount) vues", kind: .neutral)
                    }
                } else {
                    Picker("Accès", selection: $linkRight) {
                        Text("Public").tag("public")
                        Text("Mot de passe").tag("password")
                    }
                    .pickerStyle(.segmented)

                    if linkRight == "password" {
                        SecureField("Mot de passe du lien", text: $linkPassword)
                            .textFieldStyle(.roundedBorder)
                    }

                    Button("Créer un lien de partage") {
                        Task {
                            let cfg = ShareLinkConfig(
                                right: linkRight,
                                password: linkRight == "password" ? linkPassword : nil,
                                validUntil: nil,
                                canDownload: true,
                                canEdit: false,
                                canComment: false,
                                canSeeInfo: true,
                                canSeeStats: true,
                                canRequestAccess: false
                            )
                            do {
                                shareLink = try await store.engine.upsertShareLink(fileId: file.id, config: cfg, updateExisting: false)
                            } catch {
                                store.showError("Lien impossible", error: error)
                            }
                        }
                    }
                    .buttonStyle(.borderedProminent)
                }
            }
            .padding(14)
            .panelSurface()

            if activeFile.kind == "dir" {
                VStack(alignment: .leading, spacing: 10) {
                    SectionOverline(title: "Boîte de dépôt (Dropbox)")
                    if let dbx = dropbox {
                        Text(dbx.url)
                            .font(.caption)
                            .foregroundStyle(DS.Surface.accent)
                        HStack {
                            Button("Copier URL dépôt") { UIPasteboard.general.string = dbx.url }
                                .buttonStyle(.bordered)
                                .controlSize(.small)
                            Button("Désactiver", role: .destructive) {
                                Task {
                                    try? await store.engine.deleteDropbox(fileId: file.id)
                                    dropbox = nil
                                }
                            }
                            .buttonStyle(.bordered)
                            .controlSize(.small)
                        }
                    } else {
                        Button("Transformer en boîte de dépôt") {
                            Task {
                                let cfg = DropboxConfig(alias: nil, emailWhenFinished: false, limitFileSize: nil, password: nil, validUntil: nil)
                                dropbox = try? await store.engine.upsertDropbox(fileId: file.id, config: cfg, updateExisting: false)
                            }
                        }
                        .buttonStyle(.bordered)
                    }
                }
                .padding(14)
                .panelSurface()
            }

            VStack(alignment: .leading, spacing: 10) {
                SectionOverline(title: "Accès directs")
                HStack {
                    TextField("email@exemple.com", text: $inviteEmail)
                        .keyboardType(.emailAddress)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .textFieldStyle(.roundedBorder)
                    Button("Inviter") {
                        let email = inviteEmail.trimmingCharacters(in: .whitespacesAndNewlines)
                        guard !email.isEmpty else { return }
                        inviteEmail = ""
                        Task {
                            do {
                                try await store.engine.shareFileWithEmails(fileId: file.id, emails: [email], right: "read", message: nil)
                                access = try? await store.engine.getFileAccess(fileId: file.id)
                            } catch {
                                store.showError("Invitation impossible", error: error)
                            }
                        }
                    }
                    .buttonStyle(.borderedProminent)
                    .controlSize(.small)
                }
                if let access {
                    ForEach(access.users + access.teams + access.invitations, id: \.id) { p in
                        HStack {
                            VStack(alignment: .leading) {
                                Text(p.name).font(.subheadline.weight(.medium))
                                if let em = p.email { Text(em).font(.caption).foregroundStyle(.secondary) }
                            }
                            Spacer()
                            StatusPill(text: p.right, kind: .neutral)
                        }
                    }
                }
            }
            .padding(14)
            .panelSurface()
        }
    }

    private var versionsSection: some View {
        VStack(spacing: 10) {
            if versions.isEmpty {
                ContentUnavailableView("Aucune version", systemImage: "clock.arrow.circlepath")
            } else {
                ForEach(versions, id: \.id) { ver in
                    HStack {
                        VStack(alignment: .leading, spacing: 3) {
                            HStack(spacing: 6) {
                                Text("Version #\(ver.number ?? ver.id)")
                                    .font(.subheadline.weight(.semibold))
                                    .monospacedDigit()
                                if ver.isCurrent {
                                    StatusPill(text: "Actuelle", kind: .ok)
                                }
                            }
                            Text("\(ByteCountFormatter.string(fromByteCount: Int64(ver.size), countStyle: .file)) · \(Date(timeIntervalSince1970: TimeInterval(ver.createdAt)).formatted(date: .abbreviated, time: .shortened))")
                                .font(.caption)
                                .monospacedDigit()
                                .foregroundStyle(.secondary)
                        }
                        Spacer()
                        if !ver.isCurrent {
                            Button("Restaurer") {
                                Task {
                                    try? await store.engine.restoreVersion(fileId: file.id, versionId: ver.id, destDirId: nil)
                                    await loadSection(.versions)
                                    store.dataRevision += 1
                                }
                            }
                            .buttonStyle(.bordered)
                            .controlSize(.small)
                        }
                    }
                    .padding(12)
                    .panelSurface(radius: DS.Radius.card)
                }
            }
        }
    }

    private var commentsSection: some View {
        VStack(spacing: 12) {
            HStack {
                TextField("Ajouter un commentaire…", text: $newComment)
                    .textFieldStyle(.roundedBorder)
                Button("Envoyer") {
                    let txt = newComment.trimmingCharacters(in: .whitespacesAndNewlines)
                    guard !txt.isEmpty else { return }
                    newComment = ""
                    Task {
                        if let added = try? await store.engine.addComment(fileId: file.id, bodyText: txt, parentCommentId: nil) {
                            comments.insert(added, at: 0)
                        }
                    }
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.small)
            }

            if comments.isEmpty {
                ContentUnavailableView("Aucun commentaire", systemImage: "text.bubble")
            } else {
                ForEach(comments, id: \.id) { c in
                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Text(c.authorName).font(.caption.weight(.semibold))
                            Spacer()
                            Text(Date(timeIntervalSince1970: TimeInterval(c.createdAt)).formatted(date: .abbreviated, time: .shortened))
                                .font(.caption2)
                                .monospacedDigit()
                                .foregroundStyle(.secondary)
                        }
                        Text(c.body).font(.subheadline)
                        HStack(spacing: 12) {
                            Button {
                                Task {
                                    try? await store.engine.toggleCommentLike(fileId: file.id, commentId: c.id, like: !c.likedByMe)
                                    await loadSection(.comments)
                                }
                            } label: {
                                Label("\(c.likesCount)", systemImage: c.likedByMe ? "hand.thumbsup.fill" : "hand.thumbsup")
                                    .font(.caption)
                                    .monospacedDigit()
                            }
                            Spacer()
                            Button(role: .destructive) {
                                Task {
                                    try? await store.engine.deleteComment(fileId: file.id, commentId: c.id)
                                    comments.removeAll { $0.id == c.id }
                                }
                            } label: {
                                Image(systemName: "trash").font(.caption)
                            }
                        }
                    }
                    .padding(12)
                    .panelSurface(radius: DS.Radius.card)
                }
            }
        }
    }

    private var activitySection: some View {
        VStack(spacing: 10) {
            if activities.isEmpty {
                ContentUnavailableView("Aucune activité récente", systemImage: "clock")
            } else {
                ForEach(activities, id: \.id) { act in
                    HStack {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(act.action)
                                .font(.subheadline.weight(.medium))
                            if let user = act.userName {
                                Text(user).font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        Spacer()
                        Text(Date(timeIntervalSince1970: TimeInterval(act.createdAt)).formatted(date: .abbreviated, time: .shortened))
                            .font(.caption2)
                            .monospacedDigit()
                            .foregroundStyle(.secondary)
                    }
                    .padding(12)
                    .panelSurface(radius: DS.Radius.card)
                }
            }
        }
    }

    private func infoRow(_ label: String, _ value: String, monospaced: Bool = false) -> some View {
        HStack {
            Text(label)
                .font(.subheadline)
                .foregroundStyle(.secondary)
            Spacer(minLength: 12)
            Text(value)
                .font(.subheadline.weight(.medium))
                .monospacedDigit()
                .foregroundStyle(.primary)
                .multilineTextAlignment(.trailing)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
    }

    private func actionButton(_ label: String, icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack {
                Label(label, systemImage: icon)
                    .font(.subheadline.weight(.medium))
                Spacer()
                Image(systemName: "chevron.right")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.tertiary)
            }
            .padding(14)
            .panelSurface(radius: DS.Radius.card)
        }
        .buttonStyle(.plain)
    }

    private var hairline: some View {
        Divider().overlay(DS.Surface.hairline).padding(.leading, 14)
    }

    private func loadInitial() async {
        detailedFile = try? await store.engine.getFile(fileId: file.id)
        if file.kind == "dir" {
            dirCount = try? await store.engine.getDirectoryCount(dirId: file.id, unlimitedDepth: true)
        }
    }

    private func loadSection(_ sec: TabSection) async {
        switch sec {
        case .info: break
        case .share:
            shareLink = try? await store.engine.getShareLink(fileId: file.id)
            if activeFile.kind == "dir" {
                dropbox = try? await store.engine.getDropbox(fileId: file.id)
            }
            access = try? await store.engine.getFileAccess(fileId: file.id)
        case .versions:
            if activeFile.kind != "dir" {
                versions = (try? await store.engine.listVersions(fileId: file.id)) ?? []
            }
        case .comments:
            comments = (try? await store.engine.listComments(fileId: file.id)) ?? []
        case .activity:
            activities = (try? await store.engine.listDriveActivities(fileId: file.id, cursor: nil, limit: 50)) ?? []
        }
    }
}
