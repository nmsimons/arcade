import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4183'

export default defineConfig({
  testDir: './tests/cloud', workers: 2, forbidOnly: !!process.env.CI,
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4183 --strictPort',
    url: baseURL, reuseExistingServer: false,
    env: {
      VITE_CLOUD_SESSIONS: 'true',
      VITE_GOOGLE_CLIENT_ID: 'arcade-browser-test.apps.googleusercontent.com',
      VITE_MICROSOFT_CLIENT_ID: '00000000-0000-4000-8000-000000000001',
    },
  },
})
