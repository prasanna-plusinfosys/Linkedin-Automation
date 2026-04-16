# LinkedIn Message Automation Prototype

Automate LinkedIn message sending with local Ollama LLM, PostgreSQL tracking, and Vercel agent-browser.

## Current Status: Phase 1.9 & 2.0 Complete 🚀

This project has evolved into a fully functional automation suite:
- ✅ **Database Tracking**: PostgreSQL logs all contacts and messages.
- ✅ **Ollama Personalization**: Unique messages generated per contact.
- ✅ **Real Browser Mode**: Connects to Chrome (port 9222) via CDP.
- ✅ **Robust Parsing**: Dual-parser handles both LinkedIn buttons and link-based message triggers.
- ✅ **Human-Like Typing**: Advanced simulation with word-by-word typing, rhythmic pauses, and simulated typos/fixes.
- ✅ **Anti-Blocking**: Random delays and rate limiting built-in.

---

## Real Browser Automation

### 1. Prerequisites
- **Chrome** running with Remote Debugging:
  ```bash
  chrome.exe --remote-debugging-port=9222
  ```
- **Login**: Navigate to LinkedIn and log in manually in that Chrome instance.

### 2. Usage
```bash
# First, capture a snapshot of your network page
agent-browser --cdp 9222 snapshot -i > doc4.md

# Run the real browser automation
npm run start-real
```

### 3. Safety & Human Presence
The automation now mimics human behavior using the following strategies:
- **Rhythmic Typing**: Instead of pasting text, it types word-by-word with 200-600ms pauses.
- **Thinking Pauses**: Longer delays (0.8-1.5s) after punctuation marks.
- **Natural Errors**: 5% chance of making a typo, followed by a "confused" pause, backspacing, and correcting.
- **Dynamic Interaction**: It finds "Close" or "Dismiss" buttons after sending to reset the UI state.

---

## Tech Stack

- **Browser**: Vercel agent-browser
- **LLM**: Ollama (local)
- **Database**: PostgreSQL
- **Runtime**: Node.js
- **Framework**: Vercel AI SDK

## Prerequisites

1. **PostgreSQL** - Must be running locally
   ```bash
   # Windows: Install PostgreSQL or use Docker
   docker run -d -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:15
   ```

2. **Ollama** - Must be running locally
   ```bash
   # Download from https://ollama.ai
   # Run: ollama pull llama3.1:8b
   # Then: ollama serve
   ```

3. **Node.js** 16+ and npm

## Setup Instructions

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env
```

Edit `.env` with your settings:
```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=linkedin_automation
DB_USER=postgres
DB_PASSWORD=postgres

OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.1:8b

DAILY_MESSAGE_LIMIT=20
MESSAGES_PER_HOUR=5
DEBUG=true

SENDER_NAME="Jose"
USER_ID="josebarato"
```

### 3. Initialize Database
```bash
npm run setup-db
```

This will create all tables and indexes.

### 4. Verify Setup
```bash
# Check PostgreSQL is running
psql -U postgres -h localhost -d linkedin_automation -c "SELECT * FROM contacts;"

# Check Ollama is running
curl http://localhost:11434/api/tags
```

## Running the Prototype

```bash
# Development mode
npm run dev

# Or with logging
npm start
```

### What It Does:
1. Creates sample test contacts
2. Generates personalized messages using Ollama
3. Simulates message sending
4. Logs all activities to database and files
5. Tracks session completion

## Project Structure

```
src/
├── config.js                 # Configuration loader
├── index.js                  # Main entry point
├── agents/
│   └── orchestrator.js       # Agent orchestration
├── browser/
│   └── browserTool.js        # Browser automation tool
├── database/
│   ├── db.js                 # PostgreSQL connection
│   ├── setup.js              # Schema setup
│   └── queries.js            # Database queries
└── utils/
    ├── delays.js             # Random delay generators
    └── logger.js             # Logging setup
```

## Logs

- **Console**: Real-time output
- **logs/automation.log**: All activities
- **logs/errors.log**: Error tracking

## Database Tables

- `contacts` - LinkedIn profiles
- `messages` - Sent messages with tracking
- `campaigns` - Message campaigns
- `automation_logs` - Session logs
- `rate_limits` - Rate limit tracking
- `blocklist` - Blocked contacts

## Testing Workflow

1. ✅ Database is initialized and populated
2. ✅ Ollama generates messages
3. ✅ Messages are logged to database
4. ✅ Anti-blocking delays work
5. ⏳ Browser automation ready for implementation

## Safety Features

- Rate limiting (20 messages/day by default)
- Random delays between actions (800-3000ms)
- Random delays between messages (30-60s)
- Session breaks every 15-20 minutes
- Deduplication checks
- Comprehensive logging
- Error handling and recovery

## Next Phases

### Phase 2: Browser Automation
- Implement LinkedIn login
- Profile navigation
- Message sending
- Real browser interactions

### Phase 3: Advanced Features
- Search pagination
- Contact extraction
- Response tracking
- Campaign management

### Phase 4: Enhancements
- Advanced AI personalization
- A/B testing
- Analytics dashboard
- Scheduled automation

## Important Notes

⚠️ **Legal/Safety**:
- Test with your own account only
- Comply with LinkedIn Terms of Service
- Start with conservative rate limits (5-10/day)
- Monitor for account warnings
- Never leave running 24/7

## Troubleshooting

### PostgreSQL Connection Error
```bash
# Check PostgreSQL is running
psql -U postgres -h localhost

# If not running on Windows, start service:
pg_ctl -D "C:\Program Files\PostgreSQL\15\data" start
```

### Ollama Connection Error
```bash
# Check Ollama process
curl http://localhost:11434/api/tags

# Ensure model is pulled
ollama pull llama3.1:8b

# Run Ollama
ollama serve
```

### Module Not Found
```bash
# Clear cache and reinstall
rm -rf node_modules package-lock.json
npm install
```

## Environment Variables Reference

| Variable | Default | Description |
|----------|---------|-------------|
| DB_HOST | localhost | PostgreSQL host |
| DB_PORT | 5432 | PostgreSQL port |
| DB_NAME | linkedin_automation | Database name |
| DB_USER | postgres | Database user |
| DB_PASSWORD | postgres | Database password |
| OLLAMA_BASE_URL | http://localhost:11434 | Ollama API URL |
| OLLAMA_MODEL | llama3.1:8b | Model name |
| DAILY_MESSAGE_LIMIT | 20 | Max messages per day |
| MESSAGES_PER_HOUR | 5 | Max messages per hour |
| DEBUG | true | Debug logging |
| SENDER_NAME | Jose | The name injected into the message signature |
| USER_ID | default_user | Used to tag DB entries logically inside contacts |

## License

ISC

```json
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="C:\temp\chrome-automation"
```