import SwiftUI

/// Avisos (StNotifEmpty): offers running now on top, then card events and the café's messages,
/// newest first.
struct NotificationsView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var events: [CustomerEvent]?
    @State private var messages: [CustomerMessage] = []
    @State private var openProfile = false

    private enum Item: Identifiable {
        case event(CustomerEvent)
        case message(CustomerMessage)

        var id: String {
            switch self {
            case .event(let event): "e-\(event.id)"
            case .message(let message): "m-\(message.id)"
            }
        }

        var at: Date {
            switch self {
            case .event(let event): event.createdAt
            case .message(let message): message.createdAt
            }
        }
    }

    private var feed: [Item] {
        ((events ?? []).map(Item.event) + messages.map(Item.message)).sorted { $0.at > $1.at }
    }

    var body: some View {
        let empty = model.promotions.isEmpty && messages.isEmpty && events?.isEmpty == true
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                PosterHeader(field: RootsColor.blush, title: "Notifications", pose: .run, mascotColor: RootsColor.berry,
                             mascotHeight: 110) {
                    BackLabel(text: "Home") { dismiss() }
                }
                Group {
                    if empty {
                        VStack(spacing: 12) {
                            Mascot(pose: .zen, color: RootsColor.berry, height: 130, motion: .float)
                            Text("All quiet").font(RootsFont.display(36)).foregroundStyle(RootsColor.ink)
                            Text("Stamps, rewards and offers will show up here.")
                                .font(RootsFont.regular).foregroundStyle(RootsColor.inkMuted)
                                .multilineTextAlignment(.center).frame(maxWidth: 260)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 24)
                    } else {
                        ForEach(model.promotions) { promotion in
                            VStack(alignment: .leading, spacing: 6) {
                                HStack(alignment: .firstTextBaseline) {
                                    Text(promotion.title.uppercased()).font(RootsFont.offer())
                                    Spacer()
                                    Text("now").font(RootsFont.small)
                                }
                                Text(promotion.message).font(RootsFont.regular)
                            }
                            .foregroundStyle(RootsColor.ink)
                            .padding(.horizontal, 20).padding(.vertical, 18)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(RoundedRectangle(cornerRadius: RootsRadius.sheet).fill(RootsColor.peach))
                            .accessibilityElement(children: .combine)
                        }
                        LazyVStack(spacing: 0) {
                            ForEach(feed) { item in row(item) }
                        }
                    }
                    VStack(alignment: .leading, spacing: 12) {
                        Text("You choose what reaches your phone.").font(RootsFont.regular)
                        Button("Choose notifications") { model.requestedTab = .you }
                            .buttonStyle(RootsButtonStyle(kind: .secondary, fullWidth: false))
                    }
                    .padding(16)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: RootsRadius.card).fill(RootsColor.surfaceRaised))
                    .overlay(RoundedRectangle(cornerRadius: RootsRadius.card).strokeBorder(RootsColor.line, lineWidth: 2))
                }
                .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .background(RootsColor.surface)
        .background(alignment: .top) { RootsColor.blush.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
        .refreshable { await load() }
        .task { if events == nil { await load() } }
    }

    private func load() async {
        async let list = try? model.api.activity()
        async let sent = try? model.api.messages()
        events = (await list ?? []).filter { $0.eventType != .adjustment || $0.stampsDelta > 0 }
        messages = await sent ?? []
    }

    @ViewBuilder
    private func row(_ item: Item) -> some View {
        let (title, line, at): (String, String, Date) = {
            switch item {
            case .message(let message):
                return (message.title, message.body, message.createdAt)
            case .event(let event):
                let program = model.member?.program(event.programId)
                let goal = program?.stampsRequired ?? 10
                let balance = max(0, event.balanceAfter ?? 0)
                let onCard = balance % goal
                let redeemed = event.eventType == .redemption
                let filled = !redeemed && onCard == 0 && balance > 0
                let reward = program.map { rewardWord($0.reward) } ?? "treat"
                let word = program.map { "\($0.word) " } ?? ""
                let title = redeemed
                    ? "Free \(reward) enjoyed"
                    : "+\(event.stampsDelta) \(event.stampsDelta == 1 ? "stamp" : "stamps") on your \(word)card"
                let line = redeemed ? "Your next card has started." : (filled ? "Card full. Your free \(reward) is ready." : "That makes \(onCard) of \(goal).")
                return (title, line, event.createdAt)
            }
        }()
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(RootsFont.body(18, bold: true)).foregroundStyle(RootsColor.ink)
                Text(line).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
            }
            Spacer(minLength: 8)
            Text(Format.day(at)).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
        }
        .padding(.vertical, 14)
        .overlay(alignment: .bottom) { Rectangle().fill(RootsColor.line).frame(height: 2) }
        .accessibilityElement(children: .combine)
    }
}
