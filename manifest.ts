import type { ManifestOptions } from "vite-plugin-pwa";

const manifest: Partial<ManifestOptions> = {
  name: "할일 체크",
  short_name: "할일 체크",
  lang: "ko",
  id: "./",
  display: "standalone",
  scope: "./",
  start_url: "./",
  theme_color: "#7764E8",
  background_color: "#171D34",
  description: "회원 전용 할일 체크 · 남은 할일 숫자 · 달력 · 마감 알림",
  categories: ["productivity", "utilities", "lifestyle"],
  edge_side_panel: {
    preferred_width: 500,
  },
  file_handlers: [
    {
      action: "./transfer",
      accept: {
        "application/json": [".json"],
      },
    },
  ],
  icons: [
    {
      src: "logo192.png",
      sizes: "192x192",
      type: "image/png",
    },
    {
      src: "logo256.png",
      sizes: "256x256",
      type: "image/png",
    },
    {
      src: "logo384.png",
      sizes: "384x384",
      type: "image/png",
    },
    {
      src: "logo512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "any",
    },
    {
      src: "pwa/logoMaskable.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
  ],
  shortcuts: [
    {
      name: "할일 추가",
      url: "./add",
      icons: [{ src: "pwa/add.png", sizes: "192x192", type: "image/png" }],
    },
    {
      name: "달력",
      url: "./calendar",
      icons: [{ src: "pwa/categories.png", sizes: "192x192", type: "image/png" }],
    },
  ],
};
export default manifest;
