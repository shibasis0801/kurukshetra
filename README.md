# Kurukshetra · When the Conches Fall Silent

[Play in Chrome](https://kurukshetra.shibasis.dev/) · [Creative treatment and sources](docs/plan.md) · [Performance evidence](docs/performance.md)

One third-person mission inspired by the Mahabharata. Choose a champion of the Pandava host. Hold the crossing on the first morning, find the wounded during the respite of the fourteenth night, and protect the road until the field falls quiet. Return to the field after the last stand to find the surviving families. Press **R** there to sound your champion’s conch one last time.

The crossing and its encounters are original fiction. The game compresses eighteen days into three playable moments. It includes thousands of represented people, fallen people and animals, and an optional setting to cover more bodies. The principal characters come from the epic. The people at the water stop and their rescues are inventions.

## Play

Select **Choose your fighter**, pick a champion and select **Join the battle**. Arjuna can charge a shot or call down Skyfire. Bhima breaks guards and hits groups. Yudhishthira counters with a shield and can recover health. Satyaki can dodge out of a combination. Audio begins with a user gesture. Saves and settings stay in the current browser profile for this origin.

| Action | Default input |
| --- | --- |
| Move, run and look | WASD, Shift and mouse |
| Strike, guard and dodge | Left click or F, right click or C, Space |
| Heavy attack | X or Shift + Strike. For Arjuna, hold X to draw and release to fire. |
| Timed guard | Face the attacker and begin guarding with the direction shown on the cue. |
| Lock on or release | L or middle click |
| Use champion power and rally companions | V and R |
| Carry or put down a wounded person | E. Walk to the water stop to deliver them. |
| Survey the field and cycle division standards | G and Q |
| Adjust distance or aerial height | Mouse wheel |
| Hide the HUD or save a tiled 8K still | H and P |
| Pause, configure input, change quality or view credits | Esc |
| Move on after securing the crossing | Enter |
| Restart at one of the three moments | 1, 2 or 3 |

**Maximum · 8K fixed** is the starting graphics setting on desktop and touch. It draws the full image from fresh samples each frame, up to 7,680 × 4,320 within the viewport shape and GPU limits. It uses the photo lighting pass, longer character detail ranges and higher resolution shadows. Frame rate can fall in busy scenes. **Esc → Settings → Adaptive** lets resolution follow performance. A selection made here survives a reload. When migrating old settings, the former automatic desktop and touch defaults become Maximum.

The game stays in landscape. On supported touch devices, entering fullscreen requests an orientation lock. A tall window rotates the entire game, including menus, captions and touch coordinates. Touch has a movement pad, camera dragging, pinch zoom and action buttons. Controller bindings are listed under **Controls**. Hardware gamepad validation is pending. If the browser declines pointer lock, drag on the game to look. The phase shortcuts allow replay and also update the current checkpoint.

In **Settings**, use **Raw mouse input** for unaccelerated camera movement when supported. Turning it off restores platform acceleration. **Keep the screen awake during battle** defaults on for touch and off for desktop. Pausing, hiding or leaving the game releases the request. Advanced display settings show the active renderer features and the estimated texture and render target footprint.

The opening conches hold the armies for four seconds. On the fourteenth night, defeating the first wave starts a 46-second truce. The remaining time survives a reload. Moonrise brings the opposing force back. Approach the water carrier and drummer to follow their stories. The optional Sanjaya setting reads original dialogue using a local English voice when available.

## Run

Use Node 24 and Google Chrome with WebGL 2. The generated meshes and processed assets are checked in.

```sh
npm ci
npm run build
npm run preview
```

Open [the loopback preview](http://127.0.0.1:4178/). The preview reloads after a successful revision change. The public game has no watcher. The build emits a static bundle with an SHA-256 manifest under `dist/`.

### Native code and mesh data

The normal build bundles the checked-in C++23 WebAssembly module. Three.js draws the world. The module compacts visible soldiers into ten groups and tracks which instance buffers actually changed. Gameplay and saves stay in JavaScript. Unsupported browsers use the existing grid of soldier groups. A short-lived web worker prepares the three ground contact maps and decodes extra index buffers for combat. Full meshes and a synchronous contact map generator remain available if the worker fails.

The C++17, C++23 and C++26 modes of the same Clang 24 toolchain produced identical bytes for this kernel. C++23 is the source baseline. To change native code, point `WASM_LLVM_BIN` to a directory containing `clang++` with the WebAssembly target and `wasm-ld`. Otherwise the script asks Emscripten for its LLVM directory. Regenerate the mesh data when changing the source people, their baked meshes or vertex order.

```sh
npm run native
npm run armor
node tools/native.mjs --check
node tools/armor.mjs --check
node tools/ranks.mjs
node tools/play-session.mjs
```

The byte checks compare against the installed compiler and meshoptimizer. The release binary used Clang 24.0.0git. Different compiler versions can produce different bytes. Run the visibility tests after any compiler change.

## Worker development

Use a dedicated worker checkout with dependencies installed. Run `npm run preview` there once and open the loopback preview on its display. From the editing checkout run `BUILD_HOST=m1-worker BUILD_DIR=/absolute/path/to/worker-checkout npm run worker`. The watcher uses SSH and rsync, copies game files, and runs the compiler on the worker. Stop the watcher with Ctrl-C. Reinstall dependencies on the worker if the lockfile changes. Preview refresh saves a checkpoint before loading the new title screen. Use **Continue** to resume.

On the worker, [the cast preview](http://127.0.0.1:4178/#cast) cycles through the four fighters every 8.6 seconds. Click or press a key to stop the rotation and play. This preview mode is available only on the loopback address.

## Verification

```sh
npm test
node tools/check.mjs roles photo ultra
node tools/check.mjs mobile
node tools/check.mjs tall
node tools/check.mjs reel fast
node tools/check.mjs bench max uncapped monitor sweep
node tools/check.mjs bench ultra uncapped monitor
node tools/check.mjs bench auto uncapped monitor sweep
node tools/check.mjs bench fast uncapped monitor sweep minute
node tools/check.mjs bench fast uncapped monitor sweep minute cells
node tools/check.mjs bench fast uncapped monitor sweep passes
node tools/check.mjs fallback fast
node tools/sweeps.mjs
node tools/check.mjs https://kurukshetra.shibasis.dev
```

The tests use their own temporary Chrome profile. On a locked Mac, add `uncapped speakerless` to the browser checks to keep the game mixing in real time without a hardware audio device. Screenshots and measurements go in `review/`. Run GPU checks sequentially. `tools/rules.mjs` plays through all four roles with the actual simulation, then tests defeat, timed guarding, combos, action timing and cancellation. It also checks the 4,608 skeletal samples for continuous loops, rotation spikes and foot placement. The browser runs check rendering, audio signal, combat input, tactical view, pause, credits, resume and cuts. `photo` verifies the exported JPEG dimensions. `reel` uses FFmpeg to join a short recording of each character at 1920 × 1080 in `review/current-reel/Kurukshetra.mp4`. It records just the game canvas and the game’s own mix.

On loopback, `cells` selects JavaScript visibility for comparisons with the same rendering code. `passes` collects CPU marks and samples asynchronous GPU elapsed-time queries. `fallback` masks Worker, WebAssembly and terrain multi-draw for a complete browser run. Use `accelerated` to require multi-draw. For a full cold sweep on a locked worker, use `node tools/sweeps.mjs speakerless`.

Capture sets live under `review/builds/<bundle>/`. The browser tests check JPEG build stamps, SHA-256 digests and highlight clipping. A successful test advances its own `current-*` link. The long suite opens a new Chrome profile per trial and writes an individual result for each of three trials per preset and act. Allow at least 18 minutes with exclusive use of the worker GPU. A single failed gate makes the suite fail.

## Content and engineering

The renderer uses instanced Three.js geometry, distance-based detail, streamed textures, a skeletal pose texture, animated cloth and procedural combat poses. The battle simulation separates the persistent ranks, paired front-line encounters and opponents at the crossing. All image and audio assets load from the same origin.

The four champions have individual face shapes, expressions, beards or braids, headpieces and armour. Close views add fine skin relief and material detail. The battle animation uses 48 original full-body actions sampled at 96 poses per action. The game and renderer share the timing of each contact. Locked fighters circle and backpedal, and each dodge plants its trailing foot. The lower body follows distance travelled while guarding and attacking. Nearby foot shadows and the leading edges of weapon trails follow the same skeleton. The four chariot horses have an articulated walking cycle. The animal motion combines blended rotations and procedural deformation.

The opening formations interpret Vajra and Sarvatobhadra. Morale changes the pressure across the line. Companions engage threats near the carrier and screen rescues. Much of the distant movement and arrow fire is visual simulation. The formations and individual casualties are artistic choices.

Maximum, Adaptive and Fidelity add depth-based ambient occlusion, contact shadows, indirect light and shafts. Performance uses a direct multisampled path. All presets share the moving lights, atmosphere, changing sky and animated characters.

The [in-game source register](src/pages.js) lists the art, scan, motion, font and sound sources with links. [Thirteen passages](src/books.json) ground the narrative. The models and effects use original designs. The following design references informed the controls and battle structure.

- [For Honor's Art of Battle](https://www.ubisoft.com/en-us/game/for-honor/news-updates/3i9GE9e7XGWHqKQH2wUtZc/for-honor-the-art-of-battle) informed the direction cues and brief timed guard window.
- [God of War Ragnarök accessibility](https://www.playstation.com/en-us/games/god-of-war-ragnarok/accessibility/) informed target lock, key reassignment, captions and motion settings.
- [Dynasty Warriors Origins](https://www.koeitecmoamerica.com/dw_origins/us/system/) and the [PlayStation hands-on](https://blog.playstation.com/?p=400135) informed the shifting front, morale and companions responding to a rally.

`tools/bake.mjs` regenerates reduced meshes and the scan atlas. `tools/animals.py` builds the animal surfaces with the Python dependencies in `tools/requirements.txt`. Regeneration is optional. `tools/texture.mjs` checks the diffuse and normal slots during the build. `tools/compact.mjs` uses astcenc to repack the game materials. Optional music rendering in `tools/score.py` uses NumPy, FFmpeg and the two credited CC0 sources under `review/acq/483355.mp3` and `review/acq/552692.mp3`. The shipped Opus mixes already include these sounds.

## Release

Publish a verified `dist/` with `wrangler deploy --config wrangler.jsonc`. The custom domain is scoped to this game. The live development server and browser checks never publish changes.
