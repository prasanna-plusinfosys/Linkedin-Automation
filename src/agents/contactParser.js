const fs = require('fs');
const logger = require('../utils/logger');
const { delayBetweenActions, delayTyping } = require('../utils/delays');

/**
 * Parse snapshot output from agent-browser to extract contacts
 */
function parseSnapshot(snapshotText) {
  const contacts = [];
  
  if (!snapshotText || snapshotText.trim().length === 0) {
    logger.warn('Snapshot text is empty');
    return contacts;
  }
  
  // Refined pattern to match message buttons
  const messageButtonPattern = /button\s+"Send a message to ([^"]+)"\s+\[ref=(e\d+)\]/gm;
  
  let match;
  const contactMap = {};
  
  while ((match = messageButtonPattern.exec(snapshotText)) !== null) {
    const contactName = match[1].trim();
    const ref = match[2].trim();
    
    // Extract headline by looking for the link containing the name and occupation
    const escapedName = contactName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Flexible pattern to handle encoding variations of "Member's" and different quotes
    const headlinePattern = new RegExp(
      `link "Member.*?name ${escapedName}.*?Member.*?occupation\\s+([^\\n|"]+?)(?=\\"|\\||\\n|Member|time|$)`,
      'is'
    );
    
    const headlineMatch = headlinePattern.exec(snapshotText);
    const headline = headlineMatch ? headlineMatch[1].trim() : 'LinkedIn Connection';
    
    if (!contactMap[contactName]) {
      contactMap[contactName] = {
        name: contactName,
        messageButtonRef: ref,
        headline: headline
      };
    }
  }
  
  const results = Object.values(contactMap);
  logger.info(`✓ Parsed ${results.length} contacts from snapshot`);
  return results;
}

/**
 * Convert raw snapshot text to a structured JSON format
 */
function snapshotToJson(snapshotText) {
  const lines = snapshotText.split('\n');
  const elements = [];
  
  const elementPattern = /^\s*-\s*(\w+)\s+"([^"]*)"\s+\[ref=([^\]]+)\]/i;
  
  lines.forEach(line => {
    const match = elementPattern.exec(line);
    if (match) {
      elements.push({
        type: match[1].toLowerCase(),
        text: match[2],
        ref: match[3]
      });
    }
  });
  
  return elements;
}

/**
 * Display contacts for user confirmation
 */
function displayContacts(contacts) {
  logger.info('\n' + '═'.repeat(60));
  logger.info('📋 Found LinkedIn Connections Ready to Message:');
  logger.info('═'.repeat(60));
  
  contacts.forEach((contact, index) => {
    logger.info(`\n${index + 1}. ${contact.name}`);
    logger.info(`   💼 ${contact.headline}`);
    logger.info(`   🔘 Message Button: ${contact.messageButtonRef}`);
  });
  
  logger.info('\n' + '═'.repeat(60));
  return contacts;
}

/**
 * Get user confirmation via stdin
 */
function getUserConfirmation() {
  return new Promise((resolve) => {
    const readline = require('readline');
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    
    rl.question('\n✅ Do you want to send messages to these contacts? (yes/no): ', (answer) => {
      rl.close();
      resolve(answer.toLowerCase() === 'yes' || answer.toLowerCase() === 'y');
    });
  });
}

/**
 * Execute browser commands to send message to a contact
 * Follows the flow: Click Message -> Type -> Control+Enter -> Close
 */
async function executeMessageSend(contact, message, browserTool) {
  try {
    logger.info(`\n📤 Sending message to ${contact.name}...`);
    
    // Step 1: Click message button
    logger.info(`  1️⃣ Clicking message button (@${contact.messageButtonRef})`);
    await browserTool.execute({ command: `click @${contact.messageButtonRef}` });
    await delayBetweenActions();
    
    // Step 2: Use keyboard to type the message
    // Note: Typing directly after click assumes focus is in the textbox
    logger.info(`  2️⃣ Typing message...`);
    await browserTool.execute({ command: `keyboard type "${message}"` });
    await delayBetweenActions();
    
    // Step 3: Press Control+Enter to send
    logger.info(`  3️⃣ Sending message (Pressing Control+Enter)...`);
    await browserTool.execute({ command: `press Control+Enter` });
    await delayBetweenActions();
    
    // Step 4: Take snapshot of the popup to find the close button
    logger.info(`  4️⃣ Finding cross button to close tab...`);
    const popupSnapshot = await browserTool.execute({ command: 'snapshot -i' });
    
    // Look for close/dismiss buttons
    // Common patterns: "Close your conversation", "Dismiss", or buttons near the top
    const closeMatch = popupSnapshot.match(/button\s+"(?:Close|Dismiss)[^"]*"\s+\[ref=(e\d+)\]/i) || 
                      popupSnapshot.match(/button\s+"[^"]*conversation"[^[]*\[ref=(e\d+)\]/i);
    
    if (closeMatch) {
      const closeRef = closeMatch[1];
      logger.info(`  5️⃣ Clicking close button (@${closeRef})`);
      await browserTool.execute({ command: `click @${closeRef}` });
    } else {
      logger.warn('  ⚠️ Could not find close button, attempting to press Escape');
      await browserTool.execute({ command: 'press Escape' });
    }
    
    logger.info(`✅ Message sequence completed for ${contact.name}`);
    return true;
  } catch (error) {
    logger.error(`Failed to send message to ${contact.name}`, { error: error.message });
    return false;
  }
}

/**
 * Load snapshot from file (for testing)
 */
function loadSnapshotFromFile(filePath) {
  try {
    // Read the file buffer first
    const buffer = fs.readFileSync(filePath);
    
    // Check for UTF-16 BOM
    if (buffer[0] === 0xFF && buffer[1] === 0xFE) {
      return buffer.toString('utf16le');
    }
    
    // Fallback to UTF-8
    return buffer.toString('utf-8');
  } catch (error) {
    logger.error('Failed to load snapshot file', { error: error.message });
    return null;
  }
}

module.exports = {
  parseSnapshot,
  displayContacts,
  getUserConfirmation,
  executeMessageSend,
  loadSnapshotFromFile,
  snapshotToJson,
};
