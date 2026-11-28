/* Builds the single-file app. node build.js
   dist/index.html              loads the SGP4 library from a CDN (for hosting)
   dist/orbitwitness-offline.html   has everything inline (double-click to open, no network needed) */
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const engine = ['engine/orbit.js', 'engine/evidence.js', 'engine/ladder.js', 'engine/playbook.js', 'engine/recover.js', 'data/scenario_cosmos2612.js', 'data/real_cosmos2612.js', 'data/findings.js', 'engine/tle.js'].map(rd).join('\n');
const tpl = rd('app/template.html');
const ver = require('satellite.js/package.json').version;
const safe = s => s.replace(/<\/script/gi, '<\\/script');
const make = lib => tpl.replace('<!--__SATLIB__-->', () => lib).replace('/*__ENGINE__*/', () => safe(engine));
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist/index.html'), make(`<script src="https://cdn.jsdelivr.net/npm/satellite.js@${ver}/dist/satellite.min.js"></script>`));
fs.writeFileSync(path.join(__dirname, 'dist/orbitwitness-offline.html'), make('<script>\n' + safe(rd('node_modules/satellite.js/dist/satellite.min.js')) + '\n</script>'));
console.log('built with satellite.js ' + ver);
