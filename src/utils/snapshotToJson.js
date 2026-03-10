const fs = require('fs');
const path = require('path');
const { snapshotToJson } = require('../agents/contactParser');

/**
 * CLI utility to convert agent-browser snapshots to JSON
 */
function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.log('Usage: node snapshotToJson.js <path_to_snapshot_file>');
    process.exit(1);
  }

  const filePath = path.resolve(args[0]);
  if (!fs.existsSync(filePath)) {
    console.error(`Error: File not found at ${filePath}`);
    process.exit(1);
  }

  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const json = snapshotToJson(content);
    console.log(JSON.stringify(json, null, 2));
  } catch (error) {
    console.error(`Error parsing snapshot: ${error.message}`);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}
