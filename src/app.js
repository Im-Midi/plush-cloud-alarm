import { ICON_META, renderIllustration, burstConfetti } from './stickers.js';
import { RINGTONES, setSoundEnabled, isSoundEnabled, previewRingtone, startAlarmLoop, stopAlarmLoop, playSfx } from './audio.js';
import { createSharedTabController, createSharedCardModal } from './motion.js';

const STORAGE_KEY = 'plush_cloud_alarm_v2';

const DAYS = [
  { id: 'd0', idx: 0, wEn: 'Mon', wZh: '周一', sEn: 'M', sZh: '一', dateNum: 14 },
  { id: 'd1', idx: 1, wEn: 'Tue', wZh: '周二', sEn: 'T', sZh: '二', dateNum: 15 },
  { id: 'd2', idx: 2, wEn: 'Wed', wZh: '周三', sEn: 'W', sZh: '三', dateNum: 16 },
  { id: 'd3', idx: 3, wEn: 'Thu', wZh: '周四', sEn: 'T', sZh: '四', dateNum: 17 },
  { id: 'd4', idx: 4, wEn: 'Fri', wZh: '周五', sEn: 'F', sZh: '五', dateNum: 18 },
  { id: 'd5', idx: 5, wEn: 'Sat', wZh: '周六', sEn: 'S', sZh: '六', dateNum: 19 },
  { id: 'd6', idx: 6, wEn: 'Sun', wZh: '周日', sEn: 'S', sZh: '日', dateNum: 20 }
];

const COPY = {
  en: {
    pullSnooze: 'Pull down to snooze',
    awakeHint: 'Good morning! Alarm off',
    ringBanner: 'Pull to snooze',
    turnOff: 'Turn off',
    reArm: 'Turn on',
    stopRing: 'Stop alarm',
    peekHtml: 'Pull up for<br>suggested alarms',
    sugTitle: 'Suggested alarms',
    sugSub: 'Drag an illustration to a day, or tap +.',
    today: 'Today',
    water: 'Water',
    tasks: 'Tasks',
    sleep: 'Sleep',
    upNext: 'Up next',
    myTasks: 'My tasks',
    hideDone: 'Hide done',
    showDone: 'Show done',
    tomorrow: 'Tomorrow',
    moved: 'Moved to tomorrow',
    undo: 'Undo',
    allDone: 'All done!',
    ofWord: (d, t) => `${d} of ${t}`,
    snoozeBadge: m => `+${m} min`,
    langBtn: '中文'
  },
  zh: {
    pullSnooze: '向下拉绒云贪睡',
    awakeHint: '早安！今日元气满满',
    ringBanner: '下拉绒云贪睡',
    turnOff: '关闭闹钟',
    reArm: '重新开启',
    stopRing: '停止响铃',
    peekHtml: '上拉查看<br>建议日程闹钟',
    sugTitle: '建议日程闹钟',
    sugSub: '拖动左侧 3D 贴纸到右侧任意日期，或点 +',
    today: '今日',
    water: '饮水',
    tasks: '任务',
    sleep: '睡眠',
    upNext: '下一项',
    myTasks: '我的待办',
    hideDone: '隐藏已完成',
    showDone: '显示已完成',
    tomorrow: '明天',
    moved: '已移至明天',
    undo: '撤销',
    allDone: '全部完成',
    ofWord: (d, t) => `${d} / ${t} 项`,
    snoozeBadge: m => `+${m} 分钟`,
    langBtn: 'EN'
  }
};

function createDefaultState() {
  return {
    lang: 'en',
    streak: 7,
    alarm: {
      mins: 390, // 6:30 AM
      label: 'Morning wake-up',
      armed: true,
      ringtone: 'marimba',
      repeat: [0, 1, 2, 3, 4],
      lastTriggeredKey: ''
    },
    water: 0.6,
    waterGoal: 2.0,
    waterLog: [
      { time: '6:35 AM', amount: 0.3, note: 'Morning water' },
      { time: '9:10 AM', amount: 0.3, note: 'Hydration break' }
    ],
    sleep: [
      { deep: 2.5, light: 4.6 },
      { deep: 3.5, light: 5.1 },
      { deep: 3.1, light: 4.9 },
      { deep: 2.0, light: 3.9 },
      { deep: 2.6, light: 4.6 },
      { deep: 2.3, light: 4.4 },
      { deep: 3.6, light: 5.63 }
    ],
    activeDay: 'd2',
    hideDone: false,
    dayDots: { d0: false, d1: false, d2: false, d3: false, d4: false, d5: false, d6: false },
    suggested: [
      { id: 's1', icon: 'sunrise', titleEn: 'Catch the sunrise', titleZh: '迎接日出', time: '6:45 AM', mins: 405, added: false },
      { id: 's2', icon: 'sneaker', titleEn: 'Morning run', titleZh: '活力晨跑', time: '7:15 AM', mins: 435, added: false },
      { id: 's3', icon: 'coffee', titleEn: 'Coffee break', titleZh: '咖啡小憩', time: '10:30 AM', mins: 630, added: false },
      { id: 's4', icon: 'books', titleEn: 'Read a chapter', titleZh: '阅读一章', time: '6:00 PM', mins: 1080, added: false },
      { id: 's5', icon: 'moon', titleEn: 'Wind down', titleZh: '睡前冥想', time: '9:30 PM', mins: 1290, added: false }
    ],
    tasks: [
      { id: 't1', icon: 'sunrise', titleEn: 'Drink water', titleZh: '晨起喝温水', time: '6:35 AM', done: true, day: 'd2' },
      { id: 't2', icon: 'sneaker', titleEn: 'Morning walk', titleZh: '晨间散步', time: '6:45 AM', done: false, day: 'd2' },
      { id: 't3', icon: 'books', titleEn: 'Read 10 pages', titleZh: '阅读 10 页书', time: '7:15 AM', done: false, day: 'd2' },
      { id: 't4', icon: 'moon', titleEn: 'Journal notes', titleZh: '晚间复盘笔记', time: '9:00 PM', done: false, day: 'd2' }
    ]
  };
}

let state = createDefaultState();
let ringing = false;
let awake = false;
let sheetOpen = false;
let undoRecord = null;
let snackTimer = null;
let saveTimer = null;
let pomoTimer = null;
let pomoState = { mins: 25, secsLeft: 25 * 60, running: false };

const weekTabCtrl = createSharedTabController(
  document.getElementById('week-strip'),
  document.getElementById('week-shared-pill')
);
const sharedModal = createSharedCardModal({
  backdropEl: document.getElementById('shared-backdrop'),
  stageEl: document.getElementById('shared-stage'),
  shellEl: document.getElementById('shared-flight-shell'),
  innerEl: document.getElementById('shared-flight-inner')
});

function tObj(item) {
  if (state.lang === 'zh') return item.titleZh || item.titleEn || item.title;
  return item.titleEn || item.titleZh || item.title;
}

function fmtAlarmClock(m) {
  const norm = ((m % 1440) + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const mm = String(norm % 60).padStart(2, '0');
  const h12 = h24 % 12 || 12;
  const ap = state.lang === 'zh' ? (h24 < 12 ? '上午' : '下午') : (h24 < 12 ? 'AM' : 'PM');
  return `${h12}:${mm}<small>${ap}</small>`;
}

function calcAvgSleep() {
  const totalHrs = state.sleep.reduce((acc, s) => acc + s.deep + s.light, 0) / state.sleep.length;
  const h = Math.floor(totalHrs);
  const m = Math.round((totalHrs - h) * 60);
  return { h, m };
}

function persistState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* ignore */ }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      await fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state)
      });
    } catch { /* ignore offline */ }
  }, 400);
}

async function hydrateState() {
  let loaded = null;
  try {
    const res = await fetch('/api/state', { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      if (json && json.state && json.state.suggested && json.state.suggested[0] && json.state.suggested[0].titleEn) {
        loaded = json.state;
      }
    }
  } catch { /* offline */ }
  if (!loaded) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.suggested && parsed.suggested[0] && parsed.suggested[0].titleEn) loaded = parsed;
      }
    } catch { /* ignore */ }
  }
  if (loaded) state = { ...createDefaultState(), ...loaded };
}

function triggerRinging() {
  ringing = true;
  awake = false;
  sheetOpen = false;
  state.alarm.armed = true;
  startAlarmLoop(state.alarm.ringtone);
  renderAll();
}

function stopRingingAndDismiss() {
  ringing = false;
  stopAlarmLoop();
  if (!awake) {
    awake = true;
    state.alarm.armed = false;
    playSfx('dismiss');
  } else {
    awake = false;
    state.alarm.armed = true;
    playSfx('tick');
  }
  persistState();
  renderAll();
}

function renderAll({ animateWeek = false } = {}) {
  const L = COPY[state.lang] || COPY.en;
  document.getElementById('btn-lang').textContent = L.langBtn;
  document.getElementById('streak-l').textContent = String(state.streak);
  document.getElementById('streak-r').textContent = String(state.streak);

  // Alarm screen
  const stage = document.getElementById('alarm-stage');
  stage.classList.toggle('sheet-open', sheetOpen);
  stage.classList.toggle('ringing', ringing);

  const mascotKind = ringing ? 'mascot-ringing' : awake ? 'mascot-awake' : 'mascot-sleeping';
  document.getElementById('mascot-box').innerHTML = renderIllustration(mascotKind, 218);
  document.getElementById('clock-big').innerHTML = fmtAlarmClock(state.alarm.mins);
  document.getElementById('clock-hint').textContent = awake && !ringing ? L.awakeHint : L.pullSnooze;
  document.getElementById('ring-banner').textContent = L.ringBanner;

  const toBtn = document.getElementById('btn-turnoff');
  toBtn.classList.toggle('awake', awake && !ringing);
  toBtn.classList.toggle('ringing', ringing);
  document.getElementById('turnoff-lbl').textContent = ringing ? L.stopRing : awake ? L.reArm : L.turnOff;

  document.getElementById('peek-copy').innerHTML = L.peekHtml;
  document.getElementById('sheet-title').textContent = L.sugTitle;
  document.getElementById('sheet-sub').textContent = L.sugSub;

  document.getElementById('fan-stack').innerHTML = `
    <div class="fan-tile ft-1">${renderIllustration('moon', 38)}</div>
    <div class="fan-tile ft-2">${renderIllustration('sunrise', 42)}</div>
    <div class="fan-tile ft-3">${renderIllustration('sneaker', 40)}</div>`;

  // Suggested alarms rows
  const sugList = document.getElementById('sug-list');
  sugList.innerHTML = state.suggested.map(s => `
    <div class="sug-row">
      <div class="sug-l">
        <div class="drag-icon" data-sug-id="${s.id}" title="Drag to any day on the right">${renderIllustration(s.icon, 44)}</div>
        <div>
          <div class="sug-name">${tObj(s)}</div>
          <div class="sug-time">${s.time}</div>
        </div>
      </div>
      <button type="button" class="sug-add ${s.added ? 'added' : ''}" data-add-sug="${s.id}" aria-label="Add ${tObj(s)}">${s.added ? '✓' : '+'}</button>
    </div>`).join('');

  sugList.querySelectorAll('[data-add-sug]').forEach(btn => {
    btn.addEventListener('click', () => addSuggestedToDay(btn.dataset.addSug, state.activeDay));
  });
  sugList.querySelectorAll('[data-sug-id]').forEach(el => bindStickerDrag(el));

  // Today header & week strip
  document.getElementById('today-title').textContent = L.today;
  document.getElementById('lbl-water').textContent = L.water;
  document.getElementById('lbl-tasks').textContent = L.tasks;
  document.getElementById('lbl-sleep').textContent = L.sleep;
  document.getElementById('lbl-upnext').textContent = L.upNext;
  document.getElementById('lbl-mytasks').textContent = L.myTasks;

  const weekStrip = document.getElementById('week-strip');
  weekStrip.querySelectorAll('.day-btn').forEach(n => n.remove());
  let activeDayBtn = null;
  DAYS.forEach(d => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'day-btn';
    btn.setAttribute('role', 'tab');
    btn.dataset.day = d.id;
    const isSel = d.id === state.activeDay;
    btn.setAttribute('aria-selected', String(isSel));
    const hasDot = state.dayDots[d.id];
    btn.innerHTML = `<span class="dw">${state.lang === 'zh' ? d.wZh : d.wEn}</span><span class="dn">${d.dateNum}</span><span class="day-dot ${hasDot ? 'on' : ''}"></span>`;
    btn.addEventListener('click', () => {
      state.activeDay = d.id;
      playSfx('tick');
      persistState();
      renderAll({ animateWeek: true });
    });
    weekStrip.appendChild(btn);
    if (isSel) activeDayBtn = btn;
  });
  if (activeDayBtn) {
    if (animateWeek) weekTabCtrl.sync(activeDayBtn, true);
    else weekTabCtrl.snap(activeDayBtn);
  }

  // Water Bento
  document.getElementById('water-val').innerHTML = `${state.water.toFixed(1)} <small>L</small>`;
  const ratioW = Math.min(1.2, state.water / Math.max(0.8, state.waterGoal));
  document.getElementById('water-wave-svg').style.transform = `translateY(${Math.round(14 - ratioW * 26)}px)`;

  // Tasks Horseshoe Gauge
  const dayTasks = state.tasks.filter(t => t.day === state.activeDay);
  const doneCnt = dayTasks.filter(t => t.done).length;
  const totalCnt = dayTasks.length;
  const arc = document.getElementById('gauge-arc');
  const len = arc.getTotalLength();
  const ratioT = totalCnt ? doneCnt / totalCnt : 0;
  arc.style.strokeDasharray = `${len}`;
  arc.style.strokeDashoffset = `${len * (1 - ratioT)}`;
  document.getElementById('gauge-pct').textContent = `${Math.round(ratioT * 100)}%`;
  document.getElementById('gauge-sub').textContent = L.ofWord(doneCnt, totalCnt);

  // Sleep Bento
  const avg = calcAvgSleep();
  document.getElementById('sleep-val').innerHTML = state.lang === 'zh'
    ? `${avg.h}<small>时</small> ${avg.m}<small>分</small>`
    : `${avg.h}<small>h</small> ${avg.m}<small>m</small>`;
  document.getElementById('sleep-bars').innerHTML = state.sleep.map((s, idx) => {
    const sum = s.deep + s.light;
    const hPx = Math.max(18, Math.min(54, Math.round((sum / 9.2) * 54)));
    const topFlex = Math.round((s.deep / sum) * 100);
    const lbl = state.lang === 'zh' ? DAYS[idx].sZh : DAYS[idx].sEn;
    return `<div class="scol"><div class="sbar" style="height:${hPx}px"><i style="flex:${topFlex}"></i><i style="flex:${100 - topFlex}"></i></div><span class="slbl">${lbl}</span></div>`;
  }).join('');

  // Up Next Bento
  const nextTask = dayTasks.find(t => !t.done) || dayTasks[0];
  document.getElementById('upnext-name').textContent = nextTask ? tObj(nextTask) : L.allDone;
  document.getElementById('upnext-icon').innerHTML = renderIllustration(nextTask ? nextTask.icon : 'sunrise', 86);

  // Task list (swipe left to defer to tomorrow)
  document.getElementById('btn-hide-done').textContent = state.hideDone ? L.showDone : L.hideDone;
  const visible = state.hideDone ? dayTasks.filter(t => !t.done) : dayTasks;
  const taskList = document.getElementById('task-list');
  if (!visible.length) {
    taskList.innerHTML = `<div class="empty-day">${state.lang === 'zh' ? '暂无待办，点 + 或拖入 3D 贴纸' : 'No tasks — tap + or drag a sticker'}</div>`;
  } else {
    taskList.innerHTML = visible.map(t => `
      <div class="task-shell ${t.done ? 'done' : ''}" data-tid="${t.id}">
        <div class="task-under"><button type="button" class="tom-btn" data-defer="${t.id}">${L.tomorrow}</button></div>
        <div class="task-front" title="向左滑动推迟至明天 / Swipe left for Tomorrow">
          <div class="task-l">
            ${renderIllustration(t.icon, 40)}
            <div style="min-width:0">
              <div class="task-name">${tObj(t)}</div>
              <div class="task-time">${t.time}</div>
            </div>
          </div>
          <button type="button" class="chk-btn" data-chk="${t.id}" aria-label="Toggle ${tObj(t)}">${t.done ? '✓' : ''}</button>
        </div>
      </div>`).join('');

    taskList.querySelectorAll('[data-chk]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const t = state.tasks.find(x => x.id === btn.dataset.chk);
        if (!t) return;
        t.done = !t.done;
        playSfx(t.done ? 'confetti' : 'tick');
        persistState();
        renderAll();
      });
    });
    taskList.querySelectorAll('[data-defer]').forEach(btn => {
      btn.addEventListener('click', () => moveTaskToTomorrow(btn.dataset.defer));
    });
    taskList.querySelectorAll('.task-front').forEach(front => bindSwipeRow(front));
  }
}

function addSuggestedToDay(sugId, dayId) {
  const sug = state.suggested.find(s => s.id === sugId);
  if (!sug) return;
  if (!sug.added) {
    sug.added = true;
    state.tasks.push({
      id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      icon: sug.icon,
      titleEn: sug.titleEn,
      titleZh: sug.titleZh,
      time: sug.time,
      done: false,
      day: dayId
    });
  }
  state.dayDots[dayId] = true;
  playSfx('confetti');
  persistState();
  renderAll();
  burstConfetti(document.querySelector(`.day-btn[data-day="${dayId}"]`));
}

function moveTaskToTomorrow(tid) {
  const task = state.tasks.find(x => x.id === tid);
  if (!task) return;
  const idx = DAYS.findIndex(d => d.id === task.day);
  const nextDay = DAYS[(idx + 1) % DAYS.length].id;
  undoRecord = { taskId: task.id, prevDay: task.day, nextDay, prevDot: state.dayDots[nextDay] };
  task.day = nextDay;
  state.dayDots[nextDay] = true;
  playSfx('confetti');
  persistState();
  renderAll();
  burstConfetti(document.querySelector(`.day-btn[data-day="${nextDay}"]`));
  const L = COPY[state.lang] || COPY.en;
  showSnackbar(L.moved, L.undo);
}

function showSnackbar(msg, undoLbl) {
  document.getElementById('snack-msg').textContent = msg;
  document.getElementById('btn-undo').textContent = undoLbl;
  document.getElementById('btn-fab-add').classList.add('hidden');
  document.getElementById('snackbar').classList.add('show');
  clearTimeout(snackTimer);
  snackTimer = setTimeout(hideSnackbar, 5600);
}

function hideSnackbar() {
  document.getElementById('snackbar').classList.remove('show');
  document.getElementById('btn-fab-add').classList.remove('hidden');
}

function bindSwipeRow(frontEl) {
  let sx = null;
  const shell = frontEl.closest('.task-shell');
  frontEl.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    sx = e.clientX;
    frontEl.setPointerCapture(e.pointerId);
  });
  frontEl.addEventListener('pointermove', e => {
    if (sx === null) return;
    const dx = Math.min(0, Math.max(-116, e.clientX - sx));
    frontEl.style.transition = 'none';
    frontEl.style.transform = `translateX(${dx}px)`;
  });
  const finish = e => {
    if (sx === null) return;
    const dx = e.clientX - sx;
    sx = null;
    frontEl.style.transition = '';
    frontEl.style.transform = '';
    if (dx < -44) shell.classList.add('swiped');
    else shell.classList.remove('swiped');
  };
  frontEl.addEventListener('pointerup', finish);
  frontEl.addEventListener('pointercancel', finish);
}

function bindStickerDrag(el) {
  el.addEventListener('pointerdown', e => {
    const sug = state.suggested.find(x => x.id === el.dataset.sugId);
    if (!sug) return;
    e.preventDefault();
    el.classList.add('ghost');
    const floater = document.createElement('div');
    floater.className = 'float-sticker';
    floater.innerHTML = renderIllustration(sug.icon, 48);
    floater.style.left = `${e.clientX}px`;
    floater.style.top = `${e.clientY}px`;
    document.body.appendChild(floater);
    playSfx('tick');

    let hoverDay = null;
    const onMove = ev => {
      floater.style.left = `${ev.clientX}px`;
      floater.style.top = `${ev.clientY}px`;
      document.querySelectorAll('.day-btn').forEach(d => d.classList.remove('drop-hot'));
      const hit = document.elementsFromPoint(ev.clientX, ev.clientY).find(x => x.classList && x.classList.contains('day-btn'));
      hoverDay = hit ? hit.dataset.day : null;
      if (hit) hit.classList.add('drop-hot');
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      floater.remove();
      el.classList.remove('ghost');
      document.querySelectorAll('.day-btn').forEach(d => d.classList.remove('drop-hot'));
      if (hoverDay) addSuggestedToDay(sug.id, hoverDay);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });
}

// Elastic pull-down snooze on the mascot.
(function initMascotSnooze() {
  const box = document.getElementById('mascot-box');
  const pill = document.getElementById('snooze-pill');
  let sy = null;
  let lastStep = 0;

  box.addEventListener('pointerdown', e => {
    if (sheetOpen) { sheetOpen = false; playSfx('tick'); renderAll(); return; }
    sy = e.clientY;
    lastStep = 0;
    box.setPointerCapture(e.pointerId);
    box.style.transition = 'none';
  });

  box.addEventListener('pointermove', e => {
    if (sy === null) return;
    const dy = Math.max(0, Math.min(114, e.clientY - sy));
    const step = Math.floor(dy / 18);
    box.style.transform = `translateY(${dy * 0.44}px) scale(${1 + dy * 0.0009}, ${1 - dy * 0.0011})`;
    if (step > 0) {
      const L = COPY[state.lang] || COPY.en;
      pill.textContent = L.snoozeBadge(step * 5);
      pill.classList.add('show');
      if (step !== lastStep) {
        state.alarm.mins = (state.alarm.mins + (step - lastStep) * 5 + 1440) % 1440;
        state.alarm.armed = true;
        awake = false;
        if (ringing) {
          ringing = false;
          stopAlarmLoop();
          document.getElementById('alarm-stage').classList.remove('ringing');
        }
        lastStep = step;
        document.getElementById('clock-big').innerHTML = fmtAlarmClock(state.alarm.mins);
        box.setAttribute('aria-valuenow', String(step * 5));
        playSfx('snooze-step', step);
      }
    }
  });

  const endPull = () => {
    if (sy === null) return;
    sy = null;
    box.style.transition = 'transform 400ms cubic-bezier(0.22, 1.28, 0.36, 1)';
    box.style.transform = 'translateY(0) scale(1)';
    if (lastStep > 0) { persistState(); renderAll(); }
    setTimeout(() => pill.classList.remove('show'), 520);
  };
  box.addEventListener('pointerup', endPull);
  box.addEventListener('pointercancel', endPull);

  box.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === ' ') {
      e.preventDefault();
      state.alarm.mins = (state.alarm.mins + 5) % 1440;
      state.alarm.armed = true;
      awake = false;
      if (ringing) { ringing = false; stopAlarmLoop(); }
      pill.textContent = (COPY[state.lang] || COPY.en).snoozeBadge(5);
      pill.classList.add('show');
      playSfx('snooze-step', 2);
      persistState();
      renderAll();
      setTimeout(() => pill.classList.remove('show'), 650);
    }
  });
})();

// Bottom sheet drag gesture.
(function initSheetPullUp() {
  const handle = document.getElementById('grab-handle-btn');
  let sy = null;
  handle.addEventListener('pointerdown', e => { sy = e.clientY; handle.setPointerCapture(e.pointerId); });
  handle.addEventListener('pointerup', e => {
    if (sy === null) return;
    const dy = e.clientY - sy;
    sy = null;
    if (dy < -24) sheetOpen = true;
    else if (dy > 24) sheetOpen = false;
    else sheetOpen = !sheetOpen;
    playSfx('tick');
    renderAll();
  });
})();

// Detail modals.
function openAlarmEditorModal(sourceEl) {
  let editH = Math.floor(state.alarm.mins / 60);
  let editM = state.alarm.mins % 60;
  let editTone = state.alarm.ringtone;
  let editRepeat = [...state.alarm.repeat];

  sharedModal.open(sourceEl, (container, close) => {
    function draw() {
      container.innerHTML = `
        <div class="m-head">
          <h3 class="m-title" id="modal-title">${state.lang === 'zh' ? '闹钟时间与铃声' : 'Edit alarm & ringtone'}</h3>
          <button type="button" class="m-close" id="m-x" aria-label="Close">✕</button>
        </div>
        <div class="m-card">
          <div class="time-stepper">
            <div class="time-col">
              <button type="button" class="step-btn" id="h-up">▲</button>
              <div class="time-num">${String(editH).padStart(2, '0')}</div>
              <button type="button" class="step-btn" id="h-dn">▼</button>
            </div>
            <div class="time-num" style="min-width:20px">:</div>
            <div class="time-col">
              <button type="button" class="step-btn" id="m-up">▲</button>
              <div class="time-num">${String(editM).padStart(2, '0')}</div>
              <button type="button" class="step-btn" id="m-dn">▼</button>
            </div>
          </div>
          <div class="m-row">
            <button type="button" class="m-sec" id="m-1min">⚡ ${state.lang === 'zh' ? '1分钟后试响' : 'Ring in 1 min'}</button>
            <button type="button" class="m-sec" id="m-preview">🔊 ${state.lang === 'zh' ? '试听铃声' : 'Preview'}</button>
          </div>
        </div>
        <div class="m-card">
          <span class="m-lbl">${state.lang === 'zh' ? '柔和起床铃声' : 'Morning chime'}</span>
          <div class="m-grid-2" style="grid-template-columns:repeat(3,1fr)">
            ${RINGTONES.map(r => `<button type="button" class="m-chip ${r.id === editTone ? 'on' : ''}" data-tone="${r.id}">${r.name}</button>`).join('')}
          </div>
          <span class="m-lbl">${state.lang === 'zh' ? '重复周期' : 'Repeat'}</span>
          <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px">
            ${DAYS.map((d, i) => `<button type="button" class="m-chip ${editRepeat.includes(i) ? 'on' : ''}" data-rep="${i}">${state.lang === 'zh' ? d.sZh : d.sEn}</button>`).join('')}
          </div>
        </div>
        <button type="button" class="m-pri" id="m-save">${state.lang === 'zh' ? '保存闹钟' : 'Save alarm'}</button>`;

      container.querySelector('#m-x').addEventListener('click', close);
      container.querySelector('#h-up').addEventListener('click', () => { editH = (editH + 1) % 24; playSfx('tick'); draw(); });
      container.querySelector('#h-dn').addEventListener('click', () => { editH = (editH + 23) % 24; playSfx('tick'); draw(); });
      container.querySelector('#m-up').addEventListener('click', () => { editM = (editM + 1) % 60; playSfx('tick'); draw(); });
      container.querySelector('#m-dn').addEventListener('click', () => { editM = (editM + 59) % 60; playSfx('tick'); draw(); });
      container.querySelector('#m-1min').addEventListener('click', () => {
        const soon = new Date(Date.now() + 60 * 1000);
        editH = soon.getHours(); editM = soon.getMinutes(); playSfx('confetti'); draw();
      });
      container.querySelector('#m-preview').addEventListener('click', () => previewRingtone(editTone));
      container.querySelectorAll('[data-tone]').forEach(b => b.addEventListener('click', () => {
        editTone = b.dataset.tone; previewRingtone(editTone); draw();
      }));
      container.querySelectorAll('[data-rep]').forEach(b => b.addEventListener('click', () => {
        const i = Number(b.dataset.rep);
        editRepeat = editRepeat.includes(i) ? editRepeat.filter(x => x !== i) : [...editRepeat, i];
        playSfx('tick'); draw();
      }));
      container.querySelector('#m-save').addEventListener('click', () => {
        state.alarm.mins = editH * 60 + editM;
        state.alarm.ringtone = editTone;
        state.alarm.repeat = editRepeat.sort();
        state.alarm.armed = true;
        state.alarm.lastTriggeredKey = '';
        awake = false;
        playSfx('dismiss');
        persistState();
        renderAll();
        close();
      });
    }
    draw();
  });
}

function openWaterModal(sourceEl) {
  sharedModal.open(sourceEl, (container, close) => {
    function draw() {
      const pct = Math.min(100, Math.round((state.water / state.waterGoal) * 100));
      container.innerHTML = `
        <div class="m-head">
          <h3 class="m-title" id="modal-title">${state.lang === 'zh' ? '今日饮水追踪' : 'Hydration tracker'}</h3>
          <button type="button" class="m-close" id="m-x" aria-label="Close">✕</button>
        </div>
        <div class="m-card">
          <div class="m-row">
            <div>
              <div style="font:700 32px/1 var(--sans);font-variant-numeric:tabular-nums">${state.water.toFixed(2)} <small style="font-size:15px;font-weight:500">L / ${state.waterGoal.toFixed(1)} L</small></div>
              <div class="m-lbl" style="margin-top:4px">${pct}% ${state.lang === 'zh' ? '每日目标' : 'of daily goal'}</div>
            </div>
            <div style="font-size:26px">💧</div>
          </div>
          <div class="m-grid-4">
            <button type="button" class="m-chip" data-add="0.15">+150ml</button>
            <button type="button" class="m-chip" data-add="0.25">+250ml</button>
            <button type="button" class="m-chip" data-add="0.50">+500ml</button>
            <button type="button" class="m-chip" data-add="-0.20">-200ml</button>
          </div>
          <label class="m-lbl">${state.lang === 'zh' ? '每日目标' : 'Daily target'}: <strong>${state.waterGoal.toFixed(1)} L</strong>
            <input type="range" class="m-range" id="w-goal" min="1.2" max="3.0" step="0.2" value="${state.waterGoal}">
          </label>
        </div>
        <div class="m-card">
          <div class="m-log">
            ${state.waterLog.slice().reverse().map(x => `<div class="m-log-item"><span>${x.note}</span><span>+${Math.round(x.amount * 1000)} ml · ${x.time}</span></div>`).join('')}
          </div>
        </div>
        <button type="button" class="m-pri" id="m-done">${state.lang === 'zh' ? '完成返回' : 'Done'}</button>`;

      container.querySelector('#m-x').addEventListener('click', close);
      container.querySelector('#m-done').addEventListener('click', close);
      container.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => {
        const amt = parseFloat(b.dataset.add);
        state.water = Math.max(0, +(state.water + amt).toFixed(2));
        if (amt > 0) {
          const now = new Date();
          state.waterLog.push({
            time: `${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, '0')} ${now.getHours() < 12 ? 'AM' : 'PM'}`,
            amount: amt,
            note: state.lang === 'zh' ? '快捷补水' : 'Quick cup'
          });
        }
        playSfx('water');
        persistState();
        renderAll();
        draw();
      }));
      container.querySelector('#w-goal').addEventListener('input', e => {
        state.waterGoal = parseFloat(e.target.value);
        persistState(); renderAll(); draw();
      });
    }
    draw();
  });
}

function openTasksModal(sourceEl) {
  sharedModal.open(sourceEl, (container, close) => {
    function draw() {
      const list = state.tasks.filter(t => t.day === state.activeDay);
      const done = list.filter(t => t.done).length;
      const pct = list.length ? Math.round((done / list.length) * 100) : 0;
      container.innerHTML = `
        <div class="m-head">
          <h3 class="m-title" id="modal-title">${state.lang === 'zh' ? '任务完成度' : 'Daily tasks'}</h3>
          <button type="button" class="m-close" id="m-x" aria-label="Close">✕</button>
        </div>
        <div class="m-card">
          <div class="m-row">
            <div>
              <div style="font:700 34px/1 var(--sans);font-variant-numeric:tabular-nums">${pct}%</div>
              <div class="m-lbl" style="margin-top:6px">${done} / ${list.length} · Streak ${state.streak}</div>
            </div>
            <button type="button" class="m-sec" id="t-all">${state.lang === 'zh' ? '全部完成' : 'Complete all'}</button>
          </div>
        </div>
        <div class="m-card">
          <div class="m-log">
            ${list.map(t => `<div class="m-log-item"><span>${t.done ? '✓ ' : '○ '}${tObj(t)}</span><span>${t.time}</span></div>`).join('')}
          </div>
        </div>
        <button type="button" class="m-pri" id="m-done">${state.lang === 'zh' ? '返回' : 'Done'}</button>`;

      container.querySelector('#m-x').addEventListener('click', close);
      container.querySelector('#m-done').addEventListener('click', close);
      container.querySelector('#t-all').addEventListener('click', () => {
        list.forEach(t => { t.done = true; });
        playSfx('confetti'); persistState(); renderAll(); draw();
      });
    }
    draw();
  });
}

function openSleepModal(sourceEl) {
  let selDay = 2;
  sharedModal.open(sourceEl, (container, close) => {
    function draw() {
      const cur = state.sleep[selDay];
      const avg = calcAvgSleep();
      container.innerHTML = `
        <div class="m-head">
          <h3 class="m-title" id="modal-title">${state.lang === 'zh' ? '7日睡眠结构' : 'Weekly sleep'}</h3>
          <button type="button" class="m-close" id="m-x" aria-label="Close">✕</button>
        </div>
        <div class="m-card">
          <div class="m-row">
            <span class="m-lbl">${state.lang === 'zh' ? '周均睡眠' : 'Average'}</span>
            <strong style="font-variant-numeric:tabular-nums">${avg.h}h ${avg.m}m</strong>
          </div>
          <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px">
            ${DAYS.map((d, i) => `<button type="button" class="m-chip ${i === selDay ? 'on' : ''}" data-sday="${i}">${state.lang === 'zh' ? d.sZh : d.sEn}</button>`).join('')}
          </div>
          <label class="m-lbl">${state.lang === 'zh' ? '深睡（珊瑚色）' : 'Deep sleep'}: <strong>${cur.deep.toFixed(1)}h</strong>
            <input type="range" class="m-range" id="s-deep" min="0.8" max="4.5" step="0.1" value="${cur.deep}">
          </label>
          <label class="m-lbl">${state.lang === 'zh' ? '浅睡（蜂蜜色）' : 'Light sleep'}: <strong>${cur.light.toFixed(1)}h</strong>
            <input type="range" class="m-range" id="s-light" min="2.5" max="6.5" step="0.1" value="${cur.light}">
          </label>
        </div>
        <button type="button" class="m-pri" id="m-done">${state.lang === 'zh' ? '保存返回' : 'Done'}</button>`;

      container.querySelector('#m-x').addEventListener('click', close);
      container.querySelector('#m-done').addEventListener('click', close);
      container.querySelectorAll('[data-sday]').forEach(b => b.addEventListener('click', () => {
        selDay = Number(b.dataset.sday); playSfx('tick'); draw();
      }));
      container.querySelector('#s-deep').addEventListener('input', e => {
        state.sleep[selDay].deep = parseFloat(e.target.value); persistState(); renderAll(); draw();
      });
      container.querySelector('#s-light').addEventListener('input', e => {
        state.sleep[selDay].light = parseFloat(e.target.value); persistState(); renderAll(); draw();
      });
    }
    draw();
  });
}

function openUpNextFocusModal(sourceEl) {
  const dayTasks = state.tasks.filter(t => t.day === state.activeDay);
  const nextTask = dayTasks.find(t => !t.done);
  sharedModal.open(sourceEl, (container, close) => {
    function draw() {
      const mm = String(Math.floor(pomoState.secsLeft / 60)).padStart(2, '0');
      const ss = String(pomoState.secsLeft % 60).padStart(2, '0');
      container.innerHTML = `
        <div class="m-head">
          <h3 class="m-title" id="modal-title">${nextTask ? tObj(nextTask) : 'Focus'}</h3>
          <button type="button" class="m-close" id="m-x" aria-label="Close">✕</button>
        </div>
        <div class="m-card" style="text-align:center">
          <div style="margin:0 auto">${renderIllustration(nextTask ? nextTask.icon : 'sunrise', 72)}</div>
          <div class="pomo-clock" id="pomo-readout">${mm}:${ss}</div>
          <div class="m-grid-2" style="grid-template-columns:repeat(3,1fr)">
            ${[15, 25, 45].map(m => `<button type="button" class="m-chip ${pomoState.mins === m ? 'on' : ''}" data-pm="${m}">${m} min</button>`).join('')}
          </div>
          <div class="m-grid-2">
            <button type="button" class="m-pri" id="pomo-toggle">${pomoState.running ? (state.lang === 'zh' ? '暂停' : 'Pause') : (state.lang === 'zh' ? '开始专注' : 'Start focus')}</button>
            ${nextTask ? `<button type="button" class="m-sec" style="height:46px" id="pomo-complete">✓ ${state.lang === 'zh' ? '完成此项' : 'Mark done'}</button>` : `<button type="button" class="m-sec" style="height:46px" id="m-back">Done</button>`}
          </div>
        </div>`;

      container.querySelector('#m-x').addEventListener('click', close);
      const backBtn = container.querySelector('#m-back');
      if (backBtn) backBtn.addEventListener('click', close);
      container.querySelectorAll('[data-pm]').forEach(b => b.addEventListener('click', () => {
        clearInterval(pomoTimer);
        pomoState = { mins: Number(b.dataset.pm), secsLeft: Number(b.dataset.pm) * 60, running: false };
        playSfx('tick'); draw();
      }));
      container.querySelector('#pomo-toggle').addEventListener('click', () => {
        pomoState.running = !pomoState.running; playSfx('tick'); clearInterval(pomoTimer);
        if (pomoState.running) {
          pomoTimer = setInterval(() => {
            if (pomoState.secsLeft > 0) {
              pomoState.secsLeft -= 1;
              const rd = document.getElementById('pomo-readout');
              if (rd) rd.textContent = `${String(Math.floor(pomoState.secsLeft / 60)).padStart(2, '0')}:${String(pomoState.secsLeft % 60).padStart(2, '0')}`;
            } else { clearInterval(pomoTimer); pomoState.running = false; playSfx('confetti'); }
          }, 1000);
        }
        draw();
      });
      const comp = container.querySelector('#pomo-complete');
      if (comp && nextTask) {
        comp.addEventListener('click', () => {
          clearInterval(pomoTimer); pomoState.running = false;
          nextTask.done = true; playSfx('confetti'); persistState(); renderAll(); close();
        });
      }
    }
    draw();
  }, { onClose: () => { clearInterval(pomoTimer); pomoState.running = false; } });
}

function openNewTaskModal(sourceEl) {
  let title = '';
  let time = '09:00';
  let icon = 'coffee';

  sharedModal.open(sourceEl, (container, close) => {
    function draw() {
      container.innerHTML = `
        <div class="m-head">
          <h3 class="m-title" id="modal-title">${state.lang === 'zh' ? '新建待办' : 'New task'}</h3>
          <button type="button" class="m-close" id="m-x" aria-label="Close">✕</button>
        </div>
        <div class="m-card">
          <span class="m-lbl">${state.lang === 'zh' ? '任务名称' : 'Title'}</span>
          <input type="text" class="m-input" id="nt-title" value="${title}" placeholder="${state.lang === 'zh' ? '例如：午后咖啡小憩' : 'e.g. Afternoon stretch'}" maxlength="24">
          <span class="m-lbl">${state.lang === 'zh' ? '时间' : 'Time'}</span>
          <input type="time" class="m-input" id="nt-time" value="${time}">
          <span class="m-lbl">${state.lang === 'zh' ? '3D 贴纸图标' : '3D Sticker'}</span>
          <div class="icon-pick-grid">
            ${ICON_META.map(ic => `<button type="button" class="icon-pick ${ic.id === icon ? 'on' : ''}" data-ic="${ic.id}">${renderIllustration(ic.id, 34)}</button>`).join('')}
          </div>
        </div>
        <button type="button" class="m-pri" id="nt-save">${state.lang === 'zh' ? '添加到今日' : 'Add to day'}</button>`;

      container.querySelector('#m-x').addEventListener('click', close);
      const inp = container.querySelector('#nt-title');
      inp.addEventListener('input', e => { title = e.target.value; });
      container.querySelector('#nt-time').addEventListener('change', e => { time = e.target.value || '09:00'; });
      container.querySelectorAll('[data-ic]').forEach(b => b.addEventListener('click', () => {
        icon = b.dataset.ic; playSfx('tick'); draw();
      }));
      container.querySelector('#nt-save').addEventListener('click', () => {
        const clean = title.trim() || (state.lang === 'zh' ? '专注打卡' : 'Focus session');
        const [hh, mm] = time.split(':').map(Number);
        const fTime = `${hh % 12 || 12}:${String(mm || 0).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`;
        state.tasks.push({ id: `t_${Date.now()}`, icon, titleEn: clean, titleZh: clean, time: fTime, done: false, day: state.activeDay });
        state.dayDots[state.activeDay] = true;
        playSfx('confetti'); persistState(); renderAll(); close();
      });
      setTimeout(() => inp.focus(), 60);
    }
    draw();
  });
}

function openDemoVideoModal(sourceEl) {
  const shellEl = document.getElementById('shared-flight-shell');
  const videoSrc = './demo/%E7%BB%92%E4%BA%91%E9%97%B9%E9%92%9F-%E5%85%A8%E5%8A%9F%E8%83%BD%E6%BC%94%E7%A4%BA.mp4';
  shellEl.setAttribute('data-cinema', 'true');
  sharedModal.open(sourceEl, (container, close) => {
    container.innerHTML = `
      <div class="m-head">
        <h3 class="m-title" id="modal-title">${state.lang === 'zh' ? '绒云闹钟 · 60fps 全功能演示视频' : 'Plush Cloud Alarm · 60fps Full-Feature Demo'}</h3>
        <button type="button" class="m-close" id="m-x" aria-label="Close">✕</button>
      </div>
      <div class="cinema-video-box">
        <video id="demo-video-el" class="cinema-video" controls autoplay loop playsinline preload="auto" src="${videoSrc}"></video>
      </div>
      <div class="cinema-foot">
        <span class="m-lbl">1920×1080 · 60fps · H.264 / AAC</span>
        <a class="cinema-dl" href="${videoSrc}" download="绒云闹钟-全功能演示.mp4">${state.lang === 'zh' ? '⬇ 下载 MP4' : '⬇ Download MP4'}</a>
      </div>`;
    container.querySelector('#m-x').addEventListener('click', close);
  }, {
    onClose: () => {
      const vid = document.getElementById('demo-video-el');
      if (vid) vid.pause();
      shellEl.removeAttribute('data-cinema');
    }
  });
}

// Wall-clock alarm check.
function checkWallClock() {
  const now = new Date();
  const curTotal = now.getHours() * 60 + now.getMinutes();
  const triggerKey = `${now.toDateString()}-${curTotal}`;
  if (state.alarm.armed && !ringing && curTotal === state.alarm.mins && state.alarm.lastTriggeredKey !== triggerKey) {
    state.alarm.lastTriggeredKey = triggerKey;
    triggerRinging();
  }
}

// Control bindings.
document.getElementById('btn-demo-video').addEventListener('click', e => openDemoVideoModal(e.currentTarget));
document.getElementById('btn-test-ring').addEventListener('click', triggerRinging);
document.getElementById('btn-bell-l').addEventListener('click', triggerRinging);
document.getElementById('btn-bell-r').addEventListener('click', triggerRinging);
document.getElementById('btn-turnoff').addEventListener('click', stopRingingAndDismiss);

document.getElementById('clock-edit-trigger').addEventListener('click', e => openAlarmEditorModal(e.currentTarget));
document.getElementById('btn-new-alarm').addEventListener('click', e => openAlarmEditorModal(e.currentTarget));
document.getElementById('sheet-peek').addEventListener('click', () => { sheetOpen = true; playSfx('tick'); renderAll(); });
document.getElementById('btn-sheet-close').addEventListener('click', () => { sheetOpen = false; playSfx('tick'); renderAll(); });

document.getElementById('water-plus-btn').addEventListener('click', e => {
  e.stopPropagation();
  state.water = state.water >= state.waterGoal + 0.6 ? 0.6 : +(state.water + 0.2).toFixed(2);
  const now = new Date();
  state.waterLog.push({
    time: `${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, '0')} ${now.getHours() < 12 ? 'AM' : 'PM'}`,
    amount: 0.2,
    note: state.lang === 'zh' ? '快捷补水' : 'Quick cup'
  });
  playSfx('water'); persistState(); renderAll();
});

document.getElementById('card-water').addEventListener('click', e => openWaterModal(e.currentTarget));
document.getElementById('card-tasks').addEventListener('click', e => openTasksModal(e.currentTarget));
document.getElementById('card-sleep').addEventListener('click', e => openSleepModal(e.currentTarget));
document.getElementById('card-upnext').addEventListener('click', e => openUpNextFocusModal(e.currentTarget));
document.getElementById('btn-fab-add').addEventListener('click', e => openNewTaskModal(e.currentTarget));

document.getElementById('btn-hide-done').addEventListener('click', () => {
  state.hideDone = !state.hideDone; playSfx('tick'); persistState(); renderAll();
});

document.getElementById('btn-undo').addEventListener('click', () => {
  if (!undoRecord) return;
  const t = state.tasks.find(x => x.id === undoRecord.taskId);
  if (t) t.day = undoRecord.prevDay;
  state.dayDots[undoRecord.nextDay] = undoRecord.prevDot;
  undoRecord = null;
  playSfx('undo'); hideSnackbar(); persistState(); renderAll();
});

document.getElementById('btn-lang').addEventListener('click', () => {
  state.lang = state.lang === 'en' ? 'zh' : 'en';
  playSfx('tick'); persistState(); renderAll();
});

document.getElementById('btn-sound').addEventListener('click', e => {
  const next = !isSoundEnabled();
  setSoundEnabled(next);
  e.currentTarget.setAttribute('aria-pressed', String(next));
  e.currentTarget.textContent = next ? '🔊' : '🔇';
  if (next) playSfx('tick');
});

document.getElementById('btn-reset').addEventListener('click', () => {
  stopAlarmLoop(); ringing = false; awake = false; sheetOpen = false;
  hideSnackbar();
  const prevLang = state.lang;
  state = createDefaultState();
  state.lang = prevLang;
  playSfx('tick'); persistState(); renderAll();
});

// Interactive demo sequence.
let tourActive = false;
document.getElementById('btn-tour').addEventListener('click', async () => {
  if (tourActive) return;
  tourActive = true;
  stopAlarmLoop(); ringing = false; awake = false; sheetOpen = false;
  hideSnackbar();
  const prevLang = state.lang;
  state = createDefaultState();
  state.lang = prevLang;
  renderAll();
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const pill = document.getElementById('snooze-pill');
  const box = document.getElementById('mascot-box');
  const L = COPY[state.lang] || COPY.en;

  // Act 1: Stepped elastic mascot pull (+5 -> +10 -> +15 min)
  for (let s = 1; s <= 3; s++) {
    await wait(320);
    state.alarm.mins = (state.alarm.mins + 5) % 1440;
    document.getElementById('clock-big').innerHTML = fmtAlarmClock(state.alarm.mins);
    pill.textContent = L.snoozeBadge(s * 5);
    pill.classList.add('show');
    box.style.transform = `translateY(${s * 10}px) scale(${1 + s * 0.015}, ${1 - s * 0.02})`;
    playSfx('snooze-step', s);
  }
  await wait(380);
  box.style.transform = 'translateY(0) scale(1)';
  await wait(320);
  pill.classList.remove('show');

  // Act 2: 400ms bottom sheet + shared-hero compression
  await wait(280);
  sheetOpen = true; playSfx('tick'); renderAll();

  // Act 3: Add Coffee break to Wed 16 with 14-piece confetti
  await wait(850);
  addSuggestedToDay('s3', 'd2');
  await wait(950);
  sheetOpen = false; renderAll();

  // Act 4: Left-swipe Morning walk to Tomorrow + Undo snackbar
  await wait(620);
  const row = document.querySelector('.task-shell[data-tid="t2"]');
  if (row) row.classList.add('swiped');
  await wait(520);
  moveTaskToTomorrow('t2');
  tourActive = false;
});

// Boot
await hydrateState();
renderAll();
checkWallClock();
setInterval(checkWallClock, 1000);
