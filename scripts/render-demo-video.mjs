import http from 'node:http';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');
const DEMO_DIR = path.join(APP_DIR, 'demo');
const TMP_DIR = path.join(DEMO_DIR, '.tmp');
const VIDEO_ONLY_PATH = path.join(TMP_DIR, 'video-only.mp4');
const AUDIO_WAV_PATH = path.join(TMP_DIR, 'demo-audio.wav');
const FINAL_MP4_PATH = path.join(DEMO_DIR, '绒云闹钟-全功能演示.mp4');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const FPS = 60;
const DURATION_SEC = 36;
const TOTAL_FRAMES = FPS * DURATION_SEC; // 2160 frames
const DT_MS = 1000 / FPS;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

// Virtual clock and Web Animations stepper injected into the stage iframe.
const VIRTUAL_CLOCK_JS = `(() => {
  const OrigDate = window.Date;
  const origSetTimeout = window.setTimeout.bind(window);
  const origClearTimeout = window.clearTimeout.bind(window);
  const origSetInterval = window.setInterval.bind(window);
  const origClearInterval = window.clearInterval.bind(window);
  const origRAF = window.requestAnimationFrame.bind(window);
  const origCancelRAF = window.cancelAnimationFrame.bind(window);

  // Base wall clock: Wed Dec 16 2026 09:41:00 (does not auto-fire 6:30 AM or 7:45 AM alarms)
  let vNow = new OrigDate(2026, 11, 16, 9, 41, 0, 0).getTime();
  const baseNow = vNow;
  let nextTimerId = 1;
  let nextRafId = 1;
  const timers = new Map();
  const rafs = new Map();
  let virtualActive = false;

  function VirtualDate(...args) {
    if (!(this instanceof VirtualDate)) {
      return new OrigDate(Math.round(vNow)).toString();
    }
    if (args.length === 0) return new OrigDate(Math.round(vNow));
    return new OrigDate(...args);
  }
  VirtualDate.now = () => Math.round(vNow);
  VirtualDate.parse = OrigDate.parse;
  VirtualDate.UTC = OrigDate.UTC;
  VirtualDate.prototype = OrigDate.prototype;
  Object.setPrototypeOf(VirtualDate, OrigDate);
  window.Date = VirtualDate;

  window.performance.now = () => vNow - baseNow;

  window.setTimeout = (fn, delay = 0, ...args) => {
    if (!virtualActive) return origSetTimeout(fn, delay, ...args);
    const id = nextTimerId++;
    const ms = Math.max(0, Number(delay) || 0);
    timers.set(id, { id, fn, args, due: vNow + ms, interval: null });
    return id;
  };
  window.clearTimeout = (id) => {
    if (timers.has(id)) timers.delete(id);
    else origClearTimeout(id);
  };
  window.setInterval = (fn, delay = 0, ...args) => {
    if (!virtualActive) return origSetInterval(fn, delay, ...args);
    const id = nextTimerId++;
    const ms = Math.max(16, Number(delay) || 16);
    timers.set(id, { id, fn, args, due: vNow + ms, interval: ms });
    return id;
  };
  window.clearInterval = (id) => {
    if (timers.has(id)) timers.delete(id);
    else origClearInterval(id);
  };
  window.requestAnimationFrame = (cb) => {
    if (!virtualActive) return origRAF(cb);
    const id = nextRafId++;
    rafs.set(id, cb);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    if (rafs.has(id)) rafs.delete(id);
    else origCancelRAF(id);
  };

  // Make setPointerCapture safe for synthetic PointerEvents
  const origSetPC = Element.prototype.setPointerCapture;
  Element.prototype.setPointerCapture = function(pid) {
    try { return origSetPC.call(this, pid); } catch { return undefined; }
  };
  const origRelPC = Element.prototype.releasePointerCapture;
  Element.prototype.releasePointerCapture = function(pid) {
    try { return origRelPC.call(this, pid); } catch { return undefined; }
  };

  // Disable Web Audio in headless Chrome (sample-accurate WAV is synthesized offline)
  try {
    Object.defineProperty(window, 'AudioContext', { value: undefined, configurable: true });
    Object.defineProperty(window, 'webkitAudioContext', { value: undefined, configurable: true });
  } catch { /* ignore */ }

  function syncAnimations(justBornNow) {
    void document.documentElement.offsetHeight;
    const anims = document.getAnimations ? document.getAnimations() : [];
    for (const anim of anims) {
      if (anim.playState === 'idle' || anim.playState === 'finished') continue;
      if (!anim.__vTracked) {
        anim.__vTracked = true;
        anim.__vBirth = justBornNow ? vNow : (vNow - 16.6666667);
      }
      const elapsed = Math.max(0, vNow - anim.__vBirth);
      let endTime = Infinity;
      try {
        const timing = anim.effect && anim.effect.getComputedTiming ? anim.effect.getComputedTiming() : null;
        if (timing && typeof timing.endTime === 'number') endTime = timing.endTime;
      } catch { /* ignore */ }

      try {
        if (Number.isFinite(endTime) && elapsed >= endTime) {
          anim.finish();
        } else {
          anim.pause();
          anim.currentTime = elapsed;
        }
      } catch { /* ignore */ }
    }
  }

  window.__enableVirtualClock = () => {
    virtualActive = true;
    syncAnimations(true);
  };

  window.__captureNewAnimationsNow = () => {
    syncAnimations(true);
  };

  window.__stepVirtualFrame = (dtMs) => {
    vNow += dtMs;
    // Execute due timers in exact chronological order
    let safety = 0;
    while (safety++ < 64) {
      let earliest = null;
      for (const t of timers.values()) {
        if (t.due <= vNow && (!earliest || t.due < earliest.due)) earliest = t;
      }
      if (!earliest) break;
      if (earliest.interval !== null) {
        earliest.due += earliest.interval;
      } else {
        timers.delete(earliest.id);
      }
      try {
        if (typeof earliest.fn === 'function') earliest.fn(...earliest.args);
      } catch (err) {
        console.error('Virtual timer error:', err);
      }
    }

    // Execute queued rAF callbacks
    if (rafs.size > 0) {
      const batch = Array.from(rafs.entries());
      rafs.clear();
      const ts = vNow - baseNow;
      for (const [, cb] of batch) {
        try { cb(ts); } catch (err) { console.error('Virtual rAF error:', err); }
      }
    }

    syncAnimations(false);
  };

  // Tactile touch-cursor indicator inside the 1600x900 iframe
  function ensureCursor() {
    if (document.getElementById('demo-cursor')) return;
    const style = document.createElement('style');
    style.textContent = \`
      #demo-cursor {
        position: fixed; left: 0; top: 0; z-index: 99999; pointer-events: none;
        width: 30px; height: 30px; border-radius: 50%;
        background: rgba(255, 255, 255, 0.74);
        border: 2.5px solid rgba(137, 112, 215, 0.88);
        box-shadow: 0 6px 18px rgba(22, 22, 29, 0.18), inset 0 1px 3px rgba(255, 255, 255, 0.9);
        transform: translate3d(-100px, -100px, 0) translate(-50%, -50%) scale(1);
        opacity: 0;
        will-change: transform, opacity;
      }
      #demo-cursor.pressed {
        background: rgba(137, 112, 215, 0.34);
        border-color: #5b45b6;
      }
      .demo-ripple {
        position: fixed; z-index: 99998; pointer-events: none;
        width: 28px; height: 28px; border-radius: 50%;
        border: 2.5px solid rgba(137, 112, 215, 0.72);
        background: rgba(137, 112, 215, 0.16);
        transform: translate(-50%, -50%) scale(0.7);
        opacity: 0.95;
        transition: transform 340ms cubic-bezier(0.16, 1, 0.3, 1), opacity 340ms ease-out;
      }
    \`;
    document.head.appendChild(style);
    const cur = document.createElement('div');
    cur.id = 'demo-cursor';
    document.body.appendChild(cur);
  }

  window.__setCursor = (x, y, opacity = 1, pressed = false) => {
    ensureCursor();
    const cur = document.getElementById('demo-cursor');
    const sc = pressed ? 0.80 : 1.0;
    cur.style.opacity = String(opacity);
    cur.classList.toggle('pressed', Boolean(pressed));
    cur.style.transform = \`translate3d(\${x.toFixed(1)}px, \${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(\${sc})\`;
  };

  window.__spawnRipple = (x, y) => {
    ensureCursor();
    const r = document.createElement('div');
    r.className = 'demo-ripple';
    r.style.left = \`\${x.toFixed(1)}px\`;
    r.style.top = \`\${y.toFixed(1)}px\`;
    document.body.appendChild(r);
    void r.offsetWidth;
    r.style.transform = 'translate(-50%, -50%) scale(2.15)';
    r.style.opacity = '0';
    syncAnimations(true);
    window.setTimeout(() => r.remove(), 380);
  };
})();`;

// Outer 1920x1080 camera stage and shot sequence controller.
const DEMO_STAGE_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>Plush Cloud Alarm · 60fps Demo Stage</title>
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; width: 1920px; height: 1080px; overflow: hidden;
    background: #f0f2f2;
    font-family: "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei UI", system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  #stage {
    position: relative; width: 1920px; height: 1080px; overflow: hidden; background: #f0f2f2;
  }
  #camera-rig {
    position: absolute;
    left: 160px; top: 90px;
    width: 1600px; height: 900px;
    transform-origin: 800px 450px;
    will-change: transform;
  }
  #app-frame {
    display: block; width: 1600px; height: 900px; border: 0; background: #f0f2f2;
  }

  /* Bottom-left chapter badge */
  #chapter-pill {
    position: fixed; left: 34px; bottom: 28px; z-index: 50;
    display: inline-flex; align-items: center; gap: 11px;
    padding: 9px 18px 9px 10px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.90);
    backdrop-filter: blur(14px);
    box-shadow: 0 10px 28px rgba(22, 22, 29, 0.08), 0 1px 0 rgba(255, 255, 255, 0.85) inset;
    color: #16161d;
  }
  #ch-num {
    display: inline-flex; align-items: center; justify-content: center;
    height: 26px; padding: 0 10px; border-radius: 999px;
    background: #e7e5f5; color: #5b45b6;
    font: 700 12.5px/1 "SF Pro Text", "Segoe UI", system-ui, sans-serif;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.02em;
  }
  #ch-zh {
    font: 700 14.5px/1.2 "PingFang SC", "Microsoft YaHei UI", "Segoe UI", sans-serif;
    color: #16161d; letter-spacing: -0.01em;
  }
  #ch-en {
    font: 500 12.5px/1.2 "SF Pro Text", "Segoe UI", system-ui, sans-serif;
    color: #757885;
  }
</style>
</head>
<body>
<div id="stage">
  <div id="camera-rig">
    <iframe id="app-frame" src="/index.html" width="1600" height="900"></iframe>
  </div>
  <div id="chapter-pill">
    <span id="ch-num">01 / 10</span>
    <span id="ch-zh">晨间响铃与下拉萌宠弹性贪睡</span>
    <span id="ch-en">Ring &amp; Elastic Pull-to-Snooze</span>
  </div>
</div>

<script>
const FPS = 60;
const DT = 1000 / FPS;
const rig = document.getElementById('camera-rig');
const iframe = document.getElementById('app-frame');
const chNum = document.getElementById('ch-num');
const chZh = document.getElementById('ch-zh');
const chEn = document.getElementById('ch-en');

function easeInOutCubic(t) {
  t = Math.max(0, Math.min(1, t));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
function easeOutCubic(t) {
  t = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - t, 3);
}
function lerp(a, b, t) { return a + (b - a) * t; }

function setCamera(aimX, aimY, scale) {
  const dx = 800 - aimX;
  const dy = 450 - aimY;
  rig.style.transform = \`scale(\${scale.toFixed(4)}) translate3d(\${dx.toFixed(2)}px, \${dy.toFixed(2)}px, 0)\`;
}

function setChapter(num, zh, en) {
  chNum.textContent = num;
  chZh.textContent = zh;
  chEn.textContent = en;
}

window.__stageReady = false;
let win = null;
let doc = null;

function checkReady() {
  try {
    win = iframe.contentWindow;
    doc = iframe.contentDocument;
    if (!win || !doc) return false;
    const days = doc.querySelectorAll('.day-btn');
    if (days.length !== 7) return false;
    const imgs = Array.from(doc.images);
    if (imgs.length < 7) return false;
    if (!imgs.every(i => i.complete && i.naturalWidth > 0)) return false;
    // Hide corner dock during Shots 01-09
    const dock = doc.querySelector('.corner-dock');
    if (dock) { dock.style.opacity = '0'; dock.style.pointerEvents = 'none'; }
    win.__enableVirtualClock();
    window.__stageReady = true;
    return true;
  } catch {
    return false;
  }
}
const readyTimer = setInterval(() => {
  if (checkReady()) clearInterval(readyTimer);
}, 40);

// Director state across 2160 frames
const cur = { x: 592, y: 310, opacity: 0, pressed: false };
let activeDrag = null;
let activeMove = null;
const fired = new Set();

function rectCenter(sel) {
  const el = doc.querySelector(sel);
  if (!el) throw new Error('Missing selector: ' + sel);
  const r = el.getBoundingClientRect();
  return { el, x: r.left + r.width / 2, y: r.top + r.height / 2, rect: r };
}

function startMove(fromFrame, toFrame, targetSel, offsetX = 0, offsetY = 0) {
  const target = rectCenter(targetSel);
  activeMove = {
    startFrame: fromFrame,
    endFrame: toFrame,
    sx: cur.opacity > 0.05 ? cur.x : target.x - 45,
    sy: cur.opacity > 0.05 ? cur.y : target.y + 40,
    tx: target.x + offsetX,
    ty: target.y + offsetY
  };
}

function dispatchPointer(target, type, x, y, buttons = 1) {
  const ev = new win.PointerEvent(type, {
    bubbles: true, cancelable: true, composed: true,
    pointerId: 1, pointerType: 'touch', isPrimary: true,
    clientX: x, clientY: y, button: 0, buttons
  });
  target.dispatchEvent(ev);
}

function tapElement(sel, audioEvents, f, audioKind, pan = 0) {
  const { el, x, y } = rectCenter(sel);
  cur.x = x; cur.y = y; cur.opacity = 1; cur.pressed = true;
  win.__setCursor(x, y, 1, true);
  win.__spawnRipple(x, y);
  el.click();
  win.__captureNewAnimationsNow();
  if (audioKind) audioEvents.push({ frame: f, kind: audioKind, pan });
}

function releaseCursorVisual() {
  cur.pressed = false;
  win.__setCursor(cur.x, cur.y, cur.opacity, false);
}

const SHOTS = [
  { s: 0,    e: 204,  num: '01 / 10', zh: '晨间响铃与下拉萌宠弹性贪睡', en: 'Ring & Elastic Pull-to-Snooze' },
  { s: 204,  e: 324,  num: '02 / 10', zh: '关闭闹钟与 3D 醒来萌宠状态', en: 'Dismiss & Awake Plush Mascot' },
  { s: 324,  e: 564,  num: '03 / 10', zh: '400ms 共享元素：闹钟与铃声精调', en: 'Shared-Element Alarm & Chime Editor' },
  { s: 564,  e: 888,  num: '04 / 10', zh: '400ms 建议抽屉 + 跨屏 3D 贴纸拖拽', en: 'Suggested Sheet & Cross-Screen Sticker Drag' },
  { s: 888,  e: 1044, num: '05 / 10', zh: '300ms 零闪烁共享胶囊星期切换', en: '300ms Shared-Layout Week Switcher' },
  { s: 1044, e: 1284, num: '06 / 10', zh: '饮水波浪直加与 400ms 饮水追踪面板', en: 'Live Water Wave & Hydration Modal' },
  { s: 1284, e: 1512, num: '07 / 10', zh: '7日睡眠深浅结构与下一项番茄专注钟', en: 'Sleep Analytics & Pomodoro Focus' },
  { s: 1512, e: 1764, num: '08 / 10', zh: '左滑推迟 Tomorrow · 撤销与打卡', en: 'Swipe-to-Tomorrow, Undo & Check-off' },
  { s: 1764, e: 1968, num: '09 / 10', zh: '隐藏已完成过滤与新建 3D 贴纸待办', en: 'Hide Done & 3D Sticker Task Creator' },
  { s: 1968, e: 2160, num: '10 / 10', zh: '一键中英双语切换与双屏全景收官', en: '1-Click Bilingual Switch & Finale' }
];

function updateCameraForFrame(f) {
  for (const sh of SHOTS) {
    if (f >= sh.s && f < sh.e) {
      setChapter(sh.num, sh.zh, sh.en);
      break;
    }
  }
  if (f < 204) {
    // Shot 01: Close Left on ringing plush mascot & 6:30 AM (gentle glide)
    const p = f / 204;
    setCamera(lerp(606, 610, p), lerp(416, 438, p), lerp(1.36, 1.32, p));
  } else if (f < 324) {
    // Shot 02: Medium-Close Left on hero + Turn off
    const p = (f - 204) / 120;
    setCamera(lerp(614, 610, p), lerp(440, 428, p), lerp(1.30, 1.32, p));
  } else if (f < 564) {
    // Shot 03: Hard Cut -> Full-Bleed Dual-Phone (Alarm & Ringtone Shared Modal, zero edge gap)
    setCamera(800, 450, 1.20);
  } else if (f < 888) {
    // Shot 04: Wide Dual-Phone (Suggested Alarms Sheet + Cross-Screen Sticker Drag)
    const p = (f - 564) / 324;
    setCamera(lerp(794, 808, easeInOutCubic(p)), 450, 1.16);
  } else if (f < 1044) {
    // Shot 05: Hard Cut -> Close Right Top (Today + 7-Day Strip + Top Bento)
    const p = (f - 888) / 156;
    setCamera(lerp(996, 1004, p), lerp(352, 360, p), 1.36);
  } else if (f < 1284) {
    // Shot 06: Hard Cut -> Full-Bleed Dual-Phone (Water Wave + Hydration Modal)
    setCamera(800, 450, 1.20);
  } else if (f < 1512) {
    // Shot 07: Full-Bleed Dual-Phone (Sleep Analytics + Up Next Pomodoro)
    setCamera(800, 450, 1.20);
  } else if (f < 1764) {
    // Shot 08: Hard Cut -> Close Right Bottom (Swipe-to-Tomorrow + Undo + Check-off)
    const p = (f - 1512) / 252;
    setCamera(lerp(998, 1002, p), lerp(522, 514, p), 1.34);
  } else if (f < 1968) {
    // Shot 09: Hard Cut -> Full-Bleed Dual-Phone (Hide Done + New Task 3D Sticker Creator)
    setCamera(800, 450, 1.20);
  } else {
    // Shot 10: Pull-Out Wide Showcase + Bilingual Toggle
    const p = easeOutCubic(Math.min(1, (f - 1968) / 96));
    setCamera(800, lerp(450, 458, p), lerp(1.16, 1.04, p));
  }
}

function onceAt(key, f, targetFrame, fn) {
  if (f === targetFrame && !fired.has(key)) {
    fired.add(key);
    fn();
  }
}

window.__renderFrame = (f) => {
  const audioEvents = [];

  // Advance virtual clock for every frame after frame 0
  if (f > 0) win.__stepVirtualFrame(DT);

  // Update camera framing for frame f
  updateCameraForFrame(f);

  // ====== SHOT 01 (0..203): Ringing & Elastic Mascot Pull-Down Snooze ======
  onceAt('s1_ring', f, 8, () => {
    doc.getElementById('btn-bell-l').click();
    win.__captureNewAnimationsNow();
    audioEvents.push({ frame: f, kind: 'marimba', pan: -0.24 });
  });
  onceAt('s1_move_mascot', f, 30, () => startMove(30, 52, '#mascot-box', 0, -4));
  onceAt('s1_pull_start', f, 54, () => {
    const { el, x, y } = rectCenter('#mascot-box');
    cur.x = x; cur.y = y; cur.opacity = 1; cur.pressed = true;
    win.__setCursor(x, y, 1, true);
    dispatchPointer(el, 'pointerdown', x, y, 1);
    activeDrag = {
      kind: 'mascot', el, sx: x, sy: y,
      startFrame: 54, endFrame: 138, maxDy: 64, lastStep: 0
    };
  });
  if (activeDrag && activeDrag.kind === 'mascot') {
    if (f > activeDrag.startFrame && f <= activeDrag.endFrame) {
      const p = easeInOutCubic((f - activeDrag.startFrame) / (activeDrag.endFrame - activeDrag.startFrame));
      const y = activeDrag.sy + activeDrag.maxDy * p;
      cur.x = activeDrag.sx; cur.y = y;
      win.__setCursor(cur.x, cur.y, 1, true);
      dispatchPointer(activeDrag.el, 'pointermove', cur.x, cur.y, 1);
      const step = Math.floor((y - activeDrag.sy) / 18);
      if (step > activeDrag.lastStep) {
        activeDrag.lastStep = step;
        audioEvents.push({ frame: f, kind: 'snooze-step', step, pan: -0.24 });
      }
    } else if (f === activeDrag.endFrame + 1) {
      dispatchPointer(activeDrag.el, 'pointerup', cur.x, cur.y, 0);
      win.__captureNewAnimationsNow();
      releaseCursorVisual();
      activeDrag = null;
    }
  }

  // ====== SHOT 02 (204..323): Dismiss Alarm & Awake Mascot ======
  onceAt('s2_move_off', f, 208, () => startMove(208, 232, '#btn-turnoff'));
  onceAt('s2_tap_off', f, 234, () => tapElement('#btn-turnoff', audioEvents, f, 'dismiss', -0.24));
  onceAt('s2_rel_off', f, 242, releaseCursorVisual);

  // ====== SHOT 03 (324..563): 400ms Shared Element Alarm & Ringtone Editor ======
  onceAt('s3_move_clk', f, 326, () => startMove(326, 342, '#clock-edit-trigger'));
  onceAt('s3_tap_clk', f, 344, () => tapElement('#clock-edit-trigger', audioEvents, f, 'tick', -0.18));
  onceAt('s3_rel_clk', f, 352, releaseCursorVisual);
  onceAt('s3_move_hup', f, 374, () => startMove(374, 390, '#h-up'));
  onceAt('s3_tap_hup', f, 392, () => tapElement('#h-up', audioEvents, f, 'tick', 0));
  onceAt('s3_rel_hup', f, 400, releaseCursorVisual);
  onceAt('s3_move_tone', f, 408, () => startMove(408, 424, '[data-tone="chime"]'));
  onceAt('s3_tap_tone', f, 426, () => tapElement('[data-tone="chime"]', audioEvents, f, 'chime', 0));
  onceAt('s3_rel_tone', f, 434, releaseCursorVisual);
  onceAt('s3_move_rep', f, 444, () => startMove(444, 460, '[data-rep="5"]'));
  onceAt('s3_tap_rep', f, 462, () => tapElement('[data-rep="5"]', audioEvents, f, 'tick', 0));
  onceAt('s3_rel_rep', f, 470, releaseCursorVisual);
  onceAt('s3_move_save', f, 478, () => startMove(478, 496, '#m-save'));
  onceAt('s3_tap_save', f, 498, () => tapElement('#m-save', audioEvents, f, 'dismiss', 0));
  onceAt('s3_rel_save', f, 506, releaseCursorVisual);

  // ====== SHOT 04 (564..887): 400ms Suggested Alarms Sheet + Cross-Screen Sticker Drag ======
  onceAt('s4_move_peek', f, 566, () => startMove(566, 582, '#sheet-peek'));
  onceAt('s4_tap_peek', f, 584, () => tapElement('#sheet-peek', audioEvents, f, 'tick', -0.22));
  onceAt('s4_rel_peek', f, 592, releaseCursorVisual);

  // Drag Coffee break (s3) -> Wed 16 (d2)
  onceAt('s4_move_cof', f, 614, () => startMove(614, 634, '.drag-icon[data-sug-id="s3"]'));
  onceAt('s4_drag_cof_start', f, 636, () => {
    const src = rectCenter('.drag-icon[data-sug-id="s3"]');
    const dst = rectCenter('.day-btn[data-day="d2"]');
    cur.x = src.x; cur.y = src.y; cur.opacity = 1; cur.pressed = true;
    win.__setCursor(src.x, src.y, 1, true);
    dispatchPointer(src.el, 'pointerdown', src.x, src.y, 1);
    audioEvents.push({ frame: f, kind: 'tick', pan: -0.22 });
    activeDrag = {
      kind: 'sticker', sx: src.x, sy: src.y, tx: dst.x, ty: dst.y,
      startFrame: 636, endFrame: 710, arcY: -78
    };
  });
  // Drag Morning run (s2) -> Thu 17 (d3)
  onceAt('s4_move_run', f, 728, () => startMove(728, 746, '.drag-icon[data-sug-id="s2"]'));
  onceAt('s4_drag_run_start', f, 748, () => {
    const src = rectCenter('.drag-icon[data-sug-id="s2"]');
    const dst = rectCenter('.day-btn[data-day="d3"]');
    cur.x = src.x; cur.y = src.y; cur.opacity = 1; cur.pressed = true;
    win.__setCursor(src.x, src.y, 1, true);
    dispatchPointer(src.el, 'pointerdown', src.x, src.y, 1);
    audioEvents.push({ frame: f, kind: 'tick', pan: -0.22 });
    activeDrag = {
      kind: 'sticker', sx: src.x, sy: src.y, tx: dst.x, ty: dst.y,
      startFrame: 748, endFrame: 818, arcY: -64
    };
  });
  if (activeDrag && activeDrag.kind === 'sticker') {
    if (f > activeDrag.startFrame && f <= activeDrag.endFrame) {
      const p = easeInOutCubic((f - activeDrag.startFrame) / (activeDrag.endFrame - activeDrag.startFrame));
      const x = lerp(activeDrag.sx, activeDrag.tx, p);
      const y = lerp(activeDrag.sy, activeDrag.ty, p) + Math.sin(Math.PI * p) * activeDrag.arcY;
      cur.x = x; cur.y = y;
      win.__setCursor(x, y, 1, true);
      dispatchPointer(win, 'pointermove', x, y, 1);
    } else if (f === activeDrag.endFrame + 1) {
      dispatchPointer(win, 'pointerup', activeDrag.tx, activeDrag.ty, 0);
      win.__captureNewAnimationsNow();
      audioEvents.push({ frame: f, kind: 'confetti', pan: 0.24 });
      releaseCursorVisual();
      activeDrag = null;
    }
  }
  onceAt('s4_move_cls', f, 828, () => startMove(828, 844, '#btn-sheet-close'));
  onceAt('s4_tap_cls', f, 846, () => tapElement('#btn-sheet-close', audioEvents, f, 'tick', -0.20));
  onceAt('s4_rel_cls', f, 854, releaseCursorVisual);

  // ====== SHOT 05 (888..1043): 300ms Persistent Lavender Week Capsule ======
  onceAt('s5_move_thu', f, 892, () => startMove(892, 910, '.day-btn[data-day="d3"]'));
  onceAt('s5_tap_thu', f, 912, () => tapElement('.day-btn[data-day="d3"]', audioEvents, f, 'tick', 0.24));
  onceAt('s5_rel_thu', f, 920, releaseCursorVisual);
  onceAt('s5_move_wed', f, 964, () => startMove(964, 982, '.day-btn[data-day="d2"]'));
  onceAt('s5_tap_wed', f, 984, () => tapElement('.day-btn[data-day="d2"]', audioEvents, f, 'tick', 0.22));
  onceAt('s5_rel_wed', f, 992, releaseCursorVisual);

  // ====== SHOT 06 (1044..1283): Water Wave Direct + & 400ms Hydration Modal ======
  onceAt('s6_move_wp', f, 1046, () => startMove(1046, 1062, '#water-plus-btn'));
  onceAt('s6_tap_wp', f, 1064, () => tapElement('#water-plus-btn', audioEvents, f, 'water', 0.22));
  onceAt('s6_rel_wp', f, 1072, releaseCursorVisual);
  onceAt('s6_move_wc', f, 1086, () => startMove(1086, 1102, '#card-water', 0, -28));
  onceAt('s6_tap_wc', f, 1104, () => tapElement('#card-water', audioEvents, f, 'tick', 0.18));
  onceAt('s6_rel_wc', f, 1112, releaseCursorVisual);
  onceAt('s6_move_w25', f, 1134, () => startMove(1134, 1150, '[data-add="0.25"]'));
  onceAt('s6_tap_w25_1', f, 1152, () => tapElement('[data-add="0.25"]', audioEvents, f, 'water', 0));
  onceAt('s6_rel_w25_1', f, 1160, releaseCursorVisual);
  onceAt('s6_tap_w25_2', f, 1182, () => tapElement('[data-add="0.25"]', audioEvents, f, 'water', 0));
  onceAt('s6_rel_w25_2', f, 1190, releaseCursorVisual);
  onceAt('s6_move_wdone', f, 1206, () => startMove(1206, 1222, '#m-done'));
  onceAt('s6_tap_wdone', f, 1224, () => tapElement('#m-done', audioEvents, f, 'tick', 0));
  onceAt('s6_rel_wdone', f, 1232, releaseCursorVisual);

  // ====== SHOT 07 (1284..1511): 400ms Sleep Modal & Up Next Pomodoro Focus ======
  onceAt('s7_move_slp', f, 1286, () => startMove(1286, 1296, '#card-sleep'));
  onceAt('s7_tap_slp', f, 1298, () => tapElement('#card-sleep', audioEvents, f, 'tick', 0.18));
  onceAt('s7_rel_slp', f, 1306, releaseCursorVisual);
  onceAt('s7_move_sday', f, 1326, () => startMove(1326, 1336, '[data-sday="3"]'));
  onceAt('s7_tap_sday', f, 1338, () => tapElement('[data-sday="3"]', audioEvents, f, 'tick', 0));
  onceAt('s7_rel_sday', f, 1344, releaseCursorVisual);
  onceAt('s7_adj_deep', f, 1352, () => {
    const sl = doc.querySelector('#s-deep');
    if (sl) {
      const r = sl.getBoundingClientRect();
      cur.x = r.left + r.width * 0.65; cur.y = r.top + r.height / 2;
      win.__setCursor(cur.x, cur.y, 1, true);
      sl.value = '3.1';
      sl.dispatchEvent(new win.Event('input', { bubbles: true }));
      win.__captureNewAnimationsNow();
      audioEvents.push({ frame: f, kind: 'tick', pan: 0 });
    }
  });
  onceAt('s7_move_sdone', f, 1362, () => startMove(1362, 1372, '#m-done'));
  onceAt('s7_tap_sdone', f, 1374, () => tapElement('#m-done', audioEvents, f, 'tick', 0));
  onceAt('s7_rel_sdone', f, 1380, releaseCursorVisual);

  // Up Next Pomodoro Focus Modal
  onceAt('s7_move_up', f, 1400, () => startMove(1400, 1410, '#card-upnext'));
  onceAt('s7_tap_up', f, 1412, () => tapElement('#card-upnext', audioEvents, f, 'tick', 0.24));
  onceAt('s7_rel_up', f, 1418, releaseCursorVisual);
  onceAt('s7_move_p15', f, 1438, () => startMove(1438, 1446, '[data-pm="15"]'));
  onceAt('s7_tap_p15', f, 1448, () => tapElement('[data-pm="15"]', audioEvents, f, 'tick', 0));
  onceAt('s7_move_pgo', f, 1452, () => startMove(1452, 1460, '#pomo-toggle'));
  onceAt('s7_tap_pgo', f, 1462, () => tapElement('#pomo-toggle', audioEvents, f, 'tick', 0));
  onceAt('s7_rel_pgo', f, 1468, releaseCursorVisual);
  onceAt('s7_move_px', f, 1474, () => startMove(1474, 1482, '#m-x'));
  onceAt('s7_tap_px', f, 1484, () => tapElement('#m-x', audioEvents, f, 'tick', 0));
  onceAt('s7_rel_px', f, 1490, releaseCursorVisual);

  // ====== SHOT 08 (1512..1763): Left-Swipe Tomorrow + Undo + Check-off ======
  onceAt('s8_move_row', f, 1514, () => startMove(1514, 1528, '.task-shell[data-tid="t2"] .task-front', 48, 0));
  onceAt('s8_swipe_start', f, 1530, () => {
    const { el, x, y } = rectCenter('.task-shell[data-tid="t2"] .task-front');
    const sx = x + 48;
    cur.x = sx; cur.y = y; cur.opacity = 1; cur.pressed = true;
    win.__setCursor(sx, y, 1, true);
    dispatchPointer(el, 'pointerdown', sx, y, 1);
    activeDrag = { kind: 'swipe', el, sx, sy: y, dx: -112, startFrame: 1530, endFrame: 1572 };
  });
  if (activeDrag && activeDrag.kind === 'swipe') {
    if (f > activeDrag.startFrame && f <= activeDrag.endFrame) {
      const p = easeInOutCubic((f - activeDrag.startFrame) / (activeDrag.endFrame - activeDrag.startFrame));
      const x = activeDrag.sx + activeDrag.dx * p;
      cur.x = x; cur.y = activeDrag.sy;
      win.__setCursor(x, cur.y, 1, true);
      dispatchPointer(activeDrag.el, 'pointermove', x, cur.y, 1);
    } else if (f === activeDrag.endFrame + 1) {
      dispatchPointer(activeDrag.el, 'pointerup', cur.x, cur.y, 0);
      win.__captureNewAnimationsNow();
      releaseCursorVisual();
      activeDrag = null;
    }
  }
  onceAt('s8_move_tom', f, 1578, () => startMove(1578, 1590, '[data-defer="t2"]'));
  onceAt('s8_tap_tom', f, 1592, () => tapElement('[data-defer="t2"]', audioEvents, f, 'confetti', 0.24));
  onceAt('s8_rel_tom', f, 1600, releaseCursorVisual);
  onceAt('s8_move_undo', f, 1640, () => startMove(1640, 1656, '#btn-undo'));
  onceAt('s8_tap_undo', f, 1658, () => tapElement('#btn-undo', audioEvents, f, 'undo', 0.22));
  onceAt('s8_rel_undo', f, 1666, releaseCursorVisual);
  onceAt('s8_move_chk', f, 1686, () => startMove(1686, 1702, '[data-chk="t2"]'));
  onceAt('s8_tap_chk', f, 1704, () => tapElement('[data-chk="t2"]', audioEvents, f, 'confetti', 0.24));
  onceAt('s8_rel_chk', f, 1712, releaseCursorVisual);

  // ====== SHOT 09 (1764..1967): Hide Done Filter & 400ms New Task 3D Sticker Creator ======
  onceAt('s9_move_hd', f, 1766, () => startMove(1766, 1778, '#btn-hide-done'));
  onceAt('s9_tap_hd1', f, 1780, () => tapElement('#btn-hide-done', audioEvents, f, 'tick', 0.24));
  onceAt('s9_rel_hd1', f, 1786, releaseCursorVisual);
  onceAt('s9_tap_hd2', f, 1808, () => tapElement('#btn-hide-done', audioEvents, f, 'tick', 0.24));
  onceAt('s9_rel_hd2', f, 1814, releaseCursorVisual);
  onceAt('s9_move_fab', f, 1818, () => startMove(1818, 1830, '#btn-fab-add'));
  onceAt('s9_tap_fab', f, 1832, () => tapElement('#btn-fab-add', audioEvents, f, 'tick', 0.20));
  onceAt('s9_rel_fab', f, 1840, releaseCursorVisual);

  // Type "Evening tea" cleanly inside New Task modal
  const taskTitle = 'Evening tea';
  if (f >= 1864 && f < 1864 + taskTitle.length * 2 && (f - 1864) % 2 === 0) {
    const idx = (f - 1864) / 2;
    const inp = doc.querySelector('#nt-title');
    if (inp) {
      inp.value = taskTitle.slice(0, idx + 1);
      inp.dispatchEvent(new win.Event('input', { bubbles: true }));
      if (idx % 3 === 0) audioEvents.push({ frame: f, kind: 'key', pan: 0 });
    }
  }
  onceAt('s9_move_ic', f, 1890, () => startMove(1890, 1902, '[data-ic="moon"]'));
  onceAt('s9_tap_ic', f, 1904, () => tapElement('[data-ic="moon"]', audioEvents, f, 'tick', 0));
  onceAt('s9_rel_ic', f, 1910, releaseCursorVisual);
  onceAt('s9_move_add', f, 1914, () => startMove(1914, 1924, '#nt-save'));
  onceAt('s9_tap_add', f, 1926, () => tapElement('#nt-save', audioEvents, f, 'confetti', 0));
  onceAt('s9_rel_add', f, 1934, releaseCursorVisual);

  // ====== SHOT 10 (1968..2159): 1-Click Bilingual Switch & Full Dual-Screen Finale ======
  onceAt('s10_show_dock', f, 1968, () => {
    const dock = doc.querySelector('.corner-dock');
    if (dock) {
      dock.style.transition = 'opacity 320ms ease-out';
      dock.style.opacity = '1';
      dock.style.pointerEvents = 'auto';
      win.__captureNewAnimationsNow();
    }
  });
  onceAt('s10_move_lang', f, 1986, () => startMove(1986, 2008, '#btn-lang'));
  onceAt('s10_tap_lang', f, 2010, () => tapElement('#btn-lang', audioEvents, f, 'finale', 0.25));
  onceAt('s10_rel_lang', f, 2018, () => {
    releaseCursorVisual();
    const langBtn = doc.getElementById('btn-lang');
    if (langBtn) langBtn.blur();
  });

  // Update smooth cursor travel if activeMove is running
  if (activeMove) {
    if (f >= activeMove.startFrame && f <= activeMove.endFrame) {
      const p = easeInOutCubic((f - activeMove.startFrame) / Math.max(1, activeMove.endFrame - activeMove.startFrame));
      cur.x = lerp(activeMove.sx, activeMove.tx, p);
      cur.y = lerp(activeMove.sy, activeMove.ty, p);
      cur.opacity = Math.min(1, cur.opacity + 0.16);
      win.__setCursor(cur.x, cur.y, cur.opacity, cur.pressed);
    }
    if (f >= activeMove.endFrame) activeMove = null;
  }

  // Gently fade cursor out during final hold (2034..2060)
  if (f >= 2034 && f <= 2060) {
    cur.opacity = Math.max(0, 1 - (f - 2034) / 26);
    win.__setCursor(cur.x, cur.y, cur.opacity, false);
  }

  return audioEvents;
};
</script>
</body>
</html>`;

// Offline 48kHz stereo WAV audio synthesizer.
function synthesizeDemoAudioWav(events, durationSec, outPath) {
  const sr = 48000;
  const totalSamples = Math.ceil(durationSec * sr);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  // Subtle, whisper-warm studio harmonic bed (-34 dBFS) with soft fade-in/out
  const bedFreqs = [130.81, 196.0, 261.63, 329.63]; // Warm Cmaj7 glow
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const env = Math.min(1, t / 0.8) * Math.min(1, (durationSec - t) / 1.2);
    const breath = 0.78 + 0.22 * Math.sin(2 * Math.PI * 0.14 * t);
    let sL = 0, sR = 0;
    for (let k = 0; k < bedFreqs.length; k++) {
      const ph = 2 * Math.PI * bedFreqs[k] * t;
      const amp = (k === 0 ? 0.0085 : 0.0042) * breath * env;
      sL += Math.sin(ph + k * 0.4) * amp;
      sR += Math.sin(ph + k * 0.9 + 0.12) * amp;
    }
    left[i] += sL;
    right[i] += sR;
  }

  function addNote(startSec, freq, durSec, vol, wave = 'sine', pan = 0, endFreq = null) {
    const s0 = Math.max(0, Math.floor(startSec * sr));
    const n = Math.min(totalSamples - s0, Math.floor(durSec * sr));
    const gainL = Math.sqrt(0.5 * (1 - pan));
    const gainR = Math.sqrt(0.5 * (1 + pan));
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const p = i / Math.max(1, n);
      const f = endFreq ? freq * Math.pow(endFreq / freq, p) : freq;
      phase += (2 * Math.PI * f) / sr;
      const atk = Math.min(1, t / 0.012);
      const dec = Math.exp(-t * (4.6 / Math.max(0.06, durSec)));
      let sig = wave === 'triangle'
        ? (2 / Math.PI) * Math.asin(Math.sin(phase))
        : Math.sin(phase) + 0.16 * Math.sin(2 * phase);
      const val = sig * vol * atk * dec;
      left[s0 + i] += val * gainL;
      right[s0 + i] += val * gainR;
    }
  }

  for (const ev of events) {
    const t = ev.frame / FPS;
    const pan = ev.pan || 0;
    if (ev.kind === 'marimba') {
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25];
      notes.forEach((f, idx) => addNote(t + idx * 0.16, f, 0.36, 0.15, 'sine', pan));
    } else if (ev.kind === 'chime') {
      const notes = [587.33, 739.99, 880.0, 1174.66, 880.0, 739.99];
      notes.forEach((f, idx) => addNote(t + idx * 0.14, f, 0.34, 0.14, 'sine', pan));
    } else if (ev.kind === 'snooze-step') {
      const base = 520 + Math.min(ev.step || 1, 6) * 58;
      addNote(t, base, 0.13, 0.14, 'sine', pan);
    } else if (ev.kind === 'dismiss') {
      addNote(t, 659.25, 0.18, 0.14, 'sine', pan);
      addNote(t + 0.08, 880.0, 0.26, 0.15, 'sine', pan);
    } else if (ev.kind === 'confetti') {
      addNote(t, 523.25, 0.18, 0.14, 'sine', pan);
      addNote(t + 0.06, 659.25, 0.20, 0.14, 'sine', pan);
      addNote(t + 0.12, 987.77, 0.28, 0.15, 'sine', pan);
    } else if (ev.kind === 'water') {
      addNote(t, 420, 0.15, 0.15, 'sine', pan, 780);
    } else if (ev.kind === 'undo') {
      addNote(t, 493.88, 0.12, 0.13, 'triangle', pan);
      addNote(t + 0.07, 392.0, 0.17, 0.13, 'triangle', pan);
    } else if (ev.kind === 'key') {
      addNote(t, 1320, 0.035, 0.055, 'triangle', pan);
    } else if (ev.kind === 'finale') {
      addNote(t, 523.25, 0.42, 0.13, 'sine', -0.15);
      addNote(t + 0.07, 659.25, 0.48, 0.13, 'sine', 0.0);
      addNote(t + 0.14, 783.99, 0.56, 0.14, 'sine', 0.15);
      addNote(t + 0.22, 1046.5, 0.72, 0.14, 'sine', 0.0);
    } else {
      addNote(t, 680, 0.075, 0.10, 'sine', pan);
    }
  }

  // Soft-clip limiter & write 16-bit PCM Stereo WAV
  const dataSize = totalSamples * 4;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(2, 22); // Stereo
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < totalSamples; i++) {
    const l = Math.max(-1, Math.min(1, Math.tanh(left[i])));
    const r = Math.max(-1, Math.min(1, Math.tanh(right[i])));
    buf.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(r * 32767), 44 + i * 4 + 2);
  }
  fsSync.writeFileSync(outPath, buf);
}

// Temporary local static server for frame capture.
async function startEphemeralServer() {
  const srv = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(url.pathname);

      if (pathname === '/demo-stage.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(DEMO_STAGE_HTML);
        return;
      }
      if (pathname === '/__virtual_clock.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(VIRTUAL_CLOCK_JS);
        return;
      }
      if (pathname === '/api/state') {
        if (req.method === 'POST') {
          for await (const _chunk of req) { /* discard in-memory */ }
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: true, state: null }));
        return;
      }

      const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const fullPath = path.resolve(APP_DIR, rel);
      if (!fullPath.startsWith(APP_DIR)) {
        res.writeHead(403); res.end('Forbidden'); return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      let content = await fs.readFile(fullPath);

      if (rel === 'index.html') {
        const html = content.toString('utf8').replace(
          '<head>',
          '<head>\n<script src="/__virtual_clock.js"></script>'
        );
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(html);
        return;
      }

      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(content);
    } catch {
      res.writeHead(404); res.end('Not Found');
    }
  });

  await new Promise((resolve, reject) => {
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', resolve);
  });
  const addr = srv.address();
  return { server: srv, baseUrl: `http://127.0.0.1:${addr.port}` };
}

// Minimal CDP WebSocket client using built-in WebSocket.
class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  async connect() { await this.ready; }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

async function runFfmpeg(args) {
  const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
  let errLog = '';
  proc.stderr.on('data', d => { errLog += d.toString(); });
  const [code] = await once(proc, 'close');
  if (code !== 0) throw new Error(`ffmpeg exited ${code}:\n${errLog.slice(-1200)}`);
}

// Entry point.
async function main() {
  await fs.mkdir(DEMO_DIR, { recursive: true });
  await fs.mkdir(TMP_DIR, { recursive: true });

  const { server, baseUrl } = await startEphemeralServer();
  const profileDir = await fs.mkdtemp(path.join(os.tmpdir(), 'plush-demo-chr-'));
  let chromeProc = null;
  let cdp = null;

  try {
    console.log(`[1/4] Ephemeral render server ready at ${baseUrl}`);
    chromeProc = spawn(CHROME_PATH, [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      '--mute-audio',
      `--user-data-dir=${profileDir}`,
      '--remote-debugging-port=0',
      'about:blank'
    ], { stdio: 'ignore' });

    const portFile = path.join(profileDir, 'DevToolsActivePort');
    let devPort = null;
    for (let i = 0; i < 60; i++) {
      if (fsSync.existsSync(portFile)) {
        const lines = fsSync.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
        if (lines[0]) { devPort = lines[0].trim(); break; }
      }
      await new Promise(r => setTimeout(r, 100));
    }
    if (!devPort) throw new Error('Chrome DevToolsActivePort not created');

    const targetsRes = await fetch(`http://127.0.0.1:${devPort}/json/list`);
    const targets = await targetsRes.json();
    const pageTarget = targets.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
    if (!pageTarget) throw new Error('No page target found in headless Chrome');

    cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false
    });
    await cdp.send('Page.navigate', { url: `${baseUrl}/demo-stage.html` });

    // Wait for iframe, images, and initial app render.
    let ready = false;
    for (let i = 0; i < 100; i++) {
      const res = await cdp.send('Runtime.evaluate', { expression: 'Boolean(window.__stageReady)', returnByValue: true });
      if (res.result && res.result.value === true) { ready = true; break; }
      await new Promise(r => setTimeout(r, 80));
    }
    if (!ready) throw new Error('Demo stage failed to reach __stageReady within timeout');

    console.log(`[2/4] Capturing ${TOTAL_FRAMES} deterministic 60fps frames (1920x1080) -> H.264...`);
    const ff = spawn('ffmpeg', [
      '-y',
      '-f', 'image2pipe',
      '-framerate', String(FPS),
      '-c:v', 'mjpeg',
      '-i', '-',
      '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p',
      '-c:v', 'libx264',
      '-preset', 'slow',
      '-crf', '15',
      '-pix_fmt', 'yuv420p',
      '-color_range', 'tv',
      '-colorspace', 'bt709',
      '-color_primaries', 'bt709',
      '-color_trc', 'bt709',
      VIDEO_ONLY_PATH
    ], { stdio: ['pipe', 'ignore', 'pipe'] });

    let ffErr = '';
    ff.stderr.on('data', d => { ffErr += d.toString(); });

    const allAudioEvents = [];
    const t0 = Date.now();

    for (let f = 0; f < TOTAL_FRAMES; f++) {
      const evalRes = await cdp.send('Runtime.evaluate', {
        expression: `window.__renderFrame(${f})`,
        returnByValue: true
      });
      if (evalRes.exceptionDetails) {
        const desc = evalRes.exceptionDetails.exception?.description || evalRes.exceptionDetails.text;
        throw new Error(`Frame ${f} JS exception: ${desc}`);
      }
      if (Array.isArray(evalRes.result?.value) && evalRes.result.value.length > 0) {
        allAudioEvents.push(...evalRes.result.value);
      }

      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 96,
        fromSurface: true
      });
      const jpgBuf = Buffer.from(shot.data, 'base64');
      if (!ff.stdin.write(jpgBuf)) {
        await once(ff.stdin, 'drain');
      }

      if ((f + 1) % 360 === 0 || f === TOTAL_FRAMES - 1) {
        const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(`  rendered ${f + 1}/${TOTAL_FRAMES} frames (${elapsed}s)`);
      }
    }

    ff.stdin.end();
    const [ffCode] = await once(ff, 'close');
    if (ffCode !== 0) throw new Error(`ffmpeg pipe exited ${ffCode}:\n${ffErr.slice(-1200)}`);

    console.log(`[3/4] Synthesizing 48kHz stereo tactile audio (${allAudioEvents.length} cues)...`);
    synthesizeDemoAudioWav(allAudioEvents, DURATION_SEC, AUDIO_WAV_PATH);

    console.log(`[4/4] Muxing lossless H.264 + AAC 192k +faststart -> ${FINAL_MP4_PATH}`);
    await runFfmpeg([
      '-y',
      '-i', VIDEO_ONLY_PATH,
      '-i', AUDIO_WAV_PATH,
      '-c:v', 'copy',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-shortest',
      '-movflags', '+faststart',
      FINAL_MP4_PATH
    ]);

    const stat = await fs.stat(FINAL_MP4_PATH);
    console.log(`DONE ${FINAL_MP4_PATH} (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);
  } finally {
    if (cdp) cdp.close();
    if (chromeProc && !chromeProc.killed) {
      try { chromeProc.kill('SIGKILL'); } catch { /* ignore */ }
    }
    server.close();
    await new Promise(r => setTimeout(r, 300));
    await fs.rm(profileDir, { recursive: true, force: true }).catch(() => {});
    await fs.rm(TMP_DIR, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error('RENDER FAILED:', err);
  process.exit(1);
});
