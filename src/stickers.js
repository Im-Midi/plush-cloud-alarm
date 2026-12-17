// 3D sticker mapping and confetti burst helper.

export const ICON_META = [
  { id: 'sunrise', labelEn: 'Sunrise', labelZh: '日出' },
  { id: 'sneaker', labelEn: 'Run', labelZh: '运动' },
  { id: 'coffee', labelEn: 'Coffee', labelZh: '咖啡' },
  { id: 'books', labelEn: 'Read', labelZh: '阅读' },
  { id: 'moon', labelEn: 'Rest', labelZh: '助眠' }
];

const ASSET_MAP = {
  'mascot-sleeping': './assets/mascot-sleeping.png',
  'mascot-awake': './assets/mascot-awake.png',
  'mascot-ringing': './assets/mascot-awake.png',
  sunrise: './assets/sunrise.png',
  sneaker: './assets/sneaker.png',
  coffee: './assets/coffee.png',
  books: './assets/books.png',
  moon: './assets/moon.png',
  flame: './assets/flame.png',
  avatar: './assets/avatar.png'
};

export function getAssetUrl(kind) {
  return ASSET_MAP[kind] || ASSET_MAP.sunrise;
}

export function renderIllustration(kind, size = 44, extraClass = '') {
  const src = getAssetUrl(kind);
  const cls = `art-3d ${extraClass}`.trim();
  if (kind.startsWith('mascot')) {
    return `<img src="${src}" alt="" class="${cls} mascot-img" draggable="false">`;
  }
  const s = Number(size) || 44;
  return `<img src="${src}" alt="" class="${cls}" style="width:${s}px;height:${s}px" draggable="false">`;
}

export function burstConfetti(anchorEl) {
  if (!anchorEl || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = anchorEl.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const colors = ['#fac33d', '#8970d7', '#4ab4fa', '#f49b86', '#4cc38a', '#f09ed3'];
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden;';
  document.body.appendChild(host);

  for (let i = 0; i < 14; i++) {
    const dot = document.createElement('span');
    const ang = (Math.PI * 2 * i) / 14 + (Math.random() * 0.34 - 0.17);
    const dist = 28 + Math.random() * 34;
    const dx = Math.cos(ang) * dist;
    const dy = Math.sin(ang) * dist;
    dot.style.cssText = `position:fixed;left:${cx}px;top:${cy}px;width:${i % 2 ? 7 : 5}px;height:${i % 2 ? 4.5 : 5}px;border-radius:99px;background:${colors[i % colors.length]};transform:translate(-50%,-50%) scale(0.25);transition:transform 550ms cubic-bezier(0.16,1,0.3,1),opacity 550ms ease-out;`;
    host.appendChild(dot);
    requestAnimationFrame(() => {
      dot.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px)) rotate(${Math.round(ang * 90)}deg) scale(1)`;
      dot.style.opacity = '0';
    });
  }
  setTimeout(() => host.remove(), 620);
}
