const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const manifest = readFileSync('android/Manifest.xml', 'utf8');
const activity = readFileSync('android/src/local/vc/dailydashboard/DashboardActivity.java', 'utf8');
// Android throws SecurityException at startup if this call is made without INTERNET.
assert.doesNotMatch(manifest, /android\.permission\.INTERNET/, 'The offline dashboard does not request Internet permission');
assert.doesNotMatch(activity, /\.setBlockNetworkLoads\s*\(\s*false\s*\)/, 'WebView cannot enable networking without Internet permission');
console.log('Offline Android WebView startup configuration passed');
