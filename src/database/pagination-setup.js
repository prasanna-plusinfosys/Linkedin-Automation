const db = require('./db');
const logger = require('../utils/logger');

const schema = `
-- Pagination Contacts Table
CREATE TABLE IF NOT EXISTS pagination_contacts (
    id SERIAL PRIMARY KEY,
    linkedin_profile_url TEXT UNIQUE NOT NULL,
    linkedin_id TEXT,
    full_name TEXT NOT NULL,
    headline TEXT,
    company TEXT,
    location TEXT,
    notes TEXT,
    user_id TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_contacts_url ON pagination_contacts(linkedin_profile_url);
CREATE INDEX IF NOT EXISTS idx_pg_contacts_name ON pagination_contacts(full_name);

-- Pagination Messages Table
CREATE TABLE IF NOT EXISTS pagination_messages (
    id SERIAL PRIMARY KEY,
    contact_id INTEGER REFERENCES pagination_contacts(id) ON DELETE CASCADE,
    message_content TEXT NOT NULL,
    message_type VARCHAR(50) DEFAULT 'initial',
    sent_at TIMESTAMP DEFAULT NOW(),
    delivery_status VARCHAR(50) DEFAULT 'sent',
    campaign_id INTEGER,
    user_id TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_messages_contact ON pagination_messages(contact_id);
CREATE INDEX IF NOT EXISTS idx_pg_messages_sent_at ON pagination_messages(sent_at);

-- Pagination State Table (tracks current page number)
CREATE TABLE IF NOT EXISTS pagination_state (
    id SERIAL PRIMARY KEY,
    user_id TEXT UNIQUE NOT NULL,
    current_page INTEGER DEFAULT 1,
    last_run TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
`;

async function setupPaginationDatabase() {
  try {
    logger.info('Setting up pagination database tables...');
    await db.query(schema);
    logger.info('✓ Pagination database tables created');
  } catch (error) {
    logger.error('Failed to setup pagination database', { error: error.message });
    throw error;
  }
}

// Run directly if called via node
if (require.main === module) {
  setupPaginationDatabase()
    .then(() => {
      logger.info('✓ Pagination DB setup complete');
      process.exit(0);
    })
    .catch((err) => {
      logger.error('Setup failed', { error: err.message });
      process.exit(1);
    });
}

module.exports = { setupPaginationDatabase };
