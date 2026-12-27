import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Both values are public by design: the publishable key only grants the `anon`
// role, and grants plus row level security decide what that role can reach.
export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, import.meta.dirname, 'AMPLIFY_BACKEND_'), ...process.env }
  return {
    plugins: [react()],
    worker: { format: 'es' },
    // Fonts come in about 120 small pieces; each must stay a file the browser can skip.
    build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 1100 },
    define: {
      'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(env.AMPLIFY_BACKEND_URL ?? ''),
      'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': JSON.stringify(
        env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? '',
      ),
    },
  }
})
