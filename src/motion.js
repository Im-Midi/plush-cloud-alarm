// Motion controllers for sliding day tabs and card-to-modal transitions.

const TAB_TRANSITION = 'transform 300ms cubic-bezier(0.42, 0, 0.58, 1), width 300ms cubic-bezier(0.42, 0, 0.58, 1), height 300ms cubic-bezier(0.42, 0, 0.58, 1)';
const CARD_DURATION = 400;
const CARD_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';
const CARD_TRANSITION = `transform ${CARD_DURATION}ms ${CARD_EASING}, width ${CARD_DURATION}ms ${CARD_EASING}, height ${CARD_DURATION}ms ${CARD_EASING}, border-radius ${CARD_DURATION}ms ${CARD_EASING}`;

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Slides a single indicator element across tabs without unmounting on switch.
export function createSharedTabController(containerEl, indicatorEl) {
  let hasMeasured = false;
  let lastActiveEl = null;

  function measure(targetEl, animate) {
    if (!containerEl || !indicatorEl || !targetEl) return;
    let x = targetEl.offsetLeft;
    let y = targetEl.offsetTop;
    let w = targetEl.offsetWidth;
    let h = targetEl.offsetHeight;

    if (targetEl.offsetParent !== containerEl) {
      const cr = containerEl.getBoundingClientRect();
      const tr = targetEl.getBoundingClientRect();
      const sx = cr.width && containerEl.offsetWidth ? cr.width / containerEl.offsetWidth : 1;
      const sy = cr.height && containerEl.offsetHeight ? cr.height / containerEl.offsetHeight : 1;
      x = (tr.left - cr.left) / sx;
      y = (tr.top - cr.top) / sy;
      w = tr.width / sx;
      h = tr.height / sy;
    }

    const useAnim = animate && hasMeasured && !reducedMotion();
    indicatorEl.style.transition = useAnim ? TAB_TRANSITION : 'none';
    indicatorEl.style.width = `${w}px`;
    indicatorEl.style.height = `${h}px`;
    indicatorEl.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (!useAnim) void indicatorEl.offsetWidth;
    hasMeasured = true;
    lastActiveEl = targetEl;
  }

  const ro = new ResizeObserver(() => {
    if (lastActiveEl && lastActiveEl.isConnected) measure(lastActiveEl, false);
  });
  ro.observe(containerEl);

  return {
    sync(activeEl, animate = true) {
      measure(activeEl, animate && activeEl !== lastActiveEl);
    },
    snap(activeEl) {
      measure(activeEl, false);
    },
    reset() {
      hasMeasured = false;
      lastActiveEl = null;
    }
  };
}

function parseClampedRadius(el, rect) {
  const cs = getComputedStyle(el);
  const raw = parseFloat(cs.borderTopLeftRadius) || 0;
  const maxR = Math.min(rect.width, rect.height) / 2;
  return Math.max(0, Math.min(raw, maxR));
}

// Animates a modal shell from a source card's bounding box and back on close.
export function createSharedCardModal({ backdropEl, stageEl, shellEl, innerEl }) {
  let state = 'idle'; // idle | opening | open | closing
  let activeSourceEl = null;
  let timer = null;
  let onClosedCb = null;

  function clearTimer() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function releaseSource() {
    if (activeSourceEl) {
      activeSourceEl.removeAttribute('data-shared-source-hidden');
      activeSourceEl = null;
    }
  }

  function finishClose() {
    clearTimer();
    state = 'idle';
    releaseSource();
    backdropEl.classList.remove('open');
    backdropEl.setAttribute('aria-hidden', 'true');
    stageEl.setAttribute('aria-hidden', 'true');
    shellEl.classList.remove('active', 'settled');
    shellEl.style.cssText = '';
    innerEl.style.cssText = '';
    innerEl.innerHTML = '';
    if (typeof onClosedCb === 'function') {
      const cb = onClosedCb;
      onClosedCb = null;
      cb();
    }
  }

  function open(sourceEl, renderContent, { onClose } = {}) {
    clearTimer();
    releaseSource();
    onClosedCb = onClose || null;
    activeSourceEl = sourceEl || null;

    // Prepare final target content invisibly to measure true destination rect
    innerEl.innerHTML = '';
    renderContent(innerEl, close);

    shellEl.classList.remove('settled');
    shellEl.style.cssText = 'position:relative;opacity:0;pointer-events:none;transition:none;';
    innerEl.style.cssText = 'opacity:0;transition:none;';
    stageEl.setAttribute('aria-hidden', 'false');
    backdropEl.setAttribute('aria-hidden', 'false');

    const targetRect = shellEl.getBoundingClientRect();
    const targetRadius = 28;

    if (!activeSourceEl || !activeSourceEl.isConnected || reducedMotion()) {
      shellEl.style.cssText = '';
      shellEl.classList.add('active', 'settled');
      innerEl.style.cssText = 'opacity:1;';
      backdropEl.classList.add('open');
      state = 'open';
      return;
    }

    const srcRect = activeSourceEl.getBoundingClientRect();
    const srcRadius = parseClampedRadius(activeSourceEl, srcRect);
    const srcBg = getComputedStyle(activeSourceEl).backgroundColor || '#ffffff';

    activeSourceEl.setAttribute('data-shared-source-hidden', 'true');

    // Lock inner width during transition to prevent text reflow.
    innerEl.style.width = `${targetRect.width}px`;
    innerEl.style.opacity = '0';
    innerEl.style.transition = 'opacity 250ms ease-out 55ms';

    // Start from the source element rect.
    shellEl.classList.add('active');
    shellEl.style.pointerEvents = 'auto';
    shellEl.style.position = 'fixed';
    shellEl.style.left = '0';
    shellEl.style.top = '0';
    shellEl.style.margin = '0';
    shellEl.style.width = `${srcRect.width}px`;
    shellEl.style.height = `${srcRect.height}px`;
    shellEl.style.borderRadius = `${srcRadius}px`;
    shellEl.style.backgroundColor = srcBg;
    shellEl.style.transform = `translate3d(${srcRect.left}px, ${srcRect.top}px, 0)`;
    shellEl.style.transition = 'none';
    shellEl.style.opacity = '1';
    void shellEl.offsetWidth;

    // Animate to the target modal rect.
    state = 'opening';
    backdropEl.classList.add('open');
    shellEl.style.transition = `${CARD_TRANSITION}, background-color ${CARD_DURATION}ms ${CARD_EASING}`;
    shellEl.style.width = `${targetRect.width}px`;
    shellEl.style.height = `${targetRect.height}px`;
    shellEl.style.borderRadius = `${targetRadius}px`;
    shellEl.style.backgroundColor = '#ffffff';
    shellEl.style.transform = `translate3d(${targetRect.left}px, ${targetRect.top}px, 0)`;
    innerEl.style.opacity = '1';

    timer = setTimeout(() => {
      state = 'open';
      shellEl.classList.add('settled');
      shellEl.style.position = 'relative';
      shellEl.style.pointerEvents = '';
      shellEl.style.left = '';
      shellEl.style.top = '';
      shellEl.style.width = '';
      shellEl.style.height = '';
      shellEl.style.transform = '';
      shellEl.style.transition = '';
      shellEl.style.backgroundColor = '';
      innerEl.style.width = '';
      innerEl.style.transition = '';
    }, CARD_DURATION + 16);
  }

  function close() {
    if (state === 'idle' || state === 'closing') return;
    clearTimer();

    if (reducedMotion() || !activeSourceEl || !activeSourceEl.isConnected) {
      if (reducedMotion()) {
        finishClose();
        return;
      }
      state = 'closing';
      backdropEl.classList.remove('open');
      shellEl.style.transition = 'opacity 220ms ease-out, transform 220ms ease-out';
      shellEl.style.opacity = '0';
      shellEl.style.transform = 'scale(0.95)';
      timer = setTimeout(finishClose, 230);
      return;
    }

    // Remeasure both ends in case the layout shifted or close was triggered mid-open.
    const curRect = shellEl.getBoundingClientRect();
    const curRadius = parseClampedRadius(shellEl, curRect);
    const dstRect = activeSourceEl.getBoundingClientRect();
    const dstRadius = parseClampedRadius(activeSourceEl, dstRect);
    const dstBg = getComputedStyle(activeSourceEl).backgroundColor || '#f3f5f5';

    state = 'closing';
    shellEl.classList.remove('settled');
    innerEl.style.width = `${curRect.width}px`;
    innerEl.style.transition = 'opacity 170ms ease-in';

    // Lock current exact interpolated position before reversing
    shellEl.style.transition = 'none';
    shellEl.style.position = 'fixed';
    shellEl.style.left = '0';
    shellEl.style.top = '0';
    shellEl.style.width = `${curRect.width}px`;
    shellEl.style.height = `${curRect.height}px`;
    shellEl.style.borderRadius = `${curRadius}px`;
    shellEl.style.transform = `translate3d(${curRect.left}px, ${curRect.top}px, 0)`;
    void shellEl.offsetWidth;

    backdropEl.classList.remove('open');
    innerEl.style.opacity = '0';
    shellEl.style.transition = `${CARD_TRANSITION}, background-color ${CARD_DURATION}ms ${CARD_EASING}`;
    shellEl.style.width = `${dstRect.width}px`;
    shellEl.style.height = `${dstRect.height}px`;
    shellEl.style.borderRadius = `${dstRadius}px`;
    shellEl.style.backgroundColor = dstBg;
    shellEl.style.transform = `translate3d(${dstRect.left}px, ${dstRect.top}px, 0)`;

    timer = setTimeout(finishClose, CARD_DURATION + 16);
  }

  backdropEl.addEventListener('click', close);
  stageEl.addEventListener('click', (e) => {
    if (e.target === stageEl) close();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (state === 'open' || state === 'opening')) {
      close();
    }
  });

  return {
    open,
    close,
    isOpen: () => state !== 'idle'
  };
}
