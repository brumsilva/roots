import SwiftUI

// The sections of the Panel tab. Each one reads the same route as the web panel page with the
// same name, and changes only what that page lets a manager change.

// MARK: - Customers (PainelClientes)

struct PanelCustomersView: View {
    @Environment(AppModel.self) private var model
    let open: (String) -> Void

    @State private var filter: CustomerFilter = .all
    @State private var search = ""
    @State private var customers: [PanelCustomer]?
    @State private var problem: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                PanelHeader(field: RootsColor.peach, title: "Customers", line: "Find a card, check it, fix it.")
                VStack(alignment: .leading, spacing: 14) {
                    HStack(spacing: 10) {
                        Image(systemName: "magnifyingglass").foregroundStyle(RootsColor.inkMuted).accessibilityHidden(true)
                        TextField("", text: $search, prompt: Text("Name, email or phone").foregroundStyle(RootsColor.inkMuted))
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .submitLabel(.search)
                            .font(RootsFont.regular)
                            .accessibilityLabel("Search customers")
                    }
                    .foregroundStyle(RootsColor.ink)
                    .padding(.horizontal, 14)
                    .frame(minHeight: 48)
                    .background(RoundedRectangle(cornerRadius: RootsRadius.field).fill(RootsColor.surfaceRaised))
                    .overlay(RoundedRectangle(cornerRadius: RootsRadius.field).strokeBorder(RootsColor.fieldBorder, lineWidth: 2))

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(CustomerFilter.allCases, id: \.self) { item in
                                RootsChip(title: item.label, isOn: filter == item) { filter = item }
                            }
                        }
                        .padding(.horizontal, RootsSpace.margin)
                        .padding(.vertical, 2)
                    }
                    .padding(.horizontal, -RootsSpace.margin)

                    if let problem { Notice(text: problem, isError: true) }
                    if let customers {
                        if customers.isEmpty {
                            EmptyState(title: "Nobody here", message: search.isEmpty ? "No customers in this group yet." : "No customer matches that search.")
                        } else {
                            Text(Plural.count(customers.count, "customer")).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                            PanelCard(padding: 0) {
                                LazyVStack(spacing: 0) {
                                    ForEach(Array(customers.enumerated()), id: \.element.id) { index, customer in
                                        CustomerRow(customer: customer, divider: index > 0) { open(customer.id) }
                                    }
                                }
                            }
                        }
                    } else if problem == nil {
                        ProgressView().tint(RootsColor.berry).frame(maxWidth: .infinity, minHeight: 120)
                    }
                }
                .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .rootsScreen()
        .background(alignment: .top) { RootsColor.peach.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
        .scrollDismissesKeyboard(.interactively)
        .refreshable { await load() }
        // Typing waits 300 ms before asking, so the list doesn't flash on every letter.
        .task(id: "\(filter.rawValue)|\(search)") {
            if !search.isEmpty { try? await Task.sleep(for: .milliseconds(300)) }
            guard !Task.isCancelled else { return }
            await load()
        }
    }

    private func load() async {
        do {
            customers = try await model.api.panelCustomers(filter: filter, search: search)
            problem = nil
        } catch {
            if APIError.from(error).isSignedOut { model.staffSignedOut(); return }
            if !(error is CancellationError) { problem = APIError.message(for: error) }
        }
    }
}

private struct CustomerRow: View {
    let customer: PanelCustomer
    let divider: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(customer.fullName).font(RootsFont.bodyStrong)
                    Text(line).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                }
                Spacer(minLength: 8)
                VStack(alignment: .trailing, spacing: 2) {
                    ForEach(customer.programs.filter { $0.balance > 0 || $0.isRewardReady }.prefix(2)) { program in
                        Text(program.isRewardReady ? "\(program.name): ready" : "\(program.name) \(program.progress)/\(program.stampsRequired)")
                            .font(RootsFont.small).monospacedDigit()
                    }
                }
                Image(systemName: "chevron.right").font(.system(size: 14, weight: .bold)).foregroundStyle(RootsColor.inkMuted)
                    .accessibilityHidden(true)
            }
            .foregroundStyle(RootsColor.ink)
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .frame(minHeight: 64)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressScale())
        .overlay(alignment: .top) {
            if divider { Rectangle().fill(RootsColor.line).frame(height: 2).padding(.horizontal, 16) }
        }
    }

    private var line: String {
        let visits = Plural.count(customer.visits, "visit")
        guard let last = customer.lastVisit else { return visits }
        return "\(visits), last \(Format.day(last).lowercasedIfRelative)"
    }
}

private extension String {
    /// "Today" reads "today" in the middle of a line; dates stay as they are.
    var lowercasedIfRelative: String { self == "Today" || self == "Yesterday" ? lowercased() : self }
}

// MARK: - One customer (PainelCliente)

struct PanelCustomerView: View {
    @Environment(AppModel.self) private var model
    let id: String
    let role: StaffRole

    @State private var detail: PanelCustomerDetail?
    @State private var problem: String?
    @State private var fixing = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                PanelHeader(field: RootsColor.peach, title: detail?.fullName ?? "Customer", line: detail.map(contact),
                            back: "Customers", pose: .run)
                VStack(alignment: .leading, spacing: 20) {
                    if let problem { Notice(text: problem, isError: true) }
                    if let detail {
                        if role.canAdjust {
                            Button("Fix a balance") { fixing = true }.buttonStyle(.rootsSecondary)
                        }
                        ForEach(detail.member.programs) { program in
                            PanelCard {
                                VStack(alignment: .leading, spacing: 10) {
                                    HStack {
                                        Text(program.name).font(RootsFont.bodyStrong)
                                        Spacer()
                                        Text(program.isRewardReady ? "Reward ready" : "\(program.progress) of \(program.stampsRequired)")
                                            .font(RootsFont.small).monospacedDigit()
                                    }
                                    StampRow(filled: program.isRewardReady ? program.stampsRequired : program.progress,
                                             goal: program.stampsRequired, animate: false)
                                    Text(program.redeemed == 0 ? "None redeemed yet" : "\(program.redeemed) redeemed so far")
                                        .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                                }
                                .foregroundStyle(RootsColor.ink)
                            }
                            .accessibilityElement(children: .combine)
                        }
                        history(detail)
                        choices(detail)
                    } else if problem == nil {
                        ProgressView().tint(RootsColor.berry).frame(maxWidth: .infinity, minHeight: 160)
                    }
                }
                .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .rootsScreen()
        .background(alignment: .top) { RootsColor.peach.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
        .refreshable { await load() }
        .task { await load() }
        .sheet(isPresented: $fixing) {
            if let detail {
                FixBalanceSheet(code: detail.member.memberCode, name: detail.fullName, programs: detail.member.programs) {
                    Task { await load() }
                }
            }
        }
    }

    /// "marina@example.com, +353 85 123 4567. Member since March."
    private func contact(_ detail: PanelCustomerDetail) -> String {
        let reach = [detail.account?.email, detail.account?.phone].compactMap { $0 }.joined(separator: ", ")
        let since = "Member since \(Format.month(detail.member.createdAt))."
        return reach.isEmpty ? since : "\(reach). \(since)"
    }

    private func history(_ detail: PanelCustomerDetail) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle("History")
            if detail.history.isEmpty {
                Text("No stamps yet.").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
            } else {
                PanelCard(padding: 0) {
                    VStack(spacing: 0) {
                        ForEach(Array(detail.history.prefix(30).enumerated()), id: \.element.id) { index, event in
                            let program = detail.member.programs.first { $0.id == event.programId }
                            HStack(alignment: .top, spacing: 12) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("\(program?.name ?? event.programId.capitalizedFirst), \(Format.dayMonth(event.createdAt)), \(Format.time(event.createdAt))")
                                        .font(RootsFont.bodyStrong)
                                    Text(describe(event)).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                                }
                                Spacer(minLength: 8)
                                Text(event.stampsDelta > 0 ? "+\(event.stampsDelta)" : "−\(abs(event.stampsDelta))")
                                    .font(RootsFont.bodyStrong).monospacedDigit()
                            }
                            .foregroundStyle(RootsColor.ink)
                            .padding(.horizontal, 16).padding(.vertical, 12)
                            .overlay(alignment: .top) {
                                if index > 0 { Rectangle().fill(RootsColor.line).frame(height: 2).padding(.horizontal, 16) }
                            }
                            .accessibilityElement(children: .combine)
                        }
                    }
                }
            }
        }
    }

    private func describe(_ event: CustomerEvent) -> String {
        let who = event.staffName.map { " · \($0)" } ?? ""
        switch event.eventType {
        case .purchase: return "From the counter\(who)"
        case .redemption: return "Reward redeemed\(who)"
        case .adjustment: return "Fix: “\(event.note ?? "No reason")”\(who)"
        }
    }

    private func choices(_ detail: PanelCustomerDetail) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle("Choices and data")
            PanelCard(padding: 0) {
                VStack(spacing: 0) {
                    choice("News and offers", detail.member.marketingOptIn ? "Yes" : "No", divider: false)
                    choice("Reminder near the shop", detail.member.locationOptIn ? "Yes" : "No", divider: true)
                    choice("Wallet card", detail.wallet.map { $0.capitalizedFirst } ?? "None", divider: true)
                }
            }
            Text("Only the customer can change these, in the app. To delete an account, send them to You, Your data.")
                .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
        }
    }

    private func choice(_ title: String, _ value: String, divider: Bool) -> some View {
        HStack {
            Text(title).font(RootsFont.regular)
            Spacer()
            Text(value).font(RootsFont.bodyStrong)
        }
        .foregroundStyle(RootsColor.ink)
        .padding(.horizontal, 16)
        .frame(minHeight: 48)
        .overlay(alignment: .top) {
            if divider { Rectangle().fill(RootsColor.line).frame(height: 2).padding(.horizontal, 16) }
        }
        .accessibilityElement(children: .combine)
    }

    private func load() async {
        do {
            detail = try await model.api.panelCustomer(id: id)
            problem = nil
        } catch {
            if APIError.from(error).isSignedOut { model.staffSignedOut(); return }
            problem = APIError.message(for: error)
        }
    }
}

/// PtFix: change a balance with a reason. Same rules and key handling as the counter (WEB-05).
struct FixBalanceSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let code: String
    let name: String
    let programs: [ProgramBalance]
    let onSaved: () -> Void

    @State private var program = ""
    @State private var delta = 1
    @State private var note = ""
    @State private var busy = false
    @State private var failed: String?
    @State private var operation = PendingOperation()

    var body: some View {
        let selected = programs.first { $0.id == program } ?? programs.first
        let balance = max(0, selected?.balance ?? 0)
        let reason = note.trimmingCharacters(in: .whitespaces)
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack {
                    Text("Fix a balance").font(RootsFont.display(30))
                    Spacer()
                    CircleIconButton(systemImage: "xmark", label: "Close") { dismiss() }
                }
                Text("\(name). Goes into the history with your name.").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                Text("Which card").font(RootsFont.bodyStrong)
                FlowLayout(spacing: 8) {
                    ForEach(programs) { item in
                        RootsChip(title: item.name, isOn: item.id == selected?.id) { program = item.id }
                    }
                }
                HStack(spacing: 18) {
                    CircleIconButton(systemImage: "minus", label: "One stamp less") { delta = max(-20, delta - 1 == 0 ? -1 : delta - 1) }
                    Text(delta > 0 ? "+\(delta)" : "−\(abs(delta))").font(RootsFont.displayFixed(48)).monospacedDigit().frame(minWidth: 90)
                    CircleIconButton(systemImage: "plus", label: "One stamp more") { delta = min(20, delta + 1 == 0 ? 1 : delta + 1) }
                }
                .frame(maxWidth: .infinity)
                Text("From \(balance) to \(max(0, balance + delta))").font(RootsFont.regular).monospacedDigit().frame(maxWidth: .infinity)
                RootsField(label: "Reason", text: $note, hint: "e.g. Stamp missed on 4 Dec")
                if let failed { Notice(text: failed, isError: true) }
                Button {
                    Task { await save(program: selected?.id ?? program, reason: reason) }
                } label: {
                    BusyLabel(title: reason.count < 3 ? "Add a reason to save" : "Save the fix", busyTitle: "Saving…", busy: busy)
                }
                .buttonStyle(.rootsPrimary)
                .disabled(reason.count < 3 || busy)
            }
            .foregroundStyle(RootsColor.ink)
            .padding(RootsSpace.margin)
        }
        .rootsScreen()
        .presentationDetents([.large])
        .onAppear { if program.isEmpty { program = programs.first?.id ?? "coffee" } }
    }

    private func save(program: String, reason: String) async {
        busy = true
        failed = nil
        defer { busy = false }
        let signature = PendingOperation.signature("/api/staff/adjust", ["code": code, "program": program, "delta": "\(delta)", "note": reason])
        let key = operation.key(for: signature)
        do {
            _ = try await model.api.adjust(code: code, program: program, delta: delta, note: reason, idempotencyKey: key)
            operation.settle()
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            onSaved()
            dismiss()
        } catch {
            operation.finish(with: error)
            if APIError.from(error).isSignedOut { model.staffSignedOut(); return }
            failed = APIError.message(for: error)
        }
    }
}

// MARK: - Offers (PainelPromocoes)

struct PanelOffersView: View {
    @Environment(AppModel.self) private var model
    @State private var offers: [PanelOffer]?
    @State private var problem: String?

    var body: some View {
        PanelList(field: RootsColor.peach, title: "Offers", line: "Turn an offer on or off. New offers are made on the web.",
                  problem: problem, isLoading: offers == nil, isEmpty: offers?.isEmpty == true,
                  emptyTitle: "No offers yet", reload: load) {
            ForEach(Array((offers ?? []).enumerated()), id: \.element.id) { index, offer in
                Toggle(isOn: Binding(get: { offer.active }, set: { on in Task { await set(offer, on) } })) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(offer.title).font(RootsFont.bodyStrong).foregroundStyle(RootsColor.ink)
                        Text(offer.when).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                    }
                }
                .toggleStyle(RootsToggleStyle())
                .panelRow(divider: index > 0)
            }
        }
    }

    /// Optimistic, and back as it was if the server says no (like the toggles in You).
    private func set(_ offer: PanelOffer, _ on: Bool) async {
        replace(PanelOffer(copy: offer, active: on))
        do {
            try await model.api.setOffer(id: offer.id, active: on)
            problem = nil
        } catch {
            replace(offer)
            if APIError.from(error).isSignedOut { model.staffSignedOut(); return }
            problem = APIError.message(for: error)
        }
    }

    private func replace(_ offer: PanelOffer) {
        offers = offers?.map { $0.id == offer.id ? offer : $0 }
    }

    private func load() async {
        do {
            offers = try await model.api.panelOffers()
            problem = nil
        } catch {
            if APIError.from(error).isSignedOut { model.staffSignedOut(); return }
            problem = APIError.message(for: error)
        }
    }
}

// MARK: - Products (PainelProdutos)

struct PanelProductsView: View {
    @Environment(AppModel.self) private var model
    @State private var products: [PanelProduct]?
    @State private var problem: String?

    var body: some View {
        PanelList(field: RootsColor.blush, title: "Products", line: "Mark what’s sold out today. Prices and photos are on the web.",
                  problem: problem, isLoading: products == nil, isEmpty: products?.isEmpty == true,
                  emptyTitle: "No products yet", reload: load) {
            ForEach(Array((products ?? []).enumerated()), id: \.element.id) { index, product in
                HStack(spacing: 14) {
                    ProductPhoto(path: product.imageUrl, api: model.api)
                        .frame(width: 52, height: 52)
                        .clipShape(Circle())
                        .accessibilityHidden(true)
                    Toggle(isOn: Binding(get: { product.soldOut }, set: { out in Task { await set(product, soldOut: out) } })) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(product.name).font(RootsFont.bodyStrong).foregroundStyle(RootsColor.ink)
                            Text("\(Format.price(cents: product.priceCents))\(product.onMenu ? "" : ", not on the menu")\(product.soldOut ? ", sold out" : "")")
                                .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                        }
                    }
                    .toggleStyle(RootsToggleStyle())
                    .accessibilityLabel("\(product.name) sold out")
                }
                .panelRow(divider: index > 0)
            }
        }
    }

    private func set(_ product: PanelProduct, soldOut: Bool) async {
        replace(PanelProduct(copy: product, soldOut: soldOut))
        do {
            try await model.api.setProduct(id: product.id, soldOut: soldOut)
            problem = nil
        } catch {
            replace(product)
            if APIError.from(error).isSignedOut { model.staffSignedOut(); return }
            problem = APIError.message(for: error)
        }
    }

    private func replace(_ product: PanelProduct) {
        products = products?.map { $0.id == product.id ? product : $0 }
    }

    private func load() async {
        do {
            products = try await model.api.panelProducts()
            problem = nil
        } catch {
            if APIError.from(error).isSignedOut { model.staffSignedOut(); return }
            problem = APIError.message(for: error)
        }
    }
}

// MARK: - Stock (PainelEstoque)

struct PanelStockView: View {
    @Environment(AppModel.self) private var model
    @State private var items: [StockItem]?
    @State private var problem: String?

    var body: some View {
        PanelList(field: RootsColor.peach, title: "Stock", line: "What the last count says. Count at the counter, in Stock.",
                  problem: problem, isLoading: items == nil, isEmpty: items?.isEmpty == true,
                  emptyTitle: "Nothing to count yet", reload: load) {
            let sorted = (items ?? []).sorted { ($0.isLow ? 0 : 1, $0.name) < ($1.isLow ? 0 : 1, $1.name) }
            ForEach(Array(sorted.enumerated()), id: \.element.id) { index, item in
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(item.name).font(RootsFont.bodyStrong)
                        Text(line(item)).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                    }
                    Spacer(minLength: 8)
                    if item.isLow {
                        Text(item.level <= 0 ? "Out" : "Low").font(RootsFont.body(13, bold: true))
                            .padding(.horizontal, 10).frame(minHeight: 28)
                            .background(Capsule().fill(item.level <= 0 ? RootsColor.terracotta : RootsColor.blush))
                    }
                    Text("\(max(0, item.level))").font(RootsFont.body(20, bold: true)).monospacedDigit().frame(minWidth: 36, alignment: .trailing)
                }
                .foregroundStyle(RootsColor.ink)
                .panelRow(divider: index > 0)
                .accessibilityElement(children: .combine)
            }
        }
    }

    private func line(_ item: StockItem) -> String {
        let keep = "Keep at least \(item.minimum) \(item.unit)"
        return item.onOrder > 0 ? "\(keep), \(item.onOrder) on order" : keep
    }

    private func load() async {
        do {
            items = try await model.api.stock()
            problem = nil
        } catch {
            if APIError.from(error).isSignedOut { model.staffSignedOut(); return }
            problem = APIError.message(for: error)
        }
    }
}

// MARK: - Team (PainelEquipe)

struct PanelTeamView: View {
    @Environment(AppModel.self) private var model
    @State private var team: PanelTeam?
    @State private var whoIsIn: [WhoIsIn] = []
    @State private var problem: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                PanelHeader(field: RootsColor.lilac, title: "Team", line: "Who’s on today and who has access.", pose: .zen)
                VStack(alignment: .leading, spacing: 20) {
                    if let problem { Notice(text: problem, isError: true) }
                    if let team {
                        VStack(alignment: .leading, spacing: 12) {
                            SectionTitle("Who’s in now")
                            if whoIsIn.isEmpty {
                                Text("Nobody is clocked in.").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                            } else {
                                PanelCard(padding: 0) {
                                    VStack(spacing: 0) {
                                        ForEach(Array(whoIsIn.enumerated()), id: \.element.id) { index, person in
                                            HStack {
                                                PersonRow(name: person.who, line: clockLine(person), dimmed: person.state == .late)
                                                if person.geofence == .outside {
                                                    Text("Away").font(RootsFont.body(13, bold: true))
                                                        .padding(.horizontal, 10).frame(minHeight: 28)
                                                        .background(Capsule().fill(RootsColor.terracotta))
                                                        .accessibilityLabel("Clocked in away from the shop")
                                                }
                                            }
                                            .panelRow(divider: index > 0)
                                        }
                                    }
                                }
                            }
                        }
                        VStack(alignment: .leading, spacing: 12) {
                            SectionTitle("On shift today")
                            if team.shifts.isEmpty {
                                Text("Nobody is on the rota for today. Add shifts in Team on the web.")
                                    .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                            } else {
                                PanelCard(padding: 0) {
                                    VStack(spacing: 0) {
                                        ForEach(Array(team.shifts.enumerated()), id: \.offset) { index, shift in
                                            PersonRow(name: shift.who,
                                                      line: "\(shift.role?.label ?? "Team"), \(Format.time(shift.startsAt)) to \(Format.time(shift.endsAt))")
                                                .panelRow(divider: index > 0)
                                        }
                                    }
                                }
                            }
                        }
                        VStack(alignment: .leading, spacing: 12) {
                            SectionTitle("People")
                            PanelCard(padding: 0) {
                                VStack(spacing: 0) {
                                    ForEach(Array(team.members.enumerated()), id: \.element.id) { index, person in
                                        PersonRow(name: person.who, line: personLine(person), dimmed: !person.active)
                                            .panelRow(divider: index > 0)
                                    }
                                }
                            }
                        }
                        if !team.invites.isEmpty {
                            VStack(alignment: .leading, spacing: 12) {
                                SectionTitle("Invites waiting")
                                PanelCard(padding: 0) {
                                    VStack(spacing: 0) {
                                        ForEach(Array(team.invites.enumerated()), id: \.element.id) { index, invite in
                                            PersonRow(name: invite.email,
                                                      line: "\(invite.role?.label ?? "Team")\(invite.expiresAt.map { ", open until \(Format.dayMonth($0))" } ?? "")")
                                                .panelRow(divider: index > 0)
                                        }
                                    }
                                }
                            }
                        }
                        Text("Invite people, change roles and turn access off in Team on the web.")
                            .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                    } else if problem == nil {
                        ProgressView().tint(RootsColor.berry).frame(maxWidth: .infinity, minHeight: 160)
                    }
                }
                .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .rootsScreen()
        .background(alignment: .top) { RootsColor.lilac.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
        .refreshable { await load() }
        .task { await load() }
    }

    /// "Working since 7:02am, at the shop", "On a break since 11am", "Late: shift started 9am".
    private func clockLine(_ person: WhoIsIn) -> String {
        let since = person.since.map { Format.time($0) } ?? ""
        switch person.state {
        case .working:
            let place = person.geofence == .outside
                ? person.distanceM.map { ", \($0) m away" } ?? ", away"
                : person.geofence == .inside ? ", at the shop" : ""
            return "Working since \(since)\(place)"
        case .onBreak: return "On a break since \(since)"
        case .late: return "Late: shift started \(since)"
        case .off: return "Off"
        }
    }

    private func personLine(_ person: PanelTeam.Person) -> String {
        let role = person.role?.label ?? "Team"
        guard person.active else { return "\(role), access off" }
        guard let seen = person.lastSeenAt else { return role }
        return "\(role), last in \(Format.day(seen).lowercasedIfRelative)"
    }

    private func load() async {
        do {
            async let people = model.api.whoIsIn()
            team = try await model.api.panelTeam()
            whoIsIn = (try? await people) ?? []
            problem = nil
        } catch {
            if APIError.from(error).isSignedOut { model.staffSignedOut(); return }
            problem = APIError.message(for: error)
        }
    }
}

/// A person with initials in a blush circle (PainelEquipe, BalcaoMais).
struct PersonRow: View {
    let name: String
    let line: String
    var dimmed = false

    var body: some View {
        HStack(spacing: 12) {
            Text(initials).font(RootsFont.body(14, bold: true))
                .frame(width: 40, height: 40)
                .background(Circle().fill(dimmed ? RootsColor.line : RootsColor.blush))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(name).font(RootsFont.bodyStrong).lineLimit(1)
                Text(line).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
            }
            Spacer(minLength: 0)
        }
        .foregroundStyle(RootsColor.ink)
        .accessibilityElement(children: .combine)
    }

    private var initials: String {
        let parts = name.split(whereSeparator: { $0 == " " || $0 == "." || $0 == "@" }).prefix(2)
        return parts.compactMap(\.first).map { String($0).uppercased() }.joined()
    }
}

// MARK: - Activity (PainelAtividades)

struct PanelActivityView: View {
    @Environment(AppModel.self) private var model
    @State private var entries: [PanelLogEntry]?
    @State private var area: String?
    @State private var problem: String?

    var body: some View {
        PanelList(field: RootsColor.blush, title: "Activity", line: "Everything the team recorded, newest first.",
                  problem: problem, isLoading: entries == nil, isEmpty: entries?.isEmpty == true,
                  emptyTitle: "Nothing recorded yet", reload: load) {
            ForEach(Array((entries ?? []).enumerated()), id: \.element.id) { index, entry in
                VStack(alignment: .leading, spacing: 2) {
                    Text(entry.action.trimmingCharacters(in: .whitespaces)).font(RootsFont.bodyStrong)
                    if let detail = entry.detail, !detail.isEmpty {
                        Text(detail).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                    }
                    Text(["\(Format.day(entry.at)), \(Format.time(entry.at))", entry.who].compactMap { $0 }.joined(separator: " · "))
                        .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .foregroundStyle(RootsColor.ink)
                .panelRow(divider: index > 0)
                .accessibilityElement(children: .combine)
            }
        }
    }

    private func load() async {
        do {
            entries = try await model.api.panelLog(area: area)
            problem = nil
        } catch {
            if APIError.from(error).isSignedOut { model.staffSignedOut(); return }
            problem = APIError.message(for: error)
        }
    }
}

// MARK: - Layout shared by the list sections

/// Header, then one card of rows, with loading, empty and error states and pull to refresh.
struct PanelList<Rows: View>: View {
    let field: Color
    let title: String
    let line: String
    let problem: String?
    let isLoading: Bool
    let isEmpty: Bool
    let emptyTitle: String
    let reload: () async -> Void
    @ViewBuilder var rows: () -> Rows

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                PanelHeader(field: field, title: title, line: line)
                VStack(alignment: .leading, spacing: 16) {
                    if let problem { Notice(text: problem, isError: true) }
                    if isLoading && problem == nil {
                        ProgressView().tint(RootsColor.berry).frame(maxWidth: .infinity, minHeight: 160)
                    } else if isEmpty {
                        EmptyState(title: emptyTitle)
                    } else if !isLoading {
                        PanelCard(padding: 0) { VStack(spacing: 0) { rows() } }
                    }
                }
                .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .rootsScreen()
        .background(alignment: .top) { field.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
        .refreshable { await reload() }
        .task { await reload() }
    }
}

extension View {
    /// Padding and the 2 pt divider of a row inside a `PanelCard`.
    func panelRow(divider: Bool) -> some View {
        padding(.horizontal, 16)
            .padding(.vertical, 12)
            .frame(minHeight: 60)
            .overlay(alignment: .top) {
                if divider { Rectangle().fill(RootsColor.line).frame(height: 2).padding(.horizontal, 16) }
            }
    }
}
