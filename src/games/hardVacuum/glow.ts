type Context = CanvasRenderingContext2D

// Keep the original shadow renderer available for comparisons and for
// non-browser recording contexts. Never require storage to be accessible.
function preferVectors() {
  if (typeof window === 'undefined') return false
  const override = new URLSearchParams(window.location.search).get('glow')
  if (override) return override !== 'shadow'
  try { return window.localStorage.getItem('hard-vacuum:glow') !== 'shadow' }
  catch { return true }
}
const vectors = preferVectors()
export const vectorGlow = (ctx: Context) => vectors && !!ctx.canvas?.ownerDocument

export function deviceScale(ctx: Context) {
  const m = ctx.getTransform()
  return Math.hypot(m.a,m.b) || 1
}

/** A cross-section through a thin illuminated line is approximately Gaussian.
 * Nested strokes integrate that light in device pixels. Keep the path,
 * occlusion, transform, clip and sharp centre of the original vector drawing. */
function halo(ctx: Context, blur: number, color: Context['strokeStyle'], opacity: number, scale: number, filled = false) {
  if (blur < .5) return
  const width = ctx.lineWidth
  const sigma = blur / (2 * scale)
  // Convolution with a line of finite thickness adds the variance of a box.
  const spread = Math.sqrt(sigma*sigma + width*width/12)
  const strength = ctx.globalAlpha * opacity * (filled ? .48 : Math.min(1, width / (2.5 * spread)))
  if (strength < .002) return
  ctx.save()
  ctx.shadowBlur = 0
  ctx.strokeStyle = color
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  // A narrow aura needs only one extra stroke. Fade in the feathered
  // shoulders as a pulse widens, without a visible change of band.
  const wide = Math.min(1, Math.max(0, blur-4))
  if (wide > 0) {
    ctx.lineWidth = 4.8 * spread
    ctx.globalAlpha = strength * .15 * wide
    ctx.stroke()
    ctx.lineWidth = 1.9 * spread
    ctx.globalAlpha = strength * .32 * wide
    ctx.stroke()
    ctx.lineWidth = 1.2 * spread
    ctx.globalAlpha = strength * .30 * wide
    ctx.stroke()
  }
  ctx.lineWidth = (2.65 + .45*wide) * spread
  ctx.globalAlpha = strength * (.83 - .53*wide)
  ctx.stroke()
  ctx.restore()
}

/** Smooth falloff for small round lights. The path remains intact for the
 * subsequent fill or stroke, and the sprite never extends outside its clip. */
export function lightPool(ctx: Context, x: number, y: number, radius: number, rgb: string, strength: number) {
  const falloff = ctx.createRadialGradient(x,y,0,x,y,radius)
  falloff.addColorStop(0, `rgba(${rgb},${strength})`)
  falloff.addColorStop(.4, `rgba(${rgb},${strength*.5})`)
  falloff.addColorStop(.72, `rgba(${rgb},${strength*.12})`)
  falloff.addColorStop(1, `rgba(${rgb},0)`)
  ctx.save()
  ctx.shadowBlur = 0
  ctx.fillStyle = falloff
  ctx.fillRect(x-radius,y-radius,radius*2,radius*2)
  ctx.restore()
}

/** The projected web of mineral edges covers a roughly circular area.
 * Use its edge density and the current blur radius to spread the glow
 * under the mesh. Keep the exact outlines on top. */
export function mineralStroke(ctx: Context, radius: number, rgb: string, intensity: number, blur: number, scale: number) {
  if (!blur) { ctx.stroke(); return }
  if (!vectorGlow(ctx)) {
    ctx.shadowBlur = blur
    ctx.shadowColor = `rgba(${rgb},${intensity})`
    ctx.stroke()
    return
  }
  const sigma = blur/(2*scale)
  const extent = radius + sigma * 2.6
  const falloff = ctx.createRadialGradient(0,0,Math.max(0,radius-sigma*2),0,0,extent)
  const peak = intensity * Math.min(.82,ctx.lineWidth*3.3/Math.max(radius,sigma*2))
  falloff.addColorStop(0,`rgba(${rgb},${peak})`)
  falloff.addColorStop(.24,`rgba(${rgb},${peak*.92})`)
  falloff.addColorStop(.45,`rgba(${rgb},${peak*.43})`)
  falloff.addColorStop(.74,`rgba(${rgb},${peak*.07})`)
  falloff.addColorStop(1,`rgba(${rgb},0)`)
  ctx.save()
  ctx.fillStyle = falloff
  ctx.fillRect(-extent,-extent,extent*2,extent*2)
  ctx.restore()
  ctx.stroke()
}

export function glowStroke(ctx: Context, opacity = 1, color?: Context['strokeStyle']) {
  const blur = ctx.shadowBlur
  if (!blur || !vectorGlow(ctx)) { ctx.stroke(); return }
  ctx.shadowBlur = 0
  halo(ctx,blur,color ?? ctx.shadowColor,opacity,deviceScale(ctx))
  ctx.stroke()
  ctx.shadowBlur = blur
}

export function glowFill(ctx: Context) {
  const blur = ctx.shadowBlur
  if (!blur || !vectorGlow(ctx)) { ctx.fill(); return }
  ctx.shadowBlur = 0
  halo(ctx,blur,ctx.shadowColor,1,deviceScale(ctx),true)
  ctx.fill()
  ctx.shadowBlur = blur
}

// The shared model painter emits paths and sets shadow styles on a Canvas
// context. Adapt only its glow operations here, without patching the real
// context, its prototype, or the renderer used by other games.
const modelContexts = new WeakMap<Context, Context>()
const simpleContexts = new WeakMap<Context, Context>()
export function modelInk(ctx: Context, simple: boolean): Context {
  if (!vectorGlow(ctx)) return ctx
  const contexts = simple ? simpleContexts : modelContexts
  const cached = contexts.get(ctx)
  if (cached) return cached

  let blur = 0, color = '', scale = 1, opacity = 1
  const painter = {
    beginPath: ctx.beginPath.bind(ctx),
    moveTo: ctx.moveTo.bind(ctx),
    lineTo: ctx.lineTo.bind(ctx),
    closePath: ctx.closePath.bind(ctx),
    translate: ctx.translate.bind(ctx),
    restore: ctx.restore.bind(ctx),
    set lineJoin(value: CanvasLineJoin) { ctx.lineJoin = value },
    set lineWidth(value: number) { ctx.lineWidth = value },
    set fillStyle(value: Context['fillStyle']) { ctx.fillStyle = value },
    set strokeStyle(value: Context['strokeStyle']) {
      ctx.strokeStyle = value
      opacity = typeof value === 'string' && value.startsWith('rgba(')
        ? Number(value.slice(value.lastIndexOf(',')+1,-1)) : 1
    },
    set shadowBlur(value: number) { blur = value },
    set shadowColor(value: string) { color = value },
    save() { scale = deviceScale(ctx); ctx.save(); ctx.shadowBlur = 0; blur = 0; opacity = 1 },
    stroke() {
      // Short segments on a flashing chassis emit less light than a long
      // continuous wire. Cap the area of their overlapping end caps.
      if (blur) halo(ctx,blur,color,opacity*Math.min(1,(simple ? 15.5 : 2.5*scale+3.5)/blur),scale)
      ctx.stroke()
    },
    fill() {
      if (blur) halo(ctx,blur,color,1,scale,true)
      ctx.fill()
    },
  }
  // Keep the hot path as direct method calls. If the shared painter
  // starts using another Canvas operation, delegate it to the native context.
  const fallback = new Proxy(ctx,{
    get(target,key) {
      const value = Reflect.get(target,key)
      return typeof value === 'function' ? value.bind(target) : value
    },
    set: (target,key,value) => Reflect.set(target,key,value),
  })
  const ink = Object.setPrototypeOf(painter,fallback) as Context
  contexts.set(ctx,ink)
  return ink
}
