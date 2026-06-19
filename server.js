import express from "express";
import http from "http";
import { Server } from "socket.io";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.SCOREBOARD_DATA_DIR || path.join(__dirname, "data");
const STATE_FILE = path.join(DATA_DIR, "state.json");
const LOGO_DIR = path.join(DATA_DIR, "logos");

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(LOGO_DIR, { recursive: true });

const app = express();
app.use(express.json({ limit: "15mb" }));
app.use("/scoreboard/assets", express.static(path.join(__dirname, "public")));
app.use("/scoreboard/logos", express.static(LOGO_DIR));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const nowIso = () => new Date().toISOString();

function defaultState() {
  return {
    product: "Linux Scoreboard",
    sport: "basketball",
    title: "Home Game",
    venue: "Ubuntu HDMI Output",
    periodLabel: "Q1",
    clockSeconds: 600,
    clockRunning: false,
    clockStartedAt: null,
    showClock: true,
    showLogos: true,
    theme: "arena",
    brightness: 1,
    home: {
      name: "Home Team",
      short: "HOME",
      color: "#0f766e",
      logoUrl: ""
    },
    away: {
      name: "Away Team",
      short: "AWAY",
      color: "#b91c1c",
      logoUrl: ""
    },
    score: {
      home: 0,
      away: 0
    },
    updatedAt: nowIso()
  };
}

let state = loadState();
let saveTimer = null;

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function cleanText(value, fallback = "") {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text || fallback;
}

function cleanColor(value, fallback) {
  const text = String(value || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(text) ? text : fallback;
}

function normalizeTeam(raw, fallback) {
  const source = raw && typeof raw === "object" ? raw : {};
  return {
    name: cleanText(source.name, fallback.name),
    short: cleanText(source.short, fallback.short).slice(0, 8).toUpperCase(),
    color: cleanColor(source.color, fallback.color),
    logoUrl: cleanText(source.logoUrl, "")
  };
}

function normalizeState(raw) {
  const fallback = defaultState();
  const source = raw && typeof raw === "object" ? raw : {};
  const clockStartedAt = source.clockStartedAt === null || source.clockStartedAt === undefined
    ? null
    : Number(source.clockStartedAt);
  const normalized = {
    ...fallback,
    product: cleanText(source.product, fallback.product),
    sport: cleanText(source.sport, fallback.sport).toLowerCase(),
    title: cleanText(source.title, fallback.title),
    venue: cleanText(source.venue, fallback.venue),
    periodLabel: cleanText(source.periodLabel, fallback.periodLabel).slice(0, 16),
    clockSeconds: Math.round(clampNumber(source.clockSeconds, 0, 99 * 60 + 59, fallback.clockSeconds)),
    clockRunning: Boolean(source.clockRunning),
    clockStartedAt: Number.isFinite(clockStartedAt) && clockStartedAt > 0 ? clockStartedAt : null,
    showClock: source.showClock !== false,
    showLogos: source.showLogos !== false,
    theme: ["arena", "light", "classic"].includes(source.theme) ? source.theme : fallback.theme,
    brightness: clampNumber(source.brightness, 0.25, 1, fallback.brightness),
    home: normalizeTeam(source.home, fallback.home),
    away: normalizeTeam(source.away, fallback.away),
    score: {
      home: Math.round(clampNumber(source.score?.home, 0, 999, fallback.score.home)),
      away: Math.round(clampNumber(source.score?.away, 0, 999, fallback.score.away))
    },
    updatedAt: cleanText(source.updatedAt, nowIso())
  };
  if (normalized.clockRunning && !normalized.clockStartedAt) {
    normalized.clockStartedAt = Date.now();
  }
  return normalized;
}

function currentClockSeconds(input = state, atMs = Date.now()) {
  const seconds = Math.round(clampNumber(input.clockSeconds, 0, 99 * 60 + 59, 0));
  if (!input.clockRunning || !input.clockStartedAt) return seconds;
  const elapsed = Math.floor((atMs - Number(input.clockStartedAt)) / 1000);
  return Math.max(0, seconds - Math.max(0, elapsed));
}

function materializeClock() {
  state.clockSeconds = currentClockSeconds();
  state.clockStartedAt = state.clockRunning && state.clockSeconds > 0 ? Date.now() : null;
  if (state.clockSeconds <= 0) state.clockRunning = false;
}

function loadState() {
  try {
    if (!fs.existsSync(STATE_FILE)) return defaultState();
    return normalizeState(JSON.parse(fs.readFileSync(STATE_FILE, "utf8")));
  } catch (error) {
    console.warn("Failed to load state:", error?.message || error);
    return defaultState();
  }
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  }, 200);
}

function publicState() {
  return {
    ...state,
    clockSeconds: currentClockSeconds(),
    serverNowMs: Date.now()
  };
}

function broadcast() {
  state.updatedAt = nowIso();
  scheduleSave();
  io.emit("scoreboard:state", publicState());
}

function mergeSettings(payload = {}) {
  materializeClock();
  state = normalizeState({
    ...state,
    sport: payload.sport ?? state.sport,
    title: payload.title ?? state.title,
    venue: payload.venue ?? state.venue,
    periodLabel: payload.periodLabel ?? state.periodLabel,
    showClock: payload.showClock ?? state.showClock,
    showLogos: payload.showLogos ?? state.showLogos,
    theme: payload.theme ?? state.theme,
    brightness: payload.brightness ?? state.brightness,
    home: { ...state.home, ...(payload.home || {}) },
    away: { ...state.away, ...(payload.away || {}) }
  });
}

function handleCommand(type, payload = {}) {
  const command = String(type || "").trim().toUpperCase();
  if (command !== "CLOCK_TICK") materializeClock();

  if (command === "SETTINGS_SET") {
    mergeSettings(payload);
  } else if (command === "SCORE_SET") {
    state.score.home = Math.round(clampNumber(payload.home ?? state.score.home, 0, 999, state.score.home));
    state.score.away = Math.round(clampNumber(payload.away ?? state.score.away, 0, 999, state.score.away));
  } else if (command === "SCORE_DELTA") {
    const side = payload.side === "away" ? "away" : "home";
    state.score[side] = Math.round(clampNumber(state.score[side] + Number(payload.delta || 0), 0, 999, state.score[side]));
  } else if (command === "CLOCK_SET") {
    state.clockSeconds = Math.round(clampNumber(payload.seconds, 0, 99 * 60 + 59, state.clockSeconds));
    state.clockRunning = false;
    state.clockStartedAt = null;
  } else if (command === "CLOCK_START") {
    state.clockRunning = state.clockSeconds > 0;
    state.clockStartedAt = state.clockRunning ? Date.now() : null;
  } else if (command === "CLOCK_PAUSE") {
    state.clockRunning = false;
    state.clockStartedAt = null;
  } else if (command === "CLOCK_RESET") {
    state.clockSeconds = Math.round(clampNumber(payload.seconds ?? 600, 0, 99 * 60 + 59, 600));
    state.clockRunning = false;
    state.clockStartedAt = null;
  } else if (command === "RESET_MATCH") {
    const keepTeams = Boolean(payload.keepTeams);
    const base = defaultState();
    state = normalizeState({
      ...base,
      home: keepTeams ? state.home : base.home,
      away: keepTeams ? state.away : base.away,
      sport: state.sport,
      theme: state.theme
    });
  } else {
    throw new Error(`Unknown command: ${command || "missing"}`);
  }

  state = normalizeState(state);
  broadcast();
}

function decodeDataUrl(dataUrl) {
  const match = String(dataUrl || "").match(/^data:(image\/(?:png|jpeg|jpg|webp|gif|svg\+xml));base64,(.+)$/i);
  if (!match) throw new Error("Logo must be a PNG, JPEG, WebP, GIF, or SVG data URL");
  const mime = match[1].toLowerCase();
  const extension = mime.includes("jpeg") || mime.includes("jpg")
    ? ".jpg"
    : mime.includes("webp")
      ? ".webp"
      : mime.includes("gif")
        ? ".gif"
        : mime.includes("svg")
          ? ".svg"
          : ".png";
  return { buffer: Buffer.from(match[2], "base64"), extension };
}

app.get("/", (_req, res) => res.redirect("/scoreboard/control"));
app.get("/scoreboard", (_req, res) => res.sendFile(path.join(__dirname, "public", "scoreboard.html")));
app.get("/scoreboard/control", (_req, res) => res.sendFile(path.join(__dirname, "public", "control.html")));
app.get("/api/scoreboard/state", (_req, res) => res.json({ ok: true, state: publicState() }));

app.post("/api/scoreboard/logo", (req, res) => {
  try {
    const side = req.body?.side === "away" ? "away" : "home";
    const { buffer, extension } = decodeDataUrl(req.body?.dataUrl);
    if (buffer.length > 8 * 1024 * 1024) throw new Error("Logo upload is limited to 8 MB");
    const filename = `${side}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${extension}`;
    fs.writeFileSync(path.join(LOGO_DIR, filename), buffer);
    res.json({ ok: true, logoUrl: `/scoreboard/logos/${filename}` });
  } catch (error) {
    res.status(400).json({ ok: false, error: error?.message || "Logo upload failed" });
  }
});

io.on("connection", (socket) => {
  socket.emit("scoreboard:state", publicState());
  socket.on("scoreboard:command", (message, ack) => {
    try {
      handleCommand(message?.type, message?.payload || {});
      ack?.({ ok: true, state: publicState() });
    } catch (error) {
      ack?.({ ok: false, error: error?.message || "Command failed" });
    }
  });
});

setInterval(() => {
  if (!state.clockRunning) return;
  if (currentClockSeconds() <= 0) {
    materializeClock();
    broadcast();
    return;
  }
  io.emit("scoreboard:state", publicState());
}, 1000);

server.listen(PORT, "0.0.0.0", () => {
  console.log(`linux-scoreboard listening on http://0.0.0.0:${PORT}`);
  console.log(`HDMI output: http://localhost:${PORT}/scoreboard`);
  console.log(`Web control: http://localhost:${PORT}/scoreboard/control`);
});
