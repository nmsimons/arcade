# Game resolution and pixels

**Draw shaded game worlds on a whole device-pixel grid.**
Keep the camera’s field of view, input coordinates, simulation and interface
independent of that choice. The same window should show the same play area
when a player changes displays or lowers graphics quality.

## Choose the treatment by what the player sees

| Surface | Treatment | Examples |
| --- | --- | --- |
| Shaded scenery, vehicles, characters and fixtures | Draw the world on the shared pixel grid. Enlarge it without smoothing. | L.A.B., Urban Fire, Bumper Ball, Chopper Valley |
| Vector displays and line art | Keep antialiased curves, narrow strokes and glow continuous. | Hard Vacuum, Final Approach, No Exit, Sling Load, Hello World |
| Scalable illustrations and interface elements | Keep SVG and DOM elements at browser resolution. | Dish Jam, menus, garage previews and editors |
| Scores, instruments, tactical maps and player prompts | Lay out in CSS pixels. Give text its own layer when reducing the scene would obscure it. | Urban Fire’s map and Bumper Ball’s scoreboard |
| Signs attached to scenery | Keep their geometry in world units. Use a separate layer for fine lettering that must stay readable. | L.A.B.’s wall displays |

The renderer alone does not determine the style. Hard Vacuum uses WebGL for
vector strokes. Bumper Ball draws a shaded arena with Canvas paths.

### Chopper Valley and L.A.B.

Both games default to [Auto](../src/games/artPixels.ts). A camera that pulls
back to fit a smaller window leaves fewer pixels for the same character.
Auto compensates by aiming for about 800 art pixels across or 400 high,
whichever dimension limits the view. These targets keep the standing
L.A.B. character about 34 art pixels tall in a wide room across a range of
landscape displays.

Use the smaller of `width / 800` and `height / 400` in CSS pixels. Clamp that
target to 1–2 CSS pixels per block, multiply by DPR, round to the nearest
whole device pixel (ties up) and keep at least two device pixels per block.
For a manual choice, skip this calculation. The normal and reduced graphics
budgets can require a larger step in either case. Both games follow viewport
and density changes even on pause. Camera motion, zoom and room changes
leave the target alone.

| Viewport in CSS pixels | DPR | Auto | World buffer before budget limits |
| --- | ---: | ---: | ---: |
| 1280 × 800 | 1 | 2× | 640 × 400 |
| 1180 × 820 | 2 | 3× | 787 × 547 |
| 1366 × 1024 | 2 | 3× | 911 × 683 |
| 1536 × 864 | 2 | 4× | 768 × 432 |
| 852 × 393 | 3 | 3× | 852 × 393 |

Other games using `worldSize` default to two device pixels per art pixel.

In L.A.B., choose **Settings → Pixel size** from the start or pause menu to
cycle Auto and 1×–4×. The browser remembers this choice, which the developer
panel also uses. Snap each android's projected origin to the art grid after
solving the pose. Move the whole figure together, keeping physics, contacts
and joint positions at full precision. In 3D, account for the figure's depth
and the same projection offsets as the solid geometry.

When the camera follows a body, include the camera's fractional travel before
rounding the body's screen position. Otherwise the camera and body can cross
pixel boundaries on different frames and the body will appear to step back.
Keep a crate's face, bevels and seams on one grid. During a push, translate
the finished layout and its solid together through fractional horizontal
positions so the edge coverage changes even during a very slow slide.
The grounded android pushing that moving crate shares its fractional
horizontal travel. Keep its vertical origin snapped and return to both
axes on the grid when the crate stops or contact ends.

Terminals, door placards and evaluation boards use [display-resolution lettering](../src/games/jumping/screenLayer.ts)
behind openings in the world. Use the wall transform for positioning and
world units for layout, including in the level studio.

### Chopper Valley

[Flight Auto](../src/games/chopperValley/resolution.ts) shows the resulting size.
Press **V** or choose **Pause → Settings → Pixel size** to cycle Auto and 1×–4×.
The game remembers the choice in this browser. Instruments keep their own scale.

Shadows have their own resolution. The landscape defaults to 4096 × 4096
with a 2048 × 2048 close-up map for actors. A lower texture or viewport limit,
or a failed 4K allocation, selects 2048 × 2048 and 1024 × 1024 instead.
The close-up map is optional. After two consecutive seconds below 35 fps,
use a single 2048 × 2048 landscape map for the rest of the flight. A restart
restores the highest supported quality. Keep the light anchored to the active
shadow grid when the resolution changes.

Desktop players can select a [graphics profile](chopper-valley-desktop.md) in
Pause → Settings. Quality uses the limits above. Balanced starts with the 2048
and 1024 maps and retains reflections. Handheld starts in the reduced mode,
with one 2048 map and no water reflection pass. All three retain the shared
world pixel grid, independent instrument scale and player pixel-size override.
The simulation stays at 60 Hz even when Handheld presents 40 frames per second.

The [landscape shadow atlas](../src/games/chopperValley/shadowAtlas.ts) uses
one quadrant each for radii of 16, 48, 144 and 432 metres. Keep these scales
fixed through zooms and climbs. Snap each centre to its own texel grid and
blend the overlapping edges. Check the skid shadow in a low hover and the
forest in a shallow banking turn at both map sizes.

## Implement a world canvas

1. Measure the visible viewport in CSS pixels. Pass its dimensions, the current
   device pixel ratio (DPR) and the reduced-quality flag to
   [`worldSize`](../src/games/artPixels.ts). Size the drawing buffer to the
   returned dimensions. Keep the CSS box at the full viewport size. Recheck DPR
   when moving between displays, including while paused. Assign canvas dimensions
   only when they change because resizing clears the frame.
2. Apply [`.game-world`](../src/index.css) to the world canvas. Use
   `imageSmoothingEnabled = false` when copying art to a larger 2D surface.
   Filtering light fields and antialiasing geometry within a frame are fine.
   For a separate HUD canvas with one sample per CSS pixel, use `.game-hud`
   to preserve sharp edges on 2×, 3× and 4× displays. Fractional display
   scales retain browser smoothing for text.
3. For an orthographic camera, use `snapCamera` on the final drawn center
   after easing, zoom and shake. Each axis uses its actual rounded buffer
   dimension divided by the CSS dimension, multiplied by the camera zoom.
   Project effects, markers and picking through that same view. Keep the
   tracked position and physics at full precision. A perspective camera
   has no single world-to-pixel scale, so keep its pose continuous.
4. Budget shadows, lighting and other expensive passes separately. The shared
   world budget is 8.4 million pixels. A renderer with a tighter limit can
   use `crispPixelRatio` and `forcedPixelRatio` to preserve whole device-pixel
   steps. Keep any developer overrides local to the game.

### Example at 1280 × 800 CSS pixels

| DPR | Normal world buffer | Reduced world buffer |
| --- | --- | --- |
| 1 | 640 × 400 | 640 × 400 |
| 1.5 | 960 × 600 | 960 × 600 |
| 2 | 1280 × 800 | 853 × 533 |
| 3 | 1920 × 1200 | 960 × 600 |

The reduced budget is one million pixels and at most one sample per CSS
pixel. Select the smallest whole device-pixel step that fits, then round
the buffer dimensions. At DPR 2 in this example, the step grows from two
to three. Smaller scenes can already fit. Urban Fire also halves each
shadow-map dimension in reduced mode.

For automatic quality, use the [shared frame-rate detector](../src/games/jumping/adaptiveLighting.ts).
Two consecutive one-second windows below 35 fps during focused play trigger
reduced quality for the run. Suspend sampling in menus, on focus loss and
during resize. Reset on a fresh run.

## Verify a change

- Check standard, fractional and high-DPI displays, odd viewport dimensions,
  paused resizing and a density change without a resize.
- Drive or pan slowly. Look for crawling road edges, blurred signs, drifting
  markers or a HUD that changes size. Check aim, map clicks and camera coverage.
- Exercise reduced quality, restart and WebGL restoration where supported.
  A stationary camera may differ from the tracked point by up to half an art
  pixel on each axis. Check gameplay against actual actor positions.
- Run [the browser checks](../tests/browser/gamePixels.spec.mjs) and the
  affected game's tests. Inspect a rendered frame as well as buffer sizes.
