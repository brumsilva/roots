import Foundation

/// One StampIn screen: a card that went up since the app last looked.
nonisolated struct Celebration: Identifiable, Equatable, Sendable {
    let program: ProgramBalance
    let added: Int
    /// The card filled up with this purchase (StReward: "FREE" instead of "+1").
    let completed: Bool

    var id: String { "\(program.id)-\(program.balance)" }
}

/// UI-02. Keeps the last balances seen and turns a rise into celebrations, one per card, in the
/// order coffee, bowl, sandwich (03-animacoes). The first look has nothing to compare, so it
/// never celebrates. A push and the poll both end here, so a stamp is celebrated once.
nonisolated enum StampWatch {
    nonisolated static func celebrations(previous: [String: Int]?, current: [ProgramBalance]) -> [Celebration] {
        guard let previous else { return [] }
        return current
            .compactMap { program -> Celebration? in
                guard let before = previous[program.id], program.balance > before else { return nil }
                let readyBefore = max(0, before) / program.stampsRequired
                return Celebration(program: program, added: program.balance - before, completed: program.ready > readyBefore)
            }
            .sorted { $0.program.kind.order < $1.program.kind.order }
    }

    nonisolated static func balances(_ programs: [ProgramBalance]) -> [String: Int] {
        Dictionary(programs.map { ($0.id, $0.balance) }, uniquingKeysWith: { first, _ in first })
    }
}

/// What the app keeps on the phone: the last balances (UI-02) and the last profile, so Home can
/// show the saved balance with no connection (StOffline). Cleared on sign out.
struct LocalStore {
    private let defaults: UserDefaults
    private static let balancesKey = "roots:balances"
    private static let profileKey = "roots:profile"
    private static let pushAskedKey = "roots:push-asked"

    init(defaults: UserDefaults = .standard) { self.defaults = defaults }

    var balances: [String: Int]? {
        get {
            guard let data = defaults.data(forKey: Self.balancesKey) else { return nil }
            return try? JSONDecoder().decode([String: Int].self, from: data)
        }
        nonmutating set {
            if let newValue, let data = try? JSONEncoder().encode(newValue) {
                defaults.set(data, forKey: Self.balancesKey)
            } else {
                defaults.removeObject(forKey: Self.balancesKey)
            }
        }
    }

    var cachedProfileData: Data? {
        get { defaults.data(forKey: Self.profileKey) }
        nonmutating set { defaults.set(newValue, forKey: Self.profileKey) }
    }

    var pushAsked: Bool {
        get { defaults.bool(forKey: Self.pushAskedKey) }
        nonmutating set { defaults.set(newValue, forKey: Self.pushAskedKey) }
    }

    func clear() {
        defaults.removeObject(forKey: Self.balancesKey)
        defaults.removeObject(forKey: Self.profileKey)
    }
}
