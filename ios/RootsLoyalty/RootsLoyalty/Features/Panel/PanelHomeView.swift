import Charts
import SwiftUI

/// Where the Panel tab can go. The phone covers what a manager checks or flips on the move;
/// rules, campaigns and settings open the web panel (a form on a big screen, I13).
enum PanelRoute: Hashable {
    case customers
    case customer(String)
    case offers
    case products
    case stock
    case team
    case activity
}

/// The Panel tab for owners and managers: PainelGeral on a phone, then the sections of MenuPainel.
struct PanelTab: View {
    let role: StaffRole
    @State private var path: [PanelRoute] = []

    var body: some View {
        NavigationStack(path: $path) {
            PanelHomeView(role: role) { path.append($0) }
                .navigationDestination(for: PanelRoute.self) { route in
                    switch route {
                    case .customers: PanelCustomersView { path.append(.customer($0)) }
                    case let .customer(id): PanelCustomerView(id: id, role: role)
                    case .offers: PanelOffersView()
                    case .products: PanelProductsView()
                    case .stock: PanelStockView()
                    case .team: PanelTeamView()
                    case .activity: PanelActivityView()
                    }
                }
        }
        #if DEBUG
        // Simulator screenshots: ROOTS_DEBUG_PANEL opens a section ("customers", "customer:<id>"…).
        .onAppear {
            guard path.isEmpty, let raw = ProcessInfo.processInfo.environment["ROOTS_DEBUG_PANEL"] else { return }
            let routes: [String: PanelRoute] = ["customers": .customers, "offers": .offers, "products": .products,
                                                "stock": .stock, "team": .team, "activity": .activity]
            if raw.hasPrefix("customer:") { path = [.customers, .customer(String(raw.dropFirst(9)))] }
            else if let route = routes[raw] { path = [route] }
        }
        #endif
    }
}

// MARK: - Overview (PainelGeral)

struct PanelHomeView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openURL) private var openURL
    let role: StaffRole
    let open: (PanelRoute) -> Void

    @State private var data: PanelOverview?
    @State private var problem: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                PosterHeader(field: RootsColor.blush, title: greeting, line: data.map(hoursLine), pose: .dance,
                             mascotColor: RootsColor.berry, mascotHeight: 104, motion: .dance, titleSize: 36) {
                    Wordmark(color: RootsColor.ink, height: 30)
                }
                VStack(alignment: .leading, spacing: 24) {
                    if let problem { Notice(text: problem, isError: true) }
                    if let data {
                        if data.hasStamps { numbers(data) } else { firstDay }
                        if !data.needsYou.isEmpty { needs(data.needsYou) }
                    } else if problem == nil {
                        ProgressView().tint(RootsColor.berry).frame(maxWidth: .infinity, minHeight: 160)
                    }
                    sections
                }
                .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .rootsScreen()
        .background(alignment: .top) { RootsColor.blush.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
        .refreshable { await load() }
        .task { await load() }
    }

    private var greeting: String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = Format.timeZone
        let hour = calendar.component(.hour, from: .now)
        let part = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"
        guard let first = data?.staff?.firstName else { return part }
        // Two lines on a phone: "Good afternoon," fits the width, the name goes under it.
        return "\(part),\n\(first)"
    }

    /// "Tuesday 15 December. Open until 5pm." (the web panel's line).
    private func hoursLine(_ data: PanelOverview) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = Format.timeZone
        let parts = calendar.dateComponents([.hour, .minute], from: .now)
        let now = (parts.hour ?? 0) * 60 + (parts.minute ?? 0)
        func minutes(_ hhmm: String) -> Int {
            let bits = hhmm.split(separator: ":").compactMap { Int($0) }
            return (bits.first ?? 0) * 60 + (bits.dropFirst().first ?? 0)
        }
        let opens = minutes(data.location.opensAt)
        let closes = minutes(data.location.closesAt)
        let hours = now >= opens && now < closes
            ? "Open until \(Format.clock(data.location.closesAt) ?? data.location.closesAt)."
            : now < opens ? "Opens at \(Format.clock(data.location.opensAt) ?? data.location.opensAt)." : "Closed for today."
        return "\(Format.longDay(.now)). \(hours)"
    }

    @ViewBuilder
    private func numbers(_ data: PanelOverview) -> some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
            PanelStat(value: "\(data.cardsIssued)", label: "Cards issued", line: "\(data.newThisWeek) this week")
            PanelStat(value: "\(data.returningPct)%", label: "Customers who return", line: "2 purchases or more")
            PanelStat(value: "\(data.rewardsRedeemed)", label: "Rewards redeemed", line: "Since the start")
            if let cost = data.rewardCostCents {
                PanelStat(value: Format.price(cents: cost), label: "Cost of free coffees",
                          line: data.unitCostCents.map { "\(Format.price(cents: $0)) per regular coffee" } ?? "")
            } else {
                PanelStat(value: "–", label: "Cost of free coffees", line: "Set the cost on the web")
            }
        }
        StampsChart(days: data.stampsPerDay)
    }

    private var firstDay: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle("Your first day")
            PanelCard {
                VStack(alignment: .leading, spacing: 6) {
                    Text("No stamps yet").font(RootsFont.bodyStrong)
                    Text("The numbers start with the first sale at the counter.").font(RootsFont.small)
                        .foregroundStyle(RootsColor.inkMuted)
                }
            }
        }
    }

    private func needs(_ items: [NeedsYou]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle("Needs you")
            PanelCard(padding: 0) {
                VStack(spacing: 0) {
                    ForEach(Array(items.enumerated()), id: \.offset) { index, item in
                        let target: PanelRoute = switch item.kind {
                        case .stock: .stock
                        case .offers: .offers
                        case .tasks: .activity
                        case .clock: .team
                        }
                        Button { open(target) } label: {
                            HStack(spacing: 12) {
                                PanelIcon(systemImage: icon(item.kind), field: field(item.kind))
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(item.title).font(RootsFont.bodyStrong)
                                    Text(item.detail).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                                }
                                Spacer(minLength: 8)
                                Text(action(item.kind)).font(RootsFont.body(14, bold: true))
                                    .padding(.horizontal, 14).frame(minHeight: 36)
                                    .overlay(Capsule().strokeBorder(RootsColor.ink, lineWidth: 2))
                            }
                            .foregroundStyle(RootsColor.ink)
                            .padding(.horizontal, 14).padding(.vertical, 12)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(PressScale())
                        .overlay(alignment: .top) {
                            if index > 0 { Rectangle().fill(RootsColor.line).frame(height: 2).padding(.horizontal, 14) }
                        }
                    }
                }
            }
        }
    }

    private func icon(_ kind: NeedsYou.Kind) -> String {
        switch kind {
        case .stock: "shippingbox"
        case .offers: "tag"
        case .tasks: "list.bullet"
        case .clock: "clock"
        }
    }

    private func field(_ kind: NeedsYou.Kind) -> Color {
        switch kind {
        case .stock: RootsColor.terracotta
        case .offers: RootsColor.peach
        case .tasks: RootsColor.blush
        case .clock: RootsColor.lilac
        }
    }

    private func action(_ kind: NeedsYou.Kind) -> String {
        switch kind {
        case .stock: "Restock"
        case .offers: "Review"
        case .tasks: "View"
        case .clock: "Check"
        }
    }

    /// The MenuPainel sections. Settings is for owners only (04-regras-e-api.md, Papéis).
    private var sections: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle("Run the shop")
            PanelCard(padding: 0) {
                VStack(spacing: 0) {
                    PanelLink(title: "Customers", detail: "Search, cards and fixes", systemImage: "person") { open(.customers) }
                    PanelLink(title: "Offers", detail: "Turn offers on and off", systemImage: "tag", divider: true) { open(.offers) }
                    PanelLink(title: "Products", detail: "Sold out and on the menu", systemImage: "cup.and.saucer", divider: true) { open(.products) }
                    PanelLink(title: "Stock", detail: "Levels and what’s on order", systemImage: "shippingbox", divider: true) { open(.stock) }
                    PanelLink(title: "Team", detail: "Who’s on today and who has access", systemImage: "person.2", divider: true) { open(.team) }
                    PanelLink(title: "Activity", detail: "Everything recorded, newest first", systemImage: "list.bullet", divider: true) { open(.activity) }
                }
            }
            SectionTitle("On the web")
                .padding(.top, 8)
            Text("Rules, messages and settings are long forms. They open the panel in Safari.")
                .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
            PanelCard(padding: 0) {
                VStack(spacing: 0) {
                    PanelLink(title: "Loyalty", detail: "The three cards and their rewards", systemImage: "gift", external: true) { web("/staff/loyalty") }
                    PanelLink(title: "Notifications", detail: "Write and send to customers", systemImage: "bell", divider: true, external: true) { web("/staff/messages") }
                    if role == .owner {
                        PanelLink(title: "Settings", detail: "Shop, connections and limits", systemImage: "gearshape", divider: true, external: true) { web("/staff/settings") }
                    }
                }
            }
        }
    }

    private func web(_ path: String) {
        if let url = model.api.url(for: path) { openURL(url) }
    }

    private func load() async {
        do {
            data = try await model.api.panelOverview()
            problem = nil
        } catch {
            if APIError.from(error).isSignedOut { model.staffSignedOut(); return }
            problem = APIError.message(for: error)
        }
    }
}

// MARK: - Pieces shared by the panel screens

/// The panel card: raised surface, 2 pt line, radius 16 (`.card` in the web panel).
struct PanelCard<Content: View>: View {
    var padding: CGFloat = 16
    @ViewBuilder var content: () -> Content

    var body: some View {
        content()
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: RootsRadius.card).fill(RootsColor.surfaceRaised))
            .overlay(RoundedRectangle(cornerRadius: RootsRadius.card).strokeBorder(RootsColor.line, lineWidth: 2))
    }
}

/// A number card of PainelGeral: Titan value, bold label, muted line.
struct PanelStat: View {
    let value: String
    let label: String
    let line: String

    var body: some View {
        PanelCard {
            VStack(alignment: .leading, spacing: 4) {
                Text(value).font(RootsFont.display(32)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
                Text(label).font(RootsFont.bodyStrong).padding(.top, 6).fixedSize(horizontal: false, vertical: true)
                Text(line).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted).fixedSize(horizontal: false, vertical: true)
            }
            .foregroundStyle(RootsColor.ink)
            .frame(maxWidth: .infinity, minHeight: 116, alignment: .topLeading)
        }
        .accessibilityElement(children: .combine)
    }
}

struct PanelIcon: View {
    let systemImage: String
    let field: Color

    var body: some View {
        Image(systemName: systemImage)
            .font(.system(size: 15, weight: .semibold))
            .foregroundStyle(RootsColor.ink)
            .frame(width: 36, height: 36)
            .background(Circle().fill(field))
            .accessibilityHidden(true)
    }
}

/// A row that opens a section, or the web panel (`external`).
struct PanelLink: View {
    let title: String
    let detail: String
    let systemImage: String
    var divider = false
    var external = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 14) {
                Image(systemName: systemImage).font(.system(size: 18, weight: .semibold)).frame(width: 24)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(RootsFont.bodyStrong)
                    Text(detail).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                }
                Spacer(minLength: 8)
                Image(systemName: external ? "arrow.up.right" : "chevron.right")
                    .font(.system(size: 14, weight: .bold)).foregroundStyle(RootsColor.inkMuted)
                    .accessibilityHidden(true)
            }
            .foregroundStyle(RootsColor.ink)
            .padding(.horizontal, 16)
            .frame(minHeight: 64)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressScale())
        .overlay(alignment: .top) {
            if divider { Rectangle().fill(RootsColor.line).frame(height: 2).padding(.horizontal, 16) }
        }
        .accessibilityHint(external ? "Opens in Safari" : "")
    }
}

/// "Stamps per day": the last 14 days in berry bars, today's total on top (PainelGeral).
struct StampsChart: View {
    let days: [DayStamps]

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle("Stamps per day")
            PanelCard {
                VStack(alignment: .leading, spacing: 14) {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        let today = days.last?.stamps ?? 0
                        Text(Plural.count(today, "stamp")).font(RootsFont.body(20, bold: true)).monospacedDigit()
                        Text("today, so far").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                    }
                    Chart(days) { day in
                        BarMark(x: .value("Day", day.dayNumber), y: .value("Stamps", day.stamps), width: .ratio(0.62))
                            .foregroundStyle(RootsColor.berry)
                    }
                    .chartYAxis(.hidden)
                    .chartXAxis {
                        AxisMarks { _ in
                            AxisValueLabel().font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                        }
                    }
                    .frame(height: 180)
                    .accessibilityLabel("Stamps per day, last 14 days")
                    .accessibilityValue(days.map { "\($0.dayNumber): \($0.stamps)" }.joined(separator: ", "))
                }
            }
        }
    }
}

/// The inner header of a panel section: back to the panel, title and a line.
struct PanelHeader: View {
    let field: Color
    let title: String
    var line: String?
    var back = "Panel"
    var pose: MascotPose = .walk
    var mascot: Color = RootsColor.berry
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        PosterHeader(field: field, title: title, line: line, pose: pose, mascotColor: mascot, mascotHeight: 92) {
            BackLabel(text: back) { dismiss() }
        }
    }
}
