// Έλεγχος του κανόνα ενεργοποίησης της επέκτασης κοινοποίησης (macOS, στο CI): ένα λάθος στη σύνταξη δεν το πιάνει η
// μεταγλώττιση — η επέκταση απλώς δεν θα εμφανιζόταν. Χρήση: swift scripts/check-share-rule.swift
import Foundation

let plist = NSDictionary(contentsOfFile: "ios/App/ShareExtension/Info.plist")!
let rule = plist.value(forKeyPath: "NSExtension.NSExtensionAttributes.NSExtensionActivationRule") as! String
let predicate = NSPredicate(format: rule, argumentArray: nil)

// κάθε περίπτωση: οι τύποι των συνημμένων ενός κοινού στοιχείου → πρέπει να εμφανίζεται η επέκταση;
let cases: [(String, [[String]], Bool)] = [
    ("PDF από τα Αρχεία", [["com.adobe.pdf", "public.file-url"]], true),
    ("PDF και διεύθυνση από το Safari", [["com.adobe.pdf"], ["public.url"]], true),
    ("φωτογραφία", [["public.jpeg"]], true),
    ("φωτογραφία HEIC", [["public.heic"]], true),
    ("ιστοσελίδα", [["public.url"]], true),
    ("έγγραφο Word από τα Αρχεία", [["org.openxmlformats.wordprocessingml.document", "public.file-url"]], false),
    ("βίντεο", [["public.mpeg-4"]], false),
    ("σκέτο κείμενο", [["public.plain-text"]], false),
]
var failed = false
for (name, attachments, expected) in cases {
    let input: [String: Any] = ["extensionItems": [["attachments": attachments.map { ["registeredTypeIdentifiers": $0] }]]]
    let ok = predicate.evaluate(with: input) == expected
    print("\(ok ? "✓" : "✗") \(name): \(expected ? "εμφανίζεται" : "δεν εμφανίζεται")")
    if !ok { failed = true }
}
exit(failed ? 1 : 0)
