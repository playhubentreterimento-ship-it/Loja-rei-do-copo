// =========================================================================
// Rei do Copo — Gerenciador de Portfólio & Parcerias no /admin (admin-portfolio.js)
// Gera automaticamente WebP em 640px e 1080px para srcset e publica via /api/portfolio
// =========================================================================

(function () {
  'use strict';

  let portfolioData = { events: [], partners: [] };
  let editingEventIndex = null;
  let draftPhotos = []; // { src, src640, src1080, alt, pending640?, pending1080? }
  const recentPreviews = {};

  const el = {
    totalEvents: document.getElementById('total-events'),
    alertSuccess: document.getElementById('pf-alert-success'),
    alertError: document.getElementById('pf-alert-error'),
    formHeading: document.getElementById('pf-form-heading'),
    formEvent: document.getElementById('form-portfolio-event'),
    title: document.getElementById('pf-title'),
    genericTitle: document.getElementById('pf-generic-title'),
    cat: document.getElementById('pf-cat'),
    year: document.getElementById('pf-year'),
    desc: document.getElementById('pf-desc'),
    waMsg: document.getElementById('pf-wa-msg'),
    photosInput: document.getElementById('pf-photos-input'),
    photosDropText: document.getElementById('pf-photos-drop-text'),
    photosList: document.getElementById('pf-photos-list'),
    showClient: document.getElementById('pf-show-client'),
    featured: document.getElementById('pf-featured'),
    btnSaveEvent: document.getElementById('btn-save-event'),
    btnCancelEdit: document.getElementById('btn-cancel-event-edit'),
    eventsBody: document.getElementById('table-events-body'),

    formPartner: document.getElementById('form-portfolio-partner'),
    partnerName: document.getElementById('pf-partner-name'),
    partnerLogo: document.getElementById('pf-partner-logo'),
    partnerAuth: document.getElementById('pf-partner-auth'),
    btnSavePartner: document.getElementById('btn-save-partner'),
    partnersList: document.getElementById('pf-partners-list')
  };

  if (!el.formEvent) return;

  function getSessionKey() {
    return sessionStorage.getItem('admin_key');
  }

  function showMsg(type, text) {
    const box = type === 'success' ? el.alertSuccess : el.alertError;
    if (!box) return;
    box.textContent = text;
    box.style.display = 'block';
    setTimeout(() => { box.style.display = 'none'; }, 5000);
  }

  function slugify(str) {
    return String(str || 'evento')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'evento';
  }

  function resizeToWebP(file, maxWidth) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => {
        const img = new Image();
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxWidth) {
            h = Math.round((h * maxWidth) / w);
            w = maxWidth;
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/webp', 0.84));
        };
        img.onerror = () => reject(new Error('Erro ao decodificar imagem.'));
        img.src = e.target.result;
      };
      reader.onerror = () => reject(new Error('Erro ao ler arquivo.'));
      reader.readAsDataURL(file);
    });
  }

  async function uploadPortfolioImg(dataUrl, key, suffix) {
    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': key
        },
        body: JSON.stringify({ data: dataUrl, folder: 'portfolio', suffix })
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (json && json.path) {
          recentPreviews[json.path] = dataUrl;
          return json.path;
        }
      }
    } catch (e) {}
    return dataUrl;
  }

  async function loadPortfolio() {
    try {
      let res;
      try {
        res = await fetch('/api/portfolio', {
          headers: getSessionKey() ? { 'x-admin-key': getSessionKey() } : {}
        });
        if (!res.ok) throw new Error();
      } catch (e) {
        res = await fetch('/data/portfolio.json');
      }
      const data = await res.json();
      portfolioData = {
        events: Array.isArray(data.events) ? data.events : [],
        partners: Array.isArray(data.partners) ? data.partners : []
      };
    } catch (e) {
      portfolioData = { events: [], partners: [] };
    }
    renderEventsTable();
    renderPartnersList();
  }

  async function savePortfolio(successMsg) {
    const key = getSessionKey();
    if (!key) {
      showMsg('error', 'Faça login novamente para salvar o portfólio.');
      return false;
    }

    try {
      const res = await fetch('/api/portfolio', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': key
        },
        body: JSON.stringify(portfolioData)
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.ok !== true) {
        throw new Error(json.erro || 'Falha ao salvar portfólio.');
      }
      const note = json.published ? ' (Publicado! Em ~30s no ar para todos.)' : '';
      showMsg('success', (successMsg || 'Portfólio salvo!') + note);
      return true;
    } catch (err) {
      showMsg('error', 'Erro ao salvar portfólio: ' + err.message);
      return false;
    }
  }

  function renderDraftPhotos() {
    if (!el.photosList) return;
    el.photosList.innerHTML = '';
    draftPhotos.forEach((ph, idx) => {
      const thumbSrc = ph.pending640 || recentPreviews[ph.src640] || ph.src640 || ph.src || '';
      const row = document.createElement('div');
      row.className = 'color-photo-item';
      row.innerHTML = `
        <img src="${thumbSrc}" alt="Foto ${idx + 1}" class="color-photo-thumb">
        <input type="text" class="color-photo-input" value="${escapeHtml(ph.alt || '')}" placeholder="${idx === 0 ? 'Capa (legenda opcional)' : 'Legenda da foto'}">
        <button type="button" class="btn-remove-color" title="Remover foto">✕</button>
      `;
      row.querySelector('.color-photo-input').addEventListener('input', e => {
        ph.alt = e.target.value;
      });
      row.querySelector('.btn-remove-color').addEventListener('click', () => {
        draftPhotos.splice(idx, 1);
        renderDraftPhotos();
      });
      el.photosList.appendChild(row);
    });
  }

  function resetEventForm() {
    editingEventIndex = null;
    draftPhotos = [];
    el.formEvent.reset();
    if (el.year) el.year.value = String(new Date().getFullYear());
    if (el.showClient) el.showClient.checked = true;
    if (el.featured) el.featured.checked = true;
    if (el.formHeading) el.formHeading.textContent = 'Cadastrar Novo Evento';
    if (el.btnSaveEvent) el.btnSaveEvent.textContent = 'Publicar evento no portfólio';
    if (el.btnCancelEdit) el.btnCancelEdit.hidden = true;
    if (el.photosDropText) el.photosDropText.textContent = 'Clique ou arraste 1 ou várias fotos do evento aqui';
    renderDraftPhotos();
  }

  function startEditEvent(index) {
    const ev = portfolioData.events[index];
    if (!ev) return;
    editingEventIndex = index;
    draftPhotos = (Array.isArray(ev.photos) && ev.photos.length ? ev.photos : (ev.cover ? [ev.cover] : []))
      .map(p => ({ src: p.src, src640: p.src640 || p.src, src1080: p.src1080 || p.src, alt: p.alt || '' }));

    el.title.value = ev.title || '';
    el.genericTitle.value = ev.generic_title || '';
    el.cat.value = ev.category || '';
    el.year.value = ev.year || '';
    el.desc.value = ev.description || '';
    el.waMsg.value = ev.whatsapp_message || '';
    el.showClient.checked = ev.show_client_name !== false;
    el.featured.checked = ev.featured !== false;

    if (el.formHeading) el.formHeading.textContent = `Editando Evento: ${ev.title}`;
    if (el.btnSaveEvent) el.btnSaveEvent.textContent = 'Salvar alterações do evento';
    if (el.btnCancelEdit) el.btnCancelEdit.hidden = false;
    renderDraftPhotos();
    el.formEvent.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderEventsTable() {
    if (!el.eventsBody) return;
    const list = portfolioData.events;
    if (el.totalEvents) el.totalEvents.textContent = String(list.length);
    el.eventsBody.innerHTML = '';

    list.forEach((ev, idx) => {
      const cover = ev.cover || (ev.photos && ev.photos[0]) || {};
      const thumb = recentPreviews[cover.src640] || cover.src640 || cover.src || '';
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>
          <div class="order-controls">
            <button type="button" class="btn-move btn-ev-up" ${idx === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="btn-move btn-ev-down" ${idx === list.length - 1 ? 'disabled' : ''}>↓</button>
          </div>
        </td>
        <td><img src="${thumb}" alt="" class="table-thumb"></td>
        <td>
          <strong>${escapeHtml(ev.title)}</strong>
          <div style="font-size:0.78rem;color:var(--ink-soft);">/portfolio/${escapeHtml(ev.slug)} · ${(ev.photos || []).length} foto(s)</div>
        </td>
        <td>${escapeHtml(ev.category || '—')} · ${escapeHtml(ev.year || '')}</td>
        <td>${ev.show_client_name === false ? '<span style="color:#B8292F;font-weight:600;">Oculto</span>' : 'Visível'}</td>
        <td>
          <div class="table-actions">
            <button type="button" class="btn-edit btn-ev-edit">Editar</button>
            <button type="button" class="btn-delete btn-ev-del">Excluir</button>
          </div>
        </td>
      `;

      tr.querySelector('.btn-ev-up').addEventListener('click', async () => {
        if (idx === 0) return;
        const [item] = portfolioData.events.splice(idx, 1);
        portfolioData.events.splice(idx - 1, 0, item);
        renderEventsTable();
        await savePortfolio('Ordem do portfólio atualizada!');
      });

      tr.querySelector('.btn-ev-down').addEventListener('click', async () => {
        if (idx >= portfolioData.events.length - 1) return;
        const [item] = portfolioData.events.splice(idx, 1);
        portfolioData.events.splice(idx + 1, 0, item);
        renderEventsTable();
        await savePortfolio('Ordem do portfólio atualizada!');
      });

      tr.querySelector('.btn-ev-edit').addEventListener('click', () => startEditEvent(idx));

      tr.querySelector('.btn-ev-del').addEventListener('click', async () => {
        if (!confirm(`Excluir o evento "${ev.title}" do portfólio?`)) return;
        portfolioData.events.splice(idx, 1);
        renderEventsTable();
        await savePortfolio('Evento excluído do portfólio.');
      });

      el.eventsBody.appendChild(tr);
    });
  }

  function renderPartnersList() {
    if (!el.partnersList) return;
    el.partnersList.innerHTML = '';
    portfolioData.partners.forEach((p, idx) => {
      const card = document.createElement('div');
      card.className = 'color-photo-item';
      card.innerHTML = `
        <img src="${recentPreviews[p.logo] || p.logo}" alt="${escapeHtml(p.name)}" class="color-photo-thumb" style="object-fit:contain;background:#fff;padding:4px;">
        <div style="flex:1;min-width:0;">
          <strong style="font-size:0.86rem;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(p.name)}</strong>
          <button type="button" class="btn-toggle-auth" style="font-size:0.76rem;text-decoration:underline;color:${p.authorized ? '#156B35' : '#B8292F'};">
            ${p.authorized ? 'Autorizado ✓' : 'Oculto (não autorizado)'}
          </button>
        </div>
        <button type="button" class="btn-remove-color" title="Remover parceria">✕</button>
      `;

      card.querySelector('.btn-toggle-auth').addEventListener('click', async () => {
        p.authorized = !p.authorized;
        renderPartnersList();
        await savePortfolio('Status da parceria atualizado.');
      });

      card.querySelector('.btn-remove-color').addEventListener('click', async () => {
        if (!confirm(`Remover a parceria "${p.name}"?`)) return;
        portfolioData.partners.splice(idx, 1);
        renderPartnersList();
        await savePortfolio('Parceria removida.');
      });

      el.partnersList.appendChild(card);
    });
  }

  // Eventos de formulário
  if (el.photosInput) {
    el.photosInput.addEventListener('change', async () => {
      const files = Array.from(el.photosInput.files || []);
      if (!files.length) return;
      try {
        if (el.photosDropText) el.photosDropText.textContent = `Gerando WebP 640px e 1080px (${files.length} foto(s))…`;
        for (const f of files) {
          const d640 = await resizeToWebP(f, 640);
          const d1080 = await resizeToWebP(f, 1080);
          const alt = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
          draftPhotos.push({ src: d1080, src640: d640, src1080: d1080, alt, pending640: d640, pending1080: d1080 });
        }
        renderDraftPhotos();
        el.photosInput.value = '';
        if (el.photosDropText) el.photosDropText.textContent = 'Clique ou arraste mais fotos do evento aqui';
      } catch (err) {
        alert('Erro ao otimizar fotos: ' + err.message);
      }
    });
  }

  if (el.btnCancelEdit) {
    el.btnCancelEdit.addEventListener('click', resetEventForm);
  }

  el.formEvent.addEventListener('submit', async e => {
    e.preventDefault();
    if (!draftPhotos.length) {
      alert('Adicione pelo menos 1 foto para o evento.');
      return;
    }
    const key = getSessionKey();
    if (!key) {
      showMsg('error', 'Sessão expirada. Faça login novamente.');
      return;
    }

    const origText = el.btnSaveEvent.textContent;
    try {
      el.btnSaveEvent.disabled = true;
      const uploadedPhotos = [];
      for (let i = 0; i < draftPhotos.length; i++) {
        const ph = draftPhotos[i];
        let u640 = ph.src640;
        let u1080 = ph.src1080;
        if (ph.pending640) {
          el.btnSaveEvent.textContent = `Enviando foto ${i + 1}/${draftPhotos.length} (640w)…`;
          u640 = await uploadPortfolioImg(ph.pending640, key, '640w');
        }
        if (ph.pending1080) {
          el.btnSaveEvent.textContent = `Enviando foto ${i + 1}/${draftPhotos.length} (1080w)…`;
          u1080 = await uploadPortfolioImg(ph.pending1080, key, '1080w');
        }
        uploadedPhotos.push({
          src: u1080,
          src640: u640,
          src1080: u1080,
          alt: (ph.alt || el.title.value || 'Evento Rei do Copo').trim()
        });
      }

      const titleVal = el.title.value.trim();
      const catVal = el.cat.value.trim();
      const yearVal = el.year.value.trim();
      const genericVal = el.genericTitle.value.trim() || `${catVal} ${yearVal}`.trim();

      let slug = editingEventIndex !== null
        ? portfolioData.events[editingEventIndex].slug
        : slugify(`${titleVal}-${yearVal}`);

      if (editingEventIndex === null) {
        let base = slug;
        let n = 2;
        while (portfolioData.events.some(ev => ev.slug === slug)) {
          slug = `${base}-${n++}`;
        }
      }

      const eventObj = {
        slug,
        title: titleVal,
        generic_title: genericVal,
        show_client_name: !!el.showClient.checked,
        category: catVal,
        year: yearVal,
        featured: !!el.featured.checked,
        description: el.desc.value.trim(),
        whatsapp_message: el.waMsg.value.trim(),
        cover: uploadedPhotos[0],
        photos: uploadedPhotos
      };

      if (editingEventIndex !== null) {
        portfolioData.events[editingEventIndex] = eventObj;
      } else {
        portfolioData.events.unshift(eventObj);
      }

      el.btnSaveEvent.textContent = 'Publicando portfólio…';
      const ok = await savePortfolio(editingEventIndex !== null ? 'Evento atualizado!' : 'Evento publicado no portfólio!');
      if (ok) {
        resetEventForm();
        renderEventsTable();
      }
    } catch (err) {
      showMsg('error', 'Erro ao salvar evento: ' + err.message);
    } finally {
      el.btnSaveEvent.disabled = false;
      el.btnSaveEvent.textContent = origText;
    }
  });

  if (el.formPartner) {
    el.formPartner.addEventListener('submit', async e => {
      e.preventDefault();
      const file = el.partnerLogo && el.partnerLogo.files[0];
      if (!file) return;
      const key = getSessionKey();
      if (!key) return;

      try {
        el.btnSavePartner.disabled = true;
        el.btnSavePartner.textContent = 'Enviando logo…';
        const webp = await resizeToWebP(file, 640);
        const path = await uploadPortfolioImg(webp, key, 'partner');
        portfolioData.partners.push({
          id: 'partner-' + Date.now(),
          name: el.partnerName.value.trim(),
          logo: path,
          authorized: !!el.partnerAuth.checked
        });
        const ok = await savePortfolio('Parceria adicionada!');
        if (ok) {
          el.formPartner.reset();
          if (el.partnerAuth) el.partnerAuth.checked = true;
          renderPartnersList();
        }
      } catch (err) {
        showMsg('error', 'Erro ao adicionar parceria: ' + err.message);
      } finally {
        el.btnSavePartner.disabled = false;
        el.btnSavePartner.textContent = 'Adicionar parceria';
      }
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
    document.addEventListener('DOMContentLoaded', loadPortfolio);
  } else {
    loadPortfolio();
  }
})();
