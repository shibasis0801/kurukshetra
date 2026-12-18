import { lossLabels, chapters } from './field.js'
import { commands, keyName } from './input.js'
import books from './books.json'
const link = (href, name) => `<a href="${href}" rel="noopener" target="_blank">${name}</a>`
const line = (a, b) => `<div class="pair"><span>${a}</span><span>${b}</span></div>`
const ph = (id, name, by) => link('https://polyhaven.com/a/' + id, name) + ' · ' + by
const resources = [
  ['brown_mud_dry', 'Brown Mud Dry', 'Rob Tuytel'],
  ['rough_linen', 'Rough Linen', 'Colormass and Rico Cilliers'],
  ['planks_brown_10', 'Planks Brown 10', 'Rob Tuytel'],
  ['sand_01', 'Sand 01', 'Rob Tuytel'],
  ['drackenstein_quarry_puresky', 'Drackenstein Quarry sky', 'Andreas Mischok and Jarod Guest'],
  ['island_tree_01', 'Island Tree 01', 'Rob Tuytel and Rico Cilliers'],
  ['island_tree_02', 'Island Tree 02', 'Rob Tuytel and Rico Cilliers'],
  ['weathered_brown_planks', 'Weathered Brown Planks', 'Dimitrios Savva and Rico Cilliers'],
  ['brass_pot_01', 'Brass Pot 01', 'Rico Cilliers'],
  ['wicker_basket_01', 'Wicker Basket 01', 'Kuutti Siitonen'],
  ['food_pomegranate_01', 'Pomegranate', 'Oliver Harries'],
  ['wooden_bowl_01', 'Wooden Bowl 01', 'Oliver Harries'],
]
const fx = [
  ['pbimal', 570665, 'Conch, middle'],
  ['pbimal', 570666, 'Conch, ending'],
  ['gurek', 547967, 'Herd of horses'],
  ['felix.blume', 385947, 'Horse neigh'],
  ['craigsmith', 437078, 'Ox cart'],
  ['ohmypro', 400703, 'Horse walking in mud'],
  ['brunoboselli', 459675, 'Night ambience'],
  ['NickTayloe', 813328, 'Crackling flames'],
]
export function pages(tab, a, game, cfg, record, dead) {
  const title = chapters[a.world.act]
  if (tab === 'controls')
    return `<h2>Controls</h2><p>Move the mouse to look. Click to strike, hold the right button to guard and use the wheel to change distance. Face an attacker, move toward the indicated side and begin guarding as the arc closes to parry. Heavy blows break an ordinary guard. Hold Shift with Strike for a heavy attack. As Arjuna, hold Heavy to draw and release it to fire. A close strike creates space. Satyaki can evade mid-chain at reduced cost. If mouse capture is unavailable, drag to turn.</p>
 <small>Choose a key below to reassign it. Escape cancels. Use 1, 2 or 3 to replay a phase, Enter to continue, and Escape to pause.</small>
 ${Object.keys(commands)
   .map((k) =>
     line(commands[k], '<button data-bind="' + k + '"><kbd>' + keyName(cfg.keys[k]) + '</kbd></button>'),
   )
   .join('')}
 <h3>Touch and controller</h3><p>Drag the left circle to move and the right side to look. Pinch to zoom. The context button switches between Lock, Carry and Drop. Tap Heavy for a stronger attack or hold it to draw as Arjuna. On a controller, move and look with the two sticks. Use X to strike, RT for Heavy, A to dodge, B to carry, Y to rally, LB to guard and RB for your power. Press the right stick to lock on, D-pad up for sight, and Start to pause.</p>`
  if (tab === 'settings') {
    const graphics = a.stats()
    return `<h2>Picture and sound</h2><label>Graphics<select id="quality">${[
      ['max', 'Maximum · 8K fixed'],
      ['auto', 'Adaptive'],
      ['ultra', 'Fidelity'],
      ['balanced', 'Balanced'],
      ['fast', 'Performance'],
    ]
      .map(
        ([k, v]) =>
          '<option ' + (k === cfg.quality ? 'selected' : '') + ' value="' + k + '">' + v + '</option>',
      )
      .join('')}</select></label>
 <small>Maximum draws every frame at up to 7,680 × 4,320 with full detail. Choose Adaptive for smoother play. Use ${keyName(cfg.keys.photo)} for a tiled 8K photograph.</small>
 <details><summary>Advanced display settings</summary>${line('Scene samples', a.samples.join(' × '))}${line('Shadow maps', graphics.shadowSides.join(' / ') + ' px')}${line('Output', a.size.join(' × '))}${line('Surface maps loaded', a.installed.length + ' / 4')}${line('Texture format', graphics.format === 'fallback' ? 'Standard images' : graphics.format)}${line('Army visibility', graphics.ranks ? 'C++ · WebAssembly SIMD' : 'JavaScript')}${line('Ground', graphics.terrainMultiDraw ? 'Multi-draw' : 'Single mesh')}${line('Texture and target estimate', Math.round(graphics.estimatedTextureMiB) + ' MiB')}</details>
 <label>Volume<input id="volume" type="range" min="0" max="1.25" step=".01" value="${cfg.volume}"></label>
 <label>Look sensitivity<input id="sensitivity" type="range" min=".25" max="2.9" step=".05" value="${cfg.sensitivity}"></label>
 ${[
   ...(matchMedia('(any-pointer: fine)').matches && document.body.requestPointerLock
     ? [['rawMouse', 'Raw mouse input when available']]
     : []),
   ...(navigator.wakeLock ? [['keepAwake', 'Keep the screen awake during battle']] : []),
   ['subtitles', 'Subtitles'],
   ['narrate', 'Sanjaya narration · local English voice when available'],
   ['reduced', 'Reduced motion'],
   ['veil', 'Cover more fallen people'],
   ['meter', 'Frame rate and resolution'],
 ]
   .map(
     ([k, n]) =>
       '<label>' + n + '<input id="' + k + '" type="checkbox" ' + (cfg[k] ? 'checked' : '') + '></label>',
   )
   .join('')}
 <small>Changing the covering preference takes effect at the next phase or retry.</small>`
  }
  if (tab === 'roll') {
    let rows = a.world.divisions
    const sum = (s, k, i) =>
      rows
        .filter((d) => d.side === s)
        .reduce((n, d) => n + d[k][i], 0)
        .toLocaleString('en')
    const tr = (n, k, i) =>
      '<tr><td>' + n + '</td><td>' + sum(0, k, i) + '</td><td>' + sum(1, k, i) + '</td></tr>'
    const final =
      game?.finished && a.world.act === 2
        ? '<h2>The conches fall silent</h2><p>Sanjaya spoke to the king. “The women are walking among the broken wheels. Each calls a name that once turned a head.”</p><p>' +
          (game.lastCall
            ? 'One conch sounded across the field. None answered.'
            : 'You may return to the road and sound your conch.') +
          '</p>'
        : ''
    return `${final}<h2>The two hosts</h2><p>${title}. Seven Pandava divisions face eleven Kaurava divisions. The people in these two records are the represented ranks at the start of this phase. The skirmish around you is tracked separately.</p>
   <table><tr><th>Depicted ranks</th><th>Pandava</th><th>Kaurava</th></tr>
   ${lossLabels.map((n, i) => tr(n, 'counts', i)).join('')}${tr('Animals standing', 'animals', 0)}${tr('Animals down', 'animals', 1)}${tr('Animals away', 'animals', 2)}${tr('Chariots intact', 'vehicles', 0)}${tr('Chariots lost', 'vehicles', 1)}${tr('Chariots away', 'vehicles', 2)}</table>
   <p>These are scene estimates. The epic gives a traditional reckoning of forces, with people, animals and vehicles counted differently. It does not establish these casualty figures.</p>
   <details><summary>Each division</summary>${rows.map((d) => line(d.name, d.counts[3] + d.counts[4] + d.counts[5] + ' fallen · ' + d.counts[0] + ' standing')).join('')}</details>
   <h3>Those who remain</h3>
   <p>In Ashwatthama’s report, Yudhishthira, Bhima, Arjuna, Nakula, Sahadeva, Krishna and Satyaki survive on the Pandava side. On his own side he names himself, Kripa and Kritavarma.</p>
   <p>Yuyutsu has gone with the households. Bhishma lives on, awaiting his time. The women and other camp survivors have their own stories. Drona, Karna, Duryodhana, Dhrishtadyumna and Draupadi’s sons are among the dead.</p>
   <small>The ordinary people you can save are original characters.</small>`
  }
  if (tab === 'credits')
    return `<h2>Sources & credits</h2><p>Kurukshetra is a playable interpretation of the Mahabharata. The chronology is condensed. Terrain, dress, badges, formations, powers and the people you rescue are artistic inventions. The encounter at the crossing, Sanjaya’s lines and the Vajra and Sarvatobhadra arrangements are dramatic interpretations. Optional spoken narration uses an English voice installed on the device.</p>
 <h3>The epic</h3><small>K. M. Ganguli, English translation. Section numbers follow Wisdom Library.</small><ul>${books.map(([id, name, n]) => '<li>' + link('https://www.wisdomlib.org/hinduism/book/the-mahabharata-mohan/d/doc' + id + '.html', name) + ' · ' + n + '</li>').join('')}</ul>
 <h3>Visual references</h3><p>${link('https://www.clevelandart.org/art/2003.111', 'Cleveland Museum of Art, 2003.111')} and ${link('https://asia.si.edu/explore-art-culture/collections/search/edanmdm%3Afsg_F1975.5/', 'National Museum of Asian Art, F1975.5')}. Later artists’ interpretations informed the visual research.</p>
 <h3>People & motion</h3><p>${link('https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html', 'MakeHuman Community')} core geometry and system skins, CC0. Adapted MPFB facial morphs, expression data and material maps from our Akbar project. Mika Suominen · ${link('https://static.makehumancommunity.org/assets/assetpacks/faceunits01.html', 'Faceunits 01 and Visemes 01')}. CC0 facial maps by ${link('https://static.makehumancommunity.org/assets/assetpacks/skins01.html', 'CutOff3D')} and ${link('https://static.makehumancommunity.org/assets/assetpacks/skins02.html', 'Mindfront')}. Compressed surfaces encoded with ${link('https://github.com/ARM-software/astc-encoder', 'Arm ASTC Encoder')}. The brass finish uses a crop of Rico Cilliers’ scanned vessel. Motion data from the ${link('https://mocap.cs.cmu.edu/', 'Carnegie Mellon University Motion Capture Database')}, recorded with funding from NSF EIA-0196217. New clothing, regalia, animals, vehicles and battle animation for this game.</p>
 <h3>Scans, materials & sky</h3><small>${link('https://polyhaven.com/license', 'Poly Haven · CC0')}. Geometry simplified and textured for real time. Sky reoriented and graded.</small><ul>${resources.map((a) => '<li>' + ph(...a) + '</li>').join('')}</ul>
 <h3>Score</h3><p>Original music for the morning, moonrise and the last stand. Flute, violin, harp and cello notes from ${link('https://github.com/sgossner/VSCO-2-CE', 'Versilian Studios Chamber Orchestra 2 · Community Edition')}, CC0. Recorded by Sam Gossner and Simon Dalzell. Sample editing by Elan Hickler of Soundemote. Additional field sounds adapted from Akbar, with ${link('https://freesound.org/people/nickcase/sounds/552692/', 'nickcase · crowd')} and ${link('https://freesound.org/people/craigsmith/sounds/483355/', 'craigsmith · timber')} under CC0.</p><h3>Field recordings</h3><small>Freesound · CC0. The four conch identities and Bhishma’s opening call are interpretations made from two recordings. Layered movement, impacts, breath and elephant calls use original sound design. The Kuru captains are fictional opponents.</small><ul>${fx.map(([by, id, n]) => '<li>' + link('https://freesound.org/people/' + by + '/sounds/' + id + '/', n) + ' · ' + by + '</li>').join('')}</ul>
 <h3>Production</h3><p>Built on ${link('THREE-LICENSE.txt', 'Three.js')} with ${link('MESHOPT-LICENSE.txt', 'meshoptimizer by Arseny Kapoulkine')} for mesh simplification and compression. Motion pipeline, ambient occlusion with the Jimenez multi-bounce approximation, temporal reconstruction, processed materials and input design adapted from our Konark and Akbar games. Offline processing with meshoptimizer, scikit-image, FFmpeg and Sharp. Type under the SIL Open Font License, ${link('fonts/cinzel.txt', 'Cinzel')}, ${link('fonts/cormorant-garamond.txt', 'Cormorant Garamond')} and ${link('fonts/manrope.txt', 'Manrope')}.</p>`
  return `<h2>${dead ? 'You have fallen' : game ? game.stats.name + ' · ' + title : 'One road through the war'}</h2><p>${dead ? 'Return to this phase with your strength restored. People already carried to safety stay safe.' : game?.finished ? 'The road is safe for now. Walk the field or continue.' : 'Hold the crossing for the Pandava host. Break the opposing advance, rally your companions and bring the wounded to the water stop. One mission carries you from the first conch to the last silence.'}</p>
 ${game ? line('People brought to safety', record.saved.length) + line('Timed guards', game.parries) + line('Morale', Math.round(game.morale) + '%') : ''}
 <p>Click to strike, hold the right button to guard. Dodge with Space. Use E near a wounded person, then follow the gold marker. Use G to survey the field.</p><small>Content includes fallen people and animals. More coverings are available in Settings.</small>`
}
