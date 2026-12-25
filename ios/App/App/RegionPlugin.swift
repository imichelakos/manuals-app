import Capacitor
import Foundation

/// Το νόμισμα της περιοχής της συσκευής (Locale.current.currency, iOS 16+): προεπιλογή για την πρώτη τιμή αγοράς.
/// { currency: "PLN" | null }
@objc(RegionPlugin)
public class RegionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RegionPlugin"
    public let jsName = "Region"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "info", returnType: CAPPluginReturnPromise),
    ]

    @objc func info(_ call: CAPPluginCall) {
        if let code = Locale.current.currency?.identifier { call.resolve(["currency": code]) } else { call.resolve(["currency": NSNull()]) }
    }
}
