const http = require('http');
const { program } = require('commander');
const fs = require('fs');
const path = require('path');

program
  .requiredOption('-h, --host <host>', 'Адреса сервера')
  .requiredOption('-p, --port <port>', 'Порт сервера', parseInt)
  .requiredOption('-c, --cache <path>', 'Шлях до директорії кешу');

program.parse(process.argv);
const { host: HOST, port: PORT, cache: CACHE_DIR_RAW } = program.opts();
const CACHE_DIR = path.resolve(CACHE_DIR_RAW);

// Створити директорію кешу якщо не існує
if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  console.log(`Створено директорію кешу: ${CACHE_DIR}`);
}

const server = http.createServer((req, res) => {
  res.end('OK');
});

server.listen(PORT, HOST, () => {
  console.log(`Сервер запущено: http://${HOST}:${PORT}`);
});