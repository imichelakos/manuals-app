import Capacitor
import Foundation

/// Έγγραφα που ήρθαν από την επέκταση κοινοποίησης (ShareExtension) και περιμένουν να μπουν σε προϊόν.
/// Η σελίδα διαβάζει κάθε αρχείο τοπικά (Capacitor.convertFileSrc) και ζητά `remove` μόλις το αποθηκεύσει.
@objc(SharedInboxPlugin)
public class SharedInboxPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SharedInboxPlugin"
    public let jsName = "SharedInbox"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "list", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
    ]

    /// Απάντηση: { entries: [{ id, kind, name, mime, size, url, addedAt, path }] } — path: file:// URL, μόνο για αρχεία.
    @objc func list(_ call: CAPPluginCall) {
        let entries: [[String: Any]] = SharedInboxStore.list().map { entry, file in
            [
                "id": entry.id, "kind": entry.kind, "name": entry.name, "addedAt": entry.addedAt,
                "mime": entry.mime as Any? ?? NSNull(), "size": entry.size as Any? ?? NSNull(), "url": entry.url as Any? ?? NSNull(),
                "path": file?.absoluteString as Any? ?? NSNull(),
            ]
        }
        call.resolve(["entries": entries])
    }

    @objc func remove(_ call: CAPPluginCall) {
        if let id = call.getString("id") { SharedInboxStore.remove(id: id) }
        call.resolve()
    }

    /// «Διαγραφή όλων των δεδομένων»: και όσα περιμένουν.
    @objc func clear(_ call: CAPPluginCall) {
        SharedInboxStore.clear()
        call.resolve()
    }
}
