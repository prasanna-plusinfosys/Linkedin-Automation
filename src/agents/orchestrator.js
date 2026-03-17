const { generateText } = require('ai');
const logger = require('../utils/logger');
const { browserTool } = require('../browser/browserTool');
const { delayBetweenMessages, sessionBreak } = require('../utils/delays');
const dbQueries = require('../database/queries');
const config = require('../config');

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
      const alreadyMessaged = await dbQueries.contactAlreadyMessaged(contact.linkedinProfileUrl);
      
      if (alreadyMessaged) {
        logger.info(`⏭️  Skipping ${contact.fullName} - already messaged`);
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
 * Message Agent - generates and sends personalized messages
 */
async function runMessageAgent(contact) {
  try {
    // Step 1: Generate personalized message using Ollama
    const message = await generatePersonalizedMessage(contact);
    
    // Step 2: Execute browser commands to send message
    const messageId = await sendMessageViaLinkedIn(contact, message);
    
    if (messageId) {
      // Step 3: Save to database
      const contactId = await dbQueries.saveContact(contact);
      await dbQueries.saveMessage(contactId, message);
      return messageId;
    }
    
    return null;
  } catch (error) {
    logger.error('Message agent failed', { error: error.message });
    throw error;
  }
}

/**
 * Generate personalized message using Ollama
 */
async function generatePersonalizedMessage(contact) {
  try {
    logger.info(`🤖 Generating message for ${contact.name} using Ollama...`);
    
    const prompt = `Generate a short, professional LinkedIn message to connect with this person. 
    Keep it under 450 characters. Be personalized based on their profile. Base the main content on their headline, company, and experience.
    Always start the message with a greeting using their first name.
    Name: ${contact.name}
    Headline: ${contact.headline || 'Not provided'}
    Company: ${contact.company || 'Not provided'}
    Location: ${contact.location || 'Not provided'}
    
    ALWAYS end your message with exactly this text (you may modify the version of it, but keep the core content and the link):
    "PMPeople AI-enabled EPPM platform aligning with all 40 PMI processes (schedule, cost, scope, resources, risk, etc.). As a PMP, you may find it valuable. I'd be glad to learn about your PM interests. Regards, Jose https://www.pmpeople.ai"
    
    Generate only the message text, no explanations.`;
    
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
    const message = data.response.trim();
    
    logger.info(`📝 Generated message: ${message.substring(0, 100)}...`);
    return message;
  } catch (error) {
    logger.error('Failed to generate message', { error: error.message });
    // Fallback message
    return `Hi ${contact.fullName}, I'd like to connect with you on LinkedIn. Looking forward to networking!`;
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
};
