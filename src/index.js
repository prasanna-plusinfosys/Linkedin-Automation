const { v4: uuidv4 } = require('uuid');
const logger = require('./utils/logger');
const config = require('./config');
const db = require('./database/db');
const dbQueries = require('./database/queries');
const { setupDatabase } = require('./database/setup');
const { runOrchestratorAgent } = require('./agents/orchestrator');

/**
 * Main entry point for LinkedIn automation
 */
async function main() {
  const startTime = Date.now();
  const sessionId = uuidv4();
  
  try {
    logger.info('═'.repeat(60));
    logger.info('🚀 LinkedIn Message Automation - Starting');
    logger.info(`📋 Session ID: ${sessionId}`);
    logger.info('═'.repeat(60));
    
    // Start session in database
    await dbQueries.startSession(sessionId);
    
    // For demo: Create sample contacts
    logger.info('📝 Creating sample test contacts...');
    const sampleContacts = [
      {
        linkedinProfileUrl: 'https://linkedin.com/in/john-doe',
        linkedinId: 'john_doe_123',
        fullName: 'John Doe',
        headline: 'Software Engineer at TechCorp',
        company: 'TechCorp',
        location: 'San Francisco, CA',
      },
      {
        linkedinProfileUrl: 'https://linkedin.com/in/jane-smith',
        linkedinId: 'jane_smith_456',
        fullName: 'Jane Smith',
        headline: 'Product Manager at StartupXYZ',
        company: 'StartupXYZ',
        location: 'New York, NY',
      },
      {
        linkedinProfileUrl: 'https://linkedin.com/in/alex-johnson',
        linkedinId: 'alex_johnson_789',
        fullName: 'Alex Johnson',
        headline: 'Data Scientist | ML Enthusiast',
        company: 'DataCorp',
        location: 'Seattle, WA',
      },
    ];
    
    // Save sample contacts to database
    const contactsToProcess = [];
    for (const contact of sampleContacts) {
      const alreadyExists = await dbQueries.contactAlreadyMessaged(contact.linkedinProfileUrl, 1);
      if (!alreadyExists) {
        contactsToProcess.push(contact);
        logger.info(`✓ Added ${contact.fullName} to process list`);
      }
    }
    
    if (contactsToProcess.length === 0) {
      logger.warn('⚠️  No new contacts to process. All have been messaged recently.');
      await dbQueries.endSession(sessionId, 'completed');
      return;
    }
    
    // Run orchestrator agent
    logger.info(`\n📨 Running Orchestrator with ${contactsToProcess.length} contacts...`);
    const result = await runOrchestratorAgent(sessionId, contactsToProcess);
    
    // Report results
    logger.info('\n' + '═'.repeat(60));
    logger.info('✅ Automation Session Complete');
    logger.info(`📊 Results:`);
    logger.info(`   - Contacts Processed: ${result.processedCount}`);
    logger.info(`   - Messages Sent: ${result.sentCount}`);
    logger.info(`   - Duration: ${((Date.now() - startTime) / 1000).toFixed(2)}s`);
    logger.info('═'.repeat(60));
    
  } catch (error) {
    logger.error('Fatal error in main', { 
      error: error.message, 
      stack: error.stack 
    });
    await dbQueries.endSession(sessionId, 'failed');
    process.exit(1);
  } finally {
    // Close database connection
    await db.close();
  }
}

/**
 * Setup and run
 */
async function run() {
  try {
    // Check if database exists, if not setup
    logger.info('🔧 Checking database setup...');
    
    try {
      // Try to query a table to check if database is set up
      await db.query('SELECT 1 FROM contacts LIMIT 1');
      logger.info('✓ Database already initialized');
    } catch (error) {
      // Database not set up, initialize it
      logger.info('📦 Initializing database schema...');
      await setupDatabase();
      logger.info('✓ Database initialized');
    }
    
    // Run main automation
    await main();
  } catch (error) {
    logger.error('Setup failed', { error: error.message });
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  run().catch((error) => {
    logger.error('Unhandled error', { error: error.message });
    process.exit(1);
  });
}

module.exports = { main, run };
