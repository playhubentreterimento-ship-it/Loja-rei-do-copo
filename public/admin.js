// =========================================================================
// Lumina Personalizados - Painel Administrativo (admin.js)
// Zero dependências, vanilla JavaScript de alto padrão
// Suporte a login em servidor Node e hospedagem estática, e redefinição de senha
// =========================================================================

(function () {
  'use strict';

  const DEFAULT_KEY = 'troque-esta-senha';
  let currentStore = null;
  let optimizedImageDataUrl = null;
  let draggedIndex = null;
  let editingIndex = null;
  let editOptimizedImageDataUrl = null;
  let newColorPhotos = [];
  let editColorPhotos = [];
  const recentUploads = {};

  const el = {
    loginModal: document.getElementById('login-modal'),
    loginView: document.getElementById('login-view'),
    resetView: document.getElementById('reset-view'),
    formLogin: document.getElementById('form-login'),
    adminPass: document.getElementById('admin-pass'),
    loginError: document.getElementById('login-error'),
    loginSuccess: document.getElementById('login-success'),
    btnShowReset: document.getElementById('btn-show-reset'),
    btnBackToLogin: document.getElementById('btn-back-to-login'),
    formReset: document.getElementById('form-reset'),
    newPassReset: document.getElementById('new-pass-reset'),
    confirmPassReset: document.getElementById('confirm-pass-reset'),
    resetError: document.getElementById('reset-error'),

    adminContent: document.getElementById('admin-content'),
    btnLogout: document.getElementById('btn-logout'),
    alertSuccess: document.getElementById('alert-success'),
    alertError: document.getElementById('alert-error'),

    formSettings: document.getElementById('form-settings'),
    storeBrand: document.getElementById('store-brand'),
    storeWhatsapp: document.getElementById('store-whatsapp'),

    formNewProduct: document.getElementById('form-new-product'),
    prodName: document.getElementById('prod-name'),
    prodCat: document.getElementById('prod-cat'),
    catsList: document.getElementById('cats-list'),
    prodDesc: document.getElementById('prod-desc'),
    prodPhoto: document.getElementById('prod-photo'),
    previewImg: document.getElementById('preview-img'),
    dropzoneText: document.getElementById('dropzone-text'),
    prodSizesText: document.getElementById('prod-sizes-text'),
    prodColorsText: document.getElementById('prod-colors-text'),
    prodColorPhotos: document.getElementById('prod-color-photos'),
    newColorsDropzoneText: document.getElementById('new-colors-dropzone-text'),
    newColorsList: document.getElementById('new-colors-list'),
    prodFeat: document.getElementById('prod-feat'),
    btnSaveProd: document.getElementById('btn-save-prod'),

    totalProds: document.getElementById('total-prods'),
    tableProductsBody: document.getElementById('table-products-body'),
    btnExportStore: document.getElementById('btn-export-store'),
    staticModeBanner: document.getElementById('static-mode-banner'),

    editModal: document.getElementById('edit-modal'),
    formEditProduct: document.getElementById('form-edit-product'),
    editProdName: document.getElementById('edit-prod-name'),
    editProdCat: document.getElementById('edit-prod-cat'),
    editProdId: document.getElementById('edit-prod-id'),
    editProdModelo: document.getElementById('edit-prod-modelo'),
    editProdDesc: document.getElementById('edit-prod-desc'),
    editProdPhoto: document.getElementById('edit-prod-photo'),
    editPreviewImg: document.getElementById('edit-preview-img'),
    editDropzoneText: document.getElementById('edit-dropzone-text'),
    editProdSizesText: document.getElementById('edit-prod-sizes-text'),
    editProdColorsText: document.getElementById('edit-prod-colors-text'),
    editColorPhotos: document.getElementById('edit-color-photos'),
    editColorsDropzoneText: document.getElementById('edit-colors-dropzone-text'),
    editColorsList: document.getElementById('edit-colors-list'),
    editProdFeat: document.getElementById('edit-prod-feat'),
    btnSaveEdit: document.getElementById('btn-save-edit'),
    btnCloseEdit: document.getElementById('btn-close-edit'),
    btnCancelEdit: document.getElementById('btn-cancel-edit'),

    formChangePass: document.getElementById('form-change-pass'),
    newPassField: document.getElementById('new-pass-field'),
    confirmPassField: document.getElementById('confirm-pass-field')
  };

  // --- Gerenciamento de Senha Local / Sessão ---
  function getLocalPassword() {
    return localStorage.getItem('lumina_admin_password') || DEFAULT_KEY;
  }

  function setLocalPassword(newPass) {
    localStorage.setItem('lumina_admin_password', newPass);
  }

  function getSessionKey() {
    return sessionStorage.getItem('admin_key');
  }

  function setSessionKey(key) {
    sessionStorage.setItem('admin_key', key);
  }

  function removeSessionKey() {
    sessionStorage.removeItem('admin_key');
  }

  // --- Inicialização ---
  async function init() {
    setupEvents();
    setupEyeToggles();

    const key = getSessionKey();
    if (key) {
      const ok = await verifyAndLoad(key);
      if (ok) {
        showAdmin();
      } else {
        removeSessionKey();
        showLogin();
      }
    } else {
      showLogin();
    }
  }

  function showLogin() {
    if (el.loginModal) el.loginModal.style.display = 'flex';
    if (el.loginView) el.loginView.style.display = 'block';
    if (el.resetView) el.resetView.style.display = 'none';
    if (el.adminContent) el.adminContent.style.display = 'none';
  }

  function showAdmin() {
    if (el.loginModal) el.loginModal.style.display = 'none';
    if (el.adminContent) el.adminContent.style.display = 'block';
  }

  function showMessage(type, text) {
    const box = type === 'success' ? el.alertSuccess : el.alertError;
    if (!box) return;
    box.textContent = text;
    box.style.display = 'block';
    setTimeout(() => {
      box.style.display = 'none';
    }, 4500);
  }

  // --- Botão de Olho (👁) para Ver/Ocultar Senha ---
  function setupEyeToggles() {
    document.querySelectorAll('.btn-toggle-eye').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-target');
        const input = document.getElementById(targetId);
        if (!input) return;
        if (input.type === 'password') {
          input.type = 'text';
          btn.textContent = '🔒';
        } else {
          input.type = 'password';
          btn.textContent = '👁';
        }
      });
    });
  }

  // --- Verificação e Login ---
  async function verifyPassword(password) {
    // 1. Tenta validar no backend via /api/login
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      if (res.ok) {
        setLocalPassword(password);
        return true;
      }
      if (res.status === 401) {
        return false;
      }
    } catch (e) {
      // Backend inacessível (ex: hospedagem estática pura na Vercel)
    }

    // 2. Fallback: valida contra a senha armazenada localmente
    const expected = getLocalPassword();
    return password === expected;
  }

  async function verifyAndLoad(key) {
    const isValid = await verifyPassword(key);
    if (!isValid) return false;

    // Carrega dados da loja
    try {
      let res;
      try {
        res = await fetch('/api/store', {
          headers: { 'x-admin-key': key }
        });
        if (!res.ok) throw new Error();
      } catch (e) {
        res = await fetch('data/store.json');
      }
      currentStore = await res.json();

      // Sincroniza com alterações salvas no navegador (modo estático Vercel)
      try {
        const localData = localStorage.getItem('reidocopo_store_data');
        if (localData) {
          const parsed = JSON.parse(localData);
          if (parsed && typeof parsed === 'object') {
            if (parsed.brand) currentStore.brand = parsed.brand;
            if (parsed.whatsapp) currentStore.whatsapp = parsed.whatsapp;
            if (Array.isArray(parsed.products) && parsed.products.length > 0) {
              currentStore.products = parsed.products;
            }
          }
        }
      } catch (e) {}

      populateUI();
      return true;
    } catch (err) {
      console.error('Erro ao carregar dados:', err);
      return false;
    }
  }

  function populateUI() {
    if (!currentStore) return;

    if (el.storeBrand) el.storeBrand.value = currentStore.brand || '';
    if (el.storeWhatsapp) el.storeWhatsapp.value = currentStore.whatsapp || '';

    if (el.catsList) {
      el.catsList.innerHTML = '';
      const cats = Array.from(new Set(currentStore.products.map(p => p.cat).filter(Boolean)));
      cats.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c;
        el.catsList.appendChild(opt);
      });
    }

    if (el.totalProds) el.totalProds.textContent = currentStore.products.length;
    renderProductsTable();
  }

  async function moveProduct(fromIndex, toIndex) {
    if (!currentStore || !Array.isArray(currentStore.products)) return;
    const total = currentStore.products.length;
    if (fromIndex < 0 || fromIndex >= total) return;
    const clampedTo = Math.max(0, Math.min(total - 1, toIndex));
    if (fromIndex === clampedTo) {
      renderProductsTable();
      return;
    }

    const [moved] = currentStore.products.splice(fromIndex, 1);
    currentStore.products.splice(clampedTo, 0, moved);
    populateUI();
    await saveStore(currentStore, `Ordem atualizada: "${moved.name}" movido para a posição #${clampedTo + 1}.`);
  }

  function renderProductsTable() {
    if (!el.tableProductsBody || !currentStore) return;
    el.tableProductsBody.innerHTML = '';

    const total = currentStore.products.length;

    currentStore.products.forEach((prod, index) => {
      const tr = document.createElement('tr');
      tr.draggable = true;
      tr.dataset.index = String(index);

      tr.innerHTML = `
        <td>
          <div class="order-controls">
            <span class="drag-handle" title="Arrastar para reordenar" aria-hidden="true">⠿</span>
            <input type="number" class="order-pos-input" min="1" max="${total}" value="${index + 1}" title="Digite a posição desejada (1 a ${total})" aria-label="Posição de ${escapeHtml(prod.name)}">
            <button type="button" class="btn-move btn-move-up" ${index === 0 ? 'disabled' : ''} title="Subir 1 posição" aria-label="Subir">↑</button>
            <button type="button" class="btn-move btn-move-down" ${index === total - 1 ? 'disabled' : ''} title="Descer 1 posição" aria-label="Descer">↓</button>
          </div>
        </td>
        <td><img src="${recentUploads[prod.img] || prod.img}" alt="${escapeHtml(prod.name)}" class="table-thumb"></td>
        <td><strong>${escapeHtml(prod.name)}</strong></td>
        <td>${escapeHtml(prod.cat || '—')}</td>
        <td><code>${escapeHtml(prod.id)}</code></td>
        <td>
          <button type="button" class="btn-star ${prod.feat ? 'active' : ''}" title="Alternar destaque" aria-label="Destaque">
            ${prod.feat ? '★' : '☆'}
          </button>
        </td>
        <td>
          <div class="table-actions">
            <button type="button" class="btn-edit" title="Editar produto">Editar</button>
            <button type="button" class="btn-delete" title="Excluir produto">Excluir</button>
          </div>
        </td>
      `;

      // Evita iniciar drag quando usuário está digitando no input ou clicando em botão
      const posInput = tr.querySelector('.order-pos-input');
      posInput.addEventListener('mousedown', e => e.stopPropagation());
      posInput.addEventListener('change', () => {
        const targetPos = parseInt(posInput.value, 10);
        if (isNaN(targetPos)) {
          posInput.value = String(index + 1);
          return;
        }
        moveProduct(index, targetPos - 1);
      });

      const btnUp = tr.querySelector('.btn-move-up');
      btnUp.addEventListener('click', () => moveProduct(index, index - 1));

      const btnDown = tr.querySelector('.btn-move-down');
      btnDown.addEventListener('click', () => moveProduct(index, index + 1));

      // Drag and drop
      tr.addEventListener('dragstart', e => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON')) {
          e.preventDefault();
          return;
        }
        draggedIndex = index;
        tr.classList.add('dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(index));
        }
      });

      tr.addEventListener('dragover', e => {
        e.preventDefault();
        if (draggedIndex === null || draggedIndex === index) return;
        tr.classList.add('drag-over');
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      });

      tr.addEventListener('dragleave', () => {
        tr.classList.remove('drag-over');
      });

      tr.addEventListener('drop', e => {
        e.preventDefault();
        tr.classList.remove('drag-over');
        if (draggedIndex === null || draggedIndex === index) return;
        const from = draggedIndex;
        draggedIndex = null;
        moveProduct(from, index);
      });

      tr.addEventListener('dragend', () => {
        draggedIndex = null;
        tr.classList.remove('dragging');
        el.tableProductsBody.querySelectorAll('tr.drag-over').forEach(r => r.classList.remove('drag-over'));
      });

      const btnStar = tr.querySelector('.btn-star');
      btnStar.addEventListener('click', async () => {
        prod.feat = !prod.feat;
        await saveStore(currentStore, 'Destaque atualizado com sucesso.');
        populateUI();
      });

      const btnEdit = tr.querySelector('.btn-edit');
      btnEdit.addEventListener('click', () => openEditModal(index));

      const btnDelete = tr.querySelector('.btn-delete');
      btnDelete.addEventListener('click', async () => {
        const ok = confirm(`Deseja realmente excluir o produto "${prod.name}" (${prod.id})?`);
        if (!ok) return;

        currentStore.products = currentStore.products.filter(p => p.id !== prod.id);
        await saveStore(currentStore, 'Produto excluído com sucesso.');
        populateUI();
      });

      el.tableProductsBody.appendChild(tr);
    });
  }

  function parseColorOptionsText(str) {
    if (!str) return [];
    const seen = new Set();
    return str
      .split(/[,;\n]+/)
      .map(s => s.trim())
      .filter(s => {
        if (!s) return false;
        const k = s.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
  }

  function syncColorDatalist(datalistId, rawText) {
    const dl = document.getElementById(datalistId);
    if (!dl) return;
    dl.innerHTML = '';
    parseColorOptionsText(rawText).forEach(colorName => {
      const opt = document.createElement('option');
      opt.value = colorName;
      dl.appendChild(opt);
    });
  }

  function renderColorPhotosEditor(listEl, itemsArray, datalistId) {
    if (!listEl) return;
    listEl.innerHTML = '';
    const listAttr = datalistId ? `list="${datalistId}"` : '';
    itemsArray.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'color-photo-item';
      row.innerHTML = `
        <img src="${recentUploads[item.img] || item.img}" alt="${escapeHtml(item.name || 'Cor')}" class="color-photo-thumb">
        <input type="text" class="color-photo-input" ${listAttr} value="${escapeHtml(item.name || '')}" placeholder="Vincular à cor (ex: Preto)">
        <button type="button" class="btn-remove-color" title="Remover foto" aria-label="Remover foto">✕</button>
      `;

      const nameInput = row.querySelector('.color-photo-input');
      nameInput.addEventListener('input', () => {
        item.name = nameInput.value;
      });

      const removeBtn = row.querySelector('.btn-remove-color');
      removeBtn.addEventListener('click', () => {
        itemsArray.splice(idx, 1);
        renderColorPhotosEditor(listEl, itemsArray, datalistId);
      });

      listEl.appendChild(row);
    });
  }

  async function uploadSingleImage(dataUrl, key) {
    try {
      const upRes = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': key
        },
        body: JSON.stringify({ data: dataUrl })
      });
      if (upRes.ok) {
        const resData = await upRes.json().catch(() => null);
        if (resData && resData.path) {
          recentUploads[resData.path] = dataUrl;
          return resData.path;
        }
      }
    } catch (e) {}
    return dataUrl;
  }

  async function uploadPendingColorPhotos(itemsArray, key, statusBtn) {
    const result = [];
    const pendingTotal = itemsArray.filter(i => typeof i.img === 'string' && i.img.startsWith('data:image/')).length;
    let uploadedCount = 0;

    for (const item of itemsArray) {
      let finalImg = item.img;
      if (typeof finalImg === 'string' && finalImg.startsWith('data:image/')) {
        uploadedCount++;
        if (statusBtn && pendingTotal > 0) {
          statusBtn.textContent = `Enviando foto das cores (${uploadedCount}/${pendingTotal})…`;
        }
        finalImg = await uploadSingleImage(finalImg, key);
      }
      result.push({
        name: (item.name || '').trim(),
        img: finalImg
      });
    }
    return result;
  }

  function openEditModal(index) {
    if (!currentStore || !currentStore.products[index] || !el.editModal) return;
    const prod = currentStore.products[index];
    editingIndex = index;
    editOptimizedImageDataUrl = null;
    editColorPhotos = Array.isArray(prod.colors)
      ? prod.colors.filter(c => c && c.img).map(c => ({ name: c.name || '', img: c.img }))
      : [];

    if (el.editProdName) el.editProdName.value = prod.name || '';
    if (el.editProdCat) el.editProdCat.value = prod.cat || '';
    if (el.editProdId) el.editProdId.value = prod.id || '';
    if (el.editProdModelo) el.editProdModelo.value = prod.modelo || '';
    if (el.editProdDesc) el.editProdDesc.value = prod.desc || '';
    if (el.editProdSizesText) {
      el.editProdSizesText.value = Array.isArray(prod.sizeOptions) ? prod.sizeOptions.join(', ') : '';
    }
    if (el.editProdColorsText) {
      el.editProdColorsText.value = Array.isArray(prod.colorOptions) ? prod.colorOptions.join(', ') : '';
    }
    if (el.editProdFeat) el.editProdFeat.checked = !!prod.feat;
    if (el.editPreviewImg) {
      el.editPreviewImg.src = recentUploads[prod.img] || prod.img || '';
      el.editPreviewImg.alt = prod.name || 'Prévia do produto';
    }
    if (el.editProdPhoto) el.editProdPhoto.value = '';
    if (el.editDropzoneText) el.editDropzoneText.textContent = 'Clique ou arraste uma nova foto aqui';
    if (el.editColorPhotos) el.editColorPhotos.value = '';
    if (el.editColorsDropzoneText) el.editColorsDropzoneText.textContent = 'Clique ou arraste 1 ou várias fotos das cores aqui';
    syncColorDatalist('edit-colors-datalist', el.editProdColorsText ? el.editProdColorsText.value : '');
    renderColorPhotosEditor(el.editColorsList, editColorPhotos, 'edit-colors-datalist');

    el.editModal.hidden = false;
    if (el.editProdName) el.editProdName.focus();
  }

  function closeEditModal() {
    editingIndex = null;
    editOptimizedImageDataUrl = null;
    editColorPhotos = [];
    if (el.editColorsList) el.editColorsList.innerHTML = '';
    if (el.editModal) el.editModal.hidden = true;
    if (el.formEditProduct) el.formEditProduct.reset();
  }

  // --- Salvar Dados no Servidor ---
  async function saveStore(storeData, successMsg) {
    const key = getSessionKey();
    if (!key) {
      showLogin();
      return false;
    }

    // Salva sempre no localStorage para sincronização imediata no navegador (modo Vercel)
    try {
      localStorage.setItem('reidocopo_store_data', JSON.stringify(storeData));
    } catch (e) {
      console.warn('Erro ao salvar no localStorage:', e);
    }

    try {
      const res = await fetch('/api/store', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': key
        },
        body: JSON.stringify(storeData)
      });

      if (res.status === 401) {
        removeSessionKey();
        showLogin();
        showMessage('error', 'Sessão expirada ou senha incorreta.');
        return false;
      }

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        if (errJson && errJson.notConfigured) {
          throw new Error('NOT_CONFIGURED');
        }
        throw new Error(errJson.erro || 'Falha ao salvar dados.');
      }

      const resData = await res.json().catch(() => null);
      if (!resData || resData.ok !== true) {
        throw new Error('Ambiente estático');
      }

      // Publicado no servidor/GitHub com sucesso: limpa cache local antigo
      try {
        localStorage.removeItem('reidocopo_store_data');
      } catch (e) {}

      if (el.staticModeBanner) el.staticModeBanner.style.display = 'none';
      const publishedNotice = resData.published
        ? ' (Publicado no site! Em até 30s todos os clientes verão.)'
        : '';
      showMessage('success', (successMsg || 'Alterações salvas com sucesso!') + publishedNotice);
      return true;
    } catch (err) {
      if (err && err.message && err.message !== 'NOT_CONFIGURED' && err.message !== 'Ambiente estático') {
        showMessage('error', 'Erro ao publicar no site: ' + err.message);
        return false;
      }
      // Caso esteja sem GITHUB_TOKEN configurado na Vercel (modo local)
      if (el.staticModeBanner) el.staticModeBanner.style.display = 'block';
      showMessage('success', (successMsg || 'Alterações salvas') + ' (modo local — configure GITHUB_TOKEN na Vercel ou baixe o store.json).');
      return true;
    }
  }

  // --- Redefinição e Atualização de Senha ---
  async function updatePassword(newPassword) {
    // 1. Salva localmente
    setLocalPassword(newPassword);
    setSessionKey(newPassword);

    // 2. Notifica o backend se estiver rodando
    try {
      await fetch('/api/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword })
      });
    } catch (e) {}

    return true;
  }

  // --- Redimensionar Imagem no Navegador (Lado maior 900px, WebP 0.85) ---
  function resizeImageToWebP(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => {
        const img = new Image();
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          const maxSide = 900;

          if (w > maxSide || h > maxSide) {
            if (w > h) {
              h = Math.round((h * maxSide) / w);
              w = maxSide;
            } else {
              w = Math.round((w * maxSide) / h);
              h = maxSide;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);

          const dataUrl = canvas.toDataURL('image/webp', 0.85);
          resolve(dataUrl);
        };
        img.onerror = () => reject(new Error('Falha ao decodificar imagem.'));
        img.src = e.target.result;
      };
      reader.onerror = () => reject(new Error('Falha ao ler arquivo.'));
      reader.readAsDataURL(file);
    });
  }

  // --- Configuração dos Eventos ---
  function setupEvents() {
    // 1. Alternar entre Login e Redefinição de Senha
    if (el.btnShowReset) {
      el.btnShowReset.addEventListener('click', () => {
        if (el.loginView) el.loginView.style.display = 'none';
        if (el.resetView) el.resetView.style.display = 'block';
        if (el.resetError) el.resetError.style.display = 'none';
      });
    }

    if (el.btnBackToLogin) {
      el.btnBackToLogin.addEventListener('click', () => {
        if (el.resetView) el.resetView.style.display = 'none';
        if (el.loginView) el.loginView.style.display = 'block';
        if (el.loginError) el.loginError.style.display = 'none';
      });
    }

    // 2. Submissão do Login
    if (el.formLogin) {
      el.formLogin.addEventListener('submit', async e => {
        e.preventDefault();
        const pass = el.adminPass.value.trim();
        if (!pass) return;

        const ok = await verifyAndLoad(pass);
        if (ok) {
          setSessionKey(pass);
          showAdmin();
          if (el.loginError) el.loginError.style.display = 'none';
        } else {
          if (el.loginError) {
            el.loginError.textContent = 'Senha incorreta. Tente novamente ou use a opção "Redefinir senha".';
            el.loginError.style.display = 'block';
          }
        }
      });
    }

    // 3. Submissão da Redefinição de Senha (na tela de login)
    if (el.formReset) {
      el.formReset.addEventListener('submit', async e => {
        e.preventDefault();
        const newPass = el.newPassReset.value.trim();
        const confirmPass = el.confirmPassReset.value.trim();

        if (newPass.length < 4) {
          el.resetError.textContent = 'A nova senha deve ter no mínimo 4 caracteres.';
          el.resetError.style.display = 'block';
          return;
        }

        if (newPass !== confirmPass) {
          el.resetError.textContent = 'As senhas não coincidem. Digite novamente.';
          el.resetError.style.display = 'block';
          return;
        }

        await updatePassword(newPass);
        await verifyAndLoad(newPass);
        showAdmin();
        showMessage('success', 'Nova senha definida com sucesso!');
      });
    }

    // 4. Alteração de Senha (dentro do painel)
    if (el.formChangePass) {
      el.formChangePass.addEventListener('submit', async e => {
        e.preventDefault();
        const newPass = el.newPassField.value.trim();
        const confirmPass = el.confirmPassField.value.trim();

        if (newPass.length < 4) {
          showMessage('error', 'A nova senha deve ter no mínimo 4 caracteres.');
          return;
        }

        if (newPass !== confirmPass) {
          showMessage('error', 'As senhas digitadas não coincidem.');
          return;
        }

        await updatePassword(newPass);
        el.newPassField.value = '';
        el.confirmPassField.value = '';
        showMessage('success', 'Senha alterada com sucesso!');
      });
    }

    // 5. Logout
    if (el.btnLogout) {
      el.btnLogout.addEventListener('click', () => {
        removeSessionKey();
        if (el.adminPass) el.adminPass.value = '';
        showLogin();
      });
    }

    // 5b. Exportar store.json atualizado
    if (el.btnExportStore) {
      el.btnExportStore.addEventListener('click', () => {
        if (!currentStore) return;
        const jsonStr = JSON.stringify(currentStore, null, 1);
        const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'store.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showMessage('success', 'Arquivo store.json baixado! Substitua em public/data/store.json e envie com git push.');
      });
    }

    // 6. Salvar configurações gerais
    if (el.formSettings) {
      el.formSettings.addEventListener('submit', async e => {
        e.preventDefault();
        if (!currentStore) return;

        currentStore.brand = el.storeBrand.value.trim();
        currentStore.whatsapp = el.storeWhatsapp.value.trim().replace(/\D/g, '');

        await saveStore(currentStore, 'Configurações da loja salvas com sucesso!');
      });
    }

    // 7. Seleção e prévia da foto
    if (el.prodPhoto) {
      el.prodPhoto.addEventListener('change', async () => {
        const file = el.prodPhoto.files[0];
        if (!file) {
          optimizedImageDataUrl = null;
          if (el.previewImg) el.previewImg.style.display = 'none';
          if (el.dropzoneText) el.dropzoneText.textContent = 'Clique ou arraste uma foto aqui';
          return;
        }

        try {
          if (el.dropzoneText) el.dropzoneText.textContent = 'Otimizando imagem…';
          optimizedImageDataUrl = await resizeImageToWebP(file);
          if (el.previewImg) {
            el.previewImg.src = optimizedImageDataUrl;
            el.previewImg.style.display = 'block';
          }
          if (el.dropzoneText) el.dropzoneText.textContent = file.name;
        } catch (err) {
          alert('Erro ao processar imagem: ' + err.message);
          optimizedImageDataUrl = null;
        }
      });
    }

    if (el.prodColorsText) {
      el.prodColorsText.addEventListener('input', () => {
        syncColorDatalist('new-colors-datalist', el.prodColorsText.value);
      });
    }

    if (el.editProdColorsText) {
      el.editProdColorsText.addEventListener('input', () => {
        syncColorDatalist('edit-colors-datalist', el.editProdColorsText.value);
      });
    }

    // 7b. Seleção de múltiplas fotos das cores (Cadastro Novo)
    if (el.prodColorPhotos) {
      el.prodColorPhotos.addEventListener('change', async () => {
        const files = Array.from(el.prodColorPhotos.files || []);
        if (!files.length) return;
        try {
          if (el.newColorsDropzoneText) el.newColorsDropzoneText.textContent = `Otimizando ${files.length} foto(s)…`;
          for (const file of files) {
            const dataUrl = await resizeImageToWebP(file);
            const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
            newColorPhotos.push({ name: cleanName, img: dataUrl });
          }
          syncColorDatalist('new-colors-datalist', el.prodColorsText ? el.prodColorsText.value : '');
          renderColorPhotosEditor(el.newColorsList, newColorPhotos, 'new-colors-datalist');
          el.prodColorPhotos.value = '';
          if (el.newColorsDropzoneText) el.newColorsDropzoneText.textContent = 'Clique ou arraste mais fotos das cores aqui';
        } catch (err) {
          alert('Erro ao processar foto das cores: ' + err.message);
          if (el.newColorsDropzoneText) el.newColorsDropzoneText.textContent = 'Clique ou arraste 1 ou várias fotos das cores aqui';
        }
      });
    }

    // 8. Cadastrar novo produto
    if (el.formNewProduct) {
      el.formNewProduct.addEventListener('submit', async e => {
        e.preventDefault();
        if (!currentStore) return;

        if (!optimizedImageDataUrl) {
          alert('Por favor, selecione uma foto para o produto.');
          return;
        }

        const key = getSessionKey();
        if (!key) {
          showLogin();
          return;
        }

        const originalBtnText = el.btnSaveProd ? el.btnSaveProd.textContent : '';
        try {
          if (el.btnSaveProd) {
            el.btnSaveProd.disabled = true;
            el.btnSaveProd.textContent = 'Enviando foto principal…';
          }

          const photoPath = await uploadSingleImage(optimizedImageDataUrl, key);
          const uploadedColors = await uploadPendingColorPhotos(newColorPhotos, key, el.btnSaveProd);
          const sizeOptions = parseColorOptionsText(el.prodSizesText ? el.prodSizesText.value : '');
          const colorOptions = parseColorOptionsText(el.prodColorsText ? el.prodColorsText.value : '');

          const nextNum = currentStore.products.length + 1;
          const padCode = 'p' + String(nextNum).padStart(2, '0');
          let uniqueCode = padCode;
          let counter = 1;
          while (currentStore.products.some(p => p.id === uniqueCode)) {
            uniqueCode = 'p' + String(nextNum + counter).padStart(2, '0');
            counter++;
          }

          const isFeat = !!el.prodFeat.checked;
          const newProduct = {
            id: uniqueCode,
            name: el.prodName.value.trim(),
            cat: el.prodCat.value.trim(),
            desc: el.prodDesc.value.trim(),
            feat: isFeat,
            img: photoPath
          };

          if (sizeOptions.length > 0) newProduct.sizeOptions = sizeOptions;
          if (colorOptions.length > 0) newProduct.colorOptions = colorOptions;
          if (uploadedColors.length > 0) newProduct.colors = uploadedColors;

          if (isFeat) {
            currentStore.products.unshift(newProduct);
          } else {
            currentStore.products.push(newProduct);
          }

          if (el.btnSaveProd) el.btnSaveProd.textContent = 'Publicando…';
          const saved = await saveStore(currentStore, 'Produto cadastrado e publicado com sucesso!');
          if (saved) {
            el.formNewProduct.reset();
            optimizedImageDataUrl = null;
            newColorPhotos = [];
            if (el.newColorsList) el.newColorsList.innerHTML = '';
            if (el.newColorsDropzoneText) el.newColorsDropzoneText.textContent = 'Clique ou arraste 1 ou várias fotos das cores aqui';
            if (el.previewImg) el.previewImg.style.display = 'none';
            if (el.dropzoneText) el.dropzoneText.textContent = 'Clique ou arraste uma foto aqui';
            populateUI();
          }
        } catch (err) {
          showMessage('error', 'Erro ao cadastrar produto: ' + err.message);
        } finally {
          if (el.btnSaveProd) {
            el.btnSaveProd.disabled = false;
            el.btnSaveProd.textContent = originalBtnText || 'Cadastrar e publicar produto';
          }
        }
      });
    }

    // 9. Modal de Edição de Produto (foto e dados)
    if (el.btnCloseEdit) el.btnCloseEdit.addEventListener('click', closeEditModal);
    if (el.btnCancelEdit) el.btnCancelEdit.addEventListener('click', closeEditModal);
    if (el.editModal) {
      el.editModal.addEventListener('click', e => {
        if (e.target === el.editModal) closeEditModal();
      });
    }
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && el.editModal && !el.editModal.hidden) {
        closeEditModal();
      }
    });

    if (el.editProdPhoto) {
      el.editProdPhoto.addEventListener('change', async () => {
        const file = el.editProdPhoto.files[0];
        if (!file) {
          editOptimizedImageDataUrl = null;
          if (currentStore && editingIndex !== null && currentStore.products[editingIndex] && el.editPreviewImg) {
            el.editPreviewImg.src = currentStore.products[editingIndex].img || '';
          }
          if (el.editDropzoneText) el.editDropzoneText.textContent = 'Clique ou arraste uma nova foto aqui';
          return;
        }

        try {
          if (el.editDropzoneText) el.editDropzoneText.textContent = 'Otimizando imagem…';
          editOptimizedImageDataUrl = await resizeImageToWebP(file);
          if (el.editPreviewImg) el.editPreviewImg.src = editOptimizedImageDataUrl;
          if (el.editDropzoneText) el.editDropzoneText.textContent = file.name + ' (pronta para salvar)';
        } catch (err) {
          alert('Erro ao processar imagem: ' + err.message);
          editOptimizedImageDataUrl = null;
        }
      });
    }

    if (el.editColorPhotos) {
      el.editColorPhotos.addEventListener('change', async () => {
        const files = Array.from(el.editColorPhotos.files || []);
        if (!files.length) return;
        try {
          if (el.editColorsDropzoneText) el.editColorsDropzoneText.textContent = `Otimizando ${files.length} foto(s)…`;
          for (const file of files) {
            const dataUrl = await resizeImageToWebP(file);
            const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
            editColorPhotos.push({ name: cleanName, img: dataUrl });
          }
          syncColorDatalist('edit-colors-datalist', el.editProdColorsText ? el.editProdColorsText.value : '');
          renderColorPhotosEditor(el.editColorsList, editColorPhotos, 'edit-colors-datalist');
          el.editColorPhotos.value = '';
          if (el.editColorsDropzoneText) el.editColorsDropzoneText.textContent = 'Clique ou arraste mais fotos das cores aqui';
        } catch (err) {
          alert('Erro ao processar foto das cores: ' + err.message);
          if (el.editColorsDropzoneText) el.editColorsDropzoneText.textContent = 'Clique ou arraste 1 ou várias fotos das cores aqui';
        }
      });
    }

    if (el.formEditProduct) {
      el.formEditProduct.addEventListener('submit', async e => {
        e.preventDefault();
        if (!currentStore || editingIndex === null || !currentStore.products[editingIndex]) return;

        const key = getSessionKey();
        if (!key) {
          closeEditModal();
          showLogin();
          return;
        }

        const newId = el.editProdId.value.trim();
        if (!newId) {
          alert('Informe um código para o produto.');
          return;
        }

        const duplicate = currentStore.products.some((p, idx) => idx !== editingIndex && p.id === newId);
        if (duplicate) {
          alert(`Já existe outro produto com o código "${newId}". Escolha outro código.`);
          return;
        }

        const originalEditText = el.btnSaveEdit ? el.btnSaveEdit.textContent : '';
        try {
          if (el.btnSaveEdit) {
            el.btnSaveEdit.disabled = true;
            el.btnSaveEdit.textContent = 'Salvando…';
          }

          const prod = currentStore.products[editingIndex];
          let nextImg = prod.img;

          if (editOptimizedImageDataUrl) {
            if (el.btnSaveEdit) el.btnSaveEdit.textContent = 'Enviando nova foto…';
            nextImg = await uploadSingleImage(editOptimizedImageDataUrl, key);
          }

          const uploadedColors = await uploadPendingColorPhotos(editColorPhotos, key, el.btnSaveEdit);
          const sizeOptions = parseColorOptionsText(el.editProdSizesText ? el.editProdSizesText.value : '');
          const colorOptions = parseColorOptionsText(el.editProdColorsText ? el.editProdColorsText.value : '');

          const updated = {
            ...prod,
            id: newId,
            name: el.editProdName.value.trim(),
            cat: el.editProdCat.value.trim(),
            desc: el.editProdDesc.value.trim(),
            feat: !!el.editProdFeat.checked,
            img: nextImg
          };

          const modeloVal = el.editProdModelo ? el.editProdModelo.value.trim() : '';
          if (modeloVal) {
            updated.modelo = modeloVal;
          } else {
            delete updated.modelo;
          }

          if (sizeOptions.length > 0) {
            updated.sizeOptions = sizeOptions;
          } else {
            delete updated.sizeOptions;
          }

          if (colorOptions.length > 0) {
            updated.colorOptions = colorOptions;
          } else {
            delete updated.colorOptions;
          }

          if (uploadedColors.length > 0) {
            updated.colors = uploadedColors;
          } else {
            delete updated.colors;
          }

          currentStore.products[editingIndex] = updated;
          if (el.btnSaveEdit) el.btnSaveEdit.textContent = 'Publicando…';
          const saved = await saveStore(currentStore, `Produto "${updated.name}" atualizado com sucesso!`);
          if (saved) {
            closeEditModal();
            populateUI();
          }
        } catch (err) {
          showMessage('error', 'Erro ao atualizar produto: ' + err.message);
        } finally {
          if (el.btnSaveEdit) {
            el.btnSaveEdit.disabled = false;
            el.btnSaveEdit.textContent = originalEditText || 'Salvar alterações';
          }
        }
      });
    }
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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
