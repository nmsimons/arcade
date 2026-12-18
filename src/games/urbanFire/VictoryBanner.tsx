export function VictoryBanner({ buses = 0 }: { buses?: number }) {
  const title = buses === 2 ? 'Full evacuation' : buses ? 'Meridian escort' : 'Defender of Sector 04'
  return (
    <header className="uf-honors">
      <svg viewBox="0 0 220 115" width="220" height="115" aria-hidden="true">
        <defs>
          <linearGradient id="uf-brass" x2="0.3" y2="1">
            <stop stopColor="#fff4c9" />
            <stop offset=".48" stopColor="#ffca62" />
            <stop offset=".8" stopColor="#c1812d" />
            <stop offset="1" stopColor="#ffe699" />
          </linearGradient>
        </defs>
        <g fill="url(#uf-brass)">
          {[1, -1].map((sign) => (
            <g key={sign} transform={`translate(110 0) scale(${sign} 1)`}>
              <path d="M26 44H106L94 54H26Zm0 14h63L77 68H26Zm0 14h47L61 82H26Z" />
              <path
                d="M5 67H32L39 113 20 102 6 114Z"
                fill={buses ? '#46989a' : '#b75132'}
                stroke="#e8bc70"
                strokeWidth="2"
              />
              <path d="M20 79 23 100" stroke="#ffdfa3" strokeWidth="4" />
            </g>
          ))}
          <circle cx="110" cy="53" r="42" stroke="#775227" strokeWidth="2" />
          <circle cx="110" cy="53" r="35" fill="#192d2d" stroke="#fff0a9" strokeWidth="2" />
          {buses ? (
            <>
              <path d="M94 49V38H101V31H119V38H126V49L110 43ZM87 56L110 47 133 56 125 69 110 64 95 69Z" />
              <path d="M92 73Q98 77 104 73T116 73T128 73" fill="none" stroke="#fff2bc" strokeWidth="3" />
            </>
          ) : (
            <path d="M110 25 118 44 139 45 122 59 128 80 110 68 92 80 98 59 81 45 102 44Z" />
          )}
        </g>
      </svg>
      <p>{title}</p>
      <h2>{buses ? 'Evacuation complete' : 'DISTRICT SECURED'}</h2>
    </header>
  )
}
