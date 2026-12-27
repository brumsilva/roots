import SwiftUI

// Components from the table in 01-design-system.md. Touch targets are 44 pt or more.

enum RootsButtonKind { case primary, secondary, text }

/// Main button: berry pill, 2 pt ink border, hard shadow; pressed it sinks 4 pt and loses the
/// shadow in 100 ms. Secondary: raised surface with an ink border. Text: no border.
struct RootsButtonStyle: ButtonStyle {
    var kind: RootsButtonKind = .primary
    var fill: Color = RootsColor.berry
    var foreground: Color = RootsColor.onBerry
    var fullWidth = true
    var small = false

    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        let pressed = configuration.isPressed
        let height: CGFloat = kind == .primary ? (small ? 48 : 56) : (kind == .secondary ? (small ? 44 : 52) : 44)
        configuration.label
            .font(RootsFont.body(small ? 16 : 18, bold: true))
            .lineLimit(2)
            .multilineTextAlignment(.center)
            .padding(.horizontal, kind == .text ? 8 : 24)
            .frame(maxWidth: fullWidth ? .infinity : nil, minHeight: height)
            .foregroundStyle(kind == .primary ? foreground : (kind == .text ? fill : RootsColor.ink))
            .background {
                switch kind {
                case .primary:
                    Capsule().fill(fill).overlay(Capsule().strokeBorder(RootsColor.ink, lineWidth: 2))
                case .secondary:
                    Capsule().fill(RootsColor.surfaceRaised).overlay(Capsule().strokeBorder(RootsColor.ink, lineWidth: 2))
                case .text:
                    Color.clear
                }
            }
            .background {
                if kind == .primary && isEnabled && !pressed {
                    Capsule().fill(RootsColor.ink).offset(y: 4)
                }
            }
            .offset(y: kind == .primary && pressed ? 4 : 0)
            .scaleEffect(kind != .primary && pressed ? 0.97 : 1)
            .opacity(isEnabled ? 1 : 0.5)
            .contentShape(Capsule())
            .animation(.easeOut(duration: 0.1), value: pressed)
    }
}

extension ButtonStyle where Self == RootsButtonStyle {
    static var rootsPrimary: RootsButtonStyle { RootsButtonStyle() }
    static var rootsSecondary: RootsButtonStyle { RootsButtonStyle(kind: .secondary) }
    static var rootsText: RootsButtonStyle { RootsButtonStyle(kind: .text, fullWidth: false) }
}

/// A button that keeps its width while busy and swaps the label (01-design-system "carregando").
struct BusyLabel: View {
    let title: String
    let busyTitle: String
    let busy: Bool
    var systemImage: String?

    var body: some View {
        ZStack {
            label(title).opacity(busy ? 0 : 1)
            label(busyTitle).opacity(busy ? 1 : 0)
        }
    }

    private func label(_ text: String) -> some View {
        HStack(spacing: 10) {
            if let systemImage { Image(systemName: systemImage) }
            Text(text)
        }
    }
}

/// Chip: 44 pt, line border; active in peach (or berry) with a check.
struct RootsChip: View {
    let title: String
    let isOn: Bool
    /// `tone="neutral"` in the handoff: berry when on. The Card screen passes peach.
    var activeFill: Color = RootsColor.berry
    var activeText: Color = RootsColor.onBerry
    var idleFill: Color = RootsColor.surfaceRaised
    var idleText: Color = RootsColor.ink
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                if isOn { Image(systemName: "checkmark").font(.system(size: 13, weight: .bold)) }
                Text(title).font(RootsFont.body(16, bold: true)).lineLimit(1)
            }
            .padding(.horizontal, 18)
            .frame(minHeight: 44)
            .foregroundStyle(isOn ? activeText : idleText)
            .background(Capsule().fill(isOn ? activeFill : idleFill))
            .overlay(Capsule().strokeBorder(isOn ? RootsColor.ink : RootsColor.line, lineWidth: 2))
            .contentShape(Capsule())
        }
        .buttonStyle(PressScale())
        .accessibilityAddTraits(isOn ? .isSelected : [])
    }
}

/// Text buttons and chips shrink to 0.97 when touched.
struct PressScale: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.easeOut(duration: 0.1), value: configuration.isPressed)
    }
}

/// Field: 48 pt, radius 8, label on top; the error sits under it in `error` and is read with it.
struct RootsField: View {
    let label: String
    @Binding var text: String
    var hint: String?
    var error: String?
    var secure = false
    var content: UITextContentType?
    var keyboard: UIKeyboardType = .default
    var capitalization: TextInputAutocapitalization = .sentences
    var submitLabel: SubmitLabel = .next
    /// Grey example text inside the field ("you@email.com", "Your password").
    var placeholder: String?
    var onSubmit: () -> Void = {}

    @FocusState private var focused: Bool
    /// A password can be shown to check what was typed (the eye button), and hidden again.
    @State private var revealed = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label).font(RootsFont.body(16, bold: true)).foregroundStyle(RootsColor.ink)
            HStack(spacing: 0) {
                Group {
                    if secure && !revealed {
                        SecureField("", text: $text, prompt: prompt)
                    } else {
                        TextField("", text: $text, prompt: prompt)
                            .keyboardType(secure ? .asciiCapable : keyboard)
                            .textInputAutocapitalization(secure ? .never : capitalization)
                    }
                }
                .textContentType(content)
                .autocorrectionDisabled(secure || keyboard == .emailAddress || content == .telephoneNumber)
                .submitLabel(submitLabel)
                .onSubmit(onSubmit)
                .focused($focused)
                .font(RootsFont.regular)
                .foregroundStyle(RootsColor.ink)
                .padding(.leading, 14)
                .padding(.trailing, secure ? 4 : 14)
                .frame(maxWidth: .infinity, minHeight: 48)
                .accessibilityLabel(label)
                .accessibilityHint(error ?? hint ?? "")
                if secure {
                    Button {
                        revealed.toggle()
                        // Keep the keyboard up when switching between the two field types.
                        focused = true
                    } label: {
                        Image(systemName: revealed ? "eye.slash" : "eye")
                            .font(.system(size: 17, weight: .semibold))
                            .foregroundStyle(RootsColor.inkMuted)
                            .frame(width: 48, height: 48)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(revealed ? "Hide password" : "Show password")
                }
            }
            .background(RoundedRectangle(cornerRadius: RootsRadius.field).fill(RootsColor.surfaceRaised))
            .overlay(
                RoundedRectangle(cornerRadius: RootsRadius.field)
                    .strokeBorder(error != nil ? RootsColor.error : (focused ? RootsColor.berry : RootsColor.fieldBorder),
                                  lineWidth: focused || error != nil ? 2.5 : 2)
            )
            if let error {
                Label(error, systemImage: "exclamationmark.circle")
                    .font(RootsFont.small)
                    .foregroundStyle(RootsColor.error)
            } else if let hint {
                Text(hint).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
            }
        }
    }

    private var prompt: Text? {
        placeholder.map { Text($0).foregroundStyle(RootsColor.inkMuted) }
    }
}

/// Switch: 52 × 32, on in peach.
struct RootsToggleStyle: ToggleStyle {
    func makeBody(configuration: Configuration) -> some View {
        Button {
            configuration.isOn.toggle()
        } label: {
            HStack(alignment: .center, spacing: 16) {
                configuration.label.frame(maxWidth: .infinity, alignment: .leading)
                ZStack(alignment: configuration.isOn ? .trailing : .leading) {
                    Capsule().fill(configuration.isOn ? RootsColor.peach : RootsColor.surfaceRaised)
                        .overlay(Capsule().strokeBorder(RootsColor.ink, lineWidth: 2))
                    Circle().fill(RootsColor.ink).frame(width: 20, height: 20).padding(.horizontal, 6)
                }
                .frame(width: 52, height: 32)
                .animation(.spring(response: 0.25, dampingFraction: 0.8), value: configuration.isOn)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isToggle)
        .accessibilityValue(configuration.isOn ? "On" : "Off")
    }
}

/// Notice: radius 16, blush. Errors are announced (role alert).
struct Notice: View {
    let text: String
    var isError = false
    var systemImage: String?

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            if let systemImage { Image(systemName: systemImage).font(.system(size: 17, weight: .semibold)) }
            Text(text).font(RootsFont.regular).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
        }
        .foregroundStyle(isError ? RootsColor.error : RootsColor.ink)
        .padding(16)
        .background(RoundedRectangle(cornerRadius: RootsRadius.card).fill(RootsColor.blush))
        .overlay(
            RoundedRectangle(cornerRadius: RootsRadius.card)
                .strokeBorder(isError ? RootsColor.error : Color.clear, lineWidth: 2)
        )
        .accessibilityElement(children: .combine)
        .onAppear {
            if isError { AccessibilityNotification.Announcement(text).post() }
        }
    }
}

/// Round 44 pt icon button with an ink border (back, close).
struct CircleIconButton: View {
    let systemImage: String
    let label: String
    var fill: Color = RootsColor.surfaceRaised
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: systemImage)
                .font(.system(size: 18, weight: .semibold))
                .foregroundStyle(RootsColor.ink)
                .frame(width: 44, height: 44)
                .background(Circle().fill(fill))
                .overlay(Circle().strokeBorder(RootsColor.ink, lineWidth: 2))
        }
        .buttonStyle(PressScale())
        .accessibilityLabel(label)
    }
}

/// Section title (DM Sans 700, 22).
struct SectionTitle: View {
    let text: String
    var color: Color = RootsColor.ink

    init(_ text: String, color: Color = RootsColor.ink) {
        self.text = text
        self.color = color
    }

    var body: some View {
        Text(text)
            .font(RootsFont.section)
            .foregroundStyle(color)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
    }
}

/// A row on the cream content: title, optional detail and trailing view, divided by 2 pt lines.
struct RootsRow<Trailing: View>: View {
    let title: String
    var detail: String?
    @ViewBuilder var trailing: () -> Trailing

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(RootsFont.bodyStrong).foregroundStyle(RootsColor.ink)
                if let detail { Text(detail).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted) }
            }
            Spacer(minLength: 8)
            trailing()
        }
        .padding(.vertical, 14)
        .frame(minHeight: 56)
        .overlay(alignment: .bottom) { Rectangle().fill(RootsColor.line).frame(height: 2) }
    }
}

extension RootsRow where Trailing == EmptyView {
    init(title: String, detail: String? = nil) {
        self.init(title: title, detail: detail) { EmptyView() }
    }
}
