import { useState } from 'react'
import { ChevronLeft, ChevronRight, Images } from 'lucide-react'
import { DialogPad } from './DialogPad'
import { cameraSubjects as subjects, type Exposure, type Subject } from './aerial'
import type { Day } from './daybook'
import './postcards.css'

const captions: Record<Subject, string> = {
  approach: 'Martin circled the approach in red. The steep bit starts just beyond the clearing.',
  lookout: 'Nate says the roof needs another coat of paint. I told him nobody else gets this view.',
  dam: 'I can hear the water just looking at it. Miho would like a copy for the control room.',
  timber: 'Leon thinks he can pick out his truck. He’s had the magnifying glass all afternoon.',
  tents: 'Every summer someone asks how far you can see those tents from the air. Now I can show them.',
  cottages: 'Miho calls it lake blue. Whatever was in that tin, we could use some on the hotel shutters.',
  cove: 'People ask me where to go for a quiet morning. I’ll have to be careful who I show this one to.',
  train: 'Abe recognised the engine straight away. He even knew which window the mail bags went through.',
  trestle: 'Look at the shadow of those beams. I counted them twice and got a different number each time.',
  springs: 'I can almost smell the pine needles in the steam. Save me a place on the next flight.',
  orchard: 'I used to get lost between those rows. You make it look so easy to find the way out.',
}

// The current contact sheet, the last test shot and the print Evie
// kept in the lounge all reuse the saved exposure, including its light.
export function Postcards({ day, initial, close }: { day: Day; initial: Exposure; close: () => void }) {
  const { proof, prints } = day.shift!.orders
  const favourite = day.morning.season?.postcard
  const birthday = day.shift?.birthday ?? (day.morning.number >= 31 ? day.morning.season?.keepsakes?.birthday : undefined)
  // Saving a retake breaks its object identity with the contact sheet.
  // Match the exposure itself so opening a later proof keeps its place.
  const same = (a: Exposure, b: Exposure) => a.id === b.id && a.at === b.at && a.image === b.image
  const cards = prints.filter(p => p.image)
  if (proof?.image && !cards.some(shot => same(shot, proof))) cards.push(proof)
  if (favourite?.image) cards.push(favourite)
  if (birthday?.image) cards.push(birthday)
  const [index, select] = useState(() => cards.includes(initial) ? cards.indexOf(initial) :
    Math.max(0, cards.findIndex(card => same(card, initial))))
  const shot = cards[index] ?? initial
  const subject = subjects[shot.id]
  const date = shot === birthday ? 3 : shot === favourite ? favourite.day : day.morning.number
  const caption = shot === birthday ? 'Sylvie’s window seat' : shot === favourite ? 'Hotel lounge' : proof && same(shot, proof) ? 'Practice print' :
    prints.length < 2 ? 'First proof' : 'Evie’s postcards'
  const turn = (step: number) => select((index + step + cards.length) % cards.length)
  return (
    <section>
      <div key={index} className="valley-book-scroll" data-controller-scroll>
        <figure className="valley-postcard">
          <img src={shot.image} alt={subject.name + ' from above'} />
          <figcaption>
            <span className="valley-label"><Images size={16} /> {caption}</span>
            <h2>{subject.name}</h2>
            <div className="valley-postmark" aria-label={'Blackwood · Day ' + date}>
              <svg viewBox="0 0 200 80" aria-hidden="true">
                <g fill="none" stroke="currentColor" strokeWidth="2">
                  {[26, 36, 46, 56].map(y => <path key={y} d={'M8 ' + y + 'q18 -10 38 0t38 0t38 0'} />)}
                  <circle cx="152" cy="40" r="37" />
                  <circle cx="152" cy="40" r="32" strokeWidth="1" />
                  <path d="M109 30h86M109 50h86" />
                </g>
                <text fill="currentColor" x="152" y="25" fontSize="9">VALLEY</text>
                <text fill="currentColor" x="152" y="46" fontSize="15">DAY {date}</text>
                <text fill="currentColor" x="152" y="62" fontSize="9">AIR MAIL</text>
              </svg>
            </div>
            {shot === birthday ?
              <p>{day.morning.number >= 31 ? 'Dad spotted the bit he poured. He’s framed it above his chair.' :
                'Dad helped build this place. Wait till he sees it from up here.'}<br />— Sylvie</p> :
              <><p>{captions[shot.id]}<br />— Evie</p><strong>{subject.site} · {shot.score} / 100</strong></>}
          </figcaption>
        </figure>
      </div>
      <div className="valley-book-buttons">
        <button data-slot="button" onClick={close}><ChevronLeft size={17} /> Extra work</button>
        {cards.length > 1 && <>
          <span aria-live="polite">{index + 1} / {cards.length}</span>
          <button data-slot="button" data-initial-focus className="valley-accept"
            onClick={() => turn(1)}>Next print <ChevronRight size={17} /></button>
        </>}
      </div>
      <DialogPad scroll bumpers={cards.length > 1 ? ['Print', turn] : undefined} />
    </section>
  )
}
