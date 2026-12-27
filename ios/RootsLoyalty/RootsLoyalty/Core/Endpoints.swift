import Foundation

// One function per route the app uses (spec §4). Bodies use the exact field names of src/lib/schemas.ts.

nonisolated struct RegisterBody: Encodable, Sendable {
    var firstName: String
    var lastName: String
    var gender: Gender?
    var email: String
    var phone: String
    var password: String
    var locationOptIn: Bool = false
    var marketingOptIn: Bool
    var claimMemberCode: String?
}

nonisolated struct UpdateProfileBody: Encodable, Sendable, Equatable {
    var firstName: String
    var lastName: String
    var gender: Gender?
    var phone: String
    var marketingOptIn: Bool
    var locationOptIn: Bool
    var cardPushOptIn: Bool

    init(profile: CustomerProfile) {
        firstName = profile.firstName
        lastName = profile.lastName
        gender = profile.gender
        phone = profile.phone
        marketingOptIn = profile.member.marketingOptIn
        locationOptIn = profile.member.locationOptIn
        cardPushOptIn = profile.member.cardPushOptIn
    }

    // `gender` is sent as null when empty: the schema requires the key.
    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(firstName, forKey: .firstName)
        try c.encode(lastName, forKey: .lastName)
        try c.encode(gender, forKey: .gender)
        try c.encode(phone, forKey: .phone)
        try c.encode(marketingOptIn, forKey: .marketingOptIn)
        try c.encode(locationOptIn, forKey: .locationOptIn)
        try c.encode(cardPushOptIn, forKey: .cardPushOptIn)
    }

    enum CodingKeys: String, CodingKey {
        case firstName, lastName, gender, phone, marketingOptIn, locationOptIn, cardPushOptIn
    }
}

extension APIClient {
    // MARK: Customer

    func register(_ body: RegisterBody) async throws {
        let _: EmptyResponse = try await send("POST", "/api/customer/auth/register", body: body)
    }

    func signInCustomer(email: String, password: String) async throws {
        let _: EmptyResponse = try await send("POST", "/api/customer/auth/login", body: ["email": email, "password": password])
    }

    func signOutCustomer() async throws {
        let _: EmptyResponse = try await send("POST", "/api/customer/auth/logout")
    }

    func forgotPassword(email: String) async throws {
        let _: EmptyResponse = try await send("POST", "/api/customer/auth/forgot", body: ["email": email])
    }

    func profile() async throws -> CustomerProfile { try await send("GET", "/api/customer/me") }

    func updateProfile(_ body: UpdateProfileBody) async throws -> CustomerProfile {
        try await send("PATCH", "/api/customer/me", body: body)
    }

    func deleteAccount(password: String) async throws {
        struct Body: Encodable { let password: String; let confirm = true }
        let _: EmptyResponse = try await send("DELETE", "/api/customer/me", body: Body(password: password))
    }

    func changePassword(current: String, next: String) async throws {
        let _: EmptyResponse = try await send("POST", "/api/customer/password", body: ["current": current, "next": next])
    }

    func activity() async throws -> [CustomerEvent] {
        let response: ActivityResponse = try await send("GET", "/api/customer/activity")
        return response.events
    }

    func promotions() async throws -> [Promotion] {
        let response: PromotionsResponse = try await send("GET", "/api/customer/promotions")
        return response.promotions
    }

    func menu() async throws -> [Product] {
        let response: MenuResponse = try await send("GET", "/api/customer/menu")
        return response.products
    }

    func messages() async throws -> [CustomerMessage] {
        let response: MessagesResponse = try await send("GET", "/api/customer/messages")
        return response.messages
    }

    func exportData() async throws -> Data { try await raw("GET", "/api/customer/data") }

    func registerPushToken(_ token: String) async throws {
        let _: EmptyResponse = try await send("POST", "/api/customer/push-token", body: ["token": token])
    }

    // MARK: Wallet

    func walletStatus() async throws -> WalletStatus { try await send("GET", "/api/wallet/status") }

    func applePass(memberId: String) async throws -> Data {
        try await raw("GET", "/api/wallet/apple/\(memberId)", accept: "application/vnd.apple.pkpass")
    }

    func hostedApplePassURL(memberId: String) async throws -> URL {
        let link: HostedPassLink = try await send("GET", "/api/wallet/apple/\(memberId)")
        return link.url
    }

    func googleWalletURL(memberId: String) async throws -> URL {
        let link: HostedPassLink = try await send("POST", "/api/wallet/google", body: ["id": memberId])
        return link.url
    }

    // MARK: Staff

    func signInStaff(email: String, password: String) async throws -> StaffRole? {
        let response: StaffLoginResponse = try await send("POST", "/api/auth/login", body: ["email": email, "password": password])
        return response.role
    }

    func signOutStaff() async throws {
        let _: EmptyResponse = try await send("POST", "/api/auth/logout")
    }

    func staffMember(code: String) async throws -> StaffMemberView {
        try await send("GET", "/api/staff/member", query: ["code": code])
    }

    func purchase(code: String, items: [String: Int], idempotencyKey: String) async throws -> PurchaseResult {
        struct Body: Encodable { let code: String; let items: [String: Int] }
        return try await send("POST", "/api/staff/purchase", body: Body(code: code, items: items), idempotencyKey: idempotencyKey)
    }

    func redeem(code: String, program: String, idempotencyKey: String) async throws -> RedeemResult {
        try await send("POST", "/api/staff/redeem", body: ["code": code, "program": program], idempotencyKey: idempotencyKey)
    }

    func adjust(code: String, program: String, delta: Int, note: String, idempotencyKey: String) async throws -> AdjustResult {
        struct Body: Encodable { let code: String; let program: String; let delta: Int; let note: String }
        return try await send(
            "POST", "/api/staff/adjust",
            body: Body(code: code, program: program, delta: delta, note: note),
            idempotencyKey: idempotencyKey
        )
    }

    func staffToday() async throws -> StaffToday { try await send("GET", "/api/staff/today") }

    func staffTasks() async throws -> TasksResponse { try await send("GET", "/api/staff/tasks") }

    func setTask(id: String, done: Bool) async throws {
        struct Body: Encodable { let id: String; let done: Bool }
        let _: EmptyResponse = try await send("PATCH", "/api/staff/tasks", body: Body(id: id, done: done))
    }

    func stock() async throws -> [StockItem] {
        let response: StockResponse = try await send("GET", "/api/staff/stock")
        return response.items
    }

    func countStock(_ counts: [String: Int], reason: String) async throws {
        struct Count: Encodable { let itemId: String; let counted: Int }
        struct Body: Encodable { let counts: [Count]; let reason: String }
        let body = Body(counts: counts.sorted { $0.key < $1.key }.map { Count(itemId: $0.key, counted: $0.value) }, reason: reason)
        let _: EmptyResponse = try await send("POST", "/api/staff/stock/count", body: body)
    }

    func receiveDelivery(_ items: [String: Int], note: String?) async throws {
        struct Item: Encodable { let itemId: String; let quantity: Int }
        struct Body: Encodable { let items: [Item]; let note: String? }
        let body = Body(items: items.sorted { $0.key < $1.key }.map { Item(itemId: $0.key, quantity: $0.value) }, note: note)
        let _: EmptyResponse = try await send("POST", "/api/staff/stock/delivery", body: body)
    }
}

// MARK: Panel (owners and managers)

extension APIClient {
    func panelOverview() async throws -> PanelOverview { try await send("GET", "/api/staff/overview") }

    func panelCustomers(filter: CustomerFilter, search: String) async throws -> [PanelCustomer] {
        var query = ["filter": filter.rawValue]
        let q = search.trimmingCharacters(in: .whitespaces)
        if !q.isEmpty { query["q"] = q }
        let response: PanelCustomersResponse = try await send("GET", "/api/staff/customers", query: query)
        return response.customers
    }

    func panelCustomer(id: String) async throws -> PanelCustomerDetail {
        try await send("GET", "/api/staff/customers/\(id)")
    }

    func panelOffers() async throws -> [PanelOffer] {
        let response: PanelOffersResponse = try await send("GET", "/api/staff/promotions")
        return response.promotions
    }

    func setOffer(id: String, active: Bool) async throws {
        let _: EmptyResponse = try await send("PATCH", "/api/staff/promotions/\(id)", body: ["active": active])
    }

    func panelProducts() async throws -> [PanelProduct] {
        let response: PanelProductsResponse = try await send("GET", "/api/staff/products")
        return response.products
    }

    func setProduct(id: String, soldOut: Bool? = nil, onMenu: Bool? = nil) async throws {
        struct Body: Encodable { let soldOut: Bool?; let onMenu: Bool? }
        let _: EmptyResponse = try await send("PATCH", "/api/staff/products/\(id)", body: Body(soldOut: soldOut, onMenu: onMenu))
    }

    func panelTeam() async throws -> PanelTeam { try await send("GET", "/api/staff/team") }

    func panelLog(area: String? = nil) async throws -> [PanelLogEntry] {
        let response: PanelLogResponse = try await send("GET", "/api/staff/log", query: area.map { ["area": $0] } ?? [:])
        return response.log
    }
}

// MARK: Time clock (any role)

extension APIClient {
    func clockStatus() async throws -> ClockStatus { try await send("GET", "/api/staff/clock") }

    func punch(
        _ kind: PunchKind, latitude: Double?, longitude: Double?, accuracy: Double?, deviceAt: Date,
        breakMinutes: Int?, idempotencyKey: String
    ) async throws -> PunchResult {
        struct Body: Encodable {
            let kind: String
            let latitude: Double?
            let longitude: Double?
            let accuracy: Double?
            let deviceAt: Date
            let breakMinutes: Int?
        }
        return try await send(
            "POST", "/api/staff/clock",
            body: Body(kind: kind.rawValue, latitude: latitude, longitude: longitude, accuracy: accuracy, deviceAt: deviceAt,
                       breakMinutes: breakMinutes),
            idempotencyKey: idempotencyKey
        )
    }

    func myShifts(from: Date, to: Date) async throws -> [MyShift] {
        let iso = ISO8601DateFormatter()
        let response: MyShiftsResponse = try await send(
            "GET", "/api/staff/my-shifts", query: ["from": iso.string(from: from), "to": iso.string(from: to)]
        )
        return response.shifts
    }

    /// A new "Subscribe to my shifts" link; the previous one stops working.
    func resetCalendarFeed() async throws -> CalendarLinks { try await send("POST", "/api/staff/calendar-feed") }

    /// My punches in a period, or my whole history when `from` is nil (for the PDF).
    func myPunches(from: Date? = nil, to: Date? = nil) async throws -> MyPunchesResponse {
        var query: [String: String] = [:]
        if let from, let to {
            let iso = ISO8601DateFormatter()
            query = ["from": iso.string(from: from), "to": iso.string(from: to)]
        }
        return try await send("GET", "/api/staff/my-punches", query: query)
    }

        func whoIsIn() async throws -> [WhoIsIn] {
        let response: WhoIsInResponse = try await send("GET", "/api/staff/whos-in")
        return response.people
    }
}
