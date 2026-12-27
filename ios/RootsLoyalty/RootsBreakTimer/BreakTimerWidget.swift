import ActivityKit
import SwiftUI
import WidgetKit

@main
struct RootsBreakTimerBundle: WidgetBundle {
    var body: some Widget {
        BreakTimerLiveActivity()
    }
}

/// Bramble colours (the extension has no access to the app's asset catalogue).
private enum Brand {
    static let berry = Color(red: 0x65 / 255, green: 0x38 / 255, blue: 0x70 / 255)
    static let peach = Color(red: 0xF4 / 255, green: 0xC1 / 255, blue: 0x9D / 255)
    static let surface = Color(red: 0xFC / 255, green: 0xF4 / 255, blue: 0xE2 / 255)
}

/// "On a break" with the minutes counting down. The system keeps the countdown going by itself, so
/// the app doesn't need to run during the break.
struct BreakTimerLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: BreakActivityAttributes.self) { context in
            let range = context.attributes.startedAt...max(context.attributes.startedAt, context.state.endsAt)
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .firstTextBaseline) {
                    Label("On a break", systemImage: "cup.and.saucer.fill")
                        .font(.system(.headline, design: .rounded).weight(.bold))
                    Spacer()
                    Text(timerInterval: range, countsDown: true)
                        .font(.system(size: 34, weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .multilineTextAlignment(.trailing)
                }
                ProgressView(timerInterval: range, countsDown: true) { EmptyView() } currentValueLabel: { EmptyView() }
                    .tint(Brand.peach)
                Text("\(context.state.minutes) minutes. Back at \(context.state.endsAt.formatted(date: .omitted, time: .shortened)).")
                    .font(.system(.footnote, design: .rounded))
                    .opacity(0.85)
            }
            .foregroundStyle(Brand.surface)
            .padding(16)
            .activityBackgroundTint(Brand.berry)
            .activitySystemActionForegroundColor(Brand.surface)
        } dynamicIsland: { context in
            let range = context.attributes.startedAt...max(context.attributes.startedAt, context.state.endsAt)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label("Break", systemImage: "cup.and.saucer.fill")
                        .font(.system(.headline, design: .rounded))
                        .foregroundStyle(Brand.peach)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text(timerInterval: range, countsDown: true)
                        .font(.system(.title2, design: .rounded).weight(.heavy))
                        .monospacedDigit()
                        .multilineTextAlignment(.trailing)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    ProgressView(timerInterval: range, countsDown: true) { EmptyView() } currentValueLabel: { EmptyView() }
                        .tint(Brand.peach)
                }
            } compactLeading: {
                Image(systemName: "cup.and.saucer.fill").foregroundStyle(Brand.peach)
            } compactTrailing: {
                Text(timerInterval: range, countsDown: true)
                    .monospacedDigit()
                    .frame(maxWidth: 52)
                    .foregroundStyle(Brand.peach)
            } minimal: {
                Image(systemName: "cup.and.saucer.fill").foregroundStyle(Brand.peach)
            }
            .keylineTint(Brand.peach)
        }
    }
}
