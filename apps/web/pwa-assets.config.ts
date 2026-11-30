import {
  defineConfig,
  minimal2023Preset as preset,
} from '@vite-pwa/assets-generator/config'

// Generates the PWA icons from the favicon. Run it again after the favicon changes:
//   npm run icons -w @pomodoro/web
// The output goes to public/ and is committed, so the build does not depend on it.

// The page background (Tailwind's emerald-50), so the icons match the app.
const background = '#ecfdf5'

export default defineConfig({
  headLinkOptions: {
    preset: '2023',
  },
  preset: {
    ...preset,
    // Android crops maskable icons to a circle or squircle, so keep the panda
    // inside the safe zone and fill the rest with the background color.
    maskable: {
      ...preset.maskable,
      padding: 0.3,
      resizeOptions: { background },
    },
    // iOS shows a black square behind transparent icons, so give it a background.
    apple: {
      ...preset.apple,
      padding: 0.3,
      resizeOptions: { background },
    },
  },
  images: ['public/favicon.svg'],
})
