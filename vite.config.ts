import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteStaticCopy } from 'vite-plugin-static-copy'

export default defineConfig(({ command }) => {
  if (command === 'build' && process.env.PAGES_DEPLOYMENT === 'true') {
    const url = URL.parse(process.env.VITE_API_URL ?? '')
    if (
      url?.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new Error(
        'Ustaw VITE_API_URL na publiczny adres API HTTPS przed publikacją na GitHub Pages.',
      )
    }
  }

  return {
    base: process.env.PAGES_BASE_PATH || '/',
    server: { host: 'localhost', port: 5173, strictPort: true },
    plugins: [
      react(),
      viteStaticCopy({
        targets: ['cmaps', 'standard_fonts', 'wasm'].map((directory) => ({
          src: 'node_modules/pdfjs-dist/' + directory,
          dest: 'pdf-assets',
          rename: { stripBase: 2 },
        })),
      }),
    ],
  }
})
