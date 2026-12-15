import ExpoModulesCore
import Foundation

public final class KlioCoreModule: Module {
  private var engine: KlioEngine?
  private let lock = NSLock()

  private func setEngine(_ created: KlioEngine) {
    lock.lock()
    self.engine = created
    lock.unlock()
  }

  private func currentEngine() throws -> KlioEngine {
    lock.lock()
    let current = self.engine
    lock.unlock()

    guard let current else {
      throw KlioModuleError.notInitialized
    }
    return current
  }

  public func definition() -> ModuleDefinition {
    Name("KlioCore")

    Function("defaultDriveId") { () -> Int in
      return Int(defaultDriveId())
    }

    Function("initEngine") { (dataDir: String, cacheDir: String, driveId: Int, token: String?) throws -> Bool in
      let fm = FileManager.default
      let resolvedDataDir: String
      if dataDir.isEmpty {
        let appSupport = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask).first ?? fm.temporaryDirectory
        resolvedDataDir = appSupport.appendingPathComponent("KlioData", isDirectory: true).path
      } else {
        resolvedDataDir = dataDir
      }

      let resolvedCacheDir: String
      if cacheDir.isEmpty {
        let caches = fm.urls(for: .cachesDirectory, in: .userDomainMask).first ?? fm.temporaryDirectory
        resolvedCacheDir = caches.appendingPathComponent("KlioCache", isDirectory: true).path
      } else {
        resolvedCacheDir = cacheDir
      }

      let safeDriveId = driveId > 0 ? UInt64(driveId) : defaultDriveId()
      let created = try KlioEngine(
        dataDir: resolvedDataDir,
        cacheDir: resolvedCacheDir,
        driveId: safeDriveId,
        token: token
      )

      self.setEngine(created)
      return true
    }

    Function("callSync") { (method: String, paramsJson: String) throws -> String in
      let current = try self.currentEngine()
      return try current.invokeSyncJson(method: method, paramsJson: paramsJson)
    }

    AsyncFunction("callAsync") { (method: String, paramsJson: String, promise: Promise) in
      let current: KlioEngine
      do {
        current = try self.currentEngine()
      } catch {
        promise.reject(error)
        return
      }

      Task {
        do {
          let result = try await current.invokeAsyncJson(method: method, paramsJson: paramsJson)
          promise.resolve(result)
        } catch {
          promise.reject(error)
        }
      }
    }
  }
}

private enum KlioModuleError: Error, LocalizedError {
  case notInitialized

  var errorDescription: String? {
    switch self {
    case .notInitialized:
      return "Le moteur Rust Klio n'est pas encore initialisé."
    }
  }
}
