require("dotenv").config();
const express = require("express");
const path = require("path");
const cookieParser = require("cookie-parser");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("./db");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  console.error("Missing JWT_SECRET. Create server/.env from .env.example");
  process.exit(1);
}

app.use(express.json());
app.use(cookieParser());

// Serve frontend
app.use(express.static(path.join(__dirname, "..", "public")));

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "7d" });
}

function auth(req, res, next) {
  const token = req.cookies?.token;
  if (!token) return res.status(401).json({ error: "Not logged in" });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: "Invalid session" });
  }
}

// ---------- AUTH ----------
app.post("/api/auth/signup", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "Missing email/password" });
  if (typeof password !== "string" || password.length < 8) {
    return res.status(400).json({ error: "Password must be at least 8 characters" });
  }

  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email.toLowerCase());
  if (existing) return res.status(409).json({ error: "Email already in use" });

  const password_hash = await bcrypt.hash(password, 12);
  const info = db
    .prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)")
    .run(email.toLowerCase(), password_hash);

  const token = signToken({ id: info.lastInsertRowid, email: email.toLowerCase() });
  res.cookie("token", token, {
    httpOnly: true,
    sameSite: "lax"
  });

  res.json({ ok: true });
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "Missing email/password" });

  const user = db.prepare("SELECT id, email, password_hash FROM users WHERE email = ?").get(email.toLowerCase());
  if (!user) return res.status(401).json({ error: "Invalid credentials" });

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return res.status(401).json({ error: "Invalid credentials" });

  const token = signToken({ id: user.id, email: user.email });
  res.cookie("token", token, {
    httpOnly: true,
    sameSite: "lax"
  });

  res.json({ ok: true });
});

app.post("/api/auth/logout", (req, res) => {
  res.clearCookie("token");
  res.json({ ok: true });
});

app.get("/api/me", auth, (req, res) => {
  res.json({ user: req.user });
});

// ---------- EVENTS ----------
app.get("/api/events", auth, (req, res) => {
  const events = db.prepare(`
    SELECT
      e.id, e.title, e.description, e.starts_at, e.capacity, e.created_by,
      (SELECT COUNT(*) FROM signups s WHERE s.event_id = e.id) AS signed_up_count,
      EXISTS(SELECT 1 FROM signups s2 WHERE s2.event_id = e.id AND s2.user_id = ?) AS i_am_signed_up
    FROM events e
    ORDER BY datetime(e.starts_at) ASC, e.id ASC
  `).all(req.user.id);

  res.json({ events });
});

app.post("/api/events", auth, (req, res) => {
  const { title, description, starts_at, capacity } = req.body || {};
  if (!title || !description || !starts_at || capacity == null) {
    return res.status(400).json({ error: "Missing fields" });
  }
  const cap = Number(capacity);
  if (!Number.isInteger(cap) || cap <= 0) return res.status(400).json({ error: "Capacity must be a positive integer" });

  const info = db.prepare(`
    INSERT INTO events (title, description, starts_at, capacity, created_by)
    VALUES (?, ?, ?, ?, ?)
  `).run(title, description, starts_at, cap, req.user.id);

  res.json({ ok: true, id: info.lastInsertRowid });
});

app.post("/api/events/:id/join", auth, (req, res) => {
  const eventId = Number(req.params.id);
  const event = db.prepare("SELECT id, capacity FROM events WHERE id = ?").get(eventId);
  if (!event) return res.status(404).json({ error: "Event not found" });

  const count = db.prepare("SELECT COUNT(*) AS c FROM signups WHERE event_id = ?").get(eventId).c;
  if (count >= event.capacity) return res.status(409).json({ error: "Event is full" });

  try {
    db.prepare("INSERT INTO signups (user_id, event_id) VALUES (?, ?)").run(req.user.id, eventId);
  } catch {
    return res.status(409).json({ error: "Already signed up" });
  }

  res.json({ ok: true });
});

app.post("/api/events/:id/leave", auth, (req, res) => {
  const eventId = Number(req.params.id);
  db.prepare("DELETE FROM signups WHERE user_id = ? AND event_id = ?").run(req.user.id, eventId);
  res.json({ ok: true });
});

// Fallback: send users to index
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Running on http://localhost:${PORT}`);
});