import Foundation

// The management panel on the phone (owners and managers). Shapes follow the API routes the web
// panel already uses; every field a later server may drop decodes with a default (AG-06).

/// GET /api/staff/overview (PainelGeral).
nonisolated struct PanelOverview: Decodable, Sendable {
    let hasStamps: Bool
    let cardsIssued: Int
    let newThisWeek: Int
    /// Customers with two purchases or more, 0–100.
    let returningPct: Int
    let rewardsRedeemed: Int
    let rewardCostCents: Int?
    let unitCostCents: Int?
    let stampsPerDay: [DayStamps]
    let needsYou: [NeedsYou]
    let location: PanelLocation
    let staff: PanelStaff?

    enum CodingKeys: String, CodingKey {
        case hasStamps, cardsIssued, newThisWeek, returningPct, rewardsRedeemed, rewardCostCents, unitCostCents
        case stampsPerDay, needsYou, location, staff
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        hasStamps = try c.decodeIfPresent(Bool.self, forKey: .hasStamps) ?? true
        cardsIssued = try c.decodeIfPresent(Int.self, forKey: .cardsIssued) ?? 0
        newThisWeek = try c.decodeIfPresent(Int.self, forKey: .newThisWeek) ?? 0
        returningPct = try c.decodeIfPresent(Int.self, forKey: .returningPct) ?? 0
        rewardsRedeemed = try c.decodeIfPresent(Int.self, forKey: .rewardsRedeemed) ?? 0
        rewardCostCents = try c.decodeIfPresent(Int.self, forKey: .rewardCostCents)
        unitCostCents = try c.decodeIfPresent(Int.self, forKey: .unitCostCents)
        stampsPerDay = try c.decodeIfPresent([DayStamps].self, forKey: .stampsPerDay) ?? []
        needsYou = (try? c.decodeIfPresent([NeedsYou].self, forKey: .needsYou)) ?? []
        location = try c.decodeIfPresent(PanelLocation.self, forKey: .location)
            ?? PanelLocation(name: "Roots", opensAt: "07:30", closesAt: "17:00")
        staff = try? c.decodeIfPresent(PanelStaff.self, forKey: .staff)
    }
}

nonisolated struct DayStamps: Decodable, Hashable, Identifiable, Sendable {
    /// "2026-12-15", a day in Europe/Dublin.
    let date: String
    let stamps: Int
    var id: String { date }
    /// The day of the month, for the chart axis.
    var dayNumber: String { String(Int(date.suffix(2)) ?? 0) }
}

nonisolated struct NeedsYou: Decodable, Hashable, Sendable {
    enum Kind: String, Decodable, Sendable { case stock, tasks, offers, clock }
    let kind: Kind
    let title: String
    let detail: String

    enum CodingKeys: String, CodingKey { case kind, title, detail }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        // A kind added later on the server still shows, as a task.
        kind = (try? c.decode(String.self, forKey: .kind)).flatMap(Kind.init(rawValue:)) ?? .tasks
        title = try c.decode(String.self, forKey: .title)
        detail = try c.decodeIfPresent(String.self, forKey: .detail) ?? ""
    }
}

nonisolated struct PanelLocation: Decodable, Hashable, Sendable {
    let name: String
    let opensAt: String
    let closesAt: String
}

nonisolated struct PanelStaff: Decodable, Hashable, Sendable {
    let name: String?
    let role: StaffRole?
    var firstName: String? { name?.split(separator: " ").first.map(String.init) }
}

/// Filters of PainelClientes (`customersQuerySchema`).
nonisolated enum CustomerFilter: String, CaseIterable, Sendable {
    case all, regulars, new, close, away

    var label: String {
        switch self {
        case .all: "Everyone"
        case .regulars: "Regulars"
        case .new: "New"
        case .close: "Close to a reward"
        case .away: "Not seen lately"
        }
    }
}

/// A row of GET /api/staff/customers.
nonisolated struct PanelCustomer: Decodable, Hashable, Identifiable, Sendable {
    let id: String
    let firstName: String
    let lastName: String
    let email: String?
    let visits: Int
    let lastVisit: Date?
    let createdAt: Date?
    let programs: [ProgramBalance]

    enum CodingKeys: String, CodingKey {
        case id, email, visits, programs
        case firstName = "first_name"
        case lastName = "last_name"
        case lastVisit = "last_visit"
        case createdAt = "created_at"
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        firstName = try c.decodeIfPresent(String.self, forKey: .firstName) ?? ""
        lastName = try c.decodeIfPresent(String.self, forKey: .lastName) ?? ""
        email = try c.decodeIfPresent(String.self, forKey: .email)
        visits = try c.decodeIfPresent(Int.self, forKey: .visits) ?? 0
        lastVisit = try c.decodeIfPresent(Date.self, forKey: .lastVisit)
        createdAt = try c.decodeIfPresent(Date.self, forKey: .createdAt)
        programs = try c.decodeIfPresent([ProgramBalance].self, forKey: .programs) ?? []
    }

    var fullName: String { "\(firstName) \(lastName)".trimmingCharacters(in: .whitespaces) }
}

nonisolated struct PanelCustomersResponse: Decodable, Sendable { let customers: [PanelCustomer] }

/// GET /api/staff/customers/[id] (PainelCliente).
nonisolated struct PanelCustomerDetail: Decodable, Sendable {
    nonisolated struct Account: Decodable, Hashable, Sendable {
        let firstName: String
        let lastName: String
        let email: String?
        let phone: String?

        enum CodingKeys: String, CodingKey {
            case email, phone
            case firstName = "first_name"
            case lastName = "last_name"
        }
    }

    let member: Member
    let account: Account?
    let history: [CustomerEvent]
    /// "apple", "google" or nothing.
    let wallet: String?

    enum CodingKeys: String, CodingKey { case member, account, history, wallet }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        member = try c.decode(Member.self, forKey: .member)
        account = try c.decodeIfPresent(Account.self, forKey: .account)
        history = try c.decodeIfPresent([CustomerEvent].self, forKey: .history) ?? []
        wallet = try? c.decodeIfPresent(String.self, forKey: .wallet)
    }

    var fullName: String {
        guard let account else { return "Customer" }
        return "\(account.firstName) \(account.lastName)".trimmingCharacters(in: .whitespaces)
    }
}

/// A row of GET /api/staff/promotions (PainelPromocoes).
nonisolated struct PanelOffer: Decodable, Hashable, Identifiable, Sendable {
    let id: String
    let title: String
    let message: String
    let active: Bool
    let days: [Int]
    let startTime: String?
    let endTime: String?

    enum CodingKeys: String, CodingKey {
        case id, title, message, active, days
        case startTime = "start_time"
        case endTime = "end_time"
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        title = try c.decode(String.self, forKey: .title)
        message = try c.decodeIfPresent(String.self, forKey: .message) ?? ""
        active = try c.decodeIfPresent(Bool.self, forKey: .active) ?? false
        days = try c.decodeIfPresent([Int].self, forKey: .days) ?? []
        startTime = try c.decodeIfPresent(String.self, forKey: .startTime)
        endTime = try c.decodeIfPresent(String.self, forKey: .endTime)
    }

    init(copy offer: PanelOffer, active: Bool) {
        id = offer.id
        title = offer.title
        message = offer.message
        self.active = active
        days = offer.days
        startTime = offer.startTime
        endTime = offer.endTime
    }

    /// "Tue and Thu, 2pm to 5pm", the same words as the web panel (src/lib/offers.ts `whenText`).
    /// Days are ISO weekdays, 1 is Monday.
    var when: String {
        let dayText = days.isEmpty ? nil : PanelOffer.daysText(days)
        let hours: String? = switch (Format.clock(startTime), Format.clock(endTime)) {
        case let (start?, end?): "\(start) to \(end)"
        case let (start?, nil): "from \(start)"
        case let (nil, end?): "until \(end)"
        case (nil, nil): nil
        }
        let parts = [dayText, hours].compactMap { $0 }
        return parts.isEmpty ? "Every day, all day" : parts.joined(separator: ", ")
    }

    /// [2, 4] → "Tue and Thu"; [1...5] → "Mon to Fri"; [] → "Every day".
    static func daysText(_ days: [Int]) -> String {
        let names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
        let sorted = Array(Set(days)).filter { (1...7).contains($0) }.sorted()
        if sorted.isEmpty || sorted.count == 7 { return "Every day" }
        var runs: [[Int]] = []
        for day in sorted {
            if let last = runs.last?.last, day == last + 1 { runs[runs.count - 1].append(day) } else { runs.append([day]) }
        }
        let parts = runs.flatMap { run in
            run.count >= 3 ? ["\(names[run[0] - 1]) to \(names[run[run.count - 1] - 1])"] : run.map { names[$0 - 1] }
        }
        guard parts.count > 1 else { return parts.first ?? "Every day" }
        return parts.dropLast().joined(separator: ", ") + " and " + parts[parts.count - 1]
    }
}

nonisolated struct PanelOffersResponse: Decodable, Sendable { let promotions: [PanelOffer] }

/// A row of GET /api/staff/products (PainelProdutos).
nonisolated struct PanelProduct: Decodable, Hashable, Identifiable, Sendable {
    let id: String
    let name: String
    let summary: String?
    let priceCents: Int
    let programId: String?
    let imageUrl: String?
    let onMenu: Bool
    let soldOut: Bool

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        summary = try c.decodeIfPresent(String.self, forKey: .summary)
        priceCents = try c.decodeIfPresent(Int.self, forKey: .priceCents) ?? 0
        programId = try c.decodeIfPresent(String.self, forKey: .programId)
        imageUrl = try c.decodeIfPresent(String.self, forKey: .imageUrl)
        onMenu = try c.decodeIfPresent(Bool.self, forKey: .onMenu) ?? true
        soldOut = try c.decodeIfPresent(Bool.self, forKey: .soldOut) ?? false
    }

    enum CodingKeys: String, CodingKey { case id, name, summary, priceCents, programId, imageUrl, onMenu, soldOut }

    init(copy product: PanelProduct, onMenu: Bool? = nil, soldOut: Bool? = nil) {
        id = product.id
        name = product.name
        summary = product.summary
        priceCents = product.priceCents
        programId = product.programId
        imageUrl = product.imageUrl
        self.onMenu = onMenu ?? product.onMenu
        self.soldOut = soldOut ?? product.soldOut
    }
}

nonisolated struct PanelProductsResponse: Decodable, Sendable { let products: [PanelProduct] }

/// GET /api/staff/team (PainelEquipe).
nonisolated struct PanelTeam: Decodable, Sendable {
    nonisolated struct Person: Decodable, Hashable, Identifiable, Sendable {
        let id: String
        let who: String
        let role: StaffRole?
        let active: Bool
        let lastSeenAt: Date?
    }

    nonisolated struct Invite: Decodable, Hashable, Identifiable, Sendable {
        let id: String
        let email: String
        let role: StaffRole?
        let expiresAt: Date?
    }

    let members: [Person]
    let invites: [Invite]
    let shifts: [OnShift]

    enum CodingKeys: String, CodingKey { case members, invites, shifts }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        members = try c.decodeIfPresent([Person].self, forKey: .members) ?? []
        invites = try c.decodeIfPresent([Invite].self, forKey: .invites) ?? []
        shifts = try c.decodeIfPresent([OnShift].self, forKey: .shifts) ?? []
    }
}

/// A row of GET /api/staff/log (PainelAtividades).
nonisolated struct PanelLogEntry: Decodable, Hashable, Identifiable, Sendable {
    let id: String
    let area: String
    let action: String
    let detail: String?
    let at: Date
    let who: String?
}

nonisolated struct PanelLogResponse: Decodable, Sendable { let log: [PanelLogEntry] }

extension StaffRole {
    var label: String {
        switch self {
        case .owner: "Owner"
        case .manager: "Manager"
        case .barista: "Barista"
        }
    }
}
