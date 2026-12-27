import SwiftUI

/// The Shift tab (it replaces More): clock in, breaks with their timer, clock out, today's shift and
/// who is on it, then what More had (who's on today, what I recorded, offers, sign out).
struct ShiftView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openURL) private var openURL
    @Environment(\.scenePhase) private var scenePhase
    let role: StaffRole
    @State private var shift: ShiftModel?
    @State private var showsShifts = false
    @State private var showsCalendar = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if let shift {
                    header(shift)
                    VStack(alignment: .leading, spacing: 18) {
                        if let problem = shift.problem { Notice(text: problem, isError: true) }
                        clock(shift)
                        today(shift)
                        ClockLogSection(reload: shift.lastPunchKey)
                        PanelCard(padding: 0) {
                            VStack(spacing: 0) {
                                PanelLink(title: "My shifts", detail: "This week, this month and who’s on", systemImage: "calendar") {
                                    showsShifts = true
                                }
                                PanelLink(title: "Add my shifts to my calendar", detail: "Google Calendar or this iPhone",
                                          systemImage: "calendar.badge.plus", divider: true) {
                                    showsCalendar = true
                                }
                            }
                        }
                        TeamTodaySections(role: role)
                        Button("Sign out") { Task { await model.exitStaff() } }.buttonStyle(.rootsSecondary)
                    }
                    .foregroundStyle(RootsColor.ink)
                    .padding(.horizontal, RootsSpace.margin)
                }
                TabBarSpacer()
            }
        }
        .rootsScreen()
        .background(alignment: .top) { (shift.map { look($0).field } ?? RootsColor.lilac).frame(height: 320).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
        .refreshable { await shift?.load() }
        .task(id: scenePhase) {
            if shift == nil {
                let made = ShiftModel(api: model.api)
                made.onSignedOut = { model.staffSignedOut() }
                shift = made
            }
            if scenePhase == .active { await shift?.load() }
        }
        .navigationDestination(isPresented: $showsShifts) { MyShiftsView() }
        .sheet(isPresented: $showsCalendar) { CalendarSubscribeSheet() }
    }

    private struct Look {
        let field: Color
        let text: Color
        let mascot: Color
        let pose: MascotPose
        let title: String
    }

    private func look(_ shift: ShiftModel) -> Look {
        switch shift.state {
        case .off: Look(field: RootsColor.lilac, text: RootsColor.ink, mascot: RootsColor.berry, pose: .zen, title: "Off the clock")
        case .working: Look(field: RootsColor.peach, text: RootsColor.ink, mascot: RootsColor.berry, pose: .waiter, title: "You’re in")
        case .onBreak: Look(field: RootsColor.berry, text: RootsColor.onBerry, mascot: RootsColor.peach, pose: .zen, title: "On a break")
        }
    }

    private func header(_ shift: ShiftModel) -> some View {
        let look = look(shift)
        return PosterHeader(field: look.field, text: look.text, title: look.title, line: line(shift), pose: look.pose,
                            mascotColor: look.mascot, mascotHeight: 96, motion: shift.state == .onBreak ? .float : .none) {
            Wordmark(color: look.text, height: 30)
        }
        .animation(.easeOut(duration: 0.25), value: shift.state)
    }

    /// "Today 2pm to 10pm, barista." or "No shift today."
    private func line(_ shift: ShiftModel) -> String {
        guard let today = shift.status?.shift else { return "No shift on the rota today." }
        let day = Calendar.dublin.isDateInToday(today.startsAt) ? "Today" : Format.day(today.startsAt)
        return "\(day) \(Format.time(today.startsAt)) to \(Format.time(today.endsAt)), \(today.role?.label.lowercased() ?? "team")."
    }

    // MARK: The clock

    @ViewBuilder
    private func clock(_ shift: ShiftModel) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            switch shift.state {
            case .onBreak: breakTimer(shift)
            case .working: workingLine(shift)
            case .off:
                Text(shift.status?.lastPunch?.kind == .clockOut
                     ? "Last clocked out \(Format.day(shift.status!.lastPunch!.at).lowercased()) at \(Format.time(shift.status!.lastPunch!.at))."
                     : "Tap Clock in when you start. Every tap records where you are.")
                    .font(RootsFont.regular)
                if shift.status?.canClockIn == false {
                    Notice(text: "You’re not on the rota today, so there’s nothing to clock in to. Ask a manager to add your shift.",
                           systemImage: "calendar.badge.exclamationmark")
                }
            }
            if shift.state == .working, (shift.status?.workedMinutes ?? 0) >= 255, (shift.status?.breakTakenMinutes ?? 0) < 15 {
                Notice(text: "You’re due a break. After 4½ hours it’s at least 15 minutes.", systemImage: "cup.and.saucer")
            }
            ForEach(Array(shift.actions.enumerated()), id: \.element) { index, kind in
                Button { Task { await shift.punch(kind) } } label: {
                    BusyLabel(title: kind.title, busyTitle: kind == .clockIn || kind == .clockOut ? "Checking where you are…" : "Saving…",
                              busy: shift.busy == kind)
                }
                .buttonStyle(index == 0 ? AnyButtonStyle(.rootsPrimary) : AnyButtonStyle(.rootsSecondary))
                .disabled(shift.busy != nil)
                .accessibilityHint(kind == .clockIn ? "Records the time and checks you’re at the shop." : "")
            }
            if let notice = shift.notice {
                Text(notice).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                    .accessibilityAddTraits(.updatesFrequently)
            }
            if !shift.queued.isEmpty {
                Notice(text: "\(Plural.count(shift.queued.count, "tap")) waiting for signal. They go with the time you tapped.",
                       systemImage: "wifi.slash")
            }
            if shift.locationDenied {
                Text("Location is off for Roots. Every tap needs it, so turn it on to clock in.")
                    .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                Button("Open Settings") {
                    if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
                }
                .buttonStyle(.rootsSecondary)
            }
        }
    }

    private func workingLine(_ shift: ShiftModel) -> some View {
        TimelineView(.periodic(from: .now, by: 30)) { context in
            let since = shift.status?.clockedInAt
            let worked = since.map { max(0, Int(context.date.timeIntervalSince($0) / 60) - (shift.status?.breakTakenMinutes ?? 0)) } ?? 0
            VStack(alignment: .leading, spacing: 4) {
                Text(Self.hours(worked)).font(RootsFont.display(48)).monospacedDigit()
                Text(since.map { "In since \(Format.time($0))\(breakLine(shift))" } ?? "In")
                    .font(RootsFont.regular)
            }
            .accessibilityElement(children: .combine)
        }
    }

    private func breakLine(_ shift: ShiftModel) -> String {
        let taken = shift.status?.breakTakenMinutes ?? 0
        return taken > 0 ? ". \(taken) min of break so far." : "."
    }

    /// The countdown: it starts by itself and also runs on the Lock Screen (BreakTimer).
    @ViewBuilder
    private func breakTimer(_ shift: ShiftModel) -> some View {
        if let started = shift.breakStartedAt, let ends = shift.breakEndsAt {
            VStack(alignment: .leading, spacing: 12) {
                TimelineView(.periodic(from: .now, by: 1)) { context in
                    let over = context.date >= ends
                    VStack(alignment: .leading, spacing: 4) {
                        if over {
                            Text("Break’s over").font(RootsFont.display(40))
                            Text("\(Self.hours(Int(context.date.timeIntervalSince(ends) / 60))) over. Tap End break when you’re back.")
                                .font(RootsFont.regular)
                        } else {
                            Text(timerInterval: started...ends, countsDown: true)
                                .font(RootsFont.displayFixed(72)).monospacedDigit()
                                .accessibilityLabel("Break time left")
                            Text("\(shift.breakMinutes) minute break. Back at \(Format.time(ends)).").font(RootsFont.regular)
                        }
                    }
                }
                ProgressView(timerInterval: started...ends, countsDown: true) { EmptyView() } currentValueLabel: { EmptyView() }
                    .tint(RootsColor.berry)
                    .scaleEffect(x: 1, y: 2, anchor: .center)
                    .accessibilityHidden(true)
                HStack(spacing: 8) {
                    RootsChip(title: "15 min", isOn: shift.breakMinutes == 15) { Task { await shift.switchBreak(to: 15) } }
                    RootsChip(title: "30 min", isOn: shift.breakMinutes == 30) { Task { await shift.switchBreak(to: 30) } }
                }
                Text("The timer keeps going on your Lock Screen. We’ll remind you 2 minutes before the end.")
                    .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
            }
        }
    }

    // MARK: Today's shift and who's on it

    @ViewBuilder
    private func today(_ shift: ShiftModel) -> some View {
        if let today = shift.status?.shift {
            VStack(alignment: .leading, spacing: 12) {
                SectionTitle(today.crew.isEmpty ? "On your own today" : "On with you")
                if today.crew.isEmpty {
                    Text("Nobody else is on the rota for your shift.").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                } else {
                    PanelCard(padding: 0) {
                        VStack(spacing: 0) {
                            ForEach(Array(today.crew.enumerated()), id: \.element.id) { index, mate in
                                PersonRow(name: mate.who,
                                          line: "\(mate.role?.label ?? "Team"), \(Format.time(mate.startsAt)) to \(Format.time(mate.endsAt))")
                                    .panelRow(divider: index > 0)
                            }
                        }
                    }
                }
            }
        }
    }

    /// "1 h 20 min", "45 min".
    static func hours(_ minutes: Int) -> String {
        let h = minutes / 60
        let m = minutes % 60
        if h == 0 { return "\(m) min" }
        return m == 0 ? "\(h) h" : "\(h) h \(m) min"
    }
}

/// Lets the first button be primary and the others secondary in one ForEach.
struct AnyButtonStyle: ButtonStyle {
    private let make: (Configuration) -> AnyView
    init<S: ButtonStyle>(_ style: S) { make = { AnyView(style.makeBody(configuration: $0)) } }
    func makeBody(configuration: Configuration) -> some View { make(configuration) }
}

extension Calendar {
    /// Gregorian in Europe/Dublin: the café's days.
    static var dublin: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = Format.timeZone
        calendar.locale = Format.locale
        calendar.firstWeekday = 2
        return calendar
    }
}

// MARK: - What More had

/// Who's on today, what I recorded and today's offers (BalcaoMais), now under the clock.
struct TeamTodaySections: View {
    @Environment(AppModel.self) private var model
    let role: StaffRole
    @State private var today: StaffToday?
    @State private var error: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            if let error { Notice(text: error, isError: true) }
            section("On shift today") {
                if let shifts = today?.onShift, !shifts.isEmpty {
                    ForEach(shifts, id: \.self) { shift in
                        RootsRow(title: shift.who,
                                 detail: "\(shift.role?.label ?? "Team"), \(shift.startsAt > .now ? "from \(Format.time(shift.startsAt)) " : "")until \(Format.time(shift.endsAt))")
                    }
                } else {
                    Text("Nobody is on the rota for today. A manager adds shifts in the panel.").font(RootsFont.small)
                        .foregroundStyle(RootsColor.inkMuted)
                }
            }
            section("You recorded today") {
                if let recorded = today?.recorded, !recorded.isEmpty {
                    ForEach(recorded) { item in
                        RootsRow(title: item.what, detail: "\(item.detail), \(Format.time(item.at))") {
                            Text(item.delta > 0 ? "+\(item.delta)" : "−\(abs(item.delta))")
                                .font(RootsFont.bodyStrong).monospacedDigit()
                        }
                    }
                } else {
                    Text("Nothing yet today. Stamps and stock you record show up here.").font(RootsFont.small)
                        .foregroundStyle(RootsColor.inkMuted)
                }
            }
            section("Offers today") {
                if let offers = today?.offers, !offers.isEmpty {
                    ForEach(offers) { offer in RootsRow(title: offer.title, detail: offer.message) }
                } else {
                    Text("No offers running today.").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                }
            }
        }
        .task { await load() }
    }

    private func section<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionTitle(title).padding(.bottom, 4)
            content()
        }
    }

    private func load() async {
        do {
            today = try await model.api.staffToday()
            error = nil
        } catch let failure as APIError where failure.isSignedOut {
            model.staffSignedOut()
        } catch {
            self.error = APIError.message(for: error)
        }
    }
}
