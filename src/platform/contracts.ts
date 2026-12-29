export type KeyStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> & { readonly workspaceLock?: string }

export interface PlatformServices {
  kind: 'web' | 'desktop'
  standalone?: 'chopper-valley'
  steam?: 'connected' | 'local'
  steamPanel?: (panel: 'achievements' | 'bindings') => Promise<boolean>
  interrupted?: () => boolean
  onResume?: (callback: () => void) => () => void
  accounts: boolean
  storage(): KeyStorage
  toggleFullscreen(): Promise<void>
  quit?: () => Promise<void>
}

export interface DesktopBridge {
  steam?: PlatformServices['steam']
  steamPanel: NonNullable<PlatformServices['steamPanel']>
  onInterruption(handler: (blocked: boolean) => void): () => void
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  toggleFullscreen(): Promise<void>
  quit(): Promise<void>
}

declare global {
  interface Window { arcadeDesktop?: DesktopBridge }
}
