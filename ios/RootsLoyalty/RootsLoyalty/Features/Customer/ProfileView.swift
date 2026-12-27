import SwiftUI
import UniformTypeIdentifiers

/// Perfil (You): notification switches that roll back if the save fails, the account links and
/// Sign out.
struct ProfileView: View {
    @Environment(AppModel.self) private var model
    @State private var error: String?
    @State private var saving = false

    private struct Choice { let key: WritableKeyPath<UpdateProfileBody, Bool>; let title: String; let line: String }
    private let choices = [
        Choice(key: \.cardPushOptIn, title: "My card", line: "New stamps and rewards"),
        Choice(key: \.marketingOptIn, title: "News and offers", line: "Two a week at most"),
        Choice(key: \.locationOptIn, title: "Reminder near the shop", line: "Through your wallet card"),
    ]

    var body: some View {
        ScrollView {
            if let profile = model.profile {
                VStack(alignment: .leading, spacing: 22) {
                    PosterHeader(field: RootsColor.berry, text: RootsColor.onBerry, title: profile.fullName, line: profile.email,
                                 pose: .dance, mascotColor: RootsColor.peach, mascotHeight: 116) {
                        Wordmark(color: RootsColor.onBerry, height: 30)
                    }
                    VStack(alignment: .leading, spacing: 0) {
                        SectionTitle("Notifications").padding(.bottom, 4)
                        ForEach(choices, id: \.title) { choice in
                            Toggle(isOn: binding(choice.key, profile: profile)) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(choice.title).font(RootsFont.bodyStrong).foregroundStyle(RootsColor.ink)
                                    Text(choice.line).font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)
                                }
                            }
                            .toggleStyle(RootsToggleStyle())
                            .disabled(saving)
                            .padding(.vertical, 12)
                            .overlay(alignment: .bottom) { Rectangle().fill(RootsColor.line).frame(height: 2) }
                        }
                        if let error { Notice(text: error, isError: true).padding(.top, 12) }
                    }
                    .padding(.horizontal, RootsSpace.margin)
                    VStack(alignment: .leading, spacing: 0) {
                        SectionTitle("Account").padding(.bottom, 4)
                        NavigationLink(value: ProfileRoute.details) { linkRow("Name, contact and password") }
                        NavigationLink(value: ProfileRoute.data) { linkRow("Your data") }
                    }
                    .padding(.horizontal, RootsSpace.margin)
                    Button("Sign out") { Task { await model.signOut() } }
                        .buttonStyle(.rootsSecondary)
                        .padding(.horizontal, RootsSpace.margin)
                    TabBarSpacer()
                }
            }
        }
        .background(RootsColor.surface)
        .background(alignment: .top) { RootsColor.berry.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
        .navigationDestination(for: ProfileRoute.self) { route in
            switch route {
            case .details: EditDetailsView()
            case .data: YourDataView()
            }
        }
    }

    private func linkRow(_ title: String) -> some View {
        HStack {
            Text(title).font(RootsFont.bodyStrong)
            Spacer()
            Image(systemName: "chevron.right").font(.system(size: 15, weight: .semibold))
        }
        .foregroundStyle(RootsColor.ink)
        .frame(minHeight: 56)
        .overlay(alignment: .bottom) { Rectangle().fill(RootsColor.line).frame(height: 2) }
        .contentShape(Rectangle())
    }

    /// Optimistic switch: shows the new value at once and goes back if the PATCH fails.
    private func binding(_ key: WritableKeyPath<UpdateProfileBody, Bool>, profile: CustomerProfile) -> Binding<Bool> {
        Binding(
            get: { UpdateProfileBody(profile: model.profile ?? profile)[keyPath: key] },
            set: { value in
                var update = UpdateProfileBody(profile: model.profile ?? profile)
                update[keyPath: key] = value
                error = nil
                saving = true
                Task {
                    do {
                        try await model.save(update)
                    } catch {
                        self.error = APIError.from(error) == .offline ? Copy.noAnswer : (APIError.from(error).isRejection ? APIError.message(for: error) : "We couldn’t save that. Try again.")
                    }
                    saving = false
                }
            }
        )
    }
}

enum ProfileRoute: Hashable { case details, data }

/// EditDetails: name, mobile and a password link. Email is read only (H5).
struct EditDetailsView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var first = ""
    @State private var last = ""
    @State private var phone = ""
    @State private var gender: Gender?
    @State private var errors: [String: String] = [:]
    @State private var busy = false
    @State private var saved = false
    @State private var linkSent = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                PosterHeader(field: RootsColor.peach, title: "Your details", pose: .walk, mascotColor: RootsColor.berry,
                             mascotHeight: 92) {
                    BackLabel(text: "You") { dismiss() }
                }
                VStack(alignment: .leading, spacing: 18) {
                    RootsField(label: "First name", text: $first, error: errors["firstName"], content: .givenName, capitalization: .words)
                    RootsField(label: "Last name", text: $last, error: errors["lastName"], content: .familyName, capitalization: .words)
                    VStack(alignment: .leading, spacing: 6) {
                        Text("Email").font(RootsFont.bodyStrong).foregroundStyle(RootsColor.ink)
                        Text(model.profile?.email ?? "")
                            .font(RootsFont.regular).foregroundStyle(RootsColor.inkMuted)
                            .padding(.horizontal, 14).frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
                            .background(RoundedRectangle(cornerRadius: RootsRadius.field).fill(RootsColor.line.opacity(0.4)))
                    }
                    .accessibilityElement(children: .combine)
                    RootsField(label: "Mobile", text: $phone, error: errors["phone"], content: .telephoneNumber, keyboard: .phonePad)
                    GenderPicker(selection: $gender)
                    if let form = errors["form"] { Notice(text: form, isError: true) }
                    Button { Task { await save() } } label: {
                        BusyLabel(title: saved ? "Saved" : "Save changes", busyTitle: "Saving…", busy: busy)
                    }
                    .buttonStyle(.rootsPrimary)
                    .disabled(busy)
                    Text(saved ? "Your details are saved." : "To change your email, ask the team at the counter.")
                        .font(RootsFont.small).foregroundStyle(RootsColor.inkMuted)

                    VStack(alignment: .leading, spacing: 10) {
                        Text("Password").font(RootsFont.body(18, bold: true)).accessibilityAddTraits(.isHeader)
                        Button(linkSent ? "Link sent to your email" : "Email me a password link") {
                            Task {
                                if let email = model.profile?.email { try? await model.api.forgotPassword(email: email) }
                                linkSent = true
                            }
                        }
                        .buttonStyle(.rootsSecondary)
                        .disabled(linkSent)
                    }
                    .padding(.top, 8)
                }
                .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .background(RootsColor.surface)
        .background(alignment: .top) { RootsColor.peach.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
        .onAppear(perform: fill)
    }

    private func fill() {
        guard let profile = model.profile else { return }
        first = profile.firstName
        last = profile.lastName
        phone = profile.phone
        gender = profile.gender
    }

    private func save() async {
        var found: [String: String] = [:]
        if first.trimmingCharacters(in: .whitespaces).isEmpty { found["firstName"] = "Add a name." }
        if last.trimmingCharacters(in: .whitespaces).isEmpty { found["lastName"] = "Add a surname." }
        if phone.trimmingCharacters(in: .whitespaces).isEmpty { found["phone"] = "Add a mobile number." }
        errors = found
        guard found.isEmpty, let profile = model.profile else { return }
        busy = true
        defer { busy = false }
        var update = UpdateProfileBody(profile: profile)
        update.firstName = first.trimmingCharacters(in: .whitespaces)
        update.lastName = last.trimmingCharacters(in: .whitespaces)
        update.phone = phone
        update.gender = gender
        do {
            try await model.save(update)
            saved = true
        } catch {
            let apiError = APIError.from(error)
            if let field = apiError.field { errors[field] = apiError.errorDescription } else {
                errors["form"] = apiError.isRejection ? apiError.errorDescription : "We couldn’t save that. Try again."
            }
        }
    }
}

/// Optional gender, as chips.
struct GenderPicker: View {
    @Binding var selection: Gender?

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Gender (optional)").font(RootsFont.bodyStrong).foregroundStyle(RootsColor.ink)
            FlowLayout(spacing: 8) {
                ForEach(Gender.allCases, id: \.self) { gender in
                    RootsChip(title: gender.label, isOn: selection == gender) {
                        selection = selection == gender ? nil : gender
                    }
                }
            }
        }
    }
}

/// Wraps chips onto new lines.
struct FlowLayout: Layout {
    var spacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, row: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(.unspecified)
            if x + size.width > width, x > 0 { x = 0; y += row + spacing; row = 0 }
            x += size.width + spacing
            row = max(row, size.height)
        }
        return CGSize(width: width == .infinity ? x : width, height: y + row)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX, y = bounds.minY, row: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(.unspecified)
            if x + size.width > bounds.maxX, x > bounds.minX { x = bounds.minX; y += row + spacing; row = 0 }
            view.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
            x += size.width + spacing
            row = max(row, size.height)
        }
    }
}

/// YourData (StDelete): download a copy and delete the account (App Store rule: in the app).
struct YourDataView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var export: ExportFile?
    @State private var busy = false
    @State private var error: String?
    @State private var confirmDelete = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                PosterHeader(field: RootsColor.blush, title: "Your data", pose: .zen, mascotColor: RootsColor.berry,
                             mascotHeight: 92, motion: .float) {
                    BackLabel(text: "You") { dismiss() }
                }
                VStack(alignment: .leading, spacing: 22) {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Get a copy").font(RootsFont.body(18, bold: true)).accessibilityAddTraits(.isHeader)
                        Text("Your details, cards and full history in one file.").font(RootsFont.regular).foregroundStyle(RootsColor.inkMuted)
                        Button { Task { await download() } } label: {
                            BusyLabel(title: "Download a copy", busyTitle: "Preparing…", busy: busy)
                        }
                        .buttonStyle(RootsButtonStyle(kind: .secondary, fullWidth: false))
                        .disabled(busy)
                        if let error { Notice(text: error, isError: true) }
                    }
                    VStack(alignment: .leading, spacing: 10) {
                        Text("What we keep").font(RootsFont.body(18, bold: true)).accessibilityAddTraits(.isHeader)
                        Text("Your name, email and mobile, to protect your card. Your stamps, to run the club. We never see where you are.")
                            .font(RootsFont.regular).foregroundStyle(RootsColor.inkMuted)
                    }
                    .padding(16)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: RootsRadius.card).fill(RootsColor.surfaceRaised))
                    .overlay(RoundedRectangle(cornerRadius: RootsRadius.card).strokeBorder(RootsColor.line, lineWidth: 2))
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Delete account").font(RootsFont.body(18, bold: true)).accessibilityAddTraits(.isHeader)
                        Text("Your card stops working and your stamps are gone for good.").font(RootsFont.regular).foregroundStyle(RootsColor.inkMuted)
                        Button("Delete my account") { confirmDelete = true }
                            .buttonStyle(RootsButtonStyle(kind: .text, fill: RootsColor.error, fullWidth: false))
                    }
                }
                .foregroundStyle(RootsColor.ink)
                .padding(.horizontal, RootsSpace.margin)
                TabBarSpacer()
            }
        }
        .background(RootsColor.surface)
        .background(alignment: .top) { RootsColor.blush.frame(height: 300).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
        .sheet(item: $export) { file in ShareSheet(items: [file.url]) }
        .sheet(isPresented: $confirmDelete) {
            DeleteAccountSheet().presentationDetents([.large]).presentationCornerRadius(RootsRadius.sheet)
        }
    }

    private func download() async {
        busy = true
        defer { busy = false }
        error = nil
        do {
            let data = try await model.api.exportData()
            let day = Date.now.formatted(.iso8601.year().month().day())
            let url = FileManager.default.temporaryDirectory.appending(path: "roots-my-data-\(day).json")
            try data.write(to: url, options: [.atomic, .completeFileProtection])
            export = ExportFile(url: url)
        } catch {
            self.error = APIError.message(for: error)
        }
    }
}

struct ExportFile: Identifiable {
    let url: URL
    var id: URL { url }
}

struct ShareSheet: UIViewControllerRepresentable {
    let items: [Any]
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }
    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

/// StDelete: confirm with the password and a tick.
struct DeleteAccountSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var understood = false
    @State private var password = ""
    @State private var error: String?
    @State private var busy = false

    private var lose: String? {
        let parts = (model.member?.programs ?? []).filter { $0.balance > 0 }.map { "\($0.balance) \($0.word)" }
        guard !parts.isEmpty else { return nil }
        let list = parts.count == 1 ? parts[0] : parts.dropLast().joined(separator: ", ") + " and " + parts.last!
        return "\(list) stamps"
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("Delete your account?").font(RootsFont.body(26, bold: true)).accessibilityAddTraits(.isHeader)
                Text(lose.map { "You’ll lose \($0). We can’t bring them back." } ?? "Your card stops working. We can’t bring it back.")
                    .font(RootsFont.regular)
                Toggle(isOn: $understood) {
                    Text("I understand my stamps will be lost.").font(RootsFont.regular)
                }
                .toggleStyle(RootsToggleStyle())
                if understood {
                    RootsField(label: "Your password", text: $password, error: error, secure: true, content: .password, submitLabel: .done)
                    Button { Task { await remove() } } label: {
                        BusyLabel(title: "Delete for good", busyTitle: "Deleting…", busy: busy)
                    }
                    .buttonStyle(RootsButtonStyle(kind: .secondary))
                    .foregroundStyle(RootsColor.error)
                    .disabled(busy || password.isEmpty)
                }
                Button("Keep my card") { dismiss() }.buttonStyle(.rootsSecondary)
            }
            .foregroundStyle(RootsColor.ink)
            .padding(24)
        }
        .background(RootsColor.surface.ignoresSafeArea())
    }

    private func remove() async {
        busy = true
        error = nil
        do {
            try await model.deleteAccount(password: password)
        } catch {
            self.error = APIError.message(for: error)
            busy = false
        }
    }
}
