import proj4 from "proj4";

const EPSG_5181 = "+proj=tmerc +lat_0=38 +lon_0=127 +k=1 +x_0=200000 +y_0=500000 +ellps=GRS80 +units=m +no_defs";

proj4.defs("EPSG:5181", EPSG_5181);

const SEOUL_BOUNDS = {
  minLat: 37.38,
  maxLat: 37.74,
  minLon: 126.72,
  maxLon: 127.24
};

export function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function convertSeoulTmToWgs84(x: number | null, y: number | null) {
  if (x == null || y == null) {
    return { latitude: null, longitude: null, valid: false };
  }

  try {
    const [longitude, latitude] = proj4("EPSG:5181", "WGS84", [x, y]);
    const valid =
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      latitude >= SEOUL_BOUNDS.minLat &&
      latitude <= SEOUL_BOUNDS.maxLat &&
      longitude >= SEOUL_BOUNDS.minLon &&
      longitude <= SEOUL_BOUNDS.maxLon;

    return { latitude, longitude, valid };
  } catch {
    return { latitude: null, longitude: null, valid: false };
  }
}
