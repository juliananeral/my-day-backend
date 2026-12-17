const express = require('express');
const webpush = require('web-push');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

// ====== ВСТАВЬТЕ СВОИ КЛЮЧИ СЮДА ======
const VAPID_PUBLIC = 'BPmfeVUQ0G7n75wYGKn5f4830ou94h8ICYVoeg5PuqegxTqCbZIiRl1Cm9cnhh72FTjYopcNP4u_06lbGaNVLjE';
const VAPID_PRIVATE = 'AZk3BqJ-p8OgeSu66caDKi8px62YDs4FAkUHnYXVU14';
const VAPID_EMAIL = 'mailto:you@example.com';

webpush.setVapidDetails(VAPID_EMAIL, VAPID_PUBLIC, VAPID_PRIVATE);

const SUBS_FILE = path.join(__dirname, 'subscriptions.json');
const TASKS_FILE = path.join(__dirname, 'tasks.json');

function loadJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return fallback; }
}
function saveJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

async function notifyAll(title, body) {
  const subs = loadJson(SUBS_FILE, []);
  const payload = JSON.stringify({ title, body });
  let sent = 0, failed = 0;

  for (const sub of subs) {
    try {
      await webpush.sendNotification(sub, payload);
      sent++;
    } catch (err) {
      failed++;
      if (err.statusCode === 404 || err.statusCode === 410) {
        const idx = subs.indexOf(sub);
        if (idx > -1) subs.splice(idx, 1);
      }
    }
  }
  saveJson(SUBS_FILE, subs);
  return { sent, failed };
}

// Сохранить подписку на push
app.post('/api/subscribe', (req, res) => {
  const sub = req.body;
  const subs = loadJson(SUBS_FILE, []);
  if (!subs.find(s => s.endpoint === sub.endpoint)) {
    subs.push(sub);
    saveJson(SUBS_FILE, subs);
  }
  res.json({ ok: true });
});

// Синхронизация задач с телефона
app.post('/api/tasks', (req, res) => {
  const tasks = Array.isArray(req.body) ? req.body : [];
  saveJson(TASKS_FILE, tasks);
  res.json({ ok: true, count: tasks.length });
});

// Ручная отправка уведомления
app.post('/api/notify', async (req, res) => {
  const { title, body } = req.body;
  const result = await notifyAll(title, body);
  res.json(result);
});

// Автопроверка задач каждые 30 секунд
setInterval(async () => {
  const tasks = loadJson(TASKS_FILE, []);
  const now = Date.now();
  let changed = false;

  for (const t of tasks) {
    if (t.done || t.reminded || !t.dueMs) continue;
    if (now >= t.dueMs && now - t.dueMs < 15 * 60 * 1000) {
      await notifyAll('Напоминание', t.text);
      t.reminded = true;
      changed = true;
    }
  }
  if (changed) saveJson(TASKS_FILE, tasks);
}, 30000);

app.get('/', (req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Backend running on port ' + PORT));
app.listen(PORT, () => console.log('Backend running on port ' + PORT));
