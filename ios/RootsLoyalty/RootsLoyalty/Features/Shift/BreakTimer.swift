import ActivityKit
import UserNotifications

/// The break timer: starts by itself on "Start break" (15 or 30 minutes, from the server's rule) and
/// lives outside the app, so it keeps going with the phone locked:
/// - a Live Activity on the Lock Screen and in the Dynamic Island, counting down;
/// - a time-sensitive notification 2 minutes before the end and one at the end.
/// Ending the break, clocking out or the server saying "not on a break" clears both.
nonisolated enum BreakTimer {
    static let prefix = "roots.break."
    private static let ids = ["\(prefix)almost", "\(prefix)over"]

    static func start(startedAt: Date, endsAt: Date, minutes: Int) async {
        // The countdown first: it needs no permission, and asking for notifications must not hold it up.
        await startActivity(startedAt: startedAt, endsAt: endsAt, minutes: minutes)
        await scheduleReminders(endsAt: endsAt, minutes: minutes)
    }

    static func stop() async {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: ids)
        center.removeDeliveredNotifications(withIdentifiers: ids)
        for activity in Activity<BreakActivityAttributes>.activities {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
    }

    /// After a refresh: keep the phone's timer in step with what the server says.
    static func sync(_ status: ClockStatus, override: Int?) async {
        guard status.state == .onBreak, let started = status.breakStartedAt else {
            await stop()
            return
        }
        let minutes = override ?? status.breakMinutes ?? 15
        let ends = started.addingTimeInterval(TimeInterval(minutes * 60))
        let running = Activity<BreakActivityAttributes>.activities.first
        if running?.content.state.endsAt == ends, running?.activityState == .active { return }
        guard ends > .now else { return }
        await start(startedAt: started, endsAt: ends, minutes: minutes)
    }

    private static func scheduleReminders(endsAt: Date, minutes: Int) async {
        let center = UNUserNotificationCenter.current()
        let settings = await center.notificationSettings()
        #if DEBUG
        // Simulator screenshots: the system prompt would cover the Dynamic Island.
        if ProcessInfo.processInfo.environment["ROOTS_DEBUG_NO_ASK"] == "1" { return }
        #endif
        if settings.authorizationStatus == .notDetermined {
            _ = try? await center.requestAuthorization(options: [.alert, .sound, .badge])
        }
        center.removePendingNotificationRequests(withIdentifiers: ids)
        let untilEnd = endsAt.timeIntervalSinceNow
        if untilEnd > 3 * 60 {
            await add(id: ids[0], after: untilEnd - 2 * 60, title: "2 minutes left",
                      body: "Your \(minutes) minute break ends at \(Format.time(endsAt)).")
        }
        if untilEnd > 1 {
            await add(id: ids[1], after: untilEnd, title: "Break’s over",
                      body: "Your \(minutes) minutes are up. Tap End break when you’re back at the counter.")
        }
    }

    private static func add(id: String, after seconds: TimeInterval, title: String, body: String) async {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        content.interruptionLevel = .timeSensitive
        content.threadIdentifier = "roots.break"
        if let art = NotificationArt.attachment(.breakTime) { content.attachments = [art] }
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, seconds), repeats: false)
        try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
    }

    private static func startActivity(startedAt: Date, endsAt: Date, minutes: Int) async {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        let state = BreakActivityAttributes.ContentState(endsAt: endsAt, minutes: minutes)
        // The Lock Screen card stays a few minutes after the end, then the system removes it.
        let content = ActivityContent(state: state, staleDate: endsAt.addingTimeInterval(5 * 60))
        if let running = Activity<BreakActivityAttributes>.activities.first {
            await running.update(content)
            return
        }
        _ = try? Activity.request(attributes: BreakActivityAttributes(startedAt: startedAt), content: content, pushType: nil)
    }
}
