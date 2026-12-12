// =========================================================================
// Rei do Copo — Página /portfolio (Feed | Grade | Parcerias) & /portfolio/:slug
// =========================================================================

(function () {
  'use strict';

  const api = window.ReiPortfolio;
  if (!api) return;

  const state = {
    events: [],
    partners: [],
    category: 'Todos',
    mode: window.innerWidth < 768 ? 'feed' : 'grid'
  };

  const el = {
    headerWa: document.getElementById('pf-header-wa'),
    listingView: document.getElementById('pf-listing-view'),
    chips: document.getElementById('pf-chips'),
    btnModeFeed: document.getElementById('btn-mode-feed'),
    btnModeGrid: document.getElementById('btn-mode-grid'),
    feed: document.getElementById('pf-feed'),
    gridWrap: document.getElementById('pf-grid-wrap'),
    grid: document.getElementById('pf-grid'),
    partnersSection: document.getElementById('pf-partners'),
    partnersGrid: document.getElementById('pf-partners-grid'),

    eventPage: document.getElementById('pf-event-page'),
    eventHero: document.getElementById('pf-event-hero'),
    eventDesc: document.getElementById('pf-event-desc'),
    eventCarousel: document.getElementById('pf-event-carousel'),
    eventDots: document.getElementById('pf-event-dots'),
    eventWa: document.getElementById('pf-event-wa'),
    eventShare: document.getElementById('pf-event-share')
  };

  function getSlugFromPath() {
    const m = window.location.pathname.match(/^\/portfolio\/([^/?#]+)\/?$/);
    return m ? decodeURIComponent(m[1]) : '';
  }

  function getQueryEventSlug() {
    try {
      const params = new URLSearchParams(window.location.search);
      return (params.get('evento') || '').trim();
    } catch (e) {
      return '';
    }
  }

  function getFilteredEvents() {
    if (state.category === 'Todos') return state.events;
    return state.events.filter(ev => ev.category === state.category);
  }

  function setMode(nextMode) {
    state.mode = nextMode === 'grid' ? 'grid' : 'feed';
    const isFeed = state.mode === 'feed';

    document.body.classList.toggle('pf-feed-active', isFeed);
    if (el.btnModeFeed) el.btnModeFeed.classList.toggle('is-active', isFeed);
    if (el.btnModeGrid) el.btnModeGrid.classList.toggle('is-active', !isFeed);
    if (el.feed) el.feed.hidden = !isFeed;
    if (el.gridWrap) el.gridWrap.hidden = isFeed;

    renderEvents();
  }

  function renderChips() {
    if (!el.chips) return;
    const cats = ['Todos'];
    state.events.forEach(ev => {
      if (ev.category && !cats.includes(ev.category)) cats.push(ev.category);
    });

    el.chips.innerHTML = '';
    cats.forEach(cat => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pf-chip ${state.category === cat ? 'is-active' : ''}`;
      btn.textContent = cat;
      btn.addEventListener('click', () => {
        state.category = cat;
        renderChips();
        renderEvents();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      el.chips.appendChild(btn);
    });
  }

  function renderEvents() {
    const list = getFilteredEvents();

    if (state.mode === 'feed' && el.feed) {
      el.feed.innerHTML = '';
      list.forEach((ev, idx) => {
        const cover = ev.cover || api.getEventPhotos(ev)[0];
        const imgUrl = api.getPhotoUrl(cover);
        const srcset = api.buildSrcSet(cover);
        const title = api.getEventTitle(ev);

        const slide = document.createElement('article');
        slide.className = 'pf-feed-slide';
        slide.innerHTML = `
          <img class="pf-feed-bg" src="${imgUrl}" alt="" aria-hidden="true" ${idx === 0 ? '' : 'loading="lazy"'}>
          <img
            class="pf-feed-img"
            src="${imgUrl}"
            ${srcset ? `srcset="${srcset}" sizes="100vw"` : ''}
            alt="${escapeHtml(title)}"
            ${idx === 0 ? '' : 'loading="lazy"'}
          >
          <div class="pf-feed-scrim" aria-hidden="true"></div>
          <div class="pf-feed-info">
            <div class="pf-feed-meta">${escapeHtml([ev.category, ev.year].filter(Boolean).join(' · '))}</div>
            <h2 class="pf-feed-title">${escapeHtml(title)}</h2>
            <div class="pf-feed-actions">
              <button type="button" class="pf-btn-primary btn-open-story">Ver evento</button>
              ${idx === 0 && list.length > 1 ? '<span class="pf-swipe-hint">deslize ↑</span>' : ''}
            </div>
          </div>
        `;

        slide.querySelector('.btn-open-story').addEventListener('click', () => {
          api.openStories(list, idx, 0);
        });
        el.feed.appendChild(slide);
      });

      // CTA final do Feed
      const endSlide = document.createElement('section');
      endSlide.className = 'pf-feed-end';
      const waGeneral = api.buildWhatsappUrl({
        title: 'Meu Evento',
        show_client_name: true,
        whatsapp_message: 'Olá! Vi o portfólio da Rei do Copo e quero personalizar os copos do meu evento!'
      });
      endSlide.innerHTML = `
        <h2>Seu evento pode ser o próximo</h2>
        <p>Personalize copos, taças e squeezes com a identidade da sua marca ou festa.</p>
        <a href="${waGeneral}" target="_blank" rel="noopener noreferrer" class="pf-btn-primary">Quero um copo assim</a>
      `;
      el.feed.appendChild(endSlide);
    } else if (el.grid) {
      el.grid.innerHTML = '';
      list.forEach((ev, idx) => {
        const cover = ev.cover || api.getEventPhotos(ev)[0];
        const imgUrl = api.getPhotoUrl(cover);
        const srcset = api.buildSrcSet(cover);
        const title = api.getEventTitle(ev);

        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'pf-card';
        card.innerHTML = `
          <img class="pf-card-bg" src="${imgUrl}" alt="" aria-hidden="true" ${idx === 0 ? '' : 'loading="lazy"'}>
          <img
            class="pf-card-img"
            src="${imgUrl}"
            ${srcset ? `srcset="${srcset}" sizes="(max-width: 767px) 50vw, 25vw"` : ''}
            alt="${escapeHtml(title)}"
            ${idx === 0 ? '' : 'loading="lazy"'}
          >
          <div class="pf-card-overlay">
            <h3 class="pf-card-name">${escapeHtml(title)}</h3>
            <span class="pf-card-year">${escapeHtml(ev.year || '')}</span>
          </div>
        `;
        card.addEventListener('click', () => {
          api.openStories(list, idx, 0);
        });
        el.grid.appendChild(card);
      });
    }
  }

  function renderPartners() {
    if (!el.partnersSection || !el.partnersGrid) return;
    // Exibe SOMENTE parceiros autorizados
    const authorized = state.partners.filter(p => p && p.authorized === true && p.logo);
    if (!authorized.length) {
      el.partnersSection.hidden = true;
      return;
    }

    el.partnersGrid.innerHTML = '';
    authorized.forEach(p => {
      const card = document.createElement('div');
      card.className = 'pf-partner-card';
      card.innerHTML = `<img src="${p.logo}" alt="${escapeHtml(p.name || 'Parceiro')}" loading="lazy">`;
      el.partnersGrid.appendChild(card);
    });
    el.partnersSection.hidden = false;
  }

  function renderSingleEvent(ev, allEvents) {
    document.body.classList.remove('pf-feed-active');
    if (el.listingView) el.listingView.hidden = true;
    if (el.eventPage) el.eventPage.hidden = false;

    const title = api.getEventTitle(ev);
    const cover = ev.cover || api.getEventPhotos(ev)[0];
    const coverUrl = api.getPhotoUrl(cover);
    const coverSrcSet = api.buildSrcSet(cover);
    const photos = api.getEventPhotos(ev);
    const evIdx = Math.max(0, allEvents.findIndex(e => e.slug === ev.slug));

    document.title = `${title} | Portfólio Rei do Copo`;

    if (el.eventHero) {
      el.eventHero.innerHTML = `
        <img class="pf-feed-bg" src="${coverUrl}" alt="" aria-hidden="true">
        <img
          class="pf-feed-img"
          src="${coverUrl}"
          ${coverSrcSet ? `srcset="${coverSrcSet}" sizes="100vw"` : ''}
          alt="${escapeHtml(title)}"
        >
        <div class="pf-feed-scrim" aria-hidden="true"></div>
        <div class="pf-feed-info">
          <div class="pf-feed-meta">${escapeHtml([ev.category, ev.year].filter(Boolean).join(' · '))}</div>
          <h1 class="pf-feed-title">${escapeHtml(title)}</h1>
        </div>
      `;
    }

    if (el.eventDesc) {
      el.eventDesc.textContent = ev.description || 'Copos personalizados produzidos pela Rei do Copo.';
    }

    if (el.eventCarousel && el.eventDots) {
      el.eventCarousel.innerHTML = '';
      el.eventDots.innerHTML = '';

      photos.forEach((ph, pIdx) => {
        const u = api.getPhotoUrl(ph);
        const ss = api.buildSrcSet(ph);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pf-carousel-slide';
        btn.setAttribute('aria-label', `Abrir foto ${pIdx + 1} em tela cheia`);
        btn.innerHTML = `
          <img class="pf-card-bg" src="${u}" alt="" aria-hidden="true" ${pIdx === 0 ? '' : 'loading="lazy"'}>
          <img
            class="pf-card-img"
            src="${u}"
            ${ss ? `srcset="${ss}" sizes="88vw"` : ''}
            alt="${escapeHtml(ph.alt || title)}"
            ${pIdx === 0 ? '' : 'loading="lazy"'}
          >
        `;
        btn.addEventListener('click', () => {
          api.openStories(allEvents, evIdx, pIdx);
        });
        el.eventCarousel.appendChild(btn);

        const dot = document.createElement('span');
        dot.className = `pf-carousel-dot ${pIdx === 0 ? 'is-active' : ''}`;
        el.eventDots.appendChild(dot);
      });

      // Atualiza os pontinhos do carrossel conforme o scroll horizontal
      el.eventCarousel.addEventListener('scroll', () => {
        const slides = el.eventCarousel.querySelectorAll('.pf-carousel-slide');
        const dots = el.eventDots.querySelectorAll('.pf-carousel-dot');
        if (!slides.length) return;
        const center = el.eventCarousel.scrollLeft + el.eventCarousel.clientWidth / 2;
        let active = 0;
        let bestDist = Infinity;
        slides.forEach((s, i) => {
          const sCenter = s.offsetLeft + s.offsetWidth / 2;
          const dist = Math.abs(center - sCenter);
          if (dist < bestDist) {
            bestDist = dist;
            active = i;
          }
        });
        dots.forEach((d, i) => d.classList.toggle('is-active', i === active));
      }, { passive: true });
    }

    if (el.eventWa) el.eventWa.href = api.buildWhatsappUrl(ev);
    if (el.eventShare) {
      el.eventShare.addEventListener('click', () => api.shareEvent(ev));
    }
  }

  async function init() {
    const data = await api.loadPortfolioData();
    state.events = data.events || [];
    state.partners = data.partners || [];

    if (el.headerWa) {
      el.headerWa.href = api.buildWhatsappUrl({
        title: 'Orçamento',
        show_client_name: true,
        whatsapp_message: 'Olá! Vi o portfólio da Rei do Copo e gostaria de um orçamento.'
      });
    }

    // Verifica se é página de evento individual (/portfolio/:slug)
    const pathSlug = getSlugFromPath();
    if (pathSlug) {
      const target = state.events.find(e => e.slug === pathSlug);
      if (target) {
        renderSingleEvent(target, state.events);
        return;
      }
    }

    // Listagem /portfolio
    if (el.btnModeFeed) el.btnModeFeed.addEventListener('click', () => setMode('feed'));
    if (el.btnModeGrid) el.btnModeGrid.addEventListener('click', () => setMode('grid'));

    renderChips();
    renderPartners();
    setMode(state.mode);

    // Link direto /portfolio?evento=<slug> abre o visualizador de Stories
    const querySlug = getQueryEventSlug();
    if (querySlug) {
      const idx = state.events.findIndex(e => e.slug === querySlug);
      if (idx >= 0) {
        api.openStories(state.events, idx, 0);
      }
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
