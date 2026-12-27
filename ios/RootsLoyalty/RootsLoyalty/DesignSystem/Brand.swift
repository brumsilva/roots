import SwiftUI

/// Mascot poses (01-design-system "Mascote"). One-colour art, recoloured with a template image.
enum MascotPose: String {
    case run = "MascotRun"
    case walk = "MascotWalk"
    case zen = "MascotZen"
    case dance = "MascotDance"
    case waiter = "MascotWaiter"

    /// Width over height of the artwork (design-handoff/assets/README.md).
    var aspect: CGFloat {
        switch self {
        case .run: 1373 / 1000
        case .walk: 1130 / 1000
        case .zen: 988 / 800
        case .dance: 885 / 900
        case .waiter: 1103 / 900
        }
    }
}

enum MascotMotion { case none, float, dance, squash }

/// The açaí mascot. Decorative for screen readers. Tapping squashes it (03-animacoes "Mascote").
struct Mascot: View {
    let pose: MascotPose
    var color: Color = RootsColor.berry
    var height: CGFloat
    var motion: MascotMotion = .none

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var squash = false
    @State private var floating = false
    @State private var turn = false

    var body: some View {
        Image(pose.rawValue)
            .renderingMode(.template)
            .resizable()
            .aspectRatio(pose.aspect, contentMode: .fit)
            .frame(height: height)
            .foregroundStyle(color)
            .scaleEffect(x: squash ? 1.12 : 1, y: squash ? 0.88 : 1, anchor: .bottom)
            .offset(y: floating ? -7 : 0)
            .rotation3DEffect(.degrees(turn ? 180 : 0), axis: (x: 0, y: 1, z: 0))
            .accessibilityHidden(true)
            .contentShape(Rectangle())
            .onTapGesture {
                guard !reduceMotion else { return }
                withAnimation(.easeOut(duration: 0.08)) { squash = true }
                withAnimation(.spring(response: 0.45, dampingFraction: 0.5).delay(0.08)) { squash = false }
            }
            .task(id: reduceMotion) {
                guard !reduceMotion else { return }
                switch motion {
                case .float:
                    // Meditação: floats 7 pt, 4 half-turns, then rests.
                    withAnimation(.easeInOut(duration: 1.6).repeatCount(4, autoreverses: true)) { floating = true }
                case .dance:
                    // Five half-turns, then stops (03-animacoes step 9).
                    withAnimation(.easeInOut(duration: 0.5).repeatCount(5, autoreverses: true)) { turn = true }
                    try? await Task.sleep(for: .seconds(2.5))
                    withAnimation(.easeInOut(duration: 0.3)) { turn = false }
                case .none, .squash:
                    break
                }
            }
    }
}

/// The six-frame run cycle: 4 laps of 660 ms, then it stops on the last frame (03-animacoes).
struct RunningMascot: View {
    var color: Color
    var height: CGFloat
    var laps = 4

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var frame = 6

    var body: some View {
        Image("MascotRunFrame\(frame)")
            .renderingMode(.template)
            .resizable()
            .aspectRatio(728 / 600, contentMode: .fit)
            .frame(height: height)
            .foregroundStyle(color)
            .accessibilityHidden(true)
            .task(id: reduceMotion) {
                guard !reduceMotion else { frame = 6; return }
                for step in 0..<(laps * 6) {
                    frame = step % 6 + 1
                    try? await Task.sleep(for: .milliseconds(110))
                }
                frame = 6
            }
    }
}

/// The ROOTS wordmark, one colour.
struct Wordmark: View {
    var color: Color = RootsColor.ink
    var height: CGFloat = 30

    var body: some View {
        Image("Wordmark")
            .renderingMode(.template)
            .resizable()
            .aspectRatio(1878 / 500, contentMode: .fit)
            .frame(height: height)
            .foregroundStyle(color)
            .accessibilityLabel("Roots")
    }
}

/// The wavy line between the colour field and the cream content (repeats the mascot's stripes).
nonisolated struct RootsWave: Shape {
    func path(in rect: CGRect) -> Path {
        let sx = rect.width / 390, sy = rect.height / 30
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: rect.minX + x * sx, y: rect.minY + y * sy) }
        var path = Path()
        path.move(to: p(0, 16))
        path.addCurve(to: p(150, 12), control1: p(50, -2), control2: p(96, -2))
        path.addCurve(to: p(302, 14), control1: p(204, 26), control2: p(254, 26))
        path.addCurve(to: p(390, 8), control1: p(350, 2), control2: p(368, 2))
        path.addLine(to: p(390, 32))
        path.addLine(to: p(0, 32))
        path.closeSubpath()
        return path
    }
}

/// Each stamp is stuck on at a slightly different angle, repeating every 7.
let stampTilt: [Double] = [-9, 6, -4, 10, -7, 4, -11]

/// The açaí sticker.
struct StampSticker: View {
    var size: CGFloat = 34
    var tilt: Double = 0

    var body: some View {
        Image("StampSticker")
            .resizable()
            .aspectRatio(56 / 58, contentMode: .fit)
            .frame(width: size, height: size)
            .rotationEffect(.degrees(tilt))
            .accessibilityHidden(true)
    }
}

struct EmptyStamp: View {
    var size: CGFloat
    var color: Color
    var isLast = false
    var number: Int?

    var body: some View {
        ZStack {
            Circle().strokeBorder(color, style: StrokeStyle(lineWidth: 2, dash: [5, 4]))
            if isLast {
                Image(systemName: "gift").font(.system(size: size > 40 ? 20 : 15, weight: .semibold))
            } else if let number {
                Text("\(number)").font(RootsFont.body(16, bold: true)).monospacedDigit()
            }
        }
        .foregroundStyle(color)
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

/// The row of stamps on a card poster: one image with "7 of 10 stamps". 34 pt stickers on the
/// 10-stamp card, 46 on the 6 and 7 stamp cards. Stickers stick one by one, 35 ms apart.
struct StampRow: View {
    let filled: Int
    let goal: Int
    var emptyColor: Color = RootsColor.ink
    var animate = true

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var shown = false

    var body: some View {
        let big = goal <= 7
        HStack(spacing: 0) {
            ForEach(0..<goal, id: \.self) { index in
                Group {
                    if index < filled {
                        StampSticker(size: big ? 46 : 34, tilt: stampTilt[index % stampTilt.count])
                            .scaleEffect(shown || !animate || reduceMotion ? 1 : 0.2)
                            .opacity(shown || !animate || reduceMotion ? 1 : 0)
                            .animation(.spring(response: 0.32, dampingFraction: 0.6).delay(0.25 + Double(index) * 0.035), value: shown)
                    } else {
                        EmptyStamp(size: big ? 44 : 32, color: emptyColor, isLast: index == goal - 1)
                    }
                }
                .frame(maxWidth: .infinity)
            }
        }
        .frame(height: 48)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(min(filled, goal)) of \(goal) stamps")
        .onAppear { shown = true }
    }
}

/// The 5-column grid on the Card screen, with the numbers of the stamps still to come.
struct StampGrid: View {
    let filled: Int
    let goal: Int
    var color: Color = RootsColor.onBerry

    var body: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 5), spacing: 10) {
            ForEach(0..<goal, id: \.self) { index in
                if index < filled {
                    // On the berry card the sticker's fill melts into the field and leaves the
                    // cream outline and stripes, as in Cartao.
                    StampSticker(size: 46, tilt: stampTilt[index % stampTilt.count] / 2)
                } else {
                    EmptyStamp(size: 42, color: color.opacity(0.75), number: index + 1)
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(min(filled, goal)) of \(goal) stamps")
    }
}

/// The giant number of the poster. It can shrink but never clip: 10 is wider than 3.
struct BigNumber: View {
    let value: Int
    var color: Color
    var height: CGFloat = 232

    var body: some View {
        Text(value > 0 ? "\(min(value, 99))" : "FREE")
            .font(RootsFont.displayFixed(value > 0 ? height * 1.18 : height * 0.5))
            .foregroundStyle(color)
            .lineLimit(1)
            .minimumScaleFactor(0.4)
            .kerning(-0.01 * height)
            .accessibilityHidden(true)
    }
}
