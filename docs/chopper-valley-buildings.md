# Chopper Valley building inventory

Follow [less detail, more attention to detail](chopper-valley-feel.md#what-earns-its-place). A roof identifies the building from the air. A recess locates the entrance from the street. A clear threshold lets a boot meet the floor. Keep openings free of drawn outlines.

Open **[/dev/chopper-valley/](/dev/chopper-valley/)** on the local Vite server. Choose **Keep scale** to compare buildings at the same number of pixels per metre. Use **Front** to judge doors against people, **Plan** to check the roof and lot, or drag in **3D** to see the back and sides. The arrow keys step through the filtered list. Each model has a link you can share locally, such as `/dev/chopper-valley/#hangar`.

All 36 buildings have furnished interiors. In the live game, building doors open automatically as you walk toward them, even while carrying a parcel or a patient. Hinged doors swing away from you and close once everyone is clear. Blackwood Valley uses its own survey.

## Walk through a building

Choose **Interior** on any model or open [Ridge chalet](/dev/chopper-valley/?inside#chalet) directly. The pilot starts outside the front entrance.

- Move with **WASD** or click a clear spot on the floor in **3D** or **Plan**. Turn on **Room names** to click a destination by name.
- Use **Walk to** to reach a room on any floor or leave through either exit. Try the chalet’s upstairs main bedroom. The camera follows the pilot up the stairs.
- Use **View** to jump to a floor and reset the pilot there. Switch off **Cutaway** to see full-height walls.
- Start **NPC tour** to watch a crew member enter from the rear and visit each room. **Reset** stops the tour and returns the pilot to the front entrance.

The pilot and crew use the same doorways, stairs and collision boundaries. They can pass through each other. The walkthrough leaves the outside pedestrian doors open and the bays shut. Inside, bedroom, washroom and treatment doors slide into the wall as someone crosses. Passing along the corridor leaves them closed. The exterior preview shows the building with its doors shut.

## Scale

One world unit is one metre. The [viewer](../dev/chopper-valley/references.mjs) measures the game's own models. It uses the standing pose for people and livestock, parked vehicles and a level helicopter with blades fore and aft. The dimensions below are game design choices.

| Reference | Measured size | Design allowance |
| --- | --- | --- |
| Pilot and worker | 1.83 and 1.81 m tall in headgear | A single leaf measures 0.96 × 2.12 m |
| Cow | 2.47 m long, 0.79 m wide, 1.42 m high | 3 × 2.7 m stock doorway |
| Utility | 4.40 m long, 1.96 m wide, 1.84 m high | 2.9 × 2.4 m door and 6 m of parking depth |
| Ambulance | 5.91 m long, 2.15 m wide, 2.61 m high | 3.6 × 3.4 m door and 8 m of parking depth |
| Fire engine | 6.71 m long, 2.15 m wide, 2.61 m high | 4.1 × 4 m door and 10 m of parking depth |
| Timber truck | 7.01 m long, 2.13 m wide, 2.63 m high | 4.2 × 4.2 m door and 10 m of loading depth |
| Coach | 10.51 m long, 2.45 m wide, 3.17 m high | 4.2 × 4.3 m door and 14 m of parking depth |
| Helicopter | 12.71 m long, 10.9 m across the rotor, 3.62 m high | 14 × 5 m door and 17 m of storage depth |

The low-gloss metal roofs take their cues from [Victoria’s alpine design guidance](https://planning-schemes.app.planning.vic.gov.au/Alpine%20Resorts/ordinance/15.01-4S). The town shops use recessed entrances, transoms and display windows like those in [Gardnerville’s storefront guide](https://www.townofgardnerville.gov/wp-content/uploads/2020/01/12-26-19-Gardnerville-Design-Guidelines-V4-compressed.pdf#page=21).

## Laying out a room

Start with who uses the space. Walk through an ordinary day from the outside door. A cook needs room between the fridge, sink and stove. A mechanic needs a clear path along the vehicle to a tool bench. A visitor should be able to find reception without walking through someone’s bedroom. Keep the working side of each fixture accessible and give a double bed space on both sides.

Use [`walkAt(lot)(level)`](../src/games/chopperValley/buildings/walking.ts) to inspect a particular address. This picks up the building’s actual footprint, entrances, windows and household. The viewer uses the stock plan for each model. In Blackwood, for example, the Bells need a separate bed for Evie and Lucia and Jo Solis each need their own bed.

- Author the walls, openings and furniture together. [Fixture footprints](../src/games/chopperValley/buildings/dimensions.ts) drive both drawing and collision. The pilot has a 0.305 m walking radius. Single and double bed frames measure 1.16 and 1.72 m across, both 2.12 m long.
- Leave landing space at both ends of a 1.42 m stair flight. Each tread runs 0.267 m, with an equal rise of at most 0.176 m. Keep workbenches, chairs, door panels and rugs clear of the route.
- Check sill heights against tall fittings, especially in washrooms. A [sliding panel](../src/games/chopperValley/buildings/privacy.ts) needs an uninterrupted section of wall long enough to contain it. Watch a person approach, pass by and cross the threshold while carrying a parcel.
- Check the room from the walking camera too. Face each worker toward their tools. Walk the stairs in both directions with someone on the other floor, then reload a save halfway up.

## Building schedule

Main walls give frontage × depth. Overall dimensions include projections such as awnings, gutters, the fire tower, stacks and attached wings. All dimensions are in metres, rounded for review. The [inventory](../src/games/chopperValley/buildings/inventory.ts) and [mesh builder](../src/games/chopperValley/buildings/models.ts) hold the full measurements.

### Homes & lodging

| Building | Model | Floors | Main walls | Overall width × depth × height |
| --- | --- | --- | --- | --- |
| Trapper’s cabin | `cabin` | 1 | 6 × 8 | 7.79 × 10.36 × 6.03 |
| River cottage | `cottage` | 1 | 10 × 7.5 | 11.11 × 10.31 × 6.13 |
| Orchard farmhouse | `farmhouse` | 2 | 11 × 9 | 16.97 × 11.81 × 9.98 |
| Ridge chalet | `chalet` | 2 | 8 × 10 | 9.25 × 12.12 × 9.93 |
| Logging bunkhouse | `bunkhouse` | 1 | 17 × 7 | 18.19 × 9.81 × 5.83 |
| Mountain lodge | `lodge` | 3 | 24 × 12 | 25.19 × 18.19 × 13.48 |
| Walk-up flats | `flats` | 3 | 18 × 11 | 19.11 × 13.81 × 12.07 |
| Detached garage | `garage` | 1 | 6 × 7.5 | 7.25 × 8.73 × 5.14 |

### Farms

| Building | Model | Floors | Main walls | Overall width × depth × height |
| --- | --- | --- | --- | --- |
| Hay barn | `barn` | 1 | 12 × 22 | 13.25 × 24.22 × 10.08 |
| Stock barn | `stable` | 1 | 11 × 18 | 12.25 × 19.19 × 6.99 |
| Milking shed | `dairy` | 1 | 14 × 20 | 18.43 × 21.19 × 7.74 |
| Shearing shed | `shearing` | 1 | 16 × 21 | 22.52 × 22.25 × 7.30 |
| Machinery shed | `machinery` | 1 | 18 × 12 | 19.19 × 13.26 × 7.45 |
| Fruit packing house | `packing` | 1 | 19 × 24 | 25.55 × 25.23 × 8.30 |

### Main Street

| Building | Model | Floors | Main walls | Overall width × depth × height |
| --- | --- | --- | --- | --- |
| Village bakery | `bakery` | 2 | 7 × 13 | 7.30 × 16.88 × 7.80 |
| Produce market | `produce` | 1 | 10 × 15 | 10.30 × 18.88 × 5.09 |
| Hardware store | `hardware` | 2 | 11 × 17 | 11.30 × 20.88 × 7.19 |
| Post office | `post` | 1 | 8 × 12 | 9.12 × 15.88 × 6.52 |
| Valley hotel | `hotel` | 3 | 16 × 18 | 17.11 × 21.88 × 14.45 |
| Service garage | `workshop` | 1 | 13.5 × 11 | 14.69 × 12.26 × 6.55 |

### Community

| Building | Model | Floors | Main walls | Overall width × depth × height |
| --- | --- | --- | --- | --- |
| Town hall | `hall` | 1 | 13 × 19 | 14.25 × 22.09 × 9.79 |
| Timber chapel | `chapel` | 1 | 8 × 16 | 9.25 × 19.09 × 16.30 |
| Valley school | `school` | 1 | 28 × 10 | 29.19 × 15.29 × 6.69 |
| Bush clinic | `surgery` | 1 | 16 × 11 | 17.11 × 17.10 × 6.58 |
| Ambulance station | `ambulance` | 1 | 9 × 12 | 10.25 × 13.23 × 6.69 |
| District hospital | `hospital` | 4 | 30 × 26 | 30.30 × 31.86 × 19.32 |
| Ward wing | `ward` | 3 | 26 × 15 | 26.30 × 17.86 × 11.79 |
| Volunteer fire station | `station` | 1 | 16 × 16 | 19.00 × 17.36 × 14.55 |
| Coach depot | `depot` | 1 | 19 × 18 | 20.19 × 19.26 × 8.20 |

### Valley works

| Building | Model | Floors | Main walls | Overall width × depth × height |
| --- | --- | --- | --- | --- |
| Riverside hangar | `hangar` | 1 | 20 × 21 | 26.55 × 22.23 × 8.85 |
| Sawmill | `sawmill` | 1 | 22 × 26 | 26.48 × 27.03 × 10.29 |
| Timber kiln | `kiln` | 1 | 10 × 18 | 11.25 × 19.23 × 7.49 |
| Pump house | `pump` | 1 | 6 × 8 | 8.09 × 9.25 × 5.35 |
| Turbine hall | `powerhouse` | 1 | 16 × 28 | 17.25 × 29.23 × 12.90 |
| Ferry office | `wharf` | 1 | 9 × 6 | 10.11 × 9.36 × 4.97 |
| Camp mess | `mess` | 1 | 16 × 9 | 17.19 × 12.36 × 6.69 |

## Placing the kit on a map

- Bake each type once with `buildingMesh(id)` and use `Mesh.stamp` to place copies. The origin is ground level at the centre of the main walls. The entrance faces local +Y. Keep the scale fixed and rotate the entire model to face its street, yard or apron.
- Use [`floorPlan(id, level)`](../src/games/chopperValley/buildings/interiors.ts) for the zero-based floor layout. [`interiorMesh`](../src/games/chopperValley/buildings/rooms.ts) draws one floor relative to its own slab. Apply the floor’s `z` offset when placing it in the world.
- Measure each window at the outside wall. Use the same measurements to [cut the cladding and fit the recessed frame](../src/games/chopperValley/buildings/windows.ts) and to leave the opening in the plaster.
- Give only the pane the [`paneGlass` finish](../src/games/chopperValley/finishes.ts). Keep paint, frames and signs opaque. Use [`glazedLeaf`](../src/games/chopperValley/buildings/glazing.ts) for a door with glass so the view stays clear as it swings.
- Check the same window from the street, through the open door and from inside at eye level. The [street view](../src/games/chopperValley/buildings/windowView.ts) uses the lot’s actual rooms and occupants. Keep the opening, display and furnishings aligned as the view through the glass fades between 9 and 26 metres.
- Mark each exterior door with [`Mesh.hinge`](../src/games/chopperValley/geometry.ts). Include the leaf, glass and hardware in one range and keep the frame separate. Use a turn of zero for a roll-up door. The [entrance renderer](../src/games/chopperValley/buildings/entrances.ts) moves those same parts and shows the furnished ground floor through the opening. The roof fades as the pilot crosses the sill. Check the view on the way out too, particularly under awnings and at rear doors.
- Keep each exterior and its roof fixtures in the lot’s `facades` range. For an entrance cover, save `const start = m.data.length` before drawing it and call `m.overhang(start)` afterwards. Use `m.overhang(start, 'rear')` on the back wall. Include the underside, fascia, beams and attached signs. Leave posts and wall trim with the building. The [foreground pass](../src/games/chopperValley/foreground.ts) can then fade just the cover over a blocked door. When the whole building fades, every cover follows it through door and tile changes.
- Transform the actor into building coordinates before using [`buildingWalk(id)`](../src/games/chopperValley/buildings/walking.ts). Use `goTo` for destinations and `advanceWalker` for both manual and routed movement. Connect the front and rear approaches to the map’s paths and handle moving actors sharing a doorway.
- Survey each mesh with `measure(mesh)`. Keep the separate left, right, front and back offsets because wings and porches shift the centre. The overall box reserves plot space. Model contacts separately for walls, pitched roofs, towers and projecting parts so a pilot can walk under an awning.
- Share exterior dimensions with [the fixture plan](../src/games/chopperValley/buildings/fixtures.ts). Give a low covered woodpile a solid footprint out to its trim. For a tall porch, block the posts and leave the path between them open. Check approaches from the front and sides, including when an open door hands movement over to the room.
- Allow room outside each bay for the whole vehicle to approach, turn and leave. Place the clinic and ambulance station around a common drive. Face the stock doors into the pens. Leave a service lane behind the shops and put blank party walls against neighbouring shops.
- The Riverside hangar needs a new plot. Its main walls alone measure 20 × 21 m. Keep the apron, adjacent fuel equipment and pad clear of the blades and tail. The sawmill and hospital retain 6 m and 16 m landing surfaces. Check nearby obstructions and approaches after siting them.
- Recheck footpaths, traffic, sightlines, roof landings and rendering cost in the flight scene after placement. The review board uses separate studio lighting and shows one model at a time.

Run `node --test tests/chopperValleyBuildings.test.mjs tests/chopperValleyExterior.test.mjs tests/chopperValleyEntrances.test.mjs tests/chopperValleyInteriors.test.mjs tests/chopperValleyFurnishings.test.mjs tests/chopperValleyRoomSaves.test.mjs` to check the meshes, scale, exterior contacts, rooms, working positions, doors, walking routes and saved positions.
