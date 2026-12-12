import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import maplibregl from 'maplibre-gl'
import { RouterProvider } from 'react-router-dom'
import { cogProtocol, setColorFunction } from '@geomatico/maplibre-cog-protocol'
import { router } from './routes'
// Self-hosted Montserrat (no external CDN request). Weights: regular → bold.
import '@fontsource/montserrat/400.css'
import '@fontsource/montserrat/500.css'
import '@fontsource/montserrat/600.css'
import '@fontsource/montserrat/700.css'
// Design tokens (CSS variables) must load once, before the Tailwind layers.
import './styles/design-tokens.css'
import './index.css'
import 'maplibre-gl/dist/maplibre-gl.css'

// Dev preview of the locally staged 2025 classification COG. The custom palette
// uses the allbands class codes: 1 Forest, 2 Karst proxy, 3 Quarry,
// 4 Agriculture, 5 Urban, 6 Other; -9999/background stays transparent.
maplibregl.addProtocol('cog', cogProtocol)
const classColors: Record<number, [number, number, number]> = {
  1: [144, 238, 144], // Forest
  2: [0, 100, 0],     // Karst forest proxy
  3: [255, 0, 0],     // Quarry
  4: [255, 255, 0],   // Agriculture
  5: [255, 140, 0],   // Urban / buildings
  6: [128, 128, 128], // Other
}
for (let year = 2017; year <= 2025; year += 1) {
  const cogUrl = `${window.location.origin}/rasters/landcover_${year}.tif`
  setColorFunction(cogUrl, (pixel, color, metadata) => {
    const code = Math.round(pixel[0])
    if (!Number.isFinite(code) || pixel[0] === metadata.noData || code < 1 || code > 6) {
      color.set([0, 0, 0, 0])
      return
    }
    color.set([...classColors[code], 210])
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
