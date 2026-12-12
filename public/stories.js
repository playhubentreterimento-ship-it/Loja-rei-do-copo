// =========================================================================
// Rei do Copo — Visualizador de Stories Mobile-First & Utilitários (stories.js)
// Zero dependências, gestos nativos, histórico (pushState/popstate), safe-area
// =========================================================================

(function () {
  'use strict';

  const SEEN_STORAGE_KEY = 'reidocopo_stories_seen';
  const DURATION_MS = 5000;
  const HOLD_THRESHOLD_MS = 180;

  let cachedPortfolio = null;
  let cachedWhatsapp = '5567991475313';

  function getEventTitle(ev) {
    if (!ev) return '';
    if (ev.show_client_name === false) {
      return (ev.generic_title || `${ev.category || 'Evento'} ${ev.year || ''}`).trim();
    }
    return (ev.title || ev.generic_title || 'Evento').trim();
  }

  function getEventPhotos(ev) {
    if (!ev) return [];
    const list = Array.isArray(ev.photos) ? ev.photos.filter(p => p && (p.src || p.src1080 || p.src640)) : [];
    if (list.length > 0) return list;
    if (ev.cover && (ev.cover.src || ev.cover.src1080 || ev.cover.src640)) return [ev.cover];
    return [];
  }

  function buildSrcSet(photo) {
    if (!photo) return '';
    const s640 = photo.src640 || photo.src || photo.src1080 || '';
    const s1080 = photo.src1080 || photo.src || photo.src640 || '';
    if (!s640) return '';
    if (s640 === s1080) return s1080;
    return `${s640} 640w, ${s1080} 1080w`;
  }

  function getPhotoUrl(photo) {
    if (!photo) return '';
    return photo.src1080 || photo.src || photo.src640 || '';
  }

  function getSeenSet() {
    try {
      const raw = localStorage.getItem(SEEN_STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (e) {
      return new Set();
    }
  }

  function markSeen(slug) {
    if (!slug) return;
    try {
      const set = getSeenSet();
      set.add(slug);
      localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(Array.from(set)));
    } catch (e) {}
    document.dispatchEvent(new CustomEvent('portfolio:seen', { detail: { slug } }));
  }

  function buildWhatsappUrl(ev) {
    const title = getEventTitle(ev);
    const customMsg = ev && ev.show_client_name !== false && ev.whatsapp_message
      ? ev.whatsapp_message
      : `Olá! Vi "${title}" no portfólio da Rei do Copo e quero um copo assim para o meu evento.`;
    const digits = String(cachedWhatsapp || '5567991475313').replace(/\D/g, '') || '5567991475313';
    return `https://wa.me/${digits}?text=${encodeURIComponent(customMsg)}`;
  }

  function showToast(msg) {
    let toast = document.getElementById('pf-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'pf-toast';
      toast.className = 'pf-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add('is-visible');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 2400);
  }

  async function shareEvent(ev) {
    if (!ev) return;
    const url = `${window.location.origin}/portfolio/${encodeURIComponent(ev.slug)}`;
    const title = `${getEventTitle(ev)} — Rei do Copo`;
    if (navigator.share) {
      try {
        await navigator.share({ title, text: title, url });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast('Link copiado');
    } catch (e) {
      const inp = document.createElement('input');
      inp.value = url;
      document.body.appendChild(inp);
      inp.select();
      document.execCommand('copy');
      document.body.removeChild(inp);
      showToast('Link copiado');
    }
  }

  async function loadPortfolioData() {
    if (cachedPortfolio) return cachedPortfolio;
    try {
      let res;
      try {
        res = await fetch('/api/portfolio');
        if (!res.ok) throw new Error();
      } catch (e) {
        res = await fetch('/data/portfolio.json');
      }
      const data = await res.json();
      cachedPortfolio = {
        events: Array.isArray(data.events) ? data.events : [],
        partners: Array.isArray(data.partners) ? data.partners : []
      };
    } catch (e) {
      cachedPortfolio = { events: [], partners: [] };
    }

    // Carrega WhatsApp configurado na loja
    try {
      let sRes;
      try {
        sRes = await fetch('/api/store');
        if (!sRes.ok) throw new Error();
      } catch (e) {
        sRes = await fetch('/data/store.json');
      }
      const store = await sRes.json();
      if (store && store.whatsapp) cachedWhatsapp = store.whatsapp;
    } catch (e) {}

    return cachedPortfolio;
  }

  // --- Controlador do Visualizador de Stories ---
  let modalEl = null;
  let eventsList = [];
  let eventIndex = 0;
  let photoIndex = 0;
  let isOpen = false;
  let isPaused = false;
  let elapsedBeforePause = 0;
  let frameStartTime = 0;
  let rafId = null;
  let pushedHistory = false;
  let preloadedUrls = new Set();

  const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function preloadUrl(url) {
    if (!url || preloadedUrls.has(url)) return;
    preloadedUrls.add(url);
    const img = new Image();
    img.src = url;
  }

  function preloadUpcoming() {
    const ev = eventsList[eventIndex];
    if (!ev) return;
    const photos = getEventPhotos(ev);
    // Pré-carrega apenas a próxima foto do evento atual
    if (photoIndex + 1 < photos.length) {
      preloadUrl(getPhotoUrl(photos[photoIndex + 1]));
    }
    // E a capa/primeira foto do próximo evento
    const nextEv = eventsList[eventIndex + 1];
    if (nextEv) {
      const nextPhotos = getEventPhotos(nextEv);
      if (nextPhotos[0]) preloadUrl(getPhotoUrl(nextPhotos[0]));
    }
  }

  function ensureModalDom() {
    if (modalEl) return modalEl;

    modalEl = document.createElement('div');
    modalEl.className = 'stories-modal';
    modalEl.id = 'stories-modal';
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    modalEl.setAttribute('aria-label', 'Visualizador de eventos');
    modalEl.hidden = true;

    modalEl.innerHTML = `
      <div class="stories-viewport" id="stories-viewport">
        <div class="stories-stage" id="stories-stage">
          <img class="story-bg-blur" id="story-bg-blur" alt="" aria-hidden="true">
          <img class="story-fg-img" id="story-fg-img" alt="">
        </div>

        <div class="stories-scrim-top" aria-hidden="true"></div>
        <div class="stories-scrim-bottom" aria-hidden="true"></div>

        <header class="stories-header">
          <div class="stories-progress-row" id="stories-progress-row"></div>
          <div class="stories-meta-row">
            <div class="stories-meta-text">
              <h2 class="stories-event-title" id="stories-event-title"></h2>
              <span class="stories-event-sub" id="stories-event-sub"></span>
            </div>
            <button type="button" class="stories-close-btn" id="stories-close-btn" aria-label="Fechar visualizador">✕</button>
          </div>
        </header>

        <footer class="stories-footer">
          <a href="#" target="_blank" rel="noopener noreferrer" class="stories-cta-btn" id="stories-cta-btn">
            Quero um copo assim
          </a>
          <button type="button" class="stories-share-btn" id="stories-share-btn" aria-label="Compartilhar evento" title="Compartilhar">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/>
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
            </svg>
          </button>
        </footer>
      </div>
    `;

    document.body.appendChild(modalEl);
    bindGestures();
    return modalEl;
  }

  function stopProgress() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function startProgress(resetElapsed) {
    stopProgress();
    if (!isOpen || reducedMotion()) return;

    if (resetElapsed) elapsedBeforePause = 0;
    frameStartTime = performance.now();
    isPaused = false;

    const fills = modalEl.querySelectorAll('.story-bar-fill');
    const activeFill = fills[photoIndex];

    const step = (now) => {
      if (!isOpen || isPaused) return;
      const elapsed = elapsedBeforePause + (now - frameStartTime);
      const ratio = Math.min(1, elapsed / DURATION_MS);
      if (activeFill) activeFill.style.transform = `scaleX(${ratio})`;
      if (ratio >= 1) {
        nextPhoto();
      } else {
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
  }

  function pauseProgress(hideUi) {
    if (!isOpen || isPaused) return;
    isPaused = true;
    elapsedBeforePause += performance.now() - frameStartTime;
    stopProgress();
    if (hideUi && modalEl) modalEl.classList.add('is-ui-hidden');
  }

  function resumeProgress() {
    if (!isOpen) return;
    if (modalEl) modalEl.classList.remove('is-ui-hidden');
    if (isPaused) {
      startProgress(false);
    }
  }

  function renderCurrentFrame(animateSwap) {
    const ev = eventsList[eventIndex];
    if (!ev || !modalEl) return;
    const photos = getEventPhotos(ev);
    if (!photos.length) {
      closeStories();
      return;
    }

    photoIndex = Math.max(0, Math.min(photos.length - 1, photoIndex));
    const currentPhoto = photos[photoIndex];
    const url = getPhotoUrl(currentPhoto);
    const srcset = buildSrcSet(currentPhoto);

    markSeen(ev.slug);

    const stage = modalEl.querySelector('#stories-stage');
    const bgImg = modalEl.querySelector('#story-bg-blur');
    const fgImg = modalEl.querySelector('#story-fg-img');
    const progressRow = modalEl.querySelector('#stories-progress-row');
    const titleEl = modalEl.querySelector('#stories-event-title');
    const subEl = modalEl.querySelector('#stories-event-sub');
    const ctaEl = modalEl.querySelector('#stories-cta-btn');

    if (animateSwap && stage) {
      stage.classList.add('is-swapping');
      requestAnimationFrame(() => {
        requestAnimationFrame(() => stage.classList.remove('is-swapping'));
      });
    }

    if (bgImg) bgImg.src = url;
    if (fgImg) {
      if (srcset) {
        fgImg.setAttribute('srcset', srcset);
        fgImg.setAttribute('sizes', '100vw');
      } else {
        fgImg.removeAttribute('srcset');
      }
      fgImg.src = url;
      fgImg.alt = currentPhoto.alt || getEventTitle(ev);
    }

    if (titleEl) titleEl.textContent = getEventTitle(ev);
    if (subEl) subEl.textContent = [ev.category, ev.year].filter(Boolean).join(' · ');
    if (ctaEl) ctaEl.href = buildWhatsappUrl(ev);

    if (progressRow) {
      progressRow.innerHTML = photos.map((_, i) => {
        const initialScale = i < photoIndex ? 1 : (i === photoIndex && reducedMotion() ? 1 : 0);
        return `<div class="story-bar"><div class="story-bar-fill" style="transform:scaleX(${initialScale})"></div></div>`;
      }).join('');
    }

    preloadUpcoming();
    startProgress(true);
  }

  function nextPhoto() {
    const ev = eventsList[eventIndex];
    const photos = getEventPhotos(ev);
    if (photoIndex + 1 < photos.length) {
      photoIndex++;
      renderCurrentFrame(false);
    } else if (eventIndex + 1 < eventsList.length) {
      eventIndex++;
      photoIndex = 0;
      renderCurrentFrame(true);
    } else {
      closeStories();
    }
  }

  function prevPhoto() {
    if (photoIndex > 0) {
      photoIndex--;
      renderCurrentFrame(false);
    } else if (eventIndex > 0) {
      eventIndex--;
      const prevPhotos = getEventPhotos(eventsList[eventIndex]);
      photoIndex = Math.max(0, prevPhotos.length - 1);
      renderCurrentFrame(true);
    } else {
      renderCurrentFrame(false);
    }
  }

  function nextEvent() {
    if (eventIndex + 1 < eventsList.length) {
      eventIndex++;
      photoIndex = 0;
      renderCurrentFrame(true);
    } else {
      closeStories();
    }
  }

  function prevEvent() {
    if (eventIndex > 0) {
      eventIndex--;
      photoIndex = 0;
      renderCurrentFrame(true);
    } else {
      photoIndex = 0;
      renderCurrentFrame(false);
    }
  }

  function openStories(events, startEventIndex, startPhotoIndex) {
    if (!Array.isArray(events) || !events.length) return;
    ensureModalDom();

    eventsList = events;
    eventIndex = Math.max(0, Math.min(events.length - 1, startEventIndex || 0));
    photoIndex = startPhotoIndex || 0;
    isOpen = true;
    isPaused = false;

    document.documentElement.classList.add('stories-open');
    modalEl.hidden = false;
    modalEl.style.transform = '';
    modalEl.classList.remove('is-ui-hidden', 'is-dragging');

    // Integração com histórico: botão voltar do celular fecha o visualizador
    if (!pushedHistory) {
      try {
        history.pushState({ rcStoriesOpen: true, slug: eventsList[eventIndex].slug }, '');
        pushedHistory = true;
      } catch (e) {}
    }

    renderCurrentFrame(false);
    requestAnimationFrame(() => {
      modalEl.classList.add('is-open');
    });
  }

  function closeStories(fromPopState) {
    if (!isOpen || !modalEl) return;
    isOpen = false;
    stopProgress();
    modalEl.classList.remove('is-open', 'is-ui-hidden', 'is-dragging');
    modalEl.style.transform = '';
    document.documentElement.classList.remove('stories-open');

    setTimeout(() => {
      if (!isOpen && modalEl) modalEl.hidden = true;
    }, 250);

    if (pushedHistory && !fromPopState) {
      pushedHistory = false;
      try {
        history.back();
      } catch (e) {}
    } else {
      pushedHistory = false;
    }
  }

  function bindGestures() {
    const viewport = modalEl.querySelector('#stories-viewport');
    const closeBtn = modalEl.querySelector('#stories-close-btn');
    const shareBtn = modalEl.querySelector('#stories-share-btn');
    const ctaBtn = modalEl.querySelector('#stories-cta-btn');

    if (closeBtn) closeBtn.addEventListener('click', () => closeStories(false));
    if (shareBtn) {
      shareBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        pauseProgress(false);
        shareEvent(eventsList[eventIndex]).finally(() => {
          if (isOpen) resumeProgress();
        });
      });
    }
    if (ctaBtn) {
      ctaBtn.addEventListener('click', (e) => {
        e.stopPropagation();
      });
    }

    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let holdTimer = null;
    let isHolding = false;
    let dragMode = null; // 'down' | 'horiz' | null
    let pointerActive = false;

    function isInteractiveTarget(target) {
      return !!(target && target.closest('button, a'));
    }

    viewport.addEventListener('pointerdown', (e) => {
      if (!isOpen || isInteractiveTarget(e.target)) return;
      pointerActive = true;
      startX = e.clientX;
      startY = e.clientY;
      startTime = Date.now();
      isHolding = false;
      dragMode = null;

      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => {
        if (pointerActive && !dragMode) {
          isHolding = true;
          pauseProgress(true);
        }
      }, HOLD_THRESHOLD_MS);
    });

    viewport.addEventListener('pointermove', (e) => {
      if (!pointerActive || !isOpen) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (!dragMode && (Math.abs(dx) > 14 || Math.abs(dy) > 14)) {
        clearTimeout(holdTimer);
        if (Math.abs(dy) > Math.abs(dx) && dy > 0) {
          dragMode = 'down';
          pauseProgress(false);
          modalEl.classList.add('is-dragging');
        } else if (Math.abs(dx) > Math.abs(dy)) {
          dragMode = 'horiz';
          pauseProgress(false);
        }
      }

      if (dragMode === 'down' && dy > 0) {
        const damped = Math.min(dy, window.innerHeight * 0.6);
        modalEl.style.transform = `translate3d(0, ${damped}px, 0)`;
      }
    });

    function handlePointerEnd(e) {
      if (!pointerActive || !isOpen) return;
      pointerActive = false;
      clearTimeout(holdTimer);

      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const dt = Date.now() - startTime;

      modalEl.classList.remove('is-dragging');

      if (dragMode === 'down') {
        if (dy > 80) {
          modalEl.style.transform = `translate3d(0, 100%, 0)`;
          closeStories(false);
        } else {
          modalEl.style.transform = '';
          resumeProgress();
        }
        dragMode = null;
        return;
      }

      if (dragMode === 'horiz') {
        dragMode = null;
        if (dx <= -52) {
          nextEvent();
        } else if (dx >= 52) {
          prevEvent();
        } else {
          resumeProgress();
        }
        return;
      }

      if (isHolding) {
        isHolding = false;
        resumeProgress();
        return;
      }

      // Toque simples: terço esquerdo volta, terço direito avança
      if (dt < 300 && Math.abs(dx) < 16 && Math.abs(dy) < 16) {
        const rect = viewport.getBoundingClientRect();
        const relX = (e.clientX - rect.left) / rect.width;
        if (relX < 0.34) {
          prevPhoto();
        } else if (relX > 0.66) {
          nextPhoto();
        } else {
          // Terço central também avança para fluidez (como Instagram)
          nextPhoto();
        }
      }
    }

    viewport.addEventListener('pointerup', handlePointerEnd);
    viewport.addEventListener('pointercancel', () => {
      if (!pointerActive) return;
      pointerActive = false;
      clearTimeout(holdTimer);
      modalEl.classList.remove('is-dragging');
      modalEl.style.transform = '';
      if (isHolding) {
        isHolding = false;
        resumeProgress();
      }
    });

    // Teclado no desktop
    document.addEventListener('keydown', (e) => {
      if (!isOpen) return;
      if (e.key === 'Escape') closeStories(false);
      else if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); nextPhoto(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); prevPhoto(); }
    });

    // Botão voltar do celular (popstate)
    window.addEventListener('popstate', () => {
      if (isOpen) {
        closeStories(true);
      }
    });

    // Pausa quando a aba fica oculta
    document.addEventListener('visibilitychange', () => {
      if (!isOpen) return;
      if (document.hidden) pauseProgress(false);
      else resumeProgress();
    });
  }

  window.ReiPortfolio = {
    loadPortfolioData,
    getEventTitle,
    getEventPhotos,
    buildSrcSet,
    getPhotoUrl,
    getSeenSet,
    markSeen,
    buildWhatsappUrl,
    shareEvent,
    showToast,
    openStories,
    closeStories
  };
})();
