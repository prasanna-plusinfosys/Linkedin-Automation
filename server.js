require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const dbQueries = require('./src/database/queries');
const db = require('./src/database/db'); // for direct custom queries if needed
const config = require('./src/config');

const app = express();
const PORT = process.env.API_PORT || 3001;

app.use(cors());
app.use(express.json());

// Path to settings file
const settingsPath = path.join(__dirname, 'settings.json');

// Ensure settings exist
function getSettings() {
  if (fs.existsSync(settingsPath)) {
    return JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
  }
  const defaultSettings = {
    delays: config.delays,
    prompt: "You are an expert LinkedIn networker. Your goal is to connect with professionals and send them personalized, engaging messages based on their profile."
  };
  fs.writeFileSync(settingsPath, JSON.stringify(defaultSettings, null, 2));
  return defaultSettings;
}

// 1. Stats API
app.get('/api/stats', async (req, res) => {
  try {
    const todayCount = await dbQueries.getTodayMessageCount();
    
    // Get total sent ever
    const totalResult = await db.query(`SELECT COUNT(*) as count FROM messages WHERE delivery_status = 'sent'`);
    const totalSent = parseInt(totalResult.rows[0].count);

    // Get active campaigns or active contacts
    const activeContactsResult = await db.query(`SELECT COUNT(*) as count FROM contacts WHERE is_active = TRUE`);
    const activeContacts = parseInt(activeContactsResult.rows[0].count);

    res.json({
      todayCount,
      totalSent,
      activeContacts
    });
  } catch (error) {
    console.error('Stats error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 2. History API
app.get('/api/history', async (req, res) => {
  try {
    const { startDate, endDate, limit = 50, offset = 0 } = req.query;
    let query = `
      SELECT m.id, m.message_content, m.sent_at, m.delivery_status, c.full_name, c.linkedin_profile_url, c.headline 
      FROM messages m
      JOIN contacts c ON m.contact_id = c.id
      WHERE 1=1
    `;
    const values = [];
    let counter = 1;

    if (startDate) {
      query += ` AND m.sent_at >= $${counter++}`;
      values.push(startDate);
    }
    if (endDate) {
      query += ` AND m.sent_at <= $${counter++}`;
      values.push(endDate);
    }

    query += ` ORDER BY m.sent_at DESC LIMIT $${counter++} OFFSET $${counter++}`;
    values.push(limit, offset);

    const historyResult = await db.query(query, values);
    res.json(historyResult.rows);
  } catch (error) {
    console.error('History error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 3. Settings API
app.get('/api/settings', (req, res) => {
  try {
    const settings = getSettings();
    res.json(settings);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/settings', (req, res) => {
  try {
    const currentSettings = getSettings();
    const newSettings = { ...currentSettings, ...req.body };
    fs.writeFileSync(settingsPath, JSON.stringify(newSettings, null, 2));
    
    // Update config object in memory so if imported elsewhere it gets updated (optional depending on architecture)
    if (req.body.delays) {
      Object.assign(config.delays, req.body.delays);
    }

    res.json({ success: true, settings: newSettings });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 4. Automation Control API
let automationProcess = null;

app.post('/api/start', (req, res) => {
  if (automationProcess) {
    return res.status(400).json({ error: 'Automation is already running' });
  }

  // Spawn node src/index-real.js
  automationProcess = spawn('npm', ['run', 'start-real'], { cwd: process.cwd(), shell: true });

  automationProcess.stdout.on('data', (data) => {
    // Append to a local file or just let the existing logger handle it
  });

  automationProcess.stderr.on('data', (data) => {
    console.error(`Automation Error: ${data}`);
  });

  automationProcess.on('close', (code) => {
    console.log(`Automation process exited with code ${code}`);
    automationProcess = null;
  });

  res.json({ success: true, message: 'Automation started' });
});

app.post('/api/stop', (req, res) => {
  if (!automationProcess) {
    return res.status(400).json({ error: 'Automation is not running' });
  }

  automationProcess.kill('SIGTERM');
  automationProcess = null;
  res.json({ success: true, message: 'Automation stopped' });
});

app.get('/api/status', (req, res) => {
  res.json({ running: !!automationProcess });
});

// 5. Screenshot API
app.get('/api/screenshot', (req, res) => {
  const screenshotPath = path.join(__dirname, 'out.png');
  if (fs.existsSync(screenshotPath)) {
    // Send file with cache control to prevent browser caching if trying to view live
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(screenshotPath);
  } else {
    res.status(404).json({ error: 'Screenshot not found' });
  }
});

// 6. Logs API (Tail last 100 lines)
app.get('/api/logs', (req, res) => {
  const logPath = path.join(__dirname, 'logs', 'automation.log');
  if (fs.existsSync(logPath)) {
    // Read the last part of the file for simplicity
    const stat = fs.statSync(logPath);
    const stream = fs.createReadStream(logPath, {
      start: Math.max(0, stat.size - 10000), // read last ~10KB
    });
    
    let logs = '';
    stream.on('data', chunk => logs += chunk);
    stream.on('end', () => {
      // split by lines and return last N
      const lines = logs.split('\n').filter(Boolean);
      res.json(lines.slice(-100)); // last 100 lines
    });
  } else {
    res.json([]);
  }
});

app.listen(PORT, () => {
  console.log(`API Server running on port ${PORT}`);
});
