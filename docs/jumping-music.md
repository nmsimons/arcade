# L.A.B. music: one layered ambient loop

**Design spec, December 1, 2026. Partly in the game** (**In the game now**,
below): one song plays throughout L.A.B.; mixes, per-level music and a music
volume are still to come. This spec says what the game will expect, so the
experiments produce material it can use, and how the game will play it.

Two ways to make the music are being tried: recorded layers (most of this spec)
and the arcade's synth, which composes as it plays. The synth, the music studio
that makes songs and how any game plays them are in [music.md](music.md) (since
December 11, 2026; before it they were L.A.B.'s, with the studio at
`/lab/music`). The game-side design is the same for both: the music has its own
channel, levels name a mix, and a level change only crossfades.

## In the game now

A song from the arcade's music library plays in L.A.B., through the synth
(`src/music/gameMusic.ts`, [music.md](music.md)), in development and in
production builds alike (since December 11, 2026; before it, `gameMusicBase` in
`UntitledJumpingGame.tsx` kept music to development). The songs are static files in `public/music`, so
production loads them as development does; only the music studio, which edits
them, stays development-only. Each level (facility areas too) may name its own in its
optional `music` field, a file in `public/music/songs`, or `"none"` for
silence; a level without one plays the game song,
`public/music/songs/main-theme.json` (since December 9; before it,
`untitled-song.json`), named by `GAME_SONG`
(`src/games/jumping/songChoice.ts`). Edit a song in the music studio and save, and the game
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
- It has its own channel in the game's audio context (`JumpingSoundSession` in
  `sound.ts` holds a `MusicChannel`), straight to the output,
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
- **The player's volume.** Open **Settings** from the start or pause menu for
  **Music volume**, a slider from
  0 to 100% in tens (left and right on the keys or a controller's D-pad), and
  **Mute music**, which keeps the volume for when it is turned off again;
  moving the slider brings muted music back. The volume scales `MUSIC_LEVEL`
  (with the pause's 30% on top) and settles in a fifth of a second. Kept on
  this device as `jumping:music` (`src/music/musicSettings.ts`), not in the save
  or the account. Only offered where the game plays music, so not with
  `?music=0`.
- `?music=0` turns it off. Automated browsers (Playwright) play without it,
  so the game's other audio tests hear only the game, unless `?music=1` (or a
  song named there, which in L.A.B. only turns the music on: levels choose).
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

## What the synth changes here

The synth and the music studio are the arcade's now ([music.md](music.md)). What the
synth changes in the layered-loop design below:

- A layer is a part with settings, not a file, and a mix is a preset. Memory and
  download size stop being constraints; the manifest becomes the set of presets.
- Levels could also change the composition (key, density, tempo) and not only
  the volumes. A change of key or scale takes effect at the next note while held
  pad chords ring on in the old key, so they clash for up to a chord's length.
  Mixes that a player moves between directly should share a key and scale, or
  the crossfade should wait for a chord change.
- Game state can drive any setting smoothly (a power cut closing the filters,
  Rbot raising the pulse's density), not only layer volumes.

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

Not goals, for now: separate tracks per wing, or music that follows the beat of
play (stingers on a coin, a hit on landing). Music outside L.A.B. was one until
December 11, 2026: the other games can now play songs too ([music.md](music.md)).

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
