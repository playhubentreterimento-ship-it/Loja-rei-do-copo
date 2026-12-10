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
    aberturaSection: document.getElementById('abertura'),
    aberturaVideo: document.getElementById('abertura-video'),
    aberturaPlayBtn: document.getElementById('abertura-play-btn'),
    aberturaReplayBtn: document.getElementById('abertura-replay-btn'),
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
    setupAbertura();
    hero();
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

  // --- Segunda Dobra: Vídeo de Abertura com Textos Sincronizados ---
  function setupAbertura() {
    const section = el.aberturaSection;
    const video = el.aberturaVideo;
    if (!section || !video) return;

    const playBtn = el.aberturaPlayBtn;
    const replayBtn = el.aberturaReplayBtn;
    const steps = Array.from(section.querySelectorAll('.abertura-step'));
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Garante atributos obrigatórios para iOS
    video.muted = true;
    video.setAttribute('muted', '');
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.loop = false;
    video.removeAttribute('loop');
    video.removeAttribute('controls');

    let currentStep = -1;

    function setActiveStep(stepIdx) {
      if (stepIdx === currentStep) return;
      currentStep = stepIdx;
      steps.forEach((stepEl, idx) => {
        stepEl.classList.toggle('is-active', idx === stepIdx);
      });
    }

    function syncCopyToTime(t) {
      if (t < 1.8) {
        setActiveStep(0);
      } else if (t < 3.8) {
        setActiveStep(1);
      } else {
        setActiveStep(2);
      }
    }

    // prefers-reduced-motion: não toca o vídeo; exibe poster + texto final com CTA
    if (reducedMotion) {
      video.pause();
      if (playBtn) playBtn.hidden = true;
      if (replayBtn) replayBtn.hidden = true;
      setActiveStep(2);
      return;
    }

    let hasStarted = false;
    let hasEnded = false;
    let isPlaying = false;
    let pausedByTabHidden = false;
    let vfcId = null;

    function cancelFrameSync() {
      if (vfcId !== null && typeof video.cancelVideoFrameCallback === 'function') {
        video.cancelVideoFrameCallback(vfcId);
      }
      vfcId = null;
    }

    function startFrameSync() {
      if (typeof video.requestVideoFrameCallback !== 'function') return;
      cancelFrameSync();
      const tick = (_now, metadata) => {
        const t = metadata && typeof metadata.mediaTime === 'number'
          ? metadata.mediaTime
          : video.currentTime;
        syncCopyToTime(t);
        if (!video.paused && !video.ended) {
          vfcId = video.requestVideoFrameCallback(tick);
        } else {
          vfcId = null;
        }
      };
      vfcId = video.requestVideoFrameCallback(tick);
    }

    function playFromStart() {
      hasStarted = true;
      hasEnded = false;
      pausedByTabHidden = false;
      if (replayBtn) replayBtn.hidden = true;
      if (playBtn) playBtn.hidden = true;

      try {
        video.currentTime = 0;
      } catch (e) {}

      video.muted = true;
      syncCopyToTime(0);

      const playPromise = video.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.then(() => {
          isPlaying = true;
          if (playBtn) playBtn.hidden = true;
          startFrameSync();
        }).catch(() => {
          // Fallback quando autoplay é bloqueado (ex.: modo economia de bateria no iPhone)
          isPlaying = false;
          hasStarted = false;
          cancelFrameSync();
          setActiveStep(-1);
          if (playBtn) playBtn.hidden = false;
        });
      } else {
        isPlaying = true;
        startFrameSync();
      }
    }

    video.addEventListener('timeupdate', () => {
      if (hasStarted && !hasEnded) {
        syncCopyToTime(video.currentTime);
      }
    });

    video.addEventListener('ended', () => {
      isPlaying = false;
      hasEnded = true;
      pausedByTabHidden = false;
      cancelFrameSync();
      setActiveStep(2);
      if (replayBtn) replayBtn.hidden = false;
    });

    if (playBtn) {
      playBtn.addEventListener('click', () => {
        playFromStart();
      });
    }

    if (replayBtn) {
      replayBtn.addEventListener('click', () => {
        playFromStart();
      });
    }

    // Pausa se a aba ficar inativa e retoma apenas se ainda estava no meio da reprodução
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (isPlaying && !video.paused && !hasEnded) {
          pausedByTabHidden = true;
          isPlaying = false;
          cancelFrameSync();
          video.pause();
        }
      } else {
        if (pausedByTabHidden && hasStarted && !hasEnded) {
          pausedByTabHidden = false;
          const p = video.play();
          if (p && typeof p.then === 'function') {
            p.then(() => {
              isPlaying = true;
              startFrameSync();
            }).catch(() => {});
          } else {
            isPlaying = true;
            startFrameSync();
          }
        }
      }
    });

    // Inicia automaticamente UMA vez quando 60% da seção estiver visível
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting && entry.intersectionRatio >= 0.6 && !hasStarted && !hasEnded) {
          playFromStart();
        }
      }, { threshold: [0.6] });
      observer.observe(section);
    } else {
      playFromStart();
    }
  }

  // --- Vídeo em loop no Topo (substitui a taça estática) ---
  function hero() {
    const heroSection = document.getElementById('hero') || document.getElementById('topo');
    if (!heroSection) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let v = heroSection.querySelector('.hv');

    if (!v) {
      v = document.createElement('video');
      v.className = 'hv';
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.preload = 'metadata';
      v.poster = 'video/hero-poster.jpg';
      v.setAttribute('aria-hidden', 'true');
      v.setAttribute('tabindex', '-1');
      if (!reduce) v.autoplay = true;

      v.innerHTML = `
        <source src="video/hero.webm" type="video/webm">
        <source src="video/hero.mp4" type="video/mp4">
      `;
      heroSection.appendChild(v);
    }

    v.muted = true;
    if (!reduce) {
      v.play().catch(() => {});
    } else {
      v.removeAttribute('autoplay');
      v.pause();
    }

    // Economiza bateria: pausa quando o topo sai da tela e reproduz ao voltar
    if (window.IntersectionObserver) {
      new IntersectionObserver(([entry]) => {
        if (reduce) return;
        if (entry.isIntersecting) {
          v.play().catch(() => {});
        } else {
          v.pause();
        }
      }, { threshold: 0.05 }).observe(heroSection);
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

      card.innerHTML = `
        <div class="product-thumb-wrap thumb-cat-${catSlug}">
          <img src="${prod.img}" alt="${escapeHtml(prod.name)}" class="product-thumb" loading="lazy">
        </div>
        <div class="product-cat cat-tag-${catSlug}">${escapeHtml(prod.cat || 'Personalizado')}</div>
        <h3 class="product-name">${escapeHtml(prod.name)}</h3>
        <p class="product-desc">${escapeHtml(prod.desc || '')}</p>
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
        addToCart(prod, qty);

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

  function addToCart(prod, qty) {
    qty = Math.max(25, parseInt(qty, 10) || 25);
    const existing = state.cart.find(item => item.id === prod.id);
    if (existing) {
      existing.qty += qty;
    } else {
      state.cart.push({
        id: prod.id,
        name: prod.name,
        code: prod.id,
        img: prod.img,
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
