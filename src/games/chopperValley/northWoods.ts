// Two natural benches on opposite sides of the timber road. The path,
// landing, freight mark and campsite share one survey.
export const spruce = { name: 'Spruce hollow', x: -438, y: -585, z: 0, surface: 'grass', corners: true } as const
export const fox = { name: 'Fox ridge', x: 510, y: -533, z: 0, surface: 'grass', corners: true } as const
export const northWoods = [spruce, fox]
export const pitch = { x: -458, y: -598 }
export const trailhead = { x: 530, y: -536 }
export const overlook = [596,-596]
export const ridge = [597,-595]
export const foxTrail = [
  [519,-533], [524,-534], [530,-534.5], [536,-533], [543,-537], [551,-536],
  [559,-540], [568,-540], [579,-546], [591,-546], [598,-550], [591,-557],
  [600,-562], [595,-566], [603,-573], [596,-578], [603,-585], [601,-591], ridge, overlook,
]
// The long approach from the logging camp winds round the north end
// of the spur. It passes the edge of the clearing, off the rotor disc.
export const spruceTrail = [
  [19,-498], [19.6,-502], [17.8,-505.5], [12,-506.2], [5,-505.6], [0,-508],
  [-8,-520], [-9,-536],
  [-19,-544], [-27,-556], [-46,-565], [-57,-576], [-74,-580],
  [-90,-575], [-109,-580], [-119,-574], [-134,-569], [-145,-571],
  [-168,-582], [-192,-580], [-216,-592], [-238,-595], [-246,-603],
  [-263,-608], [-283,-603], [-308,-605], [-331,-600], [-340,-591],
  [-360,-588], [-382,-599], [-395,-596], [-408,-600], [-416,-597],
  [-429,-598], [-443,-601], [-450,-599], [-456,-594],
]
// Meet the logging path north of the road. Stay above the search
// clearings, then follow the saddle between the timber and the ridge.
export const northTrail = [
  [-8,-520], [0,-529], [7,-545], [9,-568], [15,-579], [26,-583],
  [38,-597], [60,-603], [78,-600], [97,-608], [110,-605], [125,-609],
  [144,-603], [159,-606], [184,-600], [207,-609], [223,-613], [238,-606],
  [252,-610], [268,-605], [283,-595], [303,-600], [316,-596], [330,-589],
  [341,-594], [359,-595], [373,-588], [394,-590], [403,-585], [418,-568],
  [432,-565], [450,-542], [467,-534], [486,-537], [493,-541], [502,-545],
  [510,-545], [518,-542], [524,-534],
]
export const pitchPath = [[-446,-585],[-451,-587],[-453,-592],[-456,-594], [pitch.x,pitch.y+2.6]]
export const woodPaths = [spruceTrail, pitchPath, northTrail, foxTrail]
