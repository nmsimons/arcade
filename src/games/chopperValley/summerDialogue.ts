import dialogue from './gameDialogue.ts'
import { pilotName } from './pilotName.ts'
import { money } from './daybook.ts'
import { purchasePrice, seasonLength } from './season.ts'

const jason = (text: string) => pilotName + ' · ' + text
const kit = (text: string) => 'Kit · ' + text
const eddie = (text: string) => 'Eddie · ' + text
const mina = (text: string) => 'Mina · ' + text
const nate = (text: string) => 'Nate · ' + text
const ken = (text: string) => 'Ken · ' + text
const ruth = (text: string) => 'Ruth · ' + text
const lena = (text: string) => 'Lena · ' + text
const gus = (text: string) => 'Gus · ' + text
const evie = (text: string) => 'Evie · ' + text

// A turn is one voice. A line belonging to the pilot can only be reached by
// tapping Reply on the preceding line. Silence ends that exchange.
const openingScenes = {
  road: [kit(dialogue.arrival.welcome.replace('{pilot}', pilotName)),
    jason(dialogue.firstLook.how), kit(dialogue.firstLook.wool)],
  luggage: [kit(dialogue.firstLook.hand), jason(dialogue.incidental.jasonBag + ' ' + dialogue.firstLook.structural)],
  keys: [kit(dialogue.arrival.summer), jason(dialogue.firstLook.where)],
  couch: [kit(dialogue.arrival.couch), jason(dialogue.firstLook.couch), kit(dialogue.firstLook.likes)],
  six: [kit(dialogue.firstLook.six), jason(dialogue.firstLook.howMany), kit(dialogue.firstLook.down)],
  four: [kit(dialogue.incidental.kitFour), jason(dialogue.firstLook.four), kit(dialogue.firstLook.fly)],
  price: [kit(dialogue.arrival.price.replace('{price}', money(purchasePrice))), jason(dialogue.firstLook.wrong),
    kit(dialogue.firstLook.door), jason(dialogue.firstLook.fifteen)],
  sixty: [kit(dialogue.incidental.kitDays.replace('{days}', String(seasonLength))), jason(dialogue.firstLook.math), kit(dialogue.firstLook.off), jason(dialogue.firstLook.never)],

  wheels: ['Bo · ' + dialogue.hydro.car, jason(dialogue.incidental.jasonTruck), 'Bo · ' + dialogue.incidental.boTruck],
  ride: ['Bo · ' + dialogue.incidental.boCar, jason(dialogue.incidental.jasonTruck), 'Bo · ' + dialogue.incidental.boTruck],
  rattle: ['Bo · ' + dialogue.hydro.hear, jason(dialogue.hydro.yes), 'Bo · ' + dialogue.hydro.worried,
    jason(dialogue.hydro.lunch), 'Bo · ' + dialogue.hydro.again, jason(dialogue.hydro.howFar), 'Bo · ' + dialogue.hydro.gas],
  fuel: ['Bo · ' + dialogue.hydro.keep, jason(dialogue.hydro.cheap), 'Bo · ' + dialogue.hydro.her],
  rope: ['Doug · ' + dialogue.climb.climb, jason(dialogue.climb.stay),
    'Doug · ' + dialogue.incidental.dougPartner, jason(dialogue.climb.luck), 'Doug · ' + dialogue.climb.showed],
  form: ['Lucia · ' + dialogue.incidental.luciaSign, jason(dialogue.climb.rescue), 'Lucia · ' + dialogue.climb.choice, jason(dialogue.climb.comments)],
  pour: ['Sylvie · ' + dialogue.spillway.third, 'Robin · ' + dialogue.spillway.where, 'Sylvie · ' + dialogue.spillway.pour,
    jason(dialogue.spillway.watch)],
  generator: ['Ray · ' + dialogue.spillway.solar, jason(dialogue.spillway.circle), 'Ray · ' + dialogue.spillway.logging,
    jason(dialogue.spillway.guess)],
  feet: [kit(dialogue.cabin.inches), jason(dialogue.rolls.feet), kit(dialogue.rolls.potholder)],
  granite: ['June · ' + dialogue.rolls.another, jason(dialogue.rolls.coming), 'Jo · ' + dialogue.rolls.pay],
  rolls: ['Jo · ' + dialogue.rolls.june, 'June · ' + dialogue.rolls.early, 'Jo · ' + dialogue.rolls.thirty, 'June · ' + dialogue.rolls.glad],
  wind: ['Jo · ' + dialogue.rolls.paying, jason(dialogue.rolls.wind)],
  name: ['June · ' + dialogue.rolls.card, jason(dialogue.rolls.here), 'June · ' + dialogue.rolls.name, jason(dialogue.rolls.jason)],
  waybill: ['Mel · ' + dialogue.rolls.sink, jason(dialogue.rolls.what), 'Mel · ' + dialogue.rolls.butter,
    'Mel · ' + dialogue.rolls.date, jason(dialogue.rolls.filters)],
  pack: ['Ray · ' + dialogue.whistles.bird, jason(dialogue.whistles.whichBird), 'Ray · ' + dialogue.whistles.birding,
    'Ray · ' + dialogue.whistles.crew, jason(dialogue.whistles.howLong), 'Ray · ' + dialogue.whistles.long],
  bird: ['Lou · ' + dialogue.incidental.louHearThat + ' ' + dialogue.whistles.years, jason(dialogue.whistles.breath)],
  found: ['Lou · ' + dialogue.incidental.louBranch, jason(dialogue.whistles.found), 'Ray · ' + dialogue.whistles.whichOne, jason(dialogue.whistles.both)],
  guide: ['Lou · ' + dialogue.whistles.guide, 'Ray · ' + dialogue.whistles.guy, 'Ray · ' + dialogue.whistles.show],
}

const seasonScenes = {
  detour: ['Sylvie · ' + dialogue.spillway.detour, jason(dialogue.spillway.tower), 'Sylvie · ' + dialogue.spillway.count],
  pier: [nate(dialogue.handoff.pier), jason(dialogue.lookout.end), nate(dialogue.lookout.land)],
  tower: ['Fran · ' + dialogue.handoff.tower, jason(dialogue.lookout.check)],
  bet: [nate(dialogue.smoke.right), jason(dialogue.smoke.bet), nate(dialogue.smoke.music)],
  rent: [ruth(dialogue.cabin.offer), jason(dialogue.cabin.only), ruth(dialogue.cabin.last)],
  river: ['Robin · ' + dialogue.trail.drop, jason(dialogue.trail.tricky), 'Robin · ' + dialogue.trail.friend],
  north: [kit(dialogue.cabin.afterSummer), jason(dialogue.cabin.north)],
  mail: [evie(dialogue.post.ruth), jason(dialogue.post.mail), evie(dialogue.post.box)],
  patrol: [ken(dialogue.line.book), jason(dialogue.line.ask), ken(dialogue.line.right)],
  painting: ['Iris · ' + dialogue.iris.around, jason(dialogue.iris.hold), 'Iris · ' + dialogue.iris.water],
  hookOut: ['Lou · ' + dialogue.hatch.hook, jason(dialogue.hatch.keep), 'Lou · ' + dialogue.hatch.visit],
  news: [nate(dialogue.handoff.news), jason(dialogue.lookout.place), nate(dialogue.lookout.guess)],
  hinges: [kit(dialogue.dispatch.title), jason(dialogue.dispatch.hinges), kit(dialogue.dispatch.bo), jason(dialogue.dispatch.wants)],
  runner: [kit(dialogue.cabin.runner), jason(dialogue.dispatch.name), kit(dialogue.dispatch.know)],
  miles: ['Robin · ' + dialogue.trail.miles, jason(dialogue.trail.three), mina(dialogue.trail.air)],
  reunion: [mina(dialogue.mina.pocket), jason(dialogue.mina.left)],
  weekend: [mina(dialogue.incidental.minaPepper), jason(dialogue.mina.weekend)],
  thisMorning: [mina(dialogue.mina.question), jason(dialogue.mina.summer), mina(dialogue.mina.morning)],
  table: [mina(dialogue.mina.table), jason(dialogue.mina.parking)],
  stairs: [mina(dialogue.mina.stairs), jason(dialogue.mina.help), mina(dialogue.mina.answer)],
  march: [mina(dialogue.mina.still), jason(dialogue.mina.eddie), mina(dialogue.mina.march)],
  pencil: [mina(dialogue.mina.race), jason(dialogue.mina.list), mina(dialogue.mina.pencil)],
  eddy: ['Nell · ' + dialogue.nell.eddy, jason(dialogue.nell.lou), 'Nell · ' + dialogue.nell.water],
  roofers: ['Val · ' + dialogue.roof.room, jason(dialogue.roof.sheet), 'Val · ' + dialogue.roof.ask],
  bus: [kit(dialogue.bus.leave), jason(dialogue.bus.ten), kit(dialogue.bus.sure)],
  onTime: [mina(dialogue.bus.hi), jason(dialogue.bus.speech), mina(dialogue.bus.again)],
  goodbye: [mina(dialogue.bus.call), jason(dialogue.bus.yeah), mina(dialogue.bus.shower)],
  train: ['Abe · ' + dialogue.rail.second, jason(dialogue.rail.time), 'Abe · ' + dialogue.rail.bridge],

  friend: [kit(dialogue.cabin.friend), jason(dialogue.dispatch.eddie)],
  hook: [eddie(dialogue.eddie.firstLift), jason(dialogue.eddie.three), eddie(dialogue.eddie.four)],
  signals: [eddie(dialogue.eddie.lean), jason(dialogue.eddie.hand)],
  sugar: [eddie(dialogue.eddie.promise), jason(dialogue.eddie.start)],
  roof: [eddie(dialogue.eddie.sheets), jason(dialogue.eddie.leak), eddie(dialogue.eddie.roof)],
  sheets: [eddie(dialogue.incidental.eddieSheets), jason(dialogue.eddie.leak), eddie(dialogue.eddie.roof)],
  swing: [eddie(dialogue.eddie.straight), jason(dialogue.eddie.swing), eddie(dialogue.eddie.level),
    jason(dialogue.eddie.surveyor), eddie(dialogue.eddie.truck)],
  rooms: [eddie(dialogue.eddie.rooms), jason(dialogue.eddie.door), eddie(dialogue.eddie.yard)],
  may: [eddie(dialogue.eddie.pay), jason(dialogue.eddie.held), eddie(dialogue.eddie.may)],
  offer: [eddie(dialogue.eddie.call), jason(dialogue.eddie.answer), eddie(dialogue.eddie.visit)],

  rain: ['Miho · ' + dialogue.rain.high, jason(dialogue.rain.watch), 'Miho · ' + dialogue.rain.chair],
  marker: [ken(dialogue.line.breath), jason(dialogue.line.stopped), ken(dialogue.line.today)],
  oldHouse: ['Lara · ' + dialogue.bells.roof, jason(dialogue.bells.place), 'Ben · ' + dialogue.bells.now],
  race: ['Sam · ' + dialogue.race.mile, 'Bea · ' + dialogue.race.always, jason(dialogue.race.record), 'Sam · ' + dialogue.race.close],
  sandwich: [nate(dialogue.handoff.invitation), jason(dialogue.lookout.bring), nate(dialogue.lookout.shirt)],
  canyonWall: ['Ada · ' + dialogue.seam.hold, jason(dialogue.seam.water)],
  rings: [lena(dialogue.lights.request), jason(dialogue.lights.nate), lena(dialogue.lights.ken)],
  ribbon: [lena(dialogue.lights.ribbon), gus(dialogue.lights.comfort)],
  cover: [kit(dialogue.cabin.ceremony), jason(dialogue.cabin.cover), kit(dialogue.cabin.purse)],
  quiet: [kit(dialogue.wedding.quiet)],
  vows: ['Fran · ' + dialogue.wedding.handwriting],
  seatingChart: ['Fran · ' + dialogue.wedding.chart],
  pierView: [nate(dialogue.wedding.view)],
  copies: [nate(dialogue.wedding.copies), jason(dialogue.wedding.here)],
  cake: ['June · ' + dialogue.wedding.cake],
  mirror: ['Mel · ' + dialogue.wedding.mirror],
  pocket: [lena(dialogue.wedding.rings)],
  pockets: [gus(dialogue.wedding.pockets)],
  chairs: ['Val · ' + dialogue.wedding.chairs],
  bakery: ['Jo · ' + dialogue.handoff.jo, jason(dialogue.bakery.call), 'Jo · ' + dialogue.bakery.ring],
  trays: ['June · ' + dialogue.bread.price, jason(dialogue.bread.list), 'June · ' + dialogue.summer.trays],
  earlyCrew: ['Art · ' + dialogue.summer.art],
  nightShift: ['Sal · ' + dialogue.summer.sal],
  lastTray: [ruth(dialogue.summer.ruth), jason(dialogue.bread.five), ruth(dialogue.bread.blue)],
  empties: ['June · ' + dialogue.summer.june],
  wholeList: ['June · ' + dialogue.visit.list],
  sinceEaster: ['Jo · ' + dialogue.visit.trays, jason(dialogue.visit.blue)],
  backup: [gus(dialogue.lights.black), lena(dialogue.lights.faces), gus(dialogue.lights.thanks), jason(dialogue.lights.works)],
  paint: ['Tom · ' + dialogue.lens.wood, jason(dialogue.lens.paint)],
  winterList: ['Bo · ' + dialogue.service.winter, jason(dialogue.service.list)],
  oneEye: ['Ines · ' + dialogue.fern.pool, jason(dialogue.fern.eyes), 'Ines · ' + dialogue.fern.one],
  fern: ['Ines · ' + dialogue.fern.window, jason(dialogue.fern.other)],
  sister: ['Hana · ' + dialogue.oven.bus, jason(dialogue.oven.surprise), 'Hana · ' + dialogue.oven.idea],
  atBakery: ['June · ' + dialogue.oven.early, 'Hana · ' + dialogue.oven.here],
  calf: ['Willa · ' + dialogue.fence.sale, jason(dialogue.fence.name), 'Willa · ' + dialogue.fence.sell],
  screen: [ruth(dialogue.porch.dad), jason(dialogue.porch.high), ruth(dialogue.porch.screen)],
  june: ['Doug · ' + dialogue.june.climb, jason(dialogue.june.down), 'Doug · ' + dialogue.june.ask],
  fire: [kit(dialogue.cabin.fire), jason(dialogue.smoke.fran)],
  pump: ['Fran · ' + dialogue.smoke.heap, jason(dialogue.smoke.ruth), 'Fran · ' + dialogue.smoke.valve],
  tin: ['Fran · ' + dialogue.smoke.heap, jason(dialogue.smoke.ruth), 'Fran · ' + dialogue.smoke.valve + ' ' + dialogue.smoke.tin],
  wish: ['Omar · ' + dialogue.stars.first, jason(dialogue.stars.howLong), 'Omar · ' + dialogue.stars.next],
  seventeen: ['Omar · ' + dialogue.stars.seventeen, jason(dialogue.stars.two)],
  payday: ['Vera · ' + dialogue.mill.notice, jason(dialogue.mill.glad), 'Vera · ' + dialogue.mill.wednesday],
  address: ['Jo · ' + dialogue.card.address, jason(dialogue.card.form)],
  cards: ['Jo · ' + dialogue.card.address, jason(dialogue.incidental.jasonCards)],
  books: [kit(dialogue.cabin.phone), jason(dialogue.dispatch.books), kit(dialogue.dispatch.figured)],
  snow: [nate(dialogue.handoff.snow), jason(dialogue.lookout.thursday), nate(dialogue.lookout.chili)],
  forwarding: [evie(dialogue.post.end), jason(dialogue.post.know)],
  supper: [nate(dialogue.visit.thursday), jason(dialogue.visit.nextWeek), 'Mel · ' + dialogue.visit.table],
  space: ['Fran · ' + dialogue.visit.space, jason(dialogue.visit.sure), 'Fran · ' + dialogue.visit.everybody],
  savedSpot: ['Fran · ' + dialogue.incidental.franSpot, jason(dialogue.visit.sure), 'Fran · ' + dialogue.visit.everybody],
  firstPrint: ['Fran · ' + dialogue.incidental.franPhoto, jason(dialogue.incidental.jasonPhoto)],
  seat: ['Fran · ' + dialogue.incidental.franSeat, jason(dialogue.incidental.jasonSeat), 'Fran · ' + dialogue.incidental.franBowls],
}

export type SummerScene = keyof typeof seasonScenes

export const scenes = { ...openingScenes, ...seasonScenes }
export type Scene = keyof typeof scenes
