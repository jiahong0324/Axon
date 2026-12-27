import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

function nonBlockingEntryCssPlugin() {
  return {
    name: 'non-blocking-entry-css',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return html.replace(
          /<link\s+rel="stylesheet"([^>]*?)href="(\/assets\/[^"]+\.css)"([^>]*?)>/g,
          (_match, before, href, after) => {
            const attrs = `${before}${after}`.trim()
            const attrStr = attrs ? ` ${attrs}` : ''
            return [
              `<link rel="preload" as="style"${attrStr} href="${href}">`,
              `<link rel="stylesheet"${attrStr} href="${href}" media="print" data-app-css="true">`,
              `<noscript><link rel="stylesheet"${attrStr} href="${href}"></noscript>`
            ].join('\n    ')
          }
        )
      }
    }
  }
}

export default defineConfig({
  plugins: [react(), nonBlockingEntryCssPlugin()],
  server: { historyApiFallback: true },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (id.includes('react-dom') || id.includes('react-router') || /node_modules[\\/]react[\\/]/.test(id)) {
            return 'vendor-react'
          }
          if (id.includes('@supabase')) {
            return 'vendor-supabase'
          }
          if (id.includes('framer-motion')) {
            return 'vendor-motion'
          }
          if (id.includes('katex')) {
            return 'vendor-katex'
          }
        }
      }
    }
  }
})
