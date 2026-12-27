import SwiftUI
import UserNotifications

/// Global state (spec §7.2): who is signed in, the customer's card, celebrations and push.
@Observable
final class AppModel {
    enum Phase: Equatable {
        case launching
        case signedOut
        case customer
        case staff(StaffRole)
    }

    /// Screens shown once, right after an account is created or on first sign in.
    enum Welcome: Equatable { case cardReady, pushAsk }

    let api: APIClient
    private let store: LocalStore

    private(set) var phase: Phase = .launching
    private(set) var profile: CustomerProfile?
    /// No connection: Home shows the last saved balance (StOffline).
    private(set) var isOffline = false
    private(set) var promotions: [Promotion] = []
    private(set) var wallet: WalletStatus = .off
    /// StampIn screens waiting to be shown, in card order.
    var celebrations: [Celebration] = []
    var welcome: Welcome?
    /// Set by a notification tap: the tab to open.
    var requestedTab: CustomerTab?

    init(api: APIClient = APIClient(), store: LocalStore = LocalStore()) {
        self.api = api
        self.store = store
    }

    var member: Member? { profile?.member }

    // MARK: Launch

    func restore() async {
        #if DEBUG
        // Simulator screenshots: SIMCTL_CHILD_ROOTS_DEBUG_EMAIL / _PASSWORD sign in at launch,
        // ROOTS_DEBUG_STAFF=1 signs in as team, ROOTS_DEBUG_TAB opens a tab. Never in Release.
        let env = ProcessInfo.processInfo.environment
        if let email = env["ROOTS_DEBUG_EMAIL"], let password = env["ROOTS_DEBUG_PASSWORD"] {
            if env["ROOTS_DEBUG_STAFF"] == "1" {
                if let role = try? await api.signInStaff(email: email, password: password) { enterStaff(role: role ?? .barista); return }
            } else {
                try? await signIn(email: email, password: password)
                store.pushAsked = true
                welcome = nil
                requestedTab = env["ROOTS_DEBUG_TAB"].flatMap(CustomerTab.init(rawValue:))
                if phase == .customer { return }
            }
        }
        #endif
        if let role = StaffSessionMarker.role {
            do {
                // The server knows who this session is; the role saved on the phone can be stale.
                let today = try await api.staffToday()
                let current = today.me?.role ?? role
                StaffSessionMarker.role = current
                phase = .staff(current)
                return
            } catch let error as APIError where error.isSignedOut {
                StaffSessionMarker.role = nil
            } catch {
                // Offline at the counter: stay in team mode, the next call will say so.
                phase = .staff(role)
                return
            }
        }
        do {
            try await loadProfile(celebrate: false)
            phase = .customer
            Task { await loadExtras() }
        } catch let error as APIError where error == .offline {
            if let data = store.cachedProfileData, let cached = try? APIClient.decoder.decode(CustomerProfile.self, from: data) {
                profile = cached
                isOffline = true
                phase = .customer
            } else {
                phase = .signedOut
            }
        } catch {
            phase = .signedOut
        }
    }

    // MARK: Customer

    func signIn(email: String, password: String) async throws {
        try await api.signInCustomer(email: email, password: password)
        StaffSessionMarker.role = nil
        try await loadProfile(celebrate: false)
        phase = .customer
        if !store.pushAsked { welcome = .pushAsk }
        Task { await loadExtras() }
    }

    /// Spec §7.2 `registerCustomer`. A legacy card saved on the phone is claimed once.
    func register(_ body: RegisterBody) async throws {
        var body = body
        body.claimMemberCode = body.claimMemberCode ?? MemberKeychain.loadCode()
        try await api.register(body)
        MemberKeychain.clear()
        StaffSessionMarker.role = nil
        try await loadProfile(celebrate: false)
        phase = .customer
        welcome = .cardReady
        Task { await loadExtras() }
    }

    /// Quiet refresh (the poll, pull to refresh, a push). A 401 signs out.
    func refresh() async {
        guard phase == .customer else { return }
        do {
            try await loadProfile(celebrate: true)
        } catch let error as APIError where error.isSignedOut {
            await signOut(remote: false)
        } catch let error as APIError where error == .offline {
            isOffline = true
        } catch {}
    }

    func loadExtras() async {
        async let promos = try? api.promotions()
        async let walletStatus = try? api.walletStatus()
        if let list = await promos { promotions = list }
        if let status = await walletStatus { wallet = status }
    }

    private func loadProfile(celebrate: Bool) async throws {
        let fresh = try await api.profile()
        apply(fresh, celebrate: celebrate)
        isOffline = false
    }

    /// Takes a new profile and turns any rise in a balance into StampIn screens (UI-02).
    func apply(_ fresh: CustomerProfile, celebrate: Bool = true) {
        let found = StampWatch.celebrations(previous: store.balances, current: fresh.member.programs)
        store.balances = StampWatch.balances(fresh.member.programs)
        if celebrate && !found.isEmpty { celebrations.append(contentsOf: found) }
        profile = fresh
        store.cachedProfileData = try? APIClient.encoder.encode(fresh)
    }

    func dismissCelebration() {
        if !celebrations.isEmpty { celebrations.removeFirst() }
    }

    /// PATCH /api/customer/me. The caller rolls back its switch if this throws.
    func save(_ update: UpdateProfileBody) async throws {
        let updated = try await api.updateProfile(update)
        apply(updated, celebrate: false)
    }

    func deleteAccount(password: String) async throws {
        try await api.deleteAccount(password: password)
        await signOut(remote: false)
    }

    func signOut(remote: Bool = true) async {
        if remote { try? await api.signOutCustomer() }
        api.clearCookies()
        store.clear()
        profile = nil
        celebrations = []
        promotions = []
        welcome = nil
        phase = .signedOut
    }

    // MARK: Push

    var pushAsked: Bool { store.pushAsked }

    /// PushAsk "Turn on": the system prompt, then APNs registration. The token is sent by the
    /// app delegate through `registerDeviceToken`.
    func enablePush() async {
        store.pushAsked = true
        let granted = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        if granted { UIApplication.shared.registerForRemoteNotifications() }
    }

    func skipPush() { store.pushAsked = true }

    func registerDeviceToken(_ token: String) {
        guard phase == .customer else { return }
        Task { try? await api.registerPushToken(token) }
    }

    /// A stamp push was tapped or arrived in the foreground: refresh, and the balance diff
    /// decides whether StampIn opens (so a push and the poll never celebrate twice).
    func handleStampPush() async {
        requestedTab = .home
        await refresh()
    }

    // MARK: Staff

    func enterStaff(role: StaffRole) {
        StaffSessionMarker.role = role
        phase = .staff(role)
    }

    func exitStaff() async {
        try? await api.signOutStaff()
        StaffSessionMarker.role = nil
        api.clearCookies()
        phase = .signedOut
    }

    func staffSignedOut() {
        StaffSessionMarker.role = nil
        phase = .signedOut
    }
}

/// Remembers that this phone is in team mode, so the app opens on the counter next time.
/// The session itself is the httpOnly cookie.
enum StaffSessionMarker {
    private static let key = "roots:staff-role"

    static var role: StaffRole? {
        get { UserDefaults.standard.string(forKey: key).flatMap(StaffRole.init(rawValue:)) }
        set { UserDefaults.standard.set(newValue?.rawValue, forKey: key) }
    }
}
