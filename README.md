# Kurukshetra · When the Conches Fall Silent

[Play in Chrome](https://kurukshetra.shibasis.dev/) · [Creative treatment and sources](docs/plan.md) · [M1 measurements](docs/performance.md)

One third-person mission inspired by the Mahabharata. Choose a champion of the Pandava host. Hold the crossing on the first morning, find the wounded during the respite of the fourteenth night, and protect the road until the field falls quiet. The closing view records the two armies, people you helped and the survivors described in the epic.

The crossing and its encounters are original fiction. The game compresses eighteen days into three playable moments. It includes thousands of represented people, fallen people and animals, and an optional setting to cover more bodies. The principal characters come from the epic. The people at the water stop and their rescues are inventions.

## Play

Select **Choose your fighter**, pick a champion and select **Join the battle**. Arjuna has reach, Bhima hits groups, Yudhishthira can recover health and Satyaki moves quickly. Audio begins with a user gesture. Saves and settings stay in the current browser profile for this origin.

| Action | Default input |
| --- | --- |
| Move, run and look | WASD, Shift and mouse |
| Strike, guard and dodge | Left click or F, right click or C, Space |
| Lock on or release | L or middle click |
| Use champion power and rally companions | V and R |
| Carry or put down a wounded person | E. Walk to the water stop to deliver them. |
| Survey the field and cycle division standards | G and Q |
| Adjust distance or aerial height | Mouse wheel |
| Hide the HUD or save a native still | H and P |
| Pause, configure input, change quality or view credits | Esc |
| Move on after securing the crossing | Enter |
| Restart at one of the three moments | 1, 2 or 3 |

Touch has a movement pad, camera dragging, pinch zoom and action buttons. Controller bindings are listed under **Controls**. Hardware gamepad validation is pending. If the browser declines pointer lock, drag on the game to look. The phase shortcuts allow replay and also update the current checkpoint.

## Run

Use Node 24 and Google Chrome with WebGL 2. The generated meshes and processed assets are checked in.

```sh
npm ci
npm run build
npm run preview
```

Open [the loopback preview](http://127.0.0.1:4178/). The preview reloads after a successful revision change. The public game has no watcher. The build emits a static bundle with an SHA-256 manifest under `dist/`.

## Worker development

Use a dedicated worker checkout with dependencies installed. Run `npm run preview` there once and open the loopback preview on its display. From the editing checkout run `BUILD_HOST=m1-worker BUILD_DIR=/absolute/path/to/worker-checkout npm run worker`. The watcher uses SSH and rsync, copies game files, and runs the compiler on the worker. Stop the watcher with Ctrl-C. Reinstall dependencies on the worker if the lockfile changes. Preview refresh saves a checkpoint before loading the new title screen. Use **Continue** to resume.

On the worker, [the cast preview](http://127.0.0.1:4178/#cast) cycles through the four fighters every 8.6 seconds. Click or press a key to stop the rotation and play. This preview mode is available only on the loopback address.

## Verification

```sh
npm test
node tools/check.mjs roles photo ultra
node tools/check.mjs mobile
node tools/check.mjs reel fast
node tools/check.mjs bench ultra uncapped monitor
node tools/check.mjs bench auto uncapped monitor
node tools/check.mjs bench fast uncapped monitor
node tools/check.mjs https://kurukshetra.shibasis.dev
```

The tests use their own temporary Chrome profile. Screenshots and measurements go in `review/`. Run GPU checks sequentially. `tools/rules.mjs` plays through all four roles with the actual simulation, then tests defeat, timed guarding, combos, action timing and cancellation. It also checks the 2,496 skeletal samples for continuous loops, rotation spikes and foot placement. The browser runs check rendering, audio signal, combat input, tactical view, pause, credits, resume and cuts. `photo` verifies the exported JPEG dimensions. `reel` uses FFmpeg to join a short recording of each character at 1920 × 1080 in `review/Kurukshetra.mp4`. It records just the game canvas and the game’s own mix.

## Content and engineering

The renderer uses instanced Three.js geometry, distance-based detail, streamed textures, a skeletal pose texture, animated cloth and procedural combat poses. The battle simulation separates the persistent ranks, paired front-line encounters and opponents at the crossing. All image and audio assets load from the same origin.

The four champions have individual face shapes, expressions, beards or braids, headpieces and armour. Close views add fine skin relief and material detail. The battle animation uses 26 original full-body actions sampled at 96 poses per action. The game and renderer share the timing of each contact. The lower body follows distance travelled while guarding and attacking, and nearby foot shadows follow the same skeleton.

The [in-game source register](src/pages.js) lists the art, scan, motion, font and sound sources with links. [Thirteen passages](src/books.json) ground the narrative. The models and effects use original designs. The following design references informed the controls and battle structure.

- [For Honor's Art of Battle](https://www.ubisoft.com/en-us/game/for-honor/news-updates/3i9GE9e7XGWHqKQH2wUtZc/for-honor-the-art-of-battle) informed the direction cues and brief timed guard window.
- [God of War Ragnarök accessibility](https://www.playstation.com/en-us/games/god-of-war-ragnarok/accessibility/) informed target lock, key reassignment, captions and motion settings.
- [Dynasty Warriors Origins](https://www.koeitecmoamerica.com/dw_origins/us/system/) and the [PlayStation hands-on](https://blog.playstation.com/?p=400135) informed the shifting front, morale and companions responding to a rally.

`tools/bake.mjs` regenerates reduced meshes and the scan atlas. `tools/animals.py` builds the animal surfaces with the Python dependencies in `tools/requirements.txt`. Regeneration is optional. `tools/texture.mjs` expects the original full-resolution material inputs under `review/hd/`.

## Release

Publish a verified worker-built `dist/` with `wrangler deploy --config wrangler.jsonc`. The custom domain is scoped to this game. The live development server and browser checks never publish changes.
