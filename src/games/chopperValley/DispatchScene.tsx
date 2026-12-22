// A small travel-poster view of the valley, printed across the dispatch
// desk. The same ridges frame the morning's jobs and the evening report.
export function DispatchStamp({ day }: { day: number }) {
  return (
    <svg className="valley-stamp" viewBox="0 0 120 120" aria-hidden="true" fill="currentColor">
      <defs>
        <path id="dispatch-rim" d="M18 60a42 42 0 0 1 84 0" />
      </defs>
      <g fill="none" stroke="currentColor">
        <circle cx="60" cy="60" r="57" strokeWidth="2.4" />
        <circle cx="60" cy="60" r="53.5" />
        <path d="M20 79a45 45 0 0 1 0-38m80 0a45 45 0 0 1 0 38M22 75h76M28 93h64" strokeWidth="1.8" />
      </g>
      <text textAnchor="middle" fontSize="11" fontWeight="800" letterSpacing="1.6">
        <textPath href="#dispatch-rim" startOffset="50%">BLACKWOOD</textPath>
      </text>
      <circle cx="71" cy="41" r="8" />
      <path d="M21 66l16-20 4 3 12-17 20 24 7-8 19 21H21zM37 50l-8 12 9-5 3 2 12-21-2 12 6-1 10 8-14-20-12 16zm43 2-4 8 4-2 10 6z" fillRule="evenodd" />
      <path d="M54 70l22 1-15 2h29l5-3zM27 70l23 1-12 2h-8zM45 99h30l-15 5z" />
      <text textAnchor="middle" x="60" y="89" fontSize="14" fontWeight="840" letterSpacing="1">DAY {day}</text>
    </svg>
  )
}

function Utility() {
  return (
    <g transform="translate(721 71) rotate(-5)" strokeLinejoin="round" strokeLinecap="round">
      <g stroke="#122f32" strokeWidth="4" fill="none">
        <path d="M-33 18l-6 15h52L3 15M-51 29l5 4h69" />
        <path d="M-23 22l-3 17h46l-8-20M-40 36l5 3h67" />
      </g>
      <path d="M12-11l94 4 13-18h9l-5 26-12 12h-6l2-13-91 12z" fill="#d33f17" />
      <path d="M15-11l94 3 11-18h9L115-4 17-1z" fill="#ff8c2e" />
      <path d="M79-9l8 1-2 10-8 1zM94-8h7L99 1h-7z" fill="#fff1c2" />
      <path d="M95-3l17-2 4 5-21 6z" fill="#b23113" />
      <path d="M-27-15l11-12h25l14 4 13 12-8 10z" fill="#f15a18" />
      <path d="M-22-21l6-6h25l11 3-6 2z" fill="#ffa947" />
      <path d="M8-21h10l4 5H7z" fill="#632e22" />
      <path d="M-62 3l18-16 22-5 47 6 8 10-10 17-16 9-49 1-18-7-6-8z" fill="#d44313" />
      <path d="M-65 7l21-20 21-4 42 4 9 11-34 17-48 2-10-5z" fill="#ff741d" />
      <path d="M-62 14l50-2L27-4l5 6-22 16-15 3h-41z" fill="#fff1c5" />
      <path d="M-61 6l19-17 12-2-6 18-20 4-6-1zM-27-13l16-1-1 18-21 1zM-8-14l15 1 1 13-16 4zM10-12l8 1 6 7-13 4z" fill="#102f37" />
      <path d="M-58 4l16-14 9-1-15 13zM-25-11l12-1-17 12zM-6-12l10 1-10 8z" fill="#629ca0" />
      <path d="M-52 6l10-10m18 2 8-8" stroke="#b3d5ca" strokeWidth="1.5" />
      <path d="M-9-14l-1 33M10-10l2 21m-26-3h-4" fill="none" stroke="#753218" strokeWidth="1.4" />
      <path d="M-53 21h56l10-3-7 6-45 1z" fill="#87311f" />
      <path d="M-8-26v-10h6v10zM-13-39H4l3 4-7 2h-12z" fill="#163436" />
      <ellipse cx="-5" cy="-37" rx="123" ry="6" fill="#f5ffec" opacity=".28" />
      <path d="M-124-40l122 1 121 5-4 2L-9-36l-115-2zM-92-33l81-5 88-4-3 2-80 4z" fill="#243e41" />
      <path d="M-127-40h12v2h-12zm236 6h12v2h-12z" fill="#fffad3" />
      <circle cx="118" cy="-5" r="19" fill="#ffefd6" opacity=".33" />
      <path d="M103 5l30-20m-5 25-20-30" stroke="#17353b" strokeWidth="3.5" />
      <circle cx="118" cy="-5" r="4" fill="#ffc269" stroke="#17353b" strokeWidth="1.8" />
    </g>
  )
}

export function DispatchScene({ evening }: { evening: boolean }) {
  return (
    <svg className="valley-panorama" viewBox="0 0 1000 150" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        <path id="valley-fir" d="M0 0l-7 22 4-1-9 18 6-2-10 18 8-2-12 20L0 70l19 3L7 52l8 3-10-19 7 3-9-18 4 1z" />
      </defs>
      <path fill={evening ? '#515575' : '#98cebe'} d="M0 0h1000v150H0z" />
      <path fill={evening ? '#e69072' : '#f6d994'} d="M358 61l114-8 107 7 127-8 176 5 118-14v107H358z" />
      <circle cx="557" cy="65" r="53" fill="#ffefae" opacity=".17" />
      <circle cx="557" cy="65" r="37" fill={evening ? '#ffd081' : '#fff8ce'} />
      <g fill="#fff3c7" opacity={evening ? .28 : .63}>
        <path d="M401 41l75-4 23 3 35 3H390zm86 11 100-3 35 3zm248-33 94-5 30 5zm31 6 118-3 54 4z" />
      </g>
      <path fill={evening ? '#a07478' : '#85afa0'} d="M270 18l108 25 51 36 53-19 15 3 23-10 49 33 28-14 29 9 54-17 38 4 106-25 137-18 39 47v78H270z" />
      <path fill={evening ? '#675677' : '#527f80'} d="M544 98l72-56 10 6 28-20 88 51 33-18 19 6 47-28 14 4 44-33 91 50 10 63H502z" />
      <path fill={evening ? '#bd7773' : '#81a295'} d="M544 98l72-56-13 27 51-41-13 31 19 13-28-7-16 18zm237-22 60-37-10 26 68-55-21 37 9 21-31-11z" />
      <path fill={evening ? '#ffd495' : '#fff0ce'} d="M585 66l31-24 10 6 28-20 34 20-22-6-12-9-7 13-8-1-24 15 3-9-6-1zm236-15 20-12 14 4 44-33 45 25-28-5-17-13-8 15-6-3-20 16 8-1-32 13 2-12z" />
      <path fill={evening ? '#434962' : '#326466'} d="M0 55l344-46 53 14 77 42 32 5 45 24 57 9 112-8 63-14 46 2 78-26 93-17v110H0z" />
      <path fill={evening ? '#d9906e' : '#80b4a7'} d="M425 111l117-12 95 5 106-6 69 15-25 37H411z" />
      <path fill={evening ? '#ffd280' : '#ffe8a4'} d="M561 105l124 3-132 4 106 7-46 4-39-5-83-5 110-5zM446 137l155-9 53 4-75 2-92 16h-66z" />
      <path fill={evening ? '#2b3b50' : '#21504f'} d="M0 32l336 6 102 37 37 13 94 12-98 10 112 16-74 24H0zm592 118 113-21-84-13 127-10 161-32 91-29v105z" />
      <g fill={evening ? '#233846' : '#1a4646'}>
        {Array.from({ length: 36 }, (_, i) => (
          <use key={i} href="#valley-fir" transform={`translate(${752 + i * 7.5} ${91 - i * 1.31 - (i * 13) % 18}) scale(${.24 + (i * 7) % 9 * .022})`} />
        ))}
      </g>
      <path fill="#0c302e" d="M0 0h313l26 57 97 64 52 29H0zM685 150l136-21 99-19 80-30v70z" />
      <g fill="#0c302e">
        {[[324, 7, 2], [357, 33, 1.6], [392, 53, 1.31], [418, 82, .94], [450, 101, .74], [475, 124, .42],
          [785, 114, .45], [810, 95, .71], [844, 110, .45], [864, 81, .8], [896, 69, .95], [911, 41, 1.4],
          [945, 11, 1.92], [978, -11, 2.21], [994, 32, 1.6]].map(([x, y, s]) =>
          <use key={x} href="#valley-fir" transform={`translate(${x} ${y}) scale(${s})`} />
        )}
      </g>
      <g className="valley-panorama-aircraft"><Utility /></g>
    </svg>
  )
}
