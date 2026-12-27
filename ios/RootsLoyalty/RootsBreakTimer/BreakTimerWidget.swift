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

/// The zen mascot from Shared/BrandArt.xcassets, in one colour.
private struct BreakMascot: View {
    var height: CGFloat
    var color: Color = Brand.peach

    var body: some View {
        Image("ArtMascotZen")
            .renderingMode(.template)
            .resizable()
            .aspectRatio(contentMode: .fit)
            .frame(height: height)
            .foregroundStyle(color)
            .accessibilityHidden(true)
    }
}

/// "3:21pm → 3:51pm": when the break started and when it ends.
private struct BreakTimes: View {
    let started: Date
    let ends: Date
    var size: CGFloat = 12

    var body: some View {
        Text("\(BreakActivityAttributes.clock(started)) → \(BreakActivityAttributes.clock(ends))")
            .font(.system(size: size, weight: .bold, design: .rounded))
            .monospacedDigit()
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            .accessibilityLabel("Break from \(BreakActivityAttributes.clock(started)) to \(BreakActivityAttributes.clock(ends))")
    }
}

/// The break on the Lock Screen and in the Dynamic Island: the mascot on one side, the start and
/// end times on the other, and the countdown. The system runs the countdown by itself.
struct BreakTimerLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: BreakActivityAttributes.self) { context in
            let started = context.attributes.startedAt
            let ends = max(started, context.state.endsAt)
            HStack(alignment: .center, spacing: 14) {
                BreakMascot(height: 64)
                VStack(alignment: .leading, spacing: 6) {
                    HStack(alignment: .firstTextBaseline) {
                        Text("On a break").font(.system(.headline, design: .rounded).weight(.bold))
                        Spacer()
                        Text(timerInterval: started...ends, countsDown: true)
                            .font(.system(size: 30, weight: .heavy, design: .rounded))
                            .monospacedDigit()
                            .multilineTextAlignment(.trailing)
                    }
                    ProgressView(timerInterval: started...ends, countsDown: true) { EmptyView() } currentValueLabel: { EmptyView() }
                        .tint(Brand.peach)
                    HStack {
                        Text("Started \(BreakActivityAttributes.clock(started))")
                        Spacer()
                        Text("Back at \(BreakActivityAttributes.clock(ends))")
                    }
                    .font(.system(.footnote, design: .rounded).weight(.semibold))
                    .opacity(0.9)
                }
            }
            .foregroundStyle(Brand.surface)
            .padding(16)
            .activityBackgroundTint(Brand.berry)
            .activitySystemActionForegroundColor(Brand.surface)
        } dynamicIsland: { context in
            let started = context.attributes.startedAt
            let ends = max(started, context.state.endsAt)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    BreakMascot(height: 56).padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    VStack(alignment: .trailing, spacing: 2) {
                        Text("Started").font(.system(size: 11, weight: .semibold, design: .rounded)).foregroundStyle(.secondary)
                        Text(BreakActivityAttributes.clock(started)).font(.system(size: 15, weight: .bold, design: .rounded))
                        Text("Back at").font(.system(size: 11, weight: .semibold, design: .rounded)).foregroundStyle(.secondary)
                        Text(BreakActivityAttributes.clock(ends)).font(.system(size: 15, weight: .bold, design: .rounded))
                            .foregroundStyle(Brand.peach)
                    }
                    .monospacedDigit()
                    .padding(.trailing, 4)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(timerInterval: started...ends, countsDown: true)
                        .font(.system(size: 34, weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .multilineTextAlignment(.center)
                        .foregroundStyle(Brand.surface)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    ProgressView(timerInterval: started...ends, countsDown: true) { EmptyView() } currentValueLabel: { EmptyView() }
                        .tint(Brand.peach)
                        .padding(.horizontal, 8)
                }
            } compactLeading: {
                BreakMascot(height: 22)
            } compactTrailing: {
                BreakTimes(started: started, ends: ends, size: 12)
                    .foregroundStyle(Brand.peach)
                    .frame(maxWidth: 110)
            } minimal: {
                BreakMascot(height: 20)
            }
            .keylineTint(Brand.peach)
        }
    }
}
