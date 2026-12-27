import SwiftUI

/// StaffSignIn (BtWrong): the team's sign in, on terracotta.
struct StaffSignInView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var email = ""
    @State private var password = ""
    @State private var errors: [String: String] = [:]
    @State private var problem: String?
    @State private var busy = false

    @State private var locked = false
    @State private var askManager = false

    var body: some View {
        // StaffSignIn (BtWrong): ink poster, peach mascot.
        AuthScreen(field: RootsColor.ink, ink: RootsColor.surface, mascot: RootsColor.peach, back: { dismiss() }) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Hi, team").font(RootsFont.section).accessibilityAddTraits(.isHeader)
                Text("Sign in to add stamps and look after the shop.").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
            }
            if let problem { Notice(text: problem) }
            RootsField(label: "Work email", text: $email, error: errors["email"], content: .username,
                       keyboard: .emailAddress, capitalization: .never, placeholder: "you@roots.ie")
            RootsField(label: "Password", text: $password, error: errors["password"], secure: true, content: .password,
                       submitLabel: .go, placeholder: "Your password") { Task { await signIn() } }
            Button { Task { await signIn() } } label: {
                BusyLabel(title: "Sign in", busyTitle: "Signing in…", busy: busy)
            }
            .buttonStyle(.rootsPrimary)
            .disabled(busy || locked)
            // The team has no email reset (H8): a manager sends a new invite.
            LinkPair(leading: "Forgot password?", trailing: "I’m a customer",
                     onLeading: { askManager.toggle() }, onTrailing: { dismiss() })
            if askManager {
                Notice(text: "Ask a manager to send you a new invite. It sets a new password.")
            }
            Text("Everything you record is saved with your name and the time.")
                .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                .fixedSize(horizontal: false, vertical: true)
        }
        .onChange(of: email) { _, _ in locked = false }
    }

    private func signIn() async {
        var found: [String: String] = [:]
        if !Validation.looksLikeEmail(email) { found["email"] = "Enter your work email." }
        if password.isEmpty { found["password"] = "Enter your password." }
        errors = found
        problem = nil
        guard found.isEmpty else { return }
        busy = true
        defer { busy = false }
        do {
            let role = try await model.api.signInStaff(email: email.trimmingCharacters(in: .whitespaces), password: password)
            model.enterStaff(role: role ?? .barista)
        } catch {
            problem = APIError.message(for: error)
            // Access turned off (403) or too many tries (429): the button waits, as in BtWrong.
            if case let .rejected(_, status, _, _) = APIError.from(error), status == 403 || status == 429 { locked = true }
        }
    }
}

enum StaffTab: String, CaseIterable {
    case scan, tasks, stock, panel, shift, more

    /// Everyone keeps the counter. Managers and owners get the panel. The time clock (Shift) is for
    /// the people on the rota, managers and baristas; owners get More instead.
    static func tabs(for role: StaffRole) -> [StaffTab] {
        switch role {
        case .owner: [.scan, .tasks, .stock, .panel, .more]
        case .manager: [.scan, .tasks, .stock, .panel, .shift]
        case .barista: [.scan, .tasks, .stock, .shift]
        }
    }

    var title: String { rawValue.capitalizedFirst }
    var systemImage: String {
        switch self {
        case .scan: "qrcode.viewfinder"
        case .tasks: "checklist"
        case .stock: "shippingbox"
        case .panel: "square.grid.2x2"
        case .shift: "clock"
        case .more: "ellipsis"
        }
    }
}

/// Team mode of the same app (spec §1): Scan, Tasks, Stock and Shift (the time clock, which took
/// More's place), with the NavBalcao bar.
/// Owners and managers also get Panel, the management panel on the phone.
struct StaffPortalView: View {
    @Environment(AppModel.self) private var model
    let role: StaffRole
    @State private var tab: StaffTab = .scan
    @State private var counter: CounterModel?

    var body: some View {
        ZStack(alignment: .bottom) {
            Group {
                switch tab {
                case .scan:
                    if let counter { CounterFlow(counter: counter) }
                case .tasks: NavigationStack { TasksView() }
                case .stock: NavigationStack { StockView() }
                case .panel: PanelTab(role: role)
                case .shift: NavigationStack { ShiftView(role: role) }
                case .more: NavigationStack { MoreView(role: role) }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            if showsBar {
                StaffTabBar(selection: $tab, tabs: StaffTab.tabs(for: role)).padding(.horizontal, 16).padding(.bottom, 8)
            }
        }
        .onAppear {
            if counter == nil {
                let made = CounterModel(api: model.api, role: role)
                made.onSignedOut = { model.staffSignedOut() }
                counter = made
            }
            #if DEBUG
            // Simulator screenshots: ROOTS_DEBUG_TAB opens a team tab (see AppModel.restore).
            if let debugTab = ProcessInfo.processInfo.environment["ROOTS_DEBUG_TAB"].flatMap(StaffTab.init(rawValue:)) {
                if StaffTab.tabs(for: role).contains(debugTab) { tab = debugTab }
            }
            if let code = ProcessInfo.processInfo.environment["ROOTS_DEBUG_CODE"], let counter {
                Task { await counter.find(code) }
            }
            #endif
        }
    }

    /// The bar hides while a sale is open, so the bottom button is always reachable.
    private var showsBar: Bool {
        guard tab == .scan, let counter else { return true }
        if case .scan = counter.step { return true }
        return false
    }
}

struct StaffTabBar: View {
    @Binding var selection: StaffTab
    var tabs: [StaffTab] = StaffTab.allCases
    @Namespace private var pill

    var body: some View {
        HStack(spacing: 0) {
            ForEach(tabs, id: \.self) { item in
                let active = selection == item
                Button { selection = item } label: {
                    VStack(spacing: 3) {
                        Image(systemName: item.systemImage).font(.system(size: 19, weight: .semibold))
                        Text(item.title).font(RootsFont.nav)
                    }
                    .foregroundStyle(active ? RootsColor.ink : RootsColor.surface)
                    .frame(maxWidth: .infinity, minHeight: 52)
                    .background {
                        if active { Capsule().fill(RootsColor.peach).matchedGeometryEffect(id: "pill", in: pill) }
                    }
                    .contentShape(Capsule())
                }
                .buttonStyle(PressScale())
                .accessibilityAddTraits(active ? [.isSelected, .isButton] : .isButton)
            }
        }
        .padding(6)
        .frame(height: 64)
        .background(Capsule().fill(RootsColor.ink))
        .overlay(Capsule().strokeBorder(RootsColor.inkMuted, lineWidth: 1))
        .animation(.spring(response: 0.32, dampingFraction: 0.82), value: selection)
    }
}

// MARK: - Tasks (BalcaoTarefas)

struct TasksView: View {
    @Environment(AppModel.self) private var model
    @State private var tasks: [StaffTask] = []
    @State private var notes: [HandoverNote] = []
    @State private var loaded = false
    @State private var error: String?

    private var done: Int { tasks.filter(\.done).count }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                PosterHeader(field: RootsColor.blush, title: "Your shift", line: Format.dayMonth(.now), pose: .waiter,
                             mascotColor: RootsColor.berry, mascotHeight: 104) {
                    Wordmark(color: RootsColor.ink, height: 30)
                }
                VStack(alignment: .leading, spacing: 14) {
                    if tasks.isEmpty && loaded {
                        Text("Nothing on the list for you today. Ask the manager on shift if you’re free.").font(RootsFont.regular)
                    } else if !tasks.isEmpty {
                        Text("\(done) of \(tasks.count) done").font(RootsFont.body(18, bold: true))
                        ProgressTrack(fraction: tasks.isEmpty ? 0 : Double(done) / Double(tasks.count))
                            .padding(.top, 30)
                    }
                    if let error { Notice(text: error, isError: true) }
                    ForEach(tasks) { task in
                        Button { Task { await toggle(task) } } label: {
                            HStack(spacing: 14) {
                                TaskBox(done: task.done)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(task.title).font(RootsFont.bodyStrong)
                                    Text(subline(task)).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                                }
                                Spacer()
                            }
                            .foregroundStyle(RootsColor.ink)
                            .padding(.vertical, 12)
                            .overlay(alignment: .bottom) { Rectangle().fill(RootsColor.line).frame(height: 2) }
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(task.done ? .isSelected : [])
                    }
                    if !notes.isEmpty {
                        SectionTitle("Notes").padding(.top, 8)
                        ForEach(notes) { note in
                            VStack(alignment: .leading, spacing: 4) {
                                Text(note.title).font(RootsFont.bodyStrong)
                                if !note.detail.isEmpty { Text(note.detail).font(RootsFont.regular) }
                                Text("From \(note.from), \(Format.day(note.at))").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                            }
                            .padding(16)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(RoundedRectangle(cornerRadius: RootsRadius.card).fill(RootsColor.blush))
                        }
                    }
                }
                .foregroundStyle(RootsColor.ink)
                .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .background(RootsColor.surface)
        .background(alignment: .top) { RootsColor.blush.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
        .refreshable { await load() }
        .task { await load() }
    }

    private func subline(_ task: StaffTask) -> String {
        if !task.detail.isEmpty { return task.detail }
        switch task.repeatKind {
        case "opening": return "At opening"
        case "closing": return "Before closing"
        case "weekly": return "Every week"
        default: return "Today"
        }
    }

    private func load() async {
        do {
            let response = try await model.api.staffTasks()
            tasks = response.tasks
            notes = response.notes
            error = nil
        } catch let failure as APIError where failure.isSignedOut {
            model.staffSignedOut()
        } catch {
            self.error = APIError.message(for: error)
        }
        loaded = true
    }

    /// Ticks at once and goes back if the save fails.
    private func toggle(_ task: StaffTask) async {
        let next = !task.done
        error = nil
        tasks = tasks.map { $0.id == task.id ? $0.with(done: next) : $0 }
        do {
            try await model.api.setTask(id: task.id, done: next)
        } catch {
            tasks = tasks.map { $0.id == task.id ? $0.with(done: task.done) : $0 }
            let failure = APIError.from(error)
            self.error = failure.isRejection ? failure.errorDescription : Copy.noAnswer
        }
    }
}

/// The progress bar the mascot walks along (03-animacoes "Tarefas do turno").
struct ProgressTrack: View {
    let fraction: Double

    var body: some View {
        GeometryReader { proxy in
            let x = proxy.size.width * fraction
            ZStack(alignment: .leading) {
                Capsule().fill(RootsColor.line).frame(height: 12)
                Capsule().fill(RootsColor.terracotta).frame(width: max(12, x), height: 12)
                Mascot(pose: .walk, color: RootsColor.berry, height: 46)
                    .offset(x: min(max(0, x - 26), proxy.size.width - 52), y: -30)
            }
            .animation(.timingCurve(0.2, 1.2, 0.4, 1, duration: 0.5), value: fraction)
        }
        .frame(height: 12)
        .accessibilityElement()
        .accessibilityLabel("Shift progress")
        .accessibilityValue("\(Int(fraction * 100)) percent")
    }
}

/// Square check box of BalcaoTarefas: 28 pt, radius 6, ink line; ink with a surface tick when done.
struct TaskBox: View {
    let done: Bool

    var body: some View {
        RoundedRectangle(cornerRadius: 6)
            .fill(done ? RootsColor.ink : RootsColor.surfaceRaised)
            .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(RootsColor.ink, lineWidth: 2))
            .overlay {
                if done { Image(systemName: "checkmark").font(.system(size: 14, weight: .heavy)).foregroundStyle(RootsColor.surface) }
            }
            .frame(width: 28, height: 28)
            .accessibilityHidden(true)
    }
}

// MARK: - Stock (BalcaoEstoque, BalcaoEntrega)

struct StockView: View {
    @Environment(AppModel.self) private var model
    @State private var items: [StockItem] = []
    @State private var counts: [String: Int] = [:]
    @State private var reason = "waste"
    @State private var state: SaveState = .idle
    @State private var error: String?
    @State private var showDelivery = false

    private static let reasons = [
        ("waste", "Waste or spoiled"), ("unrecorded", "Used but not recorded"), ("delivery", "Delivery not logged yet"),
    ]

    enum SaveState { case idle, saving, saved }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                PosterHeader(field: RootsColor.peach, title: "Stock count", line: "Count what’s on the shelf right now.",
                             pose: .walk, mascotColor: RootsColor.berry, mascotHeight: 96) {
                    Wordmark(color: RootsColor.ink, height: 30)
                }
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(items) { item in
                        StockStepper(item: item, value: counts[item.id] ?? max(0, item.level),
                                     line: Stock.against("Expected", max(0, item.level), item.unit, counts[item.id] ?? max(0, item.level))) {
                            counts[item.id] = $0
                            state = .idle
                        }
                    }
                }
                .padding(.horizontal, RootsSpace.margin)
                VStack(alignment: .leading, spacing: 12) {
                    Text("Why the difference").font(RootsFont.bodyStrong)
                    // A select in the handoff: a field that opens the three reasons.
                    Menu {
                        Picker("Why the difference", selection: $reason) {
                            ForEach(Self.reasons, id: \.0) { Text($0.1).tag($0.0) }
                        }
                    } label: {
                        HStack {
                            Text(Self.reasons.first { $0.0 == reason }?.1 ?? "").font(RootsFont.regular)
                            Spacer()
                            Image(systemName: "chevron.down").font(.system(size: 14, weight: .bold))
                        }
                        .foregroundStyle(RootsColor.ink)
                        .padding(.horizontal, 16)
                        .frame(minHeight: 52)
                        .background(RoundedRectangle(cornerRadius: RootsRadius.field).fill(RootsColor.surfaceRaised))
                        .overlay(RoundedRectangle(cornerRadius: RootsRadius.field).strokeBorder(RootsColor.fieldBorder, lineWidth: 2))
                    }
                    .accessibilityLabel("Why the difference")
                    .accessibilityValue(Self.reasons.first { $0.0 == reason }?.1 ?? "")
                    if let error { Notice(text: error, isError: true) }
                    Button { Task { await save() } } label: {
                        Text(state == .saved ? "Count saved" : state == .saving ? "Saving…" : "Save count")
                    }
                    .buttonStyle(.rootsPrimary)
                    .disabled(state != .idle || changed.isEmpty)
                    Button("Log a delivery") { showDelivery = true }.buttonStyle(.rootsSecondary)
                }
                .foregroundStyle(RootsColor.ink)
                .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .background(RootsColor.surface)
        .background(alignment: .top) { RootsColor.peach.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
        .navigationDestination(isPresented: $showDelivery) { DeliveryView(items: items) { Task { await load() } } }
        .refreshable { await load() }
        .task { await load() }
    }

    /// Only the items whose count differs: a count is a movement, never an overwrite.
    private var changed: [String: Int] {
        counts.filter { id, value in items.first { $0.id == id }.map { max(0, $0.level) != value } ?? false }
    }

    private func load() async {
        do {
            items = try await model.api.stock()
            counts = [:]
            state = .idle
        } catch let failure as APIError where failure.isSignedOut {
            model.staffSignedOut()
        } catch {
            self.error = APIError.message(for: error)
        }
    }

    private func save() async {
        state = .saving
        error = nil
        do {
            try await model.api.countStock(changed, reason: reason)
            state = .saved
            items = (try? await model.api.stock()) ?? items
            counts = [:]
        } catch {
            state = .idle
            let failure = APIError.from(error)
            self.error = failure.isRejection ? failure.errorDescription : Copy.noAnswer
        }
    }
}

enum Stock {
    /// "Expected 6 punnets, 1 short" or "Ordered 7 punnets, 1 over".
    static func against(_ prefix: String, _ expected: Int, _ unit: String, _ value: Int) -> String {
        let diff = value - expected
        return "\(prefix) \(expected) \(unit)" + (diff == 0 ? "" : ", \(abs(diff)) \(diff > 0 ? "over" : "short")")
    }
}

struct StockStepper: View {
    let item: StockItem
    let value: Int
    let line: String
    let onChange: (Int) -> Void

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(item.name).font(RootsFont.bodyStrong)
                Text(line).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
            }
            Spacer(minLength: 8)
            CircleIconButton(systemImage: "minus", label: "Less \(item.name)") { onChange(max(0, value - 1)) }
            Text("\(value)").font(RootsFont.body(22, bold: true)).monospacedDigit().frame(minWidth: 36)
                .accessibilityLabel("\(value) \(item.unit)")
            CircleIconButton(systemImage: "plus", label: "More \(item.name)") { onChange(min(9999, value + 1)) }
        }
        .foregroundStyle(RootsColor.ink)
        .padding(.vertical, 12)
        .overlay(alignment: .bottom) { Rectangle().fill(RootsColor.line).frame(height: 2) }
    }
}

struct DeliveryView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let items: [StockItem]
    let onSaved: () -> Void
    @State private var received: [String: Int] = [:]
    @State private var note: String?
    @State private var state: StockView.SaveState = .idle
    @State private var error: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                PosterHeader(field: RootsColor.peach, title: "Log a delivery", line: "Check the boxes against the order.",
                             pose: .run, mascotColor: RootsColor.berry, mascotHeight: 96) {
                    BackLabel(text: "Stock") { dismiss() }
                }
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(items) { item in
                        let value = received[item.id] ?? item.onOrder
                        StockStepper(item: item, value: value,
                                     line: item.onOrder > 0 ? Stock.against("Ordered", item.onOrder, item.unit, value) : "Not on this order") {
                            received[item.id] = $0
                            state = .idle
                        }
                    }
                }
                .padding(.horizontal, RootsSpace.margin)
                VStack(alignment: .leading, spacing: 12) {
                    Text("If something is missing").font(RootsFont.bodyStrong)
                    FlowLayout(spacing: 8) {
                        RootsChip(title: "Tell the supplier", isOn: note == "supplier") { note = note == "supplier" ? nil : "supplier" }
                        RootsChip(title: "Coming in the next delivery", isOn: note == "next") { note = note == "next" ? nil : "next" }
                        RootsChip(title: "We ordered too many", isOn: note == "extra") { note = note == "extra" ? nil : "extra" }
                    }
                    if let error { Notice(text: error, isError: true) }
                    Button(state == .saved ? "Added to stock" : state == .saving ? "Adding…" : "Add to stock") {
                        Task { await save() }
                    }
                    .buttonStyle(.rootsPrimary)
                    .disabled(state != .idle || quantities.isEmpty)
                }
                .foregroundStyle(RootsColor.ink)
                .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .background(RootsColor.surface)
        .background(alignment: .top) { RootsColor.peach.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
    }

    private var quantities: [String: Int] {
        var all: [String: Int] = [:]
        for item in items {
            let value = received[item.id] ?? item.onOrder
            if value > 0 { all[item.id] = value }
        }
        return all
    }

    private func save() async {
        state = .saving
        error = nil
        do {
            try await model.api.receiveDelivery(quantities, note: note)
            state = .saved
            onSaved()
        } catch {
            state = .idle
            let failure = APIError.from(error)
            self.error = failure.isRejection ? failure.errorDescription : Copy.noAnswer
        }
    }
}

// MARK: - More (BalcaoMais), for owners: who's on, what I recorded, offers. No time clock.

struct MoreView: View {
    @Environment(AppModel.self) private var model
    let role: StaffRole

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                PosterHeader(field: RootsColor.berry, text: RootsColor.onBerry, title: "More", line: "\(role.label) at Roots",
                             pose: .zen, mascotColor: RootsColor.peach, mascotHeight: 96, motion: .float) {
                    Wordmark(color: RootsColor.onBerry, height: 30)
                }
                VStack(alignment: .leading, spacing: 18) {
                    TeamTodaySections(role: role)
                    Button("Sign out") { Task { await model.exitStaff() } }.buttonStyle(.rootsSecondary)
                }
                .foregroundStyle(RootsColor.ink)
                .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .rootsScreen()
        .toolbar(.hidden, for: .navigationBar)
    }
}
