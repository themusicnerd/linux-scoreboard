const socket = io();
const listeners = new Set();
let currentState = null;

socket.on("scoreboard:state", (state) => {
  currentState = state;
  for (const listener of listeners) listener(state);
});

export function onState(listener) {
  listeners.add(listener);
  if (currentState) listener(currentState);
  return () => listeners.delete(listener);
}

export function getState() {
  return currentState;
}

export function sendCommand(type, payload = {}) {
  return new Promise((resolve, reject) => {
    socket.timeout(4000).emit("scoreboard:command", { type, payload }, (error, response) => {
      if (error) {
        reject(new Error("Scoreboard service did not respond"));
        return;
      }
      if (!response?.ok) {
        reject(new Error(response?.error || "Command failed"));
        return;
      }
      resolve(response.state);
    });
  });
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.round(Number(seconds || 0)));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}
