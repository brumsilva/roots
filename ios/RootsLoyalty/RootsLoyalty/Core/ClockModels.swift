import Foundation

// The time clock (docs/clock-in-requirements.md). Shapes follow /api/staff/clock and friends.
// Roles and states this build doesn't know decode as nil or a safe default (AG-06).

nonisolated enum PunchKind: String, Codable, Hashable, Sendable {
    case clockIn = "clock_in"
    case breakStart = "break_start"
    case breakEnd = "break_end"
    case clockOut = "clock_out"

    var title: String {
        switch self {
        case .clockIn: "Clock in"
        case .breakStart: "Start break"
        case .breakEnd: "End break"
        case .clockOut: "Clock out"
        }
    }

    var past: String {
        switch self {
        case .clockIn: "Clocked in"
        case .breakStart: "Break started"
        case .breakEnd: "Back from break"
        case .clockOut: "Clocked out"
        }
    }
}

nonisolated enum ClockState: String, Decodable, Sendable {
    case off, working, onBreak = "break"
}

nonisolated enum Geofence: String, Decodable, Sendable {
    case inside, outside, unknown
}

nonisolated private extension KeyedDecodingContainer {
    /// A role the app doesn't know yet (a new one on the server) reads as nil instead of failing.
    func role(_ key: Key) -> StaffRole? {
        (try? decodeIfPresent(String.self, forKey: key)).flatMap { $0.flatMap(StaffRole.init(rawValue:)) }
    }
}

nonisolated struct CrewMate: Decodable, Hashable, Identifiable, Sendable {
    let staffId: String
    let who: String
    let role: StaffRole?
    let startsAt: Date
    let endsAt: Date
    var id: String { "\(staffId)-\(startsAt.timeIntervalSince1970)" }

    enum CodingKeys: String, CodingKey { case staffId, who, role, startsAt, endsAt }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        staffId = try c.decode(String.self, forKey: .staffId)
        who = try c.decodeIfPresent(String.self, forKey: .who) ?? "Team"
        role = c.role(.role)
        startsAt = try c.decode(Date.self, forKey: .startsAt)
        endsAt = try c.decode(Date.self, forKey: .endsAt)
    }
}

nonisolated struct MyShift: Decodable, Hashable, Identifiable, Sendable {
    let id: String
    let startsAt: Date
    let endsAt: Date
    let role: StaffRole?
    let crew: [CrewMate]
    /// Minutes clocked against this shift; nil before it starts.
    let workedMinutes: Int?

    enum CodingKeys: String, CodingKey { case id, startsAt, endsAt, role, crew, workedMinutes }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        startsAt = try c.decode(Date.self, forKey: .startsAt)
        endsAt = try c.decode(Date.self, forKey: .endsAt)
        role = c.role(.role)
        crew = (try? c.decodeIfPresent([CrewMate].self, forKey: .crew)) ?? []
        workedMinutes = try c.decodeIfPresent(Int.self, forKey: .workedMinutes)
    }

    var plannedMinutes: Int { Int(endsAt.timeIntervalSince(startsAt) / 60) }
    var isNow: Bool { startsAt <= .now && endsAt > .now }
    var isPast: Bool { endsAt <= .now }
}

nonisolated struct ClockStatus: Decodable, Sendable {
    nonisolated struct LastPunch: Decodable, Hashable, Sendable {
        let kind: PunchKind
        let at: Date
        let geofence: Geofence
        let distanceM: Int?
    }

    nonisolated struct Shop: Decodable, Hashable, Sendable {
        let name: String
        let hasLocation: Bool
        let radiusM: Int
    }

    let state: ClockState
    let next: [PunchKind]
    let clockedInAt: Date?
    let breakStartedAt: Date?
    let breakMinutes: Int?
    let breakEndsAt: Date?
    let workedMinutes: Int
    let breakTakenMinutes: Int
    let suggestedBreakMinutes: Int
    let lastPunch: LastPunch?
    let shift: MyShift?
    let shop: Shop

    enum CodingKeys: String, CodingKey {
        case state, next, clockedInAt, breakStartedAt, breakMinutes, breakEndsAt, workedMinutes, breakTakenMinutes
        case suggestedBreakMinutes, lastPunch, shift, shop
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        state = (try? c.decode(ClockState.self, forKey: .state)) ?? .off
        next = ((try? c.decodeIfPresent([String].self, forKey: .next)) ?? []).compactMap(PunchKind.init(rawValue:))
        clockedInAt = try c.decodeIfPresent(Date.self, forKey: .clockedInAt)
        breakStartedAt = try c.decodeIfPresent(Date.self, forKey: .breakStartedAt)
        breakMinutes = try c.decodeIfPresent(Int.self, forKey: .breakMinutes)
        breakEndsAt = try c.decodeIfPresent(Date.self, forKey: .breakEndsAt)
        workedMinutes = try c.decodeIfPresent(Int.self, forKey: .workedMinutes) ?? 0
        breakTakenMinutes = try c.decodeIfPresent(Int.self, forKey: .breakTakenMinutes) ?? 0
        suggestedBreakMinutes = try c.decodeIfPresent(Int.self, forKey: .suggestedBreakMinutes) ?? 15
        lastPunch = try? c.decodeIfPresent(LastPunch.self, forKey: .lastPunch)
        shift = try? c.decodeIfPresent(MyShift.self, forKey: .shift)
        shop = (try? c.decode(Shop.self, forKey: .shop)) ?? Shop(name: "Roots", hasLocation: false, radiusM: 150)
    }
}

nonisolated struct PunchResult: Decodable, Sendable {
    let status: ClockStatus
    let geofence: Geofence
    let distanceM: Int?
}

nonisolated struct MyShiftsResponse: Decodable, Sendable { let shifts: [MyShift] }

nonisolated struct CalendarLinks: Decodable, Sendable {
    let url: URL
    let webcal: URL
    let google: URL
}

/// GET /api/staff/whos-in (CLK-RF-50).
nonisolated struct WhoIsIn: Decodable, Hashable, Identifiable, Sendable {
    enum State: String, Decodable, Sendable { case working, onBreak = "break", late, off }

    let staffId: String
    let who: String
    let role: StaffRole?
    let state: State
    let since: Date?
    let geofence: Geofence?
    let distanceM: Int?
    var id: String { staffId }

    enum CodingKeys: String, CodingKey { case staffId, who, role, state, since, geofence, distanceM }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        staffId = try c.decode(String.self, forKey: .staffId)
        who = try c.decodeIfPresent(String.self, forKey: .who) ?? "Team"
        role = c.role(.role)
        state = (try? c.decode(State.self, forKey: .state)) ?? .off
        since = try c.decodeIfPresent(Date.self, forKey: .since)
        geofence = try? c.decodeIfPresent(Geofence.self, forKey: .geofence)
        distanceM = try c.decodeIfPresent(Int.self, forKey: .distanceM)
    }
}

nonisolated struct WhoIsInResponse: Decodable, Sendable { let people: [WhoIsIn] }
