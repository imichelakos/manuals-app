import Capacitor
import UIKit
import Vision

/// Οι τέσσερις γωνίες του αντικειμένου (κουτί, εξώφυλλο, ετικέτα) σε μια φωτογραφία, για τα «Όρια φωτογραφίας». Vision, μόνο στη
/// συσκευή. Ο χρήστης βλέπει και διορθώνει το αποτέλεσμα· χωρίς βέβαιη απάντηση επιστρέφεται null.
@objc(PhotoCornersPlugin)
public class PhotoCornersPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PhotoCornersPlugin"
    public let jsName = "PhotoCorners"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "find", returnType: CAPPluginReturnPromise)]

    /// image: JPEG σε base64, ήδη στον σωστό προσανατολισμό. Απάντηση: { corners: [{ x, y } ×4] | null }, σε κλάσματα της εικόνας
    /// με αρχή πάνω αριστερά και σειρά: πάνω αριστερά, πάνω δεξιά, κάτω δεξιά, κάτω αριστερά.
    @objc func find(_ call: CAPPluginCall) {
        guard let b64 = call.getString("image"), let data = Data(base64Encoded: b64), let cg = UIImage(data: data)?.cgImage else {
            call.reject("Δεν δόθηκε εικόνα", "bad-input")
            return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            let corners = PhotoCorners.find(in: cg)?.map { ["x": Double($0.x), "y": Double($0.y)] }
            call.resolve(["corners": corners ?? NSNull()])
        }
    }
}

enum PhotoCorners {
    static func find(in image: CGImage) -> [CGPoint]? {
        let rectangles = VNDetectRectanglesRequest()
        rectangles.minimumSize = 0.25          // πλευρά ως κλάσμα της μικρής πλευράς: όχι QR ή λογότυπα πάνω στο κουτί
        rectangles.minimumAspectRatio = 0.15
        rectangles.quadratureTolerance = 40    // μοίρες απόκλισης από την ορθή γωνία: λοξή θέση
        rectangles.minimumConfidence = 0.6
        rectangles.maximumObservations = 8
        let document = VNDetectDocumentSegmentationRequest()
        let handler = VNImageRequestHandler(cgImage: image, options: [:])
        try? handler.perform([rectangles])
        // το μεγαλύτερο: μέσα σε ένα κουτί υπάρχουν συχνά και μικρότερα πλαίσια
        if let best = rectangles.results?.max(by: { area($0) < area($1) }) { return corners(best) }
        try? handler.perform([document])
        if let page = document.results?.first, page.confidence > 0.8, area(page) > 0.05 { return corners(page) }
        return nil
    }

    /// στο Vision το y μετρά από κάτω
    private static func corners(_ r: VNRectangleObservation) -> [CGPoint] {
        [r.topLeft, r.topRight, r.bottomRight, r.bottomLeft].map { CGPoint(x: min(1, max(0, $0.x)), y: min(1, max(0, 1 - $0.y))) }
    }

    private static func area(_ r: VNRectangleObservation) -> CGFloat {
        let p = [r.topLeft, r.topRight, r.bottomRight, r.bottomLeft]
        return abs(zip(p, p.dropFirst() + p.prefix(1)).reduce(0) { $0 + $1.0.x * $1.1.y - $1.1.x * $1.0.y }) / 2
    }
}
