import { defineConfig } from 'vite'
import cesium from 'vite-plugin-cesium'
import basicSsl from '@vitejs/plugin-basic-ssl'

// HTTPS so phones on the same Wi-Fi can use location and motion sensors (browsers require it).
export default defineConfig({
  plugins: [cesium(), ...(process.env.HTTPS ? [basicSsl()] : [])],
  build: { target: 'es2022', rollupOptions: { input: { main: 'index.html', phone: 'phone.html', verify: 'verify.html', optical: 'optical.html' } } },
  server: { host: true, proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: true, xfwd: true } } },
})
