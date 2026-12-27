import SwiftUI
import UserNotifications

/// APNs: registers the device token and routes a tapped or foreground stamp push to the model.
final class RootsAppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    weak var model: AppModel?

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        model?.registerDeviceToken(deviceToken.map { String(format: "%02x", $0) }.joined())
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {}

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse
    ) async {
        // The break timer's own reminders only open the app; everything else is a stamp push.
        guard !response.notification.request.identifier.hasPrefix(BreakTimer.prefix) else { return }
        await MainActor.run { _ = Task { await self.model?.handleStampPush() } }
    }

    /// In the foreground a stamp push opens StampIn straight away instead of a banner.
    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        let celebrate = notification.request.content.userInfo["celebrate"] as? Bool ?? false
        if celebrate {
            await MainActor.run { _ = Task { await self.model?.handleStampPush() } }
            return []
        }
        return [.banner, .sound]
    }
}

@main
struct RootsLoyaltyApp: App {
    @UIApplicationDelegateAdaptor(RootsAppDelegate.self) private var appDelegate
    @State private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .tint(RootsColor.berry)
                .preferredColorScheme(.light)
                .onAppear { appDelegate.model = model }
                .task { await model.restore() }
        }
    }
}

/// Routes between the launch screen, onboarding, the customer tabs and team mode.
struct RootView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        ZStack {
            switch model.phase {
            case .launching:
                LaunchView()
            case .signedOut:
                OnboardingFlow()
            case .customer:
                CustomerTabsView()
            case .staff(let role):
                StaffPortalView(role: role)
            }
        }
        .animation(.easeInOut(duration: 0.2), value: model.phase)
    }
}

/// Blush, the zen mascot and the wordmark while the session is checked (spec §7.2).
struct LaunchView: View {
    var body: some View {
        VStack(spacing: 24) {
            Spacer()
            Mascot(pose: .zen, color: RootsColor.terracotta, height: 140, motion: .float)
            Wordmark(color: RootsColor.ink, height: 44)
            Spacer()
        }
        .frame(maxWidth: .infinity)
        .background(RootsColor.blush.ignoresSafeArea())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Roots. Fetching your stamps")
    }
}
