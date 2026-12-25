import Foundation

/// Ο κοινός χώρος (App Group) ανάμεσα στην επέκταση κοινοποίησης και στην εφαρμογή: έγγραφα που περιμένουν να μπουν σε
/// προϊόν. Ανήκει και στους δύο στόχους του Xcode. Κάθε εγγραφή είναι ένας φάκελος με `meta.json` και, αν είναι αρχείο, `data`.
/// - Γράφεται πρώτα σε προσωρινό φάκελο και μετά μετονομάζεται: η εφαρμογή δεν βλέπει ποτέ μισή εγγραφή.
/// - Δεν έχει τη δική μας κρυπτογράφηση (η επέκταση δεν έχει πρόσβαση στο κλειδί): προστατεύεται από το iOS
///   (FileProtectionType.complete, αδιάβαστο με κλειδωμένη συσκευή), δεν μπαίνει σε αντίγραφα της συσκευής, και
///   σβήνεται μόλις το έγγραφο αποθηκευτεί στην εφαρμογή.
/// APIs: FileManager.containerURL(forSecurityApplicationGroupIdentifier:) (iOS 7+, nil χωρίς το entitlement).
enum SharedInboxStore {
    static let group = "group.gr.yiami.manuals"
    /// ίδιο όριο με την εφαρμογή (src/services/files.ts: MAX_FILE_BYTES)
    static let maxBytes = 200 * 1024 * 1024

    struct Entry: Codable {
        let id: String
        /// "file" ή "link"
        let kind: String
        let name: String
        var mime: String?
        var size: Int?
        var url: String?
        /// χιλιοστά του δευτερολέπτου από το 1970 (όπως το Date.now() της σελίδας)
        let addedAt: Double
    }

    enum StoreError: Error { case unavailable, tooBig }

    /// nil όταν λείπει το App Group (δεν έχει ρυθμιστεί στην υπογραφή)
    private static func root() -> URL? {
        guard let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) else { return nil }
        var url = container.appendingPathComponent("Inbox", isDirectory: true)
        if !FileManager.default.fileExists(atPath: url.path) {
            try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.complete])
            var values = URLResourceValues()
            values.isExcludedFromBackup = true
            try? url.setResourceValues(values)
        }
        return url
    }

    static func addFile(at source: URL, name: String, mime: String?) throws {
        let size = try source.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
        guard size <= maxBytes else { throw StoreError.tooBig }
        try add(Entry(id: UUID().uuidString, kind: "file", name: name, mime: mime, size: size, addedAt: now()), file: source)
    }

    static func addLink(_ url: URL, title: String) throws {
        try add(Entry(id: UUID().uuidString, kind: "link", name: title, url: url.absoluteString, addedAt: now()), file: nil)
    }

    private static func now() -> Double { (Date().timeIntervalSince1970 * 1000).rounded() }

    private static func add(_ entry: Entry, file: URL?) throws {
        guard let root = root() else { throw StoreError.unavailable }
        let fm = FileManager.default
        let staging = root.appendingPathComponent(".staging-\(entry.id)", isDirectory: true)
        do {
            try fm.createDirectory(at: staging, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.complete])
            if let file {
                let data = staging.appendingPathComponent("data")
                try fm.copyItem(at: file, to: data)
                try fm.setAttributes([.protectionKey: FileProtectionType.complete], ofItemAtPath: data.path)
            }
            try JSONEncoder().encode(entry).write(to: staging.appendingPathComponent("meta.json"), options: [.atomic, .completeFileProtection])
            try fm.moveItem(at: staging, to: root.appendingPathComponent(entry.id, isDirectory: true))
        } catch {
            try? fm.removeItem(at: staging)
            throw error
        }
    }

    /// Όσα περιμένουν, παλιότερα πρώτα, με τη θέση του αρχείου. Σβήνει προσωρινούς φακέλους που έμειναν στη μέση.
    static func list() -> [(entry: Entry, file: URL?)] {
        guard let root = root(),
              let folders = try? FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: [.creationDateKey]) else { return [] }
        var out: [(entry: Entry, file: URL?)] = []
        for folder in folders {
            if folder.lastPathComponent.hasPrefix(".staging-") {
                let created = (try? folder.resourceValues(forKeys: [.creationDateKey]))?.creationDate ?? .distantPast
                if Date().timeIntervalSince(created) > 3600 { try? FileManager.default.removeItem(at: folder) }
                continue
            }
            guard let meta = try? Data(contentsOf: folder.appendingPathComponent("meta.json")),
                  let entry = try? JSONDecoder().decode(Entry.self, from: meta), entry.id == folder.lastPathComponent else { continue }
            out.append((entry, entry.kind == "file" ? folder.appendingPathComponent("data") : nil))
        }
        return out.sorted { $0.entry.addedAt < $1.entry.addedAt }
    }

    /// Μόνο έγκυρο UUID: η τιμή έρχεται από τη σελίδα και γίνεται όνομα φακέλου.
    static func remove(id: String) {
        guard UUID(uuidString: id) != nil, let root = root() else { return }
        try? FileManager.default.removeItem(at: root.appendingPathComponent(id, isDirectory: true))
    }

    static func clear() {
        guard let root = root() else { return }
        try? FileManager.default.removeItem(at: root)
    }
}
