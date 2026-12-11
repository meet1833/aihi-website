# Local preview server for the AIHI site. Like `python3 -m http.server`, plus two things browsers need:
# - no caching, so every reload shows the files as they are now (no stale script next to a new page)
# - byte ranges (206 Partial Content), without which Safari will not play the films
# Run from the site folder:  python3 tools/serve.py   → http://127.0.0.1:8123/
import http.server
import os
import re
import socketserver
import sys


class Handler(http.server.SimpleHTTPRequestHandler):
    _left = None  # bytes still to send for a range request

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        self.send_header('Accept-Ranges', 'bytes')
        super().end_headers()

    def send_head(self):
        self._left = None
        rng = self.headers.get('Range')
        path = self.translate_path(self.path)
        if not rng or os.path.isdir(path):
            return super().send_head()
        m = re.match(r'\s*bytes=(\d*)-(\d*)\s*$', rng)
        if not m or (m.group(1) == '' and m.group(2) == ''):
            return super().send_head()
        try:
            f = open(path, 'rb')
        except OSError:
            self.send_error(404, 'File not found')
            return None
        size = os.fstat(f.fileno()).st_size
        a, b = m.groups()
        if a == '':  # the last N bytes
            start, end = max(0, size - int(b)), size - 1
        else:
            start = int(a)
            end = min(int(b), size - 1) if b else size - 1
        if start >= size or start > end:
            f.close()
            self.send_response(416)
            self.send_header('Content-Range', f'bytes */{size}')
            self.send_header('Content-Length', '0')
            self.end_headers()
            return None
        self.send_response(206)
        self.send_header('Content-Type', self.guess_type(path))
        self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
        self.send_header('Content-Length', str(end - start + 1))
        self.end_headers()
        f.seek(start)
        self._left = end - start + 1
        return f

    def copyfile(self, source, outputfile):
        left = self._left
        if left is None:
            return super().copyfile(source, outputfile)
        while left > 0:
            buf = source.read(min(256 * 1024, left))
            if not buf:
                break
            outputfile.write(buf)
            left -= len(buf)


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True

    def handle_error(self, request, client_address):
        # browsers drop video requests mid-way all the time; that isn't an error worth a traceback
        if isinstance(sys.exc_info()[1], (BrokenPipeError, ConnectionResetError)):
            return
        super().handle_error(request, client_address)


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
with Server(('127.0.0.1', port), Handler) as httpd:
    print(f'serving on http://127.0.0.1:{port}/', flush=True)
    httpd.serve_forever()
