import CoreGraphics
import Foundation
import Testing
@testable import RootsLoyalty

/// Real responses captured from the API (Fixtures/*.json), so a contract change shows up here.
private func fixture(_ name: String) throws -> Data {
    let bundle = Bundle(for: BundleToken.self)
    let url = try #require(bundle.url(forResource: name, withExtension: "json"))
    return try Data(contentsOf: url)
}

private final class BundleToken {}

private func decode<T: Decodable>(_ type: T.Type, _ name: String) throws -> T {
    try APIClient.decoder.decode(T.self, from: fixture(name))
}

private func program(_ id: String, balance: Int, goal: Int) -> ProgramBalance {
    let safe = max(0, balance)
    return ProgramBalance(id: id, name: id, itemName: id, reward: "1 \(id), free", stampsRequired: goal,
                          balance: balance, ready: safe / goal, progress: safe % goal)
}

@Suite("API contract")
struct ContractTests {
    @Test func decodesTheCustomerProfileWithThreeCards() throws {
        let profile = try decode(CustomerProfile.self, "me")
        #expect(profile.firstName == "Marina")
        #expect(profile.member.programs.map(\.id) == ["coffee", "bowl", "sandwich"])
        #expect(profile.member.programs.first?.color == .blush)
        #expect(profile.member.memberCode.count >= 20)
    }

    @Test func legacyCoffeeOnlyProfileStillDecodes() throws {
        // AG-06: an older server sent only `balance` and `rewardStamps`.
        let json = """
        {"id":"m1","member_code":"abcdefghijklmnopqrstuvwxyz","created_at":"2026-12-01T10:00:00Z",
         "location_opt_in":false,"marketing_opt_in":false,"balance":12,"rewardStamps":10}
        """
        let member = try APIClient.decoder.decode(Member.self, from: Data(json.utf8))
        #expect(member.programs.count == 1)
        #expect(member.programs[0].ready == 1)
        #expect(member.programs[0].progress == 2)
        #expect(member.cardPushOptIn)
    }

    @Test func decodesEveryCapturedResponse() throws {
        _ = try decode(ActivityResponse.self, "activity")
        _ = try decode(MenuResponse.self, "menu")
        _ = try decode(MessagesResponse.self, "messages")
        _ = try decode(PromotionsResponse.self, "promotions")
        _ = try decode(WalletStatus.self, "wallet-status")
        _ = try decode(StaffToday.self, "staff-today")
        _ = try decode(TasksResponse.self, "staff-tasks")
        _ = try decode(StockResponse.self, "staff-stock")
        _ = try decode(RedeemResult.self, "redeem")
    }

    @Test func purchaseResultCarriesChangesPerCard() throws {
        let result = try decode(PurchaseResult.self, "purchase")
        let coffee = try #require(result.programs.first { $0.program.id == "coffee" })
        #expect(coffee.added > 0)
        #expect(coffee.program.balance == coffee.previousBalance + coffee.added)
    }

    @Test func counterSeesFirstNameAndInitialOnly() throws {
        let view = try decode(StaffMemberView.self, "staff-member")
        #expect(view.displayName == "Marina S.")
        #expect(view.programs.count == 3)
    }

    @Test func errorBodyKeepsTheField() throws {
        let body = try decode(APIErrorBody.self, "adjust-error")
        #expect(body.field == "delta")
        #expect(!body.error.isEmpty)
    }

    @Test func parsesDatesWithAndWithoutFractions() {
        #expect(DateParsing.parse("2026-12-22T19:27:13.352Z") != nil)
        #expect(DateParsing.parse("2026-12-22T19:27:13Z") != nil)
        #expect(DateParsing.parse("2026-12-22") != nil)
        #expect(DateParsing.parse("yesterday") == nil)
    }

    @Test func updateBodySendsGenderAsNull() throws {
        let profile = try decode(CustomerProfile.self, "me")
        let data = try APIClient.encoder.encode(UpdateProfileBody(profile: profile))
        let object = try #require(JSONSerialization.jsonObject(with: data) as? [String: Any])
        #expect(object.keys.contains("gender"))
        #expect(object["gender"] is NSNull)
        #expect(object["cardPushOptIn"] as? Bool == true)
    }
}

@Suite("Panel contract")
struct PanelContractTests {
    @Test func decodesTheOverview() throws {
        let overview = try decode(PanelOverview.self, "panel-overview")
        #expect(overview.stampsPerDay.count == 14)
        #expect(overview.staff?.role == .owner)
        #expect(overview.location.opensAt.count == 5)
    }

    @Test func decodesCustomersAndOneCustomer() throws {
        let list = try decode(PanelCustomersResponse.self, "panel-customers")
        let first = try #require(list.customers.first)
        #expect(first.programs.map(\.id) == ["coffee", "bowl", "sandwich"])
        let detail = try decode(PanelCustomerDetail.self, "panel-customer")
        #expect(detail.fullName == "Marina Souza")
        #expect(!detail.member.memberCode.isEmpty)
        #expect(!detail.history.isEmpty)
    }

    @Test func decodesOffersProductsTeamAndLog() throws {
        #expect(try !decode(PanelOffersResponse.self, "panel-promotions").promotions.isEmpty)
        #expect(try !decode(PanelProductsResponse.self, "panel-products").products.isEmpty)
        #expect(try !decode(PanelTeam.self, "panel-team").members.isEmpty)
        #expect(try !decode(PanelLogResponse.self, "panel-log").log.isEmpty)
    }

    @Test func overviewWithoutNewerFieldsStillDecodes() throws {
        // AG-06: an older server without `staff` or `needsYou`.
        let json = #"{"cardsIssued":3,"stampsPerDay":[],"location":{"name":"Roots","opensAt":"07:30","closesAt":"17:00"}}"#
        let overview = try APIClient.decoder.decode(PanelOverview.self, from: Data(json.utf8))
        #expect(overview.cardsIssued == 3)
        #expect(overview.staff == nil)
        #expect(overview.needsYou.isEmpty)
    }

    @Test func offerDaysReadLikeTheWebPanel() {
        #expect(PanelOffer.daysText([]) == "Every day")
        #expect(PanelOffer.daysText([1, 2, 3, 4, 5]) == "Mon to Fri")
        #expect(PanelOffer.daysText([2, 4]) == "Tue and Thu")
        #expect(PanelOffer.daysText([1, 2, 3, 6]) == "Mon to Wed and Sat")
        #expect(PanelOffer.daysText([1, 2, 3, 4, 5, 6, 7]) == "Every day")
    }

    @Test func onlyManagersAndOwnersGetThePanelTab() {
        #expect(StaffTab.tabs(for: .barista) == [.scan, .tasks, .stock, .shift])
        // Owners don't clock in: More takes the place of Shift.
        #expect(StaffTab.tabs(for: .owner) == [.scan, .tasks, .stock, .panel, .more])
        #expect(StaffTab.tabs(for: .manager) == [.scan, .tasks, .stock, .panel, .shift])
    }
}

@Suite("Time clock")
struct ClockTests {
    @Test func decodesTheClockAndAPunch() throws {
        let working = try decode(ClockStatus.self, "clock-working")
        #expect(working.state == .working)
        #expect(working.next == [.breakStart, .clockOut])
        #expect(working.clockedInAt != nil)
        #expect(working.shift?.crew.isEmpty == false)
        let punch = try decode(PunchResult.self, "punch-break")
        #expect(punch.status.state == .onBreak)
        #expect(punch.geofence == .inside)
        #expect([15, 30].contains(punch.status.breakMinutes ?? 0))
        let ends = try #require(punch.status.breakEndsAt)
        let started = try #require(punch.status.breakStartedAt)
        #expect(Int(ends.timeIntervalSince(started)) == (punch.status.breakMinutes ?? 0) * 60)
    }

    @Test func decodesMyShiftsAndWhoIsIn() throws {
        let shifts = try decode(MyShiftsResponse.self, "my-shifts").shifts
        #expect(!shifts.isEmpty)
        #expect(shifts.allSatisfy { $0.endsAt > $0.startsAt })
        #expect(try !decode(WhoIsInResponse.self, "whos-in").people.isEmpty)
    }

    @Test func aNewRoleOrStateDoesNotBreakTheApp() throws {
        // AG-06: a role added on the server ("chef") reads as nil; an unknown state as off.
        let json = #"{"staffId":"s","who":"Ana C.","role":"chef","state":"lunch","since":null}"#
        let person = try APIClient.decoder.decode(WhoIsIn.self, from: Data(json.utf8))
        #expect(person.role == nil)
        #expect(person.state == .off)
    }

    @Test func tapsFollowTheStateMachine() {
        #expect(ShiftModel.state(after: .clockIn) == .working)
        #expect(ShiftModel.state(after: .breakStart) == .onBreak)
        #expect(ShiftModel.state(after: .breakEnd) == .working)
        #expect(ShiftModel.state(after: .clockOut) == .off)
    }

    @Test func saysWhereTheTapHappened() {
        #expect(ShiftModel.describe(.inside, distance: 12, kind: .clockIn) == "Clocked in at the shop.")
        #expect(ShiftModel.describe(.outside, distance: 320, kind: .clockIn)
            == "Clocked in 320 m from the shop. It’s recorded, and your manager will see it.")
        #expect(ShiftModel.describe(.outside, distance: 2400, kind: .clockOut).hasPrefix("Clocked out 2.4 km from the shop."))
        #expect(ShiftModel.describe(.unknown, distance: nil, kind: .breakStart) == "Break started. No location this time, it’s still recorded.")
        #expect(ShiftView.hours(80) == "1 h 20 min")
        #expect(ShiftView.hours(45) == "45 min")
        #expect(ShiftView.hours(120) == "2 h")
    }

    @Test func cardCodeReadsInGroupsOfFour() {
        #expect(Format.groupedCode("BEdXjlUN4tvl32a4WVdu") == "BEdX jlUN 4tvl 32a4 WVdu")
        #expect(Format.groupedCode("abcdef") == "abcd ef")
        #expect(BreakActivityAttributes.clock(ISO8601DateFormatter().date(from: "2026-12-27T15:21:00Z")!) == "3:21pm")
        #expect(BreakActivityAttributes.clock(ISO8601DateFormatter().date(from: "2026-07-01T14:00:00Z")!) == "3pm")
    }

    @Test func notificationPictureHasTheRootsLook() throws {
        let image = NotificationArt.image(.breakTime)
        #expect(image.size == CGSize(width: 900, height: 600))
        let attachment = try #require(NotificationArt.attachment(.stamp))
        #expect(attachment.identifier == "roots-art")
    }

    @Test func breakAttributesRoundTrip() throws {
        let state = BreakActivityAttributes.ContentState(endsAt: Date(timeIntervalSince1970: 1_800_000_000), minutes: 30)
        let data = try JSONEncoder().encode(state)
        #expect(try JSONDecoder().decode(BreakActivityAttributes.ContentState.self, from: data) == state)
    }
}

@Suite("Clock log and PDF")
struct ClockLogTests {
    private func punch(_ kind: PunchKind, _ iso: String, _ fence: Geofence = .inside, _ distance: Int? = 12) -> LogPunch {
        LogPunch(id: UUID().uuidString, kind: kind, at: ISO8601DateFormatter().date(from: iso)!, geofence: fence, distanceM: distance)
    }

    private var week: [LogPunch] {
        [
            punch(.clockIn, "2026-12-22T08:00:00Z"), punch(.breakStart, "2026-12-22T12:00:00Z"),
            punch(.breakEnd, "2026-12-22T12:30:00Z"), punch(.clockOut, "2026-12-22T16:30:00Z", .outside, 1400),
            punch(.clockIn, "2026-12-23T09:00:00Z"), punch(.clockOut, "2026-12-23T13:15:00Z"),
        ]
    }

    @Test func groupsByDayNewestFirstWithUnpaidBreaks() {
        let days = ClockDay.days(from: week.shuffled(), calendar: .dublin)
        #expect(days.count == 2)
        #expect(days[0].workedMinutes == 4 * 60 + 15)
        #expect(days[1].workedMinutes == 8 * 60)
        #expect(days[1].breakMinutes == 30)
        #expect(days[1].punches.map(\.kind) == [.clockIn, .breakStart, .breakEnd, .clockOut])
        #expect(days[1].summary == "8 h worked, 30 min break")
        let inProgress = ClockDay.days(from: [punch(.clockIn, "2026-12-24T09:00:00Z")], calendar: .dublin)
        #expect(inProgress.first?.summary == "Still in")
    }

    @Test func saysWhereEachPunchWas() {
        #expect(punch(.clockIn, "2026-12-22T08:00:00Z").place == "At the shop")
        #expect(punch(.clockOut, "2026-12-22T08:00:00Z", .outside, 1400).place == "1.4 km from the shop")
        #expect(punch(.clockOut, "2026-12-22T08:00:00Z", .outside, 320).place == "320 m from the shop")
    }

    @Test func writesAPDFThatSpillsOntoMorePages() throws {
        // 40 working days of four punches each is more than one A4 page.
        var punches: [LogPunch] = []
        let start = ISO8601DateFormatter().date(from: "2026-10-01T08:00:00Z")!
        for day in 0..<40 {
            let base = start.addingTimeInterval(Double(day) * 86_400)
            punches += [
                LogPunch(id: "\(day)a", kind: .clockIn, at: base, geofence: .inside, distanceM: 10),
                LogPunch(id: "\(day)b", kind: .breakStart, at: base.addingTimeInterval(4 * 3600), geofence: .inside, distanceM: 10),
                LogPunch(id: "\(day)c", kind: .breakEnd, at: base.addingTimeInterval(4.5 * 3600), geofence: .inside, distanceM: 10),
                LogPunch(id: "\(day)d", kind: .clockOut, at: base.addingTimeInterval(8.5 * 3600), geofence: .inside, distanceM: 10),
            ]
        }
        let days = ClockDay.days(from: punches, calendar: .dublin)
        let url = try ClockLogPDF.write(days: days, name: "Bia Teste", role: .barista)
        let document = try #require(CGPDFDocument(url as CFURL))
        #expect(document.numberOfPages == ClockLogPDF.paginate(days).count)
        #expect(document.numberOfPages > 1)
        #expect(ClockLogPDF.paginate(days).flatMap { $0 }.count == 40, "every day is on a page")
        print("PDF written to \(url.path)")
    }
}

@Suite("Stamp watch (UI-02)")
struct StampWatchTests {
    @Test func firstLookNeverCelebrates() {
        #expect(StampWatch.celebrations(previous: nil, current: [program("coffee", balance: 3, goal: 10)]).isEmpty)
    }

    @Test func aRiseCelebratesOncePerCardInCardOrder() {
        let previous = ["coffee": 3, "bowl": 1, "sandwich": 0]
        let current = [program("sandwich", balance: 1, goal: 6), program("coffee", balance: 5, goal: 10), program("bowl", balance: 1, goal: 7)]
        let found = StampWatch.celebrations(previous: previous, current: current)
        #expect(found.map(\.program.id) == ["coffee", "sandwich"])
        #expect(found.first?.added == 2)
        #expect(found.allSatisfy { !$0.completed })
    }

    @Test func fillingTheCardIsMarkedComplete() {
        let found = StampWatch.celebrations(previous: ["coffee": 9], current: [program("coffee", balance: 10, goal: 10)])
        #expect(found.first?.completed == true)
    }

    @Test func aRedemptionOrCorrectionDownIsNotCelebrated() {
        #expect(StampWatch.celebrations(previous: ["coffee": 10], current: [program("coffee", balance: 0, goal: 10)]).isEmpty)
    }

    @Test func aNewCardWithoutHistoryIsNotCelebrated() {
        #expect(StampWatch.celebrations(previous: ["coffee": 1], current: [program("bowl", balance: 2, goal: 7)]).isEmpty)
    }
}

@Suite("Pending operation (WEB-05)")
struct PendingOperationTests {
    @Test func sameSignatureKeepsTheKeyUntilSettled() {
        var operation = PendingOperation(makeKey: { UUID().uuidString })
        let first = operation.key(for: "purchase?code=a&coffee=1")
        #expect(operation.key(for: "purchase?code=a&coffee=1") == first)
        operation.settle()
        #expect(operation.key(for: "purchase?code=a&coffee=1") != first)
    }

    @Test func aDifferentSaleGetsANewKey() {
        var operation = PendingOperation()
        let one = operation.key(for: "purchase?code=a&coffee=1")
        #expect(operation.key(for: "purchase?code=a&coffee=2") != one)
    }

    @Test func lostAnswersKeepTheKeyAndRefusalsDropIt() {
        var operation = PendingOperation()
        let key = operation.key(for: "s")
        operation.finish(with: APIError.offline)
        #expect(operation.key(for: "s") == key)
        operation.finish(with: APIError.server(message: "x", status: 503))
        #expect(operation.key(for: "s") == key)
        operation.finish(with: APIError.rejected(message: "x", status: 409, field: nil))
        #expect(operation.key(for: "s") != key)
    }

    @Test func signatureIgnoresKeyOrder() {
        #expect(PendingOperation.signature("/p", ["b": "2", "a": "1"]) == PendingOperation.signature("/p", ["a": "1", "b": "2"]))
    }
}

@Suite("Copy")
struct CopyTests {
    @Test func pluralsFollowTheWebRule() {
        #expect(Plural.count(1, "coffee") == "1 coffee")
        #expect(Plural.count(3, "coffee") == "3 coffees")
        #expect(Plural.count(2, "sandwich") == "2 sandwiches")
        #expect(Plural.count(2, "açaí bowl") == "2 açaí bowls")
    }

    @Test func posterSentence() {
        #expect(program("coffee", balance: 7, goal: 10).sentence == "3 coffees to your free one")
        #expect(program("coffee", balance: 9, goal: 10).sentence == "1 coffee to your free one")
    }

    @Test func rewardWords() {
        #expect(rewardWord("1 regular coffee, free") == "coffee")
        #expect(rewardWord("1 small açaí, free") == "açaí")
        #expect(CounterModel.freeName("1 regular coffee, free") == "Free coffee")
        #expect(CounterModel.freeName("1 small açaí, free") == "Free small açaí")
    }

    @Test func clockAndMoney() {
        #expect(Format.clock("14:00") == "2pm")
        #expect(Format.clock("09:30") == "9:30am")
        #expect(Format.price(cents: 450) == "€4.50")
    }

    @Test func formChecksMatchTheWeb() {
        #expect(Validation.looksLikePhone("087 123 4567"))
        #expect(Validation.looksLikePhone("+353 87 123 4567"))
        #expect(!Validation.looksLikePhone("12"))
        #expect(Validation.looksLikeEmail("a@b.ie"))
        #expect(!Validation.looksLikeEmail("a@b"))
    }

    @Test func scannerAcceptsACardLink() {
        #expect(QRScannerView.Coordinator.code(from: "https://roots.ie/card/abc123") == "abc123")
        #expect(QRScannerView.Coordinator.code(from: "abc123") == "abc123")
    }
}

@Suite("App model")
struct AppModelTests {
    @Test func applyingAHigherBalanceQueuesStampIn() throws {
        let defaults = try #require(UserDefaults(suiteName: "roots-tests-\(UUID().uuidString)"))
        let model = AppModel(store: LocalStore(defaults: defaults))
        let first = try decode(CustomerProfile.self, "me")
        model.apply(first)
        #expect(model.celebrations.isEmpty)
        let later = try decode(CustomerProfile.self, "me-after")
        model.apply(later)
        let rose = later.member.programs.filter { program in
            (first.member.program(program.id)?.balance ?? 0) < program.balance
        }
        #expect(model.celebrations.count == rose.count)
    }
}
