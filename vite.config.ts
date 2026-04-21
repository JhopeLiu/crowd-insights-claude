import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// GitHub Pages 部署在 https://<user>.github.io/<repo>/ 子路径下，build 时需要 base
// dev 时保持 '/' 根路径，不影响 5174/5175 本地访问
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/crowd-insights-claude/' : '/',
  plugins: [react(), tailwindcss()],
}))
