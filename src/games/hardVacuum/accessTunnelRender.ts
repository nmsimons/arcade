import { OUTER_LOCK, outerLockProgress } from './campaignWorld'
import { drawGateObject } from './gateRender'

/** Only the physical lock occupies the flight plane. */
export function drawAccessTunnel(ctx: CanvasRenderingContext2D, departing: boolean) {
  drawGateObject(ctx,OUTER_LOCK,outerLockProgress(departing))
}
