const fs = require('fs');
const path = require('path');

/**
 * Debug utility to test snapshot parsing
 */
function debugSnapshot(filePath = 'doc4.md') {
  console.log('════════════════════════════════════════════════════════');
  console.log('📋 Snapshot Debug Tool');
  console.log('════════════════════════════════════════════════════════\n');
  
  if (!fs.existsSync(filePath)) {
    console.log(`❌ File not found: ${filePath}`);
    console.log('Run: agent-browser --cdp 9222 snapshot -i > doc4.md');
    process.exit(1);
  }
  
  const content = fs.readFileSync(filePath, 'utf-8');
  
  console.log(`✓ File loaded: ${filePath}`);
  console.log(`  Size: ${content.length} characters\n`);
  
  // Test 1: Find all button lines with "Send a message"
  console.log('Test 1: Finding message buttons...');
  const buttonLines = content.split('\n').filter(line => 
    line.includes('Send a message to')
  );
  
  console.log(`  Found ${buttonLines.length} message buttons\n`);
  buttonLines.slice(0, 5).forEach((line, i) => {
    console.log(`  ${i + 1}. ${line.substring(0, 100)}...`);
  });
  
  // Test 2: Test the regex pattern
  console.log('\n\nTest 2: Testing regex patterns...');
  
  const pattern1 = /(?:^|\n)\s*-?\s*button\s+"Send a message to ([^"]+)"\s+\[ref=([^\]]+)\]/gm;
  let match;
  const contacts = [];
  
  while ((match = pattern1.exec(content)) !== null) {
    contacts.push({
      name: match[1].trim(),
      ref: match[2].trim(),
    });
  }
  
  console.log(`  Regex matches: ${contacts.length} contacts\n`);
  contacts.slice(0, 5).forEach((contact, i) => {
    console.log(`  ${i + 1}. ${contact.name} (ref: ${contact.ref})`);
  });
  
  // Test 3: Extract headlines
  console.log('\n\nTest 3: Extracting headlines...');
  contacts.slice(0, 3).forEach((contact, i) => {
    const escapedName = contact.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(
      `Member's name ${escapedName}.*?Member's occupation\\s+([^\\n|M]+?)(?=\\||\\n|Member|time|$)`,
      's'
    );
    const headlineMatch = pattern.exec(content);
    const headline = headlineMatch ? headlineMatch[1].trim().substring(0, 80) : 'Not found';
    
    console.log(`  ${i + 1}. ${contact.name}`);
    console.log(`     Headline: ${headline}`);
  });
  
  // Test 4: Show full contact extraction
  console.log('\n\nTest 4: Full contact data...\n');
  console.log('JSON.stringify(contacts, null, 2):');
  console.log(JSON.stringify(contacts.slice(0, 3), null, 2));
  
  console.log('\n════════════════════════════════════════════════════════');
  console.log('✓ Debug complete');
  console.log('════════════════════════════════════════════════════════\n');
}

// Run if called directly
if (require.main === module) {
  const filePath = process.argv[2] || 'doc4.md';
  debugSnapshot(filePath);
}

module.exports = { debugSnapshot };
