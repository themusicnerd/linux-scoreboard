import { onState, sendCommand, formatClock, getState } from "/scoreboard/assets/client.js";

const $ = (id) => document.getElementById(id);
let applyingState = false;

function secondsFromInputs() {
  const minutes = Math.max(0, Math.min(99, Number($("clockMinutes").value || 0)));
  const seconds = Math.max(0, Math.min(59, Number($("clockSeconds").value || 0)));
  return Math.round(minutes * 60 + seconds);
}

async function uploadLogo(side, file) {
  if (!file) return "";
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read logo file"));
    reader.readAsDataURL(file);
  });
  const response = await fetch("/api/scoreboard/logo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ side, dataUrl })
  });
  const result = await response.json();
  if (!result.ok) throw new Error(result.error || "Logo upload failed");
  return result.logoUrl;
}

function settingsPayload() {
  return {
    sport: $("sport").value,
    title: $("title").value,
    venue: $("venue").value,
    periodLabel: $("periodLabel").value,
    theme: $("theme").value,
    brightness: Number($("brightness").value),
    showClock: $("showClock").checked,
    showLogos: $("showLogos").checked,
    home: {
      name: $("homeName").value,
      short: $("homeShort").value,
      color: $("homeColor").value
    },
    away: {
      name: $("awayName").value,
      short: $("awayShort").value,
      color: $("awayColor").value
    }
  };
}

function setStatus(text) {
  $("status").textContent = text;
}

async function saveSettings() {
  try {
    setStatus("Saving");
    const payload = settingsPayload();
    const homeLogo = $("homeLogo").files?.[0] ? await uploadLogo("home", $("homeLogo").files[0]) : "";
    const awayLogo = $("awayLogo").files?.[0] ? await uploadLogo("away", $("awayLogo").files[0]) : "";
    if (homeLogo) payload.home.logoUrl = homeLogo;
    if (awayLogo) payload.away.logoUrl = awayLogo;
    await sendCommand("SETTINGS_SET", payload);
    $("homeLogo").value = "";
    $("awayLogo").value = "";
    setStatus("Saved");
  } catch (error) {
    setStatus(error.message);
  }
}

function applyState(state) {
  applyingState = true;
  $("sport").value = state.sport;
  $("title").value = state.title;
  $("venue").value = state.venue;
  $("periodLabel").value = state.periodLabel;
  $("theme").value = state.theme;
  $("brightness").value = state.brightness;
  $("showClock").checked = state.showClock;
  $("showLogos").checked = state.showLogos;

  $("homeName").value = state.home.name;
  $("homeShort").value = state.home.short;
  $("homeColor").value = state.home.color;
  $("awayName").value = state.away.name;
  $("awayShort").value = state.away.short;
  $("awayColor").value = state.away.color;

  $("homeScoringLabel").textContent = state.home.short;
  $("awayScoringLabel").textContent = state.away.short;
  $("homeScore").textContent = state.score.home;
  $("awayScore").textContent = state.score.away;

  $("clockReadout").textContent = formatClock(state.clockSeconds);
  $("clockMinutes").value = Math.floor(state.clockSeconds / 60);
  $("clockSeconds").value = state.clockSeconds % 60;
  setStatus(state.clockRunning ? "Clock running" : "Connected");
  applyingState = false;
}

onState(applyState);

$("saveSettings").addEventListener("click", saveSettings);

for (const button of document.querySelectorAll("[data-delta-side]")) {
  button.addEventListener("click", () => {
    sendCommand("SCORE_DELTA", {
      side: button.dataset.deltaSide,
      delta: Number(button.dataset.delta)
    }).catch((error) => setStatus(error.message));
  });
}

$("setClock").addEventListener("click", () => sendCommand("CLOCK_SET", { seconds: secondsFromInputs() }).catch((error) => setStatus(error.message)));
$("startClock").addEventListener("click", () => sendCommand("CLOCK_START").catch((error) => setStatus(error.message)));
$("pauseClock").addEventListener("click", () => sendCommand("CLOCK_PAUSE").catch((error) => setStatus(error.message)));
$("resetClock").addEventListener("click", () => sendCommand("CLOCK_RESET", { seconds: 600 }).catch((error) => setStatus(error.message)));
$("resetMatch").addEventListener("click", () => sendCommand("RESET_MATCH", { keepTeams: true }).catch((error) => setStatus(error.message)));

for (const id of ["sport", "theme", "showClock", "showLogos", "brightness"]) {
  $(id).addEventListener("change", () => {
    if (!applyingState && getState()) saveSettings();
  });
}
