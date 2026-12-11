// Helper interno para API Serverless da Vercel conectada ao GitHub
// (prefixo "_" evita que a Vercel exponha este arquivo como rota pública)

const DEFAULT_OWNER = 'playhubentreterimento-ship-it';
const DEFAULT_REPO = 'Loja-rei-do-copo';
const DEFAULT_BRANCH = 'main';
const DEFAULT_PASSWORD = 'troque-esta-senha';

function getConfig() {
  return {
    token: (process.env.GITHUB_TOKEN || '').trim(),
    owner: (process.env.GITHUB_OWNER || DEFAULT_OWNER).trim(),
    repo: (process.env.GITHUB_REPO || DEFAULT_REPO).trim(),
    branch: (process.env.GITHUB_BRANCH || DEFAULT_BRANCH).trim(),
    adminPassword: (process.env.ADMIN_PASSWORD || DEFAULT_PASSWORD).trim()
  };
}

function isAuthorized(req) {
  const { adminPassword } = getConfig();
  const key = req.headers['x-admin-key'];
  return typeof key === 'string' && key.length > 0 && key === adminPassword;
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(JSON.stringify(data));
}

async function parseBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body.length > 0) {
    return JSON.parse(req.body);
  }
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 10 * 1024 * 1024) {
        reject(new Error('Requisição muito grande (limite 10 MB).'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

async function githubFetch(path, options = {}) {
  const { token, owner, repo } = getConfig();
  const url = `https://api.github.com/repos/${owner}/${repo}/${path}`;
  const headers = {
    'Authorization': `Bearer ${token}`,
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'rei-do-copo-admin',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(options.headers || {})
  };
  return fetch(url, { ...options, headers });
}

async function getFileInfo(filePath) {
  const { branch } = getConfig();
  const res = await githubFetch(`contents/${filePath}?ref=${encodeURIComponent(branch)}`);
  if (res.status === 404) return null;
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`GitHub GET falhou (${res.status}): ${txt.slice(0, 200)}`);
  }
  return res.json();
}

async function commitFile(filePath, contentBufferOrString, message, isBase64 = false) {
  const { branch } = getConfig();
  const existing = await getFileInfo(filePath);
  const contentBase64 = isBase64
    ? contentBufferOrString
    : Buffer.from(contentBufferOrString, 'utf8').toString('base64');

  const payload = {
    message,
    content: contentBase64,
    branch
  };
  if (existing && existing.sha) {
    payload.sha = existing.sha;
  }

  const res = await githubFetch(`contents/${filePath}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`GitHub PUT falhou (${res.status}): ${txt.slice(0, 240)}`);
  }

  return res.json();
}

module.exports = {
  getConfig,
  isAuthorized,
  sendJson,
  parseBody,
  githubFetch,
  getFileInfo,
  commitFile
};
