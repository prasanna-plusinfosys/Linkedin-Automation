const db = require('./db');
const logger = require('../utils/logger');

/**
 * Check if contact already received a message (deduplication)
 */
async function contactAlreadyMessaged(linkedinProfileUrl, daysBack = 30) {
  try {
    const result = await db.query(
      `SELECT EXISTS(
        SELECT 1 FROM messages m
        JOIN contacts c ON m.contact_id = c.id
        WHERE c.linkedin_profile_url = $1
        AND m.sent_at > NOW() - INTERVAL '${daysBack} days'
      ) AS already_messaged`,
      [linkedinProfileUrl]
    );
    return result.rows[0].already_messaged;
  } catch (error) {
    logger.error('Error checking if contact messaged', { error: error.message });
    throw error;
  }
}

/**
 * Save or update contact
 */
async function saveContact(contactData) {
  try {
    const result = await db.query(
      `INSERT INTO contacts (linkedin_profile_url, linkedin_id, full_name, headline, company, location, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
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
      ]
    );
    return result.rows[0].id;
  } catch (error) {
    logger.error('Error saving contact', { error: error.message });
    throw error;
  }
}

/**
 * Get eligible contacts for messaging
 */
async function getEligibleContacts(limit = 10) {
  try {
    const result = await db.query(
      `SELECT c.* FROM contacts c
       LEFT JOIN messages m ON c.id = m.contact_id AND m.sent_at > NOW() - INTERVAL '30 days'
       LEFT JOIN blocklist b ON c.id = b.contact_id
       WHERE b.id IS NULL
       AND m.id IS NULL
       AND c.is_active = TRUE
       ORDER BY c.created_at DESC
       LIMIT $1`,
      [limit]
    );
    return result.rows;
  } catch (error) {
    logger.error('Error getting eligible contacts', { error: error.message });
    throw error;
  }
}

/**
 * Save sent message
 */
async function saveMessage(contactId, messageContent, campaignId = null) {
  try {
    const result = await db.query(
      `INSERT INTO messages (contact_id, message_content, campaign_id, delivery_status)
       VALUES ($1, $2, $3, 'sent')
       RETURNING id`,
      [contactId, messageContent, campaignId]
    );
    return result.rows[0].id;
  } catch (error) {
    logger.error('Error saving message', { error: error.message });
    throw error;
  }
}

/**
 * Check daily message limit
 */
async function checkDailyLimitExceeded(dailyLimit) {
  try {
    const result = await db.query(
      `SELECT COUNT(*) as count FROM messages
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
 * Get today's message count
 */
async function getTodayMessageCount() {
  try {
    const result = await db.query(
      `SELECT COUNT(*) as count FROM messages
       WHERE sent_at >= CURRENT_DATE
       AND delivery_status = 'sent'`
    );
    return parseInt(result.rows[0].count);
  } catch (error) {
    logger.error('Error getting today message count', { error: error.message });
    throw error;
  }
}

/**
 * Start automation session
 */
async function startSession(sessionId) {
  try {
    const result = await db.query(
      `INSERT INTO automation_logs (session_id, status)
       VALUES ($1, 'running')
       RETURNING id`,
      [sessionId]
    );
    return result.rows[0].id;
  } catch (error) {
    logger.error('Error starting session', { error: error.message });
    throw error;
  }
}

/**
 * Update session
 */
async function updateSession(sessionId, data) {
  try {
    const updates = [];
    const values = [];
    let counter = 1;

    if (data.messagesCount !== undefined) {
      updates.push(`messages_sent = $${counter++}`);
      values.push(data.messagesCount);
    }
    if (data.contactsProcessed !== undefined) {
      updates.push(`contacts_processed = $${counter++}`);
      values.push(data.contactsProcessed);
    }
    if (data.errorsCount !== undefined) {
      updates.push(`errors_encountered = $${counter++}`);
      values.push(data.errorsCount);
    }
    if (data.status !== undefined) {
      updates.push(`status = $${counter++}`);
      values.push(data.status);
    }

    values.push(sessionId);

    if (updates.length === 0) return;

    await db.query(
      `UPDATE automation_logs SET ${updates.join(', ')} WHERE session_id = $${counter}`,
      values
    );
  } catch (error) {
    logger.error('Error updating session', { error: error.message });
    throw error;
  }
}

/**
 * End session
 */
async function endSession(sessionId, status = 'completed') {
  try {
    await db.query(
      `UPDATE automation_logs 
       SET end_time = NOW(), status = $1
       WHERE session_id = $2`,
      [status, sessionId]
    );
  } catch (error) {
    logger.error('Error ending session', { error: error.message });
    throw error;
  }
}

/**
 * Add contact to blocklist
 */
async function addToBlocklist(linkedinProfileUrl, reason = null) {
  try {
    // First, ensure the contact exists in contacts table
    const contactResult = await db.query(
      `SELECT id FROM contacts WHERE linkedin_profile_url = $1`,
      [linkedinProfileUrl]
    );
    
    let contactId = null;
    if (contactResult.rows.length > 0) {
      contactId = contactResult.rows[0].id;
    }
    
    // Add to blocklist - use linkedin_profile_url as the conflict target since it's always present
    await db.query(
      `INSERT INTO blocklist (contact_id, linkedin_profile_url, reason)
       VALUES ($1, $2, $3)
       ON CONFLICT (linkedin_profile_url) DO NOTHING`,
      [contactId, linkedinProfileUrl, reason]
    );
    
    logger.info(`Contact blocked: ${linkedinProfileUrl}`);
  } catch (error) {
    logger.error('Error adding to blocklist', { error: error.message });
    throw error;
  }
}

/**
 * Check if contact is blocked
 */
async function isBlocked(linkedinProfileUrl) {
  try {
    const result = await db.query(
      `SELECT EXISTS(
        SELECT 1 FROM blocklist 
        WHERE linkedin_profile_url = $1
      ) AS is_blocked`,
      [linkedinProfileUrl]
    );
    return result.rows[0].is_blocked;
  } catch (error) {
    logger.error('Error checking blocklist', { error: error.message });
    throw error;
  }
}

module.exports = {
  contactAlreadyMessaged,
  saveContact,
  getEligibleContacts,
  saveMessage,
  checkDailyLimitExceeded,
  getTodayMessageCount,
  startSession,
  updateSession,
  endSession,
  addToBlocklist,
  isBlocked,
};
