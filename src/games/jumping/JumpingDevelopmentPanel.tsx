import { KeyboardDialog } from '../hardVacuum/KeyboardDialog'
import { PerformancePanel } from './PerformancePanel'
import type { PerformanceSnapshot } from './performanceMonitor'
import { useNavigate } from 'react-router-dom'
import { LAB_PATH } from '../../branding/lab'
import type { DisplayPixelSize } from '../artPixels'

const pixelSizeLabel = (size: DisplayPixelSize) => size ? `${size}×` : 'Auto (default)'

export function JumpingDevelopmentPanel({ onClose, showPerformance, onPerformanceChange, snapshot, performanceMode, onPerformanceModeChange, reducedResolution, artPixelSize, onArtPixelSizeChange }: {
  onClose: () => void
  showPerformance: boolean; onPerformanceChange: (value: boolean) => void; snapshot: PerformanceSnapshot | null
  performanceMode: boolean; onPerformanceModeChange: (value: boolean) => void; reducedResolution: boolean
  artPixelSize: DisplayPixelSize; onArtPixelSizeChange: () => void
}) {
  const navigate = useNavigate()
  return <KeyboardDialog label="Developer panel" focusKey="jumping-development" onClose={onClose} className="jumping-overlay jumping-dialog-overlay jumping-development-overlay">
    <div className="jumping-dialog-panel jumping-development" data-controller-scroll>
      <header className="jumping-dialog-heading">
        <p className="jumping-eyebrow">L.A.B. EXPERIMENTS · DEVELOPMENT</p>
        <h2>Developer panel.</h2>
        <p>Gameplay pauses while this panel is open.</p>
      </header>
      <div className="jumping-dialog-body" data-controller-scroll>
        <div className="jumping-dialog-actions">
          <button data-initial-focus role="switch" aria-checked={showPerformance} aria-label="Performance monitor" onClick={() => onPerformanceChange(!showPerformance)}>Performance monitor <span>{showPerformance ? 'On' : 'Off'}</span></button>
          <button role="switch" aria-checked={performanceMode} aria-label="Performance mode" aria-describedby="jumping-performance-mode-help" onClick={() => onPerformanceModeChange(!performanceMode)}>Performance mode <span>{performanceMode ? 'On' : 'Off'}</span></button>
        </div>
        <p id="jumping-performance-mode-help" className="jumping-performance-mode-help">{performanceMode
          ? `${reducedResolution ? 'Rendering resolution is reduced and water surface effects are off for this run.' : 'Full quality is on. After two seconds below 35 FPS, rendering resolution drops and water surface effects turn off for this run.'} Restart or turn this mode off to restore full quality.`
          : 'Full quality. Enable to reduce rendering resolution and turn off water surface effects during sustained low frame rates.'}</p>
        <div className="jumping-dialog-actions">
          <button aria-label={`Pixel size: ${pixelSizeLabel(artPixelSize)}`} aria-describedby="jumping-pixel-size-help" onClick={onArtPixelSizeChange}>Pixel size <span>{pixelSizeLabel(artPixelSize)}</span></button>
        </div>
        <p id="jumping-pixel-size-help" className="jumping-performance-mode-help">{artPixelSize
          ? `Each art pixel is ${artPixelSize}×${artPixelSize} device pixels (or coarser, if Performance mode has reduced this run). Kept between visits on this browser.`
          : 'Auto aims for two CSS pixels per art pixel and follows your display. Press to choose 1× through 4× device pixels. Screen lettering keeps its size.'}</p>
        {showPerformance && <PerformancePanel snapshot={snapshot} paused />}
        <div className="jumping-dialog-actions"><button onClick={() => navigate(`${LAB_PATH}/model-review`)}>Player model review ↗</button></div>
      </div>
      <div className="jumping-dialog-actions jumping-pause-destinations">
        <button onClick={onClose} aria-keyshortcuts="` Escape">Close <kbd>` / Esc</kbd></button>
      </div>
    </div>
  </KeyboardDialog>
}
