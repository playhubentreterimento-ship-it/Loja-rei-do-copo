const fs = require('fs');
const path = require('path');
const { getConfig, isAuthorized, sendJson, parseBody, getFileInfo, commitFile } = require('./_github');

const STORE_REPO_PATH = 'public/data/store.json';

function readBundledStore() {
  const localPath = path.resolve(__dirname, '..', 'public', 'data', 'store.json');
  return fs.readFileSync(localPath, 'utf8');
}

module.exports = async function handler(req, res) {
  const { token } = getConfig();

  if (req.method === 'GET') {
    const isAdminReq = Boolean(req.headers['x-admin-key']);
    const cacheHeader = isAdminReq
      ? 'no-cache, no-store, must-revalidate'
      : 'public, max-age=0, s-maxage=10, stale-while-revalidate=60';

    // Se GITHUB_TOKEN estiver configurado, busca sempre a versão mais recente do repositório
    if (token) {
      try {
        const info = await getFileInfo(STORE_REPO_PATH);
        if (info && info.content) {
          const decoded = Buffer.from(info.content.replace(/\n/g, ''), 'base64').toString('utf8');
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', cacheHeader);
          return res.end(decoded);
        }
      } catch (err) {
        console.error('Fallback para store.json local:', err.message);
      }
    }

    try {
      const raw = readBundledStore();
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', cacheHeader);
      return res.end(raw);
    } catch (err) {
      return sendJson(res, 500, { ok: false, erro: 'Erro ao ler store.json: ' + err.message });
    }
  }

  if (req.method === 'POST') {
    if (!isAuthorized(req)) {
      return sendJson(res, 401, { ok: false, erro: 'Senha incorreta ou sessão expirada.' });
    }

    if (!token) {
      return sendJson(res, 503, {
        ok: false,
        notConfigured: true,
        erro: 'Variável GITHUB_TOKEN ainda não configurada na Vercel.'
      });
    }

    try {
      const data = await parseBody(req);
      if (!data || !Array.isArray(data.products) || typeof data.whatsapp !== 'string') {
        return sendJson(res, 400, {
          ok: false,
          erro: 'Formato inválido: products deve ser lista e whatsapp deve ser texto.'
        });
      }

      const jsonText = JSON.stringify(data, null, 1) + '\n';
      await commitFile(
        STORE_REPO_PATH,
        jsonText,
        'chore(admin): atualizar catalogo pelo painel administrativo'
      );

      return sendJson(res, 200, {
        ok: true,
        published: true,
        mensagem: 'Publicado com sucesso! Em até 30 segundos todos os clientes verão a atualização.'
      });
    } catch (err) {
      console.error('Erro ao publicar store.json:', err);
      return sendJson(res, 500, { ok: false, erro: 'Erro ao publicar no GitHub: ' + err.message });
    }
  }

  return sendJson(res, 405, { ok: false, erro: 'Método não permitido.' });
};
