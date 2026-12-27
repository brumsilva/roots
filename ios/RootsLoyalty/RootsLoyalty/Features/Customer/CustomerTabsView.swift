import SwiftUI

enum CustomerTab: String, CaseIterable, Hashable {
    case home, menu, card, rewards, you

    var title: String {
        switch self {
        case .home: "Home"
        case .menu: "Menu"
        case .card: "Card"
        case .rewards: "Rewards"
        case .you: "You"
        }
    }

    var systemImage: String {
        switch self {
        case .home: "house"
        case .menu: "cup.and.saucer"
        case .card: "qrcode"
        case .rewards: "gift"
        case .you: "person"
        }
    }
}

/// The five tabs, each with its own NavigationStack, a crossfade and the floating tab bar.
/// Refreshes every 15 s while the app is open (UI-01) and shows StampIn on top.
struct CustomerTabsView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var scenePhase
    @State private var tab: CustomerTab = .home
    @State private var visited: Set<CustomerTab> = [.home]

    var body: some View {
        @Bindable var model = model
        ZStack(alignment: .bottom) {
            ForEach(CustomerTab.allCases, id: \.self) { item in
                if visited.contains(item) {
                    screen(for: item)
                        .opacity(tab == item ? 1 : 0)
                        .allowsHitTesting(tab == item)
                        .accessibilityHidden(tab != item)
                }
            }
            CustomerTabBar(selection: $tab)
                .padding(.horizontal, 16)
                .padding(.bottom, 8)
        }
        .animation(.easeInOut(duration: 0.18), value: tab)
        .onChange(of: tab) { _, new in visited.insert(new) }
        .onChange(of: model.requestedTab) { _, new in openRequested(new) }
        .onAppear { openRequested(model.requestedTab) }
        .task(id: scenePhase) {
            guard scenePhase == .active else { return }
            await model.refresh()
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(15))
                if Task.isCancelled { break }
                await model.refresh()
            }
        }
        .overlay {
            if let celebration = model.celebrations.first {
                StampInView(celebration: celebration) { seeCard in
                    model.dismissCelebration()
                    if seeCard && model.celebrations.isEmpty { tab = .card }
                }
                .id(celebration.id)
                .transition(.opacity)
                .zIndex(10)
            }
        }
        .animation(.easeInOut(duration: 0.2), value: model.celebrations.first?.id)
        .fullScreenCover(item: $model.welcome) { welcome in
            switch welcome {
            case .cardReady: CardReadyView()
            case .pushAsk: PushAskView()
            }
        }
    }

    private func openRequested(_ requested: CustomerTab?) {
        guard let requested else { return }
        tab = requested
        model.requestedTab = nil
    }

    @ViewBuilder
    private func screen(for item: CustomerTab) -> some View {
        switch item {
        case .home: NavigationStack { HomeView(selectTab: { tab = $0 }) }
        case .menu: NavigationStack { MenuView() }
        case .card: NavigationStack { MemberCardView(isVisible: tab == .card) }
        case .rewards: NavigationStack { RewardsView() }
        case .you: NavigationStack { ProfileView() }
        }
    }
}

extension AppModel.Welcome: Identifiable {
    var id: Self { self }
}

/// NavCliente: a floating ink pill, 64 pt high, 16 from the edges; the active tab in peach.
struct CustomerTabBar: View {
    @Binding var selection: CustomerTab
    @Namespace private var pill
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        HStack(spacing: 0) {
            ForEach(CustomerTab.allCases, id: \.self) { item in
                let active = selection == item
                Button {
                    selection = item
                } label: {
                    VStack(spacing: 3) {
                        Image(systemName: item.systemImage).font(.system(size: 19, weight: .semibold))
                        Text(item.title).font(RootsFont.nav).lineLimit(1).minimumScaleFactor(0.8)
                    }
                    .foregroundStyle(active ? RootsColor.ink : RootsColor.surface)
                    .frame(maxWidth: .infinity, minHeight: 52)
                    .background {
                        if active {
                            Capsule().fill(RootsColor.peach).matchedGeometryEffect(id: "pill", in: pill)
                        }
                    }
                    .contentShape(Capsule())
                }
                .buttonStyle(PressScale())
                .accessibilityLabel(item.title)
                .accessibilityAddTraits(active ? [.isSelected, .isButton] : .isButton)
            }
        }
        .padding(6)
        .frame(height: 64)
        .background(Capsule().fill(RootsColor.ink))
        .animation(reduceMotion ? nil : .spring(response: 0.32, dampingFraction: 0.82), value: selection)
    }
}

/// Space under scrolling content so the floating tab bar never covers the last row.
struct TabBarSpacer: View {
    var body: some View { Color.clear.frame(height: 96) }
}
