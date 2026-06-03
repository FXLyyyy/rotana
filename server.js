const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
// const port = 3777;

const BOT_TOKEN = '8884294067:AAFEfi-sSzMCD1gTy8gsKuNJ-o5-pxVecyg';
// Вставьте ваш Telegram chat_id сюда (или получите его через /getchatid)
let CHAT_ID = process.env.CHAT_ID || '109571777';

function tgRequest(method, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const options = {
      hostname: 'api.telegram.org',
      path: `/bot${BOT_TOKEN}/${method}`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
    };
    const req = https.request(options, res => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => resolve(JSON.parse(raw)));
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

const mime = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};

http.createServer((req, res) => {
  // POST /lead — получить заявку и отправить в Telegram
  if (req.method === 'POST' && req.url === '/lead') {
    let body = '';
    req.on('data', c => body += c);
    req.on('end', async () => {
      try {
        const { name, phone } = JSON.parse(body);
        if (!name || !phone) { res.writeHead(400); res.end(JSON.stringify({ ok: false, error: 'missing fields' })); return; }
        if (!CHAT_ID) { res.writeHead(500); res.end(JSON.stringify({ ok: false, error: 'CHAT_ID not set. Visit /getchatid' })); return; }
        const text = `🔥 *Новая заявка — Rotana Shop*\n\n👤 Имя: ${name}\n📞 Телефон: ${phone}\n\n⏱ ${new Date().toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent' })}`;
        const result = await tgRequest('sendMessage', { chat_id: CHAT_ID, text, parse_mode: 'Markdown' });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: result.ok }));
      } catch (e) {
        res.writeHead(500); res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    });
    return;
  }

  // GET /getchatid — получить chat_id из последних апдейтов бота
  if (req.method === 'GET' && req.url === '/getchatid') {
    tgRequest('getUpdates', { limit: 10, offset: -10 }).then(data => {
      if (data.result && data.result.length > 0) {
        const chats = data.result.map(u => ({
          id: (u.message || u.channel_post)?.chat?.id,
          name: (u.message || u.channel_post)?.chat?.first_name || (u.message || u.channel_post)?.chat?.title
        })).filter(c => c.id);
        if (chats.length > 0) CHAT_ID = String(chats[chats.length - 1].id);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ chats, current_CHAT_ID: CHAT_ID, hint: 'CHAT_ID установлен автоматически до перезапуска сервера' }));
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Нет апдейтов. Напишите боту /start и повторите.' }));
      }
    }).catch(e => { res.writeHead(500); res.end(JSON.stringify({ error: e.message })); });
    return;
  }


  const filePath = path.join(__dirname, req.url === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
  const ext = path.extname(filePath).toLowerCase();
  const contentType = mime[ext] || 'application/octet-stream';

  fs.stat(filePath, (err, stat) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }

    const fileSize = stat.size;
    const range = req.headers.range;

    // Support Range requests for video seeking
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const chunkSize = end - start + 1;
      const stream = fs.createReadStream(filePath, { start, end });

      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
        'Access-Control-Allow-Origin': '*'
      });
      stream.pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': fileSize,
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
        'Access-Control-Allow-Origin': '*'
      });
      fs.createReadStream(filePath).pipe(res);
    }
  });
}).listen(port, () => console.log('Server with Range support on port ' + port));
