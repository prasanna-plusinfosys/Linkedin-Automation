const config = require('../config');
const logger = require('./logger');

/**
 * Random delay with exponential distribution for natural randomness
 */
function randomDelay(min, max) {
  return new Promise((resolve) => {
    // Linear interpolation for simplicity (can use exponential later)
    const delay = Math.random() * (max - min) + min;
    
    if (config.automation.debug) {
      logger.debug(`Waiting ${Math.round(delay)}ms`);
    }
    
    setTimeout(resolve, delay);
  });
}

/**
 * Delay between browser actions (clicks, typing, etc.)
 */
async function delayBetweenActions() {
  const { minBetweenActions, maxBetweenActions } = config.delays;
  await randomDelay(minBetweenActions, maxBetweenActions);
}

/**
 * Delay between sending messages (human-like rhythm)
 */
async function delayBetweenMessages() {
  const { minBetweenMessages, maxBetweenMessages } = config.delays;
  logger.info(`⏸️ Waiting between messages (${minBetweenMessages / 1000}s - ${maxBetweenMessages / 1000}s)`);
  await randomDelay(minBetweenMessages, maxBetweenMessages);
}

/**
 * Delay for page loading
 */
async function delayPageLoad() {
  await randomDelay(2000, 5000);
}

/**
 * Delay for typing (simulates human typing speed)
 */
async function delayTyping(textLength) {
  // Average typing speed: 5-7 chars per second
  const baseDelay = textLength * 100;
  await randomDelay(baseDelay, baseDelay * 1.5);
}

/**
 * Session break (every 15-20 minutes)
 */
async function sessionBreak() {
  const { sessionBreakMin, sessionBreakMax } = config.delays;
  logger.warn(`🛑 Taking session break (${sessionBreakMin / 1000}s - ${sessionBreakMax / 1000}s)`);
  await randomDelay(sessionBreakMin, sessionBreakMax);
}

/**
 * Delay for typing a single character (simulates human keystroke speed)
 */
async function randomTypingDelay() {
  await randomDelay(80, 250);
}

module.exports = {
  randomDelay,
  delayBetweenActions,
  delayBetweenMessages,
  delayPageLoad,
  delayTyping,
  randomTypingDelay,
  sessionBreak,
};
