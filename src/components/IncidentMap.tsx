import { useEffect, useMemo, useRef, useState } from "react";
import Map, { Layer, NavigationControl, Source, type MapLayerMouseEvent, type MapRef } from "react-map-gl/maplibre";
import type { Feature, FeatureCollection, Point } from "geojson";
import { Crosshair, LocateFixed } from "lucide-react";
import type { Incident } from "../lib/types";
import { darkRasterStyle, seoulCenter } from "../lib/mapStyle";
import { typeTone } from "../lib/incidents";
import { useUiStore } from "../lib/store";

type Props = {
  incidents: Incident[];
};

type IncidentFeatureProps = {
  id: string;
  type: string;
  glyph: string;
  status: string;
  selected: boolean;
};

type UserLocation = {
  latitude: number;
  longitude: number;
  accuracy: number;
};

const TYPE_COLOR = {
  화재: "#ff493f",
  구조: "#9b6cff",
  구급: "#40ff70",
  기타: "#ffcb4d"
} as const;

const TYPE_GLYPH = {
  화재: "▲",
  구조: "◆",
  구급: "+",
  기타: "■"
} as const;

export function IncidentMap({ incidents }: Props) {
  const mapRef = useRef<MapRef | null>(null);
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [locationMessage, setLocationMessage] = useState("");
  const selectedIncidentId = useUiStore((state) => state.selectedIncidentId);
  const markerPulse = useUiStore((state) => state.markerPulse);
  const reducedMotion = useUiStore((state) => state.reducedMotion);
  const setSelectedIncident = useUiStore((state) => state.setSelectedIncident);

  const validIncidents = useMemo(() => incidents.filter((incident) => incident.geo.valid), [incidents]);

  const collection = useMemo<FeatureCollection<Point, IncidentFeatureProps>>(
    () => ({
      type: "FeatureCollection",
      features: validIncidents.map<Feature<Point, IncidentFeatureProps>>((incident) => ({
        type: "Feature",
        properties: {
          id: incident.id,
          type: incident.type,
          glyph: TYPE_GLYPH[incident.type],
          status: incident.status,
          selected: incident.id === selectedIncidentId
        },
        geometry: {
          type: "Point",
          coordinates: [incident.geo.longitude!, incident.geo.latitude!]
        }
      }))
    }),
    [selectedIncidentId, validIncidents]
  );

  const selectedIncident = useMemo(
    () => validIncidents.find((incident) => incident.id === selectedIncidentId),
    [selectedIncidentId, validIncidents]
  );
  const userLocationCollection = useMemo<FeatureCollection<Point>>(
    () => ({
      type: "FeatureCollection",
      features: userLocation
        ? [
            {
              type: "Feature",
              properties: {},
              geometry: {
                type: "Point",
                coordinates: [userLocation.longitude, userLocation.latitude]
              }
            }
          ]
        : []
    }),
    [userLocation]
  );

  useEffect(() => {
    if (!selectedIncident?.geo.valid) return;
    mapRef.current?.flyTo({
      center: [selectedIncident.geo.longitude!, selectedIncident.geo.latitude!],
      zoom: Math.max(mapRef.current.getZoom(), 13.4),
      duration: reducedMotion ? 0 : 900,
      essential: true
    });
  }, [reducedMotion, selectedIncident]);

  function handleMapClick(event: MapLayerMouseEvent) {
    const feature = event.features?.[0];
    const id = feature?.properties?.id as string | undefined;
    if (!id) return;
    setSelectedIncident(id, "detail");
  }

  function flyToUserLocation() {
    if (!navigator.geolocation) {
      setLocationMessage("위치 사용 불가");
      return;
    }

    setLocationMessage("위치 확인중");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextLocation = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy
        };
        setUserLocation(nextLocation);
        setLocationMessage("내 위치");
        mapRef.current?.flyTo({
          center: [nextLocation.longitude, nextLocation.latitude],
          zoom: Math.max(mapRef.current.getZoom(), 14),
          duration: reducedMotion ? 0 : 700,
          essential: true
        });
      },
      (error) => {
        setLocationMessage(error.code === error.PERMISSION_DENIED ? "위치 권한 필요" : "위치 확인 실패");
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 }
    );
  }

  return (
    <section className="map-shell" aria-label="실시간 사건 지도">
      <Map
        ref={mapRef}
        initialViewState={seoulCenter}
        mapStyle={darkRasterStyle}
        minZoom={9.2}
        maxZoom={16.5}
        interactiveLayerIds={["incident-hit-area"]}
        onClick={handleMapClick}
        attributionControl={false}
        reuseMaps
      >
        <Source id="incidents" type="geojson" data={collection}>
          <Layer
            id="incident-pulse"
            type="circle"
            paint={{
              "circle-radius": ["case", ["get", "selected"], 24, 16],
              "circle-color": [
                "match",
                ["get", "type"],
                "화재",
                TYPE_COLOR.화재,
                "구조",
                TYPE_COLOR.구조,
                "구급",
                TYPE_COLOR.구급,
                TYPE_COLOR.기타
              ],
              "circle-opacity": markerPulse && !reducedMotion ? ["case", ["get", "selected"], 0.22, 0.12] : 0.08,
              "circle-blur": 0.3,
              "circle-stroke-width": ["case", ["get", "selected"], 2, 0],
              "circle-stroke-color": "#ffffff"
            }}
          />
          <Layer
            id="incident-core"
            type="circle"
            filter={["==", ["get", "type"], "구급"]}
            paint={{
              "circle-radius": ["case", ["get", "selected"], 9, 6],
              "circle-color": [
                "match",
                ["get", "type"],
                "화재",
                TYPE_COLOR.화재,
                "구조",
                TYPE_COLOR.구조,
                "구급",
                TYPE_COLOR.구급,
                TYPE_COLOR.기타
              ],
              "circle-opacity": 0.95,
              "circle-stroke-width": 2,
              "circle-stroke-color": ["case", ["get", "selected"], "#ffffff", "#06111b"]
            }}
          />
          {(["화재", "구조", "기타"] as const).map((type) => (
            <Layer
              key={type}
              id={`incident-${type}`}
              type="symbol"
              filter={["==", ["get", "type"], type]}
              layout={{
                "text-field": TYPE_GLYPH[type],
                "text-size": ["case", ["get", "selected"], 24, 18],
                "text-font": ["Open Sans Bold"],
                "text-allow-overlap": true,
                "text-ignore-placement": true
              }}
              paint={{
                "text-color": TYPE_COLOR[type],
                "text-opacity": 0.98,
                "text-halo-color": ["case", ["get", "selected"], "#ffffff", "#06111b"],
                "text-halo-width": ["case", ["get", "selected"], 2.8, 2]
              }}
            />
          ))}
          <Layer
            id="incident-medical-label"
            type="symbol"
            filter={["==", ["get", "type"], "구급"]}
            layout={{
              "text-field": "+",
              "text-size": ["case", ["get", "selected"], 16, 12],
              "text-font": ["Open Sans Bold"],
              "text-allow-overlap": true,
              "text-ignore-placement": true
            }}
            paint={{
              "text-color": "#06111b",
              "text-halo-color": "rgba(255,255,255,0.66)",
              "text-halo-width": 0.7
            }}
          />
          <Layer
            id="incident-hit-area"
            type="circle"
            paint={{
              "circle-radius": 22,
              "circle-color": "#ffffff",
              "circle-opacity": 0
            }}
          />
        </Source>
        <Source id="user-location" type="geojson" data={userLocationCollection}>
          <Layer
            id="user-location-accuracy"
            type="circle"
            paint={{
              "circle-radius": 34,
              "circle-color": "#2cc9ff",
              "circle-opacity": 0.16,
              "circle-stroke-color": "#bff3ff",
              "circle-stroke-width": 1.5,
              "circle-stroke-opacity": 0.72
            }}
          />
          <Layer
            id="user-location-core"
            type="circle"
            paint={{
              "circle-radius": 8,
              "circle-color": "#2cc9ff",
              "circle-opacity": 1,
              "circle-stroke-color": "#ffffff",
              "circle-stroke-width": 3
            }}
          />
        </Source>
        <NavigationControl position="bottom-right" showCompass={false} />
      </Map>

      <div className="map-grid-overlay" aria-hidden="true" />
      <div className="map-vignette" aria-hidden="true" />

      <div className="map-controls">
        <button aria-label="현재 위치 보기" className="icon-btn" onClick={flyToUserLocation}>
          <LocateFixed size={19} />
        </button>
        <button aria-label="서울 중심 이동" className="icon-btn" onClick={() => mapRef.current?.flyTo(seoulCenter)}>
          <Crosshair size={19} />
        </button>
      </div>
      {locationMessage ? <div className="location-status">{locationMessage}</div> : null}

      {selectedIncident ? (
        <div className={`map-callout ${typeTone(selectedIncident.type).className}`}>
          <span>{typeTone(selectedIncident.type).icon}</span>
          <strong>{selectedIncident.type}</strong>
          <em>{selectedIncident.status}</em>
          <small>{selectedIncident.address1}</small>
        </div>
      ) : null}

    </section>
  );
}
