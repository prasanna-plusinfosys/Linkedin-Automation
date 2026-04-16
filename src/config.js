require('dotenv').config();
const fs = require('fs');
const path = require('path');

const userSettingsPath = path.join(__dirname, '..', 'settings.json');
let userSettings = {};
if (fs.existsSync(userSettingsPath)) {
  try {
    userSettings = JSON.parse(fs.readFileSync(userSettingsPath, 'utf8'));
  } catch (err) {
    console.error('Error reading settings.json', err);
  }
}

module.exports = {
  user: {
    senderName: process.env.SENDER_NAME || 'Jose',
    userId: process.env.USER_ID || 'default_user'
  },
  database: {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'linkedin_automation',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
  },
  ollama: {
    baseURL: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
    model: process.env.OLLAMA_MODEL || 'llama3.1:8b',
    timeout: 60000,
    prompt: userSettings.prompt || undefined
  },
  linkedin: {
    email: process.env.LINKEDIN_EMAIL,
    password: process.env.LINKEDIN_PASSWORD,
  },
  automation: {
    dailyMessageLimit: parseInt(process.env.DAILY_MESSAGE_LIMIT || '20'),
    messagesPerHour: parseInt(process.env.MESSAGES_PER_HOUR || '5'),
    maxSessionDuration: 7200000, // 2 hours
    breakFrequency: 900000, // 15 min
    debug: process.env.DEBUG === 'true',
  },
  delays: {
    minBetweenActions: 100,
    maxBetweenActions: 500,
    minBetweenMessages: 10000,
    maxBetweenMessages: 20000, // Reduced for testing
    sessionBreakMin: 300000,
    sessionBreakMax: 600000,
    ...(userSettings.delays || {})
  },
};
