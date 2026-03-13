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
  
  const contactMap = {};

  // Pattern A: Traditional "Send a message to [Name]" button
  const buttonPattern = /button\s+"Send a message to ([^"]+)"\s+\[ref=(e\d+)\]/gm;
  let match;
  while ((match = buttonPattern.exec(snapshotText)) !== null) {
    const name = match[1].trim();
    if (!contactMap[name]) {
      contactMap[name] = { name, messageButtonRef: match[2], headline: 'LinkedIn Connection' };
    }
  }

  // Pattern B: New style "- link "Name" [ref=eX]" followed by "- link "Message" [ref=eY]"
  // This usually appears in the "Manage Connections" list
  const lines = snapshotText.split('\n');
  for (let i = 0; i < lines.length - 1; i++) {
    const currentLine = lines[i].trim();
    const nextLine = lines[i+1]?.trim() || '';
    
    const nameMatch = currentLine.match(/^-?\s*link\s+"([^"]+)"\s+\[ref=(e\d+)\]/);
    const messageMatch = nextLine.match(/^-?\s*link\s+"Message"\s+\[ref=(e\d+)\]/);

    if (nameMatch && messageMatch) {
      const name = nameMatch[1].trim();
      // Filter out common UI elements that aren't names
      if (name.length > 3 && !['Message', 'Connect', 'Follow', 'About', 'Jobs'].includes(name)) {
         if (!contactMap[name]) {
            contactMap[name] = { name, messageButtonRef: messageMatch[1], headline: 'LinkedIn Connection' };
         }
      }
    }
  }

  // Final Step: Refine headlines for all found contacts
  Object.values(contactMap).forEach(contact => {
    const escapedName = contact.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    
    // Strategy 1: Look for "Member's occupation" pattern
    const memberPattern = new RegExp(
      `link "Member.*?name ${escapedName}.*?Member.*?occupation\\s+([^\\n|"]+?)(?=\\"|\\||\\n|Member|time|$)`,
      'is'
    );
    const memberMatch = memberPattern.exec(snapshotText);
    if (memberMatch) {
      contact.headline = memberMatch[1].trim();
      return;
    }

    // Strategy 2: Look for a link that starts with the name and contains a pipe or is very long
    // Format: - link "Name Headline" [ref=eX]
    const combinedPattern = new RegExp(
      `- link "(${escapedName}\\s+[^"]+)"\\s+\\[ref=e\\d+\\]`,
      'i'
    );
    const combinedMatch = combinedPattern.exec(snapshotText);
    if (combinedMatch) {
      // Remove the name part to get the headline
      contact.headline = combinedMatch[1].replace(new RegExp(`^${escapedName}\\s+`, 'i'), '').trim();
    }
  });
  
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
 * Find the close button ref for an open LinkedIn message conversation modal.
 */
function findConversationCloseRef(snapshotText) {
  if (!snapshotText || snapshotText.trim().length === 0) {
    return null;
  }

  const patterns = [
    /button\s+"Close your conversation with [^"]+"\s+\[ref=(e\d+)\]/i,
    /link\s+"Close your conversation with [^"]+"\s+\[ref=(e\d+)\]/i,
    /"Close your conversation with [^"]+"\s+\[ref=(e\d+)\]/i,
  ];

  for (const pattern of patterns) {
    const match = snapshotText.match(pattern);
    if (match) {
      return match[1];
    }
  }

  return null;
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
 * Simulation of human typing using multiple keyboard commands
 * Includes word-by-word typing, typos, and corrections
 */
async function executeHumanTyping(message, browserTool) {
  const { randomDelay } = require('../utils/delays');
  const words = message.split(' ');

  const splitWordIntoChunks = (word) => {
    const chunks = [];
    let index = 0;

    while (index < word.length) {
      const remaining = word.length - index;
      let chunkSize;

      if (remaining <= 2) {
        chunkSize = remaining;
      } else if (remaining <= 4) {
        chunkSize = Math.min(2, remaining - 1);
      } else {
        chunkSize = Math.floor(Math.random() * 2) + 2; // 2-3 chars
      }

      chunks.push(word.slice(index, index + chunkSize));
      index += chunkSize;
    }

    return chunks;
  };
  
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    
    // Randomly introduce a typo (2% chance)
    const shouldMakeTypo = Math.random() < 0.02 && word.length > 3;
    
    if (shouldMakeTypo) {
      // Create a typo by replacing the last character
      const typoWord = word.substring(0, word.length - 1) + String.fromCharCode(97 + Math.floor(Math.random() * 26));
      await browserTool.execute({ command: `keyboard type "${typoWord}"` });
      await randomDelay(120, 260); // Brief "confusion" pause
      
      // Fix: Backspace and type correct char
      await browserTool.execute({ command: `press Backspace` });
      await randomDelay(60, 140);
      await browserTool.execute({ command: `keyboard type "${word.slice(-1)}"` });
    } else {
      const chunks = splitWordIntoChunks(word);

      for (let j = 0; j < chunks.length; j++) {
        await browserTool.execute({ command: `keyboard type "${chunks[j]}"` });

        if (j < chunks.length - 1) {
          await randomDelay(70, 160);
        }
      }
    }

    // Add space after word
    if (i < words.length - 1) {
      await browserTool.execute({ command: `keyboard type " "` });
    }

    // Natural pauses closer to normal chat typing speed.
    const isEndofSentence = /[.!?]$/.test(word);
    const isMidSentencePause = /[,;:]$/.test(word);
    const pauseMin = isEndofSentence ? 260 : isMidSentencePause ? 140 : 45;
    const pauseMax = isEndofSentence ? 520 : isMidSentencePause ? 260 : 140;
    await randomDelay(pauseMin, pauseMax);
  }
}

/**
 * Execute browser commands to send message to a contact
 * Follows the flow: Click Message -> Human Typing -> Control+Enter -> Close
 */
async function executeMessageSend(contact, message, browserTool) {
  try {
    logger.info(`\n📤 Sending message to ${contact.name}...`);
    
    // Step 1: Click message button
    logger.info(`  1️⃣ Clicking message button (@${contact.messageButtonRef})`);
    await browserTool.execute({ command: `click @${contact.messageButtonRef}` });
    await delayBetweenActions();
    
    try {
      logger.info(`  📸 Taking screenshot of message popup...`);
      require('child_process').execSync('npx agent-browser --cdp 9222 screenshot out.png', { stdio: 'ignore' });
    } catch (e) {
      logger.debug('Failed to take screenshot', e.message);
    }

    // Step 2: Use human-like keyboard typing
    logger.info(`  2️⃣ Typing message with human-like rhythm...`);
    await executeHumanTyping(message, browserTool);
    await delayBetweenActions();
    
    // Step 3: Press Control+Enter to send
    logger.info(`  3️⃣ Sending message (Pressing Control+Enter)...`);
    await browserTool.execute({ command: `press Control+Enter` });
    
    // Wait for message to be sent and UI to update
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Step 4: Take FRESH snapshot of the popup to find the close button
    logger.info(`  4️⃣ Finding cross button to close popup (taking fresh snapshot)...`);
    const popupSnapshot = await browserTool.execute({ command: 'snapshot -i' });

    const closeRef = findConversationCloseRef(popupSnapshot);

    if (closeRef) {
      logger.info(`  5️⃣ Clicking close button (@${closeRef})`);
      await browserTool.execute({ command: `click @${closeRef}` });
    } else {
      logger.warn('  ⚠️ Could not find "Close your conversation with ..." button, attempting to press Escape multiple times');
      await browserTool.execute({ command: 'press Escape' });
      await delayBetweenActions();
      await browserTool.execute({ command: 'press Escape' });
    }
    
    await delayBetweenActions();

    // Step 6: Take another snapshot after closing so the next profile uses fresh refs
    logger.info(`  🔄 Taking post-close snapshot before continuing to the next profile...`);
    const postCloseSnapshot = await browserTool.execute({ command: 'snapshot -i' });
    const remainingCloseRef = findConversationCloseRef(postCloseSnapshot);

    if (remainingCloseRef) {
      logger.warn(`  ⚠️ Conversation modal still appears open after close attempt (@${remainingCloseRef}), retrying once with the fresh ref...`);
      await browserTool.execute({ command: `click @${remainingCloseRef}` });
      await delayBetweenActions();
      await browserTool.execute({ command: 'snapshot -i' });
    }

    try {
      logger.info(`  📸 Taking final screenshot...`);
      require('child_process').execSync('npx agent-browser --cdp 9222 screenshot out.png', { stdio: 'ignore' });
    } catch (e) {
      logger.debug('Failed to take screenshot', e.message);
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
  findConversationCloseRef,
};
