import SwiftUI

/// Premios: the three cards as bands, how it works and rewards already enjoyed.
struct RewardsView: View {
    @Environment(AppModel.self) private var model
    @State private var enjoyed: [CustomerEvent] = []

    private struct Step { let title: String; let line: String; let field: Color; let pose: MascotPose }
    private let steps = [
        Step(title: "Pay and show your code", line: "Every coffee, bowl and sandwich counts.", field: RootsColor.blush, pose: .run),
        Step(title: "We add the stamp", line: "One each, on the right card.", field: RootsColor.peach, pose: .waiter),
        Step(title: "Fill it, it’s free", line: "Ask at the counter. Extra stamps start the next card.", field: RootsColor.terracotta, pose: .dance),
    ]

    var body: some View {
        let programs = model.member?.programs ?? []
        ScrollView {
            VStack(alignment: .leading, spacing: 26) {
                PosterHeader(field: RootsColor.surface, title: "Rewards", pose: .dance, mascotColor: RootsColor.berry,
                             mascotHeight: 104) {
                    Wordmark(color: RootsColor.ink, height: 30)
                }

                VStack(spacing: 0) {
                    ForEach(Array(programs.enumerated()), id: \.element.id) { index, program in
                        RewardBand(program: program, next: index + 1 < programs.count ? fieldOf(programs[index + 1]) : RootsColor.surface)
                    }
                }
                .padding(.top, -26)

                VStack(alignment: .leading, spacing: 18) {
                    SectionTitle("How it works")
                    ForEach(steps, id: \.title) { step in
                        HStack(spacing: 16) {
                            Circle().fill(step.field).frame(width: 92, height: 92)
                                .overlay(Mascot(pose: step.pose, color: RootsColor.berry, height: 66))
                            VStack(alignment: .leading, spacing: 2) {
                                Text(step.title).font(RootsFont.body(18, bold: true)).foregroundStyle(RootsColor.ink)
                                Text(step.line).font(RootsFont.regular).foregroundStyle(RootsColor.inkMuted)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
                .padding(.horizontal, RootsSpace.margin)

                if !enjoyed.isEmpty {
                    VStack(alignment: .leading, spacing: 0) {
                        SectionTitle("Already enjoyed")
                        ForEach(enjoyed) { event in
                            let program = model.member?.program(event.programId)
                            HStack(spacing: 14) {
                                Image(program.map { ProgramLook.of($0).product } ?? "ProductCoffee")
                                    .resizable().frame(width: 44, height: 44).accessibilityHidden(true)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("Free \(program.map { rewardWord($0.reward) } ?? "treat")").font(RootsFont.body(18, bold: true))
                                    Text(Format.dayMonth(event.createdAt) + (event.staffName.map { ", with \($0)" } ?? ""))
                                        .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                                }
                                Spacer()
                            }
                            .foregroundStyle(RootsColor.ink)
                            .padding(.vertical, 14)
                            .overlay(alignment: .bottom) { Rectangle().fill(RootsColor.line).frame(height: 2) }
                            .accessibilityElement(children: .combine)
                        }
                    }
                    .padding(.horizontal, RootsSpace.margin)
                }

                Text("Stamps don’t expire. Any coffee earns one. Extras on a free coffee are paid separately.")
                    .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                    .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .background(RootsColor.surface.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        .refreshable { await load() }
        .task { await load() }
    }

    private func fieldOf(_ program: ProgramBalance) -> Color {
        program.isRewardReady ? RootsColor.terracotta : ProgramLook.of(program).field
    }

    private func load() async {
        // A nice-to-have: the cards above are what matter.
        if let events = try? await model.api.activity() {
            enjoyed = events.filter { $0.eventType == .redemption }
        }
    }
}

/// One band: the number to go, the reward and a mini row of stamps, ending in a wave of the
/// next band's colour.
struct RewardBand: View {
    let program: ProgramBalance
    let next: Color

    var body: some View {
        let look = ProgramLook.of(program)
        let ready = program.isRewardReady
        let field = ready ? RootsColor.terracotta : look.field
        let text = ready ? RootsColor.ink : look.text
        let shown = ready ? program.stampsRequired : program.progress
        let big = program.stampsRequired <= 7
        HStack(alignment: .center, spacing: 16) {
            Text("\(min(99, ready ? program.ready : program.stampsToGo))")
                .font(RootsFont.displayFixed(104))
                .minimumScaleFactor(0.5)
                .lineLimit(1)
                .frame(width: 96)
            VStack(alignment: .leading, spacing: 8) {
                Text(ready ? "free \(rewardWord(program.reward)) ready" : "\(Plural.word(program.stampsToGo, program.word)) to go")
                    .font(RootsFont.body(22, bold: true))
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
                Text(program.reward).font(RootsFont.small)
                HStack(spacing: 4) {
                    ForEach(0..<program.stampsRequired, id: \.self) { index in
                        if index < shown {
                            StampSticker(size: big ? 30 : 22)
                        } else {
                            Circle().strokeBorder(text, style: StrokeStyle(lineWidth: 1.5, dash: [3, 3]))
                                .frame(width: big ? 28 : 20, height: big ? 28 : 20)
                        }
                    }
                }
                .accessibilityHidden(true)
            }
            Spacer(minLength: 0)
        }
        .foregroundStyle(text)
        .padding(.horizontal, RootsSpace.margin)
        .padding(.top, 22)
        .padding(.bottom, 44)
        .background(field)
        .overlay(alignment: .bottom) { RootsWave().fill(next).frame(height: 28) }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(ready
            ? "\(program.name): free \(rewardWord(program.reward)) ready. \(program.reward)."
            : "\(program.name): \(Plural.count(program.stampsToGo, program.word)) to go. \(shown) of \(program.stampsRequired) stamps.")
    }
}
