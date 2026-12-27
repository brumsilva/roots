import CoreLocation

/// One reading per tap on the time clock, and nothing in between (CLK-LOC-02): When In Use only,
/// no background updates, no monitored regions. Gives up after 8 seconds; the punch still goes in.
@MainActor
final class LocationReader: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var reading: CheckedContinuation<CLLocation?, Never>?
    private var asking: CheckedContinuation<Void, Never>?

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
    }

    var isDenied: Bool {
        let status = manager.authorizationStatus
        return status == .denied || status == .restricted
    }

    func read(timeout: Duration = .seconds(8)) async -> CLLocation? {
        if manager.authorizationStatus == .notDetermined {
            await withCheckedContinuation { continuation in
                asking = continuation
                manager.requestWhenInUseAuthorization()
            }
        }
        let status = manager.authorizationStatus
        guard status == .authorizedWhenInUse || status == .authorizedAlways else { return nil }
        // A reading from the last minute is good enough and instant.
        if let last = manager.location, last.timestamp.timeIntervalSinceNow > -60, last.horizontalAccuracy >= 0 {
            return last
        }
        return await withCheckedContinuation { continuation in
            reading = continuation
            manager.requestLocation()
            Task { [weak self] in
                try? await Task.sleep(for: timeout)
                self?.finish(nil)
            }
        }
    }

    private func finish(_ location: CLLocation?) {
        reading?.resume(returning: location)
        reading = nil
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        let latest = locations.last
        MainActor.assumeIsolated { finish(latest) }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        MainActor.assumeIsolated { finish(nil) }
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let status = manager.authorizationStatus
        MainActor.assumeIsolated {
            guard status != .notDetermined else { return }
            asking?.resume()
            asking = nil
        }
    }
}
