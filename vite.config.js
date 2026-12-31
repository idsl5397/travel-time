import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import {VitePWA} from "vite-plugin-pwa";

// https://vite.dev/config/
export default defineConfig({
  // Windows 的命令列工具當掉時會留下這種檔案，監看它會讓開發伺服器停掉
  server: { watch: { ignored: ["**/*.stackdump"] } },
  plugins: [
      react()
  ,
      VitePWA({
          registerType: "autoUpdate",
          includeAssets: [
              "icon-192.png",
              "icon-512.png",
              "icon-1024.png",
              "apple-touch-icon.png",
              "logo.png",
              "logo-cat.svg",
          ],
          workbox: {
              // 中文字型檔案多，用到才下載，之後離線也能用
              runtimeCaching: [{
                  urlPattern: ({ request }) => request.destination === "font",
                  handler: "CacheFirst",
                  options: { cacheName: "fonts", expiration: { maxEntries: 150 } },
              }],
          },
          manifest: {
              name: "旅遊小工具",
              short_name: "旅遊小工具",
              description: "排行程、看地圖、收行李",
              theme_color: "#dff1f6",
              background_color: "#dff1f6",
              display: "standalone",
              start_url: "/",
              icons: [
                  {
                      src: "/icon-192.png",
                      sizes: "192x192",
                      type: "image/png",
                  },
                  {
                      src: "/icon-512.png",
                      sizes: "512x512",
                      type: "image/png",
                  },
                  {
                      src: "/icon-1024.png",
                      sizes: "1024x1024",
                      type: "image/png",
                      purpose: "maskable",
                  }
              ],
          },
      }),
  ],
})
