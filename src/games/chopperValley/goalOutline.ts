import type { Flight } from './flight.ts'
import type { Goal } from './goals.ts'
import type { View } from './view.ts'
import { ease } from './gait.ts'

// A chart, manual bearing or a new job clears the marker straight away.
// When a person responds, finish on their moving silhouette, even if the
// next direction (e.g. the rear door) is already available.
export function missionFocus() {
  let subject: Goal['subject'], slot: Goal['slot'], last = 0, world: Flight | undefined
  return (f: Flight, goal: Goal | undefined) => {
    if (world !== f || f.time < last) subject = undefined
    world = f
    if (goal?.subject && !f.conversation) {
      subject = goal.subject
      slot = goal.slot
      last = f.time
      return { subject, slot, opacity: 1 }
    }
    const id = subject && 'profile' in subject ? subject.profile?.id : undefined
    if (subject && id && f.time - last < 0.18 &&
        (f.conversation?.id === id || (f.day?.invitation && f.day.invitation.id === f.day.jobs[f.day.selected]?.id) ||
          f.riders.some(r => r.person === subject) || f.carry?.person === subject ||
          f.day?.jobs.some(j => j.rescue?.id === id && j.rescue.stage !== 'search'))) {
      return { subject, slot, opacity: 1 - ease((f.time - last) / 0.18) }
    }
    subject = undefined
  }
}

// Restrict both passes to a small rectangle in art pixels. The kit's
// saved location can be far from its current position in the pickup.
// Use the posed vertices, never the waypoint or an assumed body height.
export function outlineBounds(a: ArrayLike<number>, start: number, end: number, v: View, w: number, h: number) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (let i = start; i < end; i += 5) {
    x0 = Math.min(x0, a[i])
    x1 = Math.max(x1, a[i])
    y0 = Math.min(y0, a[i + 1])
    y1 = Math.max(y1, a[i + 1])
    z0 = Math.min(z0, a[i + 2])
    z1 = Math.max(z1, a[i + 2])
  }
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) {
    const p = v.project(x, y, z)
    const u = p.x * w / v.w, b = h - p.y * h / v.h
    left = Math.min(left, u)
    right = Math.max(right, u)
    bottom = Math.min(bottom, b)
    top = Math.max(top, b)
  }
  left = Math.max(0, Math.floor(left) - 4)
  bottom = Math.max(0, Math.floor(bottom) - 4)
  const width = Math.min(w, Math.ceil(right) + 4) - left
  const height = Math.min(h, Math.ceil(top) + 4) - bottom
  if (width > 0 && height > 0) return { left, bottom, width, height }
}

// A depth-only image of the target prevents seams at every joint, label
// or handle. Draw just its outer edge at the neighbouring model depth so
// a wall, the pilot or a foreground tree can still cover it.
export const outlineFragment = `#version 300 es
precision highp float;
uniform highp sampler2D silhouette;
uniform ivec4 bounds;
uniform int stroke;
uniform float clock, opacity;
uniform vec3 tint;
out vec4 pixel;
float sampleDepth(ivec2 p) {
  return texelFetch(silhouette,clamp(p,ivec2(0),bounds.zw-1),0).r;
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy)-bounds.xy;
  if(sampleDepth(p)<1.) discard;
  float d=1.;
  for(int i=0;i<4;i++){
    ivec2 u=ivec2(int(i<2),int(i>=2))*(i%2==0?1:-1);
    d=min(d,sampleDepth(p+u));
    d=min(d,sampleDepth(p+u+ivec2(-u.y,u.x)));
    if(stroke>1) d=min(d,sampleDepth(p+2*u));
  }
  if(d>=1.) discard;
  gl_FragDepth=d;
  float pulse=.5+.5*cos(clock*3.141593);
  pixel=vec4(tint*(.82+.27*pulse),opacity*(.76+.24*pulse));
}`
