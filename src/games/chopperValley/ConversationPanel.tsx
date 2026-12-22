import type { Conversation, TalkInput } from './conversation'

export function ConversationPanel({
  talk,
  controller,
  respond,
}: {
  talk: Conversation
  controller: boolean
  respond: (input: TalkInput) => void
}) {
  const { name, role, line, choices, selected } = talk
  const leave = controller ? 'B' : 'Q'
  const ask = controller ? 'X' : 'E'
  return (
    <section className="valley-talk" aria-label={'Talking to ' + name}>
      <div className="valley-speaker">
        <b>{name}</b>
        <span>{role}</span>
        <button onClick={() => respond('leave')} aria-keyshortcuts="Q Escape">
          {leave} · Leave
        </button>
      </div>
      <p aria-live="polite">{line}</p>
      <div className="valley-questions">
        {choices.length > 1 && <span aria-hidden="true">{controller ? 'D-pad ' : ''}← →</span>}
        {choices.map(({ id, prompt }, i) => (
          <button key={id} aria-current={selected === i} onClick={() => respond(i)}>
            <kbd aria-hidden={selected !== i}>{ask}</kbd>
            {prompt}
          </button>
        ))}
        {!choices.length && (
          <button aria-current="true" onClick={() => respond('leave')}>
            <kbd>{ask}</kbd>End conversation
          </button>
        )}
      </div>
    </section>
  )
}
