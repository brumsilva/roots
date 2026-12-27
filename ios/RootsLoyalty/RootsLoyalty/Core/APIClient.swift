import Foundation

/// An error the app can show as is. Messages come from the API (en-IE) or from `Copy`.
nonisolated enum APIError: LocalizedError, Equatable {
    /// The server answered and refused: nothing was recorded.
    case rejected(message: String, status: Int, field: String?, code: String? = nil)
    /// A 5xx: the outcome is unknown, so a write keeps its idempotency key.
    case server(message: String, status: Int)
    /// No answer at all (offline, timeout).
    case offline
    case invalidResponse

    var errorDescription: String? {
        switch self {
        case .rejected(let message, _, _, _), .server(let message, _): message
        case .offline: Copy.noAnswer
        case .invalidResponse: Copy.somethingWrong
        }
    }

    var status: Int? {
        switch self {
        case .rejected(_, let status, _, _), .server(_, let status): status
        case .offline, .invalidResponse: nil
        }
    }

    var field: String? {
        if case .rejected(_, _, let field, _) = self { return field }
        return nil
    }

    /// Machine-readable reason (EMAIL_TAKEN, PHONE_TAKEN, CARD_CLAIM_FAILED, …).
    var code: String? {
        if case .rejected(_, _, _, let code) = self { return code }
        return nil
    }

    /// A definitive answer: the request will not be applied, so a retry may use a new key.
    var isRejection: Bool {
        if case .rejected = self { return true }
        return false
    }

    var isSignedOut: Bool { status == 401 }

    static func from(_ error: Error) -> APIError {
        if let error = error as? APIError { return error }
        if error is URLError { return .offline }
        return .invalidResponse
    }

    /// Spec §7.2: `URLError` becomes "No answer from the server…".
    static func message(for error: Error) -> String {
        from(error).errorDescription ?? Copy.somethingWrong
    }
}

/// HTTP client for the Roots API. Sessions are the same httpOnly cookies the web uses,
/// kept by `HTTPCookieStorage` (decision 8 in docs/ios-plan.md).
struct APIClient: Sendable {
    let baseURL: URL
    private let session: URLSession

    init(baseURL: URL = APIClient.configuredBaseURL, session: URLSession = .shared) {
        self.baseURL = baseURL
        self.session = session
    }

    /// `API_BASE_URL` from the build settings, through Info.plist (spec §7.1).
    nonisolated static var configuredBaseURL: URL {
        let raw = (Bundle.main.object(forInfoDictionaryKey: "API_BASE_URL") as? String) ?? ""
        let trimmed = raw.trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
        return URL(string: trimmed.isEmpty ? "http://localhost:3000" : trimmed)!
    }

    nonisolated static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { decoder in
            let container = try decoder.singleValueContainer()
            let value = try container.decode(String.self)
            if let date = DateParsing.parse(value) { return date }
            throw DecodingError.dataCorruptedError(in: container, debugDescription: "Unexpected date \(value)")
        }
        return decoder
    }()

    nonisolated static let encoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        return encoder
    }()

    /// Absolute URL for a path the API returns (photos are `/photos/…`).
    func url(for path: String) -> URL? {
        if path.hasPrefix("http://") || path.hasPrefix("https://") { return URL(string: path) }
        return URL(string: path, relativeTo: baseURL)?.absoluteURL
    }

    func send<Response: Decodable>(
        _ method: String = "GET",
        _ path: String,
        query: [String: String] = [:],
        body: (some Encodable)? = Optional<EmptyBody>.none,
        idempotencyKey: String? = nil,
        accept: String = "application/json"
    ) async throws -> Response {
        let data = try await raw(method, path, query: query, body: body, idempotencyKey: idempotencyKey, accept: accept)
        if Response.self == EmptyResponse.self, let empty = EmptyResponse() as? Response { return empty }
        do {
            return try Self.decoder.decode(Response.self, from: data)
        } catch {
            throw APIError.invalidResponse
        }
    }

    /// The body as bytes (the Apple Wallet pass, the data export).
    func raw(
        _ method: String = "GET",
        _ path: String,
        query: [String: String] = [:],
        body: (some Encodable)? = Optional<EmptyBody>.none,
        idempotencyKey: String? = nil,
        accept: String = "application/json"
    ) async throws -> Data {
        var components = URLComponents(url: baseURL.appending(path: path), resolvingAgainstBaseURL: false)!
        if !query.isEmpty {
            components.queryItems = query.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) }
        }
        var request = URLRequest(url: components.url!)
        request.httpMethod = method
        request.timeoutInterval = 20
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.setValue(accept, forHTTPHeaderField: "Accept")
        if let idempotencyKey { request.setValue(idempotencyKey, forHTTPHeaderField: "Idempotency-Key") }
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try Self.encoder.encode(body)
        }

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw APIError.from(error)
        }
        guard let http = response as? HTTPURLResponse else { throw APIError.invalidResponse }
        guard (200..<300).contains(http.statusCode) else {
            let parsed = try? Self.decoder.decode(APIErrorBody.self, from: data)
            let message = parsed?.error ?? Copy.somethingWrong
            if http.statusCode >= 500 { throw APIError.server(message: message, status: http.statusCode) }
            throw APIError.rejected(message: message, status: http.statusCode, field: parsed?.field, code: parsed?.code)
        }
        return data
    }

    /// Drops every session cookie for the API host (sign out, account deleted).
    func clearCookies() {
        let storage = HTTPCookieStorage.shared
        for cookie in storage.cookies(for: baseURL) ?? [] { storage.deleteCookie(cookie) }
    }
}

nonisolated struct EmptyBody: Encodable, Sendable {}

nonisolated enum DateParsing {
    nonisolated static func parse(_ value: String) -> Date? {
        let fractional = Date.ISO8601FormatStyle(includingFractionalSeconds: true)
        if let date = try? fractional.parse(value) { return date }
        if let date = try? Date.ISO8601FormatStyle().parse(value) { return date }
        // Postgres `date` columns come as "2026-12-22".
        return try? Date.ISO8601FormatStyle().year().month().day().parse(value)
    }
}
