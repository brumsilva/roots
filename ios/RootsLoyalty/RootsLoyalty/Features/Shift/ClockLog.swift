import SwiftUI

/// "My clock log" on Shift: the last two weeks of punches with where each was made, and the whole
/// history as a PDF in the Roots design.
struct ClockLogSection: View {
    @Environment(AppModel.self) private var model
    /// Changes after every punch, so the list reloads.
    let reload: String

    @State private var days: [ClockDay]?
    @State private var problem: String?
    @State private var exporting = false
    @State private var file: URL?

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle("My clock log")
            if let problem { Notice(text: problem, isError: true) }
            if let days {
                if days.isEmpty {
                    Text("Nothing yet. Every clock in, break and clock out shows up here, with where it was.")
                        .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                } else {
                    ForEach(days.prefix(7)) { day in ClockDayCard(day: day) }
                    Text("The last two weeks. The PDF has everything.").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                }
            } else if problem == nil {
                ProgressView().tint(RootsColor.berry).frame(maxWidth: .infinity, minHeight: 60)
            }
            Button { Task { await export() } } label: {
                BusyLabel(title: "Download my log (PDF)", busyTitle: "Making your PDF…", busy: exporting)
            }
            .buttonStyle(.rootsSecondary)
            .disabled(exporting)
        }
        .task(id: reload) {
            await load()
            #if DEBUG
            // Simulator checks: ROOTS_DEBUG_PDF=1 writes the PDF once, in the app's tmp folder.
            if ProcessInfo.processInfo.environment["ROOTS_DEBUG_PDF"] == "1", file == nil { await export() }
            #endif
        }
        .sheet(isPresented: Binding(get: { file != nil }, set: { if !$0 { file = nil } })) {
            if let file { ShareSheet(items: [file]).ignoresSafeArea() }
        }
    }

    private func load() async {
        do {
            let to = Date().addingTimeInterval(60)
            let response = try await model.api.myPunches(from: to.addingTimeInterval(-14 * 86_400), to: to)
            days = ClockDay.days(from: response.punches, calendar: .dublin)
            problem = nil
        } catch {
            if APIError.from(error).isSignedOut { model.staffSignedOut(); return }
            if !(error is CancellationError) { problem = APIError.message(for: error) }
        }
    }

    private func export() async {
        exporting = true
        defer { exporting = false }
        do {
            let response = try await model.api.myPunches()
            let all = ClockDay.days(from: response.punches, calendar: .dublin)
            file = try ClockLogPDF.write(days: all, name: response.me?.name ?? "Team", role: response.me?.role)
        } catch {
            if APIError.from(error).isSignedOut { model.staffSignedOut(); return }
            problem = APIError.message(for: error)
        }
    }
}

/// One day: the date, the worked time and each punch with its time and place.
struct ClockDayCard: View {
    let day: ClockDay

    var body: some View {
        PanelCard(padding: 0) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .firstTextBaseline) {
                    Text(MyShiftsView.dayTitle(day.day)).font(RootsFont.bodyStrong)
                    Spacer()
                    Text(day.summary).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted).monospacedDigit()
                }
                .padding(.horizontal, 16).padding(.vertical, 12)
                ForEach(day.punches) { punch in
                    HStack(alignment: .top, spacing: 12) {
                        Image(systemName: ClockLogPDF.symbol(punch.kind))
                            .font(.system(size: 15, weight: .semibold)).frame(width: 22)
                            .foregroundStyle(RootsColor.berry)
                            .accessibilityHidden(true)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(punch.kind.past).font(RootsFont.bodyStrong)
                            Text(punch.place).font(RootsFont.small)
                                .foregroundStyle(punch.geofence == .outside ? RootsColor.error : RootsColor.inkMuted)
                        }
                        Spacer(minLength: 8)
                        Text(Format.time(punch.at)).font(RootsFont.bodyStrong).monospacedDigit()
                    }
                    .padding(.horizontal, 16).padding(.vertical, 10)
                    .overlay(alignment: .top) { Rectangle().fill(RootsColor.line).frame(height: 2).padding(.horizontal, 16) }
                    .accessibilityElement(children: .combine)
                }
            }
            .foregroundStyle(RootsColor.ink)
        }
    }

}

// MARK: - The PDF

/// A4 pages drawn with SwiftUI (ImageRenderer into a PDF context): berry poster with the wordmark and
/// the mascot on page one, then one block per day. Bramble colours and fonts only.
enum ClockLogPDF {
    static let page = CGSize(width: 595, height: 842)
    static let margin: CGFloat = 40

    static func symbol(_ kind: PunchKind) -> String {
        switch kind {
        case .clockIn: "arrow.right.circle"
        case .breakStart: "cup.and.saucer"
        case .breakEnd: "arrow.uturn.right.circle"
        case .clockOut: "arrow.left.circle"
        }
    }

    /// Writes the file to the temporary folder and returns where it is.
    static func write(days: [ClockDay], name: String, role: StaffRole?, now: Date = .now) throws -> URL {
        let pages = paginate(days)
        let stamp = Format.dayMonth(now).replacingOccurrences(of: " ", with: "-")
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("roots-clock-log-\(stamp).pdf")
        var box = CGRect(origin: .zero, size: page)
        guard let context = CGContext(url as CFURL, mediaBox: &box, [
            kCGPDFContextTitle as String: "Roots clock log, \(name)",
            kCGPDFContextCreator as String: "Roots Café",
        ] as CFDictionary) else { throw CocoaError(.fileWriteUnknown) }
        for (index, blocks) in pages.enumerated() {
            let view = ClockLogPage(blocks: blocks, first: index == 0, number: index + 1, count: pages.count,
                                    name: name, role: role, days: days, now: now)
                .frame(width: page.width, height: page.height)
            let renderer = ImageRenderer(content: view)
            renderer.proposedSize = ProposedViewSize(page)
            context.beginPDFPage(nil)
            renderer.render { _, draw in draw(context) }
            context.endPDFPage()
        }
        context.closePDF()
        return url
    }

    /// Days split over pages by height: the poster takes 250 pt on page one, a day 44 + 28 per punch.
    static func paginate(_ days: [ClockDay]) -> [[ClockDay]] {
        guard !days.isEmpty else { return [[]] }
        var pages: [[ClockDay]] = [[]]
        var room = page.height - 250 - 70
        for day in days {
            let need = 44 + CGFloat(day.punches.count) * 28 + 12
            if need > room, !(pages.last ?? []).isEmpty {
                pages.append([])
                room = page.height - margin - 70
            }
            pages[pages.count - 1].append(day)
            room -= need
        }
        return pages
    }
}

private struct ClockLogPage: View {
    let blocks: [ClockDay]
    let first: Bool
    let number: Int
    let count: Int
    let name: String
    let role: StaffRole?
    let days: [ClockDay]
    let now: Date

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if first { poster } else { Color.clear.frame(height: ClockLogPDF.margin) }
            VStack(alignment: .leading, spacing: 12) {
                if blocks.isEmpty {
                    Text("No clock-ins yet.").font(RootsFont.body(13))
                }
                ForEach(blocks) { day in dayBlock(day) }
            }
            .padding(.horizontal, ClockLogPDF.margin)
            .padding(.top, first ? 8 : 0)
            Spacer(minLength: 0)
            HStack {
                Text("Roots Café · Made \(Format.longDay(now)) · Times in Dublin time")
                Spacer()
                Text("Page \(number) of \(count)")
            }
            .font(RootsFont.body(9))
            .foregroundStyle(RootsColor.inkMuted)
            .padding(.horizontal, ClockLogPDF.margin)
            .padding(.bottom, 24)
        }
        .foregroundStyle(RootsColor.ink)
        .background(RootsColor.surface)
        .environment(\.colorScheme, .light)
    }

    private var poster: some View {
        let worked = days.reduce(0) { $0 + $1.workedMinutes }
        return ZStack(alignment: .topLeading) {
            RootsColor.berry
            VStack(alignment: .leading, spacing: 8) {
                Wordmark(color: RootsColor.onBerry, height: 26)
                Text("Clock log").font(RootsFont.displayFixed(40)).foregroundStyle(RootsColor.onBerry).padding(.top, 18)
                Text("\(name)\(role.map { ", \($0.label.lowercased())" } ?? ""). \(Plural.count(days.count, "day")), \(ShiftView.hours(worked)) worked, breaks unpaid.")
                    .font(RootsFont.body(12)).foregroundStyle(RootsColor.onBerry)
            }
            .padding(.horizontal, ClockLogPDF.margin)
            .padding(.top, 36)
            Mascot(pose: .zen, color: RootsColor.peach, height: 120)
                .frame(maxWidth: .infinity, alignment: .trailing)
                .padding(.trailing, ClockLogPDF.margin)
                .padding(.top, 26)
        }
        .frame(height: 222)
        .overlay(alignment: .bottom) { RootsWave().fill(RootsColor.surface).frame(height: 24) }
        .padding(.bottom, 20)
    }

    private func dayBlock(_ day: ClockDay) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline) {
                Text(Format.weekdayDay(day.day)).font(RootsFont.body(13, bold: true))
                Spacer()
                Text(day.summary)
                    .font(RootsFont.body(11)).foregroundStyle(RootsColor.inkMuted)
            }
            .padding(.horizontal, 12).frame(height: 32)
            .background(RootsColor.blush)
            ForEach(day.punches) { punch in
                HStack(spacing: 10) {
                    Text(Format.time(punch.at)).font(RootsFont.body(11, bold: true)).monospacedDigit().frame(width: 56, alignment: .leading)
                    Text(punch.kind.past).font(RootsFont.body(11, bold: true)).frame(width: 110, alignment: .leading)
                    Text(punch.place).font(RootsFont.body(11))
                        .foregroundStyle(punch.geofence == .outside ? RootsColor.error : RootsColor.inkMuted)
                        .lineLimit(1)
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, 12).frame(height: 28)
                .overlay(alignment: .top) { Rectangle().fill(RootsColor.line).frame(height: 1) }
            }
        }
        .background(RootsColor.surfaceRaised)
        .clipShape(RoundedRectangle(cornerRadius: 10))
        .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(RootsColor.line, lineWidth: 1.5))
    }
}
