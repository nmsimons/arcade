type RGBA = [number,number,number,number]
const colors=new Map<string,RGBA>()
export function rgba(style:string):RGBA {
  const cached=colors.get(style)
  if(cached) return cached
  let color:RGBA
  if(style[0]==='#'){
    let digits=style.slice(1)
    if(digits.length<=4) digits=digits.split('').map(c=>c+c).join('')
    const n=parseInt(digits.padEnd(8,'f'),16)
    color=[(n>>>24)/255,((n>>>16)&255)/255,((n>>>8)&255)/255,(n&255)/255]
  } else {
    const [r,g,b,a=1]=style.slice(style.indexOf('(')+1,-1).split(',').map(Number)
    color=[r/255,g/255,b/255,a]
  }
  if(colors.size>=1024)colors.clear()
  colors.set(style,color)
  return color
}

export class Gradient implements CanvasGradient {
  stops:{t:number;color:RGBA}[]=[]
  params:number[]
  constructor(...params:number[]){this.params=params}
  addColorStop(t:number,color:string){this.stops.push({t,color:rgba(color)})}
  at(x:number,y:number):RGBA{
    const [ax,ay,dx,dy]=this.params
    const t=((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy || 1)
    let prev=this.stops[0]
    for(const stop of this.stops){
      if(t<=stop.t){
        if(stop===prev)return stop.color
        const k=(t-prev.t)/(stop.t-prev.t)
        const a=prev.color,b=stop.color
        return [a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k,a[3]+(b[3]-a[3])*k]
      }
      prev=stop
    }
    return prev.color
  }
}

const tau=2*Math.PI
export class Path {
  lines:number[][]=[]
  protected current?:number[]
  beginPath(){this.lines.length=0;this.current=undefined}
  moveTo(x:number,y:number){this.current=[x,y];this.lines.push(this.current)}
  lineTo(x:number,y:number){if(this.current)this.current.push(x,y);else this.moveTo(x,y)}
  closePath(){const p=this.current;if(p)this.lineTo(p[0],p[1])}
  rect(x:number,y:number,w:number,h:number){
    this.moveTo(x,y);this.lineTo(x+w,y);this.lineTo(x+w,y+h);this.lineTo(x,y+h);this.closePath()
  }
  arc(x:number,y:number,r:number,start:number,end:number,reverse=false){
    let span=end-start
    if(reverse && span>0)span-=tau
    if(!reverse && span<0)span+=tau
    const count=Math.max(3,Math.ceil(Math.abs(span)*Math.sqrt(Math.max(1,r)*1.65)))
    for(let i=0;i<=count;i++){
      const a=start+span*i/count
      this.lineTo(x+r*Math.cos(a),y+r*Math.sin(a))
    }
  }
}

// Small closed silhouettes (sign arrows, shutters and pod decals). Concave
// turns must never produce bright overlapping triangles in a translucent fill.
export function triangulate(points:number[],emit:(a:number,b:number,c:number)=>void){
  let n=points.length
  if(n>4 && points[0]===points[n-2] && points[1]===points[n-1])n-=2
  if(n<6)return
  const cross=(a:number,b:number,c:number)=>(points[b]-points[a])*(points[c+1]-points[a+1])-(points[b+1]-points[a+1])*(points[c]-points[a])
  let area=0,positive=false,negative=false
  for(let i=0;i<n;i+=2){
    const j=(i+2)%n,turn=cross(i,j,(j+2)%n)
    positive ||= turn>1e-6;negative ||= turn< -1e-6
    area+=points[i]*points[j+1]-points[i+1]*points[j]
  }
  if(!positive||!negative){
    for(let i=2;i<n-2;i+=2)emit(0,i,i+2)
    return
  }
  const direction=Math.sign(area)
  const ring=Array.from({length:n/2},(_,i)=>i*2)
  while(ring.length>=3){
    const length=ring.length
    for(let i=0;i<length;i++){
      const a=ring[(i+length-1)%length],b=ring[i],c=ring[(i+1)%length]
      const turn=direction*cross(a,b,c)
      if(turn< -1e-6)continue
      if(turn>1e-6){
        if(ring.some(p=>p!==a&&p!==b&&p!==c&&direction*cross(a,b,p)>=0&&direction*cross(b,c,p)>=0&&direction*cross(c,a,p)>=0))continue
        emit(a,b,c)
      }
      ring.splice(i,1)
      break
    }
    if(length===ring.length)break
  }
}
