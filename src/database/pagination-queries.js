const db = require('./db');
const logger = require('../utils/logger');

/**
 * Check if contact already exists in pagination_contacts table
 */
async function contactAlreadyMessaged(linkedinProfileUrl, fullName = '') {
  try {
    const result = await db.query(
      `SELECT EXISTS(
        SELECT 1 FROM pagination_contacts c
        WHERE c.linkedin_profile_url = $1
        OR ($2 != '' AND c.full_name ILIKE $2 || '%')
      ) AS already_messaged`,
      [linkedinProfileUrl, fullName]
    );
    return result.rows[0].already_messaged;
  } catch (error) {
    logger.error('Error checking pagination contact', { error: error.message });
    throw error;
  }
}

/**
 * Save contact to pagination_contacts
 */
async function saveContact(contactData, userId = null) {
  try {
    const result = await db.query(
      `INSERT INTO pagination_contacts (linkedin_profile_url, linkedin_id, full_name, headline, company, location, notes, user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (linkedin_profile_url) DO UPDATE SET
         updated_at = NOW(),
         headline = EXCLUDED.headline,
         company = EXCLUDED.company,
         location = EXCLUDED.location
       RETURNING id`,
      [
        contactData.linkedinProfileUrl,
        contactData.linkedinId || null,
        contactData.fullName,
        contactData.headline || null,
        contactData.company || null,
        contactData.location || null,
        contactData.notes || null,
        userId,
      ]
    );
    return result.rows[0].id;
  } catch (error) {
    logger.error('Error saving pagination contact', { error: error.message });
    throw error;
  }
}

/**
 * Save sent message to pagination_messages
 */
async function saveMessage(contactId, messageContent, campaignId = null, userId = null) {
  try {
    const result = await db.query(
      `INSERT INTO pagination_messages (contact_id, message_content, campaign_id, user_id, delivery_status)
       VALUES ($1, $2, $3, $4, 'sent')
       RETURNING id`,
      [contactId, messageContent, campaignId, userId]
    );
    return result.rows[0].id;
  } catch (error) {
    logger.error('Error saving pagination message', { error: error.message });
    throw error;
  }
}

/**
 * Check daily message limit against pagination_messages
 */
async function checkDailyLimitExceeded(dailyLimit) {
  try {
    const result = await db.query(
      `SELECT COUNT(*) as count FROM pagination_messages
       WHERE sent_at >= CURRENT_DATE
       AND delivery_status = 'sent'`
    );
    const todayCount = parseInt(result.rows[0].count);
    return todayCount >= dailyLimit;
  } catch (error) {
    logger.error('Error checking daily limit', { error: error.message });
    throw error;
  }
}

/**
 * Get stored current page number for a user
 */
async function getCurrentPage(userId) {
  try {
    const result = await db.query(
      `SELECT current_page FROM pagination_state WHERE user_id = $1`,
      [userId]
    );
    if (result.rows.length === 0) return 1;
    return result.rows[0].current_page;
  } catch (error) {
    logger.warn('Could not get current page, defaulting to 1', { error: error.message });
    return 1;
  }
}

/**
 * Upsert current page number for a user
 */
async function setCurrentPage(userId, pageNumber) {
  try {
    await db.query(
      `INSERT INTO pagination_state (user_id, current_page, last_run)
       VALUES ($1, $2, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         current_page = EXCLUDED.current_page,
         last_run = NOW(),
         updated_at = NOW()`,
      [userId, pageNumber]
    );
  } catch (error) {
    logger.error('Error saving page state', { error: error.message });
  }
}

/**
 * Batch check which URLs from the given list are NOT already in the DB
 */
async function filterUnprocessedUrls(urls) {
  try {
    if (!urls || urls.length === 0) return [];
    const result = await db.query(
      `SELECT linkedin_profile_url FROM pagination_contacts
       WHERE linkedin_profile_url = ANY($1::text[])`,
      [urls]
    );
    const alreadyDone = new Set(result.rows.map(r => r.linkedin_profile_url));
    return urls.filter(u => !alreadyDone.has(u));
  } catch (error) {
    logger.error('Error filtering unprocessed URLs', { error: error.message });
    return urls; // fallback: return all
  }
}

module.exports = {
  contactAlreadyMessaged,
  saveContact,
  saveMessage,
  checkDailyLimitExceeded,
  getCurrentPage,
  setCurrentPage,
  filterUnprocessedUrls,
};
