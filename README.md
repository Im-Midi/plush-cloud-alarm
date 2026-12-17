# Plush Cloud Alarm · 绒云闹钟

A dual-screen alarm clock and daily habit companion built with vanilla HTML, CSS, ES modules, and Web Audio.

![Plush Cloud Alarm preview](./assets/preview.png)

[Watch 1080p 60fps demo video](./demo/绒云闹钟-全功能演示.mp4)

## Features

- **Elastic Pull-to-Snooze**: Pull the sleeping cloud mascot downward to add snooze time in 5-minute increments (`+5 min`, `+10 min`, `+15 min`) with spring return; tap **Turn off** to wake the mascot.
- **Alarm & Chime Editor**: Tap the clock readout to adjust alarm time, preview synthesized morning chimes (Marimba, Wind Chime, Harp), and toggle weekly repeat days.
- **Suggested Alarms & Cross-Screen Drag Scheduling**: Expand the bottom sheet to drag 3D routine stickers across from the alarm screen onto any weekday on the right screen, triggering confetti and schedule dots.
- **Today Dashboard**:
  - 7-day selector with a sliding active capsule
  - Water intake tracker with animated dual waves and hydration log modal
  - Task completion gauge, swipe-left **Tomorrow** deferral with **Undo**, check-off state, and custom task creation
  - 7-day deep/light sleep breakdown editor
  - Up Next card with built-in Pomodoro focus timer
- **Bilingual UI & Synthesized Audio**: Instant English / 中文 toggle and built-in Web Audio feedback with zero external runtime dependencies.

## Quick Start

Requires **Node.js 18+**. No `npm install` needed.

```bash
git clone https://github.com/Im-Midi/plush-cloud-alarm.git
cd plush-cloud-alarm
npm start
```

Open `http://localhost:4321` in your browser. State persists automatically to `localStorage` and local `data/state.json`.

## Project Structure

```text
plush-cloud-alarm/
├── index.html                  # Dual-screen app layout
├── style.css                   # Theme tokens, cards, sheets, and transitions
├── server.mjs                  # Static + JSON state + HTTP Range video server
├── src/
│   ├── app.js                  # State management, gestures, and modals
│   ├── audio.js                # Web Audio chimes and UI sound synthesis
│   ├── motion.js               # Tab indicator and card-to-modal transitions
│   └── stickers.js             # 3D asset mapping and confetti burst
├── assets/                     # 3D transparent PNG illustrations & preview
├── demo/                       # 1080p 60fps recorded demo MP4
└── scripts/
    └── render-demo-video.mjs   # Offline Chrome CDP + FFmpeg 60fps renderer
```

## License

[MIT](./LICENSE)
