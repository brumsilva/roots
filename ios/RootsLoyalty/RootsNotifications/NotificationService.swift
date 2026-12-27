import UserNotifications

/// Adds the Roots picture (wordmark and mascot) to pushes from the server. The server sends
/// `mutable-content: 1`; if anything fails here the push still shows, just without the picture.
nonisolated final class NotificationService: UNNotificationServiceExtension {
    private var contentHandler: ((UNNotificationContent) -> Void)?
    private var content: UNMutableNotificationContent?

    override func didReceive(_ request: UNNotificationRequest, withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
        self.contentHandler = contentHandler
        guard let content = request.content.mutableCopy() as? UNMutableNotificationContent else {
            contentHandler(request.content)
            return
        }
        self.content = content
        if let art = NotificationArt.attachment(.stamp) { content.attachments = [art] }
        contentHandler(content)
    }

    /// Out of time: deliver what there is.
    override func serviceExtensionTimeWillExpire() {
        if let contentHandler, let content { contentHandler(content) }
    }
}
