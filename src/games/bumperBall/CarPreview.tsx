import { useLayoutEffect, useRef } from 'react'
import type { Opponent } from './ai'
import { createVehicleAppearance } from './appearance'
import type { PlayerCar } from './cars'
import { drawVehicle } from './render'

export function CarPreview({ car }: { car: PlayerCar | Opponent }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const opponent = typeof car === 'string' ? car : undefined
  const { chassis, paint } = typeof car === 'string' ? {} : car
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.save()
    // Leave room for the tires on a diagonal and the shadow below and right.
    ctx.scale(6, 6)
    drawVehicle(ctx, {
      pos: { x: 22, y: 20 }, vel: { x: 0, y: 0 }, angle: -.35, wheelAngle: 0, side: opponent ? 'left' : 'right',
    }, 0, createVehicleAppearance(), false, 0, opponent, chassis && paint ? { chassis, paint } : undefined)
    ctx.restore()
  }, [chassis, paint, opponent])
  return <canvas ref={ref} width="288" height="252" aria-hidden="true" />
}
