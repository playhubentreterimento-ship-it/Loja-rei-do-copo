const { getConfig, sendJson, parseBody } = require('./_github');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { ok: false, erro: 'Método não permitido.' });
  }

  try {
    const body = await parseBody(req);
    const password = typeof body.password === 'string' ? body.password : '';
    const { adminPassword } = getConfig();

    if (password === adminPassword) {
      return sendJson(res, 200, { ok: true, token: adminPassword });
    }
    return sendJson(res, 401, { ok: false, erro: 'Senha incorreta. Tente novamente.' });
  } catch (err) {
    return sendJson(res, 400, { ok: false, erro: 'Requisição inválida.' });
  }
};
