# Chopper Valley sound credits

The pickup and pilot use short edits of field recordings from Freesound. Each creator released their recording under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The game plays local files, with no requests to Freesound.

## Pump, radio and shutter

These sounds are [generated in the game](../src/games/chopperValley/audio.ts). The fuel pump combines filtered noise for the motor, hose, tank and bubbles. Pressure builds during the first second. The tank resonance rises as the tank fills. The valve clicks shut while the last splash settles. Listen once with a nearly empty tank and once near full, and check that pausing or muting never plays the shutoff.

The radio plays a rising two-note cue. For an overnight call it starts in the dark before the cabin comes into view. Listen for two short mechanical clicks when the camera takes a picture. Opening the gallery should stay quiet.

## Pickup V8

[v8.mp3](../src/games/chopperValley/v8.mp3) contains four mono loops. The [pickup engine](../src/games/chopperValley/v8.ts) blends them according to revs and throttle. Each loop has 100 ms of its own tail before the start and 100 ms of its head after the end to accommodate decoder padding. Keep the loop points in sync with the edits.

| Loop | Recording | Creator |
| --- | --- | --- |
| Idle and low revs | [Chevrolet Caprice](https://freesound.org/people/romanholtwick/sounds/391671/) | romanholtwick |
| High revs | [Big Block V8 Rev 2](https://freesound.org/people/Henaway/sounds/127981/) | Henaway |
| Exhaust | [v8 engine rev](https://freesound.org/people/overmedium/sounds/651534/) | overmedium |

The low and high revs were resampled along the original pitch sweep. The higher register and exhaust use overlapping sections of the revs with their levels evened out across frequency bands to sustain a steady throttle. Passing traffic and the pickup's fallback sound use the [synthesised motor](../src/games/chopperValley/motor.ts).

## Wordless greetings

The pilot gives a short greeting, the other person answers and the pilot nods. [Gesture timing](../src/games/chopperValley/greeting.ts) also drives [the two synthetic voices](../src/games/chopperValley/voices.ts). Pitch, rhythm and mouth resonances distinguish people without recorded dialogue or text. A return visit the same day is shorter. The reply follows the person’s current condition and recent experiences. Listen for the pause before a tourist answers and the clipped downward turn after a rough ride.

## Speech

Anyone who talks to the pilot in text is heard too, in the same wordless voice they greet with. [The speech code](../src/games/chopperValley/speech.ts) reads every `Name · What they say` line on screen. [The cadence](../src/games/chopperValley/cadence.ts) comes from the text alone: where each syllable falls, how long it lasts, which ones carry the weight, and the pauses at its punctuation. None of the sounds come from the words. If a new word leans on the wrong syllable, add its opening letters to `late` or `early` there. Numbers and key hints after the words aren't said. Passengers finish a sentence before their text changes, and don't repeat a line within 20 seconds.

People within 22 m, or aboard with the pilot, just talk. Everyone else is on the radio: a narrow, slightly overdriven speaker with a faint hiss, and a click at the start and end. New calls follow the two tones of the pager. Write anything a person says in that form so it gets a voice, and don't use a first name that way for a label.

[The voice cast](../src/games/chopperValley/voiceCast.ts) gives everyone their own pitch, mouth size, breathiness, lilt, pace and gravel, chosen to suit their age, build, work and manner. Greetings use the same voice, and the pilot keeps a fixed one. Anybody new needs a line there. A test fails if two people sound too much alike.

## Pilot

The mono recording bank is [pilot.mp3](../src/games/chopperValley/pilot.mp3). Its [cue table](../src/games/chopperValley/foley.ts) gives the start time, spacing between takes in milliseconds and take count. Change both files together when replacing a recording. [The pilot sound code](../src/games/chopperValley/pilotAudio.ts) selects the take, pitch and level when the animation or physics reaches a contact.

| Game sound | Recording | Creator |
| --- | --- | --- |
| Boot soles | [Footsteps Mountain Boots Rock Walk Sequence Mono](https://freesound.org/people/Nox_Sound/sounds/558472/) | Nox_Sound |
| Heel strikes | [Footsteps Mountain Boots Tile Mono](https://freesound.org/people/Nox_Sound/sounds/555868/) | Nox_Sound |
| Stone | [Hiking Boot Footsteps on Stone](https://freesound.org/people/Fission9/sounds/521590/) | Fission9 |
| Grass | [Hiking Boot Footsteps on Grass](https://freesound.org/people/Fission9/sounds/521587/) | Fission9 |
| Grass | [Footsteps Mountain Boots Grass Mono](https://freesound.org/people/Nox_Sound/sounds/556042/) | Nox_Sound |
| Gravel | [Hiking Boot Footsteps on Gravel](https://freesound.org/people/Fission9/sounds/521588/) | Fission9 |
| Dirt | [Footsteps Boots Gritty Ground Stones Leaves Mono](https://freesound.org/people/Nox_Sound/sounds/530384/) | Nox_Sound |
| Timber and hand contacts | [Hiking Boot Footsteps on Wooden Planks](https://freesound.org/people/Fission9/sounds/521589/) | Fission9 |
| Timber | [Footsteps Boots Wood Mono](https://freesound.org/people/Nox_Sound/sounds/533044/) | Nox_Sound |
| Metal | [Footsteps on Metal](https://freesound.org/people/IENBA/sounds/698697/) | IENBA |
| Ladder and running boards | [Climbing Metal Ladder hands and feet](https://freesound.org/people/DeqstersLab/sounds/767343/) | DeqstersLab |
| Jump, landing and scuff | [Footsteps Mountain Boots Rock Jump Sequence Mono](https://freesound.org/people/Nox_Sound/sounds/558477/) | Nox_Sound |
| Jacket | [Foley Clothes Jacket Whoosh Sequence Stereo](https://freesound.org/people/Nox_Sound/sounds/495390/) | Nox_Sound |
| Gloves | [Cloth Grabbing](https://freesound.org/people/j1987/sounds/237047/) | j1987 |
| Rope tension | [rope leathery creaking](https://freesound.org/people/vestibule-door/sounds/664929/) | vestibule-door |
| Rope catching | [ROPE GOES TIGHT](https://freesound.org/people/dansotak/sounds/137711/) | dansotak |
| Sliding rope | [Rope Sliding](https://freesound.org/people/cmilo1269/sounds/491960/) | cmilo1269 |
| Harness | [Carabiner Attach to Harness](https://freesound.org/people/Kinoton/sounds/399926/) | Kinoton |
| Clipping in | [Karabiner Click 01](https://freesound.org/people/Rudmer_Rotteveel/sounds/457457/) | Rudmer_Rotteveel |
| Entering water | [Jumping to a Lake](https://freesound.org/people/lurpsis/sounds/444015/) | lurpsis |
| Swim strokes | [Water Paddle med 012](https://freesound.org/people/EpicWizard/sounds/316591/) | EpicWizard |
| Swim strokes | [Water Splashes](https://freesound.org/people/alegemaate/sounds/364701/) | alegemaate |
| Door and latch | [Vehicle Car Peugeot Bipper Door Open Close Mono](https://freesound.org/people/Nox_Sound/sounds/558146/) | Nox_Sound |
| Door and latch | [Truck Door Open and Close](https://freesound.org/people/Jofae/sounds/361823/) | Jofae |
