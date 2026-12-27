import SwiftUI

/// The coloured poster header of the inner screens (`.cab` in the handoff): a back button or a
/// label on the left, the mascot standing on the right, a 44 pt title, a line and the wave.
struct PosterHeader<Leading: View, Extra: View>: View {
    let field: Color
    var text: Color = RootsColor.ink
    let title: String
    var line: String?
    let pose: MascotPose
    var mascotColor: Color
    var mascotHeight: CGFloat = 100
    var motion: MascotMotion = .none
    /// 44 pt by default; a long title (the panel's greeting) passes a smaller size.
    var titleSize: CGFloat = 44
    @ViewBuilder var leading: () -> Leading
    @ViewBuilder var extra: () -> Extra

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                leading()
                Spacer(minLength: 12)
                Mascot(pose: pose, color: mascotColor, height: mascotHeight, motion: motion)
            }
            .frame(minHeight: mascotHeight)
            Text(title)
                .font(titleSize == 44 ? RootsFont.title : RootsFont.display(titleSize))
                .kerning(-0.44)
                .foregroundStyle(text)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
                .padding(.top, 4)
            if let line {
                Text(line).font(RootsFont.regular).foregroundStyle(text).padding(.top, 10)
                    .fixedSize(horizontal: false, vertical: true)
            }
            extra()
        }
        .padding(.horizontal, RootsSpace.margin)
        .padding(.top, 12)
        .padding(.bottom, 40)
        .frame(maxWidth: .infinity, alignment: .leading)
        // The colour runs up behind the status bar and the Dynamic Island, and into the pull-down
        // bounce, so the top of every screen is the header's colour, never a cream band.
        .background { field.padding(.top, -1000) }
        .overlay(alignment: .bottom) {
            RootsWave().fill(RootsColor.surface).frame(height: 28)
        }
    }
}

extension PosterHeader where Extra == EmptyView {
    init(field: Color, text: Color = RootsColor.ink, title: String, line: String? = nil, pose: MascotPose,
         mascotColor: Color, mascotHeight: CGFloat = 100, motion: MascotMotion = .none, titleSize: CGFloat = 44,
         @ViewBuilder leading: @escaping () -> Leading) {
        self.init(field: field, text: text, title: title, line: line, pose: pose, mascotColor: mascotColor,
                  mascotHeight: mascotHeight, motion: motion, titleSize: titleSize, leading: leading, extra: { EmptyView() })
    }
}

/// Back button with its label, as in the inner headers ("‹ Card").
struct BackLabel: View {
    let text: String
    var color: Color = RootsColor.ink
    let action: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            CircleIconButton(systemImage: "chevron.left", label: "Back to \(text)", action: action)
            Text(text).font(RootsFont.body(18, bold: true)).foregroundStyle(color).accessibilityHidden(true)
        }
    }
}

/// Content of the customer app rises 18 pt with 50 ms between blocks (03-animacoes).
struct RiseIn: ViewModifier {
    var index: Int = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var shown = false

    func body(content: Content) -> some View {
        content
            .opacity(shown ? 1 : 0)
            .offset(y: shown || reduceMotion ? 0 : 18)
            .onAppear {
                withAnimation(reduceMotion ? .easeOut(duration: 0.2) : .timingCurve(0.2, 0.8, 0.2, 1, duration: 0.38).delay(Double(index) * 0.05)) {
                    shown = true
                }
            }
    }
}

extension View {
    func riseIn(_ index: Int = 0) -> some View { modifier(RiseIn(index: index)) }

    /// Cream screen background that fills the safe area.
    func rootsScreen(_ color: Color = RootsColor.surface) -> some View {
        background(color.ignoresSafeArea())
    }
}

/// Loading placeholder: "Fetching your stamps" with the running mascot (StLoading). The only
/// animation that may loop.
struct LoadingView: View {
    var text = "Fetching your stamps"
    var field: Color = RootsColor.blush
    var mascot: Color = RootsColor.terracotta

    var body: some View {
        VStack(spacing: 20) {
            Spacer()
            RunningMascot(color: mascot, height: 150, laps: 40)
            Text(text).font(RootsFont.body(18, bold: true)).foregroundStyle(RootsColor.ink)
            Spacer()
        }
        .frame(maxWidth: .infinity)
        .background(field.ignoresSafeArea())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(text)
    }
}

/// An empty or error state with the zen mascot, a line and an optional action.
struct EmptyState: View {
    let title: String
    var message: String?
    var pose: MascotPose = .zen
    var actionTitle: String?
    var action: (() -> Void)?

    var body: some View {
        VStack(spacing: 14) {
            Mascot(pose: pose, color: RootsColor.mauve, height: 110, motion: .float)
            Text(title).font(RootsFont.section).foregroundStyle(RootsColor.ink).multilineTextAlignment(.center)
            if let message {
                Text(message).font(RootsFont.regular).foregroundStyle(RootsColor.inkMuted).multilineTextAlignment(.center)
            }
            if let actionTitle, let action {
                Button(actionTitle, action: action).buttonStyle(RootsButtonStyle(kind: .secondary, fullWidth: false))
                    .padding(.top, 6)
            }
        }
        .padding(.vertical, 32)
        .frame(maxWidth: .infinity)
    }
}

/// SignIn and StaffSignIn: a colour poster with the wordmark and the walking mascot in its slot,
/// the wave, then the form on cream at the bottom. When the keyboard is up it scrolls.
struct AuthScreen<Form: View>: View {
    let field: Color
    let ink: Color
    let mascot: Color
    var back: (() -> Void)?
    /// 222 pt on most screens; the first BoasVindas step uses 331 with the handwritten line.
    var wordmarkWidth: CGFloat = 222
    var tagline: String?
    @ViewBuilder var form: () -> Form

    var body: some View {
        GeometryReader { proxy in
            ScrollView {
                VStack(spacing: 0) {
                    ZStack(alignment: .topLeading) {
                        VStack(spacing: 24) {
                            WordmarkWithMascot(color: ink, mascot: mascot, width: min(wordmarkWidth, proxy.size.width - 48))
                            if let tagline {
                                Text(tagline)
                                    .font(RootsFont.hand(26))
                                    .foregroundStyle(ink)
                                    .rotationEffect(.degrees(-2))
                                    .frame(maxWidth: .infinity, alignment: .trailing)
                                    .padding(.trailing, 32)
                            }
                        }
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .padding(.vertical, 40)
                        if let back {
                            CircleIconButton(systemImage: "chevron.left", label: "Back", action: back)
                                .padding(.leading, RootsSpace.margin)
                                .padding(.top, 8)
                        }
                    }
                    .frame(maxWidth: .infinity, minHeight: 210, maxHeight: .infinity)
                    .overlay(alignment: .bottom) {
                        RootsWave().fill(RootsColor.surface).frame(height: 28).offset(y: 1).accessibilityHidden(true)
                    }
                    VStack(alignment: .leading, spacing: 14) { form() }
                        .foregroundStyle(RootsColor.ink)
                        .padding(.horizontal, RootsSpace.margin)
                        .padding(.top, 12)
                        .padding(.bottom, 28)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(RootsColor.surface)
                }
                .frame(minHeight: proxy.size.height)
            }
            .scrollDismissesKeyboard(.interactively)
            .background {
                VStack(spacing: 0) {
                    field
                    RootsColor.surface
                }
                .ignoresSafeArea()
            }
        }
        .toolbar(.hidden, for: .navigationBar)
    }
}

/// The ROOTS wordmark with the mascot walking through the O (222 × 59, mascot 111 × 98 at 22, −20).
struct WordmarkWithMascot: View {
    var color: Color = RootsColor.ink
    var mascot: Color = RootsColor.berry
    var width: CGFloat = 222

    var body: some View {
        let k = width / 222
        Image("WordmarkMascotSlot")
            .renderingMode(.template)
            .resizable()
            .aspectRatio(1878 / 500, contentMode: .fit)
            .frame(width: width)
            .foregroundStyle(color)
            .overlay(alignment: .topLeading) {
                Mascot(pose: .walk, color: mascot, height: 98 * k)
                    .offset(x: 22 * k, y: -20 * k)
            }
            .padding(.top, 20 * k)
            .accessibilityElement()
            .accessibilityLabel("Roots")
    }
}

/// Two text links on one line, one at each edge ("Create account" … "I work here").
struct LinkPair: View {
    let leading: String
    let trailing: String
    var color: Color = RootsColor.berry
    let onLeading: () -> Void
    let onTrailing: () -> Void

    var body: some View {
        HStack {
            Button(leading, action: onLeading).buttonStyle(RootsButtonStyle(kind: .text, fill: color, fullWidth: false, small: true))
            Spacer()
            Button(trailing, action: onTrailing).buttonStyle(RootsButtonStyle(kind: .text, fill: color, fullWidth: false, small: true))
        }
        // The text buttons have 8 pt of padding; the words line up with the fields' edges.
        .padding(.horizontal, -8)
    }
}

/// The square tick box of BoasVindas (`.ck`): 28 pt, radius 8, ink line; ink with a cream tick on.
struct RootsCheckboxStyle: ToggleStyle {
    func makeBody(configuration: Configuration) -> some View {
        Button { configuration.isOn.toggle() } label: {
            HStack(alignment: .top, spacing: 12) {
                RoundedRectangle(cornerRadius: 8)
                    .fill(configuration.isOn ? RootsColor.ink : RootsColor.surfaceRaised)
                    .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(RootsColor.ink, lineWidth: 2))
                    .overlay {
                        if configuration.isOn {
                            Image(systemName: "checkmark").font(.system(size: 14, weight: .heavy)).foregroundStyle(RootsColor.surface)
                        }
                    }
                    .frame(width: 28, height: 28)
                configuration.label.frame(maxWidth: .infinity, alignment: .leading)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .frame(minHeight: 44)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isToggle)
        .accessibilityValue(configuration.isOn ? "On" : "Off")
    }
}
