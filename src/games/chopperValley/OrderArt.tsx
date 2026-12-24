import type { Subject } from './aerial'

// Small printed illustrations from Evie's brief. The shutter replaces
// them with what the pilot actually saw, including weather and light.
const pine = 'M0 0l-4 10 2-1-5 10 3-1-5 9h18l-5-9 3 1-5-10 2 1z'
function Shore() {
  return <>
    <path fill="#428c92" d="M0 44h120v36H0z" />
    <path fill="#8ec7b5" d="M7 52h62l-30 2H16zm37 15h55l-25 2H49zM81 50h28l-19 2zM0 60h35l-14 1H0z" />
    <path fill="#ffe8ad" d="M48 47h14l-6 1zm2 3h21l-13 1zm7 5h22l-11 2zm-9 6h10l-6 1z" />
  </>
}
function Cottage({ blue }: { blue: boolean }) {
  return <g transform={blue ? 'translate(40 34)' : 'translate(71 43)'}>
    <path fill="#f4cb86" d="M0 11 12 0l11 11v13H0z" />
    <path fill="#92542d" d="M23 11h19v13H23z" />
    <path fill="#4f3b2d" d="M30 3v-5h5v9z" />
    <path fill={blue ? '#1a5366' : '#aa4124'} d="M-4 12 11-1h21l14 13H22L11 3 0 12z" />
    <path fill={blue ? '#5384ab' : '#e17538'} d="M11 0h20l11 10H22z" />
    <path fill="#243f3e" d="M3 14h6v10H3zm10 0h7v5h-7zm14 1h4v4h-4zm8 0h4v4h-4z" />
  </g>
}
function Foreground({ name }: { name: Subject }) {
  switch (name) {
    case 'lookout': return <>
      <path fill="#183d37" d="m19 80 11-10 27-5 8 2 9-2 39 15z" />
      <path fill="#6a432e" d="M44 42h4l-3 27h-5zm23 0h4l3 27h-5z" />
      <path fill="none" stroke="#633a2b" strokeWidth="2.3" d="m46 44 25 22m-2-22L44 66m7-23-3 24m8-24-3 24" />
      <path fill="#f5cd81" d="M42 29h31v14H42z" />
      <path fill="#153b39" d="M44 31h5v7h-5zm7 0h6v7h-6zm8 0h5v7h-5zm7 0h5v7h-5zM36 42h43v4H36zM50 15h2v11h-2z" />
      <path fill="#af3f24" d="M35 30 57 19l23 11z" />
      <path fill="#fb7f32" d="M35 29 57 19l5 10z" />
    </>
    case 'dam': return <>
      <Shore />
      <path fill="#dec6a0" d="M0 44q61 17 120-2v38H0z" />
      <path fill="#a38368" d="M0 49q61 19 120-2v33H0z" />
      <path fill="#488a91" d="M36 58h50l7 22H25z" />
      <path fill="#d1ebcf" d="M37 57h7l-4 12-10 9zm12 1h12l-2 12-4-3-6 10-2-7zm18 0h13l4 20-6-10-3 3z" />
      {[20, 86].map(x => <g key={x} transform={'translate(' + x + ' 36)'}>
        <path fill="#96705b" d="M0 6h15v24H0z" /><path fill="#e0bf8c" d="M0 6h10v24H0z" />
        <path fill="#223f3c" d="M2 9h6v5H2z" /><path fill="#da5522" d="M-3 7 2 1h10l6 6z" />
      </g>)}
    </>
    case 'timber': return <>
      <path fill="#553e34" d="M31 16h6v33h-6zM42 23h5v23h-5z" />
      <path fill="#f1b469" d="M21 46h72v19H21z" />
      <path fill="#934d2c" d="M69 49h24v16H69z" />
      <path fill="#ba4121" d="M15 48 29 35h53l16 13H70L55 39l-8 9z" />
      <path fill="#f17837" d="M15 48 29 35h53l-14 4zM31 19h6v4h-6z" />
      <path fill="#20413c" d="M25 50h13v15H25zm19 0h19v15H44zm27 0h18v6H71z" />
      <path fill="#915332" d="M13 62h27v12H13zm45 5h44v8H58z" />
      <path stroke="#ffd692" strokeWidth="2" d="M13 63h27m-27 4h27m-27 4h27m18-3h44m-44 4h44" />
    </>
    case 'train': return <>
      <path fill="#225348" d={pine} transform="translate(87 13) scale(1.8)" />
      <path fill="#2e382e" d="M0 65h120v6H0zM99 40h21v18H99z" />
      <path fill="#ab542e" d="M68 30h27v27H68zM33 31h9v13h-9zM28 42h39v15H28z" />
      <path fill="#583d32" d="M28 28h19l-4 9H32zM65 25h34v6H65zM21 54h78v5H15z" />
      <path fill="#273b39" d="M73 34h7v11h-7zm10 0h8v11h-8zM22 42h9v12h-9zM49 37h9v5h-9z" />
      <path fill="#df8550" d="M31 43h36v4H31zm34-18h34v2H65z" />
      {[34, 51, 68, 85].map(cx => <circle key={cx} cx={cx} cy="59" r="6.6" fill="#253433" stroke="#bb885a" strokeWidth="1.6" />)}
      <path stroke="#edb368" strokeWidth="2" d="M33 60h36" />
      <circle fill="#fed481" cx="23" cy="44" r="3" />
      <path fill="#657942" d="M14 71l11-12-1 9 9-5-3 8 8-2-5 7zm67 2 8-9 2 4 4-9 1 10 9-5-3 10z" />
    </>
    case 'trestle': return <>
      <path fill="#204b42" d="M0 35l18-3 32 31 16 6 35-39 19 3v47H0z" />
      <path fill="#39786e" d="M61 63l10 5-13 4 32 8H54l-12-8 22-4z" />
      {[26, 50, 74].map(x => <g key={x} transform={'translate(' + x + ' 35)'}>
        <path fill="none" stroke="#653f2e" strokeWidth="4" d="M1 0-3 47M19 0l4 47M-3 19h26M-4 39h28" />
        <path fill="none" stroke="#c4844c" strokeWidth="2.3" d="m0 0 21 19L-3 39M20 0 0 19l23 20" />
      </g>)}
      <path fill="#643d30" d="M0 29h120v7H0z" />
      <path stroke="#ffcf7f" strokeWidth="2.6" d="M0 30h120" />
      <path fill="#50734a" d="M0 37h23l13 21 12 22H0zm120-3H97L83 61 70 80h50z" />
    </>
    case 'springs': return <>
      <path fill="#214f42" d={pine} transform="translate(95 10) scale(1.55)" />
      <path fill="#42634d" d="M12 57 31 46l41-3 35 10 13 27H18z" />
      {[[82, 51, 17], [41, 61, 24], [84, 69, 14]].map(([x, y, r]) => <g key={x}>
        <ellipse cx={x} cy={y} rx={r} ry={r * .39} fill="#4ad0c3" stroke="#d9c99e" strokeWidth="3" />
        <ellipse cx={x} cy={y} rx={r * .65} ry={r * .25} fill="#168b90" />
      </g>)}
      <path fill="none" stroke="#fafbd9" strokeWidth="3.6" strokeLinecap="round" opacity=".86"
        d="M34 57c10-11-11-12 0-23m11 18c12-12-12-16 0-30m10 34c8-9-9-10 0-20m21 11c9-10-9-9 0-20m10 21c7-7-7-11 1-16" />
    </>
    case 'tents': return <>
      <g fill="#1b5044"><path d={pine} transform="translate(33 15) scale(1.6)" /><path d={pine} transform="translate(90 25) scale(1.2)" /></g>
      <path fill="#2a5444" d="M14 67h70l12-13 15 3-5 5-68 11z" />
      {[['translate(64 37) scale(.72)', '#f1a049'],['translate(21 40)', '#ff852a']].map(([t, color]) =>
        <g key={t} transform={t}>
          <path fill={color} d="M0 27 20 0h26l19 27z" />
          <path fill="#bc4928" d="M20 0h26l19 27H38z" />
          <path fill="#2a3931" d="M20 7 8 27h21z" />
          <path fill="#ffcc65" d="M0 27 20 0l-4 11-9 16z" />
        </g>)}
    </>
    case 'orchard': return <>
      <path fill="#d3a64a" d="M60 44 24 80h78z" />
      {[0, 1].map(i => <g key={i} transform={i ? 'translate(120 0) scale(-1 1)' : ''}>
        {[0, 1, 2].map(j => <g key={j} transform={'translate(' + (45 - j * 13) + ' ' + (40 + j * 7) + ') scale(' + (.5 + j * .47) + ')'}>
          <path fill="#713b28" d="M-1-1h3v16h-3z" />
          <circle cy="-2" r="11" fill="#265941" /><circle cx="-4" cy="-6" r="8" fill="#548444" />
          <circle cx="-4" cy="-7" r="2.4" fill="#f8ab39" /><circle cx="4" cy="-3" r="2.6" fill="#dd4826" />
          <circle cx="-5" cy="3" r="2.2" fill="#ec6331" />
        </g>)}
      </g>)}
    </>
    case 'cove':
    case 'cottages': return <>
      <Shore />
      <path fill="#264d40" d={name === 'cove' ? 'M24 70q63-8 96-30v40H50z' : 'M0 45q41-4 103 13L0 64z'} />
      <Cottage blue={name === 'cottages'} />
      <path stroke="#f5d494" strokeWidth="3" d={name === 'cove' ? 'M31 63 80 73' : 'm46 68 16-8'} />
    </>
  }
}

export function BriefArt({ subject }: { subject: Subject }) {
  return <svg viewBox="0 0 120 80" aria-hidden="true" className="summer-illustration">
    <path fill="#a6d3c3" d="M0 0h120v80H0z" />
    <circle cx="78" cy="23" r="16" fill="#fff0b2" />
    <path fill="#5b9484" d="M0 20 17 8l15 13 9-4 32 24 26-19 21 5v35H0z" />
    <path fill="#f3e9c4" d="M4 17 17 8l11 11-11-6-2 3-2-2z" />
    <path fill="#387160" d="m0 27 20-2 13 10 17 4 31-9 18 2 21-16v52H0z" />
    <path fill="#88a85e" d="m0 45 28-4 49 10 43-18v47H0z" />
    <Foreground name={subject} />
    <g fill="#123d36">
      <path d={pine} transform="translate(6 28) scale(1.8)" />
      <path d={pine} transform="translate(14 56)" />
      <path d={pine} transform="translate(115 39) scale(1.65)" />
    </g>
  </svg>
}

export function RackArt({ kiln }: { kiln: boolean }) {
  return <svg viewBox="0 0 156 64" className="summer-illustration" aria-hidden="true">
    <path fill="#32574e" d="M0 0h156v64H0z" />
    <path fill="#1f443f" d="m0 0 21 36 13-11 31 39H0zM156 21l-17 26-8-7-17 24h42z" />
    <path fill="#102f2f" d="M9 56h138v3H9zM18 52h8v7h-8zm105 0h8v7h-8z" />
    <g stroke="#f9c286" strokeWidth="1.7"><path d="M50 0 38 28m68-28 11 28" /></g>
    <path fill="#ed9a43" d="M29 3h97v7H29z" /><path fill="#ffc866" d="M29 3h97v3H29z" />
    <path fill="#553724" d="M22 30h108v25H22z" />
    {[0,1,2,3,4].map(i => <path key={i} fill={i % 2 ? '#cf8147' : '#e19956'}
      d={'M22 ' + (31 + i * 5) + 'h108v4H22z'} />)}
    <path fill="#ffd08e" d="m22 31 13-6h107l-12 6z" />
    <path fill="#b4683a" d="m130 31 12-6v23l-12 7z" />
    <path fill={kiln ? '#fb682a' : '#54b9db'} d="M42 55V30l11-5h8l-11 5v25zm60 0V30l11-5h8l-11 5v25z" />
  </svg>
}
