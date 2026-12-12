// =========================================================================
// Rei do Copo — Seção Home "Onde nossos copos já estiveram" (portfolio-home.js)
// Mobile (<768px): Fileira de Stories (76px) -> Visualizador de Stories
// Desktop (>=768px): Line-Up editorial com preview no cursor (apenas hover)
// =========================================================================

(function () {
  'use strict';

  async function initPortfolioHome() {
    const api = window.ReiPortfolio;
    const section = document.getElementById('portfolio-home');
    const rail = document.getElementById('home-stories-rail');
    const lineup = document.getElementById('home-lineup-list');
    const preview = document.getElementById('lineup-cursor-preview');
    const previewImg = preview ? preview.querySelector('img') : null;

    if (!api || !section || !rail || !lineup) return;

    const data = await api.loadPortfolioData();
    const allEvents = data.events || [];
    if (!allEvents.length) {
      section.hidden = true;
      return;
    }

    const featured = allEvents.filter(e => e.featured !== false);
    const list = featured.length ? featured : allEvents;
    const seen = api.getSeenSet();

    // 1. Mobile: Fileira horizontal de Stories
    rail.innerHTML = '';
    list.forEach((ev, idx) => {
      const cover = ev.cover || api.getEventPhotos(ev)[0];
      const imgUrl = api.getPhotoUrl(cover);
      const srcset = api.buildSrcSet(cover);
      const title = api.getEventTitle(ev);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `story-bubble ${seen.has(ev.slug) ? 'is-seen' : ''}`;
      btn.dataset.slug = ev.slug;
      btn.setAttribute('aria-label', `Ver evento ${title}`);
      btn.innerHTML = `
        <span class="story-ring">
          <img
            src="${imgUrl}"
            ${srcset ? `srcset="${srcset}" sizes="76px"` : ''}
            alt="${escapeHtml(title)}"
            width="76"
            height="76"
            ${idx === 0 ? '' : 'loading="lazy"'}
          >
        </span>
        <span class="story-bubble-name">${escapeHtml(title)}</span>
      `;
      btn.addEventListener('click', () => {
        api.openStories(list, idx, 0);
      });
      rail.appendChild(btn);
    });

    // Atualiza anel dourado -> cinza fino quando visto
    document.addEventListener('portfolio:seen', (e) => {
      const slug = e && e.detail && e.detail.slug;
      if (!slug) return;
      const bubble = rail.querySelector(`.story-bubble[data-slug="${CSS.escape(slug)}"]`);
      if (bubble) bubble.classList.add('is-seen');
    });

    // 2. Desktop: Line-Up editorial com imagem acompanhando o cursor (somente desktop hover)
    lineup.innerHTML = '';
    const isDesktopHover = window.matchMedia && window.matchMedia('(hover: hover) and (min-width: 768px)').matches;

    list.forEach((ev, idx) => {
      const cover = ev.cover || api.getEventPhotos(ev)[0];
      const imgUrl = api.getPhotoUrl(cover);
      const title = api.getEventTitle(ev);

      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'lineup-row';
      row.innerHTML = `
        <span class="lineup-name">${escapeHtml(title)}</span>
        <span class="lineup-cat">${escapeHtml(ev.category || '')}</span>
        <span class="lineup-year">${escapeHtml(ev.year || '')}</span>
      `;

      row.addEventListener('click', () => {
        if (preview) preview.classList.remove('is-visible');
        api.openStories(list, idx, 0);
      });

      if (isDesktopHover && preview && previewImg) {
        row.addEventListener('mouseenter', () => {
          previewImg.src = imgUrl;
          previewImg.alt = title;
          preview.classList.add('is-visible');
        });
        row.addEventListener('mousemove', (e) => {
          const x = Math.min(window.innerWidth - 240, e.clientX + 24);
          const y = Math.max(80, Math.min(window.innerHeight - 360, e.clientY - 140));
          preview.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        });
        row.addEventListener('mouseleave', () => {
          preview.classList.remove('is-visible');
        });
      }

      lineup.appendChild(row);
    });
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
    document.addEventListener('DOMContentLoaded', initPortfolioHome);
  } else {
    initPortfolioHome();
  }
})();
