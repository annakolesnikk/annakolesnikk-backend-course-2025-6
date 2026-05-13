const http = require('http');
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { program } = require('commander');
 
// Swagger
const swaggerUi = require('swagger-ui-express');
const swaggerJsdoc = require('swagger-jsdoc');
 
// CLI аргументи 
program
  .requiredOption('-h, --host <host>', 'Адреса сервера')
  .requiredOption('-p, --port <port>', 'Порт сервера', parseInt)
  .requiredOption('-c, --cache <path>', 'Шлях до директорії для кешу файлів');
 
program.parse(process.argv);
const { host: HOST, port: PORT, cache: CACHE_DIR_RAW } = program.opts();
const CACHE_DIR = path.resolve(CACHE_DIR_RAW);
 
// Створити директорію кешу, якщо не існує
if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  console.log(`Створено директорію кешу: ${CACHE_DIR}`);
}
 
// In-memory сховище інвентарю
const inventory = {};
 
const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
 
// Swagger 
const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: { title: 'Inventory API', version: '1.0.0', description: 'Сервіс інвентаризації' },
    servers: [{ url: `http://${HOST}:${PORT}` }],
    paths: {
      '/inventory': {
        get: { summary: 'Список всіх речей', responses: { 200: { description: 'OK' } } }
      },
      '/register': {
        post: {
          summary: 'Реєстрація нової речі',
          requestBody: {
            content: {
              'multipart/form-data': {
                schema: {
                  type: 'object',
                  required: ['inventory_name'],
                  properties: {
                    inventory_name: { type: 'string' },
                    description: { type: 'string' },
                    photo: { type: 'string', format: 'binary' }
                  }
                }
              }
            }
          },
          responses: { 201: { description: 'Створено' }, 400: { description: 'Bad Request' } }
        }
      },
      '/inventory/{id}': {
        get: {
          summary: 'Отримати річ за ID',
          parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'OK' }, 404: { description: 'Not Found' } }
        },
        put: {
          summary: 'Оновити назву/опис речі',
          parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
          requestBody: {
            content: {
              'application/json': {
                schema: { type: 'object', properties: { inventory_name: { type: 'string' }, description: { type: 'string' } } }
              }
            }
          },
          responses: { 200: { description: 'Оновлено' }, 404: { description: 'Not Found' } }
        },
        delete: {
          summary: 'Видалити річ',
          parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Видалено' }, 404: { description: 'Not Found' } }
        }
      },
      '/inventory/{id}/photo': {
        get: {
          summary: 'Отримати фото речі',
          parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Фото' }, 404: { description: 'Not Found' } }
        },
        put: {
          summary: 'Оновити фото речі',
          parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
          requestBody: {
            content: { 'multipart/form-data': { schema: { type: 'object', properties: { photo: { type: 'string', format: 'binary' } } } } }
          },
          responses: { 200: { description: 'Фото оновлено' }, 404: { description: 'Not Found' } }
        }
      },
      '/search': {
        post: {
          summary: 'Пошук за ID',
          requestBody: {
            content: {
              'application/x-www-form-urlencoded': {
                schema: {
                  type: 'object',
                  required: ['id'],
                  properties: {
                    id: { type: 'string' },
                    has_photo: { type: 'string' }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'Знайдено' }, 404: { description: 'Not Found' } }
        }
      }
    }
  },
  apis: [],
};
 
const swaggerSpec = swaggerJsdoc(swaggerOptions);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
 
// Multer: збереження файлів у кеш 
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, CACHE_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `${uuidv4()}${ext}`);
  },
});
const upload = multer({ storage });
 
// Хелпер: 405 Method Not Allowed
function methodNotAllowed(req, res) {
  res.status(405).send('Method Not Allowed');
}
 
// Маршрути 
 
// GET /inventory — список всіх речей
app.get('/inventory', (req, res) => {
  const items = Object.values(inventory).map((item) => ({
    id: item.id,
    inventory_name: item.inventory_name,
    description: item.description,
    photo_url: item.photo ? `/inventory/${item.id}/photo` : null,
  }));
  res.status(200).json(items);
});
 
// POST /register — реєстрація нової речі
app.post('/register', upload.single('photo'), (req, res) => {
  const { inventory_name, description } = req.body;
  if (!inventory_name || inventory_name.trim() === '') {
    return res.status(400).json({ error: 'inventory_name є обовʼязковим' });
  }
  const id = uuidv4();
  inventory[id] = {
    id,
    inventory_name: inventory_name.trim(),
    description: description || '',
    photo: req.file ? req.file.filename : null,
  };
  res.status(201).json({ id, message: 'Річ зареєстровано' });
});
 
// GET /inventory/:id — отримати річ за ID
app.get('/inventory/:id', (req, res) => {
  const item = inventory[req.params.id];
  if (!item) return res.status(404).json({ error: 'Річ не знайдено' });
  res.status(200).json({
    id: item.id,
    inventory_name: item.inventory_name,
    description: item.description,
    photo_url: item.photo ? `/inventory/${item.id}/photo` : null,
  });
});
 
// PUT /inventory/:id — оновити назву/опис
app.put('/inventory/:id', (req, res) => {
  const item = inventory[req.params.id];
  if (!item) return res.status(404).json({ error: 'Річ не знайдено' });
  const { inventory_name, description } = req.body;
  if (inventory_name !== undefined) item.inventory_name = inventory_name;
  if (description !== undefined) item.description = description;
  res.status(200).json({ message: 'Річ оновлено', item });
});
 
// DELETE /inventory/:id — видалити річ
app.delete('/inventory/:id', (req, res) => {
  const item = inventory[req.params.id];
  if (!item) return res.status(404).json({ error: 'Річ не знайдено' });
  // Видалити фото з диску, якщо є
  if (item.photo) {
    const photoPath = path.join(CACHE_DIR, item.photo);
    if (fs.existsSync(photoPath)) fs.unlinkSync(photoPath);
  }
  delete inventory[req.params.id];
  res.status(200).json({ message: 'Річ видалено' });
});
 
// GET /inventory/:id/photo — отримати фото
app.get('/inventory/:id/photo', (req, res) => {
  const item = inventory[req.params.id];
  if (!item || !item.photo) return res.status(404).json({ error: 'Фото не знайдено' });
  const photoPath = path.join(CACHE_DIR, item.photo);
  res.setHeader('Content-Type', 'image/jpeg');
  res.status(200).sendFile(photoPath);
});
 
// PUT /inventory/:id/photo — оновити фото
app.put('/inventory/:id/photo', upload.single('photo'), (req, res) => {
  const item = inventory[req.params.id];
  if (!item) return res.status(404).json({ error: 'Річ не знайдено' });
  // Видалити старе фото
  if (item.photo) {
    const oldPath = path.join(CACHE_DIR, item.photo);
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }
  item.photo = req.file ? req.file.filename : null;
  res.status(200).json({ message: 'Фото оновлено' });
});
 
// POST /search — пошук за ID (x-www-form-urlencoded, прапорець has_photo)
app.post('/search', (req, res) => {
  const { id, has_photo } = req.body;
  const item = inventory[id];
  if (!item) return res.status(404).json({ error: 'Річ не знайдено' });
  const result = { id: item.id, inventory_name: item.inventory_name, description: item.description };
  // Прапорець has_photo: checkbox надсилає 'on', API може надіслати 'true'/'1'
  if (has_photo === 'on' || has_photo === 'true' || has_photo === '1') {
    result.photo_url = item.photo ? `/inventory/${item.id}/photo` : null;
  }
  res.status(200).json(result);
});
 
// HTML форми
app.get('/RegisterForm.html', (req, res) => res.sendFile(path.join(__dirname, 'RegisterForm.html')));
app.get('/SearchForm.html', (req, res) => res.sendFile(path.join(__dirname, 'SearchForm.html')));
 
// 405 для всіх інших методів 
app.all('/register', methodNotAllowed);
app.all('/inventory', methodNotAllowed);
app.all('/inventory/:id/photo', methodNotAllowed);
app.all('/inventory/:id', methodNotAllowed);
app.all('/search', methodNotAllowed);
 
// Запуск сервера 
const server = http.createServer(app);
server.listen(PORT, HOST, () => {
  console.log(`Сервер запущено: http://${HOST}:${PORT}`);
  console.log(`Swagger: http://${HOST}:${PORT}/api-docs`);
});