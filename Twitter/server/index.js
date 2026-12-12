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

const app = express();
app.use(express.json());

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
  res.json(db.prepare(`
    SELECT p.id, p.body, p.created, u.username,
      (SELECT COUNT(*) FROM likes WHERE post_id = p.id) AS likes,
      EXISTS(SELECT 1 FROM likes WHERE post_id = p.id AND user_id = @me) AS liked
    FROM posts p JOIN users u ON u.id = p.user_id
    WHERE p.user_id = @me OR p.user_id IN (SELECT followee FROM follows WHERE follower = @me)
    ORDER BY p.id DESC LIMIT 100`).all({ me: req.user.id }));
});

app.post('/api/posts', auth, (req, res) => {
  const body = String(req.body.body || '').trim().slice(0, 280);
  if (!body) return res.status(400).json({ error: 'Write something before posting' });
  db.prepare('INSERT INTO posts (user_id, body) VALUES (?, ?)').run(req.user.id, body);
  res.json({ ok: true });
});

app.post('/api/posts/:id/like', auth, (req, res) => {
  toggle('DELETE FROM likes WHERE user_id = ? AND post_id = ?', 'INSERT INTO likes VALUES (?, ?)', req.user.id, Number(req.params.id));
  res.json({ ok: true });
});

app.get('/api/users', auth, (req, res) => {
  res.json(db.prepare(`
    SELECT u.id, u.username,
      EXISTS(SELECT 1 FROM follows WHERE follower = @me AND followee = u.id) AS following
    FROM users u WHERE u.id != @me ORDER BY u.username`).all({ me: req.user.id }));
});

app.post('/api/users/:id/follow', auth, (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: 'You cannot follow yourself' });
  toggle('DELETE FROM follows WHERE follower = ? AND followee = ?', 'INSERT INTO follows VALUES (?, ?)', req.user.id, id);
  res.json({ ok: true });
});


const build = path.join(__dirname, '../client/build');
app.use(express.static(build));
app.get('*', (req, res) => res.sendFile(path.join(build, 'index.html')));

app.listen(process.env.PORT || 4000, () => console.log('Twitter server is running'));
