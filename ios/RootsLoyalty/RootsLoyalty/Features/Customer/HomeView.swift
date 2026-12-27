import SwiftUI

/// Main: one poster per card, swiping between them, then "On now" and the menu teaser.
struct HomeView: View {
    @Environment(AppModel.self) private var model
    let selectTab: (CustomerTab) -> Void
    @State private var selected: String?
    @State private var showNotifications = false

    private var programs: [ProgramBalance] { model.member?.programs ?? [] }
    private var current: ProgramBalance? { programs.first { $0.id == selected } ?? programs.first }

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                if let current {
                    posters(current: current)
                }
                if model.isOffline {
                    Label("You’re offline. This is your card as last seen.", systemImage: "wifi.slash")
                        .font(RootsFont.body(14, bold: true))
                        .foregroundStyle(RootsColor.ink)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, RootsSpace.margin)
                        .padding(.top, 12)
                        .accessibilityAddTraits(.updatesFrequently)
                }
                if !model.promotions.isEmpty {
                    VStack(alignment: .leading, spacing: 0) {
                        SectionTitle("On now").padding(.bottom, 4)
                        PromotionList(promotions: model.promotions, api: model.api)
                    }
                    .padding(.horizontal, RootsSpace.margin)
                    .padding(.top, 14)
                    .riseIn(1)
                }
                MenuTeaser { selectTab(.menu) }
                    .padding(.top, 12)
                    .riseIn(2)
                TabBarSpacer()
            }
        }
        .scrollIndicators(.hidden)
        .background(RootsColor.surface)
        .background(alignment: .top) { (current.map { field(for: $0) } ?? RootsColor.blush).frame(height: 400) }
        .ignoresSafeArea(edges: .top)
        .refreshable { await model.refresh() }
        .toolbar(.hidden, for: .navigationBar)
        .navigationDestination(isPresented: $showNotifications) { NotificationsView() }
        .onAppear { if selected == nil { selected = programs.first?.id } }
    }

    private func field(for program: ProgramBalance) -> Color {
        program.isRewardReady ? RootsColor.terracotta : ProgramLook.of(program).field
    }

    private func isDark(_ program: ProgramBalance) -> Bool { !program.isRewardReady && ProgramLook.of(program).isDark }

    @ViewBuilder
    private func posters(current: ProgramBalance) -> some View {
        let dark = isDark(current)
        let text = dark ? RootsColor.onBerry : RootsColor.ink
        GeometryReader { proxy in
            let topInset = proxy.safeAreaInsets.top
            ZStack(alignment: .top) {
                // The posters swipe 1:1 with the finger and snap to the nearest card.
                ScrollView(.horizontal) {
                    LazyHStack(spacing: 0) {
                        ForEach(programs) { program in
                            PosterView(program: program, topInset: max(topInset, 48))
                                .containerRelativeFrame(.horizontal)
                                .id(program.id)
                        }
                    }
                    .scrollTargetLayout()
                }
                .scrollTargetBehavior(.paging)
                .scrollPosition(id: $selected)
                .scrollIndicators(.hidden)

                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Wordmark(color: text, height: 30)
                        Spacer()
                        Button { showNotifications = true } label: {
                            Image(systemName: "bell")
                                .font(.system(size: 22, weight: .semibold))
                                .foregroundStyle(text)
                                .frame(width: 44, height: 44)
                        }
                        .accessibilityLabel("Notifications")
                        .padding(.trailing, -10)
                    }
                    .padding(.horizontal, RootsSpace.margin)
                    // The swipe always has buttons as an alternative (01-design-system).
                    HStack(spacing: 2) {
                        ForEach(programs) { program in
                            let on = program.id == current.id
                            Button {
                                withAnimation(.spring(response: 0.38, dampingFraction: 1)) { selected = program.id }
                            } label: {
                                Text(program.name)
                                    .font(RootsFont.body(15, bold: true))
                                    .padding(.horizontal, 16)
                                    .frame(minHeight: 44)
                                    .foregroundStyle(on ? (dark ? RootsColor.ink : RootsColor.surface) : text)
                                    .background(Capsule().fill(on ? (dark ? RootsColor.surface : RootsColor.ink) : .clear))
                            }
                            .buttonStyle(PressScale())
                            .accessibilityAddTraits(on ? .isSelected : [])
                        }
                    }
                    .padding(.horizontal, 12)
                    .accessibilityElement(children: .contain)
                    .accessibilityLabel("Choose a card")
                }
                .padding(.top, max(topInset, 48))

                VStack {
                    Spacer()
                    Button { selectTab(.card) } label: {
                        Label(ctaTitle(current), systemImage: "qrcode")
                    }
                    .buttonStyle(RootsButtonStyle(fill: dark ? RootsColor.surface : RootsColor.berry,
                                                  foreground: dark ? RootsColor.ink : RootsColor.onBerry))
                    .padding(.horizontal, RootsSpace.margin)
                    .padding(.bottom, 54)
                }
            }
            .background(field(for: current))
            .overlay(alignment: .bottom) { RootsWave().fill(RootsColor.surface).frame(height: 28) }
            .animation(.easeInOut(duration: 0.25), value: current.id)
        }
        .frame(height: posterHeight)
    }

    /// 636 pt on the 844 pt design. Short phones shrink the poster so "Show my code" stays
    /// visible without scrolling (01-design-system "Responsivo").
    private var posterHeight: CGFloat {
        let screen = UIScreen.main.bounds.height
        return min(636 + max(0, screen - 844) * 0.3, max(540, screen - 180))
    }

    private func ctaTitle(_ program: ProgramBalance) -> String {
        guard program.isRewardReady else { return "Show my code" }
        return "Get my free \(rewardWord(program.reward))"
    }
}

/// One card poster (design-handoff/source/Main): big number, mascot, line and stamps.
struct PosterView: View {
    let program: ProgramBalance
    let topInset: CGFloat

    var body: some View {
        let look = ProgramLook.of(program)
        let ready = program.isRewardReady
        let text = ready ? RootsColor.ink : look.text
        GeometryReader { proxy in
            let compact = proxy.size.height < 600
            VStack(alignment: .leading, spacing: 0) {
                Color.clear.frame(height: topInset + 96)
                ZStack(alignment: .topLeading) {
                    BigNumber(value: ready ? 0 : program.stampsToGo, color: text, height: compact ? 190 : 232)
                        .frame(maxWidth: proxy.size.width * 0.62, alignment: .leading)
                        .padding(.leading, RootsSpace.margin)
                        .padding(.top, ready ? 60 : 0)
                    HStack {
                        Spacer()
                        if look.pose == .run || ready {
                            RunningMascot(color: ready ? RootsColor.surface : look.mascot, height: compact ? 170 : 220)
                        } else {
                            Mascot(pose: look.pose, color: look.mascot, height: compact ? 160 : 200,
                                   motion: look.pose == .zen ? .float : .dance)
                        }
                    }
                    .padding(.top, 20)
                }
                .frame(maxHeight: .infinity, alignment: .top)
                Text(title(look: look))
                    .font(RootsFont.poster)
                    .kerning(-0.4)
                    .foregroundStyle(text)
                    .lineLimit(2)
                    .minimumScaleFactor(0.7)
                    .padding(.horizontal, RootsSpace.margin)
                    .accessibilityLabel(spoken)
                    .accessibilityAddTraits(.isHeader)
                StampRow(filled: ready ? program.stampsRequired : program.progress, goal: program.stampsRequired, emptyColor: text)
                    .padding(.horizontal, 18)
                    .padding(.top, 6)
                Color.clear.frame(height: 128)
            }
        }
        .background(ready ? RootsColor.terracotta : look.field)
    }

    private func title(look: ProgramLook) -> String {
        if program.isRewardReady { return "This \(rewardWord(program.reward))\nis on us" }
        let word = Plural.word(program.stampsToGo, program.word)
        return "\(word) \(look.line.0)\n\(look.line.1)"
    }

    /// The poster is read whole: "3 coffees to your free one".
    private var spoken: String {
        if program.isRewardReady {
            let extra = program.ready > 1 ? " \(program.ready) rewards ready." : ""
            return "Free. This \(rewardWord(program.reward)) is on us.\(extra)"
        }
        let look = ProgramLook.of(program)
        return "\(Plural.count(program.stampsToGo, program.word)) \(look.line.0) \(look.line.1)"
    }
}

/// "On now": offer name in DM Serif Display caps, a round photo sticker alternating sides.
struct PromotionList: View {
    let promotions: [Promotion]
    let api: APIClient

    var body: some View {
        ForEach(Array(promotions.enumerated()), id: \.element.id) { index, promotion in
            HStack(spacing: 16) {
                if index % 2 == 0 { photo(promotion) }
                VStack(alignment: .leading, spacing: 4) {
                    Text(promotion.title.uppercased())
                        .font(RootsFont.offer())
                        .foregroundStyle(RootsColor.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(promotion.message).font(RootsFont.regular).foregroundStyle(RootsColor.ink)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if index % 2 == 1 { photo(promotion) }
            }
            .padding(.vertical, 18)
            .overlay(alignment: .bottom) {
                if index < promotions.count - 1 { Rectangle().fill(RootsColor.line).frame(height: 2) }
            }
            .accessibilityElement(children: .combine)
        }
    }

    @ViewBuilder
    private func photo(_ promotion: Promotion) -> some View {
        if let path = promotion.imageURL, let url = api.url(for: path) {
            AsyncImage(url: url) { image in
                image.resizable().scaledToFill()
            } placeholder: {
                RootsColor.blush
            }
            .frame(width: 84, height: 84)
            .clipShape(Circle())
            .overlay(Circle().strokeBorder(RootsColor.surfaceRaised, lineWidth: 4))
            .accessibilityHidden(true)
        }
    }
}

/// The photo at the end of Home: "Banana açaí, €9.90 · See the whole menu".
struct MenuTeaser: View {
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            ZStack(alignment: .bottomLeading) {
                Image("PhotoBananaAcai")
                    .resizable()
                    .scaledToFill()
                    .frame(height: 300)
                    .frame(maxWidth: .infinity)
                    .clipped()
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Banana açaí, €9.90").font(RootsFont.body(18, bold: true))
                    Text("See the whole menu").font(RootsFont.small)
                }
                .foregroundStyle(RootsColor.ink)
                .padding(.horizontal, 16)
                .padding(.vertical, 12)
                .background(RoundedRectangle(cornerRadius: RootsRadius.card).fill(RootsColor.surfaceRaised))
                .rotationEffect(.degrees(-2))
                .padding(20)
            }
        }
        .buttonStyle(PressScale())
        .accessibilityLabel("Banana açaí, €9.90. See the whole menu")
    }
}
