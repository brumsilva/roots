import SwiftUI

enum OnboardingRoute: Hashable { case join, signIn, forgot, staff }

/// Abertura → BoasVindas, SignIn, Forgot, or team mode ("I work here").
struct OnboardingFlow: View {
    @State private var path: [OnboardingRoute] = []

    var body: some View {
        NavigationStack(path: $path) {
            WelcomeView(open: { path.append($0) })
                .navigationDestination(for: OnboardingRoute.self) { route in
                    switch route {
                    case .join: JoinView(path: $path)
                    case .signIn: SignInView(path: $path)
                    case .forgot: ForgotView()
                    case .staff: StaffSignInView()
                    }
                }
        }
        #if DEBUG
        // Simulator screenshots: ROOTS_DEBUG_ROUTE opens join, signIn, forgot or staff.
        .onAppear {
            let routes: [String: [OnboardingRoute]] = ["join": [.join], "signIn": [.signIn], "forgot": [.signIn, .forgot],
                                                       "staff": [.signIn, .staff]]
            if path.isEmpty, let raw = ProcessInfo.processInfo.environment["ROOTS_DEBUG_ROUTE"], let route = routes[raw] {
                path = route
            }
        }
        #endif
    }
}

/// Abertura: the letters of the wordmark with the mascot walking on them, the promise and the
/// ways in. Apple and Google stay hidden until their keys exist (decision 12).
struct WelcomeView: View {
    let open: (OnboardingRoute) -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var kicked = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            GeometryReader { proxy in
                let scale = min(1, proxy.size.width / 390, proxy.size.height / 470)
                ZStack(alignment: .topLeading) {
                    letter("LetterR", color: RootsColor.mauve, width: 178, x: 16, y: 64, tilt: -3)
                    letter("LetterO", color: RootsColor.surface, width: 128, x: 10, y: 296, tilt: kicked ? -14 : 0)
                        .offset(x: kicked ? 18 : 0, y: kicked ? -24 : 0)
                    letter("LetterT", color: RootsColor.terracotta, width: 136, x: 126, y: 304, tilt: 2)
                    letter("LetterS", color: RootsColor.surface, width: 132, x: 248, y: 296, tilt: 4)
                    Mascot(pose: .walk, color: RootsColor.berry, height: 256)
                        .offset(x: 92, y: 56)
                }
                .frame(width: 390, height: 470, alignment: .topLeading)
                .scaleEffect(scale, anchor: .topLeading)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Roots")
            }
            VStack(alignment: .leading, spacing: 12) {
                Text("Ten coffees.\nNext one’s free.")
                    .font(RootsFont.poster)
                    .kerning(-0.4)
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
                    .foregroundStyle(RootsColor.ink)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.isHeader)
                Text("Bowls and sandwiches count too.").font(RootsFont.regular).foregroundStyle(RootsColor.ink)
                    .padding(.bottom, 4)
                Button("Sign up with email") { open(.join) }.buttonStyle(.rootsPrimary)
                Button("I already have a card") { open(.signIn) }
                    .buttonStyle(RootsButtonStyle(kind: .text, fill: RootsColor.ink, fullWidth: true))
            }
            .padding(.horizontal, RootsSpace.margin)
            .padding(.bottom, 16)
        }
        .background(RootsColor.blush.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        .task {
            // The mascot kicks the first O, which comes back (800 ms, after 350).
            guard !reduceMotion else { return }
            try? await Task.sleep(for: .milliseconds(350))
            withAnimation(.easeOut(duration: 0.3)) { kicked = true }
            try? await Task.sleep(for: .milliseconds(300))
            withAnimation(.spring(response: 0.5, dampingFraction: 0.55)) { kicked = false }
        }
    }

    private func letter(_ name: String, color: Color, width: CGFloat, x: CGFloat, y: CGFloat, tilt: Double) -> some View {
        Image(name)
            .renderingMode(.template)
            .resizable()
            .scaledToFit()
            .frame(width: width)
            .foregroundStyle(color)
            .rotationEffect(.degrees(tilt))
            .offset(x: x, y: y)
    }
}

/// The small-logo top of the form screens.
struct AuthTop: View {
    let back: () -> Void

    var body: some View {
        HStack {
            CircleIconButton(systemImage: "chevron.left", label: "Back", action: back)
            Spacer()
            Wordmark(color: RootsColor.ink, height: 26)
            Spacer()
            Color.clear.frame(width: 44, height: 44)
        }
    }
}

enum Validation {
    nonisolated static func looksLikeEmail(_ value: String) -> Bool {
        value.trimmingCharacters(in: .whitespaces).range(of: #"^\S+@\S+\.\S+$"#, options: .regularExpression) != nil
    }

    /// Same check as the web form; the server normalises to E.164 (§4.1).
    nonisolated static func looksLikePhone(_ value: String) -> Bool {
        let compact = value.replacingOccurrences(of: #"[\s()-]"#, with: "", options: .regularExpression)
        return compact.range(of: #"^(\+[1-9]\d{7,14}|0\d{8,10})$"#, options: .regularExpression) != nil
    }
}

/// BoasVindas, two steps (StClaim, StTaken, StPhone, StClaimFail).
struct JoinView: View {
    @Binding var path: [OnboardingRoute]
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var step = 1
    @State private var first = ""
    @State private var last = ""
    @State private var email = ""
    @State private var phone = ""
    @State private var password = ""
    @State private var gender: Gender?
    @State private var marketing = false
    @State private var location = false
    @State private var errors: [String: String] = [:]
    @State private var problem: String?
    @State private var busy = false
    @State private var hasLegacyCard = false

    static let phoneHelp = "Enter a valid number. Irish (08…) and international (+353…) both work."

    var body: some View {
        // BoasVindas: the big wordmark and its line on step one, the small one on step two.
        AuthScreen(field: RootsColor.blush, ink: RootsColor.ink, mascot: RootsColor.berry,
                   back: { if step == 2 { step = 1 } else { dismiss() } },
                   wordmarkWidth: step == 1 ? 331 : 222, tagline: step == 1 ? "A break that grows on you" : nil) {
            if step == 1 { stepOne } else { stepTwo }
        }
        .animation(.easeInOut(duration: 0.2), value: step)
        .onAppear { hasLegacyCard = MemberKeychain.loadCode() != nil }
    }

    private var stepOne: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Get your club card").font(RootsFont.section).accessibilityAddTraits(.isHeader)
                Text("Ten coffees and the next one is on us.").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
            }
            .foregroundStyle(RootsColor.ink)
            if hasLegacyCard {
                Notice(text: "We found a card on this phone. Its stamps move to your account when you sign up.")
            }
            HStack(alignment: .top, spacing: 12) {
                RootsField(label: "First name", text: $first, error: errors["firstName"], content: .givenName,
                           capitalization: .words, placeholder: "Marina")
                RootsField(label: "Last name", text: $last, error: errors["lastName"], content: .familyName,
                           capitalization: .words, placeholder: "Souza")
            }
            RootsField(label: "Email", text: $email, error: errors["email"], content: .emailAddress, keyboard: .emailAddress,
                       capitalization: .never, submitLabel: .continue, placeholder: "you@email.com") { next() }
            Button("Continue") { next() }.buttonStyle(.rootsPrimary)
            Button("I already have a card") { path = [.signIn] }
                .buttonStyle(RootsButtonStyle(kind: .text, fill: RootsColor.berry, fullWidth: true))
        }
    }

    private var stepTwo: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Two more things").font(RootsFont.section).foregroundStyle(RootsColor.ink)
                .accessibilityAddTraits(.isHeader)
            if let problem { Notice(text: problem) }
            RootsField(label: "Mobile", text: $phone, error: errors["phone"], content: .telephoneNumber,
                       keyboard: .phonePad, placeholder: "08… or +353…")
            RootsField(label: "Password", text: $password, error: errors["password"], secure: true,
                       content: .newPassword, submitLabel: .done, placeholder: "At least 8 characters")
            GenderSelect(selection: $gender)
            Toggle(isOn: $marketing) { Text("Send me news and offers. Optional.").font(RootsFont.small) }
                .toggleStyle(RootsCheckboxStyle())
            Toggle(isOn: $location) {
                Text("Remind me about my card near the shop. Optional. Roots never sees your location.").font(RootsFont.small)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .toggleStyle(RootsCheckboxStyle())
            Button { Task { await create() } } label: {
                BusyLabel(title: "Create my card", busyTitle: "Creating your card…", busy: busy)
            }
            .buttonStyle(.rootsPrimary)
            .disabled(busy)
            Button("Back") { step = 1 }.buttonStyle(RootsButtonStyle(kind: .text, fill: RootsColor.berry, fullWidth: true))
        }
        .foregroundStyle(RootsColor.ink)
    }

    private func next() {
        var found: [String: String] = [:]
        if first.trimmingCharacters(in: .whitespaces).isEmpty { found["firstName"] = "Add your first name." }
        if last.trimmingCharacters(in: .whitespaces).isEmpty { found["lastName"] = "Add your last name." }
        if !Validation.looksLikeEmail(email) { found["email"] = "Enter a valid email." }
        errors = found
        if found.isEmpty { step = 2 }
    }

    private func create() async {
        var found: [String: String] = [:]
        if !Validation.looksLikePhone(phone) { found["phone"] = Self.phoneHelp }
        if password.count < 8 { found["password"] = "Use at least 8 characters." }
        errors = found
        problem = nil
        guard found.isEmpty else { return }
        busy = true
        defer { busy = false }
        do {
            try await model.register(RegisterBody(
                firstName: first.trimmingCharacters(in: .whitespaces), lastName: last.trimmingCharacters(in: .whitespaces),
                gender: gender, email: email.trimmingCharacters(in: .whitespaces), phone: phone, password: password,
                locationOptIn: location, marketingOptIn: marketing
            ))
        } catch {
            let apiError = APIError.from(error)
            if apiError.code == "EMAIL_TAKEN" || apiError.code == "PHONE_TAKEN" {
                problem = "That email or mobile already has an account. Try signing in."
            } else if apiError.code == "CARD_CLAIM_FAILED" {
                problem = "We could not move your old card. Ask the team at the counter."
            } else if let field = apiError.field, ["firstName", "lastName", "email"].contains(field) {
                errors[field] = apiError.errorDescription
                step = 1
            } else if let field = apiError.field {
                errors[field] = apiError.errorDescription
            } else {
                problem = apiError.errorDescription
            }
        }
    }
}

/// SignIn (StWrong, StLocked). "I work here" opens team mode.
struct SignInView: View {
    @Binding var path: [OnboardingRoute]
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var email = ""
    @State private var password = ""
    @State private var errors: [String: String] = [:]
    @State private var problem: String?
    @State private var busy = false

    var body: some View {
        // SignIn (StWrong, StLocked). Apple and Google stay hidden until their keys exist (H7).
        AuthScreen(field: RootsColor.blush, ink: RootsColor.ink, mascot: RootsColor.berry, back: { dismiss() }) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Good to have you back").font(RootsFont.section).accessibilityAddTraits(.isHeader)
                Text("Your stamps are right where you left them.").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
            }
            if let problem { Notice(text: problem) }
            RootsField(label: "Email", text: $email, error: errors["email"], content: .username, keyboard: .emailAddress,
                       capitalization: .never, placeholder: "you@email.com")
            RootsField(label: "Password", text: $password, error: errors["password"], secure: true, content: .password,
                       submitLabel: .go, placeholder: "Your password") { Task { await signIn() } }
            Button("Forgot password?") { path.append(.forgot) }
                .buttonStyle(RootsButtonStyle(kind: .text, fill: RootsColor.berry, fullWidth: false, small: true))
                .padding(.leading, -8)
            Button { Task { await signIn() } } label: {
                BusyLabel(title: "Sign in", busyTitle: "Signing in…", busy: busy)
            }
            .buttonStyle(.rootsPrimary)
            .disabled(busy)
            LinkPair(leading: "Create account", trailing: "I work here",
                     onLeading: { path = [.join] }, onTrailing: { path.append(.staff) })
                .padding(.top, 8)
        }
    }

    private func signIn() async {
        var found: [String: String] = [:]
        if !Validation.looksLikeEmail(email) { found["email"] = "Enter a valid email." }
        if password.isEmpty { found["password"] = "Enter your password." }
        errors = found
        problem = nil
        guard found.isEmpty else { return }
        busy = true
        defer { busy = false }
        do {
            try await model.signIn(email: email.trimmingCharacters(in: .whitespaces), password: password)
        } catch {
            // 401 (StWrong) and 429 (StLocked) come with their own en-IE message.
            problem = APIError.message(for: error)
        }
    }
}

/// Forgot (StSent): ask for a link. The answer never says whether the email has an account.
struct ForgotView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @State private var email = ""
    @State private var error: String?
    @State private var sent = false
    @State private var busy = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                PosterHeader(field: RootsColor.peach, title: sent ? "Check your email" : "Forgot it?",
                             line: sent ? nil : "Tell us your email and we’ll send a link to set a new password.",
                             pose: sent ? .run : .walk, mascotColor: RootsColor.berry, mascotHeight: 110) {
                    BackLabel(text: "Sign in") { dismiss() }
                }
                VStack(alignment: .leading, spacing: 14) {
                    if sent {
                        Text("If that email has an account, the link is on its way. It works once, for 30 minutes.")
                            .font(RootsFont.regular)
                        Text("Nothing yet? Look in spam, or send it again in a minute.").font(RootsFont.small)
                            .foregroundStyle(RootsColor.inkMuted)
                        Button("Open the email") { openURL(URL(string: "message://")!) }.buttonStyle(.rootsPrimary)
                        Button("Use another email") { sent = false }.buttonStyle(.rootsSecondary)
                    } else {
                        RootsField(label: "Email", text: $email, error: error, content: .emailAddress, keyboard: .emailAddress,
                                   capitalization: .never, submitLabel: .send, placeholder: "you@email.com") { Task { await send() } }
                        Button { Task { await send() } } label: {
                            BusyLabel(title: "Send the link", busyTitle: "Sending…", busy: busy)
                        }
                        .buttonStyle(.rootsPrimary)
                        .disabled(busy)
                    }
                }
                .foregroundStyle(RootsColor.ink)
                .padding(.horizontal, RootsSpace.margin)
                .padding(.top, 12)
            }
        }
        .background(RootsColor.surface)
        .background(alignment: .top) { RootsColor.peach.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
    }

    private func send() async {
        guard Validation.looksLikeEmail(email) else { error = "Enter a valid email."; return }
        error = nil
        busy = true
        defer { busy = false }
        do {
            try await model.api.forgotPassword(email: email.trimmingCharacters(in: .whitespaces))
            sent = true
        } catch {
            self.error = APIError.message(for: error)
        }
    }
}

/// CardReady: celebrates the new card and offers the wallet, then PushAsk.
struct CardReadyView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Spacer()
            ZStack {
                Image("Splash").renderingMode(.template).resizable().aspectRatio(360 / 116, contentMode: .fit)
                    .frame(width: 310).foregroundStyle(RootsColor.peach).offset(y: 110)
                Mascot(pose: .dance, color: RootsColor.peach, height: 268, motion: .dance)
            }
            .frame(maxWidth: .infinity)
            Spacer()
            Text("You’re in").font(RootsFont.display(64)).foregroundStyle(RootsColor.onBerry).accessibilityAddTraits(.isHeader)
            Text("Your card is ready. Keep it in your phone’s wallet and you won’t even need to open the app.")
                .font(RootsFont.regular).foregroundStyle(RootsColor.onBerry)
            if let member = model.member { WalletButtons(memberId: member.id) }
            Button("See my card") {
                model.requestedTab = .card
                model.welcome = model.pushAsked ? nil : .pushAsk
            }
            .buttonStyle(RootsButtonStyle(fill: RootsColor.surface, foreground: RootsColor.ink))
        }
        .padding(.horizontal, RootsSpace.margin)
        .padding(.bottom, 24)
        .background(RootsColor.berry.ignoresSafeArea())
    }
}

/// PushAsk: explains the notifications before the system prompt.
struct PushAskView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Know when a stamp lands")
                .font(RootsFont.display(64))
                .kerning(-0.64)
                .minimumScaleFactor(0.6)
                .foregroundStyle(RootsColor.ink)
                .accessibilityAddTraits(.isHeader)
                .padding(.top, 40)
            Text("We’ll tell you when a stamp reaches your card and when a reward is ready. Offers only come if you asked for them.")
                .font(RootsFont.body(17)).lineSpacing(6).foregroundStyle(RootsColor.ink)
            Spacer()
            Mascot(pose: .run, color: RootsColor.berry, height: 190).frame(maxWidth: .infinity)
            Spacer()
            Button("Turn on notifications") {
                Task {
                    await model.enablePush()
                    model.welcome = nil
                }
            }
            .buttonStyle(.rootsPrimary)
            Button("Not now") {
                model.skipPush()
                model.welcome = nil
            }
            .buttonStyle(RootsButtonStyle(kind: .text, fill: RootsColor.ink, fullWidth: true))
        }
        .padding(.horizontal, RootsSpace.margin)
        .padding(.bottom, 16)
        .background(RootsColor.peach.ignoresSafeArea())
    }
}

/// "Gender, optional" as a select, as on BoasVindas. Nothing chosen means "Not saying".
struct GenderSelect: View {
    @Binding var selection: Gender?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Gender, optional").font(RootsFont.body(16, bold: true)).foregroundStyle(RootsColor.ink)
            Menu {
                Picker("Gender, optional", selection: $selection) {
                    Text("Not saying").tag(Gender?.none)
                    ForEach(Gender.allCases, id: \.self) { Text($0.label).tag(Gender?.some($0)) }
                }
            } label: {
                HStack {
                    Text(selection?.label ?? "Not saying").font(RootsFont.regular)
                    Spacer()
                    Image(systemName: "chevron.down").font(.system(size: 14, weight: .bold))
                }
                .foregroundStyle(RootsColor.ink)
                .padding(.horizontal, 14)
                .frame(minHeight: 48)
                .background(RoundedRectangle(cornerRadius: RootsRadius.field).fill(RootsColor.surfaceRaised))
                .overlay(RoundedRectangle(cornerRadius: RootsRadius.field).strokeBorder(RootsColor.fieldBorder, lineWidth: 2))
            }
            .accessibilityLabel("Gender, optional")
            .accessibilityValue(selection?.label ?? "Not saying")
        }
    }
}
