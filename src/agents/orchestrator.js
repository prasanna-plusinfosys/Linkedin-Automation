const { generateText } = require('ai');
const logger = require('../utils/logger');
const { browserTool } = require('../browser/browserTool');
const { delayBetweenMessages, sessionBreak, randomDelay } = require('../utils/delays');
const dbQueries = require('../database/queries');
const config = require('../config');
const { hasExistingMessages, findConversationCloseRef, findMessageTextboxRef, sendMessageWhenDialogOpen } = require('./contactParser');

/**
 * Main Orchestrator Agent - coordinates the entire automation workflow
 */
async function createOllamaProvider() {
  // For now, we'll use a basic fetch-based provider for Ollama
  // This allows us to use the Vercel AI SDK generateText with Ollama
  
  return {
    id: 'ollama',
    standardChatCompletionCall: async (options) => {
      const response = await fetch(`${config.ollama.baseURL}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: config.ollama.model,
          prompt: options.messages[0].content,
          stream: false,
          temperature: 0.7,
        }),
      });
      
      const data = await response.json();
      return {
        text: data.response || '',
        finish_reason: 'stop',
      };
    },
  };
}

async function runOrchestratorAgent(sessionId, contactList = []) {
  try {
    logger.info('🚀 Starting Orchestrator Agent');
    
    const totalContacts = contactList.length;
    let processedCount = 0;
    let sentCount = 0;
    let sessionCounter = 0;
    
    for (const contact of contactList) {
      // Check session break
      if (sessionCounter % 3 === 0 && sessionCounter > 0) {
        await sessionBreak();
      }
      
      // Check daily limit
      const dailyLimitExceeded = await dbQueries.checkDailyLimitExceeded(
        config.automation.dailyMessageLimit
      );
      
      if (dailyLimitExceeded) {
        logger.warn('⛔ Daily message limit reached, stopping');
        break;
      }
      
      // Check if already messaged
      const alreadyMessaged = await dbQueries.contactAlreadyMessaged(contact.linkedinProfileUrl, contact.fullName || contact.name);
      
      if (alreadyMessaged) {
        logger.info(`⏭️  Skipping ${contact.fullName} - already in database`);
        processedCount++;
        continue;
      }
      
      logger.info(`📨 Processing contact: ${contact.fullName}`);
      
      try {
        // Run Message Agent
        const messageId = await runMessageAgent(contact);
        
        if (messageId) {
          sentCount++;
          logger.info(`✅ Message sent to ${contact.fullName}`);
        }
      } catch (error) {
        logger.error(`Failed to send message to ${contact.fullName}`, { 
          error: error.message 
        });
      }
      
      processedCount++;
      sessionCounter++;
      
      // Delay between messages
      await delayBetweenMessages();
      
      // Update session
      await dbQueries.updateSession(sessionId, {
        contactsProcessed: processedCount,
        messagesCount: sentCount,
      });
    }
    
    logger.info(`✅ Orchestrator completed: ${sentCount}/${totalContacts} messages sent`);
    await dbQueries.endSession(sessionId, 'completed');
    
    return { sentCount, processedCount };
  } catch (error) {
    logger.error('Orchestrator error', { error: error.message });
    await dbQueries.endSession(sessionId, 'failed');
    throw error;
  }
}

/**
 * Classify if contact is targeted role
 */
async function classifyRole(contact) {
  try {
    logger.info(`🤖 Classifying role for ${contact.name}...`);
    const prompt = `Based on the following LinkedIn profile information, determine if this person holds an executive or managerial role such as Project Manager, PMO, Head, CxO, MD, Chairman, Founder, CIO, CFO, COO, Vice President, or Director.
    Reply strictly with "YES" if they do, or "NO" if they do not. No other text or explanations.
    Name: ${contact.name}
    Headline: ${contact.headline || 'Not provided'}
    Company: ${contact.company || 'Not provided'}`;

    const response = await fetch(`${config.ollama.baseURL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.ollama.model,
        prompt,
        stream: false,
        temperature: 0.1,
      }),
    });
    
    if (!response.ok) throw new Error(`Ollama API error: ${response.statusText}`);
    
    const data = await response.json();
    const answer = data.response.trim().toUpperCase();
    return answer.includes('YES');
  } catch (err) {
    logger.warn('Role classification failed, defaulting to YES', { error: err.message });
    return true; // default true if LLM fails
  }
}

/**
 * Message Agent - generates and sends personalized messages
 */
async function runMessageAgent(contact, userId, filterRoles) {
  try {
    logger.info(`📨 Processing message for ${contact.name}...`);
    
    if (filterRoles) {
      const isTarget = await classifyRole(contact);
      if (!isTarget) {
        logger.info(`  ⏭️ Skipping ${contact.name} - Role Mismatch`);
        contact.linkedinProfileUrl = `https://www.linkedin.com/in/${contact.name.toLowerCase().replace(/\s+/g, '-')}/`;
        contact.fullName = contact.name;
        const contactId = await dbQueries.saveContact(contact, userId);
        await dbQueries.saveMessage(contactId, 'Skipped - Role Mismatch', null, userId);
        return null;
      }
    }
    
    // Add an explicit delay before interacting with this contact's row
    await randomDelay(3000, 5000);
    
    let modalOpened = false;
    let snapshot = '';
    
    // Step 1: Click message button to open dialog
    logger.info(`  1️⃣ Clicking message button (@${contact.messageButtonRef})`);
    await browserTool.execute({ command: `click @${contact.messageButtonRef}` });
    await randomDelay(3000, 5000);
    
    // Step 2: Take snapshot of the dialog
    logger.info(`  📸 Taking snapshot to verify if dialog opened...`);
    snapshot = await browserTool.execute({ command: 'snapshot' });
    
    const isTextboxFound = findMessageTextboxRef(snapshot);
    const isCloseFound = findConversationCloseRef(snapshot); 
    
    const snapLower = snapshot.toLowerCase();
    if (isTextboxFound || isCloseFound || snapLower.includes('- dialog') || snapLower.includes('close your conversation') || snapLower.includes('write a message') || snapLower.includes('press enter to send')) {
      modalOpened = true;
    } else {
      logger.warn(`  ⚠️ Dialog verification failed to confidentially confirm modal presence.`);
    }
    
    if (!modalOpened) {
      logger.warn(`  ⏭️ Skipping ${contact.name} - Failed to accurately detect if message dialog opened. Not saving to DB.`);
      return null;
    }
    
    // Step 3: Check if there are existing messages
    if (hasExistingMessages(snapshot)) {
      logger.info(`  ⏭️ Skipping ${contact.name} - chat already has messages`);
      
      // Close the dialog with retries
      let closed = false;
      for (let cTry = 1; cTry <= 3; cTry++) {
         const closeRef = findConversationCloseRef(snapshot);
         if (closeRef) {
           logger.info(`  4️⃣ Closing dialog (@${closeRef}) - Attempt ${cTry}`);
           await browserTool.execute({ command: `click @${closeRef}` });
         } else {
           logger.info(`  4️⃣ Closing dialog (pressing Escape) - Attempt ${cTry}`);
           await browserTool.execute({ command: 'press Escape' });
         }
         await randomDelay(2000, 3000);
         
         // Verify it's closed
         snapshot = await browserTool.execute({ command: 'snapshot' });
         if (!findConversationCloseRef(snapshot)) {
            closed = true;
            break;
         }
      }
      
      if (!closed) {
        logger.warn('  ⚠️ Dialog still open after 3 close attempts, continuing anyway...');
      }
      
      // Save to database to mark as already messaged
      contact.linkedinProfileUrl = `https://www.linkedin.com/in/${contact.name.toLowerCase().replace(/\s+/g, '-')}/`;
      contact.fullName = contact.name;
      const contactId = await dbQueries.saveContact(contact, userId);
      await dbQueries.saveMessage(contactId, 'Skipped - existing conversation', null, userId);
      logger.info(`  💾 Recorded skip for ${contact.name}`);
      
      return null;
    }
    
    // Step 4: No existing messages, generate and send message
    logger.info(`  🤖 Generating personalized message for ${contact.name}...`);
    const message = await generatePersonalizedMessage(contact);
    
    logger.info(`  📤 Sending message...`);
    const messageId = await sendMessageWhenDialogOpen(message, browserTool);
    
    if (messageId) {
      // Step 5: Save to database
      contact.linkedinProfileUrl = `https://www.linkedin.com/in/${contact.name.toLowerCase().replace(/\s+/g, '-')}/`;
      contact.fullName = contact.name;
      const contactId = await dbQueries.saveContact(contact, userId);
      await dbQueries.saveMessage(contactId, message, null, userId);
      logger.info(`  ✅ Message sent to ${contact.name}`);
      return messageId;
    }
    
    return null;
  } catch (error) {
    logger.error('Message agent failed', { error: error.message });
    throw error;
  }
}

/**
 * Ask user for confirmation before sending message
 */
async function generatePersonalizedMessage(contact) {
  try {
    logger.info(`🤖 Generating message for ${contact.name} using Ollama...`);
    
    const firstName = (contact.name || contact.fullName || 'there').split(' ')[0];
    
    const prompt = `Generate a short, professional LinkedIn message to connect with this person. 
    Keep it under 150 characters. Be personalized based on their profile just one line of greeting. Base the main content on their headline, company, and experience.
    Always start the message with a greeting using their first name.
    Do not use em-dashes and emojis.
    Name: ${contact.name}
    Headline: ${contact.headline || 'Not provided'}
    Company: ${contact.company || 'Not provided'}
    Location: ${contact.location || 'Not provided'}
    
    Example message:

    Hi ${firstName},

    Personalised short message here.
    
    ALWAYS end your message with exactly this text (you may modify the version of it, but keep the core content and the link):
    "PMPeople AI-enabled EPPM platform aligning with all 40 PMI processes. You may find it valuable. I'd be glad to learn about your PM interests. 
    
    Regards,
    ${config.user.senderName}
    https://www.pmpeople.ai"
    
    Generate only the message text with proper spacing and newlines, no explanations.`;
    
    // Make direct Ollama API call
    const response = await fetch(`${config.ollama.baseURL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.ollama.model,
        prompt,
        stream: false,
        temperature: 0.7,
      }),
    });
    
    if (!response.ok) {
      throw new Error(`Ollama API error: ${response.statusText}`);
    }
    
    const data = await response.json();
    let message = data.response.trim();
    
    // Make sure the LLM didn't hallucinate "undefined"
    if (message.includes('undefined')) {
      message = message.replace(/undefined/gi, firstName);
    }
    
    logger.info(`📝 Generated message: ${message.substring(0, 100)}...`);
    return message;
  } catch (error) {
    logger.error('Failed to generate message', { error: error.message });
    // Robust Fallback message
    const fallbackName = (contact.name || contact.fullName || 'there').split(' ')[0];
    return `Hi ${fallbackName}, I'd like to connect with you on LinkedIn. Looking forward to networking!\n\nPMPeople AI-enabled EPPM platform aligning with all 40 PMI processes.You may find it valuable.\n\nRegards,\n${config.user.senderName}\nhttps://www.pmpeople.ai`;
  }
}

/**
 * Send message via LinkedIn browser automation
 */
async function sendMessageViaLinkedIn(contact, message) {
  try {
    logger.info(`📤 Sending message to ${contact.fullName}...`);
    
    // This is a placeholder - actual implementation would:
    // 1. Navigate to contact profile
    // 2. Click message button
    // 3. Fill message
    // 4. Send
    
    // For testing, we'll just log
    logger.debug(`Message content: ${message}`);
    
    // In real implementation, would use browserTool
    return `msg_${Date.now()}`;
  } catch (error) {
    logger.error('Failed to send message via LinkedIn', { error: error.message });
    throw error;
  }
}

module.exports = {
  runOrchestratorAgent,
  runMessageAgent,
  generatePersonalizedMessage,
  sendMessageViaLinkedIn,
  classifyRole,
};
