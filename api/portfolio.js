const fs = require('fs');
const path = require('path');
const { getConfig, isAuthorized, sendJson, parseBody, getFileInfo, commitFile } = require('./_github');

const PORTFOLIO_REPO_PATH = 'public/data/portfolio.json';

function readBundledPortfolio() {
  const localPath = path.resolve(__dirname, '..', 'public', 'data', 'portfolio.json');
  return fs.readFileSync(localPath, 'utf8');
}

module.exports = async function handler(req, res) {
  const { token } = getConfig();

  if (req.method === 'GET') {
    const isAdminReq = Boolean(req.headers['x-admin-key']);
    const cacheHeader = isAdminReq
      ? 'no-cache, no-store, must-revalidate'
      : 'public, max-age=0, s-maxage=10, stale-while-revalidate=60';

    if (token) {
      try {
        const info = await getFileInfo(PORTFOLIO_REPO_PATH);
        if (info && info.content) {
          const decoded = Buffer.from(info.content.replace(/\n/g, ''), 'base64').toString('utf8');
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', cacheHeader);
          return res.end(decoded);
        }
      } catch (err) {
        console.error('Fallback para portfolio.json local:', err.message);
      }
    }

    try {
      const raw = readBundledPortfolio();
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', cacheHeader);
      return res.end(raw);
    } catch (err) {
      return sendJson(res, 500, { ok: false, erro: 'Erro ao ler portfolio.json: ' + err.message });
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
      if (!data || !Array.isArray(data.events) || !Array.isArray(data.partners)) {
        return sendJson(res, 400, {
          ok: false,
          erro: 'Formato inválido: events e partners devem ser listas.'
        });
      }

      const jsonText = JSON.stringify(data, null, 1) + '\n';
      await commitFile(
        PORTFOLIO_REPO_PATH,
        jsonText,
        'chore(admin): atualizar portfolio e parcerias pelo painel administrativo'
      );

      return sendJson(res, 200, {
        ok: true,
        published: true,
        mensagem: 'Portfólio publicado com sucesso! Em até 30 segundos todos os clientes verão.'
      });
    } catch (err) {
      console.error('Erro ao publicar portfolio.json:', err);
      return sendJson(res, 500, { ok: false, erro: 'Erro ao publicar portfólio: ' + err.message });
    }
  }

  return sendJson(res, 405, { ok: false, erro: 'Método não permitido.' });
};
