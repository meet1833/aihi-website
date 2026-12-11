# Local preview server for the AIHI site: like `python3 -m http.server`, but tells the
# browser never to cache, so every reload shows the files as they are now.
# Run from the site folder:  python3 tools/serve.py   → http://127.0.0.1:8123/
import http.server
import socketserver
import sys


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
socketserver.TCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(('127.0.0.1', port), NoCache) as httpd:
    print(f'serving on http://127.0.0.1:{port}/', flush=True)
    httpd.serve_forever()
