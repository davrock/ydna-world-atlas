#!/usr/bin/env python3
"""Render high-DPI World Y-DNA 1-page poster PNG/PDF and verify all 5 tabs + mobile in headless Chrome."""
import base64
import http.server
import json
import shutil
import socket
import socketserver
import subprocess
import tempfile
import threading
import time
import urllib.request
from pathlib import Path
import websocket

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
POSTER_DIR = ROOT / "poster"
VERIFY_DIR = Path("/tmp/ydna-world-verify")


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def start_server():
    class QuietServer(socketserver.TCPServer):
        allow_reuse_address = True

    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(DIST), **kwargs)

        def log_message(self, format, *args):
            pass

    httpd = QuietServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def start_headless_chrome():
    cdp_port = free_port()
    user_dir = tempfile.mkdtemp(prefix="ydna-world-chrome-")
    chrome = shutil.which("google-chrome") or shutil.which("chromium") or "google-chrome"
    proc = subprocess.Popen(
        [chrome, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", f"--remote-debugging-port={cdp_port}", f"--user-data-dir={user_dir}", "about:blank"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    cdp_base = f"http://127.0.0.1:{cdp_port}"
    deadline = time.time() + 15
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"{cdp_base}/json/version", timeout=1) as r:
                if r.status == 200:
                    return proc, cdp_base, user_dir
        except Exception:
            time.sleep(0.15)
    proc.terminate()
    raise RuntimeError("Headless Chrome did not start in time")


class CdpSession:
    def __init__(self, cdp_base: str, url: str):
        self.cdp_base = cdp_base
        req = urllib.request.Request(f"{cdp_base}/json/new?{url}", method="PUT")
        with urllib.request.urlopen(req, timeout=10) as r:
            info = json.loads(r.read())
        self.target_id = info["id"]
        self.ws = websocket.create_connection(info["webSocketDebuggerUrl"], timeout=30)
        self.mid = 0
        self.errors = []

    def send(self, method: str, params=None):
        self.mid += 1
        cid = self.mid
        self.ws.send(json.dumps({"id": cid, "method": method, "params": params or {}}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get("method") == "Runtime.exceptionThrown":
                self.errors.append(msg["params"]["exceptionDetails"].get("text", "Exception"))
            elif msg.get("method") == "Log.entryAdded":
                entry = msg["params"].get("entry", {})
                if entry.get("level") == "error":
                    self.errors.append(entry.get("text", "Console error"))
            if msg.get("id") == cid:
                if "error" in msg:
                    raise RuntimeError(f"CDP {method} error: {msg['error']}")
                return msg.get("result", {})

    def eval(self, expr: str):
        res = self.send("Runtime.evaluate", {"expression": expr, "returnByValue": True, "awaitPromise": True})
        return res.get("result", {}).get("value")

    def close(self):
        try:
            self.ws.close()
        finally:
            try:
                urllib.request.urlopen(f"{self.cdp_base}/json/close/{self.target_id}", timeout=5)
            except Exception:
                pass


def wait_for(sess: CdpSession, expr: str, timeout=14.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        if sess.eval(expr):
            return True
        time.sleep(0.12)
    return False


def main():
    POSTER_DIR.mkdir(exist_ok=True)
    VERIFY_DIR.mkdir(exist_ok=True)
    httpd, port = start_server()
    base_url = f"http://127.0.0.1:{port}"
    chrome_proc, cdp_base, user_dir = start_headless_chrome()
    print(f"Serving dist/ at {base_url} | Headless CDP at {cdp_base}")

    try:
        ps = CdpSession(cdp_base, f"{base_url}/poster.html")
        try:
            ps.send("Page.enable")
            ps.send("Runtime.enable")
            ps.send("Log.enable")
            ps.send("Emulation.setDeviceMetricsOverride", {"width": 1600, "height": 1120, "deviceScaleFactor": 2, "mobile": False})
            assert wait_for(ps, "document.body.dataset.posterReady === 'true'", timeout=14.0), f"Poster failed: {ps.errors}"
            time.sleep(0.25)
            shot = ps.send("Page.captureScreenshot", {"format": "png", "clip": {"x": 0, "y": 0, "width": 1600, "height": 1120, "scale": 1}, "captureBeyondViewport": True})
            png_path = POSTER_DIR / "YDNA-World-Atlas-2026-12.png"
            png_path.write_bytes(base64.b64decode(shot["data"]))
            print(f"  Wrote {png_path} ({png_path.stat().st_size:,} bytes)")
            pdf = ps.send("Page.printToPDF", {"landscape": False, "printBackground": True, "paperWidth": 1600 / 96.0, "paperHeight": 1120 / 96.0, "marginTop": 0, "marginBottom": 0, "marginLeft": 0, "marginRight": 0, "preferCSSPageSize": True, "scale": 1.0})
            pdf_path = POSTER_DIR / "YDNA-World-Atlas-2026-12.pdf"
            pdf_path.write_bytes(base64.b64decode(pdf["data"]))
            print(f"  Wrote {pdf_path} ({pdf_path.stat().st_size:,} bytes)")
            assert len(ps.errors) == 0, f"Poster JS errors: {ps.errors}"
        finally:
            ps.close()

        app = CdpSession(cdp_base, f"{base_url}/index.html")
        try:
            app.send("Page.enable")
            app.send("Runtime.enable")
            app.send("Log.enable")
            app.send("Emulation.setDeviceMetricsOverride", {"width": 1440, "height": 900, "deviceScaleFactor": 1.5, "mobile": False})
            assert wait_for(app, "document.body.dataset.atlasReady === 'true'", timeout=14.0), f"App failed: {app.errors}"
            time.sleep(0.25)
            assert not app.eval("performance.getEntriesByType('resource').some(r => r.name.includes('countries-50m'))"), "countries-50m loaded eagerly on boot!"

            tabs = [
                ("tab-ltt", "01_ltt_desktop.png", "document.querySelectorAll('#ltt-chart svg path').length > 3", "panel-ltt"),
                ("tab-phylo", "02_phylo_desktop.png", "document.querySelectorAll('#phylo-sunburst svg path').length > 20", "panel-phylo"),
                ("tab-ancient", "03_ancient_desktop.png", "document.querySelectorAll('#anc-map svg circle').length > 50", "panel-ancient"),
                ("tab-geo", "04_geo_desktop.png", "document.querySelectorAll('#world-heatmap-wrap td').length > 100", "panel-geo"),
                ("tab-compare", "05_compare_desktop.png", "document.querySelectorAll('#mrca-output .mrca-clade-card').length === 2", "panel-compare"),
            ]
            for tab_id, fname, check_expr, panel_id in tabs:
                app.eval(f"document.getElementById('overview-drawer').open = false; document.getElementById('{tab_id}').click();")
                if tab_id == "tab-ancient":
                    assert wait_for(app, "document.body.dataset.ancientReady === 'true'", timeout=12.0), "Ancient map did not become ready"
                time.sleep(0.2)
                app.eval(f"document.getElementById('{panel_id}').scrollIntoView({{block: 'start'}});")
                time.sleep(0.2)
                assert app.eval(check_expr), f"Render assertion failed on {tab_id}"
                if tab_id == "tab-ancient":
                    assert app.eval("performance.getEntriesByType('resource').some(r => r.name.includes('countries-50m'))"), "countries-50m did not load on ancient tab!"
                shot = app.send("Page.captureScreenshot", {"format": "png", "captureBeyondViewport": False})
                (VERIFY_DIR / fname).write_bytes(base64.b64decode(shot["data"]))
                print(f"  Captured {VERIFY_DIR / fname} (PASS)")

            app.send("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 844, "deviceScaleFactor": 2, "mobile": True})
            app.eval("document.getElementById('tab-geo').click(); window.scrollTo(0, 0);")
            time.sleep(0.25)
            overflow = app.eval("document.documentElement.scrollWidth - window.innerWidth")
            assert overflow <= 2, f"Mobile overflow: {overflow}px"
            assert len(app.errors) == 0, f"Console/JS errors: {app.errors}"
            print(f"PASS: World Y-DNA Atlas verified across 5 tabs + poster + mobile (overflow={overflow}px, 0 errors)!")
        finally:
            app.close()
    finally:
        chrome_proc.terminate()
        httpd.shutdown()
        shutil.rmtree(user_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
