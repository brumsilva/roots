import ActivityKit
import Foundation

/// The break timer on the Lock Screen and in the Dynamic Island. Compiled into the app (which starts
/// and ends it) and into the RootsBreakTimer extension (which draws it).
nonisolated struct BreakActivityAttributes: ActivityAttributes {
    nonisolated struct ContentState: Codable, Hashable, Sendable {
        /// When the break is due to end: 15 or 30 minutes after it started.
        var endsAt: Date
        var minutes: Int
    }

    var startedAt: Date
}

nonisolated extension BreakActivityAttributes {
    /// "3:21pm", "3pm": the app's time style (Format.time), in Dublin time.
    static func clock(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_IE_POSIX")
        formatter.timeZone = TimeZone(identifier: "Europe/Dublin")
        formatter.dateFormat = "h:mma"
        formatter.amSymbol = "am"
        formatter.pmSymbol = "pm"
        return formatter.string(from: date).replacingOccurrences(of: ":00", with: "")
    }
}
