const { execSync } = require('child_process');
const { tool } = require('ai');
const { z } = require('zod');
const logger = require('../utils/logger');
const { delayBetweenActions } = require('../utils/delays');

/**
 * Enhanced browser tool for agent-browser commands
 */
const browserTool = tool({
  description: 'Execute agent-browser CLI commands to control the browser and navigate LinkedIn',
  parameters: z.object({
    command: z.string().describe('The agent-browser command (e.g. "open https://...", "snapshot -i", "click @e1", "fill @e2 text")'),
  }),
  execute: async ({ command }) => {
    const fullCommand = `agent-browser --cdp 9222 ${command}`;
    logger.info(`🤖 Browser command: ${command}`);
    
    try {
      const output = execSync(fullCommand, { 
        encoding: 'utf-8',
        timeout: 30000,
        maxBuffer: 100 * 1024 * 1024, // 100 MB buffer
      });
      
      if (output) {
        logger.info(`📄 Browser output: ${output.trim().substring(0, 200).replace(/\n/g, ' ')}${output.length > 200 ? '...' : ''}`);
      }
      
      // Add delay after action
      await delayBetweenActions();
      
      return output || "Command succeeded with no output.";
    } catch (error) {
      const errorMsg = error.message || error.toString();
      logger.error('Browser command failed', { command, error: errorMsg });
      return `Error: ${errorMsg}`;
    }
  },
});

module.exports = {
  browserTool,
};
