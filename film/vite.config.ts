import { defineConfig, mergeConfig } from 'vite'
import app from '../vite.config.ts'

/** Builds the film pages together with the app they film. The app's own build does not include them. */
export default defineConfig((env) =>
  mergeConfig(app(env), {
    build: { target: 'esnext', emptyOutDir: false, rollupOptions: { input: ['index.html', 'film/opening.html', 'film/film.html'] } },
  }),
)
