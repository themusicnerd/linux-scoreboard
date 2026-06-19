# Appliance Context

## Goal

Build a dedicated Linux scoreboard appliance for Ubuntu LTS hardware.

The appliance should boot into a fullscreen HDMI scoreboard output while exposing a LAN web control page for match setup and live operation.

## Current Architecture

- `server.js`
  - Express server
  - Socket.IO state sync
  - JSON state persistence
  - logo upload endpoint
- `public/scoreboard.html`
  - fullscreen HDMI output
- `public/control.html`
  - setup and live control UI
- `data/state.json`
  - generated runtime state
- `data/logos/`
  - generated uploaded logo files

## Routes

- `/scoreboard`
  - HDMI output page for the local display
- `/scoreboard/control`
  - browser control page for operators
- `/api/scoreboard/state`
  - current state snapshot
- `/api/scoreboard/logo`
  - image upload endpoint used by the control UI

## Hardware Assumptions

- Ubuntu LTS mini PC, NUC, or similar small box
- HDMI connected to scoreboard display
- Wired Ethernet preferred
- Browser control from another device on the same network
- Chromium running in kiosk mode on the appliance

## First Boot Target

The first useful deployment should:

1. Start the Node service.
2. Open Chromium fullscreen to `http://localhost:3000/scoreboard`.
3. Let an operator visit `http://DEVICE-IP:3000/scoreboard/control`.
4. Persist team names, colours, logos, scores, period, clock, theme, and display toggles.

## Next Engineering Steps

- Harden the included systemd unit files for the target hardware user/session.
- Add screen orientation and resolution notes for the actual HDMI display.
- Add optional hostname setup such as `linux-scoreboard.local`.
- Add sport-specific score controls, for example AFL goals/behinds and volleyball sets.
- Add keyboard or GPIO input support for dedicated hardware buttons.
- Add an admin page for network/device diagnostics.
- Add export/import for fixture presets.
