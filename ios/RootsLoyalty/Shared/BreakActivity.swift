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
