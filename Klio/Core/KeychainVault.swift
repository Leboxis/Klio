import Foundation
import Security

enum KeychainVault {
    private static let service = "com.leboxis.klio"
    private static let tokenAccount = "kdrive_api_token"
    private static let driveIdAccount = "kdrive_drive_id"
    private static let pinAccount = "klio_app_lock_enabled"

    static func loadToken() -> String? {
        readString(account: tokenAccount)
    }

    @discardableResult
    static func saveToken(_ token: String) -> Bool {
        let cleaned = token.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleaned.isEmpty else { return false }
        return writeString(cleaned, account: tokenAccount)
    }

    static func deleteToken() {
        deleteItem(account: tokenAccount)
    }

    static func loadDriveId(defaultId: UInt64 = 871_043) -> UInt64 {
        guard let raw = readString(account: driveIdAccount),
              let parsed = UInt64(raw),
              parsed > 0 else {
            return defaultId
        }
        return parsed
    }

    static func saveDriveId(_ driveId: UInt64) {
        guard driveId > 0 else { return }
        _ = writeString(String(driveId), account: driveIdAccount)
    }

    static func isAppLockEnabled() -> Bool {
        readString(account: pinAccount) == "1"
    }

    static func setAppLockEnabled(_ enabled: Bool) {
        if enabled {
            _ = writeString("1", account: pinAccount)
        } else {
            deleteItem(account: pinAccount)
        }
    }

    private static func readString(account: String) -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var result: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        guard status == errSecSuccess,
              let data = result as? Data,
              let value = String(data: data, encoding: .utf8),
              !value.isEmpty else {
            return nil
        }
        return value
    }

    private static func writeString(_ value: String, account: String) -> Bool {
        guard let data = value.data(using: .utf8) else { return false }
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        let attributes: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        let updateStatus = SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
        if updateStatus == errSecSuccess {
            return true
        }
        var insertQuery = query
        insertQuery[kSecValueData as String] = data
        insertQuery[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        let addStatus = SecItemAdd(insertQuery as CFDictionary, nil)
        return addStatus == errSecSuccess
    }

    private static func deleteItem(account: String) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(query as CFDictionary)
    }
}
