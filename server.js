const http = require('http');
const fs = require('fs');
const path = require('path');
const { getConfig, getFileInfo, commitFile } = require('./api/_github');

const PORT = parseInt(process.env.PORT || '3000', 10);
const DEFAULT_PASSWORD = 'troque-esta-senha';
const STORE_REPO_PATH = 'public/data/store.json';
const PORTFOLIO_REPO_PATH = 'public/data/portfolio.json';

const PUBLIC_DIR = path.resolve(__dirname, 'public');
const STORE_FILE = path.join(PUBLIC_DIR, 'data', 'store.json');
const PORTFOLIO_FILE = path.join(PUBLIC_DIR, 'data', 'portfolio.json');
const CONFIG_FILE = path.join(PUBLIC_DIR, 'data', 'admin-config.json');

function getAdminPassword() {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD.trim();
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
      if (cfg && cfg.password) return cfg.password;
    }
  } catch (e) {}
  return DEFAULT_PASSWORD;
}

function setAdminPassword(newPass) {
  try {
    const dir = path.dirname(CONFIG_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(CONFIG_FILE, JSON.stringify({ password: newPass, updatedAt: new Date().toISOString() }, null, 2), 'utf8');
    return true;
  } catch (e) {
    console.error('Erro ao salvar admin-config.json:', e);
    return false;
  }
}

if (getAdminPassword() === DEFAULT_PASSWORD) {
  console.warn('\x1b[33m[AVISO] Senha de administrador padrão em uso ("troque-esta-senha"). Altere no painel ou defina ADMIN_PASSWORD!\x1b[0m');
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8'
};

function readBody(req, limitBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new Error('Corpo da requisição excede o limite de 12 MB'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(Buffer.concat(chunks).toString('utf8'));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data, headers = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    ...headers
  });
  res.end(JSON.stringify(data));
}

function verifyAuth(req, res) {
  const key = req.headers['x-admin-key'];
  if (!key || key !== getAdminPassword()) {
    sendJson(res, 401, { erro: 'Senha incorreta' });
    return false;
  }
  return true;
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(parsedUrl.pathname);

  // API Routes
  if (pathname === '/api/login' && req.method === 'POST') {
    try {
      const bodyStr = await readBody(req);
      const { password } = JSON.parse(bodyStr);
      const currentPass = getAdminPassword();
      if (password === currentPass) {
        return sendJson(res, 200, { ok: true, token: currentPass });
      } else {
        return sendJson(res, 401, { ok: false, erro: 'Senha incorreta. Tente novamente.' });
      }
    } catch (err) {
      return sendJson(res, 400, { ok: false, erro: 'Requisição inválida.' });
    }
  }

  if (pathname === '/api/reset-password' && req.method === 'POST') {
    if (process.env.VERCEL) {
      return sendJson(res, 400, {
        ok: false,
        erro: 'Na Vercel, altere a senha na variável ADMIN_PASSWORD em Settings → Environment Variables.'
      });
    }
    try {
      const bodyStr = await readBody(req);
      const { newPassword } = JSON.parse(bodyStr);
      if (!newPassword || newPassword.length < 4) {
        return sendJson(res, 400, { ok: false, erro: 'A nova senha deve ter no mínimo 4 caracteres.' });
      }
      setAdminPassword(newPassword);
      return sendJson(res, 200, { ok: true, mensagem: 'Senha redefinida com sucesso!', token: newPassword });
    } catch (err) {
      return sendJson(res, 500, { ok: false, erro: 'Erro ao salvar nova senha.' });
    }
  }

  // API Routes
  if (pathname === '/api/store') {
    const { token } = getConfig();

    if (req.method === 'GET') {
      const isAdminReq = Boolean(req.headers['x-admin-key']);
      const cacheHeader = isAdminReq
        ? 'no-cache, no-store, must-revalidate'
        : 'public, max-age=0, s-maxage=10, stale-while-revalidate=60';

      if (token) {
        try {
          const info = await getFileInfo(STORE_REPO_PATH);
          if (info && info.content) {
            const decoded = Buffer.from(info.content.replace(/\n/g, ''), 'base64').toString('utf8');
            res.writeHead(200, {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': cacheHeader
            });
            return res.end(decoded);
          }
        } catch (err) {
          console.error('Fallback para store.json local:', err.message);
        }
      }

      try {
        if (!fs.existsSync(STORE_FILE)) {
          return sendJson(res, 404, { erro: 'Arquivo store.json não encontrado' });
        }
        const data = fs.readFileSync(STORE_FILE, 'utf8');
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': cacheHeader
        });
        res.end(data);
      } catch (err) {
        sendJson(res, 500, { erro: 'Erro ao ler a loja: ' + err.message });
      }
      return;
    }

    if (req.method === 'POST') {
      if (!verifyAuth(req, res)) return;
      try {
        const bodyStr = await readBody(req);
        const data = JSON.parse(bodyStr);

        if (!Array.isArray(data.products) || typeof data.whatsapp !== 'string') {
          return sendJson(res, 400, { erro: 'Formato inválido: products deve ser lista e whatsapp deve ser texto.' });
        }

        const jsonText = JSON.stringify(data, null, 1) + '\n';

        // Na Vercel (ou quando GITHUB_TOKEN estiver definido), publica direto no GitHub
        if (token) {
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
        }

        if (process.env.VERCEL) {
          return sendJson(res, 503, {
            ok: false,
            notConfigured: true,
            erro: 'Variável GITHUB_TOKEN ainda não configurada na Vercel.'
          });
        }

        fs.writeFileSync(STORE_FILE, jsonText, 'utf8');
        return sendJson(res, 200, { ok: true, mensagem: 'Dados atualizados com sucesso.' });
      } catch (err) {
        return sendJson(res, 500, { erro: 'Erro ao salvar store.json: ' + err.message });
      }
    }

    return sendJson(res, 405, { erro: 'Método não permitido' });
  }

  if (pathname === '/api/portfolio') {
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
            res.writeHead(200, {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': cacheHeader
            });
            return res.end(decoded);
          }
        } catch (err) {
          console.error('Fallback para portfolio.json local:', err.message);
        }
      }

      try {
        if (!fs.existsSync(PORTFOLIO_FILE)) {
          return sendJson(res, 200, { events: [], partners: [] });
        }
        const data = fs.readFileSync(PORTFOLIO_FILE, 'utf8');
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': cacheHeader
        });
        return res.end(data);
      } catch (err) {
        return sendJson(res, 500, { erro: 'Erro ao ler portfolio.json: ' + err.message });
      }
    }

    if (req.method === 'POST') {
      if (!verifyAuth(req, res)) return;
      try {
        const bodyStr = await readBody(req);
        const data = JSON.parse(bodyStr);
        if (!data || !Array.isArray(data.events) || !Array.isArray(data.partners)) {
          return sendJson(res, 400, { erro: 'Formato inválido: events e partners devem ser listas.' });
        }
        const jsonText = JSON.stringify(data, null, 1) + '\n';

        if (token) {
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
        }

        if (process.env.VERCEL) {
          return sendJson(res, 503, {
            ok: false,
            notConfigured: true,
            erro: 'Variável GITHUB_TOKEN ainda não configurada na Vercel.'
          });
        }

        fs.writeFileSync(PORTFOLIO_FILE, jsonText, 'utf8');
        return sendJson(res, 200, { ok: true, mensagem: 'Portfólio atualizado com sucesso.' });
      } catch (err) {
        return sendJson(res, 500, { erro: 'Erro ao salvar portfolio.json: ' + err.message });
      }
    }

    return sendJson(res, 405, { erro: 'Método não permitido' });
  }

  if (pathname === '/api/upload' && req.method === 'POST') {
    if (!verifyAuth(req, res)) return;
    const { token } = getConfig();
    try {
      const bodyStr = await readBody(req);
      const parsed = JSON.parse(bodyStr);
      const data = parsed && parsed.data;
      const folder = parsed && parsed.folder === 'portfolio' ? 'portfolio' : 'products';

      const match = typeof data === 'string' && data.match(/^data:image\/(webp|png|jpeg);base64,([A-Za-z0-9+/=]+)$/s);
      if (!match) {
        return sendJson(res, 400, { erro: 'Formato de imagem inválido. Aceitos: webp, png, jpeg em Base64.' });
      }

      const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
      const rand = Math.random().toString(36).slice(2, 6);
      const suffix = parsed && typeof parsed.suffix === 'string' && /^[a-z0-9_-]{1,12}$/i.test(parsed.suffix) ? `-${parsed.suffix}` : '';
      const filename = `u${Date.now()}-${rand}${suffix}.${ext}`;
      const publicPath = `${folder === 'portfolio' ? '/' : ''}img/${folder}/${filename}`;

      if (token) {
        const repoPath = `public/img/${folder}/${filename}`;
        await commitFile(
          repoPath,
          match[2],
          `feat(admin): adicionar imagem (${folder}) ${filename}`,
          true
        );
        return sendJson(res, 200, { ok: true, path: publicPath });
      }

      if (process.env.VERCEL) {
        return sendJson(res, 503, {
          ok: false,
          notConfigured: true,
          erro: 'GITHUB_TOKEN não configurado na Vercel.'
        });
      }

      const buffer = Buffer.from(match[2], 'base64');
      const uploadDir = path.join(PUBLIC_DIR, 'img', folder);
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }

      const filePath = path.join(uploadDir, filename);
      fs.writeFileSync(filePath, buffer);

      return sendJson(res, 200, { ok: true, path: publicPath });
    } catch (err) {
      return sendJson(res, 500, { erro: 'Erro no envio da imagem: ' + err.message });
    }
  }

  // Static files handling
  let relativePath = pathname;
  if (relativePath === '/' || relativePath === '') {
    relativePath = '/index.html';
  } else if (relativePath === '/admin') {
    relativePath = '/admin.html';
  } else if (relativePath === '/portfolio' || relativePath.startsWith('/portfolio/')) {
    relativePath = '/portfolio.html';
  }

  const safePath = path.normalize(path.join(PUBLIC_DIR, relativePath));

  // Path Traversal Security Protection
  if (!safePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Acesso negado');
    return;
  }

  fs.stat(safePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Não encontrado');
      return;
    }

    const ext = path.extname(safePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';

    // Long-term cache for immutable assets (frames, images, and video)
    const isAsset = relativePath.startsWith('/frames/') || relativePath.startsWith('/img/') || relativePath.startsWith('/video/');
    const cacheControl = isAsset
      ? 'public, max-age=31536000, immutable'
      : 'no-cache, no-store, must-revalidate';

    // Suporte a HTTP Range requests (206 Partial Content) para Safari / iOS iPhone
    const rangeHeader = req.headers.range;
    const rg = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader || '');

    if (rg) {
      let start = rg[1] === '' ? Math.max(0, stats.size - +rg[2]) : parseInt(rg[1], 10);
      let end = rg[1] === '' || rg[2] === '' ? stats.size - 1 : Math.min(parseInt(rg[2], 10), stats.size - 1);

      if (start > end || start >= stats.size) {
        res.writeHead(416, {
          'Content-Range': `bytes */${stats.size}`,
          'Accept-Ranges': 'bytes'
        });
        return res.end();
      }

      res.writeHead(206, {
        'Content-Type': mime,
        'Content-Range': `bytes ${start}-${end}/${stats.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Cache-Control': cacheControl
      });

      const stream = fs.createReadStream(safePath, { start, end });
      stream.on('error', () => {
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Erro interno');
        }
      });
      return stream.pipe(res);
    }

    res.writeHead(200, {
      'Content-Type': mime,
      'Accept-Ranges': 'bytes',
      'Content-Length': stats.size,
      'Cache-Control': cacheControl
    });

    const stream = fs.createReadStream(safePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Erro interno');
      }
    });
    stream.pipe(res);
  });
});

server.listen(PORT, () => {
  console.log(`\x1b[32m[SUCESSO] Servidor rodando em http://localhost:${PORT}\x1b[0m`);
});
