import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

PORT = 3000
ROOT = os.path.dirname(os.path.abspath(__file__))
DATA_FILE = os.path.join(ROOT, 'data.json')


def ensure_data_file():
    if not os.path.exists(DATA_FILE):
        with open(DATA_FILE, 'w', encoding='utf-8') as fh:
            json.dump({
                'users': [{
                    'id': 1,
                    'name': 'Chris',
                    'email': 'chris@example.com',
                    'password': '123456',
                    'bio': 'Video creator, merch seller, and business connector.',
                    'specialty': 'Music, merch, and content deals',
                    'location': 'Los Angeles, CA',
                    'avatar': '',
                    'listings': [{
                        'id': 1,
                        'title': 'Limited hoodie',
                        'price': 39.99,
                        'description': 'A premium hoodie for creators and fans.',
                        'videoUrl': 'https://www.w3schools.com/html/mov_bbb.mp4',
                        'imageUrl': ''
                    }]
                }],
                'chats': {},
                'purchases': []
            }, fh, indent=2)


def read_data():
    ensure_data_file()
    with open(DATA_FILE, 'r', encoding='utf-8') as fh:
        return json.load(fh)


def write_data(data):
    with open(DATA_FILE, 'w', encoding='utf-8') as fh:
        json.dump(data, fh, indent=2)


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == '/api/creators':
            data = read_data()
            creators = [{**user, 'password': None} for user in data['users']]
            self.send_json(200, {'users': creators})
            return

        if parsed.path == '/api/chats':
            data = read_data()
            user_id = parsed.query.split('userId=')[-1].split('&')[0] if 'userId=' in parsed.query else None
            profile_id = parsed.query.split('profileId=')[-1].split('&')[0] if 'profileId=' in parsed.query else None
            if not user_id or not profile_id:
                self.send_json(400, {'error': 'Missing userId or profileId'})
                return
            key = f"{min(int(user_id), int(profile_id))}-{max(int(user_id), int(profile_id))}"
            self.send_json(200, {'messages': data['chats'].get(key, [])})
            return

        self.serve_static()

    def do_POST(self):
        parsed = urlparse(self.path)
        length = int(self.headers.get('Content-Length', '0'))
        body = self.rfile.read(length).decode('utf-8') if length else '{}'
        payload = json.loads(body) if body else {}

        if parsed.path == '/api/signup':
            data = read_data()
            existing = [u for u in data['users'] if u['email'].lower() == payload.get('email', '').lower()]
            if existing:
                self.send_json(409, {'error': 'Email already in use'})
                return
            new_user = {
                'id': int(os.urandom(2).hex(), 16),
                'name': payload.get('name', ''),
                'email': payload.get('email', ''),
                'password': payload.get('password', ''),
                'bio': payload.get('bio', ''),
                'specialty': 'New creator ready to sell',
                'location': payload.get('location', ''),
                'avatar': payload.get('avatar', ''),
                'listings': []
            }
            data['users'].append(new_user)
            write_data(data)
            self.send_json(201, {'user': {**new_user, 'password': None}})
            return

        if parsed.path == '/api/login':
            data = read_data()
            user = next((u for u in data['users'] if u['email'].lower() == payload.get('email', '').lower() and u['password'] == payload.get('password', '')), None)
            if not user:
                self.send_json(401, {'error': 'Invalid credentials'})
                return
            self.send_json(200, {'user': {**user, 'password': None}})
            return

        if parsed.path == '/api/listings':
            data = read_data()
            user = next((u for u in data['users'] if u['id'] == int(payload.get('userId', 0))), None)
            if not user:
                self.send_json(401, {'error': 'Please log in first'})
                return
            user['listings'].insert(0, {
                'id': int(os.urandom(2).hex(), 16),
                'title': payload.get('title', ''),
                'price': float(payload.get('price', 0) or 0),
                'description': payload.get('description', 'New listing from the creator.'),
                'videoUrl': payload.get('videoUrl', ''),
                'imageUrl': payload.get('imageUrl', '')
            })
            write_data(data)
            self.send_json(201, {'user': {**user, 'password': None}})
            return

        if parsed.path == '/api/messages':
            data = read_data()
            key = f"{min(int(payload.get('profileId', 0)), int(payload.get('userId', 0)))}-{max(int(payload.get('profileId', 0)), int(payload.get('userId', 0)))}"
            data['chats'].setdefault(key, [])
            data['chats'][key].append({'sender': int(payload.get('userId', 0)), 'text': payload.get('text', '')})
            write_data(data)
            self.send_json(200, {'messages': data['chats'][key]})
            return

        if parsed.path == '/api/purchase':
            data = read_data()
            data['purchases'].append({
                'id': int(os.urandom(2).hex(), 16),
                'userId': int(payload.get('userId', 0)),
                'listingTitle': payload.get('listingTitle', ''),
                'message': payload.get('message', 'Purchase request received.')
            })
            write_data(data)
            self.send_json(200, {'success': True})
            return

        self.send_json(404, {'error': 'Not found'})

    def serve_static(self):
        path = self.path.split('?', 1)[0]
        if path == '/':
            path = '/index.html'
        normalized = path.lstrip('/')
        file_path = os.path.normpath(os.path.join(ROOT, normalized))
        if not file_path.startswith(ROOT):
            self.send_error(403)
            return
        if os.path.isdir(file_path):
            file_path = os.path.join(file_path, 'index.html')

        if os.path.exists(file_path):
            content_type = self.get_content_type(file_path)
            self.send_response(200)
            self.send_header('Content-Type', content_type)
            self.end_headers()
            with open(file_path, 'rb') as fh:
                self.wfile.write(fh.read())
        else:
            self.send_error(404)

    def get_content_type(self, file_path):
        ext = os.path.splitext(file_path)[1].lower()
        if ext == '.html':
            return 'text/html; charset=utf-8'
        if ext == '.css':
            return 'text/css; charset=utf-8'
        if ext == '.js':
            return 'application/javascript; charset=utf-8'
        if ext == '.json':
            return 'application/json; charset=utf-8'
        if ext in {'.png', '.jpg', '.jpeg'}:
            return 'image/' + ext[1:]
        return 'application/octet-stream'

    def send_json(self, status, payload):
        body = json.dumps(payload).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == '__main__':
    ensure_data_file()
    server = ThreadingHTTPServer(('0.0.0.0', PORT), Handler)
    print(f'Server running at http://localhost:{PORT}')
    server.serve_forever()
