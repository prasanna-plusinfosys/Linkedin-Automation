const { Pool } = require('pg');
const config = require('../config');
const logger = require('../utils/logger');

const pool = new Pool(config.database);

pool.on('error', (err) => {
  logger.error('Unexpected error on idle client', { error: err });
});

/**
 * Execute a query
 */
async function query(text, params) {
  const start = Date.now();
  try {
    const result = await pool.query(text, params);
    const duration = Date.now() - start;
    if (config.automation.debug) {
      logger.debug(`Executed query in ${duration}ms`, { text: text.substring(0, 50) });
    }
    return result;
  } catch (error) {
    logger.error('Query error', { text, params, error: error.message });
    throw error;
  }
}

/**
 * Get a client for transactions
 */
async function getClient() {
  return pool.connect();
}

/**
 * Close pool
 */
async function close() {
  await pool.end();
  logger.info('Database connection closed');
}

module.exports = {
  query,
  getClient,
  close,
  pool,
};
