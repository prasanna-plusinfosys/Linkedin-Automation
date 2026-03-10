import { generateText, tool } from 'ai';
import { openai } from '@ai-sdk/openai';
import { execSync } from 'child_process';
import { z } from 'zod';

// 1. Define the Tool the AI will use to control the browser
const browserTool = tool({
  description: 'Execute an agent-browser CLI command. Use this to navigate, snapshot, and interact with web pages.',
  parameters: z.object({
    command: z.string().describe('The agent-browser command (e.g. "open https://...", "snapshot -i", "click @e1")'),
  }),
  execute: async ({ command }) => {
    // We add --auto-connect so it hijacks the Chrome instance you just opened
    const fullCommand = `agent-browser --auto-connect ${command}`;
    console.log(`🤖 Executing: ${fullCommand}`);
    
    try {
      const output = execSync(fullCommand, { encoding: 'utf-8' });
      return output || "Command succeeded with no output.";
    } catch (error) {
      return `Error: ${error.message}`;
    }
  },
});
async function runLinkedInAutomation() {
  console.log("Starting LinkedIn Agent...");

  const result = await generateText({
    model: openai('gpt-4o'), // Or use anthropic('claude-3-5-sonnet-latest')
    tools: { browser: browserTool },
    maxSteps: 15, // Allow the agent to take multiple actions in a loop
    system: `You are an AI assistant that manages LinkedIn messages.
    
    Here is your workflow:
    1. Call the browser tool with 'open https://www.linkedin.com/messaging/'
    2. Wait for the page to load, then use 'snapshot -i' to get the interactive elements.
    3. Look for the message thread list and click the most recent unread message using 'click @eX'.
    4. Use 'snapshot -i' again to look at the chat history and the reply textbox.
    5. Draft a friendly, professional response based on the conversation context.
    6. Use 'fill @eY "your response"' to type the message.
    7. Use 'click @eZ' to click the send button.
    
    Always use 'snapshot -i' before interacting to ensure your @refs are up to date.`,
    prompt: "Please check my LinkedIn messages and reply to the latest unread message politely.",
  });

  console.log("\nAutomation Complete. AI Summary:");
  console.log(result.text);
}

runLinkedInAutomation();