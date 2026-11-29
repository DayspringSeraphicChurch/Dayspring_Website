/* ============================================================
   GOD OF ALL POSSIBILITIES CONVENTION — gop.js
   Dayspring Seraphic Church
   ============================================================ */

(function () {
  "use strict";

  /* ─────────────────────────────────────────────
     1. INJECT DYNAMIC HTML ENHANCEMENTS
  ───────────────────────────────────────────── */
  function injectEnhancements() {
    // Add star-field div to hero
    const hero = document.querySelector(".hero-banner");
    if (hero) {
      const stars = document.createElement("div");
      stars.className = "stars";
      hero.prepend(stars);

      // Inject ornamental divider between h1 and h2
      const h1 = hero.querySelector("h1");
      const h2 = hero.querySelector("h2");
      if (h1 && h2) {
        const divider = document.createElement("div");
        divider.className = "hero-divider";
        divider.innerHTML = '<span class="hero-divider-icon">✦</span>';
        h1.after(divider);
      }

      // Scroll cue
      const cue = document.createElement("div");
      cue.className = "scroll-cue";
      cue.innerHTML = '<div class="scroll-cue-arrow"></div>';
      hero.appendChild(cue);
    }

    // Wrap about p.theme-scripture in a decorative block
    const aboutContainer = document.querySelector(".about-container");
    if (aboutContainer) {
      const paras = aboutContainer.querySelectorAll("p");
      paras.forEach((p) => {
        if (p.querySelector("strong") && p.textContent.includes("Theme Scripture")) {
          const block = document.createElement("div");
          block.className = "scripture-block";
          p.parentNode.insertBefore(block, p);
          block.appendChild(p);
        }
      });
    }

    // Add ornamental lines below every section h2
    document.querySelectorAll("section h2").forEach((h2) => {
      const ornament = document.createElement("div");
      ornament.className = "ornament-line";
      ornament.innerHTML = '<span>✦</span>';
      h2.after(ornament);
    });

    // Add .reveal class to animate-in elements
    const revealTargets = [
      ".program-item",
      ".detail-item",
      ".minister-content",
      ".session-content",
      ".about-container > p",
      ".scripture-block",
    ];
    revealTargets.forEach((sel) => {
      document.querySelectorAll(sel).forEach((el, i) => {
        el.classList.add("reveal");
        el.style.transitionDelay = `${i * 0.08}s`;
      });
    });
  }

  /* ─────────────────────────────────────────────
     2. INTERSECTION OBSERVER — SCROLL REVEAL
  ───────────────────────────────────────────── */
  function initScrollReveal() {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );

    document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));
  }

  /* ─────────────────────────────────────────────
     3. COUNTDOWN TIMER (robust version)
  ───────────────────────────────────────────── */
  function initCountdown() {
    const countdownEl = document.getElementById("countdown");
    if (!countdownEl) return;

    // Event date: May 30, 2025 — 9 AM WAT (UTC+1)
    const eventDate = new Date("2025-05-30T09:00:00+01:00");

    const ids = ["days", "hours", "minutes", "seconds"];
    const labels = ["Days", "Hours", "Minutes", "Seconds"];

    // Build blocks if not already present
    ids.forEach((id, i) => {
      if (!document.getElementById(id)) {
        const div = document.createElement("div");
        div.className = "time";
        div.id = id;
        countdownEl.appendChild(div);
      }
    });

    function pad(n) {
      return String(Math.max(0, n)).padStart(2, "0");
    }

    function updateCountdown() {
      const now = Date.now();
      const distance = eventDate.getTime() - now;

      if (distance <= 0) {
        clearInterval(timer);
        countdownEl.innerHTML =
          '<p class="countdown-ended">🕊️ The Convention Has Begun!</p>';
        return;
      }

      const d = Math.floor(distance / 86400000);
      const h = Math.floor((distance % 86400000) / 3600000);
      const m = Math.floor((distance % 3600000) / 60000);
      const s = Math.floor((distance % 60000) / 1000);

      const values = [d, h, m, s];
      ids.forEach((id, i) => {
        const el = document.getElementById(id);
        if (el) {
          el.innerHTML = `<span>${labels[i]}</span>${pad(values[i])}`;
        }
      });
    }

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
  }

  /* ─────────────────────────────────────────────
     4. MODAL HANDLING
  ───────────────────────────────────────────── */
  function initModals() {
    const yesModal = document.getElementById("yesAttendingModal");
    const noModal = document.getElementById("noAttendingModal");

    // Toggle open class instead of inline display
    function openModal(modal) {
      if (!modal) return;
      modal.classList.add("open");
      document.body.style.overflow = "hidden";
    }
    function closeModal(modal) {
      if (!modal) return;
      modal.classList.remove("open");
      document.body.style.overflow = "";
    }

    // Expose to global scope (for onclick in HTML)
    window.openYesModal = () => openModal(yesModal);
    window.closeYesModal = () => closeModal(yesModal);
    window.openNoModal = () => openModal(noModal);
    window.closeNoModal = () => closeModal(noModal);

    // Close on backdrop click
    [yesModal, noModal].forEach((modal) => {
      if (!modal) return;
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeModal(modal);
      });
    });

    // Close on Escape key
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeModal(yesModal);
        closeModal(noModal);
      }
    });
  }

  /* ─────────────────────────────────────────────
     5. SCROLL CUE — hide on scroll
  ───────────────────────────────────────────── */
  function initScrollCue() {
    const cue = document.querySelector(".scroll-cue");
    if (!cue) return;
    window.addEventListener("scroll", () => {
      cue.style.opacity = window.scrollY > 80 ? "0" : "1";
    }, { passive: true });
  }

  /* ─────────────────────────────────────────────
     6. PARALLAX GOLD GLOW ON HERO (mouse-follow)
  ───────────────────────────────────────────── */
  function initHeroParallax() {
    const hero = document.querySelector(".hero-banner");
    if (!hero) return;

    hero.addEventListener("mousemove", (e) => {
      const rect = hero.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      hero.style.setProperty("--mx", `${x}%`);
      hero.style.setProperty("--my", `${y}%`);
    });

    // Inject dynamic radial glow following mouse
    const style = document.createElement("style");
    style.textContent = `
      .hero-banner::before {
        background:
          radial-gradient(ellipse 50% 40% at var(--mx, 50%) var(--my, 40%), rgba(201,168,76,0.22) 0%, transparent 60%),
          radial-gradient(ellipse 100% 80% at 50% 100%, rgba(11,20,55,0.9) 0%, transparent 60%);
      }
    `;
    document.head.appendChild(style);
  }

  /* ─────────────────────────────────────────────
     7. COUNTER ANIMATION FOR NUMBERS (if any)
  ───────────────────────────────────────────── */
  function initImageFallbacks() {
    // Replace broken images with a gold icon placeholder
    document.querySelectorAll("img").forEach((img) => {
      img.addEventListener("error", function () {
        const parent = this.parentElement;
        const placeholder = document.createElement("div");
        placeholder.style.cssText = `
          width:64px; height:64px; margin:0 auto 1rem;
          display:flex; align-items:center; justify-content:center;
          font-size:2rem; color:var(--gold,#C9A84C);
          border:1px solid rgba(201,168,76,0.3);
          border-radius:2px;
        `;
        placeholder.textContent = "✦";
        this.replaceWith(placeholder);
      });
    });
  }

  /* ─────────────────────────────────────────────
     8. SMOOTH ANCHOR LINKS
  ───────────────────────────────────────────── */
  function initSmoothLinks() {
    document.querySelectorAll('a[href^="#"]').forEach((link) => {
      link.addEventListener("click", (e) => {
        const target = document.querySelector(link.getAttribute("href"));
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    });
  }

  /* ─────────────────────────────────────────────
     INIT
  ───────────────────────────────────────────── */
  document.addEventListener("DOMContentLoaded", () => {
    injectEnhancements();
    initScrollReveal();
    initCountdown();
    initModals();
    initScrollCue();
    initHeroParallax();
    initImageFallbacks();
    initSmoothLinks();
  });
})();