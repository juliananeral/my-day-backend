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

function loadSubs() {
  try {
    return JSON.parse(fs.readFileSync(SUBS_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function saveSubs(subs) {
  fs.writeFileSync(SUBS_FILE, JSON.stringify(subs, null, 2));
}

// Сохранить подписку
app.post('/api/subscribe', (req, res) => {
  const sub = req.body;
  const subs = loadSubs();
  const exists = subs.find(s => s.endpoint === sub.endpoint);
  if (!exists) {
    subs.push(sub);
    saveSubs(subs);
  }
  res.json({ ok: true });
});

// Отправить уведомление всем подписчикам
app.post('/api/notify', async (req, res) => {
  const { title, body } = req.body;
  const subs = loadSubs();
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

  saveSubs(subs);
  res.json({ sent, failed });
});

// Проверка, что сервер работает
app.get('/', (req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Backend running on port ' + PORT));