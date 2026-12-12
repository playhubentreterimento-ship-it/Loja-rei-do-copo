const { getConfig, isAuthorized, sendJson, parseBody, commitFile } = require('./_github');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { ok: false, erro: 'Método não permitido.' });
  }

  if (!isAuthorized(req)) {
    return sendJson(res, 401, { ok: false, erro: 'Senha incorreta.' });
  }

  const { token } = getConfig();
  if (!token) {
    return sendJson(res, 503, {
      ok: false,
      notConfigured: true,
      erro: 'GITHUB_TOKEN não configurado na Vercel.'
    });
  }

  try {
    const body = await parseBody(req);
    const data = body && body.data;
    const folder = body && body.folder === 'portfolio' ? 'portfolio' : 'products';
    const match = typeof data === 'string' && data.match(/^data:image\/(webp|png|jpeg);base64,([A-Za-z0-9+/=]+)$/s);
    if (!match) {
      return sendJson(res, 400, {
        ok: false,
        erro: 'Formato de imagem inválido. Aceitos: webp, png, jpeg em Base64.'
      });
    }

    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const rand = Math.random().toString(36).slice(2, 6);
    const suffix = body && typeof body.suffix === 'string' && /^[a-z0-9_-]{1,12}$/i.test(body.suffix) ? `-${body.suffix}` : '';
    const filename = `u${Date.now()}-${rand}${suffix}.${ext}`;
    const repoPath = `public/img/${folder}/${filename}`;

    await commitFile(
      repoPath,
      match[2],
      `feat(admin): adicionar imagem (${folder}) ${filename}`,
      true
    );

    return sendJson(res, 200, {
      ok: true,
      path: `${folder === 'portfolio' ? '/' : ''}img/${folder}/${filename}`
    });
  } catch (err) {
    console.error('Erro no upload via GitHub:', err);
    return sendJson(res, 500, { ok: false, erro: 'Erro ao salvar imagem: ' + err.message });
  }
};
