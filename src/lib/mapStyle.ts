import type { StyleSpecification } from "maplibre-gl";

export const seoulCenter = {
  latitude: 37.5665,
  longitude: 126.978,
  zoom: 10.2
};

export const darkRasterStyle: StyleSpecification = {
  version: 8,
  glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
  sources: {
    cartoDark: {
      type: "raster",
      tiles: [
        "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
        "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
        "https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png"
      ],
      tileSize: 256,
      attribution: "© OpenStreetMap © CARTO"
    }
  },
  layers: [
    {
      id: "carto-dark",
      type: "raster",
      source: "cartoDark",
      paint: {
        "raster-opacity": 0.96,
        "raster-brightness-min": 0.16,
        "raster-brightness-max": 1,
        "raster-contrast": 0.05,
        "raster-saturation": -0.12
      }
    }
  ]
};
