import Foundation

// Response types from the API (spec §4.5, src/lib/types.ts). Field names follow the HTTP contract.
// Fields added after the first release decode with `decodeIfPresent` and a default (AG-06).

nonisolated enum ProgramColor: String, Codable, Sendable {
    case berry, peach, blush
}

nonisolated struct ProgramBalance: Codable, Hashable, Identifiable, Sendable {
    let id: String
    let name: String
    let itemName: String
    let reward: String
    let stampsRequired: Int
    let color: ProgramColor?
    let balance: Int
    /// Rewards ready to claim.
    let ready: Int
    /// Stamps on the card being filled.
    let progress: Int
    let redeemed: Int

    init(
        id: String, name: String, itemName: String, reward: String, stampsRequired: Int,
        color: ProgramColor? = nil, balance: Int, ready: Int, progress: Int, redeemed: Int = 0
    ) {
        self.id = id
        self.name = name
        self.itemName = itemName
        self.reward = reward
        self.stampsRequired = stampsRequired
        self.color = color
        self.balance = balance
        self.ready = ready
        self.progress = progress
        self.redeemed = redeemed
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        itemName = try c.decodeIfPresent(String.self, forKey: .itemName) ?? id
        reward = try c.decodeIfPresent(String.self, forKey: .reward) ?? ""
        stampsRequired = max(1, try c.decode(Int.self, forKey: .stampsRequired))
        color = try? c.decodeIfPresent(ProgramColor.self, forKey: .color)
        balance = try c.decode(Int.self, forKey: .balance)
        let safe = max(0, balance)
        ready = try c.decodeIfPresent(Int.self, forKey: .ready) ?? safe / stampsRequired
        progress = try c.decodeIfPresent(Int.self, forKey: .progress) ?? safe % stampsRequired
        redeemed = try c.decodeIfPresent(Int.self, forKey: .redeemed) ?? 0
    }

    var isRewardReady: Bool { ready > 0 }
    /// Stamps still needed for the next reward.
    var stampsToGo: Int { stampsRequired - progress }
    var kind: ProgramKind { ProgramKind(id: id) }
    /// The word the design uses in copy ("bowls to go", "1 bowl stamp"); unknown programs use `itemName`.
    var word: String { ProgramKind(rawValue: id)?.rawValue ?? itemName }

    /// "3 coffees to your free one" (01-design-system: singular and plural always).
    var sentence: String {
        isRewardReady ? "Your free \(word) is ready" : "\(Plural.count(stampsToGo, word)) to your free one"
    }
}

/// The three cards the design knows. Unknown programs fall back to the coffee look.
nonisolated enum ProgramKind: String, CaseIterable, Sendable {
    case coffee, bowl, sandwich

    init(id: String) { self = ProgramKind(rawValue: id) ?? .coffee }

    /// Order of the StampIn screens when one sale stamps several cards (03-animacoes).
    var order: Int {
        switch self {
        case .coffee: 0
        case .bowl: 1
        case .sandwich: 2
        }
    }
}

nonisolated struct Member: Codable, Hashable, Sendable {
    let id: String
    let memberCode: String
    let createdAt: Date
    let locationOptIn: Bool
    let marketingOptIn: Bool
    let cardPushOptIn: Bool
    let balance: Int
    let rewardStamps: Int
    let programs: [ProgramBalance]

    enum CodingKeys: String, CodingKey {
        case id, balance, rewardStamps, programs
        case memberCode = "member_code"
        case createdAt = "created_at"
        case locationOptIn = "location_opt_in"
        case marketingOptIn = "marketing_opt_in"
        case cardPushOptIn = "card_push_opt_in"
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        memberCode = try c.decode(String.self, forKey: .memberCode)
        createdAt = try c.decode(Date.self, forKey: .createdAt)
        locationOptIn = try c.decodeIfPresent(Bool.self, forKey: .locationOptIn) ?? false
        marketingOptIn = try c.decodeIfPresent(Bool.self, forKey: .marketingOptIn) ?? false
        cardPushOptIn = try c.decodeIfPresent(Bool.self, forKey: .cardPushOptIn) ?? true
        balance = try c.decodeIfPresent(Int.self, forKey: .balance) ?? 0
        rewardStamps = try c.decodeIfPresent(Int.self, forKey: .rewardStamps) ?? 10
        let decoded = try c.decodeIfPresent([ProgramBalance].self, forKey: .programs) ?? []
        // Older servers only sent the coffee balance.
        programs = decoded.isEmpty
            ? [ProgramBalance(id: "coffee", name: "Coffee", itemName: "coffee", reward: "1 regular coffee, free",
                              stampsRequired: rewardStamps, color: .blush, balance: balance,
                              ready: max(0, balance) / max(1, rewardStamps), progress: max(0, balance) % max(1, rewardStamps))]
            : decoded
    }

    func program(_ id: String) -> ProgramBalance? { programs.first { $0.id == id } }
}

nonisolated enum Gender: String, Codable, CaseIterable, Sendable {
    case female, male
    case nonBinary = "non_binary"
    case preferNotToSay = "prefer_not_to_say"
    case selfDescribed = "self_described"

    var label: String {
        switch self {
        case .female: "Woman"
        case .male: "Man"
        case .nonBinary: "Non-binary"
        case .preferNotToSay: "Prefer not to say"
        case .selfDescribed: "Another word"
        }
    }
}

nonisolated struct CustomerProfile: Codable, Hashable, Sendable {
    let id: String
    let firstName: String
    let lastName: String
    let gender: Gender?
    let email: String
    let phone: String
    let createdAt: Date
    let member: Member

    enum CodingKeys: String, CodingKey {
        case id, gender, email, phone, member
        case firstName = "first_name"
        case lastName = "last_name"
        case createdAt = "created_at"
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        firstName = try c.decode(String.self, forKey: .firstName)
        lastName = try c.decode(String.self, forKey: .lastName)
        gender = try? c.decodeIfPresent(Gender.self, forKey: .gender)
        email = try c.decode(String.self, forKey: .email)
        phone = try c.decode(String.self, forKey: .phone)
        createdAt = try c.decode(Date.self, forKey: .createdAt)
        member = try c.decode(Member.self, forKey: .member)
    }

    var fullName: String { "\(firstName) \(lastName)" }
}

nonisolated enum LoyaltyEventType: String, Codable, Sendable {
    case purchase, redemption, adjustment
}

nonisolated struct CustomerEvent: Codable, Hashable, Identifiable, Sendable {
    let id: String
    let eventType: LoyaltyEventType
    let stampsDelta: Int
    let note: String?
    let createdAt: Date
    let programId: String
    let staffName: String?
    let balanceAfter: Int?

    enum CodingKeys: String, CodingKey {
        case id, note
        case eventType = "event_type"
        case stampsDelta = "stamps_delta"
        case createdAt = "created_at"
        case programId = "program_id"
        case staffName = "staff_name"
        case balanceAfter = "balance_after"
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        eventType = try c.decode(LoyaltyEventType.self, forKey: .eventType)
        stampsDelta = try c.decode(Int.self, forKey: .stampsDelta)
        note = try c.decodeIfPresent(String.self, forKey: .note)
        createdAt = try c.decode(Date.self, forKey: .createdAt)
        programId = try c.decodeIfPresent(String.self, forKey: .programId) ?? "coffee"
        staffName = try c.decodeIfPresent(String.self, forKey: .staffName)
        balanceAfter = try c.decodeIfPresent(Int.self, forKey: .balanceAfter)
    }
}

nonisolated struct ActivityResponse: Decodable, Sendable { let events: [CustomerEvent] }

nonisolated struct Promotion: Codable, Hashable, Identifiable, Sendable {
    let id: String
    let title: String
    let message: String
    let active: Bool
    let imageURL: String?
    let kind: String?
    let programIds: [String]
    let startTime: String?
    let endTime: String?

    enum CodingKeys: String, CodingKey {
        case id, title, message, active, kind
        case imageURL = "image_url"
        case programIds = "program_ids"
        case startTime = "start_time"
        case endTime = "end_time"
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        title = try c.decode(String.self, forKey: .title)
        message = try c.decode(String.self, forKey: .message)
        active = try c.decodeIfPresent(Bool.self, forKey: .active) ?? true
        imageURL = try c.decodeIfPresent(String.self, forKey: .imageURL)
        kind = try c.decodeIfPresent(String.self, forKey: .kind)
        programIds = try c.decodeIfPresent([String].self, forKey: .programIds) ?? []
        startTime = try c.decodeIfPresent(String.self, forKey: .startTime)
        endTime = try c.decodeIfPresent(String.self, forKey: .endTime)
    }
}

nonisolated struct PromotionsResponse: Decodable, Sendable { let promotions: [Promotion] }

nonisolated enum Allergen: String, Codable, CaseIterable, Sendable {
    case gluten, milk, eggs, nuts, peanuts, soya, sesame, fish, crustaceans, molluscs, celery, mustard, sulphites, lupin

    var label: String { rawValue.prefix(1).uppercased() + rawValue.dropFirst() }
}

nonisolated struct Product: Codable, Hashable, Identifiable, Sendable {
    let id: String
    let slug: String
    let name: String
    let summary: String?
    let description: String
    let priceCents: Int
    let programId: String?
    let imageUrl: String?
    let photoAlt: String?
    let soldOut: Bool
    /// Empty means "not confirmed yet: ask the team".
    let allergens: [Allergen]

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        slug = try c.decodeIfPresent(String.self, forKey: .slug) ?? id
        name = try c.decode(String.self, forKey: .name)
        summary = try c.decodeIfPresent(String.self, forKey: .summary)
        description = try c.decodeIfPresent(String.self, forKey: .description) ?? ""
        priceCents = try c.decode(Int.self, forKey: .priceCents)
        programId = try c.decodeIfPresent(String.self, forKey: .programId)
        imageUrl = try c.decodeIfPresent(String.self, forKey: .imageUrl)
        photoAlt = try c.decodeIfPresent(String.self, forKey: .photoAlt)
        soldOut = try c.decodeIfPresent(Bool.self, forKey: .soldOut) ?? false
        // An allergen this build doesn't know is dropped, not a decoding failure.
        let raw = try c.decodeIfPresent([String].self, forKey: .allergens) ?? []
        allergens = raw.compactMap(Allergen.init(rawValue:))
    }
}

nonisolated struct MenuResponse: Decodable, Sendable { let products: [Product] }

nonisolated struct CustomerMessage: Codable, Hashable, Identifiable, Sendable {
    let id: String
    let title: String
    let body: String
    let createdAt: Date

    enum CodingKeys: String, CodingKey {
        case id, title, body
        case createdAt = "created_at"
    }
}

nonisolated struct MessagesResponse: Decodable, Sendable { let messages: [CustomerMessage] }

nonisolated struct WalletStatus: Codable, Hashable, Sendable {
    let apple: Bool
    let appleHosted: Bool
    let google: Bool

    static let off = WalletStatus(apple: false, appleHosted: false, google: false)
    var appleAvailable: Bool { apple || appleHosted }
}

nonisolated struct HostedPassLink: Decodable, Sendable { let url: URL }

// MARK: - Staff

nonisolated enum StaffRole: String, Codable, Sendable {
    case owner, manager, barista
    var canAdjust: Bool { self != .barista }
}

nonisolated struct StaffLoginResponse: Decodable, Sendable {
    let role: StaffRole?
}

/// What the counter sees (INV-13): first name and last initial, never the email.
nonisolated struct StaffMemberView: Decodable, Hashable, Sendable {
    let member: Member
    let firstName: String?
    let lastInitial: String?
    /// The card balances, replaced after each write at the counter.
    var programs: [ProgramBalance]

    enum CodingKeys: String, CodingKey {
        case firstName = "first_name"
        case lastInitial = "last_initial"
    }

    init(from decoder: Decoder) throws {
        member = try Member(from: decoder)
        programs = member.programs
        let c = try decoder.container(keyedBy: CodingKeys.self)
        firstName = try c.decodeIfPresent(String.self, forKey: .firstName)
        lastInitial = try c.decodeIfPresent(String.self, forKey: .lastInitial)
    }

    /// "Marina S.", or "Card without an account" for a legacy anonymous card.
    var displayName: String {
        guard let firstName, !firstName.isEmpty else { return "Guest card" }
        return [firstName, lastInitial].compactMap { $0 }.joined(separator: " ")
    }
}

nonisolated struct ProgramChange: Decodable, Hashable, Sendable {
    let program: ProgramBalance
    let previousBalance: Int
    let added: Int

    enum CodingKeys: String, CodingKey { case previousBalance, added }

    init(from decoder: Decoder) throws {
        program = try ProgramBalance(from: decoder)
        let c = try decoder.container(keyedBy: CodingKeys.self)
        previousBalance = try c.decodeIfPresent(Int.self, forKey: .previousBalance) ?? program.balance
        added = try c.decodeIfPresent(Int.self, forKey: .added) ?? 0
    }
}

nonisolated struct PurchaseResult: Decodable, Sendable {
    let programs: [ProgramChange]
    let filled: [String]

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        programs = try c.decodeIfPresent([ProgramChange].self, forKey: .programs) ?? []
        filled = try c.decodeIfPresent([String].self, forKey: .filled) ?? []
    }

    enum CodingKeys: String, CodingKey { case programs, filled }
}

nonisolated struct RedeemResult: Decodable, Sendable {
    let programs: [ProgramBalance]
    let message: String
}

nonisolated struct AdjustResult: Decodable, Sendable {
    let programs: [ProgramBalance]
}

nonisolated struct RecordedToday: Decodable, Hashable, Identifiable, Sendable {
    let id: String
    let at: Date
    let delta: Int
    let what: String
    let detail: String
}

nonisolated struct OnShift: Decodable, Hashable, Sendable {
    let staffId: String
    let who: String
    let role: StaffRole?
    let startsAt: Date
    let endsAt: Date
}

nonisolated struct StaffToday: Decodable, Sendable {
    let onShift: [OnShift]
    let recorded: [RecordedToday]
    let offers: [Promotion]
    /// Who the session belongs to. Optional: older servers don't send it (AG-06).
    let me: PanelStaff?

    enum CodingKeys: String, CodingKey { case onShift, recorded, offers, me }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        onShift = try c.decode([OnShift].self, forKey: .onShift)
        recorded = try c.decode([RecordedToday].self, forKey: .recorded)
        offers = try c.decode([Promotion].self, forKey: .offers)
        me = try? c.decodeIfPresent(PanelStaff.self, forKey: .me)
    }
}

nonisolated struct StaffTask: Decodable, Hashable, Identifiable, Sendable {
    let id: String
    let title: String
    let detail: String
    let repeatKind: String?
    let done: Bool
    let doneBy: String?

    enum CodingKeys: String, CodingKey {
        case id, title, detail, done, doneBy
        case repeatKind = "repeat"
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        title = try c.decode(String.self, forKey: .title)
        detail = try c.decodeIfPresent(String.self, forKey: .detail) ?? ""
        repeatKind = try c.decodeIfPresent(String.self, forKey: .repeatKind)
        done = try c.decodeIfPresent(Bool.self, forKey: .done) ?? false
        doneBy = try c.decodeIfPresent(String.self, forKey: .doneBy)
    }

    init(id: String, title: String, detail: String, repeatKind: String?, done: Bool, doneBy: String?) {
        self.id = id
        self.title = title
        self.detail = detail
        self.repeatKind = repeatKind
        self.done = done
        self.doneBy = doneBy
    }

    func with(done: Bool) -> StaffTask {
        StaffTask(id: id, title: title, detail: detail, repeatKind: repeatKind, done: done, doneBy: doneBy)
    }
}

nonisolated struct HandoverNote: Decodable, Hashable, Identifiable, Sendable {
    let id: String
    let title: String
    let detail: String
    let from: String
    let at: Date
}

nonisolated struct TasksResponse: Decodable, Sendable {
    let tasks: [StaffTask]
    let notes: [HandoverNote]
}

nonisolated struct StockItem: Decodable, Hashable, Identifiable, Sendable {
    let id: String
    let name: String
    let unit: String
    let category: String
    let minimum: Int
    let level: Int
    let onOrder: Int

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        unit = try c.decodeIfPresent(String.self, forKey: .unit) ?? ""
        category = try c.decodeIfPresent(String.self, forKey: .category) ?? "Other"
        minimum = try c.decodeIfPresent(Int.self, forKey: .minimum) ?? 0
        level = try c.decodeIfPresent(Int.self, forKey: .level) ?? 0
        onOrder = try c.decodeIfPresent(Int.self, forKey: .onOrder) ?? 0
    }

    enum CodingKeys: String, CodingKey { case id, name, unit, category, minimum, level, onOrder }

    var isLow: Bool { level < minimum }
}

nonisolated struct StockResponse: Decodable, Sendable { let items: [StockItem] }

nonisolated struct APIErrorBody: Decodable, Sendable {
    let error: String
    let field: String?
    let code: String?
}

nonisolated struct EmptyResponse: Decodable, Sendable {}
