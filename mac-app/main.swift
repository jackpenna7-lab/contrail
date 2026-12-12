// Contrail.app — native macOS shell for the Contrail flight tracker.
// AppKit window + WKWebView, with a bundled local server (serve.py via python3) that relays
// adsb.lol / adsb.fi / adsbdb / airframes so no public CORS relay is needed.
import Cocoa
import WebKit
import Darwin

let logDir = URL(fileURLWithPath: "/tmp/contrail")
let shotDir = logDir.appendingPathComponent("shots")
func logLine(_ file: String, _ s: String) {
    let url = logDir.appendingPathComponent(file)
    let line = "[\(ISO8601DateFormatter().string(from: Date()))] \(s)\n"
    if let h = try? FileHandle(forWritingTo: url) { h.seekToEndOfFile(); h.write(line.data(using: .utf8)!); try? h.close() }
    else { try? line.data(using: .utf8)!.write(to: url) }
}

func freePort() -> Int {
    let fd = socket(AF_INET, SOCK_STREAM, 0); defer { close(fd) }
    var addr = sockaddr_in(); addr.sin_family = sa_family_t(AF_INET); addr.sin_port = 0; addr.sin_addr.s_addr = inet_addr("127.0.0.1")
    var len = socklen_t(MemoryLayout<sockaddr_in>.size)
    _ = withUnsafePointer(to: &addr) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { bind(fd, $0, len) } }
    _ = withUnsafeMutablePointer(to: &addr) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { getsockname(fd, $0, &len) } }
    let p = Int(UInt16(bigEndian: addr.sin_port)); return p > 0 ? p : 8797
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate, NSWindowDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var server: Process?
    var port = 0
    var tour = CommandLine.arguments.contains("--tour")

    func applicationDidFinishLaunching(_ n: Notification) {
        try? FileManager.default.createDirectory(at: shotDir, withIntermediateDirectories: true)
        try? "".write(to: logDir.appendingPathComponent("console.log"), atomically: true, encoding: .utf8)
        logLine("app.log", "launch \(CommandLine.arguments) macOS \(ProcessInfo.processInfo.operatingSystemVersionString)")
        buildMenu()
        buildWindow()
        startServer()
    }

    func buildMenu() {
        let main = NSMenu()
        let appItem = NSMenuItem(); main.addItem(appItem)
        let app = NSMenu()
        app.addItem(withTitle: "About Contrail", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "Hide Contrail", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: "Quit Contrail", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = app
        let editItem = NSMenuItem(); main.addItem(editItem)
        let edit = NSMenu(title: "Edit")
        edit.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = edit
        let viewItem = NSMenuItem(); main.addItem(viewItem)
        let view = NSMenu(title: "View")
        view.addItem(withTitle: "Reload", action: #selector(reload), keyEquivalent: "r")
        let fs = NSMenuItem(title: "Enter Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f"); fs.keyEquivalentModifierMask = [.command, .control]; view.addItem(fs)
        view.addItem(withTitle: "Open in Chrome", action: #selector(openChrome), keyEquivalent: "")
        viewItem.submenu = view
        let winItem = NSMenuItem(); main.addItem(winItem)
        let win = NSMenu(title: "Window"); win.addItem(withTitle: "Minimize", action: #selector(NSWindow.miniaturize(_:)), keyEquivalent: "m"); winItem.submenu = win
        NSApp.windowsMenu = win
        NSApp.mainMenu = main
    }

    func buildWindow() {
        let scr = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        let w = min(1600, scr.width * 0.9), h = min(1000, scr.height * 0.9)
        window = NSWindow(contentRect: NSRect(x: scr.midX - w / 2, y: scr.midY - h / 2, width: w, height: h),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        window.title = "Contrail"
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.appearance = NSAppearance(named: .darkAqua)
        window.backgroundColor = .black
        window.collectionBehavior = [.fullScreenPrimary]
        window.minSize = NSSize(width: 720, height: 480)
        window.delegate = self
        window.setFrameAutosaveName("ContrailMain")

        let cfg = WKWebViewConfiguration()
        let ucc = WKUserContentController()
        ucc.add(self, name: "log"); ucc.add(self, name: "snap"); ucc.add(self, name: "saveimg")
        let bridge = """
        (function(){ const post=(lvl,a)=>{ try{ window.webkit.messageHandlers.log.postMessage(lvl+': '+(window.top===window?'':'[frame] ')+Array.from(a).map(x=>{ try{ return typeof x==='string'?x:(x&&x.stack)?x.stack:JSON.stringify(x);}catch(e){return String(x);} }).join(' ').slice(0,2000)); }catch(e){} };
          for (const l of ['log','warn','error','info']) { const o=console[l].bind(console); console[l]=function(){ post(l,arguments); o.apply(console,arguments); }; }
          addEventListener('error',e=>post('pageerror',[e.message+' @'+(e.filename||'')+':'+(e.lineno||'')]));
          addEventListener('unhandledrejection',e=>post('rejection',[String(e.reason&&e.reason.stack||e.reason)]));
          if (window.top===window) { try { if (!localStorage.getItem('contrail.quality')) localStorage.setItem('contrail.quality','"ultra"'); } catch(e){}
            setTimeout(async()=>{ let s='webgpu: '+(!!navigator.gpu); try{ if(navigator.gpu){ const a=await navigator.gpu.requestAdapter(); s+=' adapter='+(!!a); } }catch(e){ s+=' err='+e; } post('info',[s]); }, 500); }
        })();
        """
        ucc.addUserScript(WKUserScript(source: bridge, injectionTime: .atDocumentStart, forMainFrameOnly: false))
        cfg.userContentController = ucc
        cfg.preferences.setValue(true, forKey: "developerExtrasEnabled")
        cfg.mediaTypesRequiringUserActionForPlayback = []
        web = WKWebView(frame: window.contentView!.bounds, configuration: cfg)
        web.autoresizingMask = [.width, .height]
        web.navigationDelegate = self; web.uiDelegate = self
        web.setValue(false, forKey: "drawsBackground")
        if #available(macOS 13.3, *) { web.isInspectable = true }
        web.customUserAgent = nil
        window.contentView!.addSubview(web)
        // keep rendering even when the window is covered (otherwise WebKit pauses rAF and the live map/3D stall)
        let occ = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
        if web.responds(to: occ) { typealias F = @convention(c) (AnyObject, Selector, Bool) -> Void; unsafeBitCast(web.method(for: occ), to: F.self)(web, occ, false) }
        let label = NSTextField(labelWithString: "Starting Contrail…"); label.textColor = .secondaryLabelColor; label.font = .systemFont(ofSize: 15, weight: .medium)
        label.frame = NSRect(x: 0, y: h / 2 - 10, width: w, height: 24); label.alignment = .center; label.autoresizingMask = [.width, .minYMargin, .maxYMargin]; label.tag = 77
        window.contentView!.addSubview(label, positioned: .below, relativeTo: web)
        if tour { window.orderBack(nil) } else { window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true) }
        try? "\(window.windowNumber)".write(to: logDir.appendingPathComponent("window-id.txt"), atomically: true, encoding: .utf8)
    }

    func python() -> String? {
        let c = ["/Library/Frameworks/Python.framework/Versions/3.14/bin/python3", "/Library/Frameworks/Python.framework/Versions/Current/bin/python3",
                 "/opt/homebrew/bin/python3", "/usr/local/bin/python3", "/usr/bin/python3"]
        return c.first { FileManager.default.isExecutableFile(atPath: $0) }
    }

    func startServer() {
        let res = Bundle.main.resourceURL!.appendingPathComponent("web")
        guard let py = python() else { logLine("app.log", "no python3 found"); fail("python3 not found — install Python 3 from python.org"); return }
        port = freePort()
        let p = Process()
        p.executableURL = URL(fileURLWithPath: py)
        p.arguments = ["-u", res.appendingPathComponent("serve.py").path, String(port), "127.0.0.1"]
        p.currentDirectoryURL = res
        let out = logDir.appendingPathComponent("server.log")
        FileManager.default.createFile(atPath: out.path, contents: nil)
        if let fh = try? FileHandle(forWritingTo: out) { p.standardOutput = fh; p.standardError = fh }
        do { try p.run() } catch { logLine("app.log", "server failed: \(error)"); fail("Couldn't start the local server: \(error.localizedDescription)"); return }
        server = p
        logLine("app.log", "server pid \(p.processIdentifier) python \(py) port \(port)")
        waitForServer(tries: 0)
    }

    func waitForServer(tries: Int) {
        let url = URL(string: "http://127.0.0.1:\(port)/proxy?ping=1")!
        URLSession.shared.dataTask(with: url) { d, _, _ in
            DispatchQueue.main.async {
                if let d = d, String(data: d, encoding: .utf8) == "contrail-proxy-ok" { self.loadApp() }
                else if tries < 60 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { self.waitForServer(tries: tries + 1) } }
                else { self.fail("The local server didn't respond.") }
            }
        }.resume()
    }

    var appURL: URL { URL(string: "http://127.0.0.1:\(port)/index.html" + (tour ? "#tour=1" : ""))! }
    func loadApp() { logLine("app.log", "loading \(appURL)"); web.load(URLRequest(url: appURL)) }

    func fail(_ msg: String) {
        let a = NSAlert(); a.messageText = "Contrail"; a.informativeText = msg; a.runModal()
    }

    @objc func reload() { web.reload() }
    @objc func openChrome() {
        let chrome = "/Applications/Google Chrome.app"
        guard FileManager.default.fileExists(atPath: chrome) else { fail("Google Chrome isn't installed."); return }
        let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/bin/open")
        p.arguments = ["-na", chrome, "--args", "--app=http://127.0.0.1:\(port)/index.html", "--user-data-dir=/tmp/contrail/chrome-profile"]
        try? p.run()
    }

    func userContentController(_ ucc: WKUserContentController, didReceive m: WKScriptMessage) {
        if m.name == "log", let s = m.body as? String {
            logLine("console.log", s)
            if s.hasPrefix("info: webgpu: false") { logLine("app.log", "WKWebView has no WebGPU — offering Chrome") ; if !self.tour { DispatchQueue.main.async { self.offerChrome() } } }
            if s.contains("TOUR done") && tour { logLine("app.log", "tour finished") }
        } else if m.name == "snap", let name = m.body as? String { snapshot(name) }
        else if m.name == "saveimg", let d = m.body as? [String: Any], let name = d["name"] as? String, let url = d["url"] as? String, let comma = url.firstIndex(of: ",") {
            let safe = name.replacingOccurrences(of: "/", with: "_")
            if let data = Data(base64Encoded: String(url[url.index(after: comma)...])) {
                let ext = url.hasPrefix("data:image/png") ? "png" : "jpg"
                let f = shotDir.appendingPathComponent("\(safe).\(ext)"); try? data.write(to: f); logLine("app.log", "saved \(f.path) \(data.count) bytes")
            }
        }
    }

    var offered = false
    func offerChrome() {
        if offered { return }; offered = true
        let a = NSAlert(); a.messageText = "WebGPU isn't available in this window"
        a.informativeText = "The web-ocean ocean needs WebGPU. Open Contrail in Google Chrome (app mode) instead? Everything else works here."
        a.addButton(withTitle: "Open in Chrome"); a.addButton(withTitle: "Stay here")
        if a.runModal() == .alertFirstButtonReturn { openChrome() }
    }

    func snapshot(_ name: String) {
        let cfg = WKSnapshotConfiguration(); cfg.afterScreenUpdates = true
        web.takeSnapshot(with: cfg) { img, err in
            guard let img = img, let tiff = img.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff), let png = rep.representation(using: .png, properties: [:]) else { logLine("app.log", "snapshot \(name) failed \(String(describing: err))"); return }
            let url = shotDir.appendingPathComponent("\(name).png"); try? png.write(to: url)
            logLine("app.log", "snapshot \(url.path)")
        }
    }

    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { logLine("app.log", "page loaded"); window.contentView?.viewWithTag(77)?.isHidden = true }
    func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { logLine("app.log", "nav fail \(e)") }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { logLine("app.log", "nav fail \(e)") }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { logLine("app.log", "web content process terminated — reloading"); w.reload() }
    // external links open in the default browser
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let u = a.request.url, a.navigationType == .linkActivated, u.host != "127.0.0.1" { NSWorkspace.shared.open(u); decisionHandler(.cancel); return }
        decisionHandler(.allow)
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url { NSWorkspace.shared.open(u) }; return nil
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ n: Notification) { server?.terminate(); logLine("app.log", "quit") }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
