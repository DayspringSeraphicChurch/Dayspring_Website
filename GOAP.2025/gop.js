/**
 * ============================================================
 * DAYSPRING SERAPHIC CHURCH — GOP.js
 * God of All Possibilities Convention 2025
 * Mapped precisely to GOP.html class/id names
 * ============================================================
 */

(function () {
  'use strict';

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
  const on = (el, ev, fn, opt) => el && el.addEventListener(ev, fn, opt);


  /* ============================================================
     1. HERO ORBS — inject floating blurred blobs into .hero-banner
     ============================================================ */
  function injectHeroOrbs() {
    const hero = $('.hero-banner');
    if (!hero) return;

    const orbs = [
      { w: 500, h: 500, x: '-6%',  y: '-8%',  color: 'rgba(0,65,180,0.28)',  dur: '14s', delay: '0s'   },
      { w: 360, h: 360, x: '72%',  y: '8%',   color: 'rgba(90,5,115,0.28)',  dur: '11s', delay: '2.5s' },
      { w: 260, h: 260, x: '52%',  y: '62%',  color: 'rgba(255,185,0,0.13)', dur: '17s', delay: '5s'   },
      { w: 180, h: 180, x: '15%',  y: '72%',  color: 'rgba(0,40,140,0.18)',  dur: '13s', delay: '1s'   },
    ];

    orbs.forEach(o => {
      const orb = document.createElement('div');
      orb.className = 'hero-orb';
      Object.assign(orb.style, {
        width:     o.w + 'px',
        height:    o.h + 'px',
        left:      o.x,
        top:       o.y,
        background:`radial-gradient(circle, ${o.color} 0%, transparent 70%)`,
        animation: `gopOrbFloat ${o.dur} ease-in-out ${o.delay} infinite alternate`,
      });
      hero.prepend(orb);
    });

    // Concentric rings
    [600, 920, 1260].forEach((size, i) => {
      const ring = document.createElement('div');
      ring.className = 'hero-ring';
      Object.assign(ring.style, {
        width:  size + 'px',
        height: size + 'px',
        animationDelay: (i * 2.5) + 's',
      });
      hero.prepend(ring);
    });

    // Inject keyframes once
    if (!$('#gop-orb-kf')) {
      const s = document.createElement('style');
      s.id = 'gop-orb-kf';
      s.textContent = `
        @keyframes gopOrbFloat {
          0%   { transform: translate(0px, 0px) scale(1); }
          33%  { transform: translate(28px, -20px) scale(1.08); }
          66%  { transform: translate(-14px, 26px) scale(0.94); }
          100% { transform: translate(10px, -10px) scale(1.04); }
        }
      `;
      document.head.appendChild(s);
    }
  }


  /* ============================================================
     2. HERO TITLE — wrap "Possibilities" in gold span
     ============================================================ */
  function styleHeroTitle() {
    const h1 = $('.hero-banner h1');
    if (!h1) return;

    h1.innerHTML = h1.innerHTML.replace(
      /(Possibilities)/gi,
      '<span class="gold-word">$1</span>'
    );
  }


  /* ============================================================
     3. HERO DIVIDER + SCROLL INDICATOR inject
     ============================================================ */
  function injectHeroExtras() {
    const hero = $('.hero-banner');
    if (!hero) return;

    // Divider between h2 and p
    const h2 = $('h2', hero);
    if (h2 && !$('.hero-divider', hero)) {
      const div = document.createElement('div');
      div.className = 'hero-divider';
      h2.insertAdjacentElement('afterend', div);
    }

    // Scroll indicator pointing to first section after hero
    if (!$('.hero-scroll')) {
      const next = hero.nextElementSibling;
      const indicator = document.createElement('div');
      indicator.className = 'hero-scroll';
      indicator.setAttribute('aria-hidden', 'true');
      indicator.innerHTML = `<span>Scroll to explore</span><div class="hero-scroll-line"></div>`;
      hero.appendChild(indicator);

      on(indicator, 'click', () => {
        if (next) next.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }


  /* ============================================================
     4. HERO PARALLAX
     ============================================================ */
  function initHeroParallax() {
    const hero    = $('.hero-banner');
    const content = $$('.hero-banner h1, .hero-banner h2, .hero-banner p');
    if (!hero) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let ticking = false;
    on(window, 'scroll', () => {
      if (ticking) return;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        // Orbs parallax
        $$('.hero-orb').forEach((orb, i) => {
          const speed = 0.10 + i * 0.06;
          orb.style.transform = `translateY(${y * speed}px)`;
        });
        // Content fade + lift
        const progress = Math.min(y / hero.offsetHeight, 1);
        const opacity  = Math.max(1 - progress * 1.5, 0);
        const shift    = y * 0.20;
        content.forEach(el => {
          el.style.opacity   = opacity;
          el.style.transform = `translateY(${shift}px)`;
        });
        ticking = false;
      });
      ticking = true;
    }, { passive: true });
  }


  /* ============================================================
     5. PROGRAM ITEMS — inject numbered accent + icon accent
     ============================================================ */
  function stylePrograms() {
    const gradients = [
      'linear-gradient(135deg,#3b82f6,#6366f1)',
      'linear-gradient(135deg,#ef4444,#ec4899)',
      'linear-gradient(135deg,#10b981,#0d9488)',
      'linear-gradient(135deg,#f97316,#dc2626)',
      'linear-gradient(135deg,#8b5cf6,#4f46e5)',
    ];

    $$('.program-item').forEach((item, i) => {
      // Data attribute for CSS counter
      item.setAttribute('data-num', String(i + 1).padStart(2, '0'));

      // Icon accent
      if (!$('.program-icon-accent', item)) {
        const accent = document.createElement('div');
        accent.className = 'program-icon-accent';
        accent.style.background = gradients[i % gradients.length];
        item.prepend(accent);
      }
    });
  }


  /* ============================================================
     6. EVENT DETAILS — inject icon accents
     ============================================================ */
  function styleDetails() {
    const configs = [
      { grad: 'linear-gradient(135deg,#f59e0b,#ea580c)', label: '30' },
      { grad: 'linear-gradient(135deg,#3b82f6,#06b6d4)', label: '🕐' },
      { grad: 'linear-gradient(135deg,#6366f1,#8b5cf6)', label: '◉' },
    ];

    $$('.detail-item').forEach((item, i) => {
      if (!$('.detail-icon-accent', item)) {
        const accent = document.createElement('div');
        accent.className = 'detail-icon-accent';
        accent.style.background = configs[i % configs.length].grad;
        item.prepend(accent);
      }
    });
  }


  /* ============================================================
     7. SPECIAL SESSIONS — inject icon accents
     ============================================================ */
  function styleSessions() {
    const gradients = [
      'linear-gradient(135deg,#f59e0b,#ea580c)',
      'linear-gradient(135deg,#10b981,#059669)',
      'linear-gradient(135deg,#3b82f6,#6366f1)',
      'linear-gradient(135deg,#ef4444,#ec4899)',
    ];

    $$('.session-content').forEach((content, i) => {
      if (!$('.session-icon-accent', content)) {
        const accent = document.createElement('div');
        accent.className = 'session-icon-accent';
        accent.style.background = gradients[i % gradients.length];
        // Insert before h3
        const h3 = $('h3', content);
        if (h3) content.insertBefore(accent, h3);
        else content.prepend(accent);
      }
    });
  }


  /* ============================================================
     8. SCROLL REVEAL — IntersectionObserver on all reveal targets
     ============================================================ */
  function initScrollReveal() {
    // Targets: program-item, detail-item, minister-item, session-item + any .reveal-up
    const selectors = [
      '.program-item',
      '.detail-item',
      '.minister-item',
      '.session-item',
      '.reveal-up',
      '.about-container',
    ];

    const items = $$(selectors.join(', '));
    if (!items.length) return;

    const obs = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.10, rootMargin: '0px 0px -32px 0px' });

    items.forEach((el, i) => {
      // Base reveal style if not already set
      if (!el.classList.contains('reveal-up')) {
        el.style.transition =
          `opacity 0.82s cubic-bezier(0.25,0.8,0.25,1) ${i * 0.08}s,
           transform 0.82s cubic-bezier(0.25,0.8,0.25,1) ${i * 0.08}s`;
      }
      obs.observe(el);
    });

    // Section headings
    const headings = $$(
      '.about-convention h2, .program-highlights h2, .event-details h2, ' +
      '.guest-ministers h2, .special-sessions h2, .countdown-section h2, ' +
      '.attendance-section h2, .cta-container h2, .cta-container p'
    );

    const headObs = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          headObs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });

    headings.forEach(h => {
      h.classList.add('reveal-up');
      headObs.observe(h);
    });
  }


  /* ============================================================
     9. BUTTON RIPPLE
     ============================================================ */
  function initRipple() {
    $$('.btn, .cta-button, .modal-content button[type="submit"]').forEach(btn => {
      on(btn, 'click', e => {
        const rect = btn.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height) * 2;
        const x    = e.clientX - rect.left  - size / 2;
        const y    = e.clientY - rect.top   - size / 2;

        const rpl = document.createElement('span');
        rpl.classList.add('ripple');
        Object.assign(rpl.style, {
          width:  size + 'px',
          height: size + 'px',
          left:   x    + 'px',
          top:    y    + 'px',
          position: 'absolute',
          borderRadius: '50%',
          background: 'rgba(255,255,255,0.24)',
          transform: 'scale(0)',
          animation: 'rippleOut 0.65s linear',
          pointerEvents: 'none',
        });

        const pos = getComputedStyle(btn).position;
        if (pos === 'static') btn.style.position = 'relative';
        btn.style.overflow = 'hidden';
        btn.appendChild(rpl);
        setTimeout(() => rpl.remove(), 700);
      });
    });

    if (!$('#gop-ripple-kf')) {
      const s = document.createElement('style');
      s.id = 'gop-ripple-kf';
      s.textContent = `@keyframes rippleOut { to { transform: scale(4); opacity: 0; } }`;
      document.head.appendChild(s);
    }
  }


  /* ============================================================
     10. CARD 3D TILT (desktop hover)
     ============================================================ */
  function initCardTilt() {
    if (window.matchMedia('(hover: none)').matches) return;

    $$(
      '.program-item, .detail-item, .minister-content, .session-content, .about-container'
    ).forEach(card => {
      on(card, 'mousemove', e => {
        const rect  = card.getBoundingClientRect();
        const x     = e.clientX - rect.left;
        const y     = e.clientY - rect.top;
        const tiltX = ((y / rect.height) - 0.5) * 7;
        const tiltY = ((x / rect.width)  - 0.5) * -7;
        card.style.transform =
          `translateY(-8px) scale(1.012) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`;
      });
      on(card, 'mouseleave', () => { card.style.transform = ''; });
    });
  }


  /* ============================================================
     11. SMOOTH SCROLL for anchor links
     ============================================================ */
  function initSmoothScroll() {
    $$('a[href^="#"]').forEach(link => {
      on(link, 'click', e => {
        const href = link.getAttribute('href');
        if (!href || href === '#') return;
        const target = $(href);
        if (!target) return;
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }


  /* ============================================================
     12. COUNTDOWN NUMBER ANIMATION (smooth flip feel)
     Enhances the inline script already in HTML by adding
     a class-based animation whenever a number changes.
     ============================================================ */
  function initCountdownEnhance() {
    const ids    = ['days', 'hours', 'minutes', 'seconds'];
    const prev   = {};

    const checkChange = () => {
      ids.forEach(id => {
        const el = $(('#' + id));
        if (!el) return;

        // Extract leading number from innerHTML
        const match = el.innerHTML.match(/\d+/);
        const num   = match ? match[0] : null;

        if (num !== prev[id]) {
          prev[id] = num;
          el.classList.remove('count-flip');
          void el.offsetWidth; // reflow to restart animation
          el.classList.add('count-flip');
        }
      });
    };

    // Poll every 500ms (piggybacks on the existing setInterval)
    setInterval(checkChange, 500);

    // Inject flip animation
    if (!$('#gop-flip-kf')) {
      const s = document.createElement('style');
      s.id = 'gop-flip-kf';
      s.textContent = `
        .time.count-flip {
          animation: countFlip 0.35s ease;
        }
        @keyframes countFlip {
          0%   { transform: scaleY(1.12); }
          50%  { transform: scaleY(0.92); }
          100% { transform: scaleY(1); }
        }
      `;
      document.head.appendChild(s);
    }
  }


  /* ============================================================
     13. MINISTER IMAGE LAZY LOAD + FALLBACK
     If minister photos fail to load, show a styled placeholder
     ============================================================ */
  function initMinisterImages() {
    $$('.minister-content img').forEach(img => {
      on(img, 'error', () => {
        const placeholder = document.createElement('div');
        const initials    = img.alt.split(' ').map(w => w[0]).join('').slice(0, 2);
        Object.assign(placeholder.style, {
          width:        '110px',
          height:       '110px',
          borderRadius: '50%',
          background:   'linear-gradient(135deg, #00163b, #350a35)',
          border:       '2.5px solid rgba(255,215,0,0.30)',
          display:      'flex',
          alignItems:   'center',
          justifyContent: 'center',
          margin:       '0 auto 18px',
          fontFamily:   'Cinzel, serif',
          fontSize:     '1.5rem',
          fontWeight:   '700',
          color:        '#FFD700',
          letterSpacing:'0.08em',
          boxShadow:    '0 0 28px rgba(255,215,0,0.14)',
        });
        placeholder.textContent = initials || '✦';
        img.replaceWith(placeholder);
      });
    });
  }


  /* ============================================================
     14. CTA BUTTON DATA-SCROLL — register now points to RSVP
     ============================================================ */
  function initCtaScroll() {
    const cta = $('.cta-button[href="#registration"]');
    if (!cta) return;

    on(cta, 'click', e => {
      const rsvp = $('#session-rsvp');
      if (rsvp) {
        e.preventDefault();
        rsvp.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }


  /* ============================================================
     15. STAGGER grid children inside each grid section
     ============================================================ */
  function initGridStagger() {
    const grids = ['.program-list', '.details-container', '.ministers-container', '.sessions-container'];
    grids.forEach(sel => {
      const grid = $(sel);
      if (!grid) return;
      $$(':scope > *', grid).forEach((child, i) => {
        // Add stagger delay without overriding existing transition
        const base = child.style.transition || '';
        if (!base.includes('delay')) {
          child.style.transitionDelay = `${i * 90}ms`;
        }
      });
    });
  }


  /* ============================================================
     INIT
     ============================================================ */
  function init() {
    injectHeroOrbs();
    styleHeroTitle();
    injectHeroExtras();
    initHeroParallax();
    stylePrograms();
    styleDetails();
    styleSessions();
    initGridStagger();
    initScrollReveal();
    initRipple();
    initCardTilt();
    initSmoothScroll();
    initCountdownEnhance();
    initMinisterImages();
    initCtaScroll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();