import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// En mode "demo", on fabrique un aperçu en un seul fichier HTML (données d'exemple).
export default defineConfig(({ mode }) => ({
  plugins: [preact(), ...(mode === 'demo' ? [viteSingleFile()] : [])],
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(process.env.APP_VERSION || '1.0.0-dev'),
    __APP_BUILD__: JSON.stringify(Number(process.env.APP_BUILD || 0)),
  },
}))
