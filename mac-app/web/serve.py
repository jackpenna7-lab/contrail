#!/usr/bin/env python3
"""Contrail local server (optional).

Serves this folder at http://localhost:8787 and relays the few flight-data APIs that
browsers block cross-origin (adsb.lol, adsb.fi). Only those hosts are allowed.
Google Photorealistic 3D Tiles switch on automatically when a Cesium ion token is present in
$CESIUM_ION_TOKEN or ~/Contrail-src/cesium-token.txt (or ~/Library/Application Support/Contrail/cesium-token.txt).
Run:  python3 serve.py   then open http://localhost:8787 (or http://<your-mac-ip>:8787 on your iPhone, same Wi-Fi)
"""
import http.server, socketserver, urllib.request, urllib.error, urllib.parse, os, sys, json, time, threading

ALLOWED = ('vrs-standing-data.adsb.lol', 'api.adsb.lol', 'opendata.adsb.fi', 'api.adsbdb.com', 'hexdb.io', 'api.airframes.io', 'opensky-network.org')
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8787
HOST = sys.argv[2] if len(sys.argv) > 2 else '0.0.0.0'
os.chdir(os.path.dirname(os.path.abspath(__file__)))

# ---- Google Photorealistic 3D Tiles via Cesium ion (asset 2275207) ----
# The Cesium ion token is read locally and NEVER sent to the page: serve.py does the ion endpoint exchange
# itself and only returns ion's per-session tileset URL/attributions, and only to localhost clients.
# Token lookup order: $CESIUM_ION_TOKEN, ~/Contrail-src/cesium-token.txt, ~/Library/Application Support/Contrail/cesium-token.txt
ION_ASSET = 2275207
TOKEN_FILES = (os.path.expanduser('~/Contrail-src/cesium-token.txt'), os.path.expanduser('~/Library/Application Support/Contrail/cesium-token.txt'))
def ion_token():
    t = os.environ.get('CESIUM_ION_TOKEN', '').strip()
    if t: return t
    for f in TOKEN_FILES:
        try:
            with open(f) as fh:
                t = fh.read().strip()
            if t: return t
        except OSError:
            pass
    return ''
_ion = {'at': 0, 'body': None, 'lock': threading.Lock()}
def ion_endpoint(force=False):
    with _ion['lock']:
        if not force and _ion['body'] and time.time() - _ion['at'] < 1800:
            return 200, _ion['body']
        tok = ion_token()
        if not tok:
            return 404, b'{"error":"no token"}'
        url = 'https://api.cesium.com/v1/assets/%d/endpoint' % ION_ASSET
        req = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + tok, 'User-Agent': 'Contrail/1.0 (personal flight tracker)'})
        try:
            with urllib.request.urlopen(req, timeout=12) as r:
                body = r.read()
            j = json.loads(body)
            out = {k: j[k] for k in ('type', 'externalType', 'options', 'url', 'accessToken', 'attributions') if k in j}
            _ion['body'] = json.dumps(out).encode(); _ion['at'] = time.time()
            return 200, _ion['body']
        except urllib.error.HTTPError as e:
            print('ion endpoint http', e.code, flush=True); return e.code, b'{"error":"ion http %d"}' % e.code
        except Exception as e:
            print('ion endpoint error', type(e).__name__, flush=True); return 502, b'{"error":"ion unreachable"}'

def is_local(addr):
    return addr in ('127.0.0.1', '::1', '::ffff:127.0.0.1')

class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.webp': 'image/webp', '.hdr': 'application/octet-stream', '.bin': 'application/octet-stream', '.json': 'application/json', '.js': 'text/javascript', '.mjs': 'text/javascript', '.ktx2': 'image/ktx2'}
    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        if u.path in ('/ion/status', '/ion/endpoint'):
            if not is_local(self.client_address[0]):
                return self._send(403, b'{"error":"localhost only"}', 'application/json')
            if u.path == '/ion/status':
                return self._send(200, json.dumps({'enabled': bool(ion_token()), 'asset': ION_ASSET}).encode(), 'application/json')
            code, body = ion_endpoint('refresh' in u.query)
            return self._send(code, body, 'application/json')
        if u.path == '/proxy':
            q = urllib.parse.parse_qs(u.query)
            if 'ping' in q:
                return self._send(200, b'contrail-proxy-ok', 'text/plain')
            target = q.get('url', [''])[0]
            host = urllib.parse.urlparse(target).hostname or ''
            if not target.startswith('https://') or host not in ALLOWED:
                return self._send(403, b'host not allowed', 'text/plain')
            try:
                req = urllib.request.Request(target, headers={'User-Agent': 'Contrail/1.0 (personal flight tracker)'})
                with urllib.request.urlopen(req, timeout=12) as r:
                    return self._send(r.status, r.read(), r.headers.get('Content-Type', 'application/json'))
            except urllib.error.HTTPError as e:
                return self._send(e.code, e.read() or b'', e.headers.get('Content-Type', 'text/plain'))
            except Exception as e:
                print('proxy error', host, e, flush=True)
                return self._send(502, str(e).encode(), 'text/plain')
        return super().do_GET()
    # d17: built-in perf logger. The page POSTs one JSON line per second; appended to ~/Library/Logs/Contrail/perf.log
    # (override with $CONTRAIL_PERF_LOG). Localhost only, small bodies only, rotated at 20 MB (perf.log.1).
    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        if u.path != '/perf':
            return self._send(404, b'not found', 'text/plain')
        if not is_local(self.client_address[0]):
            return self._send(403, b'localhost only', 'text/plain')
        try:
            n = int(self.headers.get('Content-Length') or 0)
            if n <= 0 or n > 65536:
                return self._send(413, b'too large', 'text/plain')
            rec = json.loads(self.rfile.read(n).decode('utf-8'))
            line = json.dumps({'ts': time.strftime('%Y-%m-%dT%H:%M:%S%z'), **rec}, separators=(',', ':'))
            with PERF_LOCK:
                d = os.path.dirname(PERF_LOG); os.makedirs(d, exist_ok=True)
                if os.path.exists(PERF_LOG) and os.path.getsize(PERF_LOG) > 20 * 1024 * 1024:
                    os.replace(PERF_LOG, PERF_LOG + '.1')
                with open(PERF_LOG, 'a') as f:
                    f.write(line + '\n')
            return self._send(204, b'', 'text/plain')
        except Exception as e:
            return self._send(400, str(e).encode()[:200], 'text/plain')
    def _send(self, code, body, ctype):
        self.send_response(code); self.send_header('Content-Type', ctype); self.send_header('Cache-Control', 'no-store')
        self.send_header('Access-Control-Allow-Origin', '*'); self.end_headers(); self.wfile.write(body)
    def log_message(self, *a):
        pass

PERF_LOG = os.environ.get('CONTRAIL_PERF_LOG') or os.path.expanduser('~/Library/Logs/Contrail/perf.log')
PERF_LOCK = threading.Lock()

class T(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True; allow_reuse_address = True

print(f'Contrail running at http://localhost:{PORT}  (Ctrl+C to stop)', flush=True)
T((HOST, PORT), H).serve_forever()
