import CoreImage.CIFilterBuiltins
import PassKit
import SwiftUI

/// Cartao: the QR the team scans, the three cards and Wallet (and StNoWallet).
struct MemberCardView: View {
    @Environment(AppModel.self) private var model
    let isVisible: Bool
    @State private var selected: String?
    @State private var showHistory = false

    var body: some View {
        ScrollView {
            if let profile = model.profile {
                content(profile)
            }
        }
        .scrollIndicators(.hidden)
        .background(RootsColor.berry.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        .navigationDestination(isPresented: $showHistory) { HistoryView() }
        // With the QR on screen, check every 3 s for 3 minutes so a new stamp shows at once
        // even without push (03-animacoes "Quando ela abre").
        .task(id: isVisible) {
            guard isVisible else { return }
            let started = Date.now
            while !Task.isCancelled && Date.now.timeIntervalSince(started) < 180 {
                try? await Task.sleep(for: .seconds(3))
                if Task.isCancelled { break }
                await model.refresh()
            }
        }
        .onChange(of: isVisible) { _, visible in ScreenBrightness.boost(visible) }
        .onDisappear { ScreenBrightness.boost(false) }
        .onAppear { if isVisible { ScreenBrightness.boost(true) } }
    }

    @ViewBuilder
    private func content(_ profile: CustomerProfile) -> some View {
        let programs = profile.member.programs
        let program = programs.first { $0.id == selected } ?? programs.first
        VStack(alignment: .leading, spacing: 18) {
            HStack {
                Wordmark(color: RootsColor.onBerry, height: 30)
                Spacer()
                Button("History") { showHistory = true }
                    .buttonStyle(RootsButtonStyle(kind: .secondary, fullWidth: false, small: true))
            }

            VStack(spacing: 10) {
                QRCodeView(code: profile.member.memberCode)
                    .frame(width: 208, height: 208)
                    .accessibilityLabel("Your Roots code. Show it at the counter.")
                Text(profile.fullName)
                    .font(RootsFont.body(26, bold: true, relativeTo: .title))
                    .foregroundStyle(RootsColor.ink)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                Text("Pay first, then show this code.").font(RootsFont.small).foregroundStyle(RootsColor.ink)
                // If the scan fails, the team types this (spaces are ignored at the counter).
                Text(Format.groupedCode(profile.member.memberCode))
                    .font(.system(size: 16, weight: .bold, design: .monospaced))
                    .kerning(0.6)
                    .foregroundStyle(RootsColor.ink)
                    .multilineTextAlignment(.center)
                    .textSelection(.enabled)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 8)
                    .background(Capsule().fill(RootsColor.surface))
                    .accessibilityLabel("Your code: \(profile.member.memberCode.map(String.init).joined(separator: " "))")
            }
            .padding(.top, 24)
            .padding(.bottom, 14)
            .padding(.horizontal, 20)
            .frame(maxWidth: .infinity)
            .background(RoundedRectangle(cornerRadius: RootsRadius.sheet).fill(RootsColor.qrWhite))
            .overlay(alignment: .top) {
                Mascot(pose: .zen, color: RootsColor.peach, height: 94, motion: .float).offset(y: -87)
            }
            .padding(.top, 22)

            HStack(spacing: 8) {
                ForEach(programs) { item in
                    RootsChip(title: item.name, isOn: item.id == program?.id, activeFill: RootsColor.peach, activeText: RootsColor.ink) { selected = item.id }
                }
            }
            .accessibilityElement(children: .contain)
            .accessibilityLabel("Loyalty card")

            if let program {
                VStack(alignment: .leading, spacing: 14) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(program.reward).font(RootsFont.body(18, bold: true)).foregroundStyle(RootsColor.onBerry)
                        Spacer()
                        Text(program.isRewardReady ? "\(program.ready) ready" : "\(program.progress) of \(program.stampsRequired)")
                            .font(RootsFont.small).monospacedDigit().foregroundStyle(RootsColor.onBerry)
                    }
                    StampGrid(filled: program.isRewardReady ? program.stampsRequired : program.progress,
                              goal: program.stampsRequired, color: RootsColor.onBerry)
                        .id(program.id)
                }
            }

            WalletButtons(memberId: profile.member.id)
            TabBarSpacer()
        }
        .padding(.horizontal, RootsSpace.margin)
        .padding(.top, 8)
    }
}

/// The QR on white, ECC M, crisp at any size (CoreImage, no dependency).
struct QRCodeView: View {
    let code: String

    var body: some View {
        if let image = QRCode.image(for: code) {
            Image(uiImage: image).interpolation(.none).resizable().scaledToFit()
        } else {
            RootsColor.qrWhite
        }
    }
}

enum QRCode {
    static func image(for text: String) -> UIImage? {
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(text.utf8)
        filter.correctionLevel = "M"
        guard let output = filter.outputImage else { return nil }
        // Ink modules (#282627) on white.
        let colored = output.applyingFilter("CIFalseColor", parameters: [
            "inputColor0": CIColor(red: 0x28 / 255, green: 0x26 / 255, blue: 0x27 / 255),
            "inputColor1": CIColor.white,
        ])
        let scaled = colored.transformed(by: CGAffineTransform(scaleX: 12, y: 12))
        guard let cg = CIContext().createCGImage(scaled, from: scaled.extent) else { return nil }
        return UIImage(cgImage: cg)
    }
}

/// Full brightness while the QR is on screen, back to the user's level after.
enum ScreenBrightness {
    private static var saved: CGFloat?

    static func boost(_ on: Bool) {
        let screen = UIScreen.main
        if on {
            if saved == nil { saved = screen.brightness }
            screen.brightness = 1
        } else if let level = saved {
            screen.brightness = level
            saved = nil
        }
    }
}

/// "Apple Wallet" and "Google Wallet", or the StNoWallet line when neither is set up.
struct WalletButtons: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openURL) private var openURL
    let memberId: String
    @State private var pass: PKPass?
    @State private var busy = false
    @State private var error: String?

    static let noWallet = "Wallet isn’t set up for this shop yet. This card and its QR already work at the counter."

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if model.wallet.appleAvailable || model.wallet.google {
                HStack(spacing: 12) {
                    if model.wallet.appleAvailable {
                        Button("Apple Wallet") { Task { await addApple() } }.buttonStyle(.rootsSecondary)
                    }
                    if model.wallet.google {
                        Button("Google Wallet") { Task { await addGoogle() } }.buttonStyle(.rootsSecondary)
                    }
                }
                .disabled(busy)
            } else {
                Text(Self.noWallet).font(RootsFont.small).foregroundStyle(RootsColor.onBerry)
            }
            if let error { Notice(text: error, isError: true) }
        }
        .sheet(item: $pass) { pass in AddPassView(pass: pass).ignoresSafeArea() }
    }

    private func addApple() async {
        busy = true
        defer { busy = false }
        error = nil
        do {
            if model.wallet.apple {
                let data = try await model.api.applePass(memberId: memberId)
                pass = try PKPass(data: data)
            } else {
                openURL(try await model.api.hostedApplePassURL(memberId: memberId))
            }
        } catch {
            self.error = APIError.message(for: error)
        }
    }

    private func addGoogle() async {
        busy = true
        defer { busy = false }
        error = nil
        do {
            openURL(try await model.api.googleWalletURL(memberId: memberId))
        } catch {
            self.error = APIError.message(for: error)
        }
    }
}

extension PKPass: @retroactive Identifiable {
    public var id: String { serialNumber }
}

/// PassKit's own "Add to Apple Wallet" sheet.
struct AddPassView: UIViewControllerRepresentable {
    let pass: PKPass

    func makeUIViewController(context: Context) -> UIViewController {
        PKAddPassesViewController(pass: pass) ?? UIViewController()
    }

    func updateUIViewController(_ controller: UIViewController, context: Context) {}
}

/// Atividade (StHistEmpty, StHistError): everything in and out of the cards.
struct HistoryView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var events: [CustomerEvent]?
    @State private var failed = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                PosterHeader(field: RootsColor.terracotta, title: "History", line: "Everything in and out of your cards.",
                             pose: .walk, mascotColor: RootsColor.surface, mascotHeight: 110) {
                    BackLabel(text: "Card") { dismiss() }
                }
                Group {
                    if failed {
                        VStack(alignment: .leading, spacing: 14) {
                            Notice(text: "We couldn’t load your history. Your stamps are safe. Check your connection and try again.", isError: true)
                            Button("Try again") { Task { await load() } }
                                .buttonStyle(RootsButtonStyle(kind: .secondary, fullWidth: false))
                        }
                    } else if let events {
                        if events.isEmpty {
                            VStack(spacing: 12) {
                                Mascot(pose: .walk, color: RootsColor.berry, height: 150)
                                Text("No stamps yet").font(RootsFont.display(36)).foregroundStyle(RootsColor.ink)
                                Text("Your first coffee, bowl or sandwich will show up here.")
                                    .font(RootsFont.regular).foregroundStyle(RootsColor.inkMuted)
                                    .multilineTextAlignment(.center).frame(maxWidth: 260)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 24)
                        } else {
                            LazyVStack(spacing: 0) {
                                ForEach(events) { event in row(event) }
                            }
                            Text("Something off? Talk to the team at the counter. Nothing is erased: a fix goes in as a new line.")
                                .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted).padding(.top, 16)
                        }
                    } else {
                        Text("Loading your history…").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                    }
                }
                .padding(.horizontal, RootsSpace.margin)
                .padding(.top, 8)
                TabBarSpacer()
            }
        }
        .background(RootsColor.surface)
        .background(alignment: .top) { RootsColor.terracotta.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
        .refreshable { await load() }
        .task { if events == nil { await load() } }
    }

    private func load() async {
        failed = false
        do {
            events = try await model.api.activity()
        } catch {
            failed = true
        }
    }

    private func row(_ event: CustomerEvent) -> some View {
        let program = model.member?.program(event.programId)
        let (title, line) = describe(event, program)
        return HStack(alignment: .top, spacing: 12) {
            Text(signed(event.stampsDelta))
                .font(RootsFont.body(22, bold: true)).monospacedDigit()
                .frame(width: 48, alignment: .leading)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(RootsFont.body(18, bold: true))
                Text(line).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
            }
            Spacer(minLength: 8)
            VStack(alignment: .trailing, spacing: 2) {
                Text(Format.dayMonth(event.createdAt)).font(RootsFont.small)
                if let after = event.balanceAfter {
                    Text("balance \(max(0, after))").font(RootsFont.small).monospacedDigit().foregroundStyle(RootsColor.inkMuted)
                }
            }
        }
        .foregroundStyle(RootsColor.ink)
        .padding(.vertical, 14)
        .overlay(alignment: .bottom) { Rectangle().fill(RootsColor.line).frame(height: 2) }
        .accessibilityElement(children: .combine)
    }

    private func describe(_ event: CustomerEvent, _ program: ProgramBalance?) -> (String, String) {
        let word = program?.word ?? "stamp"
        let served = event.staffName.map { ", with \($0)" } ?? ""
        let time = Format.time(event.createdAt)
        switch event.eventType {
        case .purchase:
            let title = event.stampsDelta == 1 ? word.prefix(1).uppercased() + word.dropFirst() : Plural.count(event.stampsDelta, word)
            return (title, time + served)
        case .redemption:
            return ("Free \(program.map { rewardWord($0.reward) } ?? word)", time + served)
        case .adjustment:
            return ("Correction", event.note ?? time)
        }
    }

    private func signed(_ delta: Int) -> String { delta > 0 ? "+\(delta)" : "−\(abs(delta))" }
}
