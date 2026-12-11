# L.A.B. music: one layered ambient loop

**Design spec, December 1, 2026. Partly in the game** (**In the game now**,
below): one song plays throughout L.A.B.; mixes, per-level music and a music
volume are still to come. This spec says what the game will expect, so the
experiments produce material it can use, and how the game will play it.

Two ways to make the music are being tried: recorded layers (most of this spec)
and an in-game synth that composes as it plays (**The synth and the music lab**,
below). The game-side design is the same for both: the music has its own
channel, levels name a mix, and a level change only crossfades.

## In the game now

A song from the music library plays in L.A.B., through the synth
(`music/gameMusic.ts`), in development and in production builds alike (since
December 11, 2026; before it, `gameMusicBase` in `UntitledJumpingGame.tsx`
kept music to development). The songs are static files in `public/music`, so
production loads them as development does; only the music lab, which edits
them, stays development-only. Each level (facility areas too) may name its own in its
optional `music` field, a file in `public/music/songs`, or `"none"` for
silence; a level without one plays the game song,
`public/music/songs/main-theme.json` (since December 9; before it,
`untitled-song.json`), named by `GAME_SONG`
(`music/songChoice.ts`). Edit a song in the music lab and save, and the game
plays the new version on its next load.

- **Choosing a level's song.** In the level studio, Level tab, **Music**: the
  game song (saved by leaving the field out, so the level follows the game
  song if it changes), any song in the library, or **No music**. A song the
  level names that the library no longer has shows as missing.
- **A change of level** to a different song crossfades over three seconds
  (`CROSSFADE`), starting once the new song has loaded, so the old one plays
  on meanwhile; one that is missing or will not load leaves the music as it
  was. Each song has its own fade into the music channel; the song going out
  stops and is let go after its fade. Going to a level with the same song
  changes nothing: it plays on, never restarted. A level with no music fades
  it out over the same three seconds. Songs loaded once are kept for the
  session, so going back to a level does not load its song again.
- The level on screen chooses, from its first frame. The click that starts a
  level from the library unlocks audio while the library is still showing, so
  the game song may begin and then give way to the level's own.

- It loads after the first key press, click or controller input unlocks audio,
  with the synth itself (a separate chunk, so the game starts no slower), and
  fades in over four seconds. Without the file the game plays without music.
- It has its own channel in the game's audio context, straight to the output,
  so `silence()` on a screen change leaves it alone. It plays through every
  screen and level change without restarting: the level studio, the facility,
  results. Pausing (and the start screen, which is a pause) turns it down to
  30%; the bus ending fades it out over three seconds, and it comes back after.
  Under water (the listener's head more than half under) it is dulled, as the
  game's sound is. When the tab is hidden or another window has the focus, it
  fades out in under half a second and stops; on coming back it starts again
  from the top, fading in (turned down, as the game is then paused). Leaving
  L.A.B. stops it with the rest of the audio.
- Its level, `MUSIC_LEVEL` (0.14), puts the game song, main theme, near -42
  dBFS at full volume: just under a coin or a switch (near -40 at their
  loudest) and over a footstep (near -48), measured in the game. Main theme
  renders near -25 dBFS RMS on its own, about 11 dB under the demo songs (near
  -13), which at this level would come out near -30, over the effects. Until
  December 9 the level was 0.02, set for the demos; with main theme that left
  the music near -59, too quiet to follow. 0.1 was about right and the owner
  asked for a little more. Tune by ear.
- **The player's volume.** The pause menu has **Music volume**, a slider from
  0 to 100% in tens (left and right on the keys or a controller's D-pad), and
  **Mute music**, which keeps the volume for when it is turned off again;
  moving the slider brings muted music back. The volume scales `MUSIC_LEVEL`
  (with the pause's 30% on top) and settles in a fifth of a second. Kept on
  this device as `jumping:music` (`music/musicSettings.ts`), not in the save
  or the account. Only offered where the game plays music, so not with
  `?music=0`.
- `?music=0` turns it off. Automated browsers (Playwright) play without it,
  so the game's other audio tests hear only the game, unless `?music=1`.
- Tested in `tests/browser/jumpingMusicGame.dev.spec.mjs`: the song loads,
  fades in and is heard, is turned down while paused and back on resuming,
  stops while the page is out of focus and starts again on its return,
  plays on into the studio on the same channel, and stops on leaving; and
  without it the game makes no music channel. Also that a level naming its own
  song plays it, and that a change of song crossfades once the new one has
  loaded, a missing one changes nothing, and none fades out. And that the
  pause menu's slider steps the music down a tenth per press, mute silences it,
  the setting is kept for the next visit, and without music the pause menu
  offers neither.
  `tests/jumping-level-music.test.mjs` covers the field and checks that every
  built-in level's song is in the library.

Not yet: mixes of one song per level or wing (below).

## The synth and the music lab

`/lab/music`, in development builds only, is a synth to experiment with. Nothing
in it touches the game. Run the dev server (`npm run dev`) and open
`http://localhost:5173/lab/music`.

### Using it

- **Play** (or Space) starts the music from the first bar; Stop fades it out.
  Browsers start audio only after a click, so nothing sounds until the first one.
- **Files.** Everything the lab makes is a JSON file in `public/music`, written
  by the dev server (`scripts/dev-music.ts`, local requests only, like the
  level studio's): **songs** (`songs/`), **patches** (`patches/`, one melodic
  sound each) and **kits** (`kits/`, drum kits). They are checked in like any
  other asset, and the game can load them later.
- **Songs**, on the left: **New** starts a song with eight empty tracks, each
  loaded with a sound from the library; **Save** writes it to
  `songs/<name>.json` (asking for a name the first time); **Save as…** writes a
  copy under a new name; **Delete** removes the file. The panel shows the file
  and whether there are unsaved changes, which also survive a reload. Opening a
  song while one plays crossfades to it over the Crossfade time, as a level
  change would. **Download WAV** renders the song offline to a file.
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
- **Under water** and **Paused** try the muffle and the duck the game would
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
- **Sequenced tracks** (`music/musicSequence.ts`). Each track is an instrument
  playing a looping clip of notes (pitch, start and length in sixteenth notes,
  velocity) through its own mixer strip, alongside the generative parts.
  Instruments (`music/musicVoices.ts`): Synth, FM, keys (a 1:1 FM electric
  piano), pad, pluck, bass, lead, bell and drums (kick, rim, snare, clap, closed and
  open hats, on their own rows).
- **The Synth instrument** (`music/musicPatch.ts`), in the manner of the classic
  analogue monosynths: three oscillators (wave, octave, fine tune, level) and
  noise, mixed and driven through a saturating stage into two resonant two-pole
  low-pass filters in series (a four-pole, 24 dB an octave slope). The filter
  has cutoff, resonance, drive, key tracking and an envelope amount in octaves;
  the filter and the amp each have an ADSR envelope. Mono makes a new note cut
  off the last; glide slides into it from the last note's pitch. Eight starting
  patches: Fat bass, Lead, Brass, Strings, Pluck, Acid, Wobble and Wind.
- **The FM instrument** (`music/musicFm.ts`), in the manner of the classic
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
- **Automation** (`music/musicSequence.ts`), per clip: a line through points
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
  (`music/musicTheory.ts`). Each phrase of four chords starts on the tonic and
  is played twice. A seed is a piece; a different seed is a different piece in
  the same style. A change of mix never changes the notes, only what is heard of
  them.
- **The library** (`music/musicLibrary.ts`). A song (`music/musicPreset.ts`) is
  its settings, effects, generative parts and tracks with their clips; each
  track carries its own copy of its sound and the name of the patch or kit it
  came from. The built-in library: 29 patches (the 8 synth patches, the 15 FM
  patches, plus an electric piano, soft pad, saw pluck, round bass, square lead
  and glass bell), 4 kits (Standard, Tight, Boom, Lo-fi) and 3 songs (FM demo,
  Piano roll demo, Synth demo). FM demo is sixteen bars in D minor at 66 bpm
  through a long, dark reverb: brass and string chords, choir, bells, an
  arpeggio, bass and a reed melody, all FM. A first visit to the lab opens the
  first song by name, now FM demo. Starting points, not decisions: edit, replace or add to them.
- **Drum kits** (`music/musicKit.ts`): six drums (kick, rim, snare, clap, closed
  and open hat), each with its pitch in semitones, decay (a quarter to four
  times its own), tone (for the kick, how far its pitch drops; for the snare,
  drum against wires; for the clap and hats, how bright) and level.
- **Levels.** Measured from offline renders: each instrument sits near -20
  dBFS on its own at a track's default level (a per-instrument trim in
  `musicEngine.ts`), the generative parts together about -18 to -20 dBFS, the
  three demo songs about -14 to -15, and the four kits peak near -4 dBFS, before the game
  sets its own music level. With every
  level, send and oscillator at maximum, the limiter keeps peaks below full
  scale.

Measured from offline renders: each matrix destination and automation lane
changes the sound as intended (tremolo, panning, a random cutoff, a level and a
cutoff ramp), and a patch with every route at full amount and every level up
still peaks below full scale.

What the synth changes in the rest of this spec:

- A layer is a part with settings, not a file, and a mix is a preset. Memory and
  download size stop being constraints; the manifest becomes the set of presets.
- Levels could also change the composition (key, density, tempo) and not only
  the volumes. A change of key or scale takes effect at the next note while held
  pad chords ring on in the old key, so they clash for up to a chord's length.
  Mixes that a player moves between directly should share a key and scale, or
  the crossfade should wait for a chord change.
- Game state can drive any setting smoothly (a power cut closing the filters,
  Rbot raising the pulse's density), not only layer volumes.
- Tests: `tests/jumping-music.test.mjs` covers composition, clip looping,
  automation lines, and reading presets, tracks, patches and routes (including
  patches from before the matrix), FM patches, their algorithms and the
  feedback waveform; `tests/jumping-music-files.test.mjs` checks
  every library file reads back exactly as written and is named after itself,
  the endpoint's list, write, rename, name clash and delete, what it refuses
  (other paths, kinds, origins and sessions), and loading patches and kits onto
  tracks; `tests/browser/jumpingMusicLab.dev.spec.mjs` plays, crossfades and
  stops the lab, saves and deletes a song and a kit through the page, draws,
  moves, deletes and undoes notes, draws and removes automation points, adds
  and removes routes, and renders every song file and the generative parts
  offline, requiring audible, unclipped audio, and every FM patch on its own,
  requiring it within a few decibels of the other instruments.

## Goals

- One piece of ambient music that plays for the whole session in L.A.B. It is
  never restarted or cut by a level change, a facility door, the results screen
  or a restart.
- The piece is made of layers. Each level (and each facility area) chooses which
  layers are playing, and the game crossfades from one mix to the next.
- Music supports the sense of place the campaign asks of each wing
  ([jumping-campaign.md](jumping-campaign.md)): a wing can have its own mix of
  the same piece, without a separate track.
- Music sits under the game's sound: the effects and the ambient machine beds
  stay readable over it.

Not goals, for now: separate tracks per wing, music that follows the beat of
play (stingers on a coin, a hit on landing), or music outside L.A.B.

## How the game will play it

### The loop and its layers

The piece is a set of **layers** (stems): for example a drone, a pad, a low
pulse and a melody or texture. All layers are loaded once and started together,
at one instant, and loop for as long as L.A.B. is open. A layer that is "off"
keeps playing at zero volume, so every layer stays in time with the others
whatever the mix.

A layer's loop is set by a **loop start** and **loop end** time in its file,
not by the file's ends. Compressed formats add a little silence at each end of a
file, and looping on exact times avoids the gap. For rhythmic layers the loop
points sit on bar lines.

Layers do not have to be the same length. Ambient layers without a strict beat
can loop independently at different lengths (a 30 second pad over a 45 second
texture over a 70 second drone), which takes a long time to line up the same
way again: music that rarely repeats exactly, from small files. Rhythmic
layers must be whole-bar multiples of each other, so they stay locked.

### Mixes

A **mix** is a target volume (0 to 1) for each layer. Levels and facility areas
name a mix; the game fades every layer from its current volume to the new
target. A change of mix never restarts anything.

- The fade takes a few seconds (4 to 8 is a starting point to try). Layers
  coming in may wait for the next bar line, which the game can work out from
  the start time and the bar length, so an entry lands on the beat.
- A level without its own mix uses its wing's or area's default, and that
  falls back to a base mix (the drone alone, say).
- Mixes are named in a music manifest (below) and levels refer to them by name,
  so a mix can be retuned in one place.

### Game state (optional, later)

The mix can also respond to what is happening, the way the ambient beds do
(`ambience.ts`): a power cut drops a layer, being underwater muffles the music
through a low-pass filter, a hunting Rbot brings the pulse in. These are
adjustments on top of the level's mix, not separate mixes.

### Where it sits in the audio

- The game already owns one Web Audio context for as long as L.A.B. is mounted
  (`JumpingSoundSession` in `sound.ts`). It is only closed when the player
  leaves `/lab`. Music uses that context, on its **own channel** with its own
  volume, beside the effects and beds.
- On every screen change the game calls `silence()`, which fades out the effects
  and beds. Music is not part of that: `silence()` must not touch the music
  channel.
- **Pause** turns the music down (a duck), it does not stop it. Resuming brings
  it back up. The game already pauses when the window loses focus.
- Leaving L.A.B. (`/lab`) stops the music with the rest of the audio.
- Browsers start audio only after a key press, click or controller input. The
  context unlocks on the first one, and the music fades in from there.
- The bus ending keeps its own sound and the music fades out under it, unless
  the ending is scored on purpose.
- There is no mute or volume setting in the game yet. Music comes with a
  separate music volume (or at least a music mute), saved with the player's
  settings.

### Loading

- Files live in `public/audio/music/` and load after the first unlock, without
  delaying the start of a level. Until they are ready, the game plays without
  music and fades it in when it arrives.
- Each layer is decoded once and kept for the session.

## What to produce while experimenting

These constraints keep experiments usable by the game:

1. **Export each layer as its own file**, all starting at the same point of the
   piece (same project start, no trimming of leading silence).
2. **Sample rate 48 kHz.** One rate for every layer.
3. **Mono for pads, drones and textures** where stereo does not add much.
   Stereo only where the width matters.
4. **Keep loops short: about 30 to 60 seconds per layer.** Decoded audio costs
   about 46 MB per minute of stereo at 48 kHz (half that in mono), whatever the
   file size. Five two-minute stereo layers would be about 230 MB, too much on
   phones. A budget to aim for: **under 60 MB decoded for all layers together.**
5. **Note each layer's loop start and end** (in seconds or samples), and for
   rhythmic material the tempo and time signature.
6. **Reverb and delay tails:** wrap the tail back into the start of the loop
   when exporting (render past the loop end and mix the overhang into the
   start), so the loop point does not cut the tail off.
7. **Leave headroom.** Peaks around -6 dBFS per layer, so all layers together do
   not clip. The game sets the overall level.
8. **Check every combination you intend to use**, not only all layers together:
   each mix should stand on its own.

Format for delivery: WAV while experimenting. For shipping, a compressed format
the browsers all decode (AAC in `.m4a` is the safe choice; Opus is smaller but
must be checked in Safari). Loop points make the encoder's padding harmless.

### Trying mixes before the game plays them

A digital audio workstation is enough: loop the layers together and mute or
fade them to audition each mix. Worth checking while doing that:

- Listen with the game running alongside, at play volume: the music must leave
  room for the footsteps, coin chimes, Rbot's charge and the machine beds.
- Play a mix change at the fade length above, in both directions.
- Listen to the base mix for ten minutes. It is what plays most.

## The music manifest

One JSON file describes the piece: its layers and its named mixes. A sketch:

```json
{
  "version": 1,
  "tempo": 72,
  "beatsPerBar": 4,
  "layers": {
    "drone": { "file": "drone.m4a", "loopStart": 0, "loopEnd": 66.667 },
    "pad":   { "file": "pad.m4a",   "loopStart": 0, "loopEnd": 40 },
    "pulse": { "file": "pulse.m4a", "loopStart": 0, "loopEnd": 26.667, "bars": 8 },
    "melody": { "file": "melody.m4a", "loopStart": 0, "loopEnd": 53.333, "bars": 16 }
  },
  "mixes": {
    "base":      { "drone": 1 },
    "concourse": { "drone": 1, "pad": 0.7 },
    "security":  { "drone": 1, "pulse": 0.8 },
    "puzzles":   { "drone": 0.8, "pad": 1, "melody": 0.5 }
  },
  "defaultMix": "base"
}
```

`bars` marks a rhythmic layer; layers without it loop freely. Volumes not named
in a mix are 0.

## Level files

An optional `music` field in a level names its mix:

```json
"music": { "mix": "security" }
```

- Facility areas set the default for their wing: a course without `music` uses
  the mix of the area its level door is in, then `defaultMix`.
- A level may override single layers on top of its mix for a one-off moment:
  `"music": { "mix": "security", "layers": { "melody": 0.3 } }`.
- `npm run levels:check` reports a mix or layer name the manifest does not
  have. The level studio offers the mix names in the Level tab.
- The schema is documented in [jumping-levels.md](jumping-levels.md) once it
  is implemented.

## Testing

- Music logic (which mix a level resolves to, the fades, bar-aligned entries,
  pause ducking) runs against an `OfflineAudioContext`, as the sound code can
  already render to one (`JumpingSound` takes a `BaseAudioContext`).
- A test walks a route through a level door and back and requires the music
  channel never to be stopped or restarted, only faded.
- A browser test checks that `silence()` on screen changes leaves the music
  channel's volume where it was.

## Open questions

- Fade length, and whether entries wait for a bar line or come in freely.
- Whether the results screen and the level studio's playtests have music.
- Whether a power cut or Rbot hunting should affect the music at all, or
  whether the machine beds already do that job.
- One piece for the whole facility, or one piece per wing later, with the
  crossfade between pieces at bulkheads.
