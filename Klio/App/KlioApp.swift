import SwiftUI

@main
struct KlioApp: App {
    @State private var store = KlioStore()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootTabView()
                .environment(store)
                .reduceMotionGate()
                .task {
                    await store.bootstrap()
                }
                .onChange(of: scenePhase) { _, phase in
                    if phase == .background && store.isAppLockEnabled {
                        store.isUnlocked = false
                    }
                }
        }
    }
}
