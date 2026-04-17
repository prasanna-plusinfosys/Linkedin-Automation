/**
 * pagination.js
 *
 * LinkedIn Automation - Paginated Search Mode
 *
 * Operates on: https://www.linkedin.com/search/results/people/?network=%5B%22F%22%5D
 *
 * This page uses hard pagination (10 results per page + Next button), so Chrome
 * never accumulates a massive DOM. Each page is freshly loaded, keeping memory low.
 *
 * State is persisted in the `pagination_state` table so the script resumes from where
 * it left off across sessions.
 *
 * Run:  npm run start-pagination
 */

const { v4: uuidv4 } = require('uuid');
const readline = require('readline');
const logger = require('./utils/logger');
const config = require('./config');
const db = require('./database/db');
const { setupPaginationDatabase } = require('./database/pagination-setup');
const pgQueries = require('./database/pagination-queries');
const { browserTool } = require('./browser/browserTool');
const { randomDelay, delayBetweenMessages } = require('./utils/delays');
const {
  hasExistingMessages,
  findConversationCloseRef,
  findMessageTextboxRef,
  sendMessageWhenDialogOpen,
} = require('./agents/contactParser');
const { generatePersonalizedMessage, classifyRole } = require('./agents/orchestrator');

// ─────────────────────────────────────────────────────────────────
//  Helpers
// ─────────────────────────────────────────────────────────────────

function askQuestion(query) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(query, ans => { rl.close(); resolve(ans); }));
}

/**
 * Parse contacts from the paginated search snapshot.
 *
 * DOM pattern observed in doc2.md (per listitem):
 *   - link "Send a message to <Name>" [ref=eX]
 *   - paragraph: <Headline>
 *   - paragraph: <Location>
 *   - /url: https://www.linkedin.com/in/<slug>/
 */
function parsePaginatedSnapshot(snapshotText) {
  const contacts = [];
  const seen = new Set();

  const lines = snapshotText.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Match: link "Send a message to NAME" [ref=eX]
    const msgMatch = line.match(/link\s+"Send a message to ([^"]+)"\s+\[ref=(e\d+)\]/i);
    if (!msgMatch) continue;

    const name = msgMatch[1].trim();
    const messageButtonRef = msgMatch[2];

    if (seen.has(name)) continue;
    seen.add(name);

    // Scan back up to 20 lines to find the /url (profile link)
    let profileUrl = null;
    let headline = null;
    let location = null;

    for (let j = Math.max(0, i - 20); j < i; j++) {
      const prev = lines[j].trim();

      // Profile URL line
      const urlMatch = prev.match(/\/url:\s*(https:\/\/www\.linkedin\.com\/in\/[^\s]+)/i);
      if (urlMatch && !profileUrl) {
        profileUrl = urlMatch[1].replace(/\/$/, '') + '/';
      }

      // Headline: "- paragraph: TEXT" (not special text)
      if (!headline) {
        const hMatch = prev.match(/^- paragraph:\s+(.+)$/);
        if (hMatch) {
          const txt = hMatch[1].trim();
          if (
            txt &&
            !txt.startsWith('http') &&
            !txt.includes('mutual connection') &&
            !txt.includes('1st') &&
            !txt.includes('2nd') &&
            txt.length > 3
          ) {
            headline = txt;
          }
        }
      }
    }

    // Scan forward a few lines for location (second paragraph after the name)
    for (let j = i + 1; j < Math.min(i + 10, lines.length); j++) {
      const next = lines[j].trim();
      const lMatch = next.match(/^- paragraph:\s+(.+)$/);
      if (lMatch) {
        const txt = lMatch[1].trim();
        if (txt && !txt.includes('mutual connection') && !txt.includes('1st') && !txt.includes('Message')) {
          if (!location) location = txt;
          else break;
        }
      }
    }

    contacts.push({
      name,
      messageButtonRef,
      linkedinProfileUrl: profileUrl,
      headline: headline || '',
      location: location || '',
    });
  }

  logger.info(`✓ Parsed ${contacts.length} contacts from paginated snapshot`);
  return contacts;
}

/**
 * Find the "Next" button ref in the paginated search snapshot.
 */
function findNextButtonRef(snapshotText) {
  const match = snapshotText.match(/button\s+"Next"\s+\[ref=(e\d+)\]/i);
  return match ? match[1] : null;
}

/**
 * Find a specific numbered page button ref, e.g. "Page 3".
 */
function findPageButtonRef(snapshotText, pageNumber) {
  const pattern = new RegExp(`button\\s+"Page\\s+${pageNumber}"\\s+\\[ref=(e\\d+)\\]`, 'i');
  const match = snapshotText.match(pattern);
  return match ? match[1] : null;
}

// ─────────────────────────────────────────────────────────────────
//  Per-contact message flow  (same as index-real.js logic)
// ─────────────────────────────────────────────────────────────────

async function processContact(contact, userId, filterRoles) {
  try {
    logger.info(`\n📨 Processing: ${contact.name}`);

    // Role filter
    if (filterRoles) {
      const isTarget = await classifyRole(contact);
      if (!isTarget) {
        logger.info(`  ⏭️  Skipping ${contact.name} - Role Mismatch`);
        const contactId = await pgQueries.saveContact({
          linkedinProfileUrl: contact.linkedinProfileUrl,
          fullName: contact.name,
          headline: contact.headline,
          location: contact.location,
          notes: 'Skipped - Role Mismatch',
        }, userId);
        await pgQueries.saveMessage(contactId, 'Skipped - Role Mismatch', null, userId);
        return false;
      }
    }

    await randomDelay(2000, 4000);

    // Click "Send a message" button
    logger.info(`  1️⃣  Clicking message button (@${contact.messageButtonRef})`);
    await browserTool.execute({ command: `click @${contact.messageButtonRef}` });
    await randomDelay(3000, 5000);

    // Snapshot to verify modal
    logger.info(`  📸 Verifying dialog opened...`);
    let snapshot = await browserTool.execute({ command: 'snapshot' });

    const snapLower = snapshot.toLowerCase();
    const modalOpened =
      findMessageTextboxRef(snapshot) ||
      findConversationCloseRef(snapshot) ||
      snapLower.includes('- dialog') ||
      snapLower.includes('write a message') ||
      snapLower.includes('close your conversation') ||
      snapLower.includes('press enter to send');

    if (!modalOpened) {
      logger.warn(`  ⏭️  Dialog not detected for ${contact.name}. Skipping (not saving to DB).`);
      return false;
    }

    // Already has messages?
    if (hasExistingMessages(snapshot)) {
      logger.info(`  ⏭️  Skipping ${contact.name} - existing conversation found`);

      // Close dialog with retries
      for (let t = 1; t <= 3; t++) {
        const closeRef = findConversationCloseRef(snapshot);
        if (closeRef) {
          await browserTool.execute({ command: `click @${closeRef}` });
        } else {
          await browserTool.execute({ command: 'press Escape' });
        }
        await randomDelay(1500, 3000);
        snapshot = await browserTool.execute({ command: 'snapshot' });
        if (!findConversationCloseRef(snapshot) && !findMessageTextboxRef(snapshot)) break;
      }

      // Save to DB
      const contactId = await pgQueries.saveContact({
        linkedinProfileUrl: contact.linkedinProfileUrl,
        fullName: contact.name,
        headline: contact.headline,
        location: contact.location,
      }, userId);
      await pgQueries.saveMessage(contactId, 'Skipped - existing conversation', null, userId);
      return false;
    }

    // Generate and send message
    logger.info(`  🤖 Generating personalized message...`);
    const message = await generatePersonalizedMessage(contact);

    logger.info(`  📤 Sending message...`);
    const msgId = await sendMessageWhenDialogOpen(message, browserTool);

    if (msgId) {
      const contactId = await pgQueries.saveContact({
        linkedinProfileUrl: contact.linkedinProfileUrl,
        fullName: contact.name,
        headline: contact.headline,
        location: contact.location,
      }, userId);
      await pgQueries.saveMessage(contactId, message, null, userId);
      logger.info(`  ✅ Message sent to ${contact.name}`);
      return true;
    }

    return false;
  } catch (err) {
    logger.error(`Error processing ${contact.name}`, { error: err.message });
    return false;
  }
}

// ─────────────────────────────────────────────────────────────────
//  Main pagination loop
// ─────────────────────────────────────────────────────────────────

const SEARCH_URL = 'https://www.linkedin.com/search/results/people/?network=%5B%22F%22%5D';

async function main(userId, filterRoles) {
  const sessionId = uuidv4();
  const startTime = Date.now();
  let sentCount = 0;
  let processedCount = 0;

  try {
    logger.info('═'.repeat(60));
    logger.info('🚀 LinkedIn Pagination Automation');
    logger.info(`📋 Session ID: ${sessionId}`);
    logger.info('═'.repeat(60));

    // Always start from page 1 per user request
    let currentPage = 1;
    logger.info(`📄 Starting fresh from page ${currentPage}`);
    logger.info(`ℹ️  Make sure Chrome/Brave is open at: ${SEARCH_URL}`);
    
    // Wait briefly for any pending page loads to settle
    logger.info('⏳ Waiting for page to stabilize...');
    await randomDelay(3000, 5000);

    while (true) {
      // Check daily limit
      const limitHit = await pgQueries.checkDailyLimitExceeded(config.automation.dailyMessageLimit);
      if (limitHit) {
        logger.warn('⛔ Daily message limit reached, stopping');
        break;
      }

      logger.info(`\n📄 Processing Page ${currentPage}...`);

      // Take snapshot of current page
      logger.info('📸 Taking snapshot...');
      const snapshot = await browserTool.execute({ command: 'snapshot' });

      if (!snapshot || snapshot.includes('Error:')) {
        logger.error('Failed to get snapshot, stopping pagination');
        break;
      }

      // Parse contacts on this page
      const pageContacts = parsePaginatedSnapshot(snapshot);

      if (pageContacts.length === 0) {
        logger.warn('No contacts found on page, might have reached end or a load error');
        break;
      }

      // Batch check which ones are NOT in the DB
      const allUrls = pageContacts.map(c => c.linkedinProfileUrl).filter(Boolean);
      const unprocessedUrls = new Set(await pgQueries.filterUnprocessedUrls(allUrls));

      const toProcess = pageContacts.filter(c => !c.linkedinProfileUrl || unprocessedUrls.has(c.linkedinProfileUrl));

      if (toProcess.length === 0) {
        logger.info(`  ⏭️ All ${pageContacts.length} contacts on Page ${currentPage} already exist in the database! Skipping page entirely.`);
      } else {
        logger.info(`  Found ${pageContacts.length} total contacts, ${toProcess.length} new (not in DB) will be processed.`);
      }

      for (const contact of toProcess) {
        const limitHit2 = await pgQueries.checkDailyLimitExceeded(config.automation.dailyMessageLimit);
        if (limitHit2) {
          logger.warn('⛔ Daily limit hit mid-page, stopping');
          break;
        }

        // Refresh DOM refs before clicking (refs change on the live page)
        try {
          const freshSnap = await browserTool.execute({ command: 'snapshot' });
          const freshContacts = parsePaginatedSnapshot(freshSnap);
          const freshMatch = freshContacts.find(c => c.name === contact.name);
          if (freshMatch) contact.messageButtonRef = freshMatch.messageButtonRef;
        } catch (e) {
          logger.debug('Could not refresh DOM refs', e.message);
        }

        const sent = await processContact(contact, userId, filterRoles);
        if (sent) sentCount++;
        processedCount++;

        await delayBetweenMessages();
      }

      // Move to next page
      logger.info(`\n➡️  Moving to page ${currentPage + 1}...`);

      // Re-snapshot to get fresh refs for Next button
      const navSnap = await browserTool.execute({ command: 'snapshot' });
      const nextRef = findNextButtonRef(navSnap);

      if (!nextRef) {
        logger.info('No "Next" button found – reached last page');
        // Reset page to 1 for next session
        await pgQueries.setCurrentPage(userId, 1);
        break;
      }

      currentPage++;
      await pgQueries.setCurrentPage(userId, currentPage);

      await browserTool.execute({ command: `click @${nextRef}` });
      await randomDelay(5000, 8000);
    }

    logger.info('\n' + '═'.repeat(60));
    logger.info('✅ Pagination Session Complete');
    logger.info(`📊 Page reached: ${currentPage}`);
    logger.info(`📊 Contacts processed: ${processedCount}`);
    logger.info(`📊 Messages sent: ${sentCount}`);
    logger.info(`📊 Duration: ${((Date.now() - startTime) / 1000).toFixed(1)}s`);
    logger.info('═'.repeat(60));

  } catch (err) {
    logger.error('Fatal error in pagination main', { error: err.message, stack: err.stack });
    process.exit(1);
  } finally {
    await db.close();
  }
}

// ─────────────────────────────────────────────────────────────────
//  Setup & Run
// ─────────────────────────────────────────────────────────────────

async function run() {
  try {
    const userId = config.user.userId;

    logger.info('🔧 Setting up pagination database tables...');
    await setupPaginationDatabase();

    // Backfill null user_ids
    try {
      await db.query('UPDATE pagination_contacts SET user_id = $1 WHERE user_id IS NULL', [userId]);
      await db.query('UPDATE pagination_messages SET user_id = $1 WHERE user_id IS NULL', [userId]);
    } catch (e) {
      logger.debug('Backfill skipped', e.message);
    }

    const filterAnswer = await askQuestion('\nSend to specific managerial roles? (Press Enter for YES, or type "all" to send to everyone): ');
    const filterRoles = filterAnswer.trim().toLowerCase() !== 'all';

    await main(userId, filterRoles);
  } catch (err) {
    logger.error('Setup failed', { error: err.message });
    process.exit(1);
  }
}

if (require.main === module) {
  run().catch(err => {
    logger.error('Unhandled error', { error: err.message });
    process.exit(1);
  });
}

module.exports = { run };
