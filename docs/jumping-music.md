# L.A.B. music: one layered ambient loop

**Proposed design spec, December 1, 2026. Not implemented.** Music is being
composed and tried out first. This spec says what the game will expect, so the
experiments produce material it can use, and how the game will play it.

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
