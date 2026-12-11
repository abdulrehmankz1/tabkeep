const fs = require('fs');
const path = require('path');

const ROOT = path.dirname(require.resolve('../../../package.json'));

module.exports = {
  readSource: (...parts) => fs.readFileSync(path.join(ROOT, ...parts), 'utf8'),
};
