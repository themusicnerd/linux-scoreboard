# Linux Scoreboard

Ubuntu LTS HDMI scoreboard appliance with a browser-based control page.

This is a standalone project, separate from the HTML5 CG sports graphics server. It is intended for a small Ubuntu hardware box where the HDMI output drives a scoreboard display and another device on the LAN controls teams, logos, scores, period, and clock.

## First Version

- HDMI output: `http://localhost:3000/scoreboard`
- Web control: `http://localhost:3000/scoreboard/control`
- Persistent state: `data/state.json`
- Uploaded logos: `data/logos/`
- Real-time updates through Socket.IO
- No build step

Supported first-pass sports presets:

- Basketball
- Netball
- Indoor soccer
- Volleyball
- Soccer
- Water polo
- Rugby league
- Rugby union
- AFL

## Local Run

```bash
npm install
npm start
```

Open:

- `http://localhost:3000/scoreboard/control` on a laptop, tablet, or phone
- `http://localhost:3000/scoreboard` on the Ubuntu box HDMI display

## Ubuntu LTS Appliance Notes

Target baseline:

- Ubuntu 24.04 LTS or current Ubuntu LTS
- Node.js 20 LTS or newer
- Chromium browser for kiosk HDMI output
- Optional systemd services for the Node app and Chromium kiosk

Install dependencies:

```bash
sudo apt update
sudo apt install -y curl git chromium-browser
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

Clone and run:

```bash
git clone https://github.com/themusicnerd/linux-scoreboard.git
cd linux-scoreboard
npm install
npm start
```

Kiosk output example:

```bash
chromium-browser \
  --kiosk \
  --noerrdialogs \
  --disable-infobars \
  --autoplay-policy=no-user-gesture-required \
  http://localhost:3000/scoreboard
```

For a dedicated appliance, run the Node app as a systemd service and launch Chromium after the graphical session starts. See `docs/APPLIANCE_CONTEXT.md` for the pickup context.

Service templates are included:

- `deploy/systemd/linux-scoreboard.service`
- `deploy/systemd/linux-scoreboard-kiosk.service`

Installer starter:

```bash
sudo scripts/install-ubuntu.sh
```

## Environment

- `PORT`: HTTP port, default `3000`
- `SCOREBOARD_DATA_DIR`: state/logo storage directory, default `./data`

## Repository Scope

This repo is deliberately small. It should stay appliance-first:

- one service
- one HDMI output page
- one web control page
- persistent local state
- clear Ubuntu deployment path

Future work can add sport-specific scoring modes, hardware button input, serial scoreboard ingest, screen rotation support, and a hardened first-boot setup flow.
