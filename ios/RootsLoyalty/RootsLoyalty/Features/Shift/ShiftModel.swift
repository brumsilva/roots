import CoreLocation
import Foundation
import Observation
import UIKit

/// The Shift tab: the time clock, the break timer and today's shift (docs/clock-in-requirements.md).
@Observable
final class ShiftModel {
    private(set) var status: ClockStatus?
    private(set) var busy: PunchKind?
    var problem: String?
    /// The line under the button after a tap: "At the shop", "120 m from the shop"…
    private(set) var notice: String?
    /// The break length chosen on the phone (15 or 30), when it differs from the server's.
    private(set) var breakOverride: Int?
    /// Taps waiting for signal (CLK-RF-08), oldest first.
    private(set) var queued: [QueuedPunch] = []

    let api: APIClient
    var onSignedOut: () -> Void = {}
    private let reader = LocationReader()
    private var operations: [PunchKind: PendingOperation] = [:]
    private static let queueKey = "roots:clock-queue"
    private static let overrideKey = "roots:break-override"

    init(api: APIClient) {
        self.api = api
        if let data = UserDefaults.standard.data(forKey: Self.queueKey),
           let saved = try? JSONDecoder().decode([QueuedPunch].self, from: data) {
            queued = saved
        }
        breakOverride = UserDefaults.standard.object(forKey: Self.overrideKey) as? Int
    }

    var state: ClockState { queued.last.map { Self.state(after: $0.kind) } ?? status?.state ?? .off }

    /// What the buttons offer now, including taps still in the queue.
    var next: [PunchKind] {
        guard let last = queued.last else { return status?.next ?? [.clockIn] }
        switch Self.state(after: last.kind) {
        case .off: return [.clockIn]
        case .working: return [.breakStart, .clockOut]
        case .onBreak: return [.breakEnd, .clockOut]
        }
    }

    /// The buttons to show: none when off the clock on a day without a shift.
    var actions: [PunchKind] {
        if state == .off, queued.isEmpty, status?.canClockIn == false { return [] }
        return next
    }

    var breakMinutes: Int { breakOverride ?? status?.breakMinutes ?? status?.suggestedBreakMinutes ?? 15 }
    var breakStartedAt: Date? {
        if let last = queued.last, last.kind == .breakStart { return last.deviceAt }
        return status?.breakStartedAt
    }
    var breakEndsAt: Date? { breakStartedAt.map { $0.addingTimeInterval(TimeInterval(breakMinutes * 60)) } }

    var locationDenied: Bool { reader.isDenied }
    /// Changes after every punch, so the log on screen reloads.
    var lastPunchKey: String {
        "\(status?.lastPunch?.at.timeIntervalSince1970 ?? 0)-\(queued.count)"
    }

    func load() async {
        await flush()
        do {
            let fresh = try await api.clockStatus()
            status = fresh
            problem = nil
            if fresh.state != .onBreak { setOverride(nil) }
            if queued.isEmpty { await BreakTimer.sync(fresh, override: breakOverride) }
        } catch {
            handle(error)
        }
    }

    /// One tap. The location is read first (up to 8 s); without it the punch still goes in.
    func punch(_ kind: PunchKind) async {
        guard busy == nil else { return }
        busy = kind
        problem = nil
        defer { busy = nil }
        let tappedAt = Date()
        // Every tap carries where it was made (owner's rule). No reading, no tap.
        guard let location = await reader.read() else {
            problem = reader.isDenied
                ? "Location is off for Roots. Turn it on in Settings to clock in, take a break or clock out."
                : "We couldn’t find where you are. Wait a moment and try again."
            return
        }
        let minutes = kind == .breakStart ? (status?.suggestedBreakMinutes ?? 15) : nil
        // Same tap, same key, until the server answers (WEB-05): the last punch tells taps apart.
        var operation = operations[kind] ?? PendingOperation()
        let key = operation.key(for: PendingOperation.signature("/api/staff/clock", [
            "kind": kind.rawValue, "after": status?.lastPunch.map { "\($0.at.timeIntervalSince1970)" } ?? "none",
            "queued": "\(queued.count)",
        ]))
        operations[kind] = operation
        let item = QueuedPunch(kind: kind, key: key, deviceAt: tappedAt, latitude: location.coordinate.latitude,
                               longitude: location.coordinate.longitude, accuracy: location.horizontalAccuracy,
                               breakMinutes: minutes)
        // Anything already waiting goes first, so the order holds.
        if !queued.isEmpty {
            enqueue(item)
            await flush()
            return
        }
        do {
            let result = try await send(item)
            operations[kind]?.settle()
            status = result.status
            notice = Self.describe(result.geofence, distance: result.distanceM, kind: kind)
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            await afterPunch(kind, status: result.status)
        } catch {
            if APIError.from(error).isRejection {
                operations[kind]?.finish(with: error)
                handle(error)
                return
            }
            // No answer: keep the tap on the phone and send it when the signal is back. The same key
            // goes with it, so a tap that did arrive is not counted twice.
            enqueue(item)
            notice = "No signal. We saved your \(kind.past.lowercased()) time and will send it when you’re back online."
            if kind == .breakStart {
                let ends = tappedAt.addingTimeInterval(TimeInterval(breakMinutes * 60))
                await BreakTimer.start(startedAt: tappedAt, endsAt: ends, minutes: breakMinutes)
            } else if kind == .breakEnd || kind == .clockOut {
                await BreakTimer.stop()
            }
        }
    }

    /// "Make it 30 minutes" / "Make it 15": only the phone's timer changes, not the record.
    func switchBreak(to minutes: Int) async {
        guard state == .onBreak, let started = breakStartedAt else { return }
        setOverride(minutes == status?.breakMinutes ? nil : minutes)
        await BreakTimer.start(startedAt: started, endsAt: started.addingTimeInterval(TimeInterval(minutes * 60)), minutes: minutes)
    }

    private func afterPunch(_ kind: PunchKind, status: ClockStatus) async {
        switch kind {
        case .breakStart:
            setOverride(nil)
            if let started = status.breakStartedAt, let ends = status.breakEndsAt {
                await BreakTimer.start(startedAt: started, endsAt: ends, minutes: status.breakMinutes ?? 15)
            }
        case .breakEnd, .clockOut:
            setOverride(nil)
            await BreakTimer.stop()
        case .clockIn:
            break
        }
    }

    private func send(_ item: QueuedPunch) async throws -> PunchResult {
        try await api.punch(item.kind, latitude: item.latitude, longitude: item.longitude, accuracy: item.accuracy,
                            deviceAt: item.deviceAt, breakMinutes: item.breakMinutes, idempotencyKey: item.key)
    }

    /// Sends the waiting taps in order. A refusal drops that tap and says why; no answer stops here.
    func flush() async {
        while let first = queued.first {
            do {
                let result = try await send(first)
                status = result.status
                queued.removeFirst()
                save()
                if queued.isEmpty {
                    notice = "Sent. \(first.kind.past) at \(Format.time(first.deviceAt)), saved with the time you tapped."
                    await afterPunch(first.kind, status: result.status)
                }
            } catch {
                let failure = APIError.from(error)
                guard failure.isRejection else { return }
                queued.removeFirst()
                save()
                problem = APIError.message(for: error)
                if failure.isSignedOut { onSignedOut(); return }
            }
        }
    }

    private func enqueue(_ item: QueuedPunch) {
        queued.append(item)
        save()
    }

    private func save() {
        UserDefaults.standard.set(try? JSONEncoder().encode(queued), forKey: Self.queueKey)
    }

    private func setOverride(_ minutes: Int?) {
        breakOverride = minutes
        UserDefaults.standard.set(minutes, forKey: Self.overrideKey)
    }

    private func handle(_ error: Error) {
        let failure = APIError.from(error)
        if failure.isSignedOut { onSignedOut(); return }
        problem = APIError.message(for: error)
    }

    static func state(after kind: PunchKind) -> ClockState {
        switch kind {
        case .clockIn, .breakEnd: .working
        case .breakStart: .onBreak
        case .clockOut: .off
        }
    }

    /// The line after a tap. Away from the shop it's recorded and the manager sees it (owner's choice).
    static func describe(_ geofence: Geofence, distance: Int?, kind: PunchKind) -> String {
        switch geofence {
        case .inside: return "\(kind.past) at the shop."
        case .outside:
            let away = distance.map { $0 >= 1000 ? String(format: "%.1f km", Double($0) / 1000) : "\($0) m" } ?? "away"
            return "\(kind.past) \(away) from the shop. It’s recorded, and your manager will see it."
        case .unknown: return "\(kind.past). No location this time, it’s still recorded."
        }
    }
}

/// A tap saved on the phone until it reaches the server.
nonisolated struct QueuedPunch: Codable, Hashable, Sendable {
    let kind: PunchKind
    let key: String
    let deviceAt: Date
    let latitude: Double?
    let longitude: Double?
    let accuracy: Double?
    let breakMinutes: Int?
}
