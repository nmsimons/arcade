# Music in the arcade

**December 11, 2026.** Every game in the arcade can play songs from one shared
music library, through one synth, on a channel of its own. The songs are made in
the music studio, a development-only tool of the arcade's own (below). L.A.B. is
the first game to play them; its design and how it chooses songs level by level
are in [jumping-music.md](jumping-music.md).

## Where things are

- `src/music/`: the shared module, owned by no game. The synth and its
  instruments (`musicEngine.ts`, `musicVoices.ts`, `musicPatch.ts`, `musicFm.ts`,
  `musicKit.ts`, `musicSequence.ts`, `musicTheory.ts`, `musicPreset.ts`), the
  library's format and readers (`musicLibrary.ts`, `musicNames.ts`), the player
  a game uses (`gameMusic.ts`, `musicChannel.ts`, `musicSource.ts`), the
  player's volume and mute (`musicSettings.ts`, `MusicControls.tsx`), a hook for
  games with one song (`useGameMusic.ts`) and the studio's file client
  (`musicFiles.ts`).
- `src/musicApp/`: the music studio, at `/music` (`MusicApp.tsx` and its
  editors).
- `public/music/`: the library, one for the whole arcade: `songs/`, `patches/`
  and `kits/`, JSON files checked in like any other asset. The web build copies
  them to `dist/web/music`, so production loads songs as development does.
- `scripts/dev-music.ts`: the dev server's `/__arcade/music` endpoint, through
  which the studio lists, writes and deletes library files (local requests
  only, as the level studio's).

## How a game plays music

- **Its own channel.** A game holds a `MusicChannel` from its first frame. Once
  the game has an audio context (after the first key press, click or controller
  input), it attaches the channel to it (`attach`), and the synth and the song
  load (a separate chunk, so no game starts slower) and fade in over four
  seconds. A game with no song loads neither. The channel goes straight to the
  context's output, beside the game's effects, so nothing the effects do (a
  `silence()`, a stopped engine) touches it.
- **A song** is a file in `public/music/songs`, or none. Another song
  crossfades in over three seconds (`CROSSFADE`) once it has loaded; one that is
  missing or will not load leaves the music as it was. Songs loaded once are
  kept for the session.
- **Moods** (`setMood`): `playing` at the full level, `paused` at 30% (a pause
  or a menu over the game), `ending` faded out (L.A.B.'s bus ending, Hard
  Vacuum's checkpoint store).
- **Away.** When the tab is hidden or another window has the focus, the music
  fades out in under half a second and stops; on coming back it starts again
  from the top. Under water (`setUnderwater`) it is dulled.
- **Its level.** `MUSIC_LEVEL` (0.14) is tuned under L.A.B.'s sound, where it
  puts main theme near -42 dBFS. A game whose effects sit louder or quieter
  passes its own level to `useGameMusic` or `MusicChannel`; tune it by ear once
  the game has a song.
- **The player's volume and mute.** A pause menu offers **Music volume**, a
  slider from 0 to 100% in tens (left and right on the keys or a controller's
  D-pad), and **Mute music**, which keeps the volume for when it is turned off
  again (`MusicControls.tsx`, styled by each game's menu). Each game keeps its
  own setting on this device as `<game>:music` (`musicSettings.ts`), not in the
  save or the account. Only offered while the game plays music.
- **The address.** `?music=0` turns a game's music off. Automated browsers
  (Playwright) play without it, so tests of a game's other audio hear only the
  game, unless `?music=1`. A game with one song plays a song named in the
  address in its place (`?music=urgent-theme.json`), to try one before choosing
  it; in L.A.B., where levels choose, a song named there only turns the music
  on.

### The games

| Game | Song | Where it is chosen | Setting | Moods |
| --- | --- | --- | --- | --- |
| L.A.B. | main theme; each level may name its own | `GAME_SONG` (`src/games/jumping/songChoice.ts`), the level's `music` | `jumping:music` | [jumping-music.md](jumping-music.md) |
| Hard Vacuum | none yet | `HARD_VACUUM_SONG` (`src/games/hardVacuum/HardVacuumGameImpl.tsx`) | `hard-vacuum:music` | playing in flight, paused in menus and flight training, ending at a checkpoint, where the store's own music plays |
| Bumper Ball | none yet | `BUMPER_BALL_SONG` (`src/games/KickballGame.tsx`) | `bumper-ball:music` | playing through the match and goals, paused otherwise |
| Urban Fire | none yet | `URBAN_FIRE_SONG` (`src/games/UrbanFireGame.tsx`) | `urban-fire:music` | playing in a mission, paused otherwise; starts on deploying |

To give a game a song, set its constant to a file in `public/music/songs`
(`null` is none). Hard Vacuum, Bumper Ball and Urban Fire each hand their
channel to their sound system (`setMusic`), which attaches it when it makes its
audio context, and set the mood from the game's state; `useGameMusic` keeps the
player's setting and gives the pause menu its controls.

### Adding music to another game

1. Call `useGameMusic('<game>', SONG)` in the game's component.
2. Attach `channel` to the game's audio context once it exists
   (`channel.attach(ctx)`, idempotent), and dispose nothing: the hook stops the
   music when the game unmounts, even where the game leaves its context open.
3. Set `channel.setMood(...)` from the game's state.
4. Render `<MusicControls {...controls} rowClassName="menu-music-volume" />` in
   the pause menu when `controls` is defined (`menu-music-volume` is in
   `src/menu.css`; the menu's own button class goes in `buttonClassName`).

## The music studio

`/music`, in development builds only, is where songs, patches and kits are made.
The arcade menu offers it as **Music studio** (beside the footer links) in
development builds; `/lab/music`, its address while it was L.A.B.'s music lab
(until December 11, 2026), leads to it. Nothing in it touches a game until a
song is saved. Run the dev server (`npm run dev`) and open
`http://localhost:5173/music`. Production builds leave it out: saving needs the
dev server.

### Its controls

The studio's controls are [shadcn/ui](https://ui.shadcn.com) components
(`src/components/ui`, set up as [level-studio-ui.md](level-studio-ui.md)
describes), composed in `src/musicApp/EditorControls.tsx`: labelled slider rows
(`Slider`, and `RangeControl` for toolbars), selects (`Picker`, `Choice`),
checkboxes (`CheckControl`) and the mixer's mute and solo toggles
(`MixToggle`). Buttons and text fields are shadcn `Button` and `Input`. The
studio root carries the shadcn tokens (`.music-studio-ui` in `MusicApp.css`,
from the studio's palette), and select lists open inside it. Unlike the level
studio, nothing here moves focus for a controller, so the studio uses Radix
Select, Slider and Toggle as they come. The piano roll's note grid, its key strip
and the automation lane stay custom, as the level studio's canvas does.
`MusicApp.css` lays the controls out and styles the editors; its plain rules sit
outside Tailwind's layers and win over the components' utilities, so they place
controls and never style one.

### Using it

- **Play** (or Space) starts the music from the first bar; Stop fades it out.
  Browsers start audio only after a click, so nothing sounds until the first one.
- **Files.** Everything the studio makes is a JSON file in `public/music`, written
  by the dev server (`scripts/dev-music.ts`, local requests only, like the
  level studio's): **songs** (`songs/`), **patches** (`patches/`, one melodic
  sound each) and **kits** (`kits/`, drum kits). They are checked in like any
  other asset, and every game loads its songs from them.
- **Songs**, on the left: **New** starts a song with eight empty tracks, each
  loaded with a sound from the library; **Save** writes it to
  `songs/<name>.json` (asking for a name the first time); **Save as…** writes a
  copy under a new name; **Delete** removes the file. The panel shows the file
  and whether there are unsaved changes, which also survive a reload. Opening a
  song while one plays crossfades to it over the Crossfade time, as a level
  change would. **Download WAV** renders the song offline to a file. The song being edited,
  saved or not, is kept in this browser under `arcade.jumping.music-lab.v1`
  (its key from before the move, so drafts survived it).
- **Tracks**: eight to start with, up to sixteen. Click a track to open its clip
  in the piano roll. M mutes, S solos (soloing a track silences everything
  else, generative parts included).
- **Piano roll**: click an empty cell to draw a note (drag while drawing to set
  its length); drag a note to move it; drag its right end to resize it;
  Alt-drag to copy it; double-click or right-click to delete it. With a note
  selected: the arrows move it by the grid and transpose it (Shift: an octave),
  Delete removes it, Cmd/Ctrl+D copies it after itself, and the Velocity slider
  sets how hard it plays. Clicking a key on the left plays that pitch. The
  toolbar sets the clip's loop length, 1 to 32 bars (each clip loops on its own length, so
  clips of different lengths drift against each other), the grid, the zoom and
  **Fold to scale** (only the key's notes); **Duplicate loop** doubles the clip
  with a copy of its notes. Rows in the key are lighter, its root green.
- **Automation**, under the roll: choose a setting (● marks those already
  drawn), click to add a point and drag to place it, drag a point to move it,
  double-click or right-click it to remove it. The line loops with the clip and
  holds level before its first point and after its last. Every track can
  automate its level, pan and sends; a Synth track also its cutoff, resonance,
  oscillator levels and noise.
- **Track settings**, under the roll: name, **Sound**, level, pan and the reverb
  and delay sends. **Sound** loads a patch or kit from the library onto the
  track as the track's own copy (the notes and mixer stay). Editing it marks it
  *edited*; **Save to “name”** writes the edits back to that library file,
  **Save as new patch/kit…** adds a new one, and **Delete from library** removes
  the file (tracks that loaded it keep their copies). The sound's own controls
  follow: the full patch panel for a Synth, with the modulation matrix at its
  foot (**Add route**, then a source, a destination and an amount, shown in
  cents, octaves or percent); for FM, the algorithm, feedback, chorus and key
  scale, then each operator (its role in the algorithm beside its name) and the
  LFO; for a kit, each drum's pitch, decay, tone and
  level (click a drum's name to hear it); for the simpler instruments, attack,
  release and brightness.
- **Song and effects**, further down: tempo, key and scale (which light the
  piano roll's rows), and the reverb and delay.
- **Generative parts**, collapsed at the foot and all off in a new song:
  optional parts that compose their own notes as they play from the key and
  scale, a seed and a chord length. Turn a part's level up to hear it.
- **Under water** and **Paused** try the muffle and the duck a game would
  apply. **Undo** and **Redo** (Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z) step back through
  edits; a slider drag is one step.

### What is in it

- **Generative parts.** Five, each a layer:
  - drone: a held root and fifth of detuned saws with a sub, under a slowly
    moving filter;
  - pad: the chords, held for their bars, with soft attack and release;
  - pulse: a plucked sixteenth-note pattern on each chord's root and fifth, kept
    for a four-bar phrase so the ear can follow it;
  - bells: sparse two-operator FM notes, mostly the chord's own;
  - texture: filtered noise, like air moving.
- **Sequenced tracks** (`src/music/musicSequence.ts`). Each track is an instrument
  playing a looping clip of notes (pitch, start and length in sixteenth notes,
  velocity) through its own mixer strip, alongside the generative parts.
  Instruments (`src/music/musicVoices.ts`): Synth, FM, keys (a 1:1 FM electric
  piano), pad, pluck, bass, lead, bell and drums (kick, rim, snare, clap, closed and
  open hats, on their own rows).
- **The Synth instrument** (`src/music/musicPatch.ts`), in the manner of the classic
  analogue monosynths: three oscillators (wave, octave, fine tune, level) and
  noise, mixed and driven through a saturating stage into two resonant two-pole
  low-pass filters in series (a four-pole, 24 dB an octave slope). The filter
  has cutoff, resonance, drive, key tracking and an envelope amount in octaves;
  the filter and the amp each have an ADSR envelope. Mono makes a new note cut
  off the last; glide slides into it from the last note's pitch. Eight starting
  patches: Fat bass, Lead, Brass, Strings, Pluck, Acid, Wobble and Wind.
- **The FM instrument** (`src/music/musicFm.ts`), in the manner of the classic
  four-operator FM synths of the 1980s: four sine operators wired by one of
  eight algorithms (from a single stack, 4→3→2→1, to four carriers side by
  side). Each operator has a frequency ratio (a coarse step from ×0.5 to ×16,
  with fine tuning between steps), a detune in cents, a level, a velocity
  sensitivity and its own ADSR envelope. A carrier's level is how loud it is; a
  modulator's is its modulation index (squared, up to 12), so its envelope is
  the tone's brightness over the note, and velocity on a modulator makes harder
  notes brighter. Operator 4 can modulate itself (**Feedback**, from a sine
  towards a buzzing saw): a one-sample loop Web Audio cannot build from nodes,
  so the loop is solved once per amount into a waveform the operator plays.
  **Chorus** plays a second copy of the voice detuned by up to 30 cents and
  spread left and right; **Key scale** backs the modulators off above middle C
  so high notes stay sweet; the **LFO** fades in after its delay onto every
  operator's pitch (vibrato) and the output (tremolo). FM tracks are
  polyphonic, with no glide, matrix or automation lanes into the note.
  Fifteen starting patches, aimed at the Vangelis-style 1980s film score:
  Neon brass and Horizon brass (brass swells, the slower one with a late
  vibrato), Night strings, Ghost choir, Dawn sweep (a pad that brightens over
  seconds), Undercity drone, Tine piano, City bells, Glass chimes, Glass harp,
  Rain pluck (for arpeggios), Smoky reed (a solo lead), Distant horn, Chapel
  organ and Deep bass. Each sits near -20 dBFS on its own, like the other
  instruments (an FM track's trim is in the voice, `FM_PEAK`).
- **Modulation matrix**, per patch: up to eight routes, each a source scaled by
  an amount (-1 to +1) onto a destination. Sources: two LFOs (sine, triangle,
  saw, square or random sample-and-hold; free in hertz or synced to the tempo,
  a sixteenth note to four bars; restarted with each note), a third ADSR
  envelope, and velocity. Destinations, with what a full amount does: pitch (an
  octave), cutoff (four octaves), resonance, each oscillator's level and noise
  (their whole range), amp (half its level) and pan (side to side). Cutoff and
  pitch move in octaves and cents (the filters' and oscillators' `detune`), so
  a route sounds the same at any cutoff or note.
- **Automation** (`src/music/musicSequence.ts`), per clip: a line through points
  for each automated setting, scheduled every 32nd note. Strip settings move
  the track's own mixer channel; Synth settings run as a signal per track added
  inside every note, as the difference from the patch's own setting, so drawing
  a lane never edits the patch and clearing it puts the patch back.
- **Effects.** One reverb (a generated room, its size and darkness set by the
  preset) and one ping-pong delay timed in beats. Every part and track has its
  own level, pan and sends to both, as on a mixing desk. A compressor and then a
  limiter sit on the output. All native Web Audio nodes on the audio thread.
- **Composition.** What the generative parts play is a pure function of the
  preset's seed, key, scale and chord length, and the bar number
  (`src/music/musicTheory.ts`). Each phrase of four chords starts on the tonic and
  is played twice. A seed is a piece; a different seed is a different piece in
  the same style. A change of mix never changes the notes, only what is heard of
  them.
- **The library** (`src/music/musicLibrary.ts`). A song (`src/music/musicPreset.ts`) is
  its settings, effects, generative parts and tracks with their clips; each
  track carries its own copy of its sound and the name of the patch or kit it
  came from. The built-in library: 29 patches (the 8 synth patches, the 15 FM
  patches, plus an electric piano, soft pad, saw pluck, round bass, square lead
  and glass bell), 4 kits (Standard, Tight, Boom, Lo-fi) and 3 songs (FM demo,
  Piano roll demo, Synth demo). FM demo is sixteen bars in D minor at 66 bpm
  through a long, dark reverb: brass and string chords, choir, bells, an
  arpeggio, bass and a reed melody, all FM. A first visit to the studio opens the
  first song by name, now FM demo. Starting points, not decisions: edit, replace or add to them.
- **Drum kits** (`src/music/musicKit.ts`): six drums (kick, rim, snare, clap, closed
  and open hat), each with its pitch in semitones, decay (a quarter to four
  times its own), tone (for the kick, how far its pitch drops; for the snare,
  drum against wires; for the clap and hats, how bright) and level.
- **Levels.** Measured from offline renders: each instrument sits near -20
  dBFS on its own at a track's default level (a per-instrument trim in
  `src/music/musicEngine.ts`), the generative parts together about -18 to -20 dBFS, the
  three demo songs about -14 to -15, and the four kits peak near -4 dBFS, before a game
  sets its own music level. With every
  level, send and oscillator at maximum, the limiter keeps peaks below full
  scale.

Measured from offline renders: each matrix destination and automation lane
changes the sound as intended (tremolo, panning, a random cutoff, a level and a
cutoff ramp), and a patch with every route at full amount and every level up
still peaks below full scale.

## Tests

`tests/music-settings.test.mjs` covers the setting, each game's key (L.A.B.'s
still `jumping:music`) and storage that refuses, and what the address asks for.
`tests/browser/arcadeMusic.dev.spec.mjs` plays a song in Hard Vacuum, Bumper
Ball and Urban Fire (named in the address): on its own channel, at its level,
turned down while paused, set and muted from the pause menu and kept under the
game's own key, and stopped on leaving; checks that a game with no song loads
none and offers no controls; and that the arcade menu offers the studio and
`/lab/music` leads to it. L.A.B.'s music is tested as
[jumping-music.md](jumping-music.md) says.

`tests/music.test.mjs` covers composition, clip looping,
automation lines, and reading presets, tracks, patches and routes (including
patches from before the matrix), FM patches, their algorithms and the
feedback waveform; `tests/music-files.test.mjs` checks
every library file reads back exactly as written and is named after itself,
the endpoint's list, write, rename, name clash and delete, what it refuses
(other paths, kinds, origins and sessions), and loading patches and kits onto
tracks; `tests/browser/musicApp.dev.spec.mjs` plays, crossfades and
stops the studio, saves and deletes a song and a kit through the page, draws,
moves, deletes and undoes notes, draws and removes automation points, adds
and removes routes, and renders every song file and the generative parts
offline, requiring audible, unclipped audio, and every FM patch on its own,
requiring it within a few decibels of the other instruments.
