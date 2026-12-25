import UIKit
import UniformTypeIdentifiers

/// Επέκταση κοινοποίησης: «Manualex» στο φύλλο κοινοποίησης του Safari, του Mail, των Αρχείων. Αποθηκεύει αμέσως ό,τι της
/// δόθηκε (PDF, εικόνα ή διεύθυνση ιστοσελίδας) στον κοινό χώρο και το λέει στον χρήστη. Σε ποιο προϊόν πάει το ρωτά η
/// εφαρμογή όταν ανοίξει: η επέκταση δεν βλέπει τα προϊόντα (είναι κρυπτογραφημένα) και δεν χρησιμοποιεί το δίκτυο.
/// Το iOS δεν επιτρέπει σε επέκταση Share να ανοίξει την εφαρμογή (NSExtensionContext.open: μόνο Today και iMessage).
/// APIs: NSExtensionContext.inputItems / completeRequest(returningItems:completionHandler:),
/// NSItemProvider.loadFileRepresentation(forTypeIdentifier:completionHandler:) (iOS 11+), loadItem(forTypeIdentifier:).
@objc(ShareViewController)
final class ShareViewController: UIViewController {
    private enum Outcome {
        case saved([String])
        case failed(String)
    }

    private let spinner = UIActivityIndicatorView(style: .large)
    private let icon = UIImageView()
    private let titleLabel = UILabel()
    private let nameLabel = UILabel()
    private let messageLabel = UILabel()
    private let button = UIButton(type: .system)

    override func viewDidLoad() {
        super.viewDidLoad()
        layout()
        Task { @MainActor in show(await save()) }
    }

    // MARK: - Αποθήκευση

    private func save() async -> Outcome {
        let items = (extensionContext?.inputItems ?? []).compactMap { $0 as? NSExtensionItem }
        let providers = items.flatMap { $0.attachments ?? [] }
        do {
            var names: [String] = []
            for provider in providers {
                guard let type = Self.fileType(of: provider) else { continue }
                names.append(try await Self.saveFile(provider, type: type))
            }
            // η διεύθυνση μόνο όταν δεν δόθηκε αρχείο: το Safari μπορεί να δώσει και τα δύο για το ίδιο PDF
            if names.isEmpty {
                for provider in providers where provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
                    guard let url = try await provider.loadItem(forTypeIdentifier: UTType.url.identifier) as? URL, url.scheme == "https" else { continue }
                    let title = items.first?.attributedContentText?.string.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                    try SharedInboxStore.addLink(url, title: String(title.prefix(200)))
                    names.append(url.host ?? url.absoluteString)
                }
            }
            return names.isEmpty ? .failed(Self.text("unsupported")) : .saved(names)
        } catch SharedInboxStore.StoreError.tooBig {
            return .failed(Self.text("tooBig"))
        } catch {
            return .failed(Self.text("failed"))
        }
    }

    /// Ο πρώτος τύπος αρχείου που δεχόμαστε: PDF, αλλιώς εικόνα.
    private static func fileType(of provider: NSItemProvider) -> UTType? {
        let types = provider.registeredTypeIdentifiers.compactMap { UTType($0) }
        return types.first { $0.conforms(to: .pdf) } ?? types.first { $0.conforms(to: .image) }
    }

    /// Το προσωρινό αρχείο του συστήματος σβήνεται μόλις επιστρέψει ο χειριστής: αντιγράφεται μέσα σε αυτόν.
    private static func saveFile(_ provider: NSItemProvider, type: UTType) async throws -> String {
        let suggested = provider.suggestedName
        return try await withCheckedThrowingContinuation { done in
            provider.loadFileRepresentation(forTypeIdentifier: type.identifier) { url, error in
                do {
                    guard let url else { throw error ?? CocoaError(.fileReadUnknown) }
                    let name = suggested ?? url.lastPathComponent
                    try SharedInboxStore.addFile(at: url, name: name, mime: type.preferredMIMEType)
                    done.resume(returning: name)
                } catch { done.resume(throwing: error) }
            }
        }
    }

    // MARK: - Οθόνη

    private static func text(_ key: String) -> String { NSLocalizedString(key, comment: "") }

    private func layout() {
        let accent = UIColor(red: 0x27 / 255, green: 0x43 / 255, blue: 0xE0 / 255, alpha: 1)
        view.backgroundColor = .systemBackground
        isModalInPresentation = true // χωρίς τυχαίο κλείσιμο με σύρσιμο στη μέση της αποθήκευσης

        icon.contentMode = .scaleAspectFit
        icon.heightAnchor.constraint(equalToConstant: 64).isActive = true
        style(titleLabel, .title2, .label)
        style(nameLabel, .subheadline, .secondaryLabel)
        nameLabel.numberOfLines = 2
        style(messageLabel, .body, .label)

        var config = UIButton.Configuration.filled()
        config.title = Self.text("ok")
        config.baseBackgroundColor = accent
        config.cornerStyle = .large
        config.contentInsets = NSDirectionalEdgeInsets(top: 14, leading: 20, bottom: 14, trailing: 20)
        button.configuration = config
        button.addAction(UIAction { [weak self] _ in self?.extensionContext?.completeRequest(returningItems: [], completionHandler: nil) }, for: .touchUpInside)

        let stack = UIStackView(arrangedSubviews: [spinner, icon, titleLabel, nameLabel, messageLabel, button])
        stack.axis = .vertical
        stack.spacing = 12
        stack.setCustomSpacing(24, after: messageLabel)
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            stack.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            stack.widthAnchor.constraint(lessThanOrEqualToConstant: 360),
            stack.leadingAnchor.constraint(greaterThanOrEqualTo: view.layoutMarginsGuide.leadingAnchor),
            stack.widthAnchor.constraint(equalTo: view.layoutMarginsGuide.widthAnchor).withPriority(.defaultHigh),
        ])
        [icon, titleLabel, nameLabel, messageLabel, button].forEach { $0.isHidden = true }
        spinner.startAnimating()
    }

    private func style(_ label: UILabel, _ font: UIFont.TextStyle, _ color: UIColor) {
        label.font = .preferredFont(forTextStyle: font)
        label.adjustsFontForContentSizeCategory = true
        label.textColor = color
        label.textAlignment = .center
        label.numberOfLines = 0
    }

    private func show(_ outcome: Outcome) {
        spinner.stopAnimating()
        switch outcome {
        case .saved(let names):
            icon.image = UIImage(systemName: "checkmark.circle.fill")
            icon.tintColor = .systemGreen
            titleLabel.text = Self.text("saved")
            nameLabel.text = names.joined(separator: ", ")
            messageLabel.text = Self.text("next")
        case .failed(let reason):
            icon.image = UIImage(systemName: "exclamationmark.triangle.fill")
            icon.tintColor = .systemOrange
            titleLabel.text = Self.text("notSaved")
            messageLabel.text = reason
        }
        [icon, titleLabel, messageLabel, button].forEach { $0.isHidden = false }
        nameLabel.isHidden = nameLabel.text == nil
        UIAccessibility.post(notification: .screenChanged, argument: titleLabel)
    }
}

private extension NSLayoutConstraint {
    func withPriority(_ priority: UILayoutPriority) -> NSLayoutConstraint {
        self.priority = priority
        return self
    }
}
