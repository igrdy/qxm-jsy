/* ============================================================
   晓逸·随风 — Main Script
   ------------------------------------------------------------
   动效取自 apple-design：
   1. 反馈落在 pointerdown 上，不等 click（按压缩放由 CSS :active 给）
   2. 进场与显影都由弹簧驱动，没有固定时长，随时可打断
   3. 资料卡从被点的那一行「长」出来：transform-origin 跟着来源走
   4. 手机端资料卡可以拖，松手按松手速度决定关掉还是回弹，
      拖动过程 1:1 跟手，越过顶部时给阻尼
   5. 首屏随滚动轻轻上移退场，是页面的开场收束
   ============================================================ */
(function () {
  'use strict';

  var root = document.documentElement;
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var mobileQuery = window.matchMedia('(max-width: 560px)');

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function safeSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  /* ============================================================
     弹簧
     ------------------------------------------------------------
     Apple 的参数是阻尼比与响应：
       ω = 2π / 响应，k = ω²，c = 2 · 阻尼比 · ω
     积分时把每一帧切成 1/240s 的小步，帧率抖动也不会炸。
     ============================================================ */
  function spring(opts) {
    var value = opts.value || 0;
    var target = opts.target == null ? value : opts.target;
    var velocity = opts.velocity || 0;
    var damping = opts.damping == null ? 1 : opts.damping;
    var response = opts.response == null ? 0.4 : opts.response;
    var precision = opts.precision == null ? 0.001 : opts.precision;
    var onUpdate = opts.onUpdate;
    var onRest = opts.onRest;

    var omega = (2 * Math.PI) / response;
    var stiffness = omega * omega;
    var drag = 2 * damping * omega;

    var raf = 0;
    var last = 0;
    var running = false;

    function emit() {
      if (onUpdate) onUpdate(value, velocity);
    }

    function step(now) {
      if (!last) last = now;
      var dt = (now - last) / 1000;
      last = now;
      if (dt > 1 / 30) dt = 1 / 30;

      var slice = 1 / 240;
      var elapsed = 0;

      while (elapsed < dt) {
        var h = Math.min(slice, dt - elapsed);
        var accel = -stiffness * (value - target) - drag * velocity;
        velocity += accel * h;
        value += velocity * h;
        elapsed += h;
      }

      if (Math.abs(value - target) < precision && Math.abs(velocity) < precision * 20) {
        value = target;
        velocity = 0;
        emit();
        running = false;
        raf = 0;
        last = 0;
        if (onRest) onRest();
        return;
      }

      emit();
      raf = window.requestAnimationFrame(step);
    }

    var api = {
      start: function () {
        if (!running) {
          running = true;
          last = 0;
          raf = window.requestAnimationFrame(step);
        }
        return api;
      },
      to: function (next, nextVelocity) {
        target = next;
        if (nextVelocity != null) velocity = nextVelocity;
        api.start();
        return api;
      },
      set: function (next) {
        value = next;
        emit();
        return api;
      },
      stop: function () {
        running = false;
        if (raf) window.cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
        return api;
      },
      value: function () { return value; },
      velocity: function () { return velocity; },
      running: function () { return running; }
    };

    return api;
  }

  /* 进场：位移 + 一点点缩放，结束把内联样式还回去。
     文本块不缩放（缩放会让字在动画中发虚），所以留了开关。 */
  function enter(el, delay, distance, withScale) {
    if (reducedMotion.matches) return;

    var scale = withScale !== false;

    el.style.opacity = '0';
    el.style.transform = scale
      ? 'translateY(' + distance + 'px) scale(.985)'
      : 'translateY(' + distance + 'px)';
    el.style.willChange = 'opacity, transform';

    window.setTimeout(function () {
      spring({
        value: 0,
        target: 1,
        damping: 0.92,
        response: 0.5,
        precision: 0.002,
        onUpdate: function (p) {
          var v = clamp(p, 0, 1);
          var y = (1 - v) * distance;
          el.style.opacity = String(v);
          el.style.transform = scale
            ? 'translateY(' + y.toFixed(2) + 'px) scale(' + (0.985 + v * 0.015).toFixed(4) + ')'
            : 'translateY(' + y.toFixed(2) + 'px)';
        },
        onRest: function () {
          el.style.opacity = '';
          el.style.transform = '';
          el.style.willChange = '';
        }
      }).start();
    }, delay);
  }

  /* ============================================================
     主题：默认白（中性 + 蓝），手动切成黑
     ------------------------------------------------------------
     深色的判定写在 <head> 的内联脚本里，这里只负责切换与记忆。
     ============================================================ */
  var themeToggle = document.getElementById('themeToggle');

  function isDark() {
    return root.classList.contains('dark');
  }

  function syncThemeLabel() {
    if (!themeToggle) return;
    themeToggle.textContent = isDark() ? '浅色' : '深色';
  }

  syncThemeLabel();

  if (themeToggle) {
    themeToggle.addEventListener('click', function () {
      root.classList.toggle('dark');
      safeSet('letsgal-theme', isDark() ? 'dark' : 'light');
      syncThemeLabel();
    });
  }

  /* ============================================================
     导航
     ============================================================ */
  var nav = document.getElementById('navbar');
  var navLinks = document.getElementById('navLinks');
  var toggle = document.getElementById('hamburger');
  var toTop = document.getElementById('toTop');

  var links = navLinks ? navLinks.querySelectorAll('a[href^="#"]') : [];
  var sections = document.querySelectorAll('section[id]');

  function closeMenu() {
    if (!navLinks || !toggle) return;
    navLinks.classList.remove('open');
    toggle.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
  }

  if (toggle && navLinks) {
    toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = navLinks.classList.toggle('open');
      toggle.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    navLinks.addEventListener('click', function (e) {
      if (e.target.closest('a')) closeMenu();
    });

    document.addEventListener('click', function (e) {
      if (nav && !nav.contains(e.target)) closeMenu();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMenu();
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth > 960) closeMenu();
    });
  }

  /* ============================================================
     滚动：顶栏材质、当前区块、回到顶部、首屏退场
     ============================================================ */
  var hero = document.getElementById('top');
  var heroCopy = document.querySelector('.hero-copy');
  var ticking = false;

  function onScroll() {
    var y = window.scrollY;

    if (nav) nav.classList.toggle('scrolled', y > 4);
    if (toTop) toTop.classList.toggle('show', y > 600);

    /* 首屏随滚动上移并变淡：页面「开场」，不是永久的装饰 */
    if (hero && heroCopy && !reducedMotion.matches) {
      var h = hero.offsetHeight || 1;

      if (y < h) {
        var p = Math.min(y / (h * 0.85), 1);
        heroCopy.style.transform = 'translate3d(0, ' + (-p * 56).toFixed(2) + 'px, 0)';
        heroCopy.style.opacity = String(1 - p * 0.75);
      } else {
        heroCopy.style.transform = 'translate3d(0, -56px, 0)';
        heroCopy.style.opacity = '0';
      }
    }

    var current = sections.length ? sections[0].id : '';
    sections.forEach(function (section) {
      if (y + 100 >= section.offsetTop) current = section.id;
    });

    links.forEach(function (link) {
      link.classList.toggle('active', link.getAttribute('href') === '#' + current);
    });

    ticking = false;
  }

  window.addEventListener('scroll', function () {
    if (!ticking) {
      window.requestAnimationFrame(onScroll);
      ticking = true;
    }
  }, { passive: true });

  onScroll();

  if (toTop) {
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    });
  }

  /* ============================================================
     首屏进场：一次，短，错开
     ============================================================ */
  var heroItems = document.querySelectorAll('.hero-copy > *');

  heroItems.forEach(function (el, i) {
    enter(el, 60 + i * 70, 20, true);
  });

  /* ============================================================
     滚动显影
     ------------------------------------------------------------
     只做「进入视口时出现一次」，离开不重播。
     先藏住再观察：脚本没跑时页面上什么都不缺。
     ============================================================ */
  var REVEAL = [
    '.about .eyebrow',
    '.statement',
    '.prose > p',
    '.questions',
    '.head > *',
    '.person',
    '.team-note',
    '.clause',
    '.specs > div',
    '.specs-note',
    '.misc-row',
    '.doc-head > *',
    '.letter > *',
    '.gallery-empty'
  ].join(',');

  var revealEls = document.querySelectorAll(REVEAL);

  if (revealEls.length && 'IntersectionObserver' in window && !reducedMotion.matches) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;

        var el = entry.target;
        var parent = el.parentElement;
        var idx = parent ? Array.prototype.indexOf.call(parent.children, el) : 0;

        enter(el, Math.min(idx, 5) * 60, 16, false);
        io.unobserve(el);
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -6% 0px' });

    revealEls.forEach(function (el) {
      el.style.opacity = '0';
      io.observe(el);
    });
  }

  /* ============================================================
     成员资料卡
     ------------------------------------------------------------
     桌面：从被点的那一行缩放展开（transform-origin 指向来源）
     手机：底部抽屉，拖得动，松手按速度决定去留
     ============================================================ */
  var sheet = document.getElementById('memberSheet');
  var people = document.querySelectorAll('.person[data-name]');

  if (sheet && people.length) {
    var panel = document.getElementById('sheetPanel');
    var scrim = sheet.querySelector('.sheet-scrim');
    var avatarBox = document.getElementById('sheetAvatar');
    var nameEl = document.getElementById('sheetName');
    var roleEl = document.getElementById('sheetRole');
    var bioEl = document.getElementById('sheetBio');
    var uidEl = document.getElementById('sheetUid');
    var linkEl = document.getElementById('sheetLink');
    var closeBtn = document.getElementById('sheetClose');

    var lastFocus = null;
    var openState = false;
    var anim = null;
    var animMode = '';
    var pendingHide = false;
    var sheetH = 0;
    var lastY = 0;
    var drag = null;

    function paintDesktop(p) {
      var v = clamp(p, 0, 1);
      panel.style.opacity = String(Math.min(1, v * 1.25));
      panel.style.transform = 'scale(' + (0.94 + 0.06 * v).toFixed(4) + ')';
      scrim.style.opacity = String(v);
    }

    function paintMobile(y) {
      lastY = y;
      panel.style.transform = 'translateY(' + y.toFixed(2) + 'px)';
      scrim.style.opacity = String(sheetH ? clamp(1 - y / sheetH, 0, 1) : 0);
    }

    function sheetRest() {
      if (pendingHide) {
        pendingHide = false;
        finishClose();
      }
    }

    function springFor(mode) {
      if (anim && animMode === mode) return anim;
      if (anim) anim.stop();

      animMode = mode;

      if (mode === 'mobile') {
        anim = spring({
          value: sheetH,
          target: sheetH,
          damping: 0.82,
          response: 0.34,
          precision: 0.5,
          onUpdate: paintMobile,
          onRest: sheetRest
        });
      } else {
        anim = spring({
          value: 0,
          target: 1,
          damping: 0.9,
          response: 0.4,
          precision: 0.002,
          onUpdate: paintDesktop,
          onRest: sheetRest
        });
      }

      return anim;
    }

    function resetPanel() {
      panel.style.transform = '';
      panel.style.transformOrigin = '';
      panel.style.opacity = '';
      panel.style.willChange = '';
      scrim.style.opacity = '';
    }

    function finishClose() {
      sheet.hidden = true;
      sheet.classList.remove('open');
      document.body.classList.remove('sheet-open');
      resetPanel();
      drag = null;
      openState = false;
    }

    function openDesktop(person) {
      sheet.classList.add('open');

      var ongoing = anim && animMode === 'desktop' && anim.running();

      if (!ongoing) {
        panel.style.transform = 'none';
        panel.style.opacity = '0';
        scrim.style.opacity = '0';
      }

      /* 先量未缩放的面板，再把原点挪到被点的那一行中心 */
      var pr = panel.getBoundingClientRect();
      var rr = person.getBoundingClientRect();
      var ox = clamp(rr.left + rr.width / 2 - pr.left, 0, pr.width);
      var oy = clamp(rr.top + rr.height / 2 - pr.top, 0, pr.height);

      panel.style.transformOrigin = ox.toFixed(1) + 'px ' + oy.toFixed(1) + 'px';
      panel.style.willChange = 'transform, opacity';

      if (!ongoing) {
        panel.style.transform = 'scale(.94)';
        panel.style.opacity = '0';
        scrim.style.opacity = '0';
      }

      springFor('desktop').to(1);
    }

    function openMobile() {
      sheet.classList.add('open');

      sheetH = Math.round(panel.getBoundingClientRect().height) ||
        Math.round(window.innerHeight * 0.6);

      panel.style.opacity = '1';
      panel.style.willChange = 'transform';

      var s = springFor('mobile');
      s.set(sheetH);
      s.to(0);
    }

    function openSheet(person) {
      var name = person.getAttribute('data-name') || '';
      var avatar = person.getAttribute('data-avatar');

      avatarBox.textContent = '';
      avatarBox.classList.remove('person-avatar--text');

      if (avatar) {
        var pic = document.createElement('img');
        pic.src = avatar;
        pic.alt = '';
        pic.className = 'person-avatar';
        pic.style.width = '100%';
        pic.style.height = '100%';
        pic.style.border = '0';
        pic.style.borderRadius = 'inherit';
        avatarBox.appendChild(pic);
      } else {
        avatarBox.textContent = name.charAt(0);
        avatarBox.classList.add('person-avatar--text');
      }

      nameEl.textContent = name;
      roleEl.textContent = person.getAttribute('data-role') || '';
      bioEl.textContent = person.getAttribute('data-bio') || '';
      uidEl.textContent = 'UID ' + person.getAttribute('data-uid');
      linkEl.href = person.getAttribute('href');

      lastFocus = document.activeElement;
      pendingHide = false;
      sheet.hidden = false;
      document.body.classList.add('sheet-open');

      if (reducedMotion.matches) {
        if (anim) anim.stop();
        sheet.classList.add('open');
        panel.style.opacity = '1';
        panel.style.transform = 'none';
        scrim.style.opacity = '1';
        openState = true;
        panel.focus({ preventScroll: true });
        return;
      }

      if (mobileQuery.matches) {
        openMobile();
      } else {
        openDesktop(person);
      }

      openState = true;
      panel.focus({ preventScroll: true });
    }

    function closeSheet() {
      if (!openState) return;

      openState = false;
      document.body.classList.remove('sheet-open');
      drag = null;

      if (lastFocus && lastFocus.focus) {
        lastFocus.focus({ preventScroll: true });
      }

      if (reducedMotion.matches) {
        if (anim) anim.stop();
        finishClose();
        return;
      }

      pendingHide = true;

      if (animMode === 'mobile') {
        springFor('mobile').to(sheetH, 0);
      } else {
        springFor('desktop').to(0);
      }
    }

    /* ---------- 手机端拖动 ---------- */
    function rubberband(overshoot, dimension, constant) {
      constant = constant || 0.55;
      return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
    }

    /* Apple 的动量投影：松手后还会滑多远 */
    function project(v) {
      var decay = 0.998;
      return (v / 1000) * decay / (1 - decay);
    }

    panel.addEventListener('pointerdown', function (e) {
      if (!mobileQuery.matches || !openState) return;
      if (e.target.closest('a, button')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      drag = {
        id: e.pointerId,
        startY: e.clientY,
        baseY: lastY,
        lastY: e.clientY,
        lastT: performance.now(),
        vy: 0
      };

      if (anim) anim.stop();
      try { panel.setPointerCapture(e.pointerId); } catch (err) {}
    });

    panel.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;

      var next = drag.baseY + (e.clientY - drag.startY);

      /* 往上拖不出界：越界越沉 */
      if (next < 0) next = -rubberband(-next, sheetH * 0.7);

      paintMobile(next);

      var now = performance.now();
      var dt = Math.max(now - drag.lastT, 1);
      drag.vy = ((e.clientY - drag.lastY) / dt) * 1000;
      drag.lastY = e.clientY;
      drag.lastT = now;
    });

    function endDrag(e) {
      if (!drag || e.pointerId !== drag.id) return;

      var y = lastY;
      var vy = drag.vy;
      drag = null;

      try {
        if (panel.hasPointerCapture(e.pointerId)) panel.releasePointerCapture(e.pointerId);
      } catch (err) {}

      var projected = y + project(vy);

      /* 三种情况才关：甩得够快、拖得够远，或者中等速度但投影会走掉大半 */
      var shouldClose = vy > 700 ||
        y > sheetH * 0.4 ||
        (vy > 250 && projected > sheetH * 0.6);

      if (shouldClose) {
        pendingHide = true;
        springFor('mobile').to(sheetH, vy);
      } else {
        springFor('mobile').to(0, vy);
      }
    }

    panel.addEventListener('pointerup', endDrag);
    panel.addEventListener('pointercancel', endDrag);

    /* ---------- 打开 / 关闭的入口 ---------- */
    people.forEach(function (person) {
      person.addEventListener('click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        openSheet(person);
      });
    });

    sheet.addEventListener('click', function (e) {
      if (e.target.hasAttribute('data-close')) closeSheet();
    });

    if (closeBtn) closeBtn.addEventListener('click', closeSheet);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeSheet();
      if (e.key !== 'Tab' || sheet.hidden) return;

      var focusable = sheet.querySelectorAll('a[href], button');
      if (!focusable.length) return;

      var first = focusable[0];
      var last = focusable[focusable.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });

    /* 断点变化时别留下一个缩放过一半的面板 */
    window.addEventListener('resize', function () {
      if (openState && anim) {
        var mode = mobileQuery.matches ? 'mobile' : 'desktop';
        if (mode !== animMode) {
          anim.stop();
          finishClose();
          document.body.classList.remove('sheet-open');
        }
      }
    });
  }

  /* ============================================================
     杂项图片墙：按 images/misc/manifest.js 生成，有几张图就几格
     ============================================================ */
  var gallery = document.getElementById('miscGallery');
  var miscItems = window.MISC_ITEMS || [];

  if (gallery) {
    if (!miscItems.length) {
      var empty = document.createElement('p');
      empty.className = 'gallery-empty';
      empty.textContent = '还没有图片。';
      gallery.appendChild(empty);
    } else {
      var assetBase = document.body.getAttribute('data-assets') || 'images/';

      miscItems.forEach(function (item, i) {
        var fig = document.createElement('figure');
        fig.className = 'shot';

        var cap = document.createElement('figcaption');
        cap.className = 'shot-name mono';
        cap.textContent = item.title || item.file;

        var box = document.createElement('div');
        box.className = 'media';

        var pic = document.createElement('img');
        pic.src = assetBase + 'misc/' + item.file;
        pic.alt = item.title || item.file;
        pic.loading = 'lazy';
        pic.decoding = 'async';

        /* 图小的时候看不清表格，点开看原图 */
        var link = document.createElement('a');
        link.href = assetBase + 'misc/' + item.file;
        link.target = '_blank';
        link.rel = 'noopener';
        link.appendChild(pic);

        box.appendChild(link);
        fig.appendChild(cap);
        fig.appendChild(box);
        gallery.appendChild(fig);

        /* 卡片刚插入时高度还是 0，不能等观察器，直接错峰淡入 */
        enter(fig, 80 + Math.min(i, 6) * 60, 16, false);
      });
    }
  }
})();
