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
    /// False when off the clock with no shift today: no clock-in that day (owner's rule).
    let canClockIn: Bool
    let shift: MyShift?
    let shop: Shop

    enum CodingKeys: String, CodingKey {
        case state, next, clockedInAt, breakStartedAt, breakMinutes, breakEndsAt, workedMinutes, breakTakenMinutes
        case suggestedBreakMinutes, lastPunch, canClockIn, shift, shop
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
        canClockIn = try c.decodeIfPresent(Bool.self, forKey: .canClockIn) ?? true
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

/// One punch of my clock log (GET /api/staff/my-punches): where it was made, never the coordinates.
nonisolated struct LogPunch: Decodable, Hashable, Identifiable, Sendable {
    let id: String
    let kind: PunchKind
    let at: Date
    let source: String
    let geofence: Geofence
    let distanceM: Int?
    let reason: String?
    let edited: Bool

    enum CodingKeys: String, CodingKey { case id, kind, at, source, geofence, distanceM, reason, edited }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        kind = try c.decode(PunchKind.self, forKey: .kind)
        at = try c.decode(Date.self, forKey: .at)
        source = try c.decodeIfPresent(String.self, forKey: .source) ?? "app"
        geofence = (try? c.decode(Geofence.self, forKey: .geofence)) ?? .unknown
        distanceM = try c.decodeIfPresent(Int.self, forKey: .distanceM)
        reason = try c.decodeIfPresent(String.self, forKey: .reason)
        edited = try c.decodeIfPresent(Bool.self, forKey: .edited) ?? false
    }

    init(id: String, kind: PunchKind, at: Date, source: String = "app", geofence: Geofence, distanceM: Int?,
         reason: String? = nil, edited: Bool = false) {
        self.id = id
        self.kind = kind
        self.at = at
        self.source = source
        self.geofence = geofence
        self.distanceM = distanceM
        self.reason = reason
        self.edited = edited
    }

    /// "At the shop", "120 m from the shop", "Added by a manager".
    var place: String {
        if source == "manager" { return "Added by a manager" + (reason.map { ": \($0)" } ?? "") }
        if source == "auto" { return "Clocked out automatically" }
        switch geofence {
        case .inside: return "At the shop"
        case .outside:
            guard let d = distanceM else { return "Away from the shop" }
            return d >= 1000 ? String(format: "%.1f km from the shop", Double(d) / 1000) : "\(d) m from the shop"
        case .unknown: return "Location not checked"
        }
    }
}

nonisolated struct MyPunchesResponse: Decodable, Sendable {
    let punches: [LogPunch]
    let me: PanelStaff?
}

/// One day of the log, oldest punch first, with the worked and break minutes (unpaid breaks).
nonisolated struct ClockDay: Hashable, Identifiable, Sendable {
    let day: Date
    let punches: [LogPunch]
    let workedMinutes: Int
    let breakMinutes: Int
    /// Clocked in and not out yet: the day is still going.
    var open = false
    var id: Date { day }

    /// "7 h 30 min worked, 30 min break" or "Still in".
    var summary: String {
        if open { return "Still in" }
        return breakMinutes > 0
            ? "\(Self.hours(workedMinutes)) worked, \(breakMinutes) min break"
            : "\(Self.hours(workedMinutes)) worked"
    }

    static func hours(_ minutes: Int) -> String {
        let h = minutes / 60, m = minutes % 60
        if h == 0 { return "\(m) min" }
        return m == 0 ? "\(h) h" : "\(h) h \(m) min"
    }

    /// Groups punches (any order) by café day, newest day first.
    static func days(from punches: [LogPunch], calendar: Calendar) -> [ClockDay] {
        let groups = Dictionary(grouping: punches) { calendar.startOfDay(for: $0.at) }
        return groups.keys.sorted(by: >).map { day in
            let list = groups[day]!.sorted { $0.at < $1.at }
            var worked = 0.0, rest = 0.0
            var inAt: Date?, breakAt: Date?
            for p in list {
                switch p.kind {
                case .clockIn: inAt = p.at
                case .breakStart: breakAt = p.at
                case .breakEnd:
                    if let b = breakAt { rest += p.at.timeIntervalSince(b); breakAt = nil }
                case .clockOut:
                    if let b = breakAt { rest += p.at.timeIntervalSince(b); breakAt = nil }
                    if let i = inAt { worked += p.at.timeIntervalSince(i); inAt = nil }
                }
            }
            let breaks = Int(rest / 60)
            return ClockDay(day: day, punches: list, workedMinutes: max(0, Int(worked / 60) - breaks), breakMinutes: breaks,
                            open: inAt != nil)
        }
    }
}
