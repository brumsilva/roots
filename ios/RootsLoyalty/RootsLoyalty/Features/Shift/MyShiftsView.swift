import EventKit
import EventKitUI
import SwiftUI

/// My shifts: the next two weeks, a week (Monday first) or a month, in café time (CLK-RF-31 to 35).
struct MyShiftsView: View {
    @Environment(AppModel.self) private var model
    enum Mode: String, CaseIterable { case upcoming = "Upcoming", week = "Week", month = "Month" }

    @State private var mode: Mode = .upcoming
    /// Any day inside the week or month on screen.
    @State private var anchor = Date()
    @State private var shifts: [MyShift]?
    @State private var problem: String?
    @State private var picked: Date?

    private var calendar: Calendar { .dublin }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                PanelHeader(field: RootsColor.peach, title: "My shifts", line: "Your rota, and who’s on with you.",
                            back: "Shift", pose: .walk)
                VStack(alignment: .leading, spacing: 16) {
                    HStack(spacing: 8) {
                        ForEach(Mode.allCases, id: \.self) { item in
                            RootsChip(title: item.rawValue, isOn: mode == item) {
                                mode = item
                                anchor = .now
                                picked = nil
                            }
                        }
                    }
                    if mode != .upcoming { pager }
                    if let problem { Notice(text: problem, isError: true) }
                    if let shifts {
                        switch mode {
                        case .upcoming: upcoming(shifts)
                        case .week: week(shifts)
                        case .month: month(shifts)
                        }
                    } else if problem == nil {
                        ProgressView().tint(RootsColor.berry).frame(maxWidth: .infinity, minHeight: 160)
                    }
                }
                .foregroundStyle(RootsColor.ink)
                .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .rootsScreen()
        .background(alignment: .top) { RootsColor.peach.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
        .navigationDestination(for: MyShift.self) { ShiftDetailView(shift: $0) }
        .refreshable { await load() }
        .task(id: "\(mode.rawValue)|\(range.lowerBound.timeIntervalSince1970)") { await load() }
    }

    private var range: Range<Date> {
        switch mode {
        case .upcoming:
            let start = calendar.startOfDay(for: .now)
            return start..<calendar.date(byAdding: .day, value: 15, to: start)!
        case .week:
            let interval = calendar.dateInterval(of: .weekOfYear, for: anchor)!
            return interval.start..<interval.end
        case .month:
            let interval = calendar.dateInterval(of: .month, for: anchor)!
            return interval.start..<interval.end
        }
    }

    private var pager: some View {
        HStack {
            CircleIconButton(systemImage: "chevron.left", label: mode == .week ? "Previous week" : "Previous month") {
                anchor = calendar.date(byAdding: mode == .week ? .weekOfYear : .month, value: -1, to: anchor)!
                picked = nil
            }
            Spacer()
            Text(title).font(RootsFont.bodyStrong).monospacedDigit()
            Spacer()
            CircleIconButton(systemImage: "chevron.right", label: mode == .week ? "Next week" : "Next month") {
                anchor = calendar.date(byAdding: mode == .week ? .weekOfYear : .month, value: 1, to: anchor)!
                picked = nil
            }
        }
    }

    private var title: String {
        if mode == .month { return Format.monthYear(range.lowerBound) }
        let last = calendar.date(byAdding: .day, value: -1, to: range.upperBound)!
        return "\(Format.dayMonth(range.lowerBound)) to \(Format.dayMonth(last))"
    }

    // MARK: Upcoming

    @ViewBuilder
    private func upcoming(_ shifts: [MyShift]) -> some View {
        let next = shifts.filter { !$0.isPast }
        if next.isEmpty {
            EmptyState(title: "No shifts in the next two weeks", message: "When a manager adds one, it shows up here.")
        } else {
            ForEach(days(next), id: \.self) { day in
                VStack(alignment: .leading, spacing: 8) {
                    Text(Self.dayTitle(day)).font(RootsFont.bodyStrong)
                    ForEach(next.filter { calendar.isDate($0.startsAt, inSameDayAs: day) }) { ShiftCard(shift: $0) }
                }
            }
        }
    }

    // MARK: Week

    @ViewBuilder
    private func week(_ shifts: [MyShift]) -> some View {
        let planned = shifts.reduce(0) { $0 + $1.plannedMinutes }
        let worked = shifts.compactMap(\.workedMinutes).reduce(0, +)
        HStack(spacing: 12) {
            PanelStat(value: ShiftView.hours(planned), label: "On the rota", line: Plural.count(shifts.count, "shift"))
            PanelStat(value: ShiftView.hours(worked), label: "Clocked", line: "Breaks not counted")
        }
        ForEach(0..<7, id: \.self) { offset in
            let day = calendar.date(byAdding: .day, value: offset, to: range.lowerBound)!
            let mine = shifts.filter { calendar.isDate($0.startsAt, inSameDayAs: day) }
            VStack(alignment: .leading, spacing: 8) {
                Text(Self.dayTitle(day)).font(RootsFont.bodyStrong)
                    .foregroundStyle(calendar.isDateInToday(day) ? RootsColor.berry : RootsColor.ink)
                if mine.isEmpty {
                    Text("Off").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                } else {
                    ForEach(mine) { ShiftCard(shift: $0) }
                }
            }
        }
    }

    // MARK: Month

    @ViewBuilder
    private func month(_ shifts: [MyShift]) -> some View {
        let first = range.lowerBound
        let lead = (calendar.component(.weekday, from: first) + 5) % 7
        let count = calendar.range(of: .day, in: .month, for: first)!.count
        let names = ["M", "T", "W", "T", "F", "S", "S"]
        VStack(spacing: 8) {
            HStack(spacing: 0) {
                ForEach(0..<7, id: \.self) { index in
                    Text(names[index]).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted).frame(maxWidth: .infinity)
                }
            }
            .accessibilityHidden(true)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 0), count: 7), spacing: 6) {
                ForEach(0..<(lead + count), id: \.self) { cell in
                    if cell < lead {
                        Color.clear.frame(height: 48)
                    } else {
                        let day = calendar.date(byAdding: .day, value: cell - lead, to: first)!
                        let has = shifts.contains { calendar.isDate($0.startsAt, inSameDayAs: day) }
                        let isPicked = picked.map { calendar.isDate($0, inSameDayAs: day) } ?? false
                        Button { picked = day } label: {
                            VStack(spacing: 4) {
                                Text("\(cell - lead + 1)").font(RootsFont.body(16, bold: has)).monospacedDigit()
                                Circle().fill(has ? RootsColor.berry : Color.clear).frame(width: 6, height: 6)
                            }
                            .frame(maxWidth: .infinity, minHeight: 48)
                            .background(Circle().fill(isPicked ? RootsColor.peach : (calendar.isDateInToday(day) ? RootsColor.blush : Color.clear)).frame(width: 44, height: 44))
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(PressScale())
                        .foregroundStyle(RootsColor.ink)
                        .accessibilityLabel("\(Format.longDay(day))\(has ? ", working" : "")")
                    }
                }
            }
        }
        let planned = shifts.reduce(0) { $0 + $1.plannedMinutes }
        Text("\(Plural.count(shifts.count, "shift")) this month, \(ShiftView.hours(planned)) on the rota.")
            .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
        if let picked {
            let mine = shifts.filter { calendar.isDate($0.startsAt, inSameDayAs: picked) }
            Text(Self.dayTitle(picked)).font(RootsFont.bodyStrong)
            if mine.isEmpty {
                Text("Off").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
            } else {
                ForEach(mine) { ShiftCard(shift: $0) }
            }
        }
    }

    private func days(_ shifts: [MyShift]) -> [Date] {
        Array(Set(shifts.map { calendar.startOfDay(for: $0.startsAt) })).sorted()
    }

    /// "Today", "Tomorrow" or "Fri 26 Dec".
    static func dayTitle(_ day: Date) -> String {
        let calendar = Calendar.dublin
        if calendar.isDateInToday(day) { return "Today" }
        if calendar.isDateInTomorrow(day) { return "Tomorrow" }
        return Format.weekdayDay(day)
    }

    private func load() async {
        do {
            shifts = try await model.api.myShifts(from: range.lowerBound, to: range.upperBound)
            problem = nil
        } catch {
            if APIError.from(error).isSignedOut { model.staffSignedOut(); return }
            if !(error is CancellationError) { problem = APIError.message(for: error) }
        }
    }
}

/// One shift: hours, role, who's on with you. Opens the detail.
struct ShiftCard: View {
    let shift: MyShift

    var body: some View {
        NavigationLink(value: shift) {
            HStack(spacing: 12) {
                RoundedRectangle(cornerRadius: 3).fill(shift.isNow ? RootsColor.terracotta : RootsColor.berry).frame(width: 6)
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(Format.time(shift.startsAt)) to \(Format.time(shift.endsAt))").font(RootsFont.bodyStrong).monospacedDigit()
                    Text(line).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                }
                Spacer(minLength: 8)
                Image(systemName: "chevron.right").font(.system(size: 14, weight: .bold)).foregroundStyle(RootsColor.inkMuted)
                    .accessibilityHidden(true)
            }
            .foregroundStyle(RootsColor.ink)
            .padding(12)
            .frame(maxWidth: .infinity, minHeight: 60, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: RootsRadius.card).fill(RootsColor.surfaceRaised))
            .overlay(RoundedRectangle(cornerRadius: RootsRadius.card).strokeBorder(RootsColor.line, lineWidth: 2))
        }
        .buttonStyle(PressScale())
        .accessibilityElement(children: .combine)
    }

    private var line: String {
        let hours = ShiftView.hours(shift.plannedMinutes)
        if shift.isPast { return shift.workedMinutes.map { "\(hours) planned, \(ShiftView.hours($0)) clocked" } ?? "\(hours), not clocked" }
        let names = shift.crew.map(\.who)
        let with = names.isEmpty ? "on your own" : "with \(names.prefix(3).joined(separator: ", "))\(names.count > 3 ? " and \(names.count - 3) more" : "")"
        return "\(hours), \(with)"
    }
}

// MARK: - One shift

struct ShiftDetailView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openURL) private var openURL
    let shift: MyShift
    @State private var addingToCalendar = false
    @State private var added = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                PanelHeader(field: RootsColor.blush, title: MyShiftsView.dayTitle(shift.startsAt),
                            line: "\(Format.time(shift.startsAt)) to \(Format.time(shift.endsAt)), \(shift.role?.label.lowercased() ?? "team"). \(ShiftView.hours(shift.plannedMinutes)).",
                            back: "My shifts", pose: .waiter)
                VStack(alignment: .leading, spacing: 18) {
                    if let worked = shift.workedMinutes {
                        PanelStat(value: ShiftView.hours(worked), label: "Clocked", line: "Breaks not counted")
                    }
                    SectionTitle(shift.crew.isEmpty ? "On your own" : "On with you")
                    if shift.crew.isEmpty {
                        Text("Nobody else is on the rota for this shift.").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                    } else {
                        PanelCard(padding: 0) {
                            VStack(spacing: 0) {
                                ForEach(Array(shift.crew.enumerated()), id: \.element.id) { index, mate in
                                    PersonRow(name: mate.who,
                                              line: "\(mate.role?.label ?? "Team"), \(Format.time(mate.startsAt)) to \(Format.time(mate.endsAt))")
                                        .panelRow(divider: index > 0)
                                }
                            }
                        }
                    }
                    if !shift.isPast {
                        Button(added ? "Added to your calendar" : "Add to calendar") { addingToCalendar = true }
                            .buttonStyle(.rootsPrimary)
                            .disabled(added)
                        Button("Add to Google Calendar") {
                            if let url = googleLink { openURL(url) }
                        }
                        .buttonStyle(.rootsSecondary)
                        Text("Add to calendar uses the calendars on this iPhone, Google ones included. To get every shift as it’s added, use Add my shifts to my calendar on Shift.")
                            .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                    }
                }
                .foregroundStyle(RootsColor.ink)
                .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .rootsScreen()
        .background(alignment: .top) { RootsColor.blush.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
        .sheet(isPresented: $addingToCalendar) {
            EventEditor(title: title, start: shift.startsAt, end: shift.endsAt, location: "Roots") { saved in
                added = saved
                addingToCalendar = false
            }
            .ignoresSafeArea()
        }
    }

    private var title: String { "Roots: \(shift.role?.label.lowercased() ?? "team") shift" }

    /// The `action=TEMPLATE` link (src/lib/clock.ts `googleCalendarLink`).
    private var googleLink: URL? {
        let stamp = DateFormatter()
        stamp.locale = Locale(identifier: "en_US_POSIX")
        stamp.timeZone = TimeZone(identifier: "UTC")
        stamp.dateFormat = "yyyyMMdd'T'HHmmss'Z'"
        var parts = URLComponents(string: "https://calendar.google.com/calendar/render")!
        parts.queryItems = [
            URLQueryItem(name: "action", value: "TEMPLATE"),
            URLQueryItem(name: "text", value: title),
            URLQueryItem(name: "dates", value: "\(stamp.string(from: shift.startsAt))/\(stamp.string(from: shift.endsAt))"),
            URLQueryItem(name: "ctz", value: "Europe/Dublin"),
            URLQueryItem(name: "location", value: "Roots"),
        ]
        return parts.url
    }
}

/// The system "New Event" sheet. Since iOS 17 it needs no calendar permission: the person picks the
/// calendar (a Google account on the phone works) and saves.
struct EventEditor: UIViewControllerRepresentable {
    let title: String
    let start: Date
    let end: Date
    let location: String
    let onFinish: (Bool) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(onFinish: onFinish) }

    func makeUIViewController(context: Context) -> EKEventEditViewController {
        let store = EKEventStore()
        let event = EKEvent(eventStore: store)
        event.title = title
        event.startDate = start
        event.endDate = end
        event.location = location
        event.timeZone = Format.timeZone
        event.addAlarm(EKAlarm(relativeOffset: -3600))
        let controller = EKEventEditViewController()
        controller.eventStore = store
        controller.event = event
        controller.editViewDelegate = context.coordinator
        return controller
    }

    func updateUIViewController(_ controller: EKEventEditViewController, context: Context) {}

    final class Coordinator: NSObject, EKEventEditViewDelegate {
        let onFinish: (Bool) -> Void
        init(onFinish: @escaping (Bool) -> Void) { self.onFinish = onFinish }

        func eventEditViewController(_ controller: EKEventEditViewController, didCompleteWith action: EKEventEditViewAction) {
            onFinish(action == .saved)
        }
    }
}

// MARK: - Subscribe to every shift

/// CLK-RF-41: a private link Google Calendar or this iPhone keeps checking, so new shifts appear.
struct CalendarSubscribeSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openURL) private var openURL
    @Environment(\.dismiss) private var dismiss
    @State private var busy = false
    @State private var problem: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack {
                    Text("Add my shifts").font(RootsFont.display(30))
                    Spacer()
                    CircleIconButton(systemImage: "xmark", label: "Close") { dismiss() }
                }
                Text("Your calendar gets every shift on the rota, and new ones as a manager adds them. Only you see it: the link has your times, nobody else’s names.")
                    .font(RootsFont.regular)
                if let problem { Notice(text: problem, isError: true) }
                Button { Task { await open(\.google) } } label: {
                    BusyLabel(title: "Subscribe in Google Calendar", busyTitle: "Making your link…", busy: busy)
                }
                .buttonStyle(.rootsPrimary)
                .disabled(busy)
                Button("Subscribe on this iPhone") { Task { await open(\.webcal) } }
                    .buttonStyle(.rootsSecondary)
                    .disabled(busy)
                Text("Changes can take a few hours to show in Google Calendar. Each tap makes a new link and the old one stops working.")
                    .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
            }
            .foregroundStyle(RootsColor.ink)
            .padding(RootsSpace.margin)
        }
        .rootsScreen()
        .presentationDetents([.medium, .large])
    }

    private func open(_ link: KeyPath<CalendarLinks, URL>) async {
        busy = true
        defer { busy = false }
        do {
            let links = try await model.api.resetCalendarFeed()
            openURL(links[keyPath: link])
            dismiss()
        } catch {
            if APIError.from(error).isSignedOut { model.staffSignedOut(); return }
            problem = APIError.message(for: error)
        }
    }
}
