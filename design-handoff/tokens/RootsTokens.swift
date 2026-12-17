import SwiftUI

// Ponto de partida, ainda não compilado. As cores vêm de Assets.xcassets.
enum RootsColor {
    static let surface = Color("RootsSurface")
    static let surfaceRaised = Color("RootsSurfaceRaised")
    static let ink = Color("RootsInk")
    static let inkMuted = Color("RootsInkMuted")
    static let line = Color("RootsLine")
    static let berry = Color("RootsBerry")
    static let peach = Color("RootsPeach")
    static let terracotta = Color("RootsTerracotta")
    static let blush = Color("RootsBlush")
    static let mauve = Color("RootsMauve")
    static let lilac = Color("RootsLilac")
    static let error = Color("RootsErrorRed")
}

enum RootsRadius {
    static let sm: CGFloat = 8
    static let md: CGFloat = 16
    static let lg: CGFloat = 28
}

/// Os nomes são os PostScript das fontes em design-handoff/fonts. Confira com UIFont.fontNames(forFamilyName:).
enum RootsFont {
    static func display(_ size: CGFloat, relativeTo style: Font.TextStyle = .largeTitle) -> Font {
        .custom("TitanOne", size: size, relativeTo: style)
    }
    static func offer(_ size: CGFloat = 28) -> Font {
        .custom("DMSerifDisplay-Regular", size: size, relativeTo: .title)
    }
    static func hand(_ size: CGFloat = 24) -> Font {
        .custom("PatrickHand-Regular", size: size, relativeTo: .title3)
    }
    static func body(_ size: CGFloat = 16, bold: Bool = false, relativeTo style: Font.TextStyle = .body) -> Font {
        .custom(bold ? "DMSans-Bold" : "DMSans-Regular", size: size, relativeTo: style)
    }
}

enum LoyaltyProgram: String, Codable, CaseIterable {
    case coffee, bowl, sandwich

    var field: Color {
        switch self {
        case .coffee: RootsColor.blush
        case .bowl: RootsColor.berry
        case .sandwich: RootsColor.peach
        }
    }
    var text: Color { self == .bowl ? RootsColor.surface : RootsColor.ink }
    var mascot: Color {
        switch self {
        case .coffee: RootsColor.terracotta
        case .bowl: RootsColor.peach
        case .sandwich: RootsColor.surface
        }
    }
}

/// Linha ondulada que separa o campo de cor do conteúdo. Desenhe com 28 pt de altura.
struct RootsWave: Shape {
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
