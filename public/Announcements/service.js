/**
 * ============================================================
 * DAYSPRING SERAPHIC CHURCH — service.js
 * Mapped to actual HTML class names in the announcements page
 * ============================================================
 */

(function () {
  'use strict';

  /* ── Micro helpers ──────────────────────────────────────── */
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
  const on = (el, ev, fn, opt) => el && el.addEventListener(ev, fn, opt);


  /* ============================================================
     1. NAVBAR — scroll class + active link highlighting
     ============================================================ */
  function initNavbar() {
    const nav = $('.nav');
    if (!nav) return;

    // Scroll class
    const tick = () => {
      nav.classList.toggle('scrolled', window.scrollY > 40);
    };
    on(window, 'scroll', tick, { passive: true });
    tick();

    // Active link on scroll
    const sections = $$('section[id], main section[id], div[id]');
    const links    = $$('.nav__links a[href^="#"], .nav__mobile a[href^="#"]');

    if (!sections.length || !links.length) return;

    const highlight = () => {
      const midY = window.scrollY + window.innerHeight * 0.38;
      let current = '';
      sections.forEach(s => { if (s.offsetTop <= midY) current = s.id; });
      links.forEach(l => {
        l.classList.toggle('active', l.getAttribute('href') === `#${current}`);
      });
    };
    on(window, 'scroll', highlight, { passive: true });
  }


  /* ============================================================
     2. MOBILE MENU — .nav__hamburger / .nav__mobile
     ============================================================ */
  function initMobileMenu() {
    const toggle = $('.nav__hamburger');
    const menu   = $('.nav__mobile');
    if (!toggle || !menu) return;

    let open = false;

    const openMenu = () => {
      open = true;
      menu.classList.add('open');
      toggle.classList.add('open');
      toggle.setAttribute('aria-expanded', 'true');
      document.body.style.overflow = 'hidden';
    };

    const closeMenu = () => {
      open = false;
      menu.classList.remove('open');
      toggle.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
    };

    on(toggle, 'click', () => (open ? closeMenu() : openMenu()));

    // Close on link click
    $$('a', menu).forEach(a => on(a, 'click', closeMenu));

    // Close on backdrop tap
    on(menu, 'click', e => { if (e.target === menu) closeMenu(); });

    // Escape key
    on(document, 'keydown', e => { if (e.key === 'Escape' && open) closeMenu(); });
  }


  /* ============================================================
     3. SMOOTH SCROLL — respects nav height
     ============================================================ */
  function initSmoothScroll() {
    $$('a[href^="#"], button[data-scroll-to]').forEach(el => {
      on(el, 'click', e => {
        const href = el.getAttribute('href') || el.dataset.scrollTo;
        if (!href || href === '#') return;

        const target = $(href);
        if (!target) return;

        e.preventDefault();
        const navH = ($('.nav') || { offsetHeight: 70 }).offsetHeight;
        window.scrollTo({
          top: target.getBoundingClientRect().top + window.scrollY - navH - 12,
          behavior: 'smooth'
        });
      });
    });
  }


  /* ============================================================
     4. SCROLL REVEAL — .reveal elements in HTML
     ============================================================ */
  function initScrollReveal() {
    const items = $$('.reveal');
    if (!items.length) return;

    // Apply stagger delay from data-delay attribute
    items.forEach(el => {
      const delay = el.dataset.delay;
      if (delay) el.style.transitionDelay = `${parseInt(delay)}ms`;
    });

    const obs = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          obs.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.10,
      rootMargin: '0px 0px -36px 0px'
    });

    items.forEach(el => obs.observe(el));
  }


  /* ============================================================
     5. CARD STAGGER — children of .grid-2 and .grid-3
     ============================================================ */
  function initCardStagger() {
    $$('.grid-2, .grid-3').forEach(grid => {
      $$(':scope > *', grid).forEach((card, i) => {
        if (!card.classList.contains('reveal')) {
          card.classList.add('reveal');
          card.style.transitionDelay = `${i * 90}ms`;
        }
      });
    });
  }


  /* ============================================================
     6. BUTTON RIPPLE EFFECT
     ============================================================ */
  function initRipple() {
    $$('.btn, .location-btn, .social-btn').forEach(btn => {
      on(btn, 'click', e => {
        const rect = btn.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height) * 2;
        const x    = e.clientX - rect.left - size / 2;
        const y    = e.clientY - rect.top  - size / 2;

        const ripple = document.createElement('span');
        ripple.classList.add('ripple');
        Object.assign(ripple.style, {
          width:  size + 'px',
          height: size + 'px',
          left:   x    + 'px',
          top:    y    + 'px',
          position: 'absolute',
          borderRadius: '50%',
          background: 'rgba(255,255,255,0.22)',
          transform: 'scale(0)',
          animation: 'rippleOut 0.65s linear',
          pointerEvents: 'none'
        });

        // Ensure position relative on parent
        const pos = getComputedStyle(btn).position;
        if (pos === 'static') btn.style.position = 'relative';
        btn.style.overflow = 'hidden';

        btn.appendChild(ripple);
        setTimeout(() => ripple.remove(), 700);
      });
    });

    // Inject @keyframes once
    if (!$('#ripple-kf')) {
      const s = document.createElement('style');
      s.id = 'ripple-kf';
      s.textContent = `@keyframes rippleOut { to { transform: scale(4); opacity: 0; } }`;
      document.head.appendChild(s);
    }
  }


  /* ============================================================
     7. HERO PARALLAX — subtle scroll depth on hero__bg-orbs
     ============================================================ */
  function initHeroParallax() {
    const hero   = $('.hero');
    const orbs   = $$('.hero__bg-orb');
    const content = $('.hero__content');
    if (!hero || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let ticking = false;

    on(window, 'scroll', () => {
      if (ticking) return;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        // Orbs drift at different rates
        orbs.forEach((orb, i) => {
          const speed = 0.12 + i * 0.07;
          orb.style.transform = `translateY(${y * speed}px)`;
        });
        // Hero content fades and lifts
        if (content) {
          const progress = Math.min(y / hero.offsetHeight, 1);
          content.style.opacity   = Math.max(1 - progress * 1.5, 0);
          content.style.transform = `translateY(${y * 0.22}px)`;
        }
        ticking = false;
      });
      ticking = true;
    }, { passive: true });
  }


  /* ============================================================
     8. CARD 3D HOVER (desktop only)
     ============================================================ */
  function initCardTilt() {
    if (window.matchMedia('(hover: none)').matches) return;

    $$('.card, .event-hero, .location-card').forEach(card => {
      on(card, 'mousemove', e => {
        const rect  = card.getBoundingClientRect();
        const x     = e.clientX - rect.left;
        const y     = e.clientY - rect.top;
        const tiltX = ((y / rect.height) - 0.5) * 7;
        const tiltY = ((x / rect.width)  - 0.5) * -7;
        card.style.transform =
          `translateY(-8px) scale(1.012) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`;
      });

      on(card, 'mouseleave', () => {
        card.style.transform = '';
      });
    });
  }


  /* ============================================================
     9. COPYRIGHT YEAR — already handled inline in HTML,
        but patch the #year span as a safety net
     ============================================================ */
  function setCopyrightYear() {
    const el = $('#year');
    if (el && !el.textContent.trim()) {
      el.textContent = new Date().getFullYear();
    }
  }


  /* ============================================================
     10. HERO SCROLL INDICATOR — link to #announcements
     ============================================================ */
  function initHeroScroll() {
    const scrollEl = $('.hero__scroll');
    if (!scrollEl) return;

    on(scrollEl, 'click', e => {
      e.preventDefault();
      const target = $('#announcements');
      if (!target) return;
      const navH = ($('.nav') || { offsetHeight: 70 }).offsetHeight;
      window.scrollTo({
        top: target.getBoundingClientRect().top + window.scrollY - navH - 12,
        behavior: 'smooth'
      });
    });

    scrollEl.style.cursor = 'pointer';
  }


  /* ============================================================
     11. LOCATION BUTTONS — open Google Maps
     ============================================================ */
  function initLocationButtons() {
    const locations = {
      'Laibuga House, Ilesha Garage': 'Laibuga+House+Ilesha+Garage+Nigeria',
      'Oke Aro Branch':               'Oke+Aro+Nigeria'
    };

    $$('.location-btn').forEach(btn => {
      on(btn, 'click', () => {
        const label = btn.textContent.trim();
        const query = locations[label];
        if (query) {
          window.open(`https://maps.google.com/?q=${query}`, '_blank', 'noopener');
        }
      });
    });
  }


  /* ============================================================
     12. SOCIAL BTN HOVER GLOW (dynamic color-matched shadow)
     ============================================================ */
  function initSocialGlow() {
    if (window.matchMedia('(hover: none)').matches) return;

    $$('.social-btn').forEach(btn => {
      const icon  = $('.social-btn__icon', btn);
      if (!icon) return;

      // Extract the first colour from the background gradient
      const bg    = icon.style.background || '';
      const match = bg.match(/#([0-9a-f]{6})/i);
      if (!match) return;

      const hex   = match[1];
      const r     = parseInt(hex.slice(0,2), 16);
      const g     = parseInt(hex.slice(2,4), 16);
      const b     = parseInt(hex.slice(4,6), 16);
      const glow  = `0 8px 36px rgba(${r},${g},${b},0.40)`;

      on(btn, 'mouseenter', () => { btn.style.boxShadow = glow; });
      on(btn, 'mouseleave', () => { btn.style.boxShadow = ''; });
    });
  }


  /* ============================================================
     13. SECTION AMBIENT ORBS (inject into .mb-group parents)
     ============================================================ */
  function injectSectionOrbs() {
    const section = $('.section--alt');
    if (!section) return;

    // Already handled via CSS ::before — this adds a dynamic top-center orb
    const orb = document.createElement('div');
    Object.assign(orb.style, {
      position:     'absolute',
      top:          '0',
      left:         '50%',
      transform:    'translateX(-50%)',
      width:        '700px',
      height:       '320px',
      background:   'radial-gradient(ellipse, rgba(255,200,0,0.055) 0%, transparent 70%)',
      pointerEvents:'none',
      zIndex:       0,
      pointerEvents:'none'
    });
    section.prepend(orb);
  }


  /* ============================================================
     14. ANIMATE GROUP HEADINGS gold underline on scroll
     ============================================================ */
  function initGroupHeadingReveal() {
    const headings = $$('.group-heading');
    const obs = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.style.opacity   = '1';
          entry.target.style.transform = 'none';
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.2 });

    headings.forEach(h => {
      h.style.opacity   = '0';
      h.style.transform = 'translateX(-24px)';
      h.style.transition = 'opacity 0.6s ease, transform 0.6s cubic-bezier(0.25,0.8,0.25,1)';
      obs.observe(h);
    });
  }


  /* ============================================================
     15. SCHEDULE ROW ENTRANCE (stagger within cards)
     ============================================================ */
  function initScheduleReveal() {
    $$('.card').forEach(card => {
      const rows = $$('.schedule-row', card);
      rows.forEach((row, i) => {
        row.style.opacity   = '0';
        row.style.transform = 'translateY(10px)';
        row.style.transition = `opacity 0.45s ease ${200 + i * 80}ms, transform 0.45s ease ${200 + i * 80}ms`;
      });

      const obs = new IntersectionObserver(entries => {
        if (entries[0].isIntersecting) {
          rows.forEach(row => {
            row.style.opacity   = '1';
            row.style.transform = 'none';
          });
          obs.unobserve(card);
        }
      }, { threshold: 0.3 });

      obs.observe(card);
    });
  }


  /* ============================================================
     INIT — DOMContentLoaded guard
     ============================================================ */
  function init() {
    initNavbar();
    initMobileMenu();
    initSmoothScroll();
    initCardStagger();     // must run BEFORE initScrollReveal
    initScrollReveal();
    initRipple();
    initHeroParallax();
    initHeroScroll();
    initCardTilt();
    initSocialGlow();
    injectSectionOrbs();
    initGroupHeadingReveal();
    initScheduleReveal();
    initLocationButtons();
    setCopyrightYear();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();