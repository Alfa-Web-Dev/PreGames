#!/usr/bin/env node
// Regenerates the launcher list (index.html) and the README games table from each games/<id>/meta.json.
// Run: node tools/build-index.js  (only add games/<id>/meta.json - never edit those lists by hand)
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const metas = fs.readdirSync(path.join(ROOT, 'games'))
  .filter((d) => fs.existsSync(path.join(ROOT, 'games', d, 'meta.json')) && fs.existsSync(path.join(ROOT, 'games', d, 'index.html')) && fs.existsSync(path.join(ROOT, 'games', d, 'game.js')))
  .map((d) => JSON.parse(fs.readFileSync(path.join(ROOT, 'games', d, 'meta.json'), 'utf8')))
  .sort((a, b) => a.title.localeCompare(b.title));
function patch(file, start, end, body) {
  const p = path.join(ROOT, file); let s = fs.readFileSync(p, 'utf8');
  const i = s.indexOf(start), j = s.indexOf(end);
  if (i < 0 || j < 0) throw new Error('markers missing in ' + file);
  fs.writeFileSync(p, s.slice(0, i + start.length) + '\n' + body + '\n' + s.slice(j));
}
patch('index.html', '/*GAMES_START*/', '/*GAMES_END*/', 'var GAMES = ' + JSON.stringify(metas.map((m) => ({ id: m.id, title: m.title, genre: m.genre || '', blurb: m.blurb })), null, 2) + ';');
patch('README.md', '<!--GAMES_START-->', '<!--GAMES_END-->', '| id | game | genre |\n|----|------|-------|\n' + metas.map((m) => '| `' + m.id + '` | ' + m.title + ' - ' + m.blurb + ' | ' + (m.genre || '') + ' |').join('\n') + '\n\n**' + metas.length + ' games**');
console.log(metas.length + ' games indexed');
