import Foundation
import Security

/// Fixed copy shared by several screens (en-IE, 01-design-system "Texto").
nonisolated enum Copy {
    static let noAnswer = "No answer from the server. Try again: it won’t count twice."
    static let somethingWrong = "Something went wrong. Try again."
    static let signedOut = "Signed out. Sign in again."
}

/// "1 coffee", "3 coffees", "2 sandwiches" (same rule as `plural` in src/lib/format.ts).
nonisolated enum Plural {
    nonisolated static func word(_ count: Int, _ word: String) -> String {
        if count == 1 { return word }
        let lower = word.lowercased()
        let esEndings = ["s", "sh", "ch", "x", "z"]
        return esEndings.contains(where: lower.hasSuffix) ? "\(word)es" : "\(word)s"
    }

    nonisolated static func count(_ count: Int, _ word: String) -> String { "\(count) \(Self.word(count, word))" }
}

/// Dates and money in en-IE, in the café's time zone.
nonisolated enum Format {
    nonisolated static let timeZone = TimeZone(identifier: "Europe/Dublin")!
    nonisolated static let locale = Locale(identifier: "en_IE")

    private nonisolated static func formatter(_ template: String) -> DateFormatter {
        let formatter = DateFormatter()
        formatter.locale = locale
        formatter.timeZone = timeZone
        formatter.setLocalizedDateFormatFromTemplate(template)
        return formatter
    }

    private nonisolated static let dayMonthFormatter = formatter("d MMM")
    private nonisolated static let monthFormatter = formatter("MMMM")
    private nonisolated static let timeFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_IE_POSIX")
        formatter.timeZone = timeZone
        formatter.dateFormat = "h:mma"
        formatter.amSymbol = "am"
        formatter.pmSymbol = "pm"
        return formatter
    }()

    /// "14 Dec"
    nonisolated static func dayMonth(_ date: Date) -> String { dayMonthFormatter.string(from: date) }
    private nonisolated static let longDayFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = locale
        formatter.timeZone = timeZone
        formatter.dateFormat = "EEEE d MMMM"
        return formatter
    }()
    /// "BEdX jlUN 4tvl 32a4 WVdu": the card code in groups of four, easy to read out and type.
    nonisolated static func groupedCode(_ code: String) -> String {
        stride(from: 0, to: code.count, by: 4).map { start -> String in
            let from = code.index(code.startIndex, offsetBy: start)
            let to = code.index(from, offsetBy: min(4, code.count - start))
            return String(code[from..<to])
        }.joined(separator: " ")
    }

    /// "Tuesday 15 December"
    nonisolated static func longDay(_ date: Date) -> String { longDayFormatter.string(from: date) }
    private nonisolated static let weekdayDayFormatter = formatter("EEE d MMM")
    private nonisolated static let monthYearFormatter = formatter("MMMM yyyy")
    /// "Fri 26 Dec"
    nonisolated static func weekdayDay(_ date: Date) -> String { weekdayDayFormatter.string(from: date).replacingOccurrences(of: ",", with: "") }
    /// "December 2026"
    nonisolated static func monthYear(_ date: Date) -> String { monthYearFormatter.string(from: date) }
    /// "March"
    nonisolated static func month(_ date: Date) -> String { monthFormatter.string(from: date) }
    /// "2pm", "2:30pm"
    nonisolated static func time(_ date: Date) -> String {
        timeFormatter.string(from: date).replacingOccurrences(of: ":00", with: "")
    }

    /// "Today", "Yesterday" or "14 Dec".
    nonisolated static func day(_ date: Date, now: Date = .now) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        if calendar.isDate(date, inSameDayAs: now) { return "Today" }
        if let yesterday = calendar.date(byAdding: .day, value: -1, to: now), calendar.isDate(date, inSameDayAs: yesterday) {
            return "Yesterday"
        }
        return dayMonth(date)
    }

    /// €4.50
    nonisolated static func price(cents: Int) -> String {
        let euros = Double(cents) / 100
        return euros.formatted(.currency(code: "EUR").locale(locale))
    }

    /// "14:30" from the API becomes "2:30pm".
    nonisolated static func clock(_ hhmm: String?) -> String? {
        guard let hhmm else { return nil }
        let parts = hhmm.split(separator: ":").compactMap { Int($0) }
        guard parts.count >= 2 else { return nil }
        let hour = parts[0] % 12 == 0 ? 12 : parts[0] % 12
        let suffix = parts[0] < 12 ? "am" : "pm"
        return parts[1] == 0 ? "\(hour)\(suffix)" : "\(hour):\(String(format: "%02d", parts[1]))\(suffix)"
    }
}

/// Remembers the idempotency key of a write whose outcome is unknown (lost response or 5xx), so
/// tapping again can't record the same stamps twice (WEB-05). A definitive answer settles it.
nonisolated struct PendingOperation: Sendable {
    private var signature: String?
    private var key = ""
    private let makeKey: @Sendable () -> String

    init(makeKey: @escaping @Sendable () -> String = { UUID().uuidString }) {
        self.makeKey = makeKey
    }

    /// Same signature (endpoint + canonical body) → same key, until `settle()`.
    mutating func key(for signature: String) -> String {
        if self.signature != signature {
            self.signature = signature
            key = makeKey()
        }
        return key
    }

    /// Call once the result is known: a 2xx, or a 4xx refusal.
    mutating func settle() { signature = nil }

    /// Settles on a definitive answer and keeps the key when the outcome is unknown.
    mutating func finish(with error: Error?) {
        guard let error else { return settle() }
        if APIError.from(error).isRejection { settle() }
    }

    static func signature(_ path: String, _ parts: [String: String]) -> String {
        path + "?" + parts.sorted { $0.key < $1.key }.map { "\($0.key)=\($0.value)" }.joined(separator: "&")
    }
}

/// Code of a legacy anonymous card saved by the first app (spec §7.2). It is sent once as
/// `claimMemberCode` and cleared when the account is created.
enum MemberKeychain {
    private static let service = "ie.roots.cafe-loyalty"
    private static let account = "member-code"

    private static var baseQuery: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: service,
         kSecAttrAccount as String: account]
    }

    static func loadCode() -> String? {
        var query = baseQuery
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func clear() { SecItemDelete(baseQuery as CFDictionary) }
}
