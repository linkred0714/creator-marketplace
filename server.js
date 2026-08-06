const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');
const STATIC_ROOT = __dirname;

function ensureDataFile() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({
      users: [
        {
          id: 1,
          name: 'Chris',
          email: 'chris@example.com',
          password: '123456',
          bio: 'Video creator, merch seller, and business connector.',
          specialty: 'Music, merch, and content deals',
          location: 'Los Angeles, CA',
          avatar: '',
          listings: [
            {
              id: 1,
              title: 'Limited hoodie',
              price: 39.99,
              description: 'A premium hoodie for creators and fans.',
              videoUrl: 'https://www.w3schools.com/html/mov_bbb.mp4',
              imageUrl: ''
            }
          ]
        }
      ],
      chats: {},
      purchases: []
    }, null, 2));
  }
}

function readData() {
  ensureDataFile();
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(payload));
}

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.html': return 'text/html; charset=utf-8';
    case '.css': return 'text/css; charset=utf-8';
    case '.js': return 'application/javascript; charset=utf-8';
    case '.json': return 'application/json; charset=utf-8';
    case '.png': return 'image/png';
    case '.jpg':
    case '.jpeg': return 'image/jpeg';
    case '.svg': return 'image/svg+xml';
    default: return 'text/plain; charset=utf-8';
  }
}

function serveStatic(req, res) {
  let filePath = req.url === '/' ? '/index.html' : req.url;
  const decodedPath = decodeURIComponent(filePath);
  const safePath = path.normalize(decodedPath).replace(/^\/+/, '');
  const fullPath = path.join(STATIC_ROOT, safePath);

  if (!fullPath.startsWith(STATIC_ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(fullPath, (error, data) => {
    if (error) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    res.writeHead(200, { 'Content-Type': getContentType(fullPath) });
    res.end(data);
  });
}

function handleApi(req, res) {
  const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
  const pathname = parsedUrl.pathname;

  if (req.method === 'GET' && pathname === '/api/creators') {
    const data = readData();
    const creators = data.users.map((user) => ({
      ...user,
      password: undefined
    }));
    sendJson(res, 200, { users: creators });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/chats') {
    const data = readData();
    const userId = parsedUrl.searchParams.get('userId');
    const profileId = parsedUrl.searchParams.get('profileId');
    if (!userId || !profileId) {
      sendJson(res, 400, { error: 'Missing userId or profileId' });
      return;
    }
    const key = `${Math.min(Number(userId), Number(profileId))}-${Math.max(Number(userId), Number(profileId))}`;
    sendJson(res, 200, { messages: data.chats[key] || [] });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/signup') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const data = readData();
      const payload = JSON.parse(body || '{}');
      const existing = data.users.find((user) => user.email.toLowerCase() === payload.email.toLowerCase());
      if (existing) {
        sendJson(res, 409, { error: 'Email already in use' });
        return;
      }

      const newUser = {
        id: Date.now(),
        name: payload.name,
        email: payload.email,
        password: payload.password,
        bio: payload.bio,
        specialty: 'New creator ready to sell',
        location: payload.location || '',
        avatar: payload.avatar || '',
        listings: []
      };
      data.users.push(newUser);
      writeData(data);
      sendJson(res, 201, { user: { ...newUser, password: undefined } });
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/login') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const data = readData();
      const payload = JSON.parse(body || '{}');
      const user = data.users.find((entry) => entry.email.toLowerCase() === payload.email.toLowerCase() && entry.password === payload.password);
      if (!user) {
        sendJson(res, 401, { error: 'Invalid credentials' });
        return;
      }
      sendJson(res, 200, { user: { ...user, password: undefined } });
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/listings') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const data = readData();
      const payload = JSON.parse(body || '{}');
      const user = data.users.find((entry) => entry.id === Number(payload.userId));
      if (!user) {
        sendJson(res, 401, { error: 'Please log in first' });
        return;
      }

      user.listings.unshift({
        id: Date.now(),
        title: payload.title,
        price: Number(payload.price || 0),
        description: payload.description || 'New listing from the creator.',
        videoUrl: payload.videoUrl || '',
        imageUrl: payload.imageUrl || ''
      });
      writeData(data);
      sendJson(res, 201, { user: { ...user, password: undefined } });
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/messages') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const data = readData();
      const payload = JSON.parse(body || '{}');
      const key = `${Math.min(Number(payload.profileId), Number(payload.userId))}-${Math.max(Number(payload.profileId), Number(payload.userId))}`;
      if (!data.chats[key]) {
        data.chats[key] = [];
      }
      data.chats[key].push({ sender: Number(payload.userId), text: payload.text });
      writeData(data);
      sendJson(res, 200, { messages: data.chats[key] });
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/purchase') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const data = readData();
      const payload = JSON.parse(body || '{}');
      data.purchases.push({
        id: Date.now(),
        userId: Number(payload.userId),
        listingTitle: payload.listingTitle,
        message: payload.message || 'Purchase request received.'
      });
      writeData(data);
      sendJson(res, 200, { success: true });
    });
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/api/')) {
    handleApi(req, res);
  } else {
    serveStatic(req, res);
  }
});

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
