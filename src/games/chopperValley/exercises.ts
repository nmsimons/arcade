export const exercises = [
  { id: 'window-seat', title: 'Window seat', brief: 'Turn to put the spillway on Sylvie’s side of the helicopter.' },
  { id: 'tether', title: 'Sling load', brief: 'Hover above the mill generator, rappel and hook up.' },
  { id: 'empty-hook', title: 'Tight clearing', brief: 'Pick up a generator among the trees. Get it clear of the canopy.' },
  { id: 'hoist', title: 'Cliff hoist', brief: 'Rappel to the ledge, pick up Tom and use the same line to ride back up together.' },
  { id: 'mine', title: 'The Old Workings', brief: 'Leave the chopper hovering over the chimney. Rappel down, find Sam across the stream and hoist him out.' },
  { id: 'line-patrol', title: 'Line patrol', brief: 'Take Ken past the towers. Hold still for each inspection.' },
  { id: 'missing-marker', title: 'Missing marker', brief: 'Find a gap in the orange balls. Each practice has its own gap.' },
  { id: 'hot-connection', title: 'Hot connection', brief: 'Settle Ken inside the ring by hand. Then you can engage hover.' },
] as const
export const exercise = (id: string | null) => exercises.find(e => e.id === id)
export type Exercise = typeof exercises[number]['id']
