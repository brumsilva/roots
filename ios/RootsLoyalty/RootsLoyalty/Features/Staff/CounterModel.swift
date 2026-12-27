import SwiftUI

/// The counter (spec §5.2): Scan → Confirm → Done, and Fix the balance. Every write goes
/// through `PendingOperation` (WEB-05), so a repeated tap after a lost answer never counts twice.
@Observable
final class CounterModel {
    enum Step: Equatable {
        case scan
        case confirm(StaffMemberView)
        case done(StaffMemberView, title: String, line: String)
        case adjust(StaffMemberView)
    }

    struct Latest: Identifiable, Equatable {
        let id = UUID()
        let who: String
        let what: String
        let at: Date
    }

    let api: APIClient
    let role: StaffRole
    var onSignedOut: () -> Void = {}

    private(set) var step: Step = .scan
    var counts: [String: Int] = [:]
    private(set) var looking = false
    private(set) var notFound = false
    private(set) var busy = false
    private(set) var failed: String?
    private(set) var adjustSaved = false
    private(set) var latest: [Latest] = []

    private var code: String?
    private var purchaseOp = PendingOperation()
    private var redeemOp = PendingOperation()
    private var adjustOp = PendingOperation()

    init(api: APIClient, role: StaffRole) {
        self.api = api
        self.role = role
    }

    var total: Int { counts.values.reduce(0, +) }

    // MARK: Scan

    func find(_ scanned: String) async {
        // The card shows the code in groups of four; the spaces aren't part of it.
        let trimmed = scanned.components(separatedBy: .whitespacesAndNewlines).joined()
        guard !trimmed.isEmpty, !looking else { return }
        looking = true
        notFound = false
        defer { looking = false }
        do {
            let member = try await api.staffMember(code: trimmed)
            code = trimmed
            // Coffee starts at 1: most sales are one coffee, so it's two taps after the scan.
            counts = Dictionary(uniqueKeysWithValues: member.programs.map { ($0.id, $0.id == "coffee" ? 1 : 0) })
            failed = nil
            step = .confirm(member)
        } catch let error as APIError where error.isSignedOut {
            onSignedOut()
        } catch {
            notFound = true
        }
    }

    func setCount(_ program: String, _ value: Int) {
        let others = total - (counts[program] ?? 0)
        counts[program] = max(0, min(value, 20 - others))
    }

    // MARK: Writes

    func confirm(_ member: StaffMemberView) async {
        guard let code else { return }
        let items = counts.filter { $0.value > 0 }
        guard !items.isEmpty else { return }
        busy = true
        failed = nil
        defer { busy = false }
        let signature = PendingOperation.signature("/api/staff/purchase", ["code": code] .merging(items.mapValues(String.init)) { $1 })
        let key = purchaseOp.key(for: signature)
        do {
            let result = try await api.purchase(code: code, items: items, idempotencyKey: key)
            purchaseOp.settle()
            let updated = member.replacing(result.programs.map(\.program))
            let total = items.values.reduce(0, +)
            let name = member.displayName
            let line: String
            if !result.filled.isEmpty {
                line = "\(name) just filled a card. Redeem now or keep it for later."
            } else {
                line = updated.programs
                    .filter { items[$0.id] != nil }
                    .map { "\($0.word.capitalizedFirst): \(Self.situation($0))" }
                    .joined(separator: ". ") + "."
            }
            let firstWord = updated.programs.first { items[$0.id] != nil }?.word ?? "stamp"
            remember(name, "+\(total) \(total == 1 ? firstWord : "stamps")")
            step = .done(updated, title: "+\(total) stamp\(total == 1 ? "" : "s")", line: line)
        } catch {
            purchaseOp.finish(with: error)
            handle(error)
        }
    }

    func redeem(_ member: StaffMemberView, program: ProgramBalance) async {
        guard let code else { return }
        busy = true
        failed = nil
        defer { busy = false }
        let key = redeemOp.key(for: PendingOperation.signature("/api/staff/redeem", ["code": code, "program": program.id]))
        do {
            let result = try await api.redeem(code: code, program: program.id, idempotencyKey: key)
            redeemOp.settle()
            let updated = member.replacing(result.programs)
            let left = result.programs.first { $0.id == program.id } ?? program
            let free = Self.freeName(program.reward)
            let make = program.id == "coffee" ? "Make a regular coffee." : "Make a \(free.replacingOccurrences(of: "Free ", with: ""))."
            let leftCount = max(0, left.balance)
            remember(member.displayName, free)
            step = .done(updated, title: "\(free)!",
                         line: "\(make) \(leftCount) \(left.word) stamp\(leftCount == 1 ? "" : "s") left on the card.")
        } catch {
            redeemOp.finish(with: error)
            handle(error)
            if case .done = step { step = .confirm(member) }
        }
    }

    func adjust(_ member: StaffMemberView, program: String, delta: Int, note: String) async {
        guard let code else { return }
        busy = true
        failed = nil
        defer { busy = false }
        let signature = PendingOperation.signature("/api/staff/adjust", ["code": code, "program": program, "delta": "\(delta)", "note": note])
        let key = adjustOp.key(for: signature)
        do {
            let result = try await api.adjust(code: code, program: program, delta: delta, note: note, idempotencyKey: key)
            adjustOp.settle()
            adjustSaved = true
            remember(member.displayName, "Fix \(delta > 0 ? "+" : "−")\(abs(delta))")
            step = .adjust(member.replacing(result.programs))
        } catch {
            adjustOp.finish(with: error)
            handle(error)
        }
    }

    // MARK: Navigation

    func openAdjust(_ member: StaffMemberView) {
        adjustSaved = false
        failed = nil
        step = .adjust(member)
    }

    func backToConfirm(_ member: StaffMemberView) {
        failed = nil
        step = .confirm(member)
    }

    func next() {
        code = nil
        failed = nil
        notFound = false
        step = .scan
    }

    private func handle(_ error: Error) {
        let apiError = APIError.from(error)
        if apiError.isSignedOut { return onSignedOut() }
        // Lost answer or 5xx: the same key goes again, so it can't count twice.
        failed = apiError.isRejection ? apiError.errorDescription : Copy.noAnswer
    }

    private func remember(_ who: String, _ what: String) {
        latest = Array(([Latest(who: who, what: what, at: .now)] + latest).prefix(5))
    }

    /// "8 of 10 stamps", or "1 ready, 2 of 10 on the next card".
    static func situation(_ program: ProgramBalance) -> String {
        program.isRewardReady
            ? "\(program.ready) ready, \(program.progress) of \(program.stampsRequired) on the next card"
            : "\(program.progress) of \(program.stampsRequired) stamps"
    }

    /// "Free coffee", "Free small açaí" (from "1 regular coffee, free", "1 small açaí, free").
    static func freeName(_ reward: String) -> String {
        var item = reward.replacingOccurrences(of: ", free", with: "", options: .caseInsensitive)
            .trimmingCharacters(in: .whitespaces)
        if let range = item.range(of: #"^\d+\s+"#, options: .regularExpression) { item.removeSubrange(range) }
        if item.lowercased().hasPrefix("regular ") { item = String(item.dropFirst("regular ".count)) }
        return "Free \(item)"
    }
}

extension StaffMemberView {
    /// The same customer with fresh balances from a write.
    func replacing(_ programs: [ProgramBalance]) -> StaffMemberView {
        var copy = self
        copy.programs = self.programs.map { old in programs.first { $0.id == old.id } ?? old }
        return copy
    }

    /// "Member since March" (with the year when it isn't this year).
    var memberSince: String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = Format.timeZone
        let sameYear = calendar.component(.year, from: member.createdAt) == calendar.component(.year, from: .now)
        let formatter = DateFormatter()
        formatter.locale = Format.locale
        formatter.timeZone = Format.timeZone
        formatter.setLocalizedDateFormatFromTemplate(sameYear ? "MMMM" : "MMMM yyyy")
        return "Member since \(formatter.string(from: member.createdAt))"
    }
}
