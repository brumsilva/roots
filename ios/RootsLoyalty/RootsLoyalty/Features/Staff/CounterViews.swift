import AVFoundation
import SwiftUI
import VisionKit

/// The Scan tab: Scan → Confirm → Done → Fix the balance.
struct CounterFlow: View {
    @Bindable var counter: CounterModel

    var body: some View {
        Group {
            switch counter.step {
            case .scan:
                ScanView(counter: counter)
            case .confirm(let member):
                ConfirmView(counter: counter, member: member)
            case .done(let member, let title, let line):
                DoneView(counter: counter, member: member, title: title, line: line)
            case .adjust(let member):
                AdjustView(counter: counter, member: member)
            }
        }
        .animation(.easeInOut(duration: 0.18), value: counter.step)
    }
}

// MARK: - Scan (BtDenied, BtNoScan, BtNotFound)

struct ScanView: View {
    @Bindable var counter: CounterModel
    @State private var typed = ""
    @State private var camera: CameraState = .starting
    @FocusState private var typing: Bool

    enum CameraState { case starting, scanning, denied, unsupported }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                HStack(alignment: .center) {
                    Text("Scan").font(RootsFont.display(44)).accessibilityAddTraits(.isHeader)
                    Spacer()
                    Text(counter.role.rawValue.capitalizedFirst).font(RootsFont.small)
                }
                viewfinder
                    .padding(.top, 34)

                VStack(alignment: .leading, spacing: 8) {
                    Text("Or type the code").font(RootsFont.bodyStrong)
                    HStack(alignment: .bottom, spacing: 8) {
                        TextField("", text: $typed, prompt: Text("e.g. 7kQ2vX9p").foregroundStyle(RootsColor.inkMuted))
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .focused($typing)
                            .submitLabel(.search)
                            .onSubmit { Task { await counter.find(typed) } }
                            .font(RootsFont.regular)
                            .foregroundStyle(RootsColor.ink)
                            .padding(.horizontal, 14)
                            .frame(minHeight: 48)
                            .background(RoundedRectangle(cornerRadius: RootsRadius.field).fill(RootsColor.surfaceRaised))
                            .overlay(RoundedRectangle(cornerRadius: RootsRadius.field).strokeBorder(RootsColor.fieldBorder, lineWidth: 2))
                            .accessibilityLabel("Card code")
                        // Always cream (BalcaoEscanear); with nothing typed it puts the cursor in the field.
                        Button("Find") {
                            if typed.trimmingCharacters(in: .whitespaces).isEmpty { typing = true; return }
                            Task { await counter.find(typed) }
                        }
                        .buttonStyle(RootsButtonStyle(kind: .secondary, fullWidth: false, small: true))
                        .frame(minHeight: 48)
                        .disabled(counter.looking)
                    }
                }
                if counter.notFound {
                    Notice(text: "No card with that code. Check it and scan again.")
                        .onAppear { AccessibilityNotification.Announcement("No card with that code.").post() }
                }

                if !counter.latest.isEmpty {
                    VStack(alignment: .leading, spacing: 0) {
                        Text("Latest").font(RootsFont.section).padding(.bottom, 6)
                        ForEach(Array(counter.latest.enumerated()), id: \.element.id) { index, item in
                            HStack {
                                Text(item.who)
                                Spacer()
                                Text("\(item.what), \(Format.time(item.at))")
                            }
                            .font(RootsFont.small)
                            .padding(.vertical, 10)
                            .overlay(alignment: .top) {
                                if index > 0 { Rectangle().fill(RootsColor.inkLine).frame(height: 2) }
                            }
                        }
                    }
                }
                TabBarSpacer()
            }
            .foregroundStyle(RootsColor.surface)
            .padding(.horizontal, RootsSpace.margin)
            .padding(.top, 8)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(RootsColor.ink.ignoresSafeArea())
        .task { await prepareCamera() }
    }

    private var title: String {
        if counter.looking { return "Finding the card…" }
        switch camera {
        case .denied: return "Camera access is off"
        case .unsupported: return "This phone can’t scan codes"
        case .starting, .scanning: return "Point at the customer’s QR"
        }
    }

    private var detail: String? {
        switch camera {
        case .denied: "Allow the camera in Settings, or type the code below."
        case .unsupported: "Type the code from the customer’s card below."
        case .starting, .scanning: nil
        }
    }

    /// Frame corners only while the camera can read (source/BalcaoEscanear `moldura`).
    private var showsCorners: Bool { camera == .starting || camera == .scanning }

    @ViewBuilder
    private var viewfinder: some View {
        ZStack {
            RoundedRectangle(cornerRadius: RootsRadius.sheet).fill(RootsColor.inkRaised)
            if camera == .scanning {
                QRScannerView { code in
                    guard !counter.looking else { return }
                    UIImpactFeedbackGenerator(style: .light).impactOccurred()
                    Task { await counter.find(code) }
                }
                .clipShape(RoundedRectangle(cornerRadius: RootsRadius.sheet))
            }
            if showsCorners { ScanCorners().padding(.horizontal, 44).padding(.vertical, 30) }
            VStack(spacing: 8) {
                if camera == .denied || camera == .unsupported {
                    Image(systemName: "camera").font(.system(size: 26, weight: .regular))
                }
                Text(title).font(RootsFont.body(18, bold: true))
                if let detail { Text(detail).font(RootsFont.small) }
                if camera == .denied {
                    Button("Open settings") {
                        if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
                    }
                    .buttonStyle(RootsButtonStyle(kind: .secondary, fullWidth: false, small: true))
                    .padding(.top, 4)
                }
            }
            .multilineTextAlignment(.center)
            .foregroundStyle(RootsColor.surface)
            .padding(.horizontal, 44)
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.updatesFrequently)
        }
        .frame(height: 270)
        .overlay(alignment: .top) {
            Mascot(pose: .zen, color: RootsColor.peach, height: 96, motion: .float)
                .offset(x: 12, y: -89)
                .allowsHitTesting(false)
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Camera")
    }

    private func prepareCamera() async {
        guard DataScannerViewController.isSupported else { camera = .unsupported; return }
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized:
            camera = DataScannerViewController.isAvailable ? .scanning : .unsupported
        case .notDetermined:
            let granted = await AVCaptureDevice.requestAccess(for: .video)
            camera = granted ? .scanning : .denied
        default:
            camera = .denied
        }
    }
}

/// The four peach corners of the viewfinder: 44 pt, 4 pt line, radius 16.
struct ScanCorners: View {
    var body: some View {
        GeometryReader { proxy in
            let size: CGFloat = 44
            ZStack {
                corner.position(x: size / 2, y: size / 2)
                corner.rotationEffect(.degrees(90)).position(x: proxy.size.width - size / 2, y: size / 2)
                corner.rotationEffect(.degrees(-90)).position(x: size / 2, y: proxy.size.height - size / 2)
                corner.rotationEffect(.degrees(180)).position(x: proxy.size.width - size / 2, y: proxy.size.height - size / 2)
            }
        }
        .accessibilityHidden(true)
    }

    private var corner: some View {
        CornerShape().stroke(RootsColor.peach, lineWidth: 4).frame(width: 44, height: 44)
    }
}

/// Top-left corner: down the left edge, round the 16 pt radius, along the top.
nonisolated struct CornerShape: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        let inset: CGFloat = 2
        path.move(to: CGPoint(x: inset, y: rect.maxY))
        path.addLine(to: CGPoint(x: inset, y: 16 + inset))
        path.addArc(center: CGPoint(x: 16 + inset, y: 16 + inset), radius: 16, startAngle: .degrees(180), endAngle: .degrees(270), clockwise: false)
        path.addLine(to: CGPoint(x: rect.maxX, y: inset))
        return path
    }
}

/// VisionKit's live QR reader. Spec §7.2 `QRScannerView`.
struct QRScannerView: UIViewControllerRepresentable {
    let onCode: (String) -> Void

    func makeUIViewController(context: Context) -> DataScannerViewController {
        let scanner = DataScannerViewController(
            recognizedDataTypes: [.barcode(symbologies: [.qr])],
            qualityLevel: .fast,
            recognizesMultipleItems: false,
            isHighFrameRateTrackingEnabled: false,
            isHighlightingEnabled: true
        )
        scanner.delegate = context.coordinator
        try? scanner.startScanning()
        return scanner
    }

    func updateUIViewController(_ controller: DataScannerViewController, context: Context) {
        context.coordinator.onCode = onCode
    }

    static func dismantleUIViewController(_ controller: DataScannerViewController, coordinator: Coordinator) {
        controller.stopScanning()
    }

    func makeCoordinator() -> Coordinator { Coordinator(onCode: onCode) }

    final class Coordinator: NSObject, DataScannerViewControllerDelegate {
        var onCode: (String) -> Void
        private var last: (String, Date)?

        init(onCode: @escaping (String) -> Void) { self.onCode = onCode }

        func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) {
            for item in addedItems {
                guard case .barcode(let barcode) = item, let value = barcode.payloadStringValue else { continue }
                // The same code twice within 3 s is the same customer.
                if let last, last.0 == value, Date.now.timeIntervalSince(last.1) < 3 { continue }
                last = (value, .now)
                onCode(Self.code(from: value))
            }
        }

        /// The QR holds the member code; a /card/<code> link also works.
        static func code(from value: String) -> String {
            if let url = URL(string: value), url.pathComponents.count >= 3, url.pathComponents[1] == "card" {
                return url.pathComponents[2]
            }
            return value
        }
    }
}

// MARK: - Confirm (BtReward, BtRedeemed, BtFailed)

struct ConfirmView: View {
    @Bindable var counter: CounterModel
    let member: StaffMemberView

    private struct Tile { let title: String; let field: Color }
    private func tile(_ id: String) -> Tile {
        switch id {
        case "bowl": Tile(title: "Bowl", field: RootsColor.lilac)
        case "sandwich": Tile(title: "Sandwich", field: RootsColor.peach)
        default: Tile(title: "Coffee", field: RootsColor.blush)
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    PosterHeader(field: RootsColor.terracotta, title: member.displayName, line: member.memberSince,
                                 pose: .dance, mascotColor: RootsColor.surface, mascotHeight: 100) {
                        BackLabel(text: "Scan") { counter.next() }
                    }
                    VStack(alignment: .leading, spacing: 18) {
                        ForEach(member.programs.filter(\.isRewardReady)) { program in
                            HStack(spacing: 12) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(CounterModel.freeName(program.reward)).font(RootsFont.body(18, bold: true))
                                    Text("From the \(program.word) card").font(RootsFont.small)
                                }
                                Spacer()
                                Button("Redeem") { Task { await counter.redeem(member, program: program) } }
                                    .buttonStyle(RootsButtonStyle(kind: .secondary, fullWidth: false, small: true))
                                    .disabled(counter.busy)
                            }
                            .foregroundStyle(RootsColor.ink)
                            .padding(.horizontal, 16).padding(.vertical, 14)
                            .background(RoundedRectangle(cornerRadius: RootsRadius.card).fill(RootsColor.peach))
                        }

                        Text("What did they get?").font(RootsFont.section).foregroundStyle(RootsColor.ink)
                            .accessibilityAddTraits(.isHeader)
                        HStack(alignment: .top, spacing: 12) {
                            ForEach(member.programs) { program in productColumn(program) }
                        }
                        if counter.role.canAdjust {
                            Button("Fix the balance") { counter.openAdjust(member) }
                                .buttonStyle(RootsButtonStyle(kind: .text, fill: RootsColor.berry, fullWidth: false, small: true))
                        } else {
                            Button("Fix the balance") { counter.openAdjust(member) }
                                .buttonStyle(RootsButtonStyle(kind: .text, fill: RootsColor.inkMuted, fullWidth: false, small: true))
                        }
                    }
                    .padding(.horizontal, RootsSpace.margin)
                }
            }
            VStack(alignment: .leading, spacing: 12) {
                if let failed = counter.failed { Notice(text: failed, isError: true) }
                Text("Confirm only after payment.").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                Button { Task { await counter.confirm(member) } } label: {
                    BusyLabel(title: label, busyTitle: "Adding…", busy: counter.busy)
                }
                .buttonStyle(.rootsPrimary)
                .disabled(counter.busy || counter.total == 0)
            }
            .padding(.horizontal, RootsSpace.margin)
            .padding(.top, 14)
            .padding(.bottom, 12)
            .background(RootsColor.surface)
            .overlay(alignment: .top) { Rectangle().fill(RootsColor.line).frame(height: 2) }
        }
        .background(RootsColor.surface)
        .background(alignment: .top) { RootsColor.terracotta.frame(height: 300).ignoresSafeArea() }
    }

    private var label: String {
        if counter.failed != nil { return "Try again" }
        if counter.total == 0 { return "Pick an item" }
        return "Add \(counter.total) stamp\(counter.total == 1 ? "" : "s")"
    }

    /// One third of the row: tap the tile to add one; the minus sits under it, off at 0.
    private func productColumn(_ program: ProgramBalance) -> some View {
        let info = tile(program.id)
        let count = counter.counts[program.id] ?? 0
        return VStack(spacing: 12) {
            Button {
                counter.setCount(program.id, count + 1)
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
            } label: {
                VStack(spacing: 8) {
                    Image(ProgramLook.of(program).product).resizable().frame(width: 60, height: 60)
                    Text(info.title).font(RootsFont.body(17, bold: true)).lineLimit(1).minimumScaleFactor(0.8)
                    Text(program.isRewardReady ? "\(program.ready) ready" : "\(program.progress) of \(program.stampsRequired)")
                        .font(RootsFont.small).monospacedDigit()
                }
                .foregroundStyle(RootsColor.ink)
                .frame(maxWidth: .infinity, minHeight: 150)
                .background(RoundedRectangle(cornerRadius: RootsRadius.card).fill(info.field))
                .overlay(RoundedRectangle(cornerRadius: RootsRadius.card).strokeBorder(RootsColor.ink, lineWidth: 2))
                .background(RoundedRectangle(cornerRadius: RootsRadius.card).fill(RootsColor.ink).offset(y: 4))
            }
            .buttonStyle(PressScale())
            .accessibilityLabel("Add one \(info.title)")
            .accessibilityValue("\(count) in this sale. \(program.progress) of \(program.stampsRequired) on the card")
            HStack {
                Button { counter.setCount(program.id, count - 1) } label: {
                    Image(systemName: "minus").font(.system(size: 18, weight: .semibold))
                        .frame(width: 44, height: 44)
                        .background(Circle().fill(count > 0 ? RootsColor.surfaceRaised : .clear))
                        .overlay(Circle().strokeBorder(count > 0 ? RootsColor.ink : RootsColor.fieldBorder.opacity(0.5), lineWidth: 2))
                        .foregroundStyle(count > 0 ? RootsColor.ink : RootsColor.fieldBorder.opacity(0.6))
                }
                .buttonStyle(PressScale())
                .disabled(count == 0)
                .accessibilityLabel("Remove one \(info.title)")
                Spacer(minLength: 4)
                Text("\(count)").font(RootsFont.displayFixed(36)).monospacedDigit().foregroundStyle(RootsColor.ink)
                    .accessibilityHidden(true)
                Spacer(minLength: 0)
            }
        }
        .frame(maxWidth: .infinity)
    }
}

// MARK: - Done

struct DoneView: View {
    @Bindable var counter: CounterModel
    let member: StaffMemberView
    let title: String
    let line: String

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                // Shorter than the customer's StampIn on purpose: the team sees it all day.
                ZStack {
                    Image("Splash").renderingMode(.template).resizable().aspectRatio(360 / 116, contentMode: .fit)
                        .frame(width: 320).foregroundStyle(RootsColor.berry).offset(y: 120)
                    Mascot(pose: .dance, color: RootsColor.terracotta, height: 230, motion: .dance)
                }
                .frame(maxWidth: .infinity)
                .frame(height: 300)
                Text(title).font(RootsFont.display(60)).foregroundStyle(RootsColor.ink)
                    .lineLimit(2).minimumScaleFactor(0.6)
                    .accessibilityAddTraits(.isHeader)
                Text(line).font(RootsFont.regular).foregroundStyle(RootsColor.ink)
                    .fixedSize(horizontal: false, vertical: true)
                if let failed = counter.failed { Notice(text: failed, isError: true) }
                ForEach(member.programs.filter(\.isRewardReady)) { program in
                    Button(program.id == "coffee" ? "Redeem free coffee"
                           : "Redeem \(CounterModel.freeName(program.reward).replacingOccurrences(of: "Free ", with: "")), \(program.word) card") {
                        Task { await counter.redeem(member, program: program) }
                    }
                    .buttonStyle(.rootsPrimary)
                    .disabled(counter.busy)
                }
                Button("Next customer") { counter.next() }.buttonStyle(.rootsSecondary)
                Text("Made a mistake? A manager can fix the balance, with a reason.")
                    .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                TabBarSpacer()
            }
            .padding(.horizontal, RootsSpace.margin)
        }
        .background(RootsColor.blush.ignoresSafeArea())
        .onAppear { AccessibilityNotification.Announcement("\(title). \(line)").post() }
    }
}

// MARK: - Fix the balance (BtNoAdj)

struct AdjustView: View {
    @Bindable var counter: CounterModel
    let member: StaffMemberView
    @State private var program = "coffee"
    @State private var delta = 1
    @State private var note = ""

    var body: some View {
        let selected = member.programs.first { $0.id == program } ?? member.programs.first
        let balance = max(0, selected?.balance ?? 0)
        let short = note.trimmingCharacters(in: .whitespaces).count < 3
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                PosterHeader(field: RootsColor.peach, title: "Fix the balance", line: "Goes into the history with your name.",
                             pose: .waiter, mascotColor: RootsColor.berry, mascotHeight: 92) {
                    BackLabel(text: member.displayName) { counter.backToConfirm(member) }
                }
                VStack(alignment: .leading, spacing: 18) {
                    if !counter.role.canAdjust {
                        Notice(text: "Only a manager can change a balance. Ask the manager on shift.")
                        Button("Back to the card") { counter.backToConfirm(member) }.buttonStyle(.rootsSecondary)
                    } else {
                        Text("Which card").font(RootsFont.bodyStrong)
                        HStack(spacing: 8) {
                            ForEach(member.programs) { item in
                                RootsChip(title: item.name, isOn: item.id == selected?.id) { program = item.id }
                            }
                        }
                        HStack(spacing: 18) {
                            CircleIconButton(systemImage: "minus", label: "One stamp less") {
                                delta = max(-20, delta - 1 == 0 ? -1 : delta - 1)
                            }
                            Text(delta > 0 ? "+\(delta)" : "−\(abs(delta))")
                                .font(RootsFont.displayFixed(48)).monospacedDigit().frame(minWidth: 90)
                            CircleIconButton(systemImage: "plus", label: "One stamp more") {
                                delta = min(20, delta + 1 == 0 ? 1 : delta + 1)
                            }
                        }
                        .frame(maxWidth: .infinity)
                        Text("From \(balance) to \(max(0, balance + delta))").font(RootsFont.regular).monospacedDigit()
                            .frame(maxWidth: .infinity)
                        RootsField(label: "Reason", text: $note, hint: "e.g. Scanner failed, receipt checked")
                        if let failed = counter.failed { Notice(text: failed, isError: true) }
                        Button {
                            Task { await counter.adjust(member, program: selected?.id ?? program, delta: delta, note: note.trimmingCharacters(in: .whitespaces)) }
                        } label: {
                            BusyLabel(title: counter.adjustSaved ? "Saved to the history" : (short ? "Add a reason to save" : "Save the fix"),
                                      busyTitle: "Saving…", busy: counter.busy)
                        }
                        .buttonStyle(.rootsPrimary)
                        .disabled(short || counter.busy || counter.adjustSaved)
                    }
                }
                .foregroundStyle(RootsColor.ink)
                .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .background(RootsColor.surface)
        .background(alignment: .top) { RootsColor.peach.frame(height: 300).ignoresSafeArea() }
        .onAppear { program = member.programs.first?.id ?? "coffee" }
        .onChange(of: note) { _, _ in if counter.adjustSaved { counter.openAdjust(member) } }
    }
}
