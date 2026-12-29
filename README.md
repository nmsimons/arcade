# Bring a Controller (React + TypeScript + Vite)

A retro-style arcade with five featured games optimized for controllers. You can also play with a keyboard.

## Tech Stack

- React 19 + TypeScript
- Vite
- Tailwind CSS
- ESLint

## Optional accounts and cloud saves

Players can play anonymously or sign in with Google or a personal Microsoft
account. Optional Google Drive or OneDrive sync keeps game saves, personal bests
and L.A.B. completion available across devices. Account controls live in game
menus. Conflicts retain both versions. Files go directly to the player’s drive.
The production site uses a small Azure Functions API to renew access. Each
successful sync restarts the browser’s 90-day session. The local profile and saves
remain available if the provider needs fresh consent or the service is offline.

Level authoring is a localhost development tool. Player accounts have no level
library, file importer or custom-level folder picker. Legacy level data in old
backups is preserved for compatibility.

Sign-in buttons remain disabled until public OAuth client IDs are configured.
See [account and cloud storage setup](docs/account-cloud-saves.md) for provider
registrations, production configuration, security boundaries and live testing.

## Included Games

- **Hard Vacuum: The Last Shift** — a six-region exploration campaign with power circuits, ship upgrades, and the mobile tender Haven
- **Final Approach** — land gently on the pad (difficulty selectable)
- **No Exit** — arena shooter with force-field bounces
- **Urban Fire** — top-down combat with tanks + helicopters
- **Bumper Ball** — bumper-car soccer with quick games and double-elimination tournaments
- [**Chopper Valley**](docs/chopper-valley-design.md) — fly a rescue helicopter, drive and explore the valley on foot
- **Dish Jam** — load two dishwasher racks and get water to every dish
- **Sling Load** — helicopter sling-load delivery / survival
- **Hello World** — vector display “HELLO WORLD” screen
- **L.A.B. Experiments (Leaps and Bounds)** — a timed, nonlethal puzzle platformer with local JSON levels and a level builder

See [Game resolution and pixels](docs/game-resolution.md) for the suite’s rendering guidelines and vector exceptions.

## Controls

**Arcade menu**

L.A.B. Experiments is the featured game and initial selection, followed by Hard
Vacuum, Bumper Ball, Urban Fire and Chopper Valley.
Chopper Valley (`/chopper-valley`) is playable and marked **Work in progress**.
Dish Jam (`/dish-jam`) remains available by direct link.
Static WebP covers in `public/covers/` match the game paths.
The selector doesn't start a renderer, audio or a save session.
Piggy Banks Online links to the budgeting app in a separate tab.

Connect a controller and press any button. Use the stick or D-pad to choose a
game and A / × to play. On a keyboard, use the arrow keys, WASD or Tab /
Shift+Tab to choose, Home / End to jump to the first or last item, and Enter
or Space to play.

**Hard Vacuum**

The ship stays centered as the camera follows it. Flight view gently zooms in on
larger windows and out on smaller ones, using a 900×620 reference, a 0.58×
readability floor and a 2× ceiling. Above 1×, zoom grows at 40% of viewport growth
so larger displays also show more surroundings. World geometry and flight physics
stay fixed; HUD and menus do not scale with the camera. The same framing applies
in flight training.

- A/D or Left/Right arrows: rotate; W / Up: thrust; S / Down: nose thruster.
  O/K/L/; also work: O thrusts, K turns left, L fires the nose thruster, and ; turns right.
  Turning fires a tiny lateral jet near the nose and a fainter jet on the opposite
  rear corner, with a quiet hiss at one quarter of the main engine's audio gain.
  Steering responds quickly; on release, the jets stop and the ship coasts through
  a little rotation before settling (about 14 degrees from full turn speed).
- Space: fire the laser (hold to mine or cut)
- B: fire the red blaster after finding its module in the southeast of the Works main bay
  and towing it to Haven for installation.
  Installation is permanent, survives death, and includes three shots.
  Upgrade its magazine at Haven from three to eight shots; dock or recharge there
  to refill. Impacts pulverize asteroids of every color into dust and award credits,
  leaving no fragments. Rock barriers and blast doors can only be cleared with B.
- T: return to Haven and bank all carried credits after finding the teleporter module
  in the Broken Ring's Foundry and towing it to Haven for installation.
  Teleporting is free and unlimited. Grappled cargo stays
  where it was released. Haven recharges the arrived ship normally.
  Teleporting is unavailable during Haven's relocation or when already at Haven.
- F: fire tether / release and reel in. The opening lesson recovers the green
  impact-shield module in the rescue locker, through the passage west of Haven. New ships have no impact protection;
  tow it home and wait for Haven's shutters to seal to install two shield charges.
  Installation unlocks hull upgrades and persists through saves and death.
- Down / S: fire the nose thruster to brake forward motion or reverse. Its force
  is opposite the ship's heading, with a visible forward exhaust jet.
- E: dock at Haven, or call it to an energized empty service berth
- Brake inside Haven to recharge and bank carried credits automatically. Press E to dock and upgrade.
- Point the ship's nose at an object and press F to grapple it. Fly to tow;
  press F again to release. Flight training teaches the controls with floor
  markings and hands-on practice; the expedition has no automatic tutorial cards.
  Open **Flight training · Help** from the pause menu at any time. Your expedition
  stays frozen, and **Return to expedition** takes you back to its pause menu
  without losing your position, tether or progress, even if saving is unavailable.
  The training bay is a mining-pilot induction simulator with an automatic white-rock
  dispenser. It replenishes used stock through a visible chute, waits for a clear
  outlet, and limits the amount of loose debris. Red material is never placed or
  dispensed directly: it appears only inside fragments cut from white asteroids.
  The tether has a fixed 130-pixel reach and towing length.
  It never reels cargo into the ship;
  modules and salvage must be towed to Haven for recovery.
  Touching the ship never collects cargo. F releases the cable.
  Loose cells, modules, salvage and the core start with gentle drift. Power cells
  float on their own; their former dispenser markers and solid housings are gone.
  The laser also repels loose equipment modules, salvage and the ignition core,
  using the same contact time and push as blue asteroids. Contact glow shows the
  hit building up; laser hits do not collect, install or award credits for cargo.
  Installed cells, fixed fixtures and cargo secured by Haven remain anchored.
  Lasers, explosions, and collisions push loose blue objects. Blasters destroy blue
  asteroids, while shaped mission cells survive and are pushed. Guide a cell
  between a receiver's plates to connect it; nearby cells are not pulled in.
  Connected cells stay anchored. Modules, salvage, and the core still need the grapple for recovery.
  Ships, all asteroid types, cells, modules, salvage and the core collide and
  transfer momentum everywhere. Receiver plates, installed cells, doors, walls
  and Haven's hull are solid too. Log ports are flush with the floor and can be flown over.
  Haven's armor also blocks lasers, projectiles and blast damage, including while folding
  or moving. Shots can still pass through its open docking gaps.
  Cargo cannot be recalled remotely. Tow the ignition core through the irradiated
  commissioning tube from the Ignition Well back to the Breach, then east to the
  Ignition Cradle.
  Releasing the core powers the tube's door from the Heart side. Seat the core
  between the cradle's contacts to power the station’s escape bus. Victory also
  requires all twelve survival pods safely aboard Haven, the station’s lifeboat.
  Bring Haven back to the Breach, dock and choose Launch Haven. She folds and
  leaves through the same outer tunnel where a new expedition begins.
- M: survey map (pauses the simulation). Records nearby visible terrain as you
  explore; walls and sealed doors block scanning. Discovered terrain is saved.
  O switches between the local survey and the station overview. Z toggles 2× zoom;
  while zoomed, pan with WASD or dragging. Arrows select map buttons at any zoom.
  The map uses the available screen.
- G: log / flight recorder. Re-read recordings downloaded through tether connections.
  Available in flight, while paused, or docked at Haven.
- Recessed log ports have live data displays and blue cable sockets that
  stay active after reading. Aim and grapple with F to
  download their recordings; flying nearby does not read them. Seven short story
  recordings remain, alongside Haven's commissioning greeting. Each combines
  Orison's people and history with a clue to an item's location or purpose;
  mechanics emerge through the speakers' experiences and unfinished work. The
  opening contract hints at waking Haven, whose reply points to the shield. Each port stays
  fixed in the floor while the ship tethers to it, and the connection pulses with data.
  Their faint, broken panel seams mark passable floor in both the station and training bay.
  Only the nearest reachable reader shows a brief button/action hint. F disconnects; downloaded
  records remain in the flight recorder, and reconnecting replays them.
- The laser needs 400 ms of uninterrupted contact on one asteroid before impact.
  The asteroid itself brightens during contact and its glow fades if interrupted.
  Losing the target or releasing SPACE resets contact. Buy staged Laser focus upgrades
  at Haven: 300, 250, 200, 150, then 100 ms. Boost has been removed.
- P / Escape: pause

Hard Vacuum also supports standard-layout game controllers (Xbox names below;
PlayStation equivalents are shown in Controls). Connect by USB or Bluetooth,
then press a button while the game is focused.

- Left stick left/right: rotate only; up/down does not thrust or reverse.
  Turning is proportional, with a small dead zone to prevent drift.
- RT: proportional thrust; LT: proportional nose thrust to brake or reverse.
- LB / RB: strafe left / right relative to the ship, without turning.
  Side thrusters provide half the acceleration of the main engine.
- X: grapple / release; A: hold laser; B: blaster, one shot per press.
- Y: dock at Haven, call it from an available berth, or teleport when neither
  nearby action applies (after installing the teleporter).
- Right-stick click: log; View/Back: map; Menu/Start: pause.
- Menus: stick or D-pad navigates, A confirms, B goes back; these menu actions
  never fire the laser or blaster. Right stick scrolls long dialogs.
- Map: D-pad selects buttons and A activates the highlighted button. X is a
  zoom shortcut, Y switches overview/local, left stick pans while zoomed,
  and B or View closes. Menu closes the map and pauses flight.

Disconnecting the active controller pauses flight. Center the stick and release
held buttons after connecting, resuming or closing a menu before using them again.
Keyboard controls remain available, including for controllers without a standard
browser mapping. If controller-only launch is silent, click the game or press a
keyboard key once to enable audio.

All menus support Arrow keys or Tab / Shift+Tab to move focus, Enter or Space
to activate, and Escape to go back. Home / End jump to the first / last action.
Focused dialog buttons use a restrained green tint, crisp border and small leading
marker for mouse, keyboard and controller alike, without recolouring descriptions
or prices. Disabled or hidden choices are skipped; selected actions scroll into
view. Arrows follow grid columns while Tab follows reading order. Focus stays
inside the active dialog, and closing a sub-dialog restores the previous selection.
Destructive confirmations always open on Cancel. Page Up / Page Down scroll long
dialogs and recorder text; the controller's right stick does the same. On-screen
hints show controller bindings while a supported pad is connected, and keyboard
bindings otherwise. This switches live in menus, buttons, the HUD, map, Controls
guide and tutorial copy without changing focus or disabling keyboard input.
Unsupported controllers keep keyboard hints. Prompt labels use the selected
controller layout, so future presets share the same hint system.
On the map, arrows always navigate buttons, even when zoomed; WASD or dragging
pans the zoomed survey. Held keys must be released after changing screens, just
like held controller buttons. Shortcuts cannot act through a nested dialog.
The arcade selector and loading/error screens share the same navigation and style.
Menu presentation lives in `src/menu.css`; `KeyboardDialog` owns focus and keyboard
behavior, with `dialogNavigation.ts` shared by keyboard and controller navigation.

Controller layouts live in `src/games/hardVacuum/controllerLayouts.ts`. The single
shipped preset, Trigger flight, defines button assignments and stick axes; both
the input reader and displayed bindings consume that definition. Future presets
can be passed to `createControllerReader(layout)` without changing flight or menu
code. There is no preset-selection UI or change to saved expeditions yet.

The flight HUD groups location and credits on the left. A compact ship panel
aligns shield, radiation and blaster meters, with equipment controls and warnings
in the same panel. On narrow screens the meters sit side by side. Map, log and
pause remain keyboard-accessible. Dock is stenciled in Haven's center after its
commissioning socket retracts; the stencil also accepts mouse/touch input.
Actions underline their shortcut letter when it appears in the label; other keys
are shown beside the action. Map, Log, Pause, Teleport and Blaster use
M, G, P, T and B respectively.
Floating control hints, automatic status toasts and objective walkthroughs are removed;
open Controls from the menu or pause screen for key bindings. Large entrance signs and
sparse industrial stencils remain, with floor bindings for docking and calling
Haven, not logs or tether links; the main map has no floor lessons. Tethered logs and Haven share one
information-card treatment. Small room-name labels appear only on the map and HUD,
not on the floor, and every log has the same recorder model. Training
keeps its full instructions. Retired walkthrough downloads remain valid in saves,
but are hidden from the journal and excluded from the recording count.
The scanline overlay has been removed from the game.
Hull, beam capacitor, laser focus and blaster magazine each have five upgrade stages.
Each stage costs 750, 1,500, 3,000, 6,000, then 10,000 credits. Each track occupies
one shop row that advances after purchase and shows its next effect and cost.
The recovered radiation shield has a fixed 100-point reserve: eight seconds at
peak exposure, with no capacity upgrades. It recharges automatically in one second
outside radiation; Haven also restores it during servicing. The HUD shows its
remaining percentage. Removed capacity upgrades refund their original cumulative
purchase costs once on migration; existing charge is capped at 100, never refilled.
The tether uses its standard reach throughout the expedition, with no upgrade.
Older saves remove the Longline winch and refund its 750-credit price once.
Blaster magazine upgrades unlock after recovering and installing the blaster.
Each adds one shot (3 → 4 → 5 → 6 → 7 → 8) and fills the new magazine;
damage and firing speed are unchanged. Haven servicing and respawn refill the
purchased capacity; saving preserves both the upgrade and remaining ammunition.
The dock shop only improves existing systems; new equipment must be found and
recovered. Impact shielding, radiation shielding, the blaster and the teleporter use the same
physical tow-and-install handoff at Haven, at no credit cost. The blaster becomes
reachable upon entering the Works, outside its sealed tool crib; tow it back to
Freight Haven before breaching the crib. The teleporter rewards reaching the Foundry
in the next region, the Broken Ring: blast into Wreckwater, tow in the entrance cell,
and contend with the powered maintenance tug. The relay receiver is inside the Foundry;
restoring it opens the far exit and Archive shortcut, exposes the Archive survivor,
and enables Haven's nearby berth for both recoveries. Each door earns a distinct benefit.
Older saves relocate unclaimed Works or hub teleporters once, preserving installed
or towed modules, rescued survivors and earned power.
Older saves relocate an unclaimed Freight blaster once, preserving installed or towed modules.
The impact shield's first installation plays the normal one-second recharge rings,
hum and finishing flash, including while docked. This feedback never grants an
extra refill or replays when loading an already-installed shield.
Remote recharge and its R binding have been removed. Hull shields and blaster ammo
require Haven servicing after installation. Older saves retain their existing
impact shield and hull upgrades without refilling charges or spawning a duplicate
module; start a new expedition to see the opening lesson. Old unused
recharge packs refund 500 credits each once; an in-progress recharge is canceled
without repair or refund. Legacy teleport charges still refund 750 credits once.

The checkpoint shop skips unavailable upgrades and keeps focus on an available
action after a purchase. Escape closes the survey map and returns to flight.

During local development (`npm run dev`), press backtick / tilde to open the
developer panel. Jump to any of the six campaign regions or add 100,000 banked
credits per press. Jumps complete earlier prerequisites, supply impact shielding
from Freight onward, radiation shielding from the Works onward, and the blaster
from the Broken Ring onward, then recharge the ship. A Works jump still requires
recovering its blaster. Existing upgrades, credits, completed puzzles and cargo are preserved;
Haven stays at the latest powered berth. These changes use the normal save.
Show whole map immediately opens the station overview with all terrain, labels
and berths revealed. It works from flight, pause, the outfitter and the main menu;
M or Escape closes the map and returns to the previous screen. M reopens it and O
switches views. Reveal lasts for the session and does not change exploration progress.
The panel pauses simulation and supports arrows, Tab, Enter and Space; tilde or
Escape closes it. The panel is unavailable in production builds.

The campaign’s 26 chambers use asymmetric outlines joined by bent passages;
their continuous contours define rendering, collision, laser paths and the map.
Faint circuit traces connect every receiver to its powered doors, berths and
equipment through the station passages using horizontal, vertical and 45-degree
runs. They turn green with traveling current
when powered; loose cells and blast barriers have no wiring. Scattered background marks, decorative wall facets and structural
sketches have been removed; environmental details communicate working systems
or meaningful damage.
Packed rubble and torn blast-door seams replace red X markers. The scattered
destructible formations have been removed; barriers still seal passages. Volatile
asteroids have red mineral fissures while idle. Once armed, the whole asteroid
pulses bright red with an intensifying glow before detonation. The map shows
surveyed terrain rather than a room graph.

The introductory Breach receiver still opens the first nearby transit door.
In Freight, the gallery receiver instead opens the far end of the radioactive
Stores-to-Dispatch tunnel and powers Haven's berth. Recover and install radiation
shielding first, then cross the long route. The receiver inside Dispatch opens
the direct lift shortcut back to Freight and the exit toward the Works. Existing
saves keep previously opened doors; new expeditions enforce the full route.

Explore the Breach, Freight Galleries, the Works, the Broken Ring, Refuge Approach,
and the Heart. The original seven rooms form the fourth region. The new regions
add reserve-cell circuits, powered return passages, optional recordings and cargo,
and a final ignition-core recovery. Mine with the laser and tow asteroid fragments
to Haven for credits, or clear a path with the blaster. In the Broken Ring,
power cells are interchangeable: tow one from Haven to the Wreckwater
receiver to open the Foundry. Bring another from the Foundry to the Haven relay
to power the Archive, Reactor and shortcut doors. The cell in Ember Lung powers
the engine receiver, restoring containment around the reactor and fuel unit and
opening the western return door. This exposed towing run requires radiation shielding
and prompt traversal; containment creates a permanent safe route afterward.
Doors slide open over 1.2 seconds, and collision follows the
moving panels. Connected cells stay installed; there are no inventory keys. Passage
rubble and blast doors require the blaster; lasers and asteroid
explosions do not open them. Ore comes from asteroids, with no ore hoppers.
Destroying a small regular or red asteroid awards 10 carried credits; blue
asteroids pay 100. Larger rocks add a size bonus before the blue multiplier.
Laser, blaster and explosion kills all pay when an asteroid is destroyed.
Destruction inside Haven pays exactly 10× the field reward directly into the
bank, including kills from ship weapons. Base guns process blue asteroids too;
mission power cells remain intact and never pay credits. Docking is not required.

Restoring power opens armored robot garages and wakes the station's machinery.
Their walls and animated doors physically protect dormant bots; each unit leaves
its garage before patrolling.
Bot models share the pilot ship's restrained bevels and clean outlines: a compact
fork-jawed tug and a broad arrowhead security craft, each with one sensor and an
unbroken main hull. Thrusters are inset into the shell rather than separate pods.
Maintenance tugs pursue at 185 units/second and
alternate between grappling the ship, hauling asteroids into its projected path,
and stealing towed cargo. Their jaws signal a launch before a physical hook flies;
dodging, cover, distance or a heavy hit breaks the attack. Ship tows last at
most three seconds, and Haven's repair area is safe. Away from the pilot, tugs
continue sorting loose cargo. The Works, Reactor and Heart have security units that charge a visible
targeting beam before firing three-round bursts. Walls, debris and Haven's hull
block their shots. Security units back away when crowded. Laser damage never stuns
either enemy type or interrupts their attacks, movement or maintenance grapples.
Blaster and other physical impacts still stagger them and break tug cables;
destroying a tug also releases its cable. Both types collide, can be grappled, and take damage from focused
laser fire, blasters, explosions and hard impacts. Both types take four blaster hits
or fifty asteroid-length laser contacts. Laser focus stages require 20, 15, 12.5,
10, 7.5 and 5 seconds of effective on-target contact respectively (stock through
maximum focus); capacitor recharge pauses and incomplete contacts add time.
This armor resistance only reduces laser damage to bots, not mining speed or
blaster damage. Armor progressively darkens and develops
up to four breaches as health falls. Sensors increasingly flicker, and each hit
vents sparks; ongoing spark showers grow more frequent, numerous and energetic
as damage mounts. A stock three-shot blaster needs mixed weapons or a reload
against a full-health bot; magazine upgrades provide up to eight shots. Destroyed units stay
down through docking and save reloads; all enemies return at full health when the
pilot respawns, with powered bots leaving their garages and unpowered bots dormant.
Recovery first requires activating Haven: aim at her blue center socket and
connect the tether. Before that, death starts the entire expedition again in the
Access Tunnel. After activation, Haven reconstructs the pilot over a long interval;
station maintenance rebuilds bots and debris drifts back while the pilot is gone.
Banked credits, rescued passengers, equipment and restored circuits remain safe.
Stay tethered to hear Haven's first message, just like a log terminal. Disconnect
when ready: the center socket retracts permanently, and the message stays in the log.
Debris density, speed and the share of blue asteroids rise in deeper regions;
Refuge deliberately provides a quieter interval. Red asteroids never spawn loose:
they only emerge when white asteroids break apart. Mining deeper white asteroids exposes
more volatile red fragments: each small fragment has a 0/10/20/28/5/42% red chance
across Breach, Freight, Works, Ring, Refuge and Heart respectively. Blue chances are
0/6/10/15/12/20%. Rocks and their fragments retain their origin's mineral odds when
towed elsewhere. The opening Breach has no red or blue asteroids.
Oxygen reserves, evacuation records and shared power buses connect
the encounters to the station's abandoned evacuation.

Tow the violet module from Freight Stores back to Haven to install a separate
radiation shield bar. A breached reactor and damaged fuel unit emit violet,
radial fields that weaken with distance and are blocked by solid cavern walls.
Their visible footprints match the actual exposure. At peak exposure the
100-point reserve drains at 12.5 points per second. Whenever exposure is zero,
including behind radiation-blocking cover, it refills gradually at one full reserve
per second. No docking or braking is needed. Any radiation stops
the refill immediately; pausing also pauses recharge. Hull shields and blaster ammo
still require Haven. Violet
arcs pulse around the ship and Geiger clicks sound while exposed, growing more
urgent near a source or with a low reserve. The HUD shows the current drain rate
and warns when protection fails. Long transfer tunnels after the first Breach-to-Freight
crossing contain fractured isotope conduits. Their weaker overlapping fields create
traversal pressure while keeping the central route clear for towing and Haven.
The first departure stays radiation-free; the module is reachable before the first
required irradiated crossing. In Medical Transfer, restoring approach power opens the lower
service tube while the ward isolation door stays shut. Tow the Triage reserve
through the irradiated bypass to the receiver inside the Suspension Ward; powering
it opens the short, safe return to Haven and releases eight survival pods.
The ward has twelve numbered cradles, with four empty: those pods are loose in
Cargo hold 6, the Works, the Ring archive and Refuge Approach. The first survivor
encounter is in Freight, after the opening equipment recovery. Tow each pod to Haven.
When her recovery shutters seal, its occupant is rescued and 1,000 credits are
banked exactly once. Pods cannot be destroyed; lasers repel released pods like
other durable cargo. Two lights on each of Haven’s six hull sections show the
twelve rescues and remain attached as she folds. Rescued survivors stay aboard
through travel, reload and ship loss. There is no survivor counter in the HUD,
outfitter, objectives or rescue messages; Haven’s physical lights are the manifest.
Surveyed pods appear on the map. Restore the ignition core **and** recover all
twelve pods, in either order, then bring Haven to the Breach anchorage. Dock and
choose Launch Haven to fly out through the Access Tunnel. Its outer door remains
sealed until that authorized departure. The last rescue alone
never launches her, and departure is unavailable while anyone is missing or cargo
is still being secured. Older completed saves retain their restored power and
earnings but reopen the missing rescue/departure step without inventing rewards.
Previously opened doors remain open in saves.
The original shield only absorbs physical
impacts. Without radiation protection, two seconds at peak exposure destroys
the ship; leaving the field lets that exposure recover.

Haven is the only checkpoint and permanent service location. Its docking ring
folds for transit along physical service routes. Restoring power and discovering
a berth makes it available; the route must also be physically clear. In the
outfitter’s Service berths panel, relocate while riding aboard, or press E at an
empty energized berth to call the tender. Earlier berths remain accessible.
There is no fuel or relocation fee. Empty berths cannot repair, bank or recover
cargo; those services and the teleporter destination follow the one vessel.
Services pause during travel, and transit progress survives saving. A recovery
after a crash waits for Haven at its destination. Six rigid hull leaves hinge
inward over 2.4 seconds and unfold on arrival; the tender accelerates, turns,
and brakes along its route. These same leaves collide with asteroids, cells,
loose cargo and the free-flying ship, including during folding and deployment.
Impacts transfer momentum and produce a hull flash and low thud. Riding aboard
keeps debris, cargo and red asteroid fuses active. Impacts cannot collect cargo
or grant the refinery bonus while Haven is moving.

Carried credits bank
automatically under the same conditions as shield and blaster recharge: slow down
inside the base for one second. Press **E** to dock and buy ship upgrades. Crashing loses **all carried credits**; banked credits, upgrades, explored
sectors, and opened routes survive. Progress saves locally in the browser;
continuing restores your location, both shields, radiation exposure, remaining blaster shots, and moved cargo. Crashes return you to
Haven. Prototype saves join the campaign at the Broken Ring with their money,
equipment and explored terrain preserved; choose a new expedition to experience
the opening. Existing saves retain progress: recovered access keys become a powered
Haven relay, thermal
shielding becomes radiation shielding, and the retired drive becomes Laser focus I. A new expedition can be started
from the game menu. The campaign targets 60–90 minutes for a new player; this is
a pacing target pending fresh-player testing, not a measured completion time.
The region plan and narrative are documented in [the campaign notes](docs/hard-vacuum-campaign.md). Touch controls are available on smaller screens.

**Final Approach**

- Arrows / WASD: rotate + thrust
- P: pause
- Menu: Left/Right changes difficulty

**No Exit**

- Arrows / WASD: rotate + thrust
- Space: fire (max 3 shots)
- P: pause

**Urban Fire**

- Choose **The Crossing** and open **Town guide** to explore the town.
  During play, press M, click to pin a location, then press T to inspect it.
- Follow the gold chevrons to your objective. Blue markers track the two
  hospital buses. Once you reach them, enemies can target them anywhere
  on the map. Protect at least one all the way to Meridian Ferry.
- Arrows / WASD: steer, accelerate, and reverse the jeep
- Space fires. Jeep rounds travel 38 m from the muzzle, even with the high velocity upgrade. P pauses or resumes. Esc pauses The Crossing and exits Arcade during play.
- Controller: left stick turns, RT / R2 drives forward, LT / L2 reverses,
  A / × fires, and Menu / Options pauses. Release held controls after deploying
  or resuming. Losing focus or disconnecting pauses combat.
- Arcade has a 1,600 × 1,100 battlefield with a centered camera, proportional zoom on
  larger displays, and a tactical map. Resizing never moves buildings or units.
- Tanks establish firing lanes, coordinate attack positions, route around cover,
  and lead moving targets. Helicopters make passes at standoff range.

See [the battlefield and enemy behavior notes](docs/urban-fire.md) for details and validation scenarios.

**Dish Jam**

Nine dishwasher puzzles at `/dish-jam`, from a mug and pan to a seven-piece
load on two 4×4 racks. Water reaches the matching slot above an empty space,
a pan handle or the grill plate's center vent. A cross marks a dry well.
Every dish must fit and every well must get water. As you move a dish, green
checks show where it fits. An amber crossed-out drop marks a blocked water
path on both racks. You can still place the dish there. A red × marks an
overlap or overhang that prevents placement.

- Hold A / × to carry a dish with the D-pad or left stick. Release to place,
  or tap once to pick up and again to place. LT / RT (L2 / R2) turn around
  the slot you grabbed. X / □ also turns clockwise. Supported pads give a
  short vibration on contact.
- On the keyboard, use arrows / WASD to move, Enter / Space to lift or
  place, and Q / R to turn left or right.
- Y / △ or Tab cycles the counter, racks and Next load. While carrying,
  switch to the counter and confirm to put a dish aside. B / ○ or Esc cancels.
- Once the load is solved, press X / □ from anywhere to advance. On the
  last load, the same button opens the load picker.
- LB / RB or Z / Y undo and redo, including resets. Menu / Options or P
  pauses. Choose a load from pause or click its title to switch or replay.
- With a mouse or touchscreen, drag a dish or tap it and its destination. Tap
  its counter space again to put it back. Progress lasts until you leave.

**Bumper Ball**

- Choose **Quick game** for one match or **Tournament** for a four-driver
  double-elimination bracket. The first loss sends you to the lower bracket.
  The second eliminates you. A grand final win by the lower finalist forces
  a deciding match. Your car and paint lock at the first kickoff. Leaving
  the tournament ends your run.
- Choose **Garage** to compare Cricket, Comet and Ox. Try five paint schemes
  on all three cars. **Use** saves your choice on this device. Your team stays
  blue with any paint scheme. Score in the red goal.
- Arrow keys / WASD steer, accelerate and reverse. Hold Shift or X / □ to slide.
- Space or controller A / × gives a half-second forward boost. The cooldown is
  3 seconds for Cricket, 4 for Comet and 2.2 for Ox. The bottom meter shows
  readiness. Release and press again for each burst.
  Boost time and recharge freeze while paused, and each kickoff restores a full charge.
- P pauses or resumes. Esc exits a quick game or pauses a tournament.
- Standard controllers use Hard Vacuum's controls: left stick left/right turns
  proportionally, RT / R2 drives forward, and LT / L2 brakes or reverses with
  proportional trigger pressure. Stick up/down does not accelerate.
- Stick / D-pad navigates menus; A / × selects; B / ○ goes back (resumes when
  paused); Menu / Options pauses or resumes. Disconnecting the active controller
  or switching away pauses the match. Release held controls after connecting,
  starting or resuming before driving again. Keyboard controls remain available.
- The arena is fixed at 1,600 × 1,000 game units. The camera keeps your car
  centered, including near walls. Windows larger than the 1,280 × 800 baseline
  zoom in proportionally, so the game fills large displays without stretching.
  Smaller windows stay at 1×. Resizing never moves the goals, bumpers or match objects.

The computer challenges possession, lines up shots around bumpers, predicts ball
rebounds and makes safer defensive clearances. It uses Cricket's maximum turn
rate, acceleration, boost strength and cooldown. It boosts into lined-up shots
and along clear repositioning routes, while saving gentle touches near the goal.
Run `npm run benchmark:bumper-ai` for repeatable opponent
trials; [the AI evaluation](docs/bumper-ball-ai.md) records the findings and limits.

**Sling Load**

- Arrows / WASD: thrust
- Space: hook / release
- X: rotor on/off
- Shift: stabilize (damping)
- P: pause

**Hello World**

- Escape / Enter / Space: exit

**L.A.B. Experiments (Leaps and Bounds)** (`/lab`, playing at `/lab/facility`)

The game is a facility to explore. It opens on a start screen (Continue,
Progress, Restart) over the robot's place. A new save wakes in Orientation; each wing's
course doors open by their wiring as courses are passed (a passed door is a switch),
and the robot's place is
autosaved ([the facility](docs/jumping-facility.md)). The level library
(`/lab/library`) and Level studio are available only with `npm run dev` on
localhost. **JSON Test Lab** lives in the automated test
fixtures and is not offered in the game or builder.

There is no death or automatic reset. Depress the goal's floor plate to switch on
its pole light for a gold, silver, bronze, or unmedalled completion. The player,
a crate, or a ball can activate it. The timer stops as soon as the light turns on;
movement and physics continue for 1.5 seconds before the result dialog appears.
The clock starts on your first movement action; pauses
and menus do not consume time. Personal bests are saved separately for each map.
Timers are displays on the back wall, placed with the builder's **Wall timer**
tool. A level may have several; they show the same time and never block movement.
Finishing a course returns the robot to its door, whose placard shows the best
time and grade; the pause screen offers Restart course and Leave course.

Levels are rectangular rooms with a light grid back wall. Medium-grey solid terrain
surrounds the room on all four sides. Internal terrain uses the same fill: static
rectangles or simple polygons, including concave shapes and floating blocks.
Slopes up to 45 degrees are walkable. Steeper slopes make the player slide, with
a balancing pose and small contact particles. Sides and undersides are solid.

R or Y/Triangle restarts the current trial and its ropes and clock, including a
custom level during a builder playtest.

During play, only compact restart and pause controls overlay the map (plus a
return button during builder playtests). The player's pose provides jump
feedback. The pause menu contains the keyboard or controller reference; the play
area has no title, movement readout, charge meter, or instruction strip.

- Left stick: proportional walk/run speed; D-pad also moves. Keyboard: A/D or
  Left/Right, with Shift to walk.
- Touch: tap to jump, or flick up and lift for a higher jump. Hold on the left or
  right to walk; swipe horizontally and keep holding to run, turn or swing.
  Drag up and hold to climb or pull up; drag down and hold to crouch, lower over
  an edge or descend. Flick down and lift to let go. Keep one finger down for
  movement and use another for actions. The center is neutral for stationary
  holds. Pause opens the gesture reference. Gameplay suppresses browser scrolling,
  zooming, selection and long-press callouts on its canvas.
- Press A/Cross or Space to jump immediately. Tap for a short jump or hold briefly
  after takeoff for more height; release to stop adding lift. Running carries you across longer
  gaps. Holding does not charge or repeat a jump.
- Jumping into a wall braces the hands and feet against its surface while gravity
  carries the player down. Press Space or A/Cross again to jump up and away from
  the wall. The initial push briefly carries you outward, then air steering resumes.
  Tap for the usual wall jump or hold briefly for a modest height boost.
  Each wall jump needs a fresh press; holding jump does not automatically bounce.
  Air steering makes gradual adjustments to the trajectory while preserving takeoff momentum.
- Face a nearby ledge in the air to grab automatically. Up/W climbs;
  B/Circle or Down/S drops; jump pushes off. Boxes tall enough to hang from
  work the same way when resting flat. Losing support or tipping releases the grip.
- Down/S near an exposed platform edge lowers into a hang. Holding Down keeps
  the grip; release and press Down again to drop, or use B/Circle / X.
- Jump into a rope to catch it automatically. Up/Down or W/S climbs and descends
  ladders and ropes; left/right pumps a rope swing. Jump releases with momentum;
  B/Circle or X drops without jumping. Steering away starts an outward swing
  while keeping the grip. Feet brace when rope tension or movement
  presses the player against a wall; they release as the rope swings away. Down controls
  the rappel and climbs off the rope's end or onto the ground. Stopping settles both
  feet against the wall. Jump is the manual release, launching away from a wall;
  climbing onto a clear ledge still completes the transfer.
- Y/Triangle or R: restart the trial; in the playground, return to the most recent reset point.
- Menu/Start or Escape/P: pause. The pause menu returns to the arcade.

Feet follow the ground, and connected terrain pieces have no solid internal
seams. Controller disconnect and focus loss pause the game; release buttons and
center the stick after resuming. Keyboard stays available. Movement constants
live in `src/games/jumping/model.ts`; the simulation advances at 120 Hz
independently of rendering and viewport size. Built-in maps are runtime JSON
assets in `public/levels/jumping/`.

In local development, open **Level studio** or **Edit** a built-in tile.
**Library** provides **New level**, built-in files and templates.
Replacing an unsaved draft offers **Save and continue**, **Discard changes**, or **Cancel**. **Use as template**
under a built-in file starts a new level with the same contents, a new ID, and an
filename based on its new name. Save the new level to create its file; the source stays unchanged.

- **Terrain** draws static terrain anywhere in the room. Drag both width and height.
  Select terrain to drag its white corners; **Node** adds a vertex along an edge.
  Crossing edges are rejected. Concave outlines support cavities and overhangs.
- Place **Ladders** and **Ropes** freely. A rope started near a terrain edge snaps
  its anchor to that edge; moving or reshaping the terrain carries the anchor.
  The inspector can attach or detach a nearby anchor. Moving a rope detaches it.
- **Back wall → Wall text** adds a non-solid text area. Edit its content, font size,
  and alignment in the inspector; drag or resize it like other objects. Multiple
  lines wrap within the area, and text is included in saved levels and templates.
- Start and goal markers set the route. Boxes, balls, gates, elevators, pressure
  plates, shovebots, and stopwatches provide puzzles and obstacles.
- Click for a standard box, ball, or gate; drag to set its size. Boxes and balls
  have one **Size** value. Gate end handles change length while keeping thickness fixed.
- Drag selected elements, resize with the handles or numeric inspector,
  and duplicate with Ctrl/Cmd+D. Undo/redo covers edits to the current level; opening another level starts fresh.
- Numeric fields apply the complete value on Enter or blur; Escape cancels.
  Arrow keys step by the grid size, Shift takes larger steps, and Alt steps by one.
  Typed values stay precise even with snapping enabled. Box size and gate height
  edits preserve the base instead of pushing the object into its support.
- Snap catches nearby surfaces while dragging. **Place on surface** (End) rests
  the selection on the next clear support below; the inspector shows its clearance.
  Hold Alt while dragging to bypass grid and surface snapping.
- Set room width and height and medal times. Add wall text for player guidance.
  All four outer boundaries are structural and cannot be erased.
- V selects, N edits nodes, and the scroll wheel zooms. Hold Space and drag
  or use middle-button drag to pan.
  **Fit level** or the overview fits the map; **Find start** returns to the player.

**Save and Test** writes the built-in file before running the authored trial.
**Return to builder** preserves the draft and undo history. Level studio and its
routes, edit shortcuts, and file controls are unavailable in production and
`vite preview`.

The studio has one destination: `public/levels/jumping/` in this checkout.
**Save level** writes directly to it and updates the manifest for new files or
renames. Renames preserve IDs. **Refresh built-in levels** picks up external
changes. External-edit checks and failed writes leave the draft intact. New
levels create no file until their first save. Library supports drag or Alt +
arrow reordering, templates, deletion and recovery. Recovery copies live in
ignored `.local/jumping-recycle-bin/`, outside published assets. Permanent
deletion requires confirmation. The dev editor can reopen unfinished maps;
publishing validates every built-in.

The file writer requires localhost development, a same-origin request and a
per-server token. There are no browser folder permissions or cloud level
imports. See [level authoring](docs/jumping-levels.md#development-authoring).

Built-in files are fetched at runtime and use the manifest’s ordering. Reload the page
to pick up changes (or use **Refresh** in the dev editor). Run `npm run levels:index` after adding, removing or renaming
assets; the command preserves any custom sequence. Existing-file edits need no index change. `npm run levels:sync` copies the
JSON assets into an existing `dist` without recompiling the app. `npm run levels:check`
validates them without a build. See [jumping level files](docs/jumping-levels.md)
for the full workflow and [Making a fun jumping level](docs/jumping-level-design.md)
for the level-design brief.

The [carried-gadget prototype](docs/jumping-carried-gadgets.md) adds deliberate
pickup/drop, normal traversal with a supporting-arm use gate, a carried EMP, a repulsor
sleeve and a tractor sleeve that pulls items and bots back at the player, with eight-direction movement aiming and red-field detachment. Place tools under
**Gadgets** in the studio, or open **Stress tests · Development → Tool Bench**
in a development build. Other gadget candidates remain deferred.

The [flat-lighting specification](docs/jumping-lighting.md) covers the
ambient/spotlight system, object visibility, shadows, editor workflow, and
performance requirements. A [development-only lighting lab](docs/jumping-lighting-prototype.md)
remains available for visual and performance checks. Version-2 level files support
ambient light and wall spotlights. Add them in the studio under Level settings
and Back wall; version-1 levels keep their original full-bright appearance.

In development, press **backtick (`)** to open the **Developer panel**, then toggle
**Performance monitor** to show a lightweight performance overlay during play.
Backtick or Escape closes the panel. Gameplay pauses while the panel is open.
Production builds omit the panel, shortcut, monitor and performance-mode controls,
and ignore their saved preferences. The monitor shows
FPS, a two-second frame-time graph, average/p95/worst frame intervals, frames over
33.3 ms, average CPU update/draw time, physics steps per frame, canvas resolution
and render scale, lighting backend, light counts and estimated buffer memory. The dashed
graph line is the 16.7 ms budget for 60 FPS, not an assumed display refresh rate.
CPU timings measure JavaScript and canvas submission; they exclude asynchronous
GPU work and browser compositing. Compare FPS and frame intervals as well as CPU
times when investigating differences between machines.

The display updates twice per second and collects timings only during visible
gameplay, including builder playtests. Pausing preserves the last sample in the
developer panel; resuming or restarting begins a fresh measurement window. The toggle
is remembered locally. Level menus and the editor are not measured.

Live play uses the GPU light-field renderer when supported, keeping the existing
artwork, lights and full shadow silhouettes. The complete Canvas renderer handles
unsupported capabilities and graphics-context loss. The monitor shows which is
active; editor and library previews continue to use Canvas.

**Lighting performance mode** in the developer panel is a separate, optional setting;
full lighting remains the default on every device. With it enabled, two consecutive
one-second windows below 35 FPS turn off shadows from the player, loose props and
robots and reduce rendering to at most pixel ratio 1 and one million pixels for
the rest of that run. This trades some artwork sharpness for smoother motion;
the interface keeps its native resolution. All lights, beam effects, object artwork, exposure
rules, and shadows from terrain and moving mechanisms remain. Restarting, loading
another level, or disabling the mode restores full shadows and resolution; quality stays stable
during the run rather than repeatedly switching back and forth. The monitor shows
whether object shadows are currently on. This preference is local, not level data.
See [lighting performance notes](docs/jumping-performance.md) for the Tower
measurements, renderer changes and benchmark command.

Level validation lives in `src/games/jumping/level.ts`, asset loading in
`levelAssets.ts`, puzzle simulation in `challenge.ts`, and editing operations in
`editor.ts` and `puzzleEditor.ts`.

Note: browsers often require a user gesture (key press/click) before audio can start.

## Development

Use Node.js 24 (see `.nvmrc`) so Node can run the TypeScript gameplay modules
directly in the regression tests. Install the locked dependencies:

```bash
npm ci
```

Start development mode with live updates and developer tools:

```bash
npm run dev
```

Vite will print the local URL (typically http://localhost:5173).

To test the customer experience locally, start production mode in another terminal:

```bash
npm run prod
```

This type-checks and builds the app, validates built-in levels, and serves `dist/web/`
(typically http://localhost:4173). Developer tools and built-in level editing are
disabled. Only the built-in game and player progress are available.
Restart `npm run prod` after changing code or built-in levels to rebuild the preview.

Both modes can run at the same time. Their different ports keep browser saves,
and preferences separate. Use the URL printed by
each server if its default port is already occupied.

## Scripts

Browser and installed desktop editions share the game code. See
[browser, desktop and Steam builds](docs/platform-builds.md) for Electron setup,
Windows/Linux/Mac packaging, website downloads, CI releases and the remaining
Steam Deck work.

For the single-game edition, see [Chopper Valley on desktop](docs/chopper-valley-desktop.md)
and the [Mac benchmark results](docs/chopper-valley-desktop-benchmark.md).
`npm run package:chopper` builds the game for this OS on Electron 46 beta.
`npm run package:chopper:stable` creates a separate Electron 42 fallback.
Run `npm run benchmark:desktop` to measure the default with a temporary player profile.
On a Mac, `npm run package:chopper:pc` also builds the offline Windows and Linux pair.

```bash
npm run dev      # Live development, including developer tools and built-in editing
npm run prod     # Build fresh, then run the production app locally
npm run build    # Type-check + production build to dist/web/
npm run preview  # Serve the existing dist/web/ without rebuilding
npm run lint     # Run ESLint
npm test         # Mechanics, full sessions, geometry, progression, and save tests
npm run test:browser # Production routes/recovery/controls + development panel
npm run generate:power # Regenerate fixed cable paths after changing station geometry
npm run benchmark # Isolated browser performance fixtures; JSON report in /tmp
```

For browser tests, run `npx playwright install chromium webkit` once, then
`npm run build && npm run test:browser`. Playwright starts its own production
preview on port 4175 and a development server on 4176, with isolated storage; it never touches your
normal browser's expedition. On Linux CI, install Chromium and WebKit with
`npx playwright install --with-deps chromium webkit`.

### Save recovery

Opening Hard Vacuum's title menu and leaving without starting never writes a save. Missing,
valid, malformed, newer-version, and inaccessible saves are distinct outcomes.
An unreadable save blocks Continue; the menu offers a working backup when one
exists and a confirmed New expedition action. Canceling New or leaving the
menu preserves the original bytes. If the active slot is missing but a working
backup exists, the menu defaults to recovery and requires confirmation to start fresh.

The active slot remains `hard-vacuum-expedition-v1`. Each successful save keeps
the previous validated slot in `hard-vacuum-expedition-v1-backup` (the first
save initializes both). Recovering or deliberately replacing an unreadable
slot first preserves its bytes in `hard-vacuum-expedition-v1-unreadable`.
Invalid runtime data never replaces a good save or backup. Existing migrations
run through explicit ordered migrations to schema 2. The storage key stays stable;
gameplay reset rules are documented in [the save format](docs/save-format.md).
If backup/archive writes fail, the primary slot is not replaced.

Storage errors appear during flight and in menus. A failed Save & exit stays
in the game, in a separate dialog with Go back selected by default, Retry save &
exit and an explicit Exit without saving action. Escape / controller B dismisses
that dialog and restores the previous selection without leaving the game.
If another tab changes the save, autosaving stops and asks you to reload.
Backups share the browser's storage and cannot protect against clearing site
data or browser eviction.

## Project Structure

```text
src/
  App.tsx        # Arcade menu + game launcher
  main.tsx       # Application entry point
  index.css      # Tailwind directives + global styles
  components/    # Reusable UI components
  games/         # Canvas games (one component per game)
public/          # Static assets
```

## Adding a Game

1. Create a new component in `src/games/` that accepts `{ onExit: () => void }`.
2. Add a lazy import and route in `src/App.tsx`, wrapped in `GameRoute`.
3. Add an entry to `GameSelector.tsx` if it should appear in the selector.
4. Extend the direct-route, exit and compatibility tests in `tests/browser/routes.spec.mjs`.

### Architecture and regression guides

- [Authoritative game session and timing](docs/game-session.md)
- [Save versions, migrations and persistence matrix](docs/save-format.md)
- [Station authoring and reference validation](docs/station-authoring.md)
- [Deterministic sessions and browser testing](docs/testing.md)
- [Route bundle measurements](docs/bundle-sizes.md)
- [Runtime performance fixtures and results](docs/performance.md)

## Deployment (Azure Static Web Apps)

This repo includes a GitHub Actions workflow for Azure Static Web Apps deployment.

- Workflow: [.github/workflows/azure-static-web-apps-agreeable-glacier-048815c10.yml](.github/workflows/azure-static-web-apps-agreeable-glacier-048815c10.yml)
- Build output: `dist/web/`
- Required secret: `AZURE_STATIC_WEB_APPS_API_TOKEN_AGREEABLE_GLACIER_048815C10`

Pushes to `main` and pull requests targeting `main` automatically select deployment
checks. All paths run Node 24, `npm ci`, dependency advisory checks, lint, and the
production build (including TypeScript and level-asset checks). The cloud session
API has its own lockfile, audit and tests. The deployment packages it separately
from the web files and deploys it to production only.

- **Fast homepage path:** only modifications to `src/arcade/ArcadeMenu.tsx`,
  `src/arcade/arcade.css`, `public/arcade-logo.svg`, and `public/favicon.svg` qualify.
  It skips gameplay/save tests and the full browser suite, and runs
  `npm run test:homepage` in one browser job instead. These smoke checks cover
  320px, 390px, 768px, and desktop layouts, keyboard navigation, Sign in controls,
  and policy links without starting a game.
- **Blackwood story and mission changes** qualify when the only edits are
  modifications to `public/stories/blackwood.json`, `src/games/chopperValley/dialogue.json`
  or both. `npm run test:story` checks the story, missions, calendar, dialogue,
  rescues and saves. One browser job covers production story loading, the
  editors and search rehearsals. Desktop main and PR builds use the same
  focused unit tests against their own last successful main build. Desktop
  packaging checks still run. Tags and manual builds keep the full suite.
- **Full path:** every other change runs `npm test` and the full browser matrix.
  `npm test` has its own job beside the browser shards, so the shards start as
  soon as the build is uploaded.
  Changes to shared styles, accounts, game code, levels, dependencies, tests, or CI
  always take this path, as do added, deleted, renamed, or type-changed files.

Selection compares the complete checkout against a successful production
workflow run that is an ancestor of it, looking through the latest 100 workflow
runs. A later homepage or story edit cannot hide earlier unvalidated game
changes. Missing API access/history or an uncertain diff falls back to full
validation. The chosen path and baseline appear in the GitHub run summary.
No commit-message or label override bypasses checks.

Every selected check must pass before deployment. The fast browser job has the
same required dependency on the validated build as the full browser jobs.
Azure uploads that same `dist/web/` using
[`skip_app_build`](https://learn.microsoft.com/en-us/azure/static-web-apps/build-configuration#skip-building-front-end-app)
instead of rebuilding. Pushes to `main` deploy to production; same-repository
pull requests deploy previews, which are removed when the PR closes. Fork and
Dependabot PRs run validation without using deployment secrets.

### Site versions

The homepage footer shows the version loaded by the browser. The root
`package.json` sets the release line, initially `0.3.0`. The first production
deployment on that line uses `v0.3.0`. Each new deployed commit increments the
patch automatically. Local dev servers show `-dev` and unpromoted builds show
`-preview`. Desktop releases keep their own version.

Production jobs run one at a time. [The version script](scripts/site-version.mjs)
reads the latest `site-v*` Git tag and changes only the version in the validated
`index.html`. After Azure succeeds, the workflow tags the commit (for example,
`site-v0.3.1`) and records it in the run summary. Retrying the current release
keeps its version. If the tag push fails after upload, rerun that deploy job
before releasing another commit so the live version is recorded.

To start a new minor or major line, run `npm version minor --no-git-tag-version`
or `npm version major --no-git-tag-version` and commit both package files.
Leave patch increments to the workflow.

### Branch protection

To prevent merging failed checks, configure a `main` branch rule requiring a
pull request and the deployment workflow status checks (and require the branch
to be up to date). Adding the workflow does not enable branch protection.
As checked on September 19, 2026, GitHub rejects branch-protection and ruleset
access for this private repository with “Upgrade to GitHub Pro or make this
repository public to enable this feature.” Until the repository has a plan
that supports this setting, enforce green checks during review; the workflow
still blocks its own deployments after validation failures.
