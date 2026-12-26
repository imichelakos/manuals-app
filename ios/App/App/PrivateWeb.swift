import Foundation

/// Κοινά για τα αιτήματα που κάνει η ίδια η εφαρμογή σε ιστοτόπους (κατέβασμα PDF, αυτόματη εύρεση εγχειριδίου):
/// χωρίς cookies και χωρίς cache, ώστε κάθε αίτημα να είναι ανεξάρτητο και να μην αφήνει ίχνη.
enum PrivateWeb {
    static func configuration(timeout: TimeInterval) -> URLSessionConfiguration {
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieStorage = nil
        config.urlCache = nil
        config.timeoutIntervalForRequest = timeout
        return config
    }

    static func request(_ url: URL) -> URLRequest {
        var request = URLRequest(url: url)
        request.httpShouldHandleCookies = false
        return request
    }
}

/// Προσωρινά αρχεία στον φάκελο Caches, για να τα διαβάσει η σελίδα τοπικά (Capacitor.convertFileSrc) χωρίς base64.
struct HandoffFolder {
    private let folder: URL

    init(name: String) {
        folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent(name, isDirectory: true)
    }

    private func newFile() throws -> URL {
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder.appendingPathComponent(UUID().uuidString)
    }

    func keep(moving location: URL) throws -> URL {
        let target = try newFile()
        try FileManager.default.moveItem(at: location, to: target)
        return target
    }

    func keep(_ data: Data) throws -> URL {
        let target = try newFile()
        try data.write(to: target)
        return target
    }

    /// Σβήνει μόνο αρχείο αυτού του φακέλου (η διεύθυνση έρχεται από τη σελίδα).
    func discard(_ raw: String?) {
        guard let raw, let url = URL(string: raw), url.isFileURL,
              url.standardizedFileURL.path.hasPrefix(folder.standardizedFileURL.path + "/") else { return }
        try? FileManager.default.removeItem(at: url)
    }
}
