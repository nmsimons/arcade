import { dishes, type Dish } from './puzzle'

const glazes = {
  red: ['#ff9980', '#ef5441', '#bd3021', '#781f1e'],
  blue: ['#88e8ff', '#369df1', '#2166bb', '#193674'],
  green: ['#b7f176', '#67c458', '#258656', '#17503d'],
  mug: ['#fff889', '#ffbd25', '#e5860e', '#9d470e'],
  drop: ['#f4ffff', '#75efff', '#22bdf2', '#1983d9'],
  steel: ['#c9e7ed', '#84a8b6', '#557982', '#304651'],
  cream: ['#fffdf2', '#ffefcb', '#d4af80', '#94714f'],
}
const metals = {
  brass: ['#aa5a16', '#f6b739', '#fff2a9', '#eda529', '#a1500e'],
  chrome: ['#52717a', '#d4e5e3', '#fffdf3', '#8ca7a8', '#50656d', '#e1e6d6'],
  brushed: ['#566e76', '#9caeb2', '#f3f2e6', '#9eafb3', '#627782', '#c3ccca'],
  ceramic: ['#97480c', '#ffa816', '#ffd945', '#ffb617', '#a7530b'],
  enamel: ['#aa835f', '#fff5dd', '#fffbe5', '#e4c79e', '#927a63'],
}

export function Materials() {
  return <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}><defs>
    {Object.entries(glazes).map(([name, stops]) => <radialGradient key={name} id={'dj-' + name} cx=".36" cy=".24" r=".8">
      {stops.map((color, i) => <stop key={i} offset={[0, .54, .86, 1][i]} stopColor={color} />)}
    </radialGradient>)}
    {Object.entries(metals).map(([name, stops]) => <linearGradient key={name} id={'dj-' + name} x2={name === 'ceramic' ? '1' : '.24'} y2={name === 'ceramic' ? '0' : '1'}>
      {stops.map((color, i) => <stop key={i} offset={i / (stops.length - 1)} stopColor={color} />)}
    </linearGradient>)}
  </defs></svg>
}

function Pan({ id }: { id: Dish }) {
  const paint = 'url(#dj-' + id + ')'
  return <>
    {/* A slim raised grip leaves the spray column clear underneath. */}
    <path d="M31 -13Q44 -7 67 -6V6Q44 7 31 13Z" fill="url(#dj-chrome)" stroke="#253941" strokeWidth="1.7"/>
    <path d="M58 -7Q97 -7 121 -11C143 -14 143 14 121 11Q96 7 58 7Z
      M115 0a3.2 3.2 0 0 0 3.2 3.2h9a3.2 3.2 0 1 0 0 -6.4h-9A3.2 3.2 0 0 0 115 0"
      fill={paint} fillRule="evenodd" stroke="#1e353d" strokeWidth="1.5" />
    <path d="M66 -4 Q98 -4 122 -8 Q128 -9 131 -6" stroke="#fffee5" opacity=".77" strokeWidth="1.8" strokeLinecap="round" fill="none"/>
    <path d="M65 5Q97 5 123 9" stroke="#1c222952" strokeWidth="2" fill="none"/>
    <rect x="53" y="-8" width="10" height="16" rx="2" fill="url(#dj-brass)" stroke="#493920"/>
    <circle cx="73" r="2.5" fill="url(#dj-chrome)" stroke="#0005"/>
    <circle cx="102" r="2.5" fill="url(#dj-chrome)" stroke="#0005"/>
    <circle r="45" fill="url(#dj-chrome)" stroke="#142f36" strokeWidth="1.5"/>
    <circle r="42.5" fill={paint} stroke="#fff9ea" strokeWidth="1.3"/>
    <path d="M-39 -7 Q-35 -33 -9 -39" stroke="#fffbe7" opacity=".8" strokeWidth="3.5" strokeLinecap="round" fill="none"/>
    <path d="M8 39Q36 35 40 4" stroke="#fff8" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
    {Array.from({ length: id === 'red' ? 2 : id === 'blue' ? 3 : 1 }, (_, i) =>
      <path key={i} d="M31 0H42" transform={`rotate(${120+8*i})`} stroke="#fff4ce" strokeWidth={id === 'green' ? 6 : 3}/>)}
    <circle r="32" fill="url(#dj-brushed)" stroke="#36292088" strokeWidth="1.4"/>
    {[9,11,13,15,17,19,21,23,25,27,29].map(r => <circle key={r} r={r} fill="none" stroke="#425661" opacity=".36" strokeWidth=".55"/>)}
    <circle r="30.5" fill="none" stroke="#fffbe8" opacity=".8" strokeWidth="1"/>
    <circle r="6" fill="url(#dj-brushed)" stroke="#42566166" strokeWidth=".7"/>
  </>
}

function Mug() {
  return <>
    <path d="M14 -28 Q47 -32 44 -10 Q44 12 18 18" stroke="#823a10" strokeWidth="12" strokeLinecap="round" fill="none"/>
    <path d="M14 -29 Q46 -33 43 -11 Q43 11 18 17" stroke="url(#dj-mug)" strokeWidth="10" strokeLinecap="round" fill="none"/>
    <path d="M24 -31 Q36 -32 40 -26" stroke="#fff6c5" strokeWidth="2.5" strokeLinecap="round" fill="none"/>
    <g transform="translate(-10)">
      <ellipse cy="19" rx="35" ry="23.5" fill="url(#dj-enamel)" stroke="#623c1d" strokeWidth="1.5"/>
      <path d="M-29 -21 Q-2 -34 29 -21 L35 16 C38 47 -38 47 -35 16Z" fill="url(#dj-ceramic)" stroke="#a14f0c" strokeWidth="1"/>
      <path d="M-34 9C-32 36 32 36 34 9 M-34 15C-32 42 32 42 34 15" stroke="#fff0c3" strokeWidth="2.7" fill="none"/>
      <path d="M-23 -16L-27 10Q-25 17 -20 18L-18 -13Z" fill="#fffbd3" opacity=".8"/>
      <ellipse cy="-21" rx="29.5" ry="19" fill="url(#dj-mug)" stroke="#b37022"/>
      <ellipse cy="-23" rx="25" ry="15.5" fill="url(#dj-enamel)" stroke="#dc8c1c"/>
      <ellipse cy="-24" rx="21.5" ry="12.5" fill="url(#dj-mug)" stroke="#fff8d9" strokeWidth="2.2"/>
    </g>
  </>
}

function Grill() {
  return <>
    <rect x="-45" y="-44" width="290" height="88" rx="15" fill="url(#dj-brushed)" stroke="#19292c" strokeWidth="2"/>
    <rect x="-40" y="-39" width="280" height="78" rx="12" fill="#20323a" stroke="#526465" strokeWidth="2"/>
    {[-31, 134].map(x => <g key={x} transform={`translate(${x} 0)`}>
      {Array.from({ length: 10 }, (_, i) => <rect key={i} x={i*10} y="-33" width="5" height="66" rx="2.5" fill="url(#dj-steel)" stroke="#12252f"/>)}
    </g>)}
    <rect x="67" y="-32" width="66" height="64" rx="12" fill="#102631" stroke="url(#dj-chrome)" strokeWidth="3"/>
    {[-20,-10,0,10,20].map(y => <rect key={y} x="73" y={y-2.5} width="54" height="5" rx="2.5" fill="url(#dj-drop)"/>)}
    {[-42,232].map(x => <rect key={x} x={x} y="-22" width="10" height="44" rx="4" fill="url(#dj-red)" stroke="#632717"/>)}
  </>
}

function Eggs() {
  return <>
    <rect x="-45" y="-38" width="290" height="76" rx="32" fill="url(#dj-enamel)" stroke="#775031" strokeWidth="2"/>
    <rect x="-40" y="-34" width="280" height="65" rx="30" fill="url(#dj-cream)" stroke="#298dae" strokeWidth="3"/>
    {[0,100,200].map(x => <g key={x} transform={`translate(${x} -1)`}>
      {[-21,21].map(cx => <g key={cx} transform={`translate(${cx})`}>
        <ellipse rx="19" ry="24" fill="url(#dj-blue)" stroke="#275d76" strokeWidth="1.5"/>
        <ellipse rx="14" ry="18" cy="-2" fill="url(#dj-cream)" stroke="#fffcee" strokeWidth="2"/>
        <path d="M-7 11q6 6 11 1" fill="none" stroke="#f5b336" strokeWidth="3" strokeLinecap="round"/>
      </g>)}
    </g>)}
  </>
}

function Relish() {
  const outline = 'M-44 0Q-44 -44 0 -44H100A44 44 0 0 1 100 44H55Q44 44 44 55V100A44 44 0 0 1 -44 100Z'
  return <>
    <path d={outline} fill="url(#dj-cream)" stroke="#833722" strokeWidth="3"/>
    <path d={outline} fill="none" stroke="#e36b44" strokeWidth="3" transform="translate(3 3) scale(.94)"/>
    {['#bd392b','#ecaa32','#759c38'].map((color, i) => <g key={color} transform={`translate(${i === 1 ? 100 : 0} ${i === 2 ? 100 : 0})`}>
      <circle r="31" fill="url(#dj-enamel)" stroke="#a87a4a"/>
      <circle r="27" fill="url(#dj-cream)" stroke="white" strokeWidth="2"/>
      <path d="M-18 -10A20 20 0 0 0 9 18" stroke={color} transform={`rotate(${i*105})`} strokeLinecap="round" strokeWidth="5" fill="none"/>
      <circle cx="15" cy="8" r="3" fill={color}/>
    </g>)}
  </>
}

function Roaster() {
  return <>
    <rect x="-38" y="-42" width="176" height="184" rx="31" fill="url(#dj-enamel)" stroke="#682622" strokeWidth="3"/>
    <rect x="-35" y="-39" width="170" height="178" rx="28" fill="url(#dj-red)" stroke="#ffe5c0" strokeWidth="2"/>
    <rect x="-19" y="-24" width="138" height="146" rx="22" fill="url(#dj-brushed)" stroke="#8f3629" strokeWidth="3"/>
    <rect x="-12" y="-17" width="124" height="132" rx="18" stroke="#fff9db" strokeWidth="2" fill="none"/>
    {[-1,1].map(side => <g key={side} transform={`translate(50 50) scale(${side} 1)`}>
      <rect x="79" y="-36" width="18" height="72" rx="8" fill="url(#dj-brass)" stroke="#754215" strokeWidth="2"/>
      <rect x="84" y="-27" width="8" height="54" rx="4" fill="#502819" />
    </g>)}
    <circle cx="50" cy="50" r="23" fill="none" stroke="#617783" strokeWidth="2"/>
    <path d="M50 33L54 46L67 50L54 54L50 67L46 54L33 50L46 46Z" fill="#617783"/>
  </>
}

export function DishArt({ id }: { id: Dish }) {
  if (dishes[id].shape === 'pan') return <Pan id={id}/>
  if (id === 'mug') return <Mug/>
  if (id === 'relish') return <Relish/>
  if (id === 'roast') return <Roaster/>
  if (id === 'grill') return <Grill/>
  if (id === 'eggs') return <Eggs/>
  if (id === 'bowl') return <>
    <rect x="-44" y="-44" width="188" height="88" rx="41" fill="url(#dj-enamel)" stroke="#633c2d" strokeWidth="2"/>
    <rect x="-43" y="-43" width="186" height="80" rx="37" fill="#fff7de" stroke="#c68c51" strokeWidth="1.4"/>
    <rect x="-40" y="-40" width="180" height="80" rx="38" fill="url(#dj-cream)" stroke="#fffbee" strokeWidth="2"/>
    {['#cd462d', '#85a631'].map((food, i) => <g key={food} transform={`translate(${i * 100})`}>
      <circle r="34" fill="url(#dj-enamel)" stroke="#c2905d" strokeWidth="1.5"/>
      <circle r="30" fill="url(#dj-cream)" stroke="#fff9e9" strokeWidth="2"/>
      <path d={i ? 'M-27 -5 Q-28 22 -10 23 L-7 16 Q-22 6 -19 -10Z' : 'M-24 13A27 27 0 1 1 24 14L18 10A21 21 0 1 0 -19 10Z'} fill={food}/>
      <circle cx="14" cy="19" r="3" fill={food}/><circle cx="19" cy="-13" r="2" fill={food}/>
    </g>)}
  </>
  const tin = id === 'tin'
  return <>
    <rect x="-44" y="-44" width="188" height={tin ? 188 : 88} rx="14" fill="url(#dj-chrome)" stroke="#172e38" strokeWidth="2"/>
    <rect x="-37" y="-37" width="174" height={tin ? 174 : 74} rx="10" fill="url(#dj-steel)" stroke="#f5ffff" strokeWidth="2"/>
    {tin ? [0,1,2,3].map(i => <g key={i} transform={`translate(${i % 2 * 100} ${Math.floor(i / 2) * 100})`}>
      <circle r="34" stroke="#395663" fill="url(#dj-brushed)" strokeWidth="1.5"/>
      <circle r="24" cy="-4" stroke="#fffce2" fill="url(#dj-steel)" strokeWidth="1.5"/>
      <circle r="20" cy="-4" stroke="#425967" fill="none" strokeWidth="1.2"/>
    </g>) : Array.from({ length: 12 }, (_, i) => <rect key={i} x={-29 + 14 * i} y="-28" width="5" height="56" rx="2.5" fill="url(#dj-chrome)" opacity=".55"/>)}
  </>
}

export function Jet() {
  return <g>
    <path d="M0 -18 C-4 -10 -13 -3 -13 5 A13 13 0 0 0 13 5 C13 -3 4 -10 0 -18Z" fill="url(#dj-drop)" stroke="#104659" strokeWidth="2"/>
    <path d="M-7 3L-4 -3" stroke="white" strokeWidth="3.5" strokeLinecap="round"/>
  </g>
}
