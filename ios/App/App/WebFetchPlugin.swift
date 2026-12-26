import Capacitor
import Foundation

/// Ανάγνωση σελίδων για την αυτόματη εύρεση του εγχειριδίου (src/services/makerSearch.ts), χωρίς τον περιορισμό CORS του
/// WebView. Διαβάζει ΕΩΣ maxBytes και μετά σταματά το αίτημα: για τον έλεγχο «είναι PDF;» φτάνει η αρχή του αρχείου.
/// Το ποιες διευθύνσεις ζητούνται (robots.txt, όρια) το αποφασίζει η σελίδα.
/// APIs: URLSessionDataDelegate (didReceive data, didCompleteWithError), URLSessionTask.cancel().
@objc(WebFetchPlugin)
public class WebFetchPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WebFetchPlugin"
    public let jsName = "WebFetch"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancel", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "discard", returnType: CAPPluginReturnPromise),
    ]

    fileprivate struct Active {
        let task: URLSessionDataTask
        let call: CAPPluginCall
        let maxBytes: Int
        var body = Data()
    }

    fileprivate let folder = HandoffFolder(name: "web-fetch")
    private lazy var delegate = FetchDelegate(owner: self)
    private lazy var session = URLSession(configuration: PrivateWeb.configuration(timeout: 20), delegate: delegate, delegateQueue: nil)
    private var active: [String: Active] = [:]
    private let lock = NSLock()

    /// url: https · id: για ακύρωση · maxBytes · agent: το όνομα της εφαρμογής (User-Agent) · languages: Accept-Language.
    /// Απάντηση, και για κωδικούς σφάλματος: { status, url (μετά τις ανακατευθύνσεις), type, path } — path: αρχείο στα Caches.
    /// Σφάλματα: "cancelled", "network", "bad-input".
    @objc func get(_ call: CAPPluginCall) {
        guard let raw = call.getString("url"), let url = URL(string: raw), url.scheme == "https",
              let id = call.getString("id"), !id.isEmpty, let maxBytes = call.getInt("maxBytes"), maxBytes > 0 else {
            call.reject("Μη έγκυρη διεύθυνση", "bad-input")
            return
        }
        var request = PrivateWeb.request(url)
        if let agent = call.getString("agent") { request.setValue(agent, forHTTPHeaderField: "User-Agent") }
        if let languages = call.getString("languages") { request.setValue(languages, forHTTPHeaderField: "Accept-Language") }
        lock.lock()
        let task = session.dataTask(with: request)
        task.taskDescription = id
        active[id] = Active(task: task, call: call, maxBytes: maxBytes)
        lock.unlock()
        task.resume()
    }

    @objc func cancel(_ call: CAPPluginCall) {
        lock.lock()
        let task = call.getString("id").flatMap { active[$0]?.task }
        lock.unlock()
        task?.cancel()
        call.resolve()
    }

    @objc func discard(_ call: CAPPluginCall) {
        folder.discard(call.getString("path"))
        call.resolve()
    }

    /// Προσθέτει δεδομένα· επιστρέφει την εργασία όταν συμπληρώθηκε το όριο (και τη βγάζει από τις ενεργές).
    fileprivate func append(_ data: Data, to id: String) -> Active? {
        lock.lock()
        defer { lock.unlock() }
        guard let entry = active[id] else { return nil }
        active[id]?.body.append(data.prefix(entry.maxBytes - entry.body.count))
        guard entry.body.count + data.count >= entry.maxBytes else { return nil }
        return active.removeValue(forKey: id)
    }

    fileprivate func take(_ id: String) -> Active? {
        lock.lock()
        defer { lock.unlock() }
        return active.removeValue(forKey: id)
    }

    fileprivate func answer(_ entry: Active) {
        guard let http = entry.task.response as? HTTPURLResponse, let file = try? folder.keep(entry.body) else {
            entry.call.reject("Η ανάγνωση απέτυχε", "network")
            return
        }
        entry.call.resolve([
            "status": http.statusCode,
            "url": http.url?.absoluteString ?? "",
            "type": http.mimeType ?? "",
            "path": file.absoluteString,
        ])
    }
}

private final class FetchDelegate: NSObject, URLSessionDataDelegate {
    private weak var owner: WebFetchPlugin?

    init(owner: WebFetchPlugin) { self.owner = owner }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        guard let owner, let id = dataTask.taskDescription, let full = owner.append(data, to: id) else { return }
        dataTask.cancel()
        owner.answer(full)
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        // όσες συμπλήρωσαν το όριο έχουν ήδη απαντηθεί και δεν είναι πια ενεργές
        guard let owner, let id = task.taskDescription, let entry = owner.take(id) else { return }
        if let error {
            let cancelled = (error as? URLError)?.code == .cancelled
            entry.call.reject(cancelled ? "Ακυρώθηκε" : "Το αίτημα απέτυχε", cancelled ? "cancelled" : "network")
            return
        }
        owner.answer(entry)
    }
}
