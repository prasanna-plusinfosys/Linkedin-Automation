const db = require('./db');
const logger = require('../utils/logger');

const schema = `
-- Contacts Table
CREATE TABLE IF NOT EXISTS contacts (
    id SERIAL PRIMARY KEY,
    linkedin_profile_url TEXT UNIQUE NOT NULL,
    linkedin_id TEXT UNIQUE,
    full_name TEXT NOT NULL,
    headline TEXT,
    profile_image_url TEXT,
    company TEXT,
    location TEXT,
    notes TEXT,
    user_id TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contacts_linkedin_id ON contacts(linkedin_id);
CREATE INDEX IF NOT EXISTS idx_contacts_active ON contacts(is_active);

-- Messages Table
CREATE TABLE IF NOT EXISTS messages (
    id SERIAL PRIMARY KEY,
    contact_id INTEGER REFERENCES contacts(id) ON DELETE CASCADE,
    message_content TEXT NOT NULL,
    message_type VARCHAR(50) DEFAULT 'initial',
    sent_at TIMESTAMP DEFAULT NOW(),
    delivery_status VARCHAR(50) DEFAULT 'sent',
    response_received BOOLEAN DEFAULT FALSE,
    response_at TIMESTAMP,
    campaign_id INTEGER,
    user_id TEXT,
    metadata JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_contact ON messages(contact_id);
CREATE INDEX IF NOT EXISTS idx_messages_sent_at ON messages(sent_at);
CREATE INDEX IF NOT EXISTS idx_messages_status ON messages(delivery_status);

-- Campaigns Table
CREATE TABLE IF NOT EXISTS campaigns (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    start_date TIMESTAMP DEFAULT NOW(),
    end_date TIMESTAMP,
    is_active BOOLEAN DEFAULT TRUE,
    daily_limit INTEGER DEFAULT 20,
    messages_sent INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Automation Logs Table
CREATE TABLE IF NOT EXISTS automation_logs (
    id SERIAL PRIMARY KEY,
    session_id TEXT UNIQUE NOT NULL,
    start_time TIMESTAMP DEFAULT NOW(),
    end_time TIMESTAMP,
    contacts_processed INTEGER DEFAULT 0,
    messages_sent INTEGER DEFAULT 0,
    errors_encountered INTEGER DEFAULT 0,
    status VARCHAR(50) DEFAULT 'running',
    error_details TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_logs_session ON automation_logs(session_id);
CREATE INDEX IF NOT EXISTS idx_logs_status ON automation_logs(status);

-- Rate Limits Table
CREATE TABLE IF NOT EXISTS rate_limits (
    id SERIAL PRIMARY KEY,
    action_type VARCHAR(50) NOT NULL,
    daily_count INTEGER DEFAULT 0,
    last_reset TIMESTAMP DEFAULT NOW(),
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_action ON rate_limits(action_type);

-- Blocklist Table
CREATE TABLE IF NOT EXISTS blocklist (
    id SERIAL PRIMARY KEY,
    contact_id INTEGER REFERENCES contacts(id),
    linkedin_profile_url TEXT,
    reason TEXT,
    blocked_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_blocklist_contact ON blocklist(contact_id);
`;

async function setupDatabase() {
  try {
    logger.info('Setting up database schema...');
    
    // Split schema into individual statements and execute
    const statements = schema
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0);
    
    for (const statement of statements) {
      await db.query(statement);
    }
    
    logger.info('✅ Database schema setup completed successfully');
  } catch (error) {
    logger.error('Database setup failed', { error: error.message });
    throw error;
  }
}

async function resetDatabase() {
  try {
    logger.warn('⚠️ Resetting database (dropping all tables)...');
    
    const dropStatements = [
      'DROP TABLE IF EXISTS blocklist CASCADE',
      'DROP TABLE IF EXISTS rate_limits CASCADE',
      'DROP TABLE IF EXISTS automation_logs CASCADE',
      'DROP TABLE IF EXISTS messages CASCADE',
      'DROP TABLE IF EXISTS campaigns CASCADE',
      'DROP TABLE IF EXISTS contacts CASCADE',
    ];
    
    for (const statement of dropStatements) {
      await db.query(statement);
    }
    
    logger.info('✅ Database reset completed');
    
    // Setup fresh schema
    await setupDatabase();
  } catch (error) {
    logger.error('Database reset failed', { error: error.message });
    throw error;
  }
}

// Run setup if called directly
if (require.main === module) {
  setupDatabase()
    .then(() => {
      console.log('✅ Database setup complete');
      process.exit(0);
    })
    .catch((error) => {
      console.error('❌ Database setup failed:', error);
      process.exit(1);
    });
}

module.exports = {
  setupDatabase,
  resetDatabase,
};
