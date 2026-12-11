// =========================================================================
// Lumina Personalizados - Frontend Principal (app.js)
// Zero dependências, vanilla JavaScript de alto desempenho
// =========================================================================

(function () {
  'use strict';

  // --- Estado da Aplicação ---
  const state = {
    store: null,
    cart: [], // { id, name, code, img, qty }
    custom: {}, // { [chave]: { qty, img, label, text } }
    selectedCategory: 'Todos'
  };

  // Integração com a Ficha de Modelos (Linha completa)
  window.addCustom = (chave, { qty, img, label, text }) => {
    const q = Math.max(25, parseInt(qty, 10) || 25);
    if (state.custom[chave]) {
      state.custom[chave].qty += q;
    } else {
      state.custom[chave] = { qty: q, img, label, text };
    }
    saveCartToSession();
    updateCartDisplay();
  };

  // --- Elementos do DOM ---
  const el = {
    navBrandName: document.getElementById('nav-brand-name'),
    footerBrandName: document.getElementById('footer-brand-name'),
    heroVideo: document.getElementById('hero-video'),
    heroPosterFallback: document.getElementById('hero-poster-fallback'),
    catalogFilters: document.getElementById('catalog-filters'),
    productsGrid: document.getElementById('products-grid'),
    btnOpenCart: document.getElementById('btn-open-cart'),
    cartCount: document.getElementById('cart-count'),
    cartDrawer: document.getElementById('cart-drawer'),
    cartDrawerOverlay: document.getElementById('cart-drawer-overlay'),
    btnCloseDrawer: document.getElementById('btn-close-drawer'),
    btnContinueShopping: document.getElementById('btn-continue-shopping'),
    drawerItems: document.getElementById('drawer-items'),
    btnSendWhatsapp: document.getElementById('btn-send-whatsapp')
  };

  // --- Inicialização ---
  async function init() {
    loadCartFromSession();
    setupHeroVideo();
    await loadData();
    renderCatalog();
    setupCartUI();
  }

  // --- Carregamento de Dados (com fallback para arquivo estático) ---
  async function loadData() {
    try {
      let storeRes;
      try {
        storeRes = await fetch('/api/store');
        if (!storeRes.ok) throw new Error('API não disponível');
      } catch (e) {
        storeRes = await fetch('data/store.json');
      }
      state.store = await storeRes.json();

      // Sincroniza com alterações salvas no navegador pelo painel administrativo
      try {
        const localData = localStorage.getItem('reidocopo_store_data');
        if (localData) {
          const parsed = JSON.parse(localData);
          if (parsed && typeof parsed === 'object') {
            if (parsed.brand) state.store.brand = parsed.brand;
            if (parsed.whatsapp) state.store.whatsapp = parsed.whatsapp;
            if (Array.isArray(parsed.products) && parsed.products.length > 0) {
              state.store.products = parsed.products;
            }
          }
        }
      } catch (e) {}

      // Atualiza nome da loja
      if (state.store.brand) {
        if (el.navBrandName) {
          el.navBrandName.innerHTML = `<img src="img/logo-rei-do-copo.png" alt="${escapeHtml(state.store.brand)}" class="nav-brand-logo">`;
        }
        if (el.footerBrandName) {
          el.footerBrandName.innerHTML = `<img src="img/logo-rei-do-copo.png" alt="${escapeHtml(state.store.brand)}" class="footer-brand-logo">`;
        }
        document.title = `${state.store.brand} | Copos, Taças e Squeezes Personalizados`;
      }
    } catch (err) {
      console.error('Erro ao carregar dados:', err);
    }
  }

  // --- Hero Fullscreen com Vídeo Responsivo (Desktop 16:9 / Mobile 9:16) ---
  function setupHeroVideo() {
    const video = el.heroVideo;
    const posterFallback = el.heroPosterFallback;
    if (!video) return;

    const MEDIA = {
      mobile: {
        src: '/video/hero-mobile.mp4',
        poster: '/video/poster-mobile.jpg'
      },
      desktop: {
        src: '/video/hero-desktop.mp4',
        poster: '/video/poster-desktop.jpg'
      }
    };

    const mqPortrait = window.matchMedia('(orientation: portrait)');
    const mqMobileWidth = window.matchMedia('(max-width: 767px)');
    const mqReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function getVariant() {
      // Retrato (iPhone 390x844, Android 360x800, iPad 768x1024) -> vertical 9:16
      // Paisagem (1920x1080, 1366x768, 1024x768, mobile deitado) -> horizontal 16:9
      return mqPortrait.matches ? 'mobile' : 'desktop';
    }

    // Garante atributos obrigatórios (iOS, sem loop, sem controls, sem PiP)
    video.muted = true;
    video.setAttribute('muted', '');
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.disablePictureInPicture = true;
    video.setAttribute('disablepictureinpicture', '');
    video.loop = false;
    video.removeAttribute('loop');
    video.removeAttribute('controls');

    let activeVariant = null;

    function showPosterOnly(variant) {
      const asset = MEDIA[variant];
      video.poster = asset.poster;
      video.pause();
      if (posterFallback) {
        posterFallback.src = asset.poster;
        posterFallback.hidden = false;
      }
    }

    function applyVariant(variant, forceRestart) {
      if (!forceRestart && activeVariant === variant) return;
      activeVariant = variant;
      const asset = MEDIA[variant];

      // Acessibilidade: prefers-reduced-motion exibe apenas o poster, sem tocar/baixar o vídeo
      if (mqReducedMotion.matches) {
        video.removeAttribute('src');
        showPosterOnly(variant);
        return;
      }

      if (posterFallback) {
        posterFallback.src = asset.poster;
        posterFallback.hidden = true;
      }

      video.poster = asset.poster;
      video.src = asset.src;
      video.muted = true;
      video.load();

      const playPromise = video.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.catch(() => {
          // Autoplay bloqueado: mostra o poster do quadro final, sem botão de play
          showPosterOnly(variant);
        });
      }
    }

    // Ao terminar, permanece fixo no último quadro (sem loop, sem reiniciar)
    video.addEventListener('ended', () => {
      video.pause();
    });

    // Seleção inicial ANTES de carregar qualquer mídia
    applyVariant(getVariant(), true);

    // Troca de fonte ao cruzar breakpoint (rotação ou resize) e reinicia uma vez
    const onMediaChange = () => {
      const next = getVariant();
      if (next !== activeVariant) {
        applyVariant(next, true);
      }
    };

    if (typeof mqPortrait.addEventListener === 'function') {
      mqPortrait.addEventListener('change', onMediaChange);
      mqMobileWidth.addEventListener('change', onMediaChange);
    } else if (typeof mqPortrait.addListener === 'function') {
      mqPortrait.addListener(onMediaChange);
      mqMobileWidth.addListener(onMediaChange);
    }

    const onReducedMotionChange = () => {
      applyVariant(getVariant(), true);
    };
    if (typeof mqReducedMotion.addEventListener === 'function') {
      mqReducedMotion.addEventListener('change', onReducedMotionChange);
    }
  }

  // --- Catálogo e Filtros ---
  function renderCatalog() {
    if (!state.store || !Array.isArray(state.store.products)) return;
    renderFilters();
    renderProducts();
  }

  function renderFilters() {
    if (!el.catalogFilters || !state.store) return;
    const categories = ['Todos'];
    state.store.products.forEach(p => {
      if (p.cat && !categories.includes(p.cat)) {
        categories.push(p.cat);
      }
    });

    el.catalogFilters.innerHTML = '';
    categories.forEach(cat => {
      const slug = cat.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-btn chip-${slug} ${state.selectedCategory === cat ? 'active' : ''}`;
      btn.textContent = cat;
      btn.addEventListener('click', () => {
        state.selectedCategory = cat;
        renderFilters();
        renderProducts();
      });
      el.catalogFilters.appendChild(btn);
    });
  }

  function renderProducts() {
    if (!el.productsGrid || !state.store) return;
    const filtered = state.store.products.filter(p => {
      return state.selectedCategory === 'Todos' || p.cat === state.selectedCategory;
    });

    el.productsGrid.innerHTML = '';

    filtered.forEach(prod => {
      const catSlug = (prod.cat || 'outros').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      const card = document.createElement('article');
      card.className = `product-card cat-${catSlug}`;

      const colorPhotos = Array.isArray(prod.colors) ? prod.colors.filter(c => c && c.img) : [];
      const sizeTexts = Array.isArray(prod.sizeOptions) ? prod.sizeOptions.filter(Boolean) : [];
      const colorTexts = Array.isArray(prod.colorOptions) ? prod.colorOptions.filter(Boolean) : [];

      const sizesHtml = sizeTexts.length > 0
        ? `
          <div class="product-color-texts" aria-label="Escolha a capacidade">
            <span class="product-colors-label">Escolha a capacidade:</span>
            <div class="color-text-chips">
              ${sizeTexts.map((sz, idx) => `<button type="button" class="color-text-chip size-option-chip ${idx === 0 ? 'active' : ''}" data-size="${escapeHtml(sz)}">${escapeHtml(sz)}</button>`).join('')}
            </div>
          </div>
        `
        : '';

      const galleryHtml = colorPhotos.length > 0
        ? `
          <div class="product-color-photos" aria-label="Fotos das cores disponíveis">
            <span class="product-colors-label">Fotos das cores:</span>
            <div class="color-thumbs-row">
              <button type="button" class="color-thumb-btn active" data-img="${escapeHtml(prod.img)}" data-name="" title="Foto principal">
                <img src="${prod.img}" alt="Principal" loading="lazy">
              </button>
              ${colorPhotos.map((c, idx) => `
                <button type="button" class="color-thumb-btn" data-img="${escapeHtml(c.img)}" data-name="${escapeHtml(c.name || '')}" data-cidx="${idx}" title="${escapeHtml(c.name || 'Cor ' + (idx + 1))}">
                  <img src="${c.img}" alt="${escapeHtml(c.name || 'Cor ' + (idx + 1))}" loading="lazy">
                </button>
              `).join('')}
              <button type="button" class="color-zoom-btn" title="Ver fotos das cores ampliadas" aria-label="Ampliar fotos das cores">Ampliar</button>
            </div>
          </div>
        `
        : '';

      const textColorsHtml = colorTexts.length > 0
        ? `
          <div class="product-color-texts" aria-label="Cores disponíveis">
            <span class="product-colors-label">Cores disponíveis:</span>
            <div class="color-text-chips">
              ${colorTexts.map(c => `<button type="button" class="color-text-chip" data-color="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('')}
            </div>
          </div>
        `
        : '';

      card.innerHTML = `
        <div class="product-thumb-wrap thumb-cat-${catSlug}">
          <img src="${prod.img}" alt="${escapeHtml(prod.name)}" class="product-thumb" loading="lazy">
        </div>
        <div class="product-cat cat-tag-${catSlug}">${escapeHtml(prod.cat || 'Personalizado')}</div>
        <h3 class="product-name">${escapeHtml(prod.name)}</h3>
        <p class="product-desc">${escapeHtml(prod.desc || '')}</p>
        ${sizesHtml}
        ${galleryHtml}
        ${textColorsHtml}
        ${prod.modelo ? `<button type="button" class="btn-ver-modelo" data-ver="${escapeHtml(prod.modelo)}">Ver cores e medidas →</button>` : ''}
        <div class="product-actions">
          <div class="qty-control" role="group" aria-label="Quantidade">
            <button type="button" class="qty-btn btn-minus" aria-label="Diminuir quantidade">−</button>
            <input type="number" class="qty-input" value="25" min="25" step="5" aria-label="Quantidade em unidades (mínimo 25)">
            <button type="button" class="qty-btn btn-plus" aria-label="Aumentar quantidade">+</button>
          </div>
          <button type="button" class="btn-add">
            <span>Adicionar</span>
          </button>
        </div>
      `;

      let selectedSize = sizeTexts.length > 0 ? sizeTexts[0] : '';
      let selectedColor = '';
      let selectedImg = prod.img;
      let activePhotoIdx = 0;

      const mainThumb = card.querySelector('.product-thumb');
      const thumbBtns = Array.from(card.querySelectorAll('.color-thumb-btn'));
      const sizeChips = card.querySelectorAll('.size-option-chip');
      const textChips = Array.from(card.querySelectorAll('.color-text-chip:not(.size-option-chip)'));

      const normColor = (str) => (str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

      function findBestMatch(candidates, getLabel, targetLabel) {
        const target = normColor(targetLabel);
        if (!target) return null;

        // 1. Correspondência exata (ignorando acentos e maiúsculas)
        let exact = candidates.find(item => normColor(getLabel(item)) === target);
        if (exact) return exact;

        // 2. Correspondência parcial (ex.: nome do arquivo contém o nome da cor)
        const targetTokens = target.split(' ').filter(Boolean);
        let best = null;
        let bestScore = -1;

        candidates.forEach(item => {
          const cand = normColor(getLabel(item));
          if (!cand) return;
          const candTokens = cand.split(' ').filter(Boolean);

          const allTargetInCand = targetTokens.every(t => candTokens.includes(t));
          const allCandInTarget = candTokens.every(t => targetTokens.includes(t));
          const contains = cand.includes(target) || target.includes(cand);

          if (allTargetInCand || allCandInTarget || contains) {
            const shared = targetTokens.filter(t => candTokens.includes(t)).length;
            const diff = Math.abs(cand.length - target.length);
            const score = (allTargetInCand ? 100 : 0) + shared * 20 - diff * 0.2;
            if (score > bestScore) {
              bestScore = score;
              best = item;
            }
          }
        });

        return best;
      }

      function activatePhotoThumb(btn) {
        if (!btn) return;
        const idx = thumbBtns.indexOf(btn);
        thumbBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activePhotoIdx = idx >= 0 ? idx : 0;
        selectedImg = btn.dataset.img || prod.img;
        if (mainThumb) mainThumb.src = selectedImg;
      }

      sizeChips.forEach(chip => {
        chip.addEventListener('click', () => {
          sizeChips.forEach(ch => ch.classList.remove('active'));
          chip.classList.add('active');
          selectedSize = chip.dataset.size || '';
        });
      });

      thumbBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          activatePhotoThumb(btn);
          const photoName = (btn.dataset.name || '').trim();
          if (photoName) {
            selectedColor = photoName;
            const matchedChip = findBestMatch(textChips, ch => ch.dataset.color, photoName);
            textChips.forEach(ch => ch.classList.toggle('active', ch === matchedChip));
            if (matchedChip && matchedChip.dataset.color) {
              selectedColor = matchedChip.dataset.color;
            }
          } else {
            selectedColor = '';
            textChips.forEach(ch => ch.classList.remove('active'));
          }
        });
      });

      const zoomBtn = card.querySelector('.color-zoom-btn');
      if (zoomBtn) {
        zoomBtn.addEventListener('click', () => {
          openColorsLightbox(prod, activePhotoIdx);
        });
      }

      textChips.forEach(chip => {
        chip.addEventListener('click', () => {
          const isAlready = chip.classList.contains('active');
          textChips.forEach(ch => ch.classList.remove('active'));
          if (isAlready) {
            selectedColor = '';
            if (thumbBtns[0]) activatePhotoThumb(thumbBtns[0]);
          } else {
            chip.classList.add('active');
            selectedColor = chip.dataset.color || '';
            const namedThumbs = thumbBtns.filter(b => (b.dataset.name || '').trim().length > 0);
            const matchedThumb = findBestMatch(namedThumbs, b => b.dataset.name, selectedColor);
            if (matchedThumb) {
              activatePhotoThumb(matchedThumb);
            }
          }
        });
      });

      const input = card.querySelector('.qty-input');
      const btnMinus = card.querySelector('.btn-minus');
      const btnPlus = card.querySelector('.btn-plus');
      const btnAdd = card.querySelector('.btn-add');

      btnMinus.addEventListener('click', () => {
        let val = parseInt(input.value, 10) || 25;
        val = Math.max(25, val - 5);
        input.value = val;
      });

      btnPlus.addEventListener('click', () => {
        let val = parseInt(input.value, 10) || 25;
        val += 5;
        input.value = val;
      });

      const enforceMin25 = () => {
        let val = parseInt(input.value, 10);
        if (isNaN(val) || val < 25) val = 25;
        input.value = val;
      };
      input.addEventListener('change', enforceMin25);
      input.addEventListener('blur', enforceMin25);

      btnAdd.addEventListener('click', () => {
        const qty = Math.max(25, parseInt(input.value, 10) || 25);
        addToCart(prod, qty, selectedColor, selectedImg, selectedSize);

        // Feedback de botão "Adicionado" por 1,2 s
        btnAdd.innerHTML = '<span>Adicionado ✓</span>';
        btnAdd.classList.add('added');
        setTimeout(() => {
          btnAdd.innerHTML = '<span>Adicionar</span>';
          btnAdd.classList.remove('added');
        }, 1200);
      });

      const btnVer = card.querySelector('.btn-ver-modelo');
      if (btnVer) {
        btnVer.addEventListener('click', () => {
          if (typeof window.openModelo === 'function') {
            window.openModelo(btnVer.dataset.ver);
          }
        });
      }

      el.productsGrid.appendChild(card);
    });
  }

  // --- Lightbox para ampliar fotos das cores disponíveis ---
  let colorsLightboxEl = null;
  function openColorsLightbox(prod, initialIdx) {
    const photos = [{ name: prod.name + ' (Principal)', img: prod.img }];
    if (Array.isArray(prod.colors)) {
      prod.colors.forEach((c, i) => {
        if (c && c.img) photos.push({ name: c.name || `Cor ${i + 1}`, img: c.img });
      });
    }

    if (!colorsLightboxEl) {
      colorsLightboxEl = document.createElement('div');
      colorsLightboxEl.className = 'colors-lightbox';
      colorsLightboxEl.setAttribute('role', 'dialog');
      colorsLightboxEl.setAttribute('aria-modal', 'true');
      colorsLightboxEl.innerHTML = `
        <div class="colors-lightbox-box">
          <div class="colors-lightbox-head">
            <h3 class="colors-lightbox-title"></h3>
            <button type="button" class="colors-lightbox-close" aria-label="Fechar galeria">✕</button>
          </div>
          <div class="colors-lightbox-stage">
            <img class="colors-lightbox-main" alt="">
            <p class="colors-lightbox-caption"></p>
          </div>
          <div class="colors-lightbox-thumbs"></div>
        </div>
      `;
      colorsLightboxEl.addEventListener('click', e => {
        if (e.target === colorsLightboxEl) colorsLightboxEl.hidden = true;
      });
      colorsLightboxEl.querySelector('.colors-lightbox-close').addEventListener('click', () => {
        colorsLightboxEl.hidden = true;
      });
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && colorsLightboxEl && !colorsLightboxEl.hidden) {
          colorsLightboxEl.hidden = true;
        }
      });
      document.body.appendChild(colorsLightboxEl);
    }

    const titleEl = colorsLightboxEl.querySelector('.colors-lightbox-title');
    const mainImg = colorsLightboxEl.querySelector('.colors-lightbox-main');
    const captionEl = colorsLightboxEl.querySelector('.colors-lightbox-caption');
    const thumbsWrap = colorsLightboxEl.querySelector('.colors-lightbox-thumbs');

    titleEl.textContent = `${prod.name} — Cores disponíveis`;
    thumbsWrap.innerHTML = '';

    function selectPhoto(i) {
      const idx = Math.max(0, Math.min(photos.length - 1, i));
      mainImg.src = photos[idx].img;
      mainImg.alt = photos[idx].name;
      captionEl.textContent = photos[idx].name;
      thumbsWrap.querySelectorAll('button').forEach((b, bi) => b.classList.toggle('active', bi === idx));
    }

    photos.forEach((ph, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'colors-lightbox-thumb';
      b.innerHTML = `<img src="${ph.img}" alt="${escapeHtml(ph.name)}"><span>${escapeHtml(ph.name)}</span>`;
      b.addEventListener('click', () => selectPhoto(idx));
      thumbsWrap.appendChild(b);
    });

    selectPhoto(initialIdx || 0);
    colorsLightboxEl.hidden = false;
  }

  // --- Gaveta do Pedido (Cart Drawer) ---
  function setupCartUI() {
    if (el.btnOpenCart) {
      el.btnOpenCart.addEventListener('click', openCartDrawer);
    }
    if (el.btnCloseDrawer) {
      el.btnCloseDrawer.addEventListener('click', closeCartDrawer);
    }
    if (el.btnContinueShopping) {
      el.btnContinueShopping.addEventListener('click', closeCartDrawer);
    }
    if (el.cartDrawerOverlay) {
      el.cartDrawerOverlay.addEventListener('click', closeCartDrawer);
    }
    if (el.btnSendWhatsapp) {
      el.btnSendWhatsapp.addEventListener('click', sendOrderViaWhatsapp);
    }

    // Gerenciador das opções de urgência
    const urgencyInputs = document.querySelectorAll('input[name="order-urgency"]');
    urgencyInputs.forEach(input => {
      input.addEventListener('change', () => {
        document.querySelectorAll('.urgency-card').forEach(card => card.classList.remove('active'));
        const parentCard = input.closest('.urgency-card');
        if (parentCard) parentCard.classList.add('active');
      });
    });

    updateCartDisplay();
  }

  function openCartDrawer() {
    if (el.cartDrawer) el.cartDrawer.classList.add('open');
    if (el.cartDrawerOverlay) el.cartDrawerOverlay.classList.add('open');
  }

  function closeCartDrawer() {
    if (el.cartDrawer) el.cartDrawer.classList.remove('open');
    if (el.cartDrawerOverlay) el.cartDrawerOverlay.classList.remove('open');
  }

  function addToCart(prod, qty, colorName, imgSrc, sizeName) {
    qty = Math.max(25, parseInt(qty, 10) || 25);
    const cleanSize = (sizeName || '').trim();
    const cleanColor = (colorName || '').trim();
    const cartKey = [prod.id, cleanSize.toLowerCase(), cleanColor.toLowerCase()].filter(Boolean).join('::');

    const parts = [prod.name];
    if (cleanSize) parts.push(`(${cleanSize})`);
    if (cleanColor) parts.push(`— Cor: ${cleanColor}`);
    const displayName = parts.join(' ');

    const existing = state.cart.find(item => item.id === cartKey);
    if (existing) {
      existing.qty += qty;
    } else {
      state.cart.push({
        id: cartKey,
        name: displayName,
        code: prod.id,
        img: imgSrc || prod.img,
        qty: qty
      });
    }
    saveCartToSession();
    updateCartDisplay();
  }

  function updateCartDisplay() {
    const cartCount = state.cart.reduce((sum, i) => sum + i.qty, 0);
    const customCount = Object.values(state.custom || {}).reduce((sum, i) => sum + i.qty, 0);
    const totalItems = cartCount + customCount;
    if (el.cartCount) el.cartCount.textContent = totalItems;

    if (!el.drawerItems) return;

    const hasCart = state.cart.length > 0;
    const hasCustom = Object.keys(state.custom || {}).length > 0;

    if (!hasCart && !hasCustom) {
      el.drawerItems.innerHTML = `
        <div class="drawer-empty">
          <p>Seu pedido está vazio.</p>
          <p style="margin-top: 8px; font-size: 0.85rem; opacity: 0.7;">
            Navegue pelo catálogo para escolher seus modelos prediletos!
          </p>
        </div>
      `;
      if (el.btnSendWhatsapp) el.btnSendWhatsapp.disabled = true;
      return;
    }

    if (el.btnSendWhatsapp) el.btnSendWhatsapp.disabled = false;
    el.drawerItems.innerHTML = '';

    // Itens padrão do catálogo e vitrine
    state.cart.forEach(item => {
      const itemEl = document.createElement('div');
      itemEl.className = 'cart-item';
      itemEl.innerHTML = `
        <img src="${item.img}" alt="${escapeHtml(item.name)}" class="cart-item-img">
        <div class="cart-item-info">
          <span class="cart-item-name">${escapeHtml(item.name)}</span>
          <span class="cart-item-code">Cód. ${escapeHtml(item.code)}</span>
          <div class="cart-item-qty">
            <button type="button" class="btn-item-minus" aria-label="Diminuir">−</button>
            <span>${item.qty} un.</span>
            <button type="button" class="btn-item-plus" aria-label="Aumentar">+</button>
          </div>
        </div>
        <button type="button" class="btn-remove-item" title="Remover item" aria-label="Remover">✕</button>
      `;

      itemEl.querySelector('.btn-item-minus').addEventListener('click', () => {
        item.qty = Math.max(25, item.qty - 5);
        saveCartToSession();
        updateCartDisplay();
      });

      itemEl.querySelector('.btn-item-plus').addEventListener('click', () => {
        item.qty += 5;
        saveCartToSession();
        updateCartDisplay();
      });

      itemEl.querySelector('.btn-remove-item').addEventListener('click', () => {
        state.cart = state.cart.filter(i => i.id !== item.id);
        saveCartToSession();
        updateCartDisplay();
      });

      el.drawerItems.appendChild(itemEl);
    });

    // Itens personalizados da Linha Completa (Ficha de modelos)
    Object.keys(state.custom || {}).forEach(k => {
      const c = state.custom[k];
      const itemEl = document.createElement('div');
      itemEl.className = 'cart-item cart-item-custom';
      itemEl.innerHTML = `
        <img src="${c.img}" alt="${escapeHtml(c.label)}" class="cart-item-img">
        <div class="cart-item-info">
          <span class="cart-item-name">${escapeHtml(c.label)}</span>
          <div class="cart-item-qty">
            <button type="button" class="btn-item-minus" data-cu="${escapeHtml(k)}" aria-label="Diminuir">−</button>
            <span>${c.qty} un.</span>
            <button type="button" class="btn-item-plus" data-cu="${escapeHtml(k)}" aria-label="Aumentar">+</button>
          </div>
        </div>
        <button type="button" class="btn-remove-item" data-cr="${escapeHtml(k)}" title="Remover item" aria-label="Remover">✕</button>
      `;

      itemEl.querySelector('.btn-item-minus').addEventListener('click', () => {
        c.qty = Math.max(25, c.qty - 5);
        saveCartToSession();
        updateCartDisplay();
      });

      itemEl.querySelector('.btn-item-plus').addEventListener('click', () => {
        c.qty += 5;
        saveCartToSession();
        updateCartDisplay();
      });

      itemEl.querySelector('.btn-remove-item').addEventListener('click', () => {
        delete state.custom[k];
        saveCartToSession();
        updateCartDisplay();
      });

      el.drawerItems.appendChild(itemEl);
    });
  }

  // --- Envio do Pedido via WhatsApp ---
  function sendOrderViaWhatsapp() {
    const hasCart = state.cart && state.cart.length > 0;
    const hasCustom = state.custom && Object.keys(state.custom).length > 0;
    if ((!hasCart && !hasCustom) || !state.store) return;

    const whatsappDigits = (state.store.whatsapp || '').replace(/\D/g, '');
    if (!whatsappDigits) {
      alert('Número de WhatsApp da loja não configurado.');
      return;
    }

    const urgencyInput = document.querySelector('input[name="order-urgency"]:checked');
    const isUrgent = urgencyInput && urgencyInput.value === 'urgente';
    const urgencyText = isUrgent
      ? '⚡ *Prazo:* Pedido com urgência (taxa adicional)'
      : '📦 *Prazo:* Pedido normal sem urgência (não cobra adicional)';

    let text = 'Olá! Quero fazer um orçamento destes itens:\n\n';
    state.cart.forEach(item => {
      text += `• ${item.name} (cód. ${item.code}): ${item.qty} un.\n`;
    });
    Object.values(state.custom || {}).forEach(c => {
      text += `• ${c.text}: ${c.qty} un.\n`;
    });
    text += `\n${urgencyText}\n`;
    text += '\nPode me enviar a foto e os valores?';

    const url = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  // --- Persistência de Sessão do Carrinho ---
  function saveCartToSession() {
    try {
      sessionStorage.setItem('lumina_cart', JSON.stringify(state.cart));
      sessionStorage.setItem('lumina_custom', JSON.stringify(state.custom));
    } catch (e) {}
  }

  function loadCartFromSession() {
    try {
      const saved = sessionStorage.getItem('lumina_cart');
      if (saved) {
        state.cart = JSON.parse(saved);
        if (Array.isArray(state.cart)) {
          state.cart.forEach(item => {
            if (!item.qty || item.qty < 25) item.qty = 25;
          });
        }
      }
      const savedCustom = sessionStorage.getItem('lumina_custom');
      if (savedCustom) {
        state.custom = JSON.parse(savedCustom) || {};
        Object.values(state.custom).forEach(c => {
          if (!c.qty || c.qty < 25) c.qty = 25;
        });
      }
    } catch (e) {}
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Inicia tudo no carregamento do DOM
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
