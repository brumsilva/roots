import AudioToolbox
import SwiftUI

/// StampIn (StStampBowl, StStampSand, StReward): the main animation of the product.
/// Every step hangs off one value, `started`, with the times and curves of 03-animacoes.
struct StampInView: View {
    let celebration: Celebration
    /// `true` when the customer asked to see the card.
    let onDone: (Bool) -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var started = false
    @State private var replay = 0

    private var program: ProgramBalance { celebration.program }
    private var filled: Bool { celebration.completed }
    private var look: ProgramLook { ProgramLook.of(program) }
    private var field: Color { filled ? RootsColor.terracotta : look.field }
    private var text: Color { filled ? RootsColor.ink : look.text }
    private var word: String { program.word }
    private var capitalWord: String { word.prefix(1).uppercased() + word.dropFirst() }
    private var shown: Int { filled ? program.stampsRequired : program.progress }

    var body: some View {
        GeometryReader { proxy in
            let width = proxy.size.width
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Wordmark(color: text, height: 30)
                    Spacer()
                    CircleIconButton(systemImage: "xmark", label: "Close") { onDone(false) }
                }
                .padding(.horizontal, RootsSpace.margin)
                .padding(.top, 8)

                // Scaled from the 390 pt design; short phones shrink it so the buttons stay on screen.
                stage(scale: min(width / 390, proxy.size.height * 0.46 / 348))
                    .frame(maxWidth: .infinity)

                VStack(alignment: .leading, spacing: 12) {
                    Text(filled ? "\(rewardWord(program.reward).capitalizedFirst)’s\non us" : "\(capitalWord)’s in.\n\(program.stampsToGo) to go")
                        .font(RootsFont.display(44))
                        .kerning(-0.44)
                        .lineLimit(2)
                        .minimumScaleFactor(0.7)
                        .offset(y: started || reduceMotion ? 0 : 18)
                        .opacity(started ? 1 : 0)
                        .animation(step(950, 400, .timingCurve(0.2, 0.8, 0.2, 1, duration: 0.4)), value: started)
                    Text(filled
                         ? "Card full. Show your code and ask for your free \(rewardWord(program.reward))."
                         : "That makes \(program.progress) of \(program.stampsRequired) on your \(word) card.")
                        .font(RootsFont.regular)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .foregroundStyle(text)
                .padding(.horizontal, RootsSpace.margin)
                .accessibilityHidden(true)

                stamps
                    .padding(.horizontal, 18)
                    .padding(.top, 20)

                Spacer(minLength: 16)

                VStack(spacing: 8) {
                    Button(filled ? "Get my free \(rewardWord(program.reward))" : "See my card") { onDone(true) }
                        .buttonStyle(RootsButtonStyle(fill: look.isDark && !filled ? RootsColor.surface : RootsColor.berry,
                                                      foreground: look.isDark && !filled ? RootsColor.ink : RootsColor.onBerry))
                    Button("Done") { onDone(false) }
                        .buttonStyle(RootsButtonStyle(kind: .text, fill: text, fullWidth: true))
                }
                .padding(.horizontal, RootsSpace.margin)
                .padding(.bottom, 12)
            }
        }
        .background(field.ignoresSafeArea())
        .accessibilityAction(.escape) { onDone(false) }
        .task(id: replay) { await run() }
    }

    /// Where each piece sits, in the 390 pt frame of the handoff (source/StampIn.dc.html, one block
    /// per card). `y` counts from the top of the stage, 100 pt below the top of the design.
    private struct Scene {
        let pose: MascotPose
        let mascot: CGRect
        let dances: Bool
        let splash: CGPoint
        let fallen: CGPoint?
        let confetti: [String]
        let spots: [(CGFloat, CGFloat, Double)]
    }

    private static let stampSpots: [(CGFloat, CGFloat, Double)] = [
        (13, 179, 120), (117, -15, -264), (251, -19, 108), (361, 17, -180), (365, 185, 240),
        (5, 281, 72), (125, 261, -360), (357, 293, 48), (241, 313, 180),
    ]
    private static let rewardSpots: [(CGFloat, CGFloat, Double)] = [
        (11, 127, -120), (59, 157, 240), (17, 211, 96), (65, 261, -300), (7, 293, 180),
        (335, 115, 144), (361, 179, -180), (307, 201, 360), (361, 261, 60), (319, 303, -120),
    ]

    private var scene: Scene {
        if filled {
            return Scene(pose: .dance, mascot: CGRect(x: 84, y: 46, width: 222, height: 226), dances: true,
                         splash: CGPoint(x: 45, y: 238), fallen: nil,
                         confetti: ["ConfettiLeaf", "ConfettiBlueberry", "ConfettiSeed", "ConfettiBean"], spots: Self.rewardSpots)
        }
        switch program.kind {
        case .coffee:
            return Scene(pose: .dance, mascot: CGRect(x: 152, y: 34, width: 234, height: 238), dances: true,
                         splash: CGPoint(x: 119, y: 238), fallen: CGPoint(x: 30, y: 196),
                         confetti: ["ConfettiBean", "ConfettiLeaf", "ConfettiBean"], spots: Self.stampSpots)
        case .bowl:
            return Scene(pose: .waiter, mascot: CGRect(x: 97, y: 36, width: 289, height: 236), dances: false,
                         splash: CGPoint(x: 91, y: 238), fallen: CGPoint(x: 30, y: 196),
                         confetti: ["ConfettiBlueberry", "ConfettiLeaf", "ConfettiSeed"], spots: Self.stampSpots)
        case .sandwich:
            return Scene(pose: .walk, mascot: CGRect(x: 117, y: 34, width: 269, height: 238), dances: false,
                         splash: CGPoint(x: 101, y: 238), fallen: CGPoint(x: 30, y: 196),
                         confetti: ["ConfettiLeaf", "ConfettiSeed", "ConfettiBean"], spots: Self.stampSpots)
        }
    }

    /// Steps 1 to 7: the product falls, the puddle opens, confetti flies, the mascot jumps,
    /// "+1" lands and the product reappears beside it.
    @ViewBuilder
    private func stage(scale k: CGFloat) -> some View {
        let scene = scene
        let mascotColor = filled ? RootsColor.surface : look.mascot
        // The puddle is berry on light cards and terracotta on the berry one.
        let puddle = !filled && look.isDark ? RootsColor.terracotta : RootsColor.berry
        let puddleCentre = CGPoint(x: (scene.splash.x + 150) * k, y: (scene.splash.y + 48) * k)
        let origin = CGPoint(x: 224 * k, y: 259 * k)
        ZStack(alignment: .topLeading) {
            // Step 3: leaves, beans and fruit fly out of the puddle and stay.
            ForEach(Array(scene.spots.enumerated()), id: \.offset) { index, spot in
                Image(scene.confetti[index % scene.confetti.count])
                    .resizable()
                    .frame(width: 22 * k, height: 22 * k)
                    .rotationEffect(.degrees(started ? spot.2 : 0))
                    .position(started ? CGPoint(x: (spot.0 + 11) * k, y: (spot.1 + 11) * k) : origin)
                    .opacity(started ? 1 : 0)
                    .animation(step(460 + 22 * index, 750, .timingCurve(0.12, 0.8, 0.3, 1, duration: 0.75)), value: started)
                    .accessibilityHidden(true)
            }
            // Step 2: the puddle opens from the centre.
            Image("Splash")
                .renderingMode(.template)
                .resizable()
                .frame(width: 300 * k, height: 96 * k)
                .foregroundStyle(puddle)
                .scaleEffect(started ? 1 : 0.05)
                .position(puddleCentre)
                .animation(step(400, 500, .timingCurve(0.2, 1.5, 0.4, 1, duration: 0.5)), value: started)
            // Step 4 and 9: the mascot jumps (wide and low, tall and thin, normal), then dances.
            Mascot(pose: scene.pose, color: mascotColor, height: scene.mascot.height * k,
                   motion: started && scene.dances ? .dance : .none)
                .scaleEffect(x: started ? 1 : 1.25, y: started ? 1 : 0.7, anchor: .bottom)
                .position(x: scene.mascot.midX * k, y: scene.mascot.midY * k)
                .animation(step(520, 620, .timingCurve(0.2, 1.45, 0.35, 1, duration: 0.62)), value: started)
                .onTapGesture { replay += 1 }
                .accessibilityLabel("Play it again")
                .accessibilityAddTraits(.isButton)
            // Step 5: "+1" (or FREE) lands from 2.2x and −10°.
            Text(filled ? "FREE" : "+\(celebration.added)")
                .font(RootsFont.displayFixed((filled ? 120 : 184) * k))
                .kerning(-2 * k)
                .lineLimit(1)
                .fixedSize()
                .foregroundStyle(text)
                .scaleEffect(started ? 1 : 2.2)
                .rotationEffect(.degrees(started ? 0 : -10))
                .opacity(started ? 1 : 0)
                .position(filled ? CGPoint(x: 193 * k, y: 52 * k) : CGPoint(x: 118 * k, y: 88 * k))
                .animation(step(780, 360, .timingCurve(0.2, 1.5, 0.4, 1, duration: 0.36)), value: started)
                .accessibilityHidden(true)
            // Step 1: the product falls from 420 pt above, spinning from −120° to −10°, and lands
            // beside the puddle (the reward screen has no product).
            if let fallen = scene.fallen {
                Image(look.product)
                    .resizable()
                    .frame(width: 92 * k, height: 92 * k)
                    .rotationEffect(.degrees(started ? -10 : -120))
                    .position(started ? CGPoint(x: (fallen.x + 46) * k, y: (fallen.y + 46) * k)
                                      : CGPoint(x: puddleCentre.x, y: -120))
                    .animation(step(0, 420, .timingCurve(0.6, 0, 0.9, 0.5, duration: 0.42)), value: started)
                    .accessibilityHidden(true)
            }
        }
        .frame(width: 390 * k, height: 348 * k, alignment: .topLeading)
    }

    /// Step 8: the new stamps press onto the card, 120 ms apart, from 4x and −40°.
    private var stamps: some View {
        let big = program.stampsRequired <= 7
        let firstNew = max(0, shown - celebration.added)
        return HStack(spacing: 0) {
            ForEach(0..<program.stampsRequired, id: \.self) { index in
                Group {
                    if index < shown {
                        let isNew = index >= firstNew
                        StampSticker(size: big ? 46 : 34, tilt: stampTilt[index % stampTilt.count])
                            .scaleEffect(isNew && !started ? 4 : 1)
                            .rotationEffect(.degrees(isNew && !started ? -40 : 0))
                            .opacity(isNew && !started ? 0 : 1)
                            .animation(step(1250 + 120 * (index - firstNew), 420, .timingCurve(0.3, 1.6, 0.4, 1, duration: 0.42)), value: started)
                    } else {
                        EmptyStamp(size: big ? 44 : 32, color: text, isLast: index == program.stampsRequired - 1)
                    }
                }
                .frame(maxWidth: .infinity)
            }
        }
        .frame(height: 48)
        .accessibilityHidden(true)
    }

    /// With Reduce Motion everything shows in its final state with a 200 ms fade at most.
    private func step(_ delayMs: Int, _ durationMs: Int, _ curve: Animation) -> Animation {
        reduceMotion ? .easeOut(duration: 0.2) : curve.delay(Double(delayMs) / 1000)
    }

    private func run() async {
        started = false
        try? await Task.sleep(for: .milliseconds(30))
        started = true
        // Announced once: "Coffee stamp added. 7 of 10."
        let spoken = filled
            ? "\(capitalWord) card full. \(program.reward)."
            : "\(capitalWord) stamp added. \(program.progress) of \(program.stampsRequired)."
        if replay == 0 { AccessibilityNotification.Announcement(spoken).post() }
        guard !reduceMotion else { return }
        // Haptics on the same instant as the image: medium at the puddle, heavy at the stamp.
        try? await Task.sleep(for: .milliseconds(370))
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        try? await Task.sleep(for: .milliseconds(850))
        UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
        // The system sound only, respecting the silent switch.
        AudioServicesPlaySystemSound(1025)
        if filled {
            try? await Task.sleep(for: .milliseconds(200))
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        }
    }
}

extension String {
    var capitalizedFirst: String { prefix(1).uppercased() + dropFirst() }
}
