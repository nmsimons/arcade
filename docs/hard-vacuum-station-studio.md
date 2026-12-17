# Station Studio

Run `npm run dev`, open Hard Vacuum and choose **Station Studio**. The direct
path on that server is `/hard-vacuum?studio`. The editor is development-only.
Its map is a zoomable schematic. Test flights run the game's WebGL 2 renderer,
physics, survey and HUD in a separate frame.

Open the station-name menu to load [Relay](../src/games/hardVacuum/stations/Relay.station.json),
a two-room example. Enable **Layers → Power** and zoom in to see how the
battery, receiver, door and wall lettering work together. In a fresh flight,
push the battery up into its contacts, then fly west through the open door.

## Build a first station

1. Open the **Orison** menu and choose **New station**. Click about a quarter
   of the way across the grid, halfway down. The first room comes with a home
   berth and spawn. **R** arms the room tool again. Place another room on the
   right, leaving space between them.
2. Press **T**, click inside the first room and finish inside the second.
   Intermediate clicks add bends. Select the passage to adjust width or turn
   on radiation. Start with a straight, horizontal passage.
3. Place a **Receiver** to the left of the home berth. Its cell starts 150
   units to its right. Use **Locate cell** to move the battery away from
   Haven. Leave room for a ship to approach, tether and tow it.
4. Place a **Door** across the passage. The tool uses the nearby tunnel's
   width and orientation. Set **Power feed** to `bus-1`. In the receiver
   inspector, give the objective a title and write the guidance the pilot
   should see. Add a back-wall machine on the same feed.
5. Put salvage in the far room. Click the checks in the lower left to locate
   problems, then try **Test flight**. Fly from a fresh start, deliver the
   cell, pass through the door, recover the cargo and bring it home.
   **Return to Studio** restores the same selection and camera.

Select a room and choose **Test from this room** to start at its center.
**All gear** installs the ship modules. **Powered** also energizes receivers
and unlocks service destinations. A test uses a snapshot, with campaign
storage disabled. Launch again after editing. These shortcuts can hide
progression mistakes. Always fly the intended route from a fresh start.

## Editing the map

| Action | Control |
| --- | --- |
| Select, pan and zoom | V, Space + drag or middle drag, wheel |
| Frame selection or fit station | F or 0 |
| Set room size | Drag with Room, or edit width and height |
| Sculpt a room or path | Drag a node, click a midpoint to split, Delete to remove a selected node |
| Move a whole bay | Enable **Move contents with room**, then drag the room |
| Place repeatedly | Enable **Keep placing** |
| Fine movement | Hold Alt to bypass snap, arrows to move by grid step, Shift + arrows for one unit |
| Finish a launch path or back up | Enter or Backspace |
| Cancel or remove | Escape or Delete |
| Find equipment or rooms | Ctrl/Cmd + F, or the station index |
| Undo or redo | Ctrl/Cmd + Z or Ctrl/Cmd + Shift + Z |
| Save a file | Ctrl/Cmd + S |

Turn on **Equipment** for the full object layer, **Power** for logical
connections and **Routes** for Haven paths. Zooming in also reveals smaller
equipment. **Also here** helps select overlapping objects. Dragging a berth
carries connected service-route endpoints. Routes have their own door list.
Check that Haven fits around corners and through each gate.

A new station uses Sandbox guidance in receiver objective order, with Haven
active. The first berth owns the launch district. Adding berths can create
up to six districts. Assign rooms to districts in the room inspector, then
set district names and bounds. Haven has twelve passenger slots. Stations
can include up to four distinct ship modules.

## Files and campaign compatibility

The game imports [Orison.station.json](../src/games/hardVacuum/stations/Orison.station.json)
directly. Each station is a version 1 JSON document using the
[Station type](../src/games/hardVacuum/stationData.ts). Coordinates are world
units with positive Y downwards. Room outlines and passage polygons define
collision geometry. A centerline with a width expands to overlapping
segments. Region membership, service routes, circuits, door IDs, placements,
recordings, objectives and wall art travel with the document.

- Studio autosaves drafts in this browser on this origin. Use the project
  menu to switch drafts, duplicate one or reopen the bundled Orison. Opening
  the built-in station starts a local copy. Save important work to a file.
- Use **Open file…** to edit a specific file. Where the browser supports
  writable file handles, **Save file** writes back during that session and
  checks for outside changes. After a reload, open the file again to reconnect
  it. **Save as…** creates a separate copy. Other browsers use JSON uploads
  and downloads. Draft autosave never writes repository files.
- Sandbox files are playable in Studio. The release game ships Orison.
  Orison's story, save migration and training still have game-specific code.
  Preserve [stable IDs](../src/games/hardVacuum/stationIds.ts) for campaign
  work. Choose **Sandbox** to experiment after removing a story dependency.
  Direct JSON editing also supports non-spatial story events such as the
  first Haven activation.
- Preflight checks geometry, key references and floor clearance. It cannot
  prove progression, towing clearance or a successful evacuation. Edited
  connections can use simple preview wire runs. After changing the bundled
  layout, run `npm run generate:power` to regenerate routed conduits, then
  run `npm test` and playtest the route. The focused editor checks live in
  `tests/hardVacuumStudio.test.mjs` and
  `tests/browser/hardVacuumStudio.dev.spec.mjs`.
