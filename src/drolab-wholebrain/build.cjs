const fs = require('node:fs')
const path = require('node:path')
const { pack, engine } = require('../nmf-source.cjs')()
const read = (name) => fs.readFileSync(path.resolve(__dirname, name), 'utf8')
const data = (name) => fs.readFileSync(path.resolve(__dirname, name)).toString('base64')
const flight = (name) => read('../flylab-flight/' + name)
const logo = 'data:image/svg+xml;base64,' + data('../../docs/brand/ATGC-soft-on-navy.svg')
const panel = JSON.parse(read('../flylab-neural/panel.json'))
const reference = {}
for (const key of Object.keys(panel.inputs)) {
  reference[key] = JSON.parse(read('../flylab-neural/ref-' + key + '.json'))
}
const script = [
  'window.NMFpack=' + pack + ';',
  'const panel=' + JSON.stringify(panel) + ',reference=' + JSON.stringify(reference) + ';',
  'const wings=' + flight('flight.json') + ',lcRef=' + flight('ref-LC4.json') + ';',
  'const altitudeData=' + flight('altitude.json') + ';',
  read('solver.js'),
  read('flight-circuits.js'),
  read('brain.js'),
  read('neural.js'),
  read('controls.js'),
  read('escape.js'),
  read('motion.js'),
  read('pose.js'),
  read('flight.js'),
  read('environment.js'),
  engine + read('body.js'),
  read('explore.js'),
  read('simulation.js'),
].join('\n')
new Function(script)
function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
}
const credits = '<details><summary>Third-party engine notices · 第三方引擎许可</summary><pre style="white-space:pre-wrap">' + escapeHtml(JSON.parse(pack).notices) + '</pre></details>'
const reuse = '<details><summary>Data provenance and licenses · 数据来源与许可</summary><pre style="white-space:pre-wrap">' + escapeHtml(read('../../LICENSE.md')) + '</pre><p><a href="https://github.com/ATBioinformatics/DroLab">完整科学来源及说明 · Repository</a></p></details>'
const markup = (read('ui.html') + read('about.html').replace('</dialog>', credits + reuse + '</dialog>') + flight('gf.html'))
  .replaceAll('__LOGO__', logo)
  .replace('__STYLES__', read('../../docs/brand/atgc.css') + read('lab.css'))
  .replace('<!--FLYLICENSE-->', flight('MPL-2.0.txt'))
  .replace('<!--LICENSE-->', read('../flylab-integrated/up-LICENSE'))
const binary = ['cells', 'edges']
  .map(
    (id) =>
      '<script id="' +
      id +
      '" type="application/octet-stream">' +
      data('../flylab-integrated/' + id + '.gz') +
      '</script>',
  )
  .join('')
const file = path.resolve(__dirname, '../../ATGC DroLab-WholeBrain.html')
fs.writeFileSync(file, markup + '<script>\n' + script + '\n</script>' + binary + '</body></html>')
console.log(file, fs.statSync(file).size)
