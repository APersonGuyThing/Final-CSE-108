const path = require('path');
const crypto = require('crypto');
const express = require('express');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
const db = new Database(process.env.DB_FILE || path.join(__dirname, 'Twitter.db'));
db.exec(`
  CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, hash TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, body TEXT NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP);
  CREATE TABLE IF NOT EXISTS follows (follower INTEGER, followee INTEGER, PRIMARY KEY (follower, followee));
  CREATE TABLE IF NOT EXISTS likes (user_id INTEGER, post_id INTEGER, PRIMARY KEY (user_id, post_id));
`);
// Images live in the same SQLite file, so DB_FILE is the only thing that needs a persistent disk.
const postColumns = db.prepare('PRAGMA table_info(posts)').all().map((c) => c.name);
if (!postColumns.includes('image')) db.exec('ALTER TABLE posts ADD COLUMN image BLOB');
if (!postColumns.includes('image_type')) db.exec('ALTER TABLE posts ADD COLUMN image_type TEXT');

const app = express();
app.use(express.json({ limit: '8mb' })); // image posts arrive as base64 data URLs

const sign = (id, username) => jwt.sign({ id, username }, SECRET, { expiresIn: '7d' });
const auth = (req, res, next) => {
  try {
    req.user = jwt.verify((req.headers.authorization || '').slice(7), SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Please log in' });
  }
};

const toggle = (del, ins, ...args) => {
  if (db.prepare(del).run(...args).changes === 0) db.prepare(ins).run(...args);
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAGIC = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/gif': (b) => b.subarray(0, 4).toString('latin1') === 'GIF8',
  'image/webp': (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
};

// Turns "data:image/png;base64,...." into { type, data }, or throws a user-friendly error.
const parseImage = (dataUrl) => {
  const comma = dataUrl.indexOf(',');
  const head = dataUrl.slice(0, comma);
  const m = /^data:(image\/(?:jpeg|png|gif|webp));base64$/.exec(head);
  if (comma < 0 || !m) throw new Error('Images must be JPG, PNG, GIF or WebP');
  const data = Buffer.from(dataUrl.slice(comma + 1), 'base64');
  if (data.length === 0 || !MAGIC[m[1]](data)) throw new Error('That file is not a valid image');
  if (data.length > MAX_IMAGE_BYTES) throw new Error('Image is too large (5 MB max)');
  return { type: m[1], data };
};

app.post('/api/signup', (req, res) => {
  const username = String(req.body.username || '');
  const password = String(req.body.password || '');
  if (!/^\w{3,20}$/.test(username) || password.length < 6) {
    return res.status(400).json({ error: 'Username: 3-20 letters, numbers or underscores. Password: 6+ characters.' });
  }
  try {
    const { lastInsertRowid } = db
      .prepare('INSERT INTO users (username, hash) VALUES (?, ?)')
      .run(username, bcrypt.hashSync(password, 10)); // bcrypt adds a random salt per password
    res.json({ token: sign(lastInsertRowid, username), username });
  } catch {
    res.status(409).json({ error: 'That username is taken' });
  }
});

app.post('/api/login', (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(String(req.body.username || ''));
  if (!user || !bcrypt.compareSync(String(req.body.password || ''), user.hash)) {
    return res.status(401).json({ error: 'Wrong username or password' });
  }
  res.json({ token: sign(user.id, user.username), username: user.username });
});

app.get('/api/feed', auth, (req, res) => {
  // ?filter=following -> only people you follow (plus your own posts); anything else -> everyone
  const onlyFollowing = req.query.filter === 'following';
  res.json(db.prepare(`
    SELECT p.id, p.body, p.created, p.user_id AS userId, u.username,
      p.image_type IS NOT NULL AS hasImage,
      (SELECT COUNT(*) FROM likes WHERE post_id = p.id) AS likes,
      EXISTS(SELECT 1 FROM likes WHERE post_id = p.id AND user_id = @me) AS liked,
      EXISTS(SELECT 1 FROM follows WHERE follower = @me AND followee = p.user_id) AS following
    FROM posts p JOIN users u ON u.id = p.user_id
    ${onlyFollowing ? 'WHERE p.user_id = @me OR p.user_id IN (SELECT followee FROM follows WHERE follower = @me)' : ''}
    ORDER BY p.id DESC LIMIT 100`).all({ me: req.user.id }));
});

app.post('/api/posts', auth, (req, res) => {
  const body = String(req.body.body || '').trim().slice(0, 280);
  let image = null;
  if (req.body.image) {
    try { image = parseImage(String(req.body.image)); } catch (err) { return res.status(400).json({ error: err.message }); }
  }
  if (!body && !image) return res.status(400).json({ error: 'Write something or add an image before posting' });
  db.prepare('INSERT INTO posts (user_id, body, image, image_type) VALUES (?, ?, ?, ?)')
    .run(req.user.id, body, image && image.data, image && image.type);
  res.json({ ok: true });
});

// Public on purpose: <img> tags cannot send an Authorization header. Post ids are not secret.
app.get('/api/posts/:id/image', (req, res) => {
  const row = db.prepare('SELECT image, image_type FROM posts WHERE id = ? AND image IS NOT NULL').get(Number(req.params.id));
  if (!row) return res.status(404).end();
  res.set({
    'Content-Type': row.image_type,
    'Cache-Control': 'public, max-age=31536000, immutable', // an image never changes once posted
    'X-Content-Type-Options': 'nosniff',
  });
  res.send(row.image);
});

app.post('/api/posts/:id/like', auth, (req, res) => {
  toggle('DELETE FROM likes WHERE user_id = ? AND post_id = ?', 'INSERT INTO likes VALUES (?, ?)', req.user.id, Number(req.params.id));
  res.json({ ok: true });
});

app.get('/api/users', auth, (req, res) => {
  res.json(db.prepare(`
    SELECT u.id, u.username,
      (SELECT COUNT(*) FROM follows WHERE followee = u.id) AS followers,
      (SELECT COUNT(*) FROM posts WHERE user_id = u.id) AS posts,
      EXISTS(SELECT 1 FROM follows WHERE follower = @me AND followee = u.id) AS following
    FROM users u WHERE u.id != @me ORDER BY u.username`).all({ me: req.user.id }));
});

app.post('/api/users/:id/follow', auth, (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: 'You cannot follow yourself' });
  if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(id)) return res.status(404).json({ error: 'That user does not exist' });
  toggle('DELETE FROM follows WHERE follower = ? AND followee = ?', 'INSERT INTO follows VALUES (?, ?)', req.user.id, id);
  res.json({ ok: true });
});

// Always answer API errors (e.g. an oversized upload) as JSON, which is what the client expects.
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Image is too large (5 MB max)' });
  res.status(err.status || 500).json({ error: 'Something went wrong. Try again.' });
});

const build = path.join(__dirname, '../client/build');
app.use(express.static(build));
app.get('*', (req, res) => res.sendFile(path.join(build, 'index.html')));

app.listen(process.env.PORT || 4000, () => console.log('Twitter server is running'));
