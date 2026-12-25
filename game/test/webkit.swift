// Runs a piece of code in the game in Safari's engine, without touching Safari, and prints what it gives back and every error on the way.
//   swiftc -O -o /tmp/webkit test/webkit.swift
//   /tmp/webkit 'http://127.0.0.1:5199/?hold' code.js 1440x810        code.js: const T = await import('/test/tour.mjs'); return await T.tour('webkit.jpg');
// The window stays out of sight, so use ?hold and let the code move the game on: a hidden page doesn't run by itself.
import AppKit
import WebKit

let args = CommandLine.arguments, url = URL(string: args[1])!, code = try! String(contentsOfFile: args[2], encoding: .utf8)
let size = (args.count > 3 ? args[3] : "1440x810").split(separator: "x").map { CGFloat(Double($0)!) }
let app = NSApplication.shared; app.setActivationPolicy(.accessory) // no icon in the Dock, and it never takes the keyboard
let config = WKWebViewConfiguration(); config.websiteDataStore = .nonPersistent()
let listen = "window.said = []; for (const k of ['error', 'warn']) { const was = console[k]; console[k] = (...a) => { said.push(k + ': ' + a.map(x => x?.stack ?? String(x)).join(' ').slice(0, 600)); was.apply(console, a); }; } addEventListener('error', e => said.push('crash: ' + e.message + ' ' + e.filename + ':' + e.lineno)); addEventListener('unhandledrejection', e => said.push('refused: ' + (e.reason?.stack ?? e.reason)));"
config.userContentController.addUserScript(WKUserScript(source: listen, injectionTime: .atDocumentStart, forMainFrameOnly: true))
if args.count > 4 { config.userContentController.addUserScript(WKUserScript(source: try! String(contentsOfFile: args[4], encoding: .utf8), injectionTime: .atDocumentStart, forMainFrameOnly: true)) } // something to run before the page does
let screen = NSScreen.main!.visibleFrame
let window = NSWindow(contentRect: NSRect(x: screen.maxX - 4, y: screen.minY, width: size[0], height: size[1]), styleMask: [.borderless], backing: .buffered, defer: false)
let web = WKWebView(frame: NSRect(x: 0, y: 0, width: size[0], height: size[1]), configuration: config); window.contentView = web; window.orderBack(nil)

@MainActor func work() async {
  let t0 = Date(); web.load(URLRequest(url: url))
  while true {
    try? await Task.sleep(nanoseconds: 50_000_000); if let r = try? await web.evaluateJavaScript("!!(window.W && W.ready)") as? Bool, r { break }
    if Date().timeIntervalSince(t0) > 60 { print("never ready:", (try? await web.evaluateJavaScript("said.join('\\n') + ' ' + document.body.innerText")) ?? "?"); exit(1) }
  }
  print(String(format: "ready after %.1f s", Date().timeIntervalSince(t0)))
  do { print(try await web.callAsyncJavaScript(code, arguments: [:], in: nil, contentWorld: .page) ?? "nothing") } catch { print("failed:", (error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error) }
  print((try? await web.evaluateJavaScript("said.length ? said.join('\\n') : 'No errors or warnings.'")) ?? "?"); exit(0)
}
Task { @MainActor in await work() }
app.run()
