import Foundation

extension FileItem: Identifiable {}
extension Category: Identifiable {}
extension DriveInfo: Identifiable {}
extension DriveUser: Identifiable {}
extension FileVersion: Identifiable {}
extension FileComment: Identifiable {}
extension ActivityEntry: Identifiable {}
extension ActivityReport: Identifiable {}
extension ExternalImport: Identifiable {}
extension TransferProgress: Identifiable {}

extension CachedThumbInfo: Identifiable {
    public var id: String {
        "\(fileId)-\(isHd)-\(isTrashed)-\(width)x\(height)"
    }
}

extension KlioError {
    var friendlyMessage: String {
        switch self {
        case .AuthRequired:
            return "Jeton kDrive expiré ou invalide. Mettez-le à jour dans Réglages."
        case .InvalidInput(let message):
            return message
        case .Api(let code, let description, let status):
            if !description.isEmpty { return description }
            return "Erreur kDrive (\(status) · \(code))"
        case .Network(let message):
            return "Réseau indisponible : \(message)"
        case .Cache(let message):
            return "Erreur cache : \(message)"
        case .Io(let message):
            return "Erreur fichier : \(message)"
        case .Cancelled:
            return "Opération annulée."
        case .ThumbnailUnavailable:
            return "Miniature indisponible."
        }
    }
}
