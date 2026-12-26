import Capacitor
import Foundation

/// Ό,τι ξέρει το iOS για τον χρήστη και δεν φτάνει στη σελίδα:
/// - currency: το νόμισμα της περιοχής της συσκευής (Locale.current.currency, iOS 16+), για την πρώτη τιμή αγοράς
/// - languages: οι γλώσσες του με σειρά προτίμησης (Locale.preferredLanguages), για την εύρεση εγχειριδίου — και όσες δεν
///   έχει η εφαρμογή. Το Locale.current δεν αρκεί: δίνει μόνο γλώσσα που υποστηρίζει η εφαρμογή.
@objc(RegionPlugin)
public class RegionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RegionPlugin"
    public let jsName = "Region"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "info", returnType: CAPPluginReturnPromise),
    ]

    /// { currency: "PLN" | λείπει, languages: ["fr-FR", "el-GR"] }
    @objc func info(_ call: CAPPluginCall) {
        var out: [String: Any] = ["languages": Locale.preferredLanguages]
        if let code = Locale.current.currency?.identifier { out["currency"] = code }
        call.resolve(out)
    }
}
