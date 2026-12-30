const fs = require('node:fs');
const path = require('node:path');

const assets = path.resolve(__dirname, '../assets-source/neuromechfly');

module.exports = function readFlySource(input) {
  if (!input) {
    const pack = fs.readFileSync(path.join(assets, 'pack.json'), 'utf8');
    JSON.parse(pack);
    const engine = fs.readFileSync(path.join(assets, 'engine.fragment.js'), 'utf8');
    return { pack, engine };
  }

  // Retain support for the original serialized NeuroMechFly input.
  const source = fs.readFileSync(input, 'utf8');
  const pack = source.split('window.NMFpack=')[1].split(';\nconst {pages')[0];
  JSON.parse(pack);
  const engine = JSON.parse('"' + source.slice(
    source.indexOf('async function buildFly()'),
    source.indexOf('  trail.length=0;origin=position()')
  ) + '"')
    .replace('749/440', '1')
    .replace('0x143954', '0x142733')
    .replace('0x36617c', '0x223c48')
    .replace('0x558b9f', '0x315563')
    .replace('0x143c57,.025', '0x142733,.012');
  return { pack, engine };
};
