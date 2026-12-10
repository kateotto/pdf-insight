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

  // GitHub Pages can return a base path without a trailing slash.
  const basePath = process.env.PAGES_BASE_PATH || '/'
  return {
    base: basePath.endsWith('/') ? basePath : basePath + '/',
    server: { host: 'localhost', port: 5173, strictPort: true },
    plugins: [
      react(),
      viteStaticCopy({
        targets: [
          ...['cmaps', 'standard_fonts', 'wasm'].map((directory) => ({
            src: 'node_modules/pdfjs-dist/' + directory,
            dest: 'pdf-assets',
            rename: { stripBase: 2 },
          })),
          {
            src: [
              'node_modules/tesseract.js/dist/worker.min.js',
              'node_modules/tesseract.js/dist/worker.min.js.LICENSE.txt',
              'node_modules/tesseract.js/LICENSE.md',
            ],
            dest: 'ocr',
            rename: { stripBase: true },
          },
          {
            src: [
              'node_modules/tesseract.js-core/tesseract-core*-lstm.wasm.js',
              'node_modules/tesseract.js-core/LICENSE',
            ],
            dest: 'ocr/core',
            rename: { stripBase: true },
          },
          ...['eng', 'pol'].map((language) => ({
            src: `node_modules/@tesseract.js-data/${language}/4.0.0_best_int/${language}.traineddata.gz`,
            dest: 'ocr/lang',
            rename: { stripBase: 4 },
          })),
        ],
      }),
    ],
  }
})
