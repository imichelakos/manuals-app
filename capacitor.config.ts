import type { CapacitorConfig } from '@capacitor/cli';

// iOS / iPadOS: ο ίδιος κώδικας με το web app (React/Vite), πακεταρισμένος μέσα στην εφαρμογή — δουλεύει χωρίς σύνδεση.
// Οριστικά (απόφαση 25/12/2026). Το appId δεν φαίνεται στον χρήστη, δεν ακολουθεί το όνομα και δεν αλλάζει μετά το πρώτο
// ανέβασμα στο App Store Connect. Τα εσωτερικά ονόματα «manuals-…» (βάση, ρυθμίσεις, μορφή αντιγράφου) μένουν: κρατούν τα
// δεδομένα που υπάρχουν ήδη στις συσκευές.
const config: CapacitorConfig = {
  appId: 'gr.yiami.manuals',
  appName: 'Manualex',
  webDir: 'dist',
  // χωρίς καταγραφή των μηνυμάτων JS↔native: αλλιώς η κονσόλα της συσκευής θα έδειχνε περιεχόμενο αρχείων (base64)
  loggingBehavior: 'none',
  ios: {
    // χωρίς σταθερό backgroundColor: το Capacitor βάζει UIColor.systemBackground, που ακολουθεί φωτεινή/σκοτεινή εμφάνιση
    // (με σταθερό ανοιχτό χρώμα, οι άκρες και το φόντο πίσω από τη σελίδα έμεναν φωτεινά και στο σκοτεινό θέμα)
    contentInset: 'never', // safe area μέσω CSS env()
  },
};

export default config;
