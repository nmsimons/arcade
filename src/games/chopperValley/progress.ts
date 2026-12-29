import { getPlatform } from '../../platform/runtime.ts'

// The arcade already has Blackwood summers in its Chromium profile. Leave
// those in place. Only the standalone title uses portable save files.
export function valleyProgress() {
  const platform = getPlatform()
  return platform.standalone ? platform.storage() : localStorage
}
