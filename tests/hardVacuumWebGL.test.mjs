import { STATION_TERRAIN } from '../src/games/hardVacuum/stationLayout.ts'
import { bakeAssembly } from '../src/games/hardVacuum/webgl/assembly.ts'
import { Headlight, feedMarkers } from '../src/games/hardVacuum/webgl/headlight.ts'
import { raycastCavern } from '../src/games/hardVacuum/worldGeometry.ts'
import { triangulate } from '../src/games/hardVacuum/webgl/paths.ts'
import { hingeAngle, leaves } from '../src/games/hardVacuum/webgl/armor.ts'
import { havenPanels } from '../src/games/hardVacuum/havenGeometry.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { bakeMesh, rotation, stencilTriangles } from '../src/games/hardVacuum/webgl/geometry.ts'
import { rotX, rotY, rotZ } from '../src/games/hardVacuum/math.ts'

test('the WebGL pose projects the same bank, thrust, heading and spin as Canvas', () => {
  const [x,y,z]=[.22,-.16,2.48], spin=-1.2
  const m=rotation([x,y,z],spin)
  for (const p of [[13,5,-7],[-18,-3,2],[0,0,1]]) {
    const expected=rotZ(rotY(rotX(p,x),y),z+spin)
    expected.forEach((v,i)=>assert.ok(Math.abs(v-(p[0]*m[i]+p[1]*m[i+3]+p[2]*m[i+6]))<1e-5))
  }
})

test('wire triangles hide internal diagonals and preserve authored rim weights', ()=>{
  const verts=[[0,0,2],[3,0,2],[3,4,2],[0,4,2]],faces=[[0,1,2,3]]
  const data=bakeMesh({verts,faces,edges:[[0,1,.5],[1,2,1],[2,3,.25],[3,0,1]]})
  assert.equal(data.length,6*13)
  const at=(i,k)=>Array.from(data.slice(i*13+k,i*13+k+3))
  for(let i=0;i<6;i++) {
    assert.deepEqual(at(i,3),[0,0,1])
    assert.deepEqual(at(i,9),i<3 ? [1,0,.5] : [.25,1,0])
  }
  const rock=bakeMesh({verts,faces:[[3,2,1,0]]},true)
  assert.equal(rock[5],1)
  assert.equal(rock[12],1)
})

test('stencil parity leaves concave notches and islands solid', ()=>{
  const contours=[[[0,0],[9,0],[9,4],[4,4],[4,9],[0,9]],[[1,1],[3,1],[3,3],[1,3]]]
  const t=stencilTriangles(contours.map(path=>path.map(([x,y])=>({x,y}))))
  const open=(x,y)=>{
    let count=0
    for(let i=0;i<t.length;i+=6) {
      const side=(a,b)=>(x-t[a])*(t[b+1]-t[a+1])-(y-t[a+1])*(t[b]-t[a])
      const signs=[side(i,i+2),side(i+2,i+4),side(i+4,i)]
      if (signs.every(n=>n>0) || signs.every(n=>n<0)) count++
    }
    return count%2===1
  }
  assert.equal(open(7,2),true)
  assert.equal(open(1,7),true)
  assert.equal(open(6,7),false)
  assert.equal(open(1.2,2),false)
})

test('inset medical badges preserve the cutouts in both winding orders',()=>{
  const badge=[[-1,-3],[1,-3],[1,-1],[3,-1],[3,1],[1,1],[1,3],[-1,3],[-1,1],[-3,1],[-3,-1],[-1,-1]]
  for(const outline of [badge,[...badge].reverse()]){
    const p=outline.flat()
    let area=0
    triangulate(p,(a,b,c)=>{
      area+=Math.abs((p[b]-p[a])*(p[c+1]-p[a+1])-(p[c]-p[a])*(p[b+1]-p[a+1]))/2
    })
    assert.equal(area,20)
  }
})

test('the outer WebGL armor rims track all six collision leaves as Haven folds',()=>{
  for(const deployment of [0,.12,.42,.81,1]){
    const panels=havenPanels({pos:{x:842,y:290},angle:1.7,deployment})
    for(const [i,panel] of panels.entries()){
      const angle=hingeAngle(panel),x=Math.cos(angle),y=Math.sin(angle)
      const [a]=panel.vertices
      panel.vertices.forEach((p,j)=>{
        const [dx,dy,z]=leaves[i][0].verts[j]
        assert.equal(z,0)
        assert.ok(Math.hypot(a.x+dx*x-dy*y-p.x,a.y+dx*y+dy*x-p.y)<1e-6)
      })
    }
  }
})

const box=(x,y,w,h)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]
const room={boundary:box(-320,-125,840,380),obstacles:[box(125,-100,24,85),box(125,18,24,200)]}

test('the angular depth strip agrees with wall raycasts through a narrow open gate',()=>{
  const beam=new Headlight(),origin={x:0,y:0}
  for(const angle of [0,.15,-.53,1.4,Math.PI,-2.5]){
    beam.begin(origin,angle,true,room)
    const c=Math.cos(angle),s=Math.sin(angle)
    beam.depths.forEach((depth,i)=>{
      const slope=.32*(2*i/(beam.depths.length-1)-1), k=Math.hypot(1,slope)
      const ray={x:c-slope*s,y:s+slope*c}
      assert.ok(Math.abs(depth-raycastCavern(origin,ray,410*k,room)/k)<.001)
    })
  }
})

test('reflectors require a clear path and recover as soon as a blocker moves',()=>{
  const beam=new Headlight(),origin={x:0,y:0}
  beam.begin(origin,0,true,room)
  assert.equal(beam.reflectance(200,0),1)
  assert.equal(beam.reflectance(200,40),0)
  assert.equal(beam.reflectance(-80,0),0)
  assert.equal(beam.reflectance(60,40),0)
  beam.body({x:100,y:0},20)
  beam.body({x:140,y:0},25)
  assert.equal(beam.reflectance(200,0),0)
  assert.equal(beam.reflectance(65,0),1)
  assert.equal(beam.reflectance(90,0),0)
  beam.begin(origin,0,true,room)
  beam.body({x:100,y:60},20)
  assert.equal(beam.reflectance(200,0),1)
  beam.contour(box(125,-15,24,33))
  assert.equal(beam.reflectance(200,0),0)
  beam.begin(origin,0,false,room)
  assert.equal(beam.reflectance(65,0),0)
  assert.ok(beam.depths.every(d=>!d))
})

test('shared wiring gets one set of chevrons with both branches pointing to the feed',()=>{
  const stem=[{x:0,y:0},{x:120,y:0}]
  const routes=[-1,1].map(side=>[...stem,{x:120,y:side*120}])
  const marks=feedMarkers(routes)
  assert.deepEqual(marks.filter(m=>m.y===0),feedMarkers([stem]))
  for(const sign of [-1,1]){
    const arm=marks.filter(m=>Math.sign(m.y)===sign)
    assert.ok(arm.length)
    for(const m of arm)assert.equal(m.dy,sign)
  }
  const beam=new Headlight()
  beam.begin({x:0,y:0},0,true,room)
  const tips=[]
  beam.traceFeed({save(){},restore(){},beginPath(){},moveTo(){},stroke(){},lineTo(x,y){tips.push({x,y})}},routes)
  assert.ok(tips.length>=2)
  assert.ok(tips[0].x<marks[0].x && tips[1].x>marks[0].x)
})

test('a rigid assembly keeps transformed normals, edge weights, emission and decal ordering',()=>{
  const verts=[[1,0,0],[0,1,0],[0,0,0]]
  const part={verts,faces:[[0,1,2]],edges:[[0,1,.5]],color:'#ff0000',glow:true,
    at:[4,5,6],rotation:[Math.PI/2,0,0],markings:[{verts,color:'#00ff00'}]}
  const data=bakeAssembly([part,{verts,faces:[[0,1,2]],color:'#0000ff',at:[1,2,3]}])
  assert.equal(data.length,9*17)
  const vertex=(i,offset,count)=>Array.from(data.slice(i*17+offset,i*17+offset+count))
  assert.deepEqual(vertex(0,0,3),[5,5,6])
  assert.deepEqual(vertex(1,0,3),[4,5,7])
  assert.ok(Math.abs(data[3])+Math.abs(data[4]+1)+Math.abs(data[5])<1e-6)
  assert.deepEqual(vertex(0,6,7),[1,0,0,0,0,.5,0])
  assert.deepEqual(vertex(0,13,4),[1,0,0,1])
  assert.deepEqual(vertex(3,13,4),[0,1,0,0])
  assert.ok(Math.abs(data[3*17+2]+.08)<1e-6)
  assert.deepEqual(vertex(6,13,4),[0,0,1,0])
})

test('the station stencil covers each contour with no overlapping triangles',()=>{
  for(const contour of [STATION_TERRAIN.boundary,...STATION_TERRAIN.islands]){
    const mesh=stencilTriangles([contour])
    let area=0,submitted=0
    for(let i=0;i<contour.length;i++){
      const a=contour[i],b=contour[(i+1)%contour.length]
      area+=a.x*b.y-b.x*a.y
    }
    for(let i=0;i<mesh.length;i+=6){
      const ax=mesh[i],ay=mesh[i+1]
      submitted+=Math.abs((mesh[i+2]-ax)*(mesh[i+5]-ay)-(mesh[i+3]-ay)*(mesh[i+4]-ax))
    }
    // Vertices are rounded to single precision during upload.
    assert.ok(Math.abs(submitted-Math.abs(area))<Math.abs(area)*.00001)
  }
})
