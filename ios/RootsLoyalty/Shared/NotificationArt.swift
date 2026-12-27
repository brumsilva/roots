import UIKit
import UserNotifications

/// The picture on Roots notifications: the wordmark and the mascot on a Bramble colour. Drawn with
/// UIKit (safe off the main thread) from Shared/BrandArt.xcassets, so the app, the notification
/// service extension and the widget all draw the same thing.
nonisolated enum NotificationArt {
    enum Look: String, Sendable {
        /// Stamp pushes: blush field, berry ink, the dancing mascot.
        case stamp
        /// Break reminders: berry field, cream ink, the zen mascot in peach.
        case breakTime

        var field: UIColor {
            switch self {
            case .stamp: UIColor(red: 0xF4 / 255, green: 0xC6 / 255, blue: 0xCE / 255, alpha: 1)
            case .breakTime: UIColor(red: 0x65 / 255, green: 0x38 / 255, blue: 0x70 / 255, alpha: 1)
            }
        }

        var ink: UIColor {
            switch self {
            case .stamp: UIColor(red: 0x28 / 255, green: 0x26 / 255, blue: 0x27 / 255, alpha: 1)
            case .breakTime: UIColor(red: 0xFC / 255, green: 0xF4 / 255, blue: 0xE2 / 255, alpha: 1)
            }
        }

        var mascotColor: UIColor {
            switch self {
            case .stamp: UIColor(red: 0x65 / 255, green: 0x38 / 255, blue: 0x70 / 255, alpha: 1)
            case .breakTime: UIColor(red: 0xF4 / 255, green: 0xC1 / 255, blue: 0x9D / 255, alpha: 1)
            }
        }

        var mascot: String { self == .stamp ? "ArtMascotDance" : "ArtMascotZen" }
    }

    /// 900 × 600: the expanded notification shows it whole; the thumbnail crops the middle square,
    /// where the wordmark and the mascot sit.
    static func image(_ look: Look) -> UIImage {
        let size = CGSize(width: 900, height: 600)
        let bundle = Bundle(for: BundleToken.self)
        return UIGraphicsImageRenderer(size: size).image { context in
            look.field.setFill()
            context.fill(CGRect(origin: .zero, size: size))
            if let word = UIImage(named: "ArtWordmark", in: bundle, with: nil)?.withTintColor(look.ink, renderingMode: .alwaysOriginal) {
                let width: CGFloat = 360
                let height = width * 500 / 1878
                word.draw(in: CGRect(x: (size.width - width) / 2, y: 70, width: width, height: height))
            }
            if let mascot = UIImage(named: look.mascot, in: bundle, with: nil)?
                .withTintColor(look.mascotColor, renderingMode: .alwaysOriginal) {
                let height: CGFloat = 360
                let width = height * mascot.size.width / max(1, mascot.size.height)
                mascot.draw(in: CGRect(x: (size.width - width) / 2, y: 190, width: width, height: height))
            }
        }
    }

    /// The picture as a notification attachment (a fresh file each time: the system moves it).
    static func attachment(_ look: Look) -> UNNotificationAttachment? {
        guard let data = image(look).pngData() else { return nil }
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("roots-\(look.rawValue)-\(UUID().uuidString).png")
        do {
            try data.write(to: url)
            return try UNNotificationAttachment(identifier: "roots-art", url: url, options: [
                UNNotificationAttachmentOptionsThumbnailClippingRectKey: CGRect(x: 1.0 / 6, y: 0, width: 2.0 / 3, height: 1)
                    .dictionaryRepresentation,
            ])
        } catch {
            return nil
        }
    }

    private final class BundleToken {}
}
