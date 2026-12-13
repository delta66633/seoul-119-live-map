import {defineConfig} from "vite"
import react from "@vitejs/plugin-react"
export default defineConfig({base:"/seoul-119-live-map/", plugins:[react()],build:{rollupOptions:{output:{manualChunks:{atlas:["leaflet","proj4"],ui:["react","react-dom"]}}}}})
