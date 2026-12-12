import SwiftUI
import Shared

struct ComposeView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> UIViewController {
        MainViewControllerKt.MainViewController(glassTabBars: GlassTabBarHostImpl())
    }
    func updateUIViewController(_ uiViewController: UIViewController, context: Context) {}
}

struct ContentView: View {
    var body: some View {
        ComposeView()
            .ignoresSafeArea()
            // pocketloom://pair?... (system camera or Safari) hands the link to the shared app.
            .onOpenURL { url in PairingInbox.shared.link = url.absoluteString }
    }
}
