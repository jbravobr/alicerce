const fs = require('fs');
const path = require('path');

const { hook_event_name: hookEventName } = JSON.parse(fs.readFileSync(0, 'utf8'));
const additionalContext = fs.readFileSync(path.join(__dirname, '..', 'regras.md'), 'utf8');
process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext } }));
