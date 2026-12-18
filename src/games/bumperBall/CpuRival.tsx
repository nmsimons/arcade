import type { Opponent } from './ai'
import { CarPreview } from './CarPreview'
import { CPU_ROSTER } from './cpu'
import './cpuRival.css'

const ink = '#142636'
const cream = '#fff0d0'

export function Portrait({ opponent }: { opponent: Opponent }) {
  const { name, animal, color, trim, shade } = CPU_ROSTER[opponent]
  return <svg role="img" aria-label={`${name} the ${animal}`} viewBox="0 0 80 80" stroke={ink} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
    <circle cx="40" cy="41" r="35" fill={shade} stroke={trim} />
    <path fill={color} d="M15 66 Q19 53 40 53 T65 66 Q40 87 15 66Z" />
    <path fill={trim} d="M21 56 H58 L56 64 L37 70 L20 63Z" />
    {opponent === 'Classic' && <>
      <path fill="#d67d37" d="M13 40 Q12 12 39 12 Q65 12 65 41 C72 63 21 72 13 40Z" />
      <path fill="#85402b" d="M18 21 Q7 21 4 43 Q4 57 15 54 L23 23Z M60 21 Q75 20 76 47 Q74 56 64 51Z" />
      <path fill={cream} stroke="none" d="M37 21 L49 21 L51 39 Q72 42 62 54 C54 65 29 61 26 49 Q25 41 38 40Z" />
      <path fill={color} d="M13 27 Q15 5 41 5 Q64 6 66 27Z" />
      <path fill={trim} stroke="none" d="M38 7 H47 L50 26 H36Z" />
      <path fill="none" d="M13 24 H65" />
      <rect x="20" y="16" width="20" height="13" rx="6" fill="#7ddbf9" />
      <rect x="44" y="16" width="18" height="13" rx="6" fill="#7ddbf9" />
      <path stroke="white" d="M26 24 L30 20 M50 24 L54 20" />
      <path d="M31 36 V39 M56 35 V38" strokeWidth="5" />
      <path fill={ink} d="M42 43 Q48 40 53 43 Q50 50 47 49Z" />
      <path fill="#ff8983" d="M37 51 Q45 55 54 51 Q47 66 37 51Z" strokeWidth="2" />
    </>}
    {opponent === 'Striker' && <>
      <path fill="#f68c2a" d="M13 34 L9 4 Q23 8 30 18 Q40 15 50 18 L69 4 L67 35 L76 43 L65 44 L71 50 Q56 54 43 65 Q26 53 8 50 L15 44 L4 42Z" />
      <path fill={ink} d="M17 16 L21 30 L27 24Z M63 15 L55 24 L62 30Z" />
      <path fill={cream} stroke="none" d="M14 49 Q32 44 43 54 Q58 43 65 49 L43 63Z" />
      <path fill={color} d="M16 32 Q32 14 65 25 L67 35 Q39 26 13 40Z" />
      <path fill={trim} stroke="none" d="M36 19 H50 L43 25 H50 L36 36 L39 28 H32Z" />
      <path fill="white" d="M23 37 L38 43 Q26 49 23 37Z M63 35 L49 42 Q61 48 63 35Z" />
      <path d="M33 42 L34 43 M56 40 L57 42" strokeWidth="4" />
      <path fill={ink} d="M40 49 H49 L44 53Z" />
      <path fill="none" d="M43 57 Q49 57 53 53" strokeWidth="2" />
    </>}
    {opponent === 'Keeper' && <>
      <circle cx="16" cy="20" r="12" fill="#804634" />
      <circle cx="64" cy="20" r="12" fill="#804634" />
      <path fill="#b6754b" d="M9 41 Q9 13 40 13 Q71 13 71 41 Q73 62 40 62 Q7 62 9 41Z" />
      <path fill={color} d="M12 32 Q12 8 39 8 Q64 8 68 32Z" />
      <path fill={trim} stroke="none" d="M35 10 H45 L48 27 H32Z" />
      <path fill={shade} d="M10 25 H64 L73 32 H10Z" />
      <path d="M22 36 L33 39 M61 36 L50 39 M29 42 H30 M54 42 H55" strokeWidth="4" />
      <ellipse cx="42" cy="51" rx="15" ry="10" fill="#ffd29a" stroke="none" />
      <path fill={ink} d="M35 47 Q42 44 49 47 Q42 55 35 47Z" />
      <path d="M38 56 H46" strokeWidth="2.5" />
      <path d="M10 31 V46 M70 31 V46" stroke={trim} strokeWidth="6" />
    </>}
    {opponent === 'Banker' && <>
      <path fill="#7a859f" d="M12 32 Q-1 0 24 10 L31 15 Q42 11 52 16 Q77-2 68 32 L76 46 L67 46 L72 51 Q44 72 10 52 L15 47 L5 47Z" />
      <path fill={ink} d="M13 16 L24 20 L16 26Z M63 16 L55 21 L62 27Z" />
      <path fill={cream} stroke="none" d="M12 42 Q39 33 70 40 Q65 60 42 60 Q19 60 12 42Z" />
      <path fill={ink} d="M13 42 Q26 28 42 40 Q56 29 68 42 Q61 54 42 45 Q24 55 13 42Z" />
      <path fill={color} d="M16 29 Q30 10 64 27 L63 35 Q41 27 15 38Z" />
      <circle cx="40" cy="28" r="5" fill={trim} strokeWidth="2" />
      <path fill="none" stroke="white" d="M24 43 L32 42 L26 39 M55 40 V43" />
      <path fill={ink} d="M39 48 H47 L43 51Z" />
      <path fill="none" d="M37 54 Q44 59 50 53" strokeWidth="2" />
    </>}
  </svg>
}

export function CpuRival({ opponent }: { opponent: Opponent }) {
  const { name, car, trim, strategy } = CPU_ROSTER[opponent]
  return <div className="cpu-rival" aria-live="polite" aria-atomic="true">
    <Portrait opponent={opponent} />
    <div>
      <strong style={{ color: trim }}>{name}</strong> <small>in {car}</small>
      <p>{strategy}</p>
    </div>
    <CarPreview car={opponent} />
  </div>
}
