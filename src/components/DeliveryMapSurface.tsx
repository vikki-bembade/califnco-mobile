'use dom';

import { useEffect, useRef, useState } from "react";
import {
  isDeliveryMapLocation,
  type DeliveryMapLocation,
} from "../types/deliveryMapLocation";

type Props = {
  initialLocation: DeliveryMapLocation | null;
  onLocationChange: (location: DeliveryMapLocation) => Promise<void>;
  dom?: import("expo/dom").DOMProps;
};

const DEFAULT_CENTER: DeliveryMapLocation = {
  latitude: 20.5937,
  longitude: 78.9629,
};

export default function DeliveryMapSurface({
  initialLocation,
  onLocationChange,
}: Props) {
  const mapElementRef = useRef<HTMLDivElement | null>(null);
  const [mapError, setMapError] = useState(false);

  useEffect(() => {
    const center = isDeliveryMapLocation(initialLocation)
      ? initialLocation
      : DEFAULT_CENTER;
    const initialZoom = isDeliveryMapLocation(initialLocation) ? 16 : 5;
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    document.head.appendChild(stylesheet);

    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.async = true;
    document.body.appendChild(script);

    let active = true;
    let userHasInteracted = false;
    let map: any;
    let resizeTimeout: ReturnType<typeof setTimeout> | undefined;

    const reportMapCenter = async () => {
      if (!map || !active || !userHasInteracted) return;
      const location = map.getCenter();
      const roundedLocation: DeliveryMapLocation = {
        latitude: Number(location.lat.toFixed(6)),
        longitude: Number(location.lng.toFixed(6)),
      };
      try {
        await onLocationChange(roundedLocation);
      } catch {
        // Keep map interaction available if the native bridge is unavailable.
      }
    };

    const initializeMap = () => {
      if (!active || !mapElementRef.current) return;

      const leaflet = (window as Window & { L?: any }).L;
      if (!leaflet) {
        setMapError(true);
        return;
      }

      map = leaflet.map(mapElementRef.current, {
        center: [center.latitude, center.longitude],
        zoom: initialZoom,
        minZoom: 3,
        maxZoom: 19,
        zoomControl: true,
      });

      leaflet
        .tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
        })
        .addTo(map);

      map.on("moveend", reportMapCenter);
      map.on("zoomend", reportMapCenter);
      map.on("dragstart", () => {
        userHasInteracted = true;
      });
      map.on("zoomstart", () => {
        userHasInteracted = true;
      });
      map.whenReady(() => {
        resizeTimeout = setTimeout(() => map?.invalidateSize(), 250);
      });
    };

    script.onload = initializeMap;
    script.onerror = () => {
      if (active) setMapError(true);
    };

    return () => {
      active = false;
      script.onload = null;
      script.onerror = null;
      script.remove();
      stylesheet.remove();
      if (resizeTimeout) clearTimeout(resizeTimeout);
      if (map) map.remove();
    };
  }, [initialLocation, onLocationChange]);

  return (
    <div className="map-shell">
      <style>{`
        html, body, #root { width: 100%; height: 100%; margin: 0; overflow: hidden; }
        .map-shell { position: relative; width: 100%; height: 100%; min-height: 280px; background: #e8eef3; }
        .leaflet-map { position: absolute; inset: 0; z-index: 1; background: #e8eef3; }
        .map-instruction { position: absolute; z-index: 600; top: 10px; left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100% - 96px); padding: 8px 12px; border-radius: 18px; background: rgba(255,255,255,.96); color: #17324d; box-shadow: 0 2px 8px rgba(15,23,42,.18); font: 600 13px system-ui, sans-serif; text-align: center; pointer-events: none; }
        .map-center-marker { position: absolute; z-index: 500; top: 50%; left: 50%; width: 28px; height: 28px; transform: translate(-50%, -50%); border: 3px solid #fff; border-radius: 50%; background: #0877c9; box-shadow: 0 2px 9px rgba(15,23,42,.45); pointer-events: none; }
        .map-center-marker::before, .map-center-marker::after { content: ''; position: absolute; background: #0877c9; }
        .map-center-marker::before { left: 50%; top: -12px; width: 2px; height: 8px; transform: translateX(-50%); }
        .map-center-marker::after { left: 50%; bottom: -12px; width: 2px; height: 8px; transform: translateX(-50%); }
        .map-loading, .map-error { position: absolute; z-index: 700; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 80%; padding: 14px; border-radius: 10px; background: #fff; color: #334155; font: 14px system-ui, sans-serif; text-align: center; box-shadow: 0 2px 10px rgba(15,23,42,.16); }
        .leaflet-control-attribution { font-size: 10px !important; }
      `}</style>
      <div className="leaflet-map" ref={mapElementRef} />
      <div className="map-instruction">Move the map under the pin</div>
      <div className="map-center-marker" aria-hidden="true" />
      {mapError ? (
        <div className="map-error" role="alert">
          Map could not load. Check your connection, or cancel and enter the address manually.
        </div>
      ) : null}
    </div>
  );
}
