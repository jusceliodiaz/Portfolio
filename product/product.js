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

// Instagram mockup: post alternates image → film; the phone and feed never change
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('.ig-post[data-seq]').forEach((box) => {
    const items = [...box.children];
    if (!items.length || reduce) return;
    // shuffled every round, images and films still taking turns, so it never mirrors the grid order
    const imgs = items.filter((o) => o.tagName !== 'VIDEO');
    const vids = items.filter((o) => o.tagName === 'VIDEO');
    const shuffle = (a) => {
      a = [...a];
      for (let k = a.length - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        [a[k], a[r]] = [a[r], a[k]];
      }
      return a;
    };
    const fixed = box.dataset.seq === 'fixed';
    // a film and the still of the same scene (data-pair) never sit close together,
    // including across the seam from one round to the next
    const pair = (o) => o && o.dataset.pair;
    const spread = (out, avoid, gap) =>
      out.every((o, k) => {
        if (!pair(o)) return true;
        for (let d = 1; d <= gap; d++) if (k - d >= 0 && pair(out[k - d]) === pair(o)) return false;
        return !(k < gap && avoid && (avoid === o || pair(avoid) === pair(o)));
      });
    const build = (avoid) => {
      if (fixed) return items;
      let best;
      for (let tries = 0; tries < 200; tries++) {
        const im = shuffle(imgs);
        const vd = shuffle(vids);
        const out = [];
        for (let k = 0; k < Math.max(im.length, vd.length); k++) {
          if (im[k]) out.push(im[k]);
          if (vd[k]) out.push(vd[k]);
        }
        if (spread(out, avoid, 2)) return out;
        if (!best && spread(out, avoid, 1)) best = out;
      }
      return best || items;
    };
    let order = fixed ? items : build(items.find((o) => o.classList.contains('is-on')));
    let i = 0;
    let z = 1;
    let current = items.find((o) => o.classList.contains('is-on')) || null;
    let timer;
    let running = false;
    const next = () => {
      setDir(false);
      if (i + 1 >= order.length) {
        order = build(current);
        show(0);
      } else show(i + 1);
    };
    const show = (k) => {
      clearTimeout(timer);
      const prev = current;
      i = k;
      const el = order[k];
      current = el;
      // the new item fades in on top; the old one stays fully visible underneath until it is covered,
      // so the mockup's baked-in post never shows through mid-fade
      el.style.zIndex = ++z;
      // swipe: the new post slides in from the right while the old one leaves to the left
      el.classList.remove('is-out');
      el.classList.add('is-on');
      if (prev && prev !== el) {
        prev.classList.remove('is-on');
        prev.classList.add('is-out');
        setTimeout(() => {
          if (prev !== current) prev.classList.remove('is-out');
          if (prev.tagName === 'VIDEO' && prev !== current) prev.pause();
        }, 700);
      }
      if (!running) return;
      if (el.tagName === 'VIDEO') {
        el.currentTime = 0;
        el.onended = next;
        el.play().catch(next);
        timer = setTimeout(next, 9000); // safety if a film stalls
      } else {
        timer = setTimeout(next, 3500);
      }
      // warm up the item after this one
      const after = order[k + 1];
      if (after && after.tagName === 'VIDEO' && after.preload === 'none') after.preload = 'auto';
    };
    // Swipe: drag the phone sideways (finger or mouse), or use the arrow keys, to change post
    const fig = box.closest('.ig-mock');
    const setDir = (back) => {
      if (box.classList.contains('is-back') === back) return;
      const idle = items.filter((o) => !o.classList.contains('is-on') && !o.classList.contains('is-out'));
      idle.forEach((o) => (o.style.transition = 'none'));
      box.classList.toggle('is-back', back);
      void box.offsetWidth;
      idle.forEach((o) => (o.style.transition = ''));
    };
    const go = (step) => {
      fig.classList.add('is-swiped');
      setDir(step < 0);
      const k = i + step;
      if (k >= order.length) {
        order = build(current);
        show(0);
      } else show(k < 0 ? order.length - 1 : k);
    };
    if (fig) {
      fig.tabIndex = 0;
      fig.setAttribute('aria-label', 'Instagram mockup. Swipe or use the arrow keys to change the post');
      let x0 = null;
      let y0 = 0;
      fig.addEventListener('pointerdown', (e) => {
        x0 = e.clientX;
        y0 = e.clientY;
      });
      const end = (e) => {
        if (x0 === null) return;
        const dx = e.clientX - x0;
        const dy = e.clientY - y0;
        x0 = null;
        if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) go(dx < 0 ? 1 : -1);
      };
      fig.addEventListener('pointerup', end);
      fig.addEventListener('pointercancel', () => (x0 = null));
      fig.addEventListener('dragstart', (e) => e.preventDefault());
      fig.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') (e.preventDefault(), go(1));
        if (e.key === 'ArrowLeft') (e.preventDefault(), go(-1));
      });
    }
    new IntersectionObserver(
      ([e]) => {
        running = e.isIntersecting;
        if (running) show(i);
        else {
          clearTimeout(timer);
          items.forEach((o) => o.tagName === 'VIDEO' && o.pause());
        }
      },
      { threshold: 0.25 }
    ).observe(box);
  });
})();

// Film posters load only when the film comes near the screen (lighter first load on phones)
(() => {
  const vids = document.querySelectorAll('video[data-poster]');
  const set = (v) => {
    v.poster = v.dataset.poster;
    v.removeAttribute('data-poster');
  };
  if (!('IntersectionObserver' in window)) return vids.forEach(set);
  const io = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (!e.isIntersecting) return;
        set(e.target);
        io.unobserve(e.target);
      }),
    { rootMargin: '600px 0px' },
  );
  vids.forEach((v) => io.observe(v.closest('.ig-post') || v));
})();
