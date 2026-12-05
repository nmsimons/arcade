# Flat lighting for Untitled Jumping Game

**Implementation contract — October 4, 2026.**

Lighting is integrated into version-2 playable files, the level studio and
thumbnails. Daytime levels, including version-1 files, now receive overhead
sunlight and a high ambient fill without changing their saved format.
The [lighting lab and measurements](jumping-lighting-prototype.md) document the
visual study and measured performance; the budgets below remain evaluation
targets, not a universal frame-rate guarantee. See [level files](jumping-levels.md#lighting-version-2)
for authoring instructions and the supported schema.

Read alongside [Making a fun jumping level](jumping-level-design.md),
[level files and authoring](jumping-levels.md), and
[the movement and mechanism contract](jumping-physics.md). Lighting must preserve
the latter's physics, timing, input, and scoring rules.

Version-2 [backgrounds and regions](jumping-levels.md#landscapes-caves-and-outdoor-finishes-version-2)
support Day and Night areas with either the indoor course wall or blue sky.
Flat blue sky and
sparse clouds are background artwork, with no projected wall shadows or panel
grids. Clouds scroll horizontally at 90% of the terrain's camera movement, with
no independent drift. Their height follows the cloud baseline; cave openings
remain in the terrain's frame. Against blue sky, cave back walls use light gray
stone with a subtle,
world-anchored texture and no grid or panel joints. Its pale gray separates the
mid-tone day player and foreground materials; ambient exposure preserves that
separation at night. Facility back walls retain
the course wall treatment, as does the Indoor wall background. Existing indoor
levels retain the lighting contract below.

Charging bays and optional switch wiring are supported back-wall artwork.
Charging bays, inactive wires, and jack housings receive ordinary illumination
and shadows. Energized wires and their terminal pins turn green with a 65%
readability floor and a small, soft halo in Night mode, following the source's
output. EMP returns them to their lighter gray-green inactive appearance.
They cast no shadows and illuminate no surrounding surface. Wake uses the
existing fixed Night-mode baseline, spotlights, flicker, and readable materials.

## 1. Intent and boundaries

Lighting gives a level atmosphere, organizes its spaces, and lets discovery
change the player's understanding of a route. A room can have a clearly lit
maintenance path, a dimmer shortcut, and a switch that reveals the next section.
It should still look like this game's flat, muted world.

The first release includes:

- A shared fixed 35% ambient-light baseline for night levels.
- Daylight from a distant sun above and to the left: parallel rays and 95% ambient fill.
- Directional spotlights with neutral light; ambient provides general fill.
- Shadows from terrain and mechanisms, including moving platforms and gates.
- Player, box, ball and robot artwork receives lighting without casting shadows.
- Lamps powered continuously or by existing pressure plates and coin switches.
- EMP behavior, switched wall lamps, and a readable green exit indicator.
- Consistent treatment of clocks, collectibles, characters, and other objects.
- Editing, previewing, saving, thumbnails, accessibility, and performance limits.

This is visibility and presentation. Darkness does **not** change shovebot
detection, traction, collision, collectible contact, trigger sensing, or scoring.
There is no new stealth rule. Shovebots continue to use their existing geometric
line of sight, even in complete darkness.

Exclude colored illumination, reflections, surface highlights, material normals,
3D shading, light bouncing, volumetric fog, bloom, lens flares, automatic exposure,
programmable light sequences, and player-carried lights. Steel
does not become reflective. A spinning coin retains its existing face and edge
colors; lighting does not introduce a new metallic highlight.

Moving lamps are attached to existing mechanisms, not new physics bodies.
No lighting-specific collision exceptions are permitted.

## 2. Three different concepts

| Concept | Meaning | Examples |
| --- | --- | --- |
| Receives light | Its existing colors become darker with its surroundings. | Terrain, crates, ladders, wall writing. |
| Self-lit/readable | Its own artwork retains some or all brightness. It does not brighten adjacent pixels outside that artwork. | Clock face, powered bot eye, activated green goal lamp. |
| Emits light | Illuminates unobstructed space inside the level, without distance attenuation. | Authored spotlight. |

A readable clock is **not** an invisible room lamp. A gold coin is **not** a light
source. A self-lit object can be seen in a cast shadow but cannot be seen through
a foreground object that covers it. There is no player-centered fog of war:
visibility in darkness and line of sight from the player are separate concepts.

These distinctions are fixed by object type, not dozens of per-object toggles.

## 3. Ambient and local illumination

### Ambient

**Night mode** is a saved level toggle, off by default. Off uses directional
daylight and local spotlights with **95% ambient brightness**. On uses spotlights with
**35% ambient brightness**, matching the original ambient-0 setting.
Gameplay, playtests, studio previews, and thumbnails use the same fixed brightness.
Older files' retired ambient values and saved player brightness preferences are ignored.

Ambient is not blocked by geometry, consumed, switched, or affected by EMP.
Disabling Night mode preserves lamps. Toggling is undoable and saved with the
level. Daytime keeps its dark player ink (see Player lighting). Displays and the thin
night player retain their separate minimum exposures.

### Daylight

Background choice and regional lighting are independent. A version-2
`environment` can use an indoor course wall or blue sky. In region lighting,
`baseLighting` selects Day (95%) or Night (35%) outside authored regions;
each back wall selects Day or Night, with the last/frontmost wall taking
precedence on overlaps. Existing landscape files default to Day outside and
Night inside their walls. Bright areas contribute a bounded, smooth transition
through actual unobstructed openings, including a bright indoor room inside a
dark one. Each opening emits across its full width, with a continuous distance
falloff that eases away from the boundary. Neighbouring pieces of one opening
agree exactly; they do not produce separate circular brightness lobes.

Rock casts **sharp** shadows in an opening's spill, as it does in a lamp's cone:
one shadow from the middle of each opening piece, the same point that judges a
player's or a sign's exposure. Sixteen samples across each opening once softened
these shadows with distance; that blurred every cave shadow beside the lamps'
crisp ones, and was dropped (December 4, 2026). Before that, one hard wedge
drawn into a field at most 512 pixels across and stretched to the screen read as
a staircase of blocks (Orientation's company bay, December 3, 2026). The air
field is now at the lamps' light-field resolution (`lightFieldScale`), which
keeps a hard edge within about a pixel of the screen, in the WebGL frame that
plays the game. A Canvas renderer's frame (the studio, the bus endings) caps the
field at `ENVIRONMENT_CANVAS_FIELD_PIXELS` (half a million) so it fits the 64 MiB
budget beside Canvas's own buffers; at full resolution it took 75.8 MiB at 1789
by 1118 and pushed regional GPU lighting below 1.2 times DPR 1.5.

Each opening's shadows and the solids casting them are one opaque union, so no
seam opens between neighbouring shadows or where a shadow leaves its rock. Rock
cells then take the brightest air within two cells, read from a copy with the
rock at night ambient: the air under a rock's edge pixels shows through terrain
antialiasing and the field's stretch, so a lit face must read lit on both sides,
and a shadowed face, or a face that turns to the light behind other rock, dark
on both (otherwise a luminous rim lines a shadowed pocket's ceiling). Terrain is
painted over at full resolution either way. Each opening's shadow is built from
the terrain within its reach only (any ray to a point it lights stays within
that reach) and kept until a door or lift within that reach moves: built for
every opening from the whole level's edges, shadows cost about 160 ms a frame on
Exit II while its tower door and lift moved (December 4, 2026). Offscreen
openings are culled by their full extent, without dropping other authored
openings from the level. This ambient field is separate from powered spotlights
and their haze.

The air field is retained as the camera moves. It has an overscan margin of 64
field pixels; within it a frame only crops the field differently. Past it, the
field scrolls by whole pixels and paints only the strip it uncovers. A moving
door or lift repaints only where it stands, stood, or casts its shadow from the
openings whose shadows it changed. The field's zoom steps by an eighth of an
octave (never above the light field's), so an entrance's easing zoom rebuilds it
a few times rather than every frame. A full rebuild of Exit II costs roughly
15–25 ms, which is why panning and door motion must not need one: measured
December 4, 2026 with Exit II at 3456×2100, a pan frame costs about 0.4 ms
(as the soft, small field did) and a tower door frame about 5 ms (11 ms before).
Terrain shades are classified once per level revision and painted through
retained native-resolution paths in terrain layer order. Camera movement and
moving occluders do not repeat that classification.

Each opening's light carries a faint, world-anchored dither, so the stretched
field does not show 8-bit brightness bands. It is applied to the opening's
light only, as the field is painted, from a retained 64-by-64 noise tile:
daylight regions and shadows stay even, and frames that paint nothing pay
nothing.
See the [gradient smoothing measurements](jumping-performance.md#october-27-2026-regional-gradient-smoothing).
Terrain exposure is painted at its final silhouette, so it cannot glow onto
the back wall beneath a rock. The earlier interpolated terrain field is recorded
in [performance measurements](jumping-performance.md#october-27-2026-spelunk-ib-regional-lighting-and-camera-movement).
Each solid and its projected shadows also share one opaque mask with consistent
winding. Separately antialiased masks can leave a partly lit line along a dark
pocket's ceiling or walls even when the terrain field itself is clipped correctly.
It has no switch, EMP response, or effect on movement or detection. Uniform
lighting retains ordinary whole-level Day/Night behavior and ignores regional
overrides without deleting the regions.

Each authored terrain piece has one fixed regional shade. A piece entirely
in Day uses 95% exposure; any positive-area overlap with a visible Night region
makes the whole piece use 35%. Actual polygon, profile and curved outlines
determine overlap, including small regions enclosed by a large rock. Frontmost
Day regions can cover earlier Night regions, following the same wall-layer rule
as the back wall. Daylight spill and local lamps do not change terrain shade.
Separate pieces can keep different shades; do not propagate the choice through
every connected rock or cut a lighting stripe across a piece. Doors, gates and
lifts follow the same rule where they stand, so one crossing from the sky into a
night room is night all over, never lit half and half: Exit II's tower gates were
(December 4, 2026). Their shade is painted into the regional field over the
terrain, and follows them as they move. Keep the shared
material fills and restrained grain. Player contrast uses the canonical day/night android material palettes;
an arbitrary ink color selects a diagnostic mask and loses the normal materials.
Regional lighting blends the shell, face, joints and markings gradually with
local brightness, instead of switching palettes at a threshold. The bounded
palette cache is shared by all composition passes and adds no rendering passes.
Day mode retains the ordinary uniform daylight treatment described next.

Landscape water has a continuous pale blue background beneath its transparent
tint, wall artwork and actors. Sky/cave boundaries cannot form a hard color seam
inside one pool: the shared regional ambient field supplies the gradual Day to
Night transition. The background shares the water's clipped, rippling outline;
Indoor water retains its course-wall backdrop. This adds artwork fills to the
existing passes, with no new lighting field or framebuffer.

The enclosing frame keeps its terrain material and one constant shade. Any
visible Night area makes it dark; an entirely Day layout keeps a light frame.
The frame does not sample neighboring air, daylight spill or lamps. Resolve
the air field inside the real room boundary before compositing; filtering
a clipped low-resolution field must not produce a glowing rectangular outline.
Native terrain paths retain the exact joins with the frame. Retained ambient
fields and the GPU resolve count toward the shared buffer budget.

The sun is a directional source above and to the left of the level: its rays
travel down and right, 25 degrees from vertical, without divergence or distance
attenuation. Unobstructed receivers
retain the original material colors; sheltered receivers retain 95% exposure to
suggest reflected light. Shadows are crisp and do not grow darker when they
overlap. They begin at exposed exit edges and extend down and right through the
visible scene, without fading with distance. Local spotlights still
stop at the playable rectangle.

Terrain and mechanisms cast daylight shadows onto the back wall, wall artwork,
and loose objects. Structural fronts receive ambient only, just as they do at
night: terrain, mechanisms, enclosing ground and borders retain uniform 95%
exposure, with no direct sunlight or received shadow stripes. The back wall
receives the daylight field so the structure's shadows remain visible there.
Use the same exposed outlines and actual mechanism
positions as night lighting, including blockers above the visible viewport.
The enclosing frame represents the daylight entry boundary and does not
shadow the whole map; authored roofs and walls inside it still block sun.
Players, boxes, balls and robots receive sunlight without casting shadows.
Sunlight and the ambient fill do not respond to EMP or switches. Authored lamps
and shovebot headlights work in daytime: an unobstructed beam fills a sunlight
shadow from 95% toward full exposure. Sunlight and lamps combine by maximum
brightness, so overlapping beams cannot overexpose a sunlit receiver. Terrain
and mechanisms still receive ambient only. Lamp power, flicker and EMP behave
as at night; airborne beam haze remains night-only. This supplies mixed daylight
and local lighting through the existing Day mode.

### Light shape and boundaries

All lights have unlimited reach, with no fade or cutoff based on distance.
Every authored light is a spotlight with direction and spread. There is no
omnidirectional lamp type. A spotlight extends indefinitely within its cone;
only the outermost 5% of its
half-angle softens to zero near the source. Cap that transition at **2 world
units** perpendicular to either cone edge. An angular feather alone becomes a
broad gradient at long distances and can shade most of a small object's body.
The cone's interior has constant intensity at every distance. There is no radius
property or radial edge.

Light stops at the level rectangle. Clip authored spotlights to
`0 ≤ x < width`, `0 ≤ y < height`; no beam or glow spills past the floor,
ceiling, or side boundaries. Outside that rectangle, placed lights contribute
nothing. Ambient remains unchanged. Terrain and objects inside the level still
block light, so unlimited reach does not mean shining through obstructions.

Keep spotlight edges deliberately sharper than realistic lighting, with just a
narrow smooth transition and no broad gradient. Authors do not edit softness
curves. Use one shared result for the game, editor, and thumbnails. Shadows have
crisp, antialiased boundaries; the first release has no penumbra or blurred shadow
that leaks through a wall. Every caster retains full shadow contrast at every
distance. Players, boxes, balls and shovebots do not cast shadows in gameplay,
studio previews or thumbnails. There is no radial
shadow fade. Shadows appear in the airborne cone and on spotlight-receiving
objects; terrain, gates, elevators, and moving platforms remain ambient-only.
The player's exit opacity still fades the figure normally.

### Combining lights

For a receiver point, use `A` from the shared ambient mapping above.
Each unobstructed lamp
contributes `angularFalloff × powerFade × flicker`, each in 0–1. Steady lamps use
flicker 1. Authored lamps always
use full intensity (100) against the current Day or Night ambient baseline.
A blocked lamp contributes zero.
At the emission center itself, angular falloff is 1; there is no undefined
direction or division by zero. Use this smoothstep curve for the cone edge:
`1 - (3t² - 2t³)`, with `t` clamped to 0–1 across the relevant fade interval.
Use the greater of this angular contribution and `smoothstep(d / 2)`, where `d`
is the minimum signed perpendicular distance inside the two cone sides. This
keeps the original narrow transition near the source and caps its width farther
away. Apply the same rule in rendering and exposure sampling.

The environmental brightness is:

```text
strongest = maximum contribution from any lamp or sunlight, or 0
brightness = A + (1 - A) × strongest
```

Sunlight contributes 1 to an unobstructed daytime receiver and 0 in its shadow;
it contributes 0 at night. Structural surfaces use `A` directly in both modes.

Use the **strongest** contribution, not addition or repeated transparent erasure.
Two identical lamps in the same position must look exactly like one. Overlapping
dim edges cannot accumulate into an accidental bright patch. Array order cannot
change the image. Full illumination restores the original material colors;
lighting never overexposes them or changes their hue.

Initially, multiply the existing sRGB artwork channels by this brightness, with
the readable-element exceptions below. This is an artistic exposure control, not
a physical lighting measurement. Do not mix competing gamma/falloff conventions
between render paths. Pixels at brightness 1 are unchanged.

All daytime levels use the shared daylight renderer. Existing version-1 files
keep their saved format and grey player material `#686b6e`. Version-2 daytime
keeps dark player ink `#303c36`.
Authored lamp fixtures remain visible in daytime and their beams fill sunlight shadows.

## 4. Object-by-object contract

At night, the back wall is a separate depth layer and its surface receives **ambient
only**. Terrain, gates, elevators, and moving platforms also receive **ambient
only**: their flat material colors never acquire bright patches or cast-shadow
stripes. They still block spotlights at their actual silhouettes. Loose objects
receive spotlight illumination and shadows; all solid casters interrupt the
airborne cone. Wall artwork and readable
indicators keep their specified exposure. The same separation applies in play,
the studio, thumbnails, and the lab.

Each powered fixture retains its short cone of source glow (56 world units).
Darker rooms also show a **very faint full-length airborne beam**, with no distance
falloff. Its maximum strength is 6%; both beam and source haze disappear when
Night mode is off.
Haze follows the same remapped brightness as surfaces, preserving its appearance
throughout the reviewed dark-room range.
Both effects stop at occluders and room boundaries and follow power and EMP
fading. The full beam sits behind physical objects, wall text, displays,
collectibles, and fixtures, preserving their colors and readability.

The full beam uses the already resolved strongest-light field, including its
narrow cone edges and shadows. Overlapping beams do not add brightness. It reuses
existing scratch surfaces and foreground coverage; it adds no light/occlusion
calculation or framebuffer. This faint atmospheric cue does not alter actual
surface illumination or the unlimited reach of the lights.


"Ordinary" means the environmental brightness from section 3. "Full" means the
object's current colors, not white, bloom, or unlimited emission. Minimum display
exposure is an artistic multiplier, not an accessibility contrast certification.

| Object or part | Response to ambient and lamps | Casts shadows? | Emits into the world? | EMP response |
| --- | --- | --- | --- | --- |
| Back wall and grid, or its wing finish (panels, tile, bulkhead) | Ambient only at night; sunlight and local lamps in Day. A faint airborne beam may be visible in front at night. | No. | No. | Ambient and sunlight unchanged; local lamps fade out. |
| Terrain, pillars, platforms, slopes, enclosing floor/walls/ceiling | Ambient only; retain material colors and texture relationships. | Yes, using actual outlines. | No. | Unchanged. |
| Box, including its seams | Ordinary; all parts share exposure. | No. | No. | Keeps its existing loose-body behavior. |
| Ball and its rolling marker | Ordinary; marker remains part of the same shaded artwork. | No. | No. | Keeps moving normally. |
| Elevator, moving platform, vertical/horizontal gate | Ambient only; markings dim with the structure. No direct light or received shadows. | Yes, at its actual current position. | No. | Stops as currently specified; remains an occluder. |
| Elevator cable/guide or other thin mechanical decoration | Ordinary. | No. | No. | Follows its mechanism's existing appearance. |
| Ladder and rope, including anchors | Ordinary; authors must illuminate important exits and catches. | No. | No. | Existing movement remains unchanged. |
| Pressure plate and its active/inactive strip | Ordinary. Its active color is a state indicator, not a luminous surface. | No; too small to justify extra shadow noise. | No. | Existing load/activation behavior; no invented glow. |
| Coin switch | Filled gold/green segments retain at least 65% exposure; housing, empty track and dividers receive ordinary lighting. | No. | No. | Readout remains visible and counts coins. Switching still obeys EMP and latching rules. |
| Wall clock | Digits and status symbols retain at least 65% exposure; the dark face and the flat frame around it (two plain fills, with no outline or mounting ears) receive ordinary lighting. | No. | No. | Keeps showing the real clock and existing clock-effect states. |
| Message screen | Green phosphor lettering retains at least 65% exposure; its dark glass and frame receive ordinary lighting. The small glyph glow stays inside the screen. | No. | No. | Its static message remains visible. |
| Optional wall wiring | Energized wires and terminal pins are muted green with at least 65% exposure and a tight, soft halo in Night mode. Day keeps the thin crisp line. Inactive cable is lighter gray-green; it and the jack housings receive ordinary lighting. | No. | No; the halo is local artwork. | Wire and pin return to their inactive appearance; live signals reappear after EMP. |
| Official wall text | Ordinary; receives spotlights and shadows. | No. | No. | Unchanged. |
| Pipes, wall hazard stripes and terrain edge marking | Ordinary, like the wall or terrain they belong to: pipes and wall stripes receive spotlights and shadows; edge marking takes its terrain's ambient. The yellow is paint, not a light. | No. | No. | Unchanged. |
| Grit: terrain wear by material (cracks, rust, pebbles and soil, chips), stains on wall panels | Part of the terrain or wall artwork, lit with it; wall stains strengthen at night with the rest of a finish. | No. | No. | Unchanged. |
| Graffiti | Warm yellow (`#f4d35e`) in night mode, muted red in daytime. Ordinary exposure, including spotlights and shadows; no brightness floor. | No. | No. | Unchanged. |
| Player | Near-white grey in direct night light, with 65% minimum exposure for its thin silhouette in shadow; mid-grey ink with dark joints in Day (see Player lighting). | No. | No; no automatic halo or headlamp. | Existing movement and animation unchanged. |
| Shovebot chassis, wheels, and antenna | Ordinary. | No. | No. | Stops; artwork still receives room lighting. |
| Shovebot eye | Full existing calm/angry color while powered. | No additional shadow. | Optional authored headlight in Day and Night. | Eye and headlight go dark. |
| Coin | Ordinary face and edge colors; retains its spin and thickness. | No. | No. | Remains collectible and animated. |
| Good stopwatch | Ordinary amber artwork and backwards-moving hand. | No. | No. | Remains collectible and animated. |
| Time bonus | Ordinary amber arrow and number; retains counterclockwise rotation. | No. | No. | Remains collectible and animated. |
| Time penalty | Ordinary dark-red arrow and number; retains clockwise rotation. | No. | No. | Remains collectible and animated. |
| Fast stopwatch | Ordinary dark-red artwork and fast clockwise hand. | No. | No. | Remains collectible and animated. |
| EMP pickup | Ordinary gold face/edge colors and bolt animation. | No. | No, including during collection. | Remains collectible; another pickup extends the existing outage. |
| Exit pole, its foot plate, and closed-door surroundings | Ordinary. | No extra shadows from the small pole. The back-wall door is not new solid geometry. | No. | The exit follows its power setting and switch inputs. |
| Goal lamp before activation | Ordinary inactive lens. It must not look switched on in darkness. | No. | No. | Unchanged. |
| Goal lamp after activation | Full existing green lens, visible even at ambient 0. | No. | No; the indicator never lights nearby surfaces. | Stays visibly green. |
| Open exit doorway | Retains its black opening; wall around it remains ambient-only. | No. | No. | Opens and accepts the player as usual. |
| Authored lamp housing | Ambient only, a small, flat fixture with no bracket or wall plate. | No. | No. | Housing remains in place. |
| Authored lamp lens | Full neutral lens at full power; follows its power fade when switching. | No. | Its defined spotlight cone. | All authored lamps lose power. |
| Start/checkpoint floor markings in legacy playgrounds | Ordinary. | No. | No navigation beacon. | Unchanged. |
| Dust, foot/contact effects, and slide marks, including landing dust and crate and ball impact dust (`impactRender.ts`) | Ordinary at their world position. Slide marks use the slide grit's grey; impact dust is soft, faint puffs in a warm pale grey. | No. | No. | Existing effect behavior. |
| Water-entry splash: two lobes and a few drops above the waterline (`impactRender.ts`) | Ordinary, drawn over the water's tint. | No. | No. | Continues; drawn only while the run's water surface effects are on. |
| Pickup pulse/shrink, floating `−n`/`+n`, and EMP ring | Ordinary source color, multiplied by the existing animation opacity. | No. | No flash of environmental light. | Animation continues unless the game is paused. |
| Menus, dialogs, HUD, focus indicators, editor handles/guides | Outside world lighting. | No. | No. | Unchanged. |

### Clocks and coin displays

Only clock digits/status symbols, numeric coin digits/icons, and filled legacy
coin segments glow. Apply `max(localExposure, 0.65)` to those marks, including under a shadow or during
EMP. Spotlights raise them to their full material colors. Frames, panels,
inactive LED segments, empty coin tracks, and segment dividers use ordinary
lighting with no brightness floor. None of these items casts shadows or lights nearby objects.

The timer uses a dark digital face with green normal/finished digits, amber
stopped digits, and red fast digits in both modes. Its status icons sit in a
small LED bay on the left. Numeric coin counters share the housing and use gold
digits until activated, then green. Progress meters share the same flat housing, dark face, dim inactive LED
cells, and soft glow. Filled cells use the numeric counter's gold and active
green, including gold when full but waiting for power.
Daytime applies the sunlight field with its high ambient fill; night mode applies the light field with a
floor only for digits, icons, and filled legacy segments. Existing foreground
objects still cover all display parts. The implementation uses the existing
light field and emission passes, with no extra light calculation or framebuffer.

Keeping these readouts alive during EMP is intentional: EMP interrupts mechanism
power, not the player's information about time and collection progress. A coin
meter remaining visible does not mean it can activate a new output during EMP.

### Collectibles and their effects

All six collectible types and their collection effects receive ordinary ambient,
spotlights, and cast shadows from other objects. They never cast shadows or emit
light. Their existing gold, amber, and red colors, shapes, numbers, and animations
stay intact; daylight keeps the original artwork. Authors must illuminate
important pickups and wall hints. Wall text and graffiti use the same light
field and remain non-casting back-wall artwork.

A visible coin can suggest a route through darkness, but cannot prove that a
landing exists. Authors must provide the necessary environmental light too.
The spin, collection bounds, sounds, durations, and effects on time remain exactly
as they are. Numbered collection labels still start at the numeral inside the
collectible; lighting must not recenter them or draw a second numeral.

These are back-wall items. A box, ball, terrain piece, or gate can cover them.
The icon, floating number, and pickup ring must retain that same layer
ordering. Do not render all emissive artwork at the very end of the frame.

### Player lighting

The player's night material (the `#e5e7e6` ink) is a near-white grey, the day
grey lightened: shell `#e5e5e5`, rear `#c3c3c3`, head `#bfbfbf`, joints
`#b0b0b0`, grips `#b4b4b4`, chest mark `#f0f0f0`, face `#eaeaea`. It receives
`max(localExposure, 0.65)`. Its joints and grips (about 1.7:1 against the shell)
stay light, unlike the day ink's dark ones: at the 65% floor a dark joint would
vanish against the night wall. Darker joints (`#a4a4a4`) fell under the
readable contrast underwater in shadow at phone scale
(`tests/browser/jumpingPlayerVisibility.dev.spec.mjs`). Being colourless, the robot never looks self-lit,
and the regional day-to-night blend stays grey throughout. Before November 14,
2026 both inks were teal (night shell `#d2ebe1`), and before November 13 a
grey-sage (`#d8ded5` shell). The minimum keeps its thin hands, feet and body
readable at phone scale on shadowed recovery ladders and against water. The
earlier ball-matched ambient material lost those contacts in actual phone-size
frames. Direct lamps still brighten the figure to full exposure, including
partial shadows, overlapping lamps, EMP, and continuous lamp power fades above
the minimum. Daytime uses a neutral grey ink (`androidArtwork.ts`, November 14,
2026): shell `#919191`, rear and head `#818181`, joints `#363636`, grips
`#3a3a3a`, chest mark `#cdcdcd`, face `#9f9f9f`. Each started as the grey of
equal luminance to the mid-teal it replaced (shell `#6e9a8a`, November 13), so
the shell keeps its 2.7:1 against the course wall, where the robot mostly
stands; the joints and grips were then darkened (3.6 to 3.8:1 against the
shell, from the teal's 2.6 to 2.8:1) so the articulation reads more clearly
over terrain, and they carry the outline there. Next to Rbot's red the neutral
robot reads as the machine it is. The earlier ink (`#b5bdb2` shell) was 1.7:1
against the wall. A darker grey-sage tried first (`#647469`, 4.4:1) read
clearly but looked muddy, and was replaced the same day.

The player also carries one signal colour and two eye lights, both the system
display's phosphor green (`#a9ef82`, November 15, 2026), which no other body or
pickup uses. The signal colour is paint: a cell on the back, seen only from
behind, lit and shadowed with the shell. A green chest mark and a band on the
upper arm were tried and dropped as too much. The eyes are
lights. `drawAthlete` draws them with the body, and at night the game draws
them again over it at exposure 1 (`drawAthleteLights`, with bounds), as Rbot's
visor is, so they glow in the dark at their full colour. Daylight already shows
them at full colour and gets no second pass: an unbounded self-lit paint there
took the renderer off its small-patch ambient correction on every frame. That second pass is skipped where the near
arm, which the body draws over its head, crosses an eye, and for a head turned
away. Rbot and the diagnostic masks carry neither colour. The eyes are flat
fills: no halo or blur.

The whole posed silhouette is one receiver and caster, so overlapping body parts
do not shade one another. Other objects can cast partial shadows across the
figure. The minimum reuses the existing 65% readable-artwork pass, without a
halo, headlamp, brightness sampling, extra light calculation or framebuffer.
Ordinary props, route objects and the room keep their normal illumination;
authors must still make important contacts and route cues legible. Existing exit opacity, pose, contact points, and
animation timing remain unchanged. Review the figure against both lit and
shadowed backgrounds when authoring a level; illumination does not guarantee
contrast against every material.

## 5. Shadows, receiving surfaces, and coverage

The player, loose physical objects, collectibles, wall text, and graffiti receive
surface shadows. Terrain, gates, elevators, moving platforms, the back-wall grid,
receive ambient illumination only. They never display another
object’s shadow or a spotlight patch. Occlusion also interrupts the
faint airborne beam in dark rooms; it never subtracts ambient from the wall.

Use light-to-world geometry, not the shovebot's single sight ray. Reuse appropriate
intersection primitives and current geometry snapshots; do not assume bot sight
and room illumination are equivalent queries.

- Terrain uses its full polygon/profile outline, including concavities, slopes,
  undersides, and openings. No bounding-box shadows and no shadows from internal
  triangulation edges. A real opening transmits light.
- Boxes use their current rotation. Balls use a smooth round silhouette, with
  screen-error-bounded tessellation if needed. Bots use chassis and wheels.
  Rounded corners on boxes, bot chassis, and mechanisms follow the visible art;
  square collision corners must not cast invisible extensions. A mechanism corner
  becomes square only where it joins a terrain or mechanism face, in both artwork
  and shadow geometry. This closes cosmetic pinholes at flush joins; exposed
  corners stay rounded and regain rounding when a real gap opens. Point-only
  contact is not a shared face. Collision and movement rules are unchanged.
- Gates and platforms cast from their current occupied shape, never their whole
  travel range. A stopped or EMP-disabled object still blocks light.
- The player casts from the same posed outline used to draw its head, torso,
  arms, hands, legs and feet. Preserve gaps between limbs. Group the silhouette
  as one caster, so overlapping body parts do not shade one another. Its surface
  receives shadows from other casters. During the exit animation,
  shadow opacity follows the figure's fade. No collision or pose changes.
- Static and moving occluders are independent of whether the player can currently
  see them. An offscreen lamp or obstruction can affect the visible room.
- Shadows affect environmental illumination, not ambient or an object's readable
  artwork. Shadows cannot become darker than ambient or darken a second light
  that reaches the same point from another direction.

A flat object's front face must not become black merely because it is also a
shadow caster. For a moving object's shadow, exclude its own assembled silhouette
before combining it with other casters' shadows. Another object's shadow can
still darken that face.

Touching/overlapping terrain must behave like continuous solid terrain. Internal
seams must neither leak light nor introduce shadows that depend on how an author
split one slab into rectangles. Prepare its exposed union boundary once, splitting
edges at crossings and shared endpoints and removing internal seams. Shadows
start at exposed edges where rays leave solid material. The first continuous
solid face is ambient-only and masks the cone through its thickness; the
shadow continues beyond it through open air and onto receiving objects. This also applies to concave polygons and terrain connected
around the room boundary. **Never erase a shadow from an entire connected terrain
mass**: a wall can block light farther into the room even when it joins the
floor elsewhere.

Gates, elevators, and horizontal moving platforms participate in this same
structural boundary at their actual positions. Remove only shared/overlapping
edge intervals; keep all shadows across remaining air gaps. This works in both
lighting directions and for partial contacts. Loose boxes, balls, bots, and the
player remain independent casters. Prepare terrain once, retain the stationary
field for unaffected edges, and update only nearby boundary portions as mechanisms
move. A contact opening, closing, resizing, or disappearing must invalidate the
appropriate cached coverage, including when the mechanism itself is offscreen.

The enclosing walls and floor are solids too, but their existing enormous
half-space coordinates must not become enormous shadow polygons or textures.
Use finite room boundaries and viewport-clipped receiving faces. Illumination
does not reveal any playable space outside the level.

### Source placement

The lamp's point is its emission center, not the corner of its fixture. Normal
placement keeps the whole fixture, initially a 12-unit diameter envelope, inside
the room and its center at least 6 units from terrain. A ceiling lamp sits just
below the ceiling, not inside it. The cone points away from its small housing.
There is no collision shape and no automatic terrain carving.

A light inside an opaque solid contributes no environmental illumination. Do
not silently move its origin to an arbitrary nearest free point or let it shine
through its covering object. A moving crate can temporarily cover a lamp; moving
the crate away restores the same source. Gates, elevators, and moving platforms
can also cover a wall light; they never carry it with them.

Invalid initial terrain placement is an editor/playability error. A movable
object covering an otherwise valid source at runtime is normal behavior, not a
malformed level. Boundary/tangent tolerances must be consistent across preview
and play and tested against thin walls; tolerances cannot punch visible holes.

## 6. Power, switches, goal, and time

Each authored lamp has **Power: Always on / Switched**, default Always on.
Always on still means electrically powered and therefore affected by EMP.
There is no author-selectable emergency exemption in this release.

**EMP switches off authored lights; it does not lower ambient light.** It must
not apply an extra full-screen darkness overlay. Once the switch-off fade ends,
an outage at night ambient 0 leaves ordinary surfaces at 35% brightness. With
Night mode off, an outage removes local lamps' shadow fill while sunlight and
95% ambient remain. Readable artwork and the activated green exit indicator retain
their specified appearance; none casts light into the environment.

Switched lights are off until at least one active existing switch targets them.
Use the same OR relationship as mechanisms and exits. Pressure, Switch, and Toggle
plate behavior, debounce, and coin latching define switch activation.
Do not add a second sensor, delay, or coin counter for lamps.

| Lamp | No EMP, no active target | No EMP, active target | During EMP |
| --- | --- | --- | --- |
| Always on | On | On | Off |
| Switched | Off | On | Off |
| Always-on exit indicator (no emitted light) | Green | Green | Green |
| Switched exit indicator (no emitted light) | Off | Green | Follows stored switch state; Pressure inputs turn off |

Only Switched lamps may appear as switch targets. Switched exits also accept targets.
A plate can operate a gate, exit, and lamps together; turning lamps off cannot deactivate
the gate except through the plate's existing shared state.

Coin pickup continues during an outage. A new threshold waits for restored power
before latching and lighting its lamps. A previously latched threshold remains
latched while its lamps are temporarily dark and relights them on restoration.
Pressure-controlled lamps follow the plate's current powered state after the
outage, not a remembered pre-outage load.

Evaluate desired lamp power from the finalized simulation state, including
pickups collected in that step. The first rendered frame after EMP collection
must begin switching off; the expiry step must permit restoration. Never leave
the render one simulation step behind trigger or power changes.

Use one bounded **200 ms linear fade** between current and target lamp intensity
for power changes, including EMP. A new change starts from the current intensity;
it does not jump to an endpoint first. Lens and environmental emission use the
same fade. The fade has no effect on collision, mechanism activation, or the
five-second outage duration. Another EMP extends the outage without a relight.

Use an unpaused visual clock for fades, independent of displayed race time.
Stopwatches, time bonuses, penalties, and fast watches do not alter fade speed or
shadow movement. Pausing/tab suspension freezes fades, lamp motion, and the
existing world animations. Resume does not catch up a large wall-clock interval.
Sources remain visible before the run starts; initialize the correct power state
without a bright loading frame. A spawn-overlapping EMP can darken lamps before
movement starts while retaining its full existing outage duration.

Each wall spotlight also has an optional **Flicker** checkbox, off by default.
It simulates a malfunctioning lamp with brief, irregular dimming and dropouts
between longer steady stretches. The pattern is deterministic from the lamp's
stable ID and visual time, so separate lamps stutter independently, frame rate
does not change their pattern, and restarting repeats it. Flicker modulates the
power fade without changing its stored state: it cannot relight a switched-off
lamp or bypass EMP. Lens, source haze, airborne beam, and receiver illumination
use the same resulting output. Ambient stays unchanged.

Flicker freezes when paused or suspended and ignores race-clock effects. The
studio animates powered flickering lamps while lighting preview is enabled;
**Hold to preview** also previews a switched lamp's flicker. Thumbnails stay at the
initial, steady part of the pattern. This option adds no switch sensor, physics
rule, per-light timing controls, or authored animation data.

The activated goal's existing lens stays green and readable, including on a
flipped goal and during EMP. It emits **no environmental light**, creates no
halo, and adds no source to the light list. Its active appearance responds
immediately to goal state. Nearby walls, floor, and objects retain their existing
lighting when the indicator turns on.

The exit has no built-in plate. It defaults to Always on; in Switched mode any
active connected plate or coin switch opens it. Entering the doorway completes
the level and locks scoring. The lighting feature changes none of those events. An author must
provide a readable approach to the goal and doorway; the indicator does not
illuminate that route.

## 7. Wall lights

All spotlights are fixed to the back wall at their authored world coordinates.
They cannot attach to gates, elevators, moving platforms, players, or other
objects. Mechanism motion, resizing, flipping, duplication, and deletion do not
move or delete lights. Switch connections remain independent: a pressure plate
or coin switch can power both a wall lamp and a mechanism.

Older version-2 files may contain a retired `mount` field. Ignore and remove it
on load, preserving the lamp's saved world coordinates, ID, name, direction,
spread, and power connections. Do not require the old host to exist, move the
lamp to a guessed position, or persist the retired field when saving again.

Duplicating a lamp gives it a new ID without inheriting incoming switch
connections. Whole-level templates remap lamp, mechanism, and switch target IDs
together while preserving the wall positions.

## 8. Builder and collection experience

Use **Night mode** in the Inspector’s **Level** tab with the fixed ambient-0 appearance.
There are no ambient number or slider controls. Add a single **Light**
tool under Back wall. Every light is a spotlight; there is no shape picker.
Default placement is direction 90 (down), spread 70, intensity 100, Always on,
at a fixed wall position.

The inspector exposes these controls in this order:

1. Existing object name and position controls.
2. Direction and spread.
3. Power.
4. Flicker.
5. **Switched by** when Power is Switched, listing every pressure plate and coin
   switch with its current connection checked. Gates, elevators, and moving
   platforms use the same section. This edits the same target IDs as the switch’s
   **Activates** section; changes from either side remain synchronized.

Use the existing typography, field sizes, button treatment, spacing, and Help
dialog. No permanent explanation panel, new badge vocabulary, or live notices
that shift the layout. Validation uses the existing error presentation.

Selected spotlights show aim and spread handles. There is no range handle.
Numeric entry allows precision. Direction is in
degrees and supports keyboard adjustment. Click selects the fixture, not its
entire illuminated region, so a large light does not steal clicks from objects.
Unselected lights do not draw circles, cones, bounds, or connection spaghetti.
Pointer and Node keep their existing selection behavior.

Add one obvious **Lighting preview** toggle beside the view controls. Default it
on. Turning it off shows a fully lit editing view without altering ambient,
lamp definitions, dirty state, or saved data. Guides and selection remain readable
in either mode. Save and Test always starts with the authored lighting and the
player's visibility preference, not the editor override.

Preview represents the fresh run's initial power and object state; it does not
silently press every plate or latch every coin switch. When needed, the selected
lamp's inspector offers a momentary **Preview on** control that affects only the
editor and makes no undo/save change. Release, focus loss, deselection, closing
the editor, or starting a test clears it. Actual switch, EMP, and moving-shadow behavior is
verified in playtest with normal controls.

Keep the existing coordinate contract: editor origin is bottom-left, while JSON
Y increases downwards. Growing level height shifts lamp world Y with every other
authored object, adding space at the top. Wall lamps shift exactly once.
Shrinking checks fixture bounds; illumination always stops at the new room
boundary. Changing level dimensions
invalidates affected lighting caches. Moving/flipping the goal updates its artwork
only; it is not a light source.

Level picker, Library, templates, and recycle-bin cards share the same thumbnail
renderer. Show authored initial lighting, with fixed simulation state and no
preview override or animated flicker. Use the same fixed night brightness so collection cards stay consistent. Dark maps may have
dark thumbnails; authors should compose the start view deliberately. Do not
secretly brighten thumbnails to promise visibility the level does not provide.

## 9. Proposed file format and compatibility

Lighting changes navigation enough that an older client must not silently discard
it. The current version-1 parser reconstructs known fields and would ignore a
new optional `lighting` property. Therefore lighting-enabled files use **level
version 2**. This does not change the collection manifest's version or ordering.

- Continue reading and saving existing version-1 files without adding lighting
  fields or rewriting collections. They remain daytime with no lamps.
- Version 2 keeps existing geometry/coordinate fields and adds required `lighting`
  with required `ambient` and `lights`, plus boolean `nightMode` in new saves.
  Older experimental version-2 files without the flag infer Night mode from
  `ambient < 100` before normalizing ambient to 0 in memory and on subsequent saves; loading does not rewrite the file. Invalid flag types are rejected. Other existing mechanics retain their
  semantics. Version 2 supports both puzzle levels and legacy-style playgrounds.
- Saving the first nondefault lighting edit upgrades that level to version 2.
  Preview overrides do not upgrade it. Keep version 2 on subsequent saves even
  if the author removes all lamps and disables Night mode.
- Reject lighting fields in version-1 files in the new loader, with a useful
  version message. Reject unsupported future versions before editing/saving.
  Old clients already reject version 2 rather than stripping its lighting.
- Sharing, folder reloads, templates, dev built-in editing, production assets,
  recycle/restore, and level validation tools all preserve the new data. Records
  retain their existing level identity behavior; no unrelated record migration.

The following is a **fragment**, to merge into a complete proposed version-2
level. Both lamps stay at their authored wall positions:

```json
{
  "version": 2,
  "lighting": {
    "nightMode": true,
    "ambient": 35,
    "lights": [
      {
        "id": "entrance-lamp",
        "name": "Entrance",
        "x": 180,
        "y": 700,
        "direction": 90,
        "spread": 120,
        "power": "always"
      },
      {
        "id": "shaft-lamp",
        "name": "Shaft",
        "x": 680,
        "y": 500,
        "direction": 90,
        "spread": 70,
        "power": "switched"
      }
    ]
  }
}
```

If the level contains a mechanism called `service-lift`, a pressure plate or
coin switch can include its ID and a lamp ID in
`targets: ["service-lift", "shaft-lamp"]`. The light and mechanism then share
activation without sharing identity. A playground without puzzle mechanisms or
switches can use Always on wall lamps. Unconnected switched sources are valid
and remain off during play.

| Field | Contract |
| --- | --- |
| `nightMode` | Boolean. New saves include it; older files infer it from `ambient < 100`. |
| `ambient` | Legacy finite integer 0–100, normalized to 0. Every night uses 35% baseline brightness. |
| `lights` | Array, limited to 20 authored wall spotlights. The goal indicator is not a source and has no entry. |
| `id` | Nonempty stable string, at most 100 characters; unique across lights and mechanisms. Editor generates fresh IDs. |
| `name` | Optional, using existing object-name rules. Never HTML. |
| `x`, `y` | Finite world coordinates for the emission center in the authored start state; fixture inside playable room. |
| `intensity` | Optional legacy field. Valid integers 1–100 normalize to 100; omission defaults to 100. No authoring control. Off is a power state. |
| `power` | Exactly `always` or `switched`. |
| `flicker` | Optional boolean, off when omitted. True enables the shared malfunction pattern. False normalizes to omission when loaded or edited. |
| `direction` | Required; finite −180 to 180 degrees, zero right, positive clockwise in both editor label and saved file. Thus 90 points down. |
| `spread` | Required; finite 20–160 degrees for the whole cone, default 70. |
| `mount` | Retired legacy field; discarded on load. The lamp stays at its saved world coordinates. Never written by the editor. |

Required light fields are explicit in saved files. Do not infer missing fields
from arbitrary values on import. New-object defaults belong to the editor.

Extend existing switch `targets` to resolve mechanism IDs and Switched light IDs.
Legacy singular `target` remains readable. Version 2 permits up to 56 unique
targets (the existing 40-mechanism cap plus 16 lamps); version 1 keeps its existing
limit. Reject duplicate/colliding IDs and unresolved references for playable
files. Switch connections are optional: an unconnected Switched light and a switch
with an empty target list can be saved and played. Changing a light to Always on
removes its incoming switch connections in the same undo action. Removing a last
target leaves the switch disconnected without inventing a hidden target.

The first release has no saved caches, shader programs, expressions, URLs,
textures, arbitrary color strings, or user-provided animation data. Preserve
existing byte/count bounds and safe object reconstruction. Reject nonfinite
numbers, wrong types, invalid enum values, and invalid bounds before allocating
lighting surfaces. Malformed levels use the existing file error workflow.

## 10. Rendering and performance contract

The current game uses Canvas 2D. Preserve that renderer unless a measured
prototype demonstrates that the agreed contract cannot meet budget. Do not
rewrite the movement engine or introduce a general game engine for lighting.

Performance and movement feel take priority over visual polish. Optional surface
depth, dust, glows, and other decoration must not force sustained low frame rates
or compromise control response. Measure their complete rendering cost on authored
levels, including GPU presentation; low JavaScript draw time alone is insufficient.
Optimize, simplify, or remove an effect when it cannot meet that priority.

Airborne dust motes are intentionally omitted to preserve rendering headroom.

Conceptually, each frame consists of:

1. Read final world transforms, power states, and animation time.
2. Gather lights and occluders capable of affecting the viewport.
3. Construct the environmental illumination field with correct strongest-light
   combination and surface/shadow coverage.
4. Render the back wall, terrain, gates, elevators, and moving platforms at
   ambient only. Preserve the established layer order and apply direct light
   only to receiving objects. Keep all minimum-exposure treatments intact.
5. Render the player with the same light field as other receiving objects at its
   established place in that order, with existing exit opacity. Composite the faint airborne beam in dark rooms behind
   physical objects and readable wall art, preserving the stronger source glow.
   Draw UI and editor overlays outside world lighting.

This is a result contract, not a requirement to issue five independent full-world
draws. A single black overlay with holes is not sufficient unless it also handles
the nonadditive light rule, solid receivers, and readable parts correctly.

The current back-wall order must survive: door/displays/collectibles precede
terrain and actors. Separate emissive masks or additional passes must preserve
that occlusion. All artwork, lighting, and masks use the same camera transform,
zoom, render scale, and current object snapshot. No one-frame shadow trails.

### Bounded work

- Day and Night use the same GPU/Canvas illumination path and bounded caches.
  Canvas reserves six viewport-sized RGBA surfaces plus a cached static sunlight
  field in Day, then budgets stationary lamp fields from the remaining memory.
  Day skips airborne haze and the 65% display-floor pass, whose floor is below
  its ambient brightness; ambient-only surface masks share one correction.
  Full-bright studio preview bypasses lighting and releases its buffers.
- Bound buffers by the visible viewport and a capped resolution, never by a
  20,000-by-6,000-unit level or the enclosing half-spaces.
- Spatially query cone/viewport bounds and caster bounds before exact work.
  Include sources anywhere in the level that can illuminate the viewport, and
  offscreen blockers between those sources and the viewport. Do not use a
  distance cutoff. Project shadows beyond all visible receivers, then clip the
  final light field to the level rectangle.
- Cache static exposed contours and stationary-light/static-shadow work. Camera
  motion alone must not rebuild all geometry. Cache keys include level revision,
  lamp geometry, room dimensions, and the relevant render scale.
- Flickering stationary lamps cache their full-strength field and modulate its
  output during composition; brief dropouts retain the cache. Flicker must not
  rebuild stationary shadow geometry or add lighting buffers.
- Reuse resting mechanism shadows in the existing stationary fields. Invalidate
  on any silhouette or opacity change, including subpixel motion; cache decisions
  must never delay movement or quantize shadows. Explicit full-shadow experiments
  may also cache resting props and bots, while keeping player poses live. Reuse
  must not increase the buffer budget.
- Update moving occluders from the same finalized transforms used for drawing.
  A rotating ball does not invalidate its round silhouette, but a translating
  ball does. A rotating box does invalidate its silhouette.
- Do not scan every polygon for every ray at 120 physics updates per second.
  Lighting is render work, independent of the simulation's step frequency.
- Reuse scratch buffers and bound the number of full-resolution stationary-light
  caches by viewport size; cap complete lighting buffers at 64 MiB with eviction.
  Live regional lighting chooses rounded backing dimensions against the GPU's
  complete buffer estimate, including regional fields and vertex headroom.
  Budget fallback must permit GPU recovery after resizing and release inactive
  backend surfaces. Keep the same exposure, palette, haze and shadow sampling.
  The existing foreground-occlusion surface can supply the visible foreground
  as well, preserving painter order without another buffer. Omit readable-ambient
  correction only when the paint traversal finds no applicable ink; charging bays
  still require it. Retain reference composition options and pixel regressions.
  Avoid canvas readback in the frame loop.
- Night composition retains static terrain artwork in the existing haze
  surface, keyed by exact camera, size, materials, and geometry. Exposure masks
  replay those pixels instead of repeatedly rasterizing translucent relief.
  GPU source glow borrows the emission surface after its other passes finish;
  Canvas source glow occupies the lamp scratch surface after field construction. This
  adds no lighting surfaces, preserves memory limits, and refreshes immediately
  for camera or terrain edits.
- Static preparation must be chunked or done in a worker. Bound jobs, cancel
  outdated editor revisions, and discard stale results rather than overwriting
  a newer edit. Do not reveal a fully bright frame while preparation is pending.
  Initial loads retain the loading view until the first coherent frame is ready.
  Editor rebuilds retain the last coherent preview until its replacement is
  ready; any preparation status uses existing reserved space, not a new banner.

The safety limit is 20 authored wall spotlights. Also limit static candidate contour
edges to 4096 per light and 32768 summed across the authored lights. With unlimited reach, count the whole room's static contours unless they
can be conservatively excluded by direction. Diagnose excess complexity before
starting play; do not silently remove
lamps or shadows. This additional budget applies to local lights in both Day and
Night. Include maximum legal props,
bots, and mechanism counts in runtime stress testing, since they can move into
a light's influence after loading.

These are initial engineering budgets, not measured capability claims. The
prototype must establish a documented reference device/browser and test both
normal and CPU-throttled Chromium. Target **at most 2 ms p95 additional lighting
work at 1280×800** for the representative large level, including mask composition,
and retain the game's 60 fps target. Also measure 1920×1080 and device pixel
ratios 1 and 2, startup work, editor dragging, memory, and maximum legal overlap.
Report actual results; passing a unit test proves no frame-time claim.

In default full quality, keep the same lights, shadows, power, and exposure rules.
Never silently drop lamps, dynamic shadows, or add distance cutoffs based on device
type. **Performance mode**, enabled by default in development and production,
may remove player, loose
prop, and robot shadows after two consecutive one-second windows below 35 FPS.
It also caps render pixel ratio at 1 and render area at one million pixels,
trading some artwork sharpness for smoother motion while retaining native UI
resolution. The same fallback disables optional water-surface ripples and their
forces on floats, retaining normal swimming, buoyancy and water audio.
It retains all lights and their power/fades, beam effects, object
artwork, exposure rules, and terrain and moving-mechanism shadows. The reduction lasts for
that run to avoid oscillation; restarting, entering another level, or disabling
the setting restores full shadows and render resolution. Paused/hidden time does not count. The development
panel and monitor report the current state. This is a local preference, never authored
level data or a lower default for particular operating systems or architectures.
Production omits these controls and the monitor, honors a saved performance-mode
off preference, and uses adaptive GPU lighting with Canvas fallback. Every run
starts with full shadows and resolution; adaptation occurs only during sustained
low frame rates at night.
Thin terrain must
continue blocking light at every quality level. The feasibility prototype must
resolve this before authoring levels whose solution relies on those shadows.

## 11. Readability, accessibility, and level design

Place lights as part of a believable building: ceiling fixtures, wall lamps,
work lights, or lamps attached deliberately to machinery. Aim each spotlight at
the space that fixture would serve. Avoid floating sources whose only purpose is
to produce a convenient shadow.

Prefer **one dominant spotlight per playable area**, with two contributing when
their overlap has a clear purpose. This is an authoring guideline, not a global
two-light limit. A large level can have many lit areas; architecture, beam aim,
and occlusion should generally leave only one or two sources influencing the
space the player is currently using. Do not enforce this by silently disabling
other lights at runtime. Test busy three-or-more-source arrangements as stress
cases, not as the default visual composition.

Darkness should conceal information worth discovering, not make reliable input
feel broken. Before a required jump or rope release, the necessary landing or
catch must be readable in time to act. Near-black mandatory geometry cannot be
justified by a nearby illuminated coin. Hidden optional rewards are different from
an invisible mandatory obstacle.

Graffiti is not fluorescent. Put a lamp where a hint should be read, preferably
from a safe position before the decision. Illuminate ladder tops, rope exits,
plate loads, receiving platforms, and the connection between a switch and its
effect. A moving lamp can reveal a route periodically, but the player needs a
safe place to observe and a viable recovery after missing it.

Introduce lights before combining them with EMP. The first outage should happen
where the consequence is understandable and recoverable. Do not force an early
player to restart merely because every route marker disappeared. A later dark
machine room can be challenging once the relationship has been taught.

Night brightness is consistent across players, previews, and levels. The retired
Brighter dark levels preference is ignored.

UI stays at normal contrast. Controls have names, keyboard access, visible focus,
and controller behavior consistent with their existing peers. Do not rely on
color alone for lamp power or switch state. Power and EMP transitions retain their
bounded fade. Malfunction flicker is an explicit per-lamp option, with brief
faults separated by longer steady stretches rather than a continuous strobe.
Reduced-motion settings must not introduce a different gameplay-visible source
position or timing rule.

Test the silhouette, harmful red icons, clock digits, meter segments, and hints
at the smallest gameplay zoom and a dim display. Automated contrast samples and
screenshots support, but do not replace, human review in motion.

## 12. Required verification

### Automated behavior and geometry

- Legacy version-1 round trips without injecting lighting settings; daylight
  appears in play, the studio, and thumbnails. Full-bright preview preserves art.
- All legacy night ambient values map to brightness 0.35; daytime has 0.95 ambient
  and 1 in direct sunlight; constant intensity at near
  and far distances; cone limits; all four level boundaries; exact beam 0/1 endpoints; identical
  overlapping lamps; order independence; a second source illuminating a shadow.
- Daylight rays remain parallel; offscreen roofs block sunlight; the enclosing
  ceiling admits it. Moving mechanisms, slopes, overlaps, camera changes,
  mode changes, and resize do not leave stale daylight shadows.
- Concave terrain, a canted beam, thin walls, adjacent rectangles, overlapping
  terrain, real openings, boundary-mounted sources, and a lamp covered by a prop.
- Correctly lit caster faces; a box shadow on a ball; no bounding-box ball shadow;
  no shadow from triangulation seams, ropes, or ladders. Player shadows follow
  the animated silhouette in both facings, including crouches and jumps, and
  fade with the exiting figure. The player receives ambient, direct light, other
  objects' shadows, and EMP fades in both Canvas and GPU rendering.
- Actual gate/lift positions, blocked travel, rotated crates, moving bots,
  offscreen lamps/casters, camera scrolling, zoom, resize, and pixel-ratio changes.
- Clock normal/stopped/fast/finished states in darkness; all coin-meter states;
  all six pickups; active/inactive goal; calm/angry/EMP-disabled bot eyes. The
  activated green goal lens must not change surrounding illumination, including
  when flipped and during EMP.
- Readable items in cast shadows, and the same items hidden by foreground
  terrain/props/gates. Collection numbers and EMP rings retain their layer order.
- Switched OR logic, shared gate/lamp targets, pressure release during EMP,
  already-latched versus newly-reached coin thresholds, stacked EMPs, spawn EMP,
  time freeze/acceleration, pause/resume, restart, and exit completion.
- Near-white player material in direct light, readable 65% exposure in shadow,
  partial shadows, the mode toggle, repeated movement across light/shadow boundaries,
  crouching, and exit fade; no changes to physics/poses.
- Fixed wall-light positions through mechanism motion, resize, flip, duplication,
  and deletion; legacy mount migration; target cleanup and template ID mapping.
- Save/reopen, file version failures, malformed/oversized inputs, load cancellation,
  complexity limits, and old version-1 assets remaining playable unchanged.
- Editor Snap, handles, number edits, undo/redo, grow-at-top wall coordinates
  shifting once, preview overrides never saved, and Save and Test.
- One deterministic thumbnail appearance across picker/library/recycle bin;
  returning from playtest preserves the authored document and unsaved edits.
- Repeat existing physics tests and compare identical input runs with lighting
  disabled/enabled: positions, contacts, timers, coins, and completion must match.

### Visual and performance fixtures

Create dedicated test fixtures, not new built-in campaign levels by default:

1. **Lighting contact sheet:** every object and state, in daytime and fixed night lighting,
   in light, at a falloff boundary, in shadow, and covered by another object.
2. **Service corridor:** ambient 0, one or two architecturally placed spotlights
   influencing each playable area, a ladder access route, a jumping
   shortcut, one gate/lamp switch, and an ambient-readable wall hint. Demonstrate
   a fresh completion, an alternate route, and recovery.
3. **Moving shadows and outage:** fixed wall cone, a moving platform that casts a shadow,
   a crate that receives lighting, a coin switch, EMP, and the readable green exit indicator.
4. **Tower-scale stress fixture:** dense static terrain, offscreen sources,
   maximum legal lights and moving occluders, and scrolling at multiple zooms.

Review the contact sheet before polishing an atmospheric showcase. A beautiful
room does not excuse an unreadable red pickup or a clock that paints over a ball.
Then playtest real decisions: first discovery, repeated gold attempts, missed
jumps, and an EMP at an inconvenient moment. Apply the level-design checklist.

## 13. Implementation sequence and review gates

This document authorizes no implementation by itself. When implementation is
requested, keep the steps small and reviewable:

1. **Feasibility/art prototype:** one room, night toggle, two overlapping
   sources, one concave caster, a moving box, the object contact sheet, and the
   performance measurements. Resolve solid-face shadows and player inks here.
2. **Core rendering:** stable light field, static/dynamic occlusion, layering,
   readable elements, legacy parity, and bounded resource use.
3. **Level data and editor:** version 2, validation, placement/handles, undo,
   persistence, thumbnails, and full-bright editing override.
4. **World integration:** switched wall lamps, EMP, readable goal indicator, deterministic
   initialization and time behavior, and their regression tests.
5. **Playable demonstration:** the service corridor and outage fixture, visual
   review, accessibility check, performance regression check, and full CI.

Do not darken existing built-in or local levels automatically. Retrofitting a
level is a separate authoring change, with its own route review and medal runs.

The first visual review must settle the player ink treatment, the shared 65%
display floor, harmful-red legibility, and the falloff proportions. The first
performance review must settle measured budgets and mask resolution. These are
explicit tuning questions; the power, occlusion, file-safety, layer-order, and
gameplay-preservation rules above are requirements, not optional polish.

## 14. Existing integration points

These links describe where implementation must connect; none is changed by this
specification:

- [Level types, parsing, and playability validation](../src/games/jumping/level.ts)
  and [file size/count limits](../src/games/jumping/levelLimits.ts).
- [Backdrop and terrain rendering](../src/games/jumping/render.ts) and
  [puzzle world order, clocks, mechanisms, and goal](../src/games/jumping/challengeRender.ts).
- [Player silhouette](../src/games/jumping/athlete.ts),
  [collectibles and their effects](../src/games/jumping/pickups.ts), and
  [coin displays](../src/games/jumping/coins.ts).
- [Power, triggers, EMP, and simulation order](../src/games/jumping/challenge.ts),
  [mechanism geometry](../src/games/jumping/mechanisms.ts), and
  [bot shapes and existing sight rules](../src/games/jumping/robotPhysics.ts).
- [Editor objects, coordinates, and operations](../src/games/jumping/editor.ts)
  and [runtime asset loading](../src/games/jumping/levelAssets.ts).
