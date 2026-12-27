import SwiftUI

/// Cardapio: the menu with a filter. Pick here, order at the counter.
struct MenuView: View {
    @Environment(AppModel.self) private var model
    @State private var products: [Product] = []
    @State private var loading = true
    @State private var failed = false
    @State private var filter = "all"

    private let filters = [("all", "All"), ("bowl", "Bowls"), ("coffee", "Coffee"), ("sandwich", "Sandwiches")]
    private var shown: [Product] { filter == "all" ? products : products.filter { $0.programId == filter } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                PosterHeader(field: RootsColor.peach, title: "Menu", line: "Pick here, order at the counter.",
                             pose: .waiter, mascotColor: RootsColor.berry, mascotHeight: 110) {
                    Wordmark(color: RootsColor.ink, height: 30)
                }
                ScrollView(.horizontal) {
                    HStack(spacing: 8) {
                        ForEach(filters, id: \.0) { key, label in
                            RootsChip(title: label, isOn: filter == key) { filter = key }
                        }
                    }
                    .padding(.horizontal, RootsSpace.margin)
                    .padding(.vertical, 4)
                }
                .scrollIndicators(.hidden)
                .accessibilityLabel("Filter the menu")

                LazyVStack(spacing: 0) {
                    ForEach(shown) { product in
                        NavigationLink(value: product) { MenuRow(product: product, program: program(for: product), api: model.api) }
                            .buttonStyle(PressScale())
                    }
                }
                .padding(.horizontal, RootsSpace.margin)

                if failed {
                    Notice(text: Copy.noAnswer, isError: true).padding(.horizontal, RootsSpace.margin)
                } else if shown.isEmpty && !loading {
                    Text("Nothing here today. Ask the team what’s fresh.")
                        .font(RootsFont.regular).foregroundStyle(RootsColor.inkMuted)
                        .padding(.horizontal, RootsSpace.margin)
                }
                TabBarSpacer()
            }
        }
        .background(RootsColor.surface)
        .background(alignment: .top) { RootsColor.peach.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
        .navigationDestination(for: Product.self) { ProductView(product: $0) }
        .refreshable { await load() }
        .task { if products.isEmpty { await load() } }
    }

    private func program(for product: Product) -> ProgramBalance? {
        product.programId.flatMap { model.member?.program($0) }
    }

    private func load() async {
        do {
            products = try await model.api.menu()
            failed = false
        } catch {
            failed = products.isEmpty
        }
        loading = false
    }
}

struct MenuRow: View {
    let product: Product
    let program: ProgramBalance?
    let api: APIClient

    var body: some View {
        HStack(spacing: 18) {
            ProductPhoto(path: product.imageUrl, api: api)
                .frame(width: 84, height: 84)
                .clipShape(Circle())
                .overlay(Circle().strokeBorder(RootsColor.surfaceRaised, lineWidth: 4))
            VStack(alignment: .leading, spacing: 4) {
                Text(product.name).font(RootsFont.body(18, bold: true))
                Text(product.summary ?? product.description).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                    .lineLimit(2).multilineTextAlignment(.leading)
                HStack(spacing: 10) {
                    Text(Format.price(cents: product.priceCents)).font(RootsFont.body(18, bold: true)).monospacedDigit()
                    if product.soldOut {
                        Badge(text: "Sold out")
                    } else if let program {
                        Text("1 \(program.word) stamp").font(RootsFont.small)
                    }
                }
            }
            Spacer(minLength: 0)
        }
        .foregroundStyle(RootsColor.ink)
        .padding(.vertical, 16)
        .padding(.horizontal, 4)
        .overlay(alignment: .bottom) { Rectangle().fill(RootsColor.line).frame(height: 2) }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

struct ProductPhoto: View {
    let path: String?
    let api: APIClient

    var body: some View {
        if let path, let url = api.url(for: path) {
            AsyncImage(url: url) { image in image.resizable().scaledToFill() } placeholder: { RootsColor.blush }
                .accessibilityHidden(true)
        } else {
            RootsColor.blush.accessibilityHidden(true)
        }
    }
}

struct Badge: View {
    let text: String
    var body: some View {
        Text(text)
            .font(RootsFont.body(13, bold: true))
            .foregroundStyle(RootsColor.ink)
            .padding(.horizontal, 10)
            .padding(.vertical, 4)
            .background(Capsule().fill(RootsColor.blush))
    }
}

/// Produto: detail, the stamp it earns and allergens.
struct ProductView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let product: Product

    var body: some View {
        let program = product.programId.flatMap { model.member?.program($0) }
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                ZStack(alignment: .topLeading) {
                    ProductPhoto(path: product.imageUrl, api: model.api)
                        .frame(height: product.imageUrl == nil ? 220 : 372)
                        .frame(maxWidth: .infinity)
                        .clipped()
                        .accessibilityLabel(product.photoAlt ?? "")
                    CircleIconButton(systemImage: "chevron.left", label: "Back to menu") { dismiss() }
                        .padding(.leading, RootsSpace.margin)
                        .padding(.top, 56)
                }
                .overlay(alignment: .bottom) { RootsWave().fill(RootsColor.surface).frame(height: 28) }

                VStack(alignment: .leading, spacing: 18) {
                    HStack(alignment: .center, spacing: 16) {
                        Text(product.name).font(RootsFont.display(40)).foregroundStyle(RootsColor.ink)
                            .fixedSize(horizontal: false, vertical: true)
                            .accessibilityAddTraits(.isHeader)
                        Spacer(minLength: 0)
                        Text(Format.price(cents: product.priceCents))
                            .font(RootsFont.body(22, bold: true)).monospacedDigit()
                            .foregroundStyle(RootsColor.ink)
                            .padding(.horizontal, 14).padding(.vertical, 8)
                            .background(RoundedRectangle(cornerRadius: 12).fill(RootsColor.terracotta))
                            .rotationEffect(.degrees(4))
                    }
                    if product.soldOut { Badge(text: "Sold out today") }
                    if !product.description.isEmpty {
                        Text(product.description).font(RootsFont.regular).foregroundStyle(RootsColor.ink)
                    }
                    if let program {
                        let shown = program.isRewardReady ? program.stampsRequired : program.progress
                        VStack(alignment: .leading, spacing: 10) {
                            Text("Earns 1 \(program.word) stamp. " + (program.isRewardReady ? "Your free one is ready." : "You have \(program.progress) of \(program.stampsRequired)."))
                                .font(RootsFont.body(18, bold: true))
                            HStack(spacing: 4) {
                                ForEach(0..<program.stampsRequired, id: \.self) { index in
                                    if index < shown {
                                        StampSticker(size: 30)
                                    } else {
                                        Circle().strokeBorder(RootsColor.onBerry, style: StrokeStyle(lineWidth: 1.5, dash: [3, 3]))
                                            .frame(width: 28, height: 28)
                                    }
                                }
                            }
                            .accessibilityElement(children: .ignore)
                            .accessibilityLabel("\(shown) of \(program.stampsRequired) stamps")
                        }
                        .foregroundStyle(RootsColor.onBerry)
                        .padding(.horizontal, 18).padding(.vertical, 16)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(RoundedRectangle(cornerRadius: RootsRadius.sheet).fill(RootsColor.berry))
                    }
                    VStack(alignment: .leading, spacing: 6) {
                        Text("Allergens").font(RootsFont.body(18, bold: true)).accessibilityAddTraits(.isHeader)
                        Text(product.allergens.isEmpty
                             ? "Not confirmed yet. Please ask the team before you order."
                             : "Contains \(product.allergens.map { $0.label.lowercased() }.joined(separator: ", ")). Ask the team if you’re not sure.")
                            .font(RootsFont.regular)
                    }
                    .foregroundStyle(RootsColor.ink)
                    Text("Order and pay at the counter.").font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                }
                .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .background(RootsColor.surface)
        .ignoresSafeArea(edges: .top)
        .toolbar(.hidden, for: .navigationBar)
    }
}
