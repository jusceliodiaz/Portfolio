// Private product presentation: greeting, viewport/render comparison, lightbox, videos.
(() => {
  // "Prepared for <name> · <email domain>" from the pv cookie set by /api/product-access
  try {
    const raw = document.cookie.match(/(?:^|;\s*)pv=([^;]+)/)?.[1];
    if (raw) {
      const { n, c } = JSON.parse(decodeURIComponent(raw));
      const el = document.getElementById('for');
      el.querySelector('b').textContent = [n, c].filter(Boolean).join(' · ');
      el.hidden = false;
    }
  } catch {}

  // Viewport ↔ render slider
  document.querySelectorAll('.compare').forEach((fig) => {
    const input = fig.querySelector('input');
    const set = () => fig.style.setProperty('--x', input.value + '%');
    input.addEventListener('input', set);
    set();
  });

  // Lightbox over the render grids
  const lb = document.getElementById('lb');
  const lbImg = lb.querySelector('img');
  const lbCap = lb.querySelector('.lb-cap');
  const items = [...document.querySelectorAll('.grid img[data-full], .trio img[data-full]')];
  let i = 0;
  const show = (k) => {
    i = (k + items.length) % items.length;
    const img = items[i];
    lbImg.src = img.dataset.full;
    lbImg.alt = img.alt;
    lbCap.textContent = img.closest('figure').querySelector('figcaption')?.textContent || '';
  };
  const open = (k) => {
    show(k);
    lb.hidden = false;
    document.body.style.overflow = 'hidden';
    lb.querySelector('.lb-x').focus();
  };
  const close = () => {
    lb.hidden = true;
    document.body.style.overflow = '';
    items[i].focus?.();
  };
  items.forEach((img, k) => {
    img.tabIndex = 0;
    img.addEventListener('click', () => open(k));
    img.addEventListener(
      'keydown',
      (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open(k)),
    );
  });
  lb.querySelector('.lb-x').addEventListener('click', close);
  lb.querySelector('.lb-p').addEventListener('click', () => show(i - 1));
  lb.querySelector('.lb-n').addEventListener('click', () => show(i + 1));
  lb.addEventListener('click', (e) => e.target === lb && close());
  document.addEventListener('keydown', (e) => {
    if (lb.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') show(i - 1);
    if (e.key === 'ArrowRight') show(i + 1);
  });

  // Process videos play only while on screen
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const vids = document.querySelectorAll('video[data-autoplay]');
  if (reduce) vids.forEach((v) => (v.controls = true));
  else {
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) =>
          e.isIntersecting ? !e.target.dataset.held && e.target.play().catch(() => {}) : e.target.pause(),
        ),
      { threshold: 0.35 },
    );
    vids.forEach((v) => {
      io.observe(v);
      // Click (or Enter) pauses / resumes, so looping motion can be stopped
      v.tabIndex = 0;
      v.setAttribute('aria-label', 'Video, click to pause or play');
      const toggle = () => (v.paused ? v.play().catch(() => {}) : (v.pause(), (v.dataset.held = '1')));
      v.addEventListener('click', toggle);
      v.addEventListener(
        'keydown',
        (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggle()),
      );
    });
  }
})();

// "Endless results": example briefs type themselves out, then the image they became fades in
(() => {
  const root = document.querySelector('.brief');
  if (!root) return;
  const briefs = [
    {
      mood: 'Winter shop window, soft snow, quiet luxury',
      product: 'SPF 50 sunscreen, 50 ml',
      details: 'Duck-egg blue, marble, gift boxes, pearls',
      img: '/product/img/cosmetic/01-2400.webp',
    },
    {
      mood: 'Cosy evening by the fire',
      product: 'SPF 50 sunscreen, 50 ml',
      details: 'Wooden tray, wrapped gifts, dried orange, cinnamon',
      img: '/product/img/cosmetic/03-2400.webp',
    },
    {
      mood: 'Night, volcanic, dramatic',
      product: 'Leather shoulder bag, black',
      details: 'Basalt rock, cold blue sky, gold chain resting on stone',
      img: '/product/img/bag/01-2400.webp',
    },
    {
      mood: 'Arctic night, aurora overhead',
      product: 'Leather shoulder bag, cognac',
      details: 'Slate rock on fresh snow, warm key light',
      img: '/product/img/bag/04-2400.webp',
    },
    {
      mood: 'Clean, cold, futuristic',
      product: 'Leather shoulder bag, lime',
      details: 'Lit glass plinth, low smoke, black void',
      img: '/product/img/bag/05-2400.webp',
    },
  ];
  const dd = {
    mood: root.querySelector('[data-k="mood"]'),
    product: root.querySelector('[data-k="product"]'),
    details: root.querySelector('[data-k="details"]'),
  };
  const n = root.querySelector('.brief-n');
  const imgs = [...root.querySelectorAll('.brief-img img')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  briefs.forEach((b) => (new Image().src = b.img));

  let front = 0;
  const showImg = (src) => {
    const next = imgs[1 - front];
    next.src = src;
    const swap = () => {
      next.classList.add('is-on');
      imgs[front].classList.remove('is-on');
      front = 1 - front;
    };
    next.complete ? swap() : next.addEventListener('load', swap, { once: true });
  };
  const type = async (el, text) => {
    el.classList.add('is-typing');
    el.textContent = '';
    for (const ch of text) {
      el.textContent += ch;
      await wait(26 + Math.random() * 34);
    }
    el.classList.remove('is-typing');
  };

  let visible = false;
  let hover = false;
  new IntersectionObserver((es) => (visible = es[0].isIntersecting), { threshold: 0.3 }).observe(root);
  // Pause the rotation while the pointer or keyboard focus is on it
  root.addEventListener('pointerenter', () => (hover = true));
  root.addEventListener('pointerleave', () => (hover = false));

  (async () => {
    let i = 0;
    let first = true;
    for (;;) {
      while (!visible || hover) await wait(400);
      if (first) {
        first = false;
        await wait(3500);
      }
      i = (i + 1) % briefs.length;
      const b = briefs[i];
      n.textContent = `${String(i + 1).padStart(2, '0')} / ${String(briefs.length).padStart(2, '0')}`;
      if (reduce) {
        Object.keys(dd).forEach((k) => (dd[k].textContent = b[k]));
      } else {
        Object.values(dd).forEach((el) => (el.textContent = ''));
        for (const k of Object.keys(dd)) await type(dd[k], b[k]);
        await wait(250);
      }
      showImg(b.img);
      await wait(reduce ? 6000 : 3800);
    }
  })();
})();

// Hero reel: duplicate the images once so the scroll loops without a gap
(() => {
  const track = document.querySelector('.reel-track');
  if (!track) return;
  [...track.children].forEach((img) => {
    const copy = img.cloneNode(true);
    copy.alt = '';
    copy.setAttribute('aria-hidden', 'true');
    track.appendChild(copy);
  });
})();
