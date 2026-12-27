import SwiftUI

// Bramble tokens (design-handoff/01-design-system.md). Colours live in Assets.xcassets; the two
// that the catalog doesn't carry are defined here, once. Nothing else in the app uses a raw colour.

enum RootsColor {
    static let surface = Color("RootsSurface")
    static let surfaceRaised = Color("RootsSurfaceRaised")
    static let ink = Color("RootsInk")
    static let inkMuted = Color("RootsInkMuted")
    static let line = Color("RootsLine")
    static let berry = Color("RootsBerry")
    static let onBerry = Color("RootsSurface")
    static let peach = Color("RootsPeach")
    static let terracotta = Color("RootsTerracotta")
    static let blush = Color("RootsBlush")
    static let mauve = Color("RootsMauve")
    static let lilac = Color("RootsLilac")
    static let error = Color("RootsErrorRed")
    static let fieldBorder = Color(red: 0x8A / 255, green: 0x7D / 255, blue: 0x80 / 255)
    /// The QR always sits on white (01-design-system "Acessibilidade").
    static let qrWhite = Color.white
    /// The counter's raised panel and divider on ink (source/BalcaoEscanear: #3b3839, #4b4849).
    static let inkRaised = Color(red: 0x3B / 255, green: 0x38 / 255, blue: 0x39 / 255)
    static let inkLine = Color(red: 0x4B / 255, green: 0x48 / 255, blue: 0x49 / 255)
}

enum RootsSpace {
    static let xs: CGFloat = 4
    static let sm: CGFloat = 8
    static let md: CGFloat = 12
    static let lg: CGFloat = 16
    static let xl: CGFloat = 24
    static let xxl: CGFloat = 32
    static let xxxl: CGFloat = 48
    /// Side margin on the phone.
    static let margin: CGFloat = 20
}

enum RootsRadius {
    static let field: CGFloat = 8
    static let card: CGFloat = 16
    static let sheet: CGFloat = 28
}

/// PostScript names of the fonts in Resources/Fonts, registered through `UIAppFonts`.
enum RootsFont {
    /// Titan One: 32 pt and up, never running text.
    static func display(_ size: CGFloat, relativeTo style: Font.TextStyle = .largeTitle) -> Font {
        .custom("TitanOne", size: size, relativeTo: style)
    }

    /// Titan One at a fixed size: the giant poster number stops growing with Dynamic Type.
    static func displayFixed(_ size: CGFloat) -> Font { .custom("TitanOne", fixedSize: size) }

    static func body(_ size: CGFloat = 16, bold: Bool = false, relativeTo style: Font.TextStyle = .body) -> Font {
        .custom(bold ? "DMSans-Bold" : "DMSans-Regular", size: size, relativeTo: style)
    }

    static func offer(_ size: CGFloat = 28) -> Font { .custom("DMSerifDisplay-Regular", size: size, relativeTo: .title) }
    static func hand(_ size: CGFloat = 24) -> Font { .custom("PatrickHand-Regular", size: size, relativeTo: .title3) }

    // Named styles from the type table.
    static let title = display(44)
    static let poster = display(40)
    static let section = body(22, bold: true, relativeTo: .title2)
    static let bodyStrong = body(16, bold: true)
    static let regular = body(16)
    static let small = body(14, relativeTo: .subheadline)
    static let nav = body(12, bold: true, relativeTo: .caption)
}

/// One colour per card (01-design-system "Situação"). A ready reward is terracotta.
struct ProgramLook: Equatable {
    let field: Color
    let text: Color
    let mascot: Color
    let pose: MascotPose
    let isDark: Bool
    /// The poster line under the big number, two lines.
    let line: (String, String)
    let product: String

    static func == (lhs: ProgramLook, rhs: ProgramLook) -> Bool { lhs.product == rhs.product && lhs.isDark == rhs.isDark }

    static func of(_ program: ProgramBalance) -> ProgramLook {
        var look = base(program.kind)
        if let color = program.color { look = look.painted(color) }
        return look
    }

    static func base(_ kind: ProgramKind) -> ProgramLook {
        switch kind {
        case .coffee:
            ProgramLook(field: RootsColor.blush, text: RootsColor.ink, mascot: RootsColor.terracotta, pose: .run,
                        isDark: false, line: ("to", "your free one"), product: "ProductCoffee")
        case .bowl:
            ProgramLook(field: RootsColor.berry, text: RootsColor.onBerry, mascot: RootsColor.peach, pose: .zen,
                        isDark: true, line: ("to a", "small free açaí"), product: "ProductBowl")
        case .sandwich:
            ProgramLook(field: RootsColor.peach, text: RootsColor.ink, mascot: RootsColor.surface, pose: .dance,
                        isDark: false, line: ("to", "a free açaí"), product: "ProductSandwich")
        }
    }

    /// The colour an owner picked on PainelFidelidade (H13).
    func painted(_ color: ProgramColor) -> ProgramLook {
        switch color {
        case .berry:
            ProgramLook(field: RootsColor.berry, text: RootsColor.onBerry, mascot: RootsColor.peach, pose: pose,
                        isDark: true, line: line, product: product)
        case .peach:
            ProgramLook(field: RootsColor.peach, text: RootsColor.ink, mascot: RootsColor.surface, pose: pose,
                        isDark: false, line: line, product: product)
        case .blush:
            ProgramLook(field: RootsColor.blush, text: RootsColor.ink, mascot: RootsColor.terracotta, pose: pose,
                        isDark: false, line: line, product: product)
        }
    }

    static let reward = ProgramLook(field: RootsColor.terracotta, text: RootsColor.ink, mascot: RootsColor.surface,
                                    pose: .run, isDark: false, line: ("", ""), product: "ProductCoffee")
}

/// "1 regular coffee, free" → "coffee".
func rewardWord(_ reward: String) -> String {
    let trimmed = reward.replacingOccurrences(of: ", free", with: "", options: [.caseInsensitive])
        .trimmingCharacters(in: .whitespaces)
    return trimmed.split(separator: " ").last.map(String.init) ?? reward
}
