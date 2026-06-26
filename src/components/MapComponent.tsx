import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Issue, IssueCategory, IssueSeverity } from "../types";
import { Map as MapIcon, Globe } from "lucide-react";

interface MapComponentProps {
  issues: Issue[];
  selectedIssueId?: string | null;
  onSelectIssue: (issue: Issue) => void;
  reportingMode?: boolean;
  onLocationSelect?: (lat: number, lng: number) => void;
  defaultLat?: number;
  defaultLng?: number;
}

const CATEGORY_COLORS: Record<IssueCategory, string> = {
  "Pothole": "#f59e0b", // Amber
  "Water Leakage": "#3b82f6", // Blue
  "Streetlight": "#eab308", // Yellow
  "Waste Management": "#10b981", // Emerald
  "Public Infrastructure": "#a855f7", // Purple
  "Other": "#6b7280" // Gray
};

const SEVERITY_SIZES: Record<IssueSeverity, number> = {
  "Low": 24,
  "Medium": 32,
  "High": 40,
  "Critical": 48
};

export default function MapComponent({
  issues,
  selectedIssueId,
  onSelectIssue,
  reportingMode = false,
  onLocationSelect,
  defaultLat = 22.3511, // Fallback India Center
  defaultLng = 78.6677
}: MapComponentProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Record<string, L.Marker>>({});
  const reportMarkerRef = useRef<L.Marker | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);

  // States for dynamic layers and initialization tracking
  const [mapStyle, setMapStyle] = useState<"street" | "satellite">("street");
  const [isMapInitialized, setIsMapInitialized] = useState(false);

  // Use a state to track center and zoom if needed
  const [currentLocation, setCurrentLocation] = useState<{ lat: number; lng: number } | null>(null);

  // Sync Map Style / Tile Layer reactively
  useEffect(() => {
    if (!mapRef.current || !isMapInitialized) return;

    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }

    const url = mapStyle === "street" 
      ? "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
      : "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

    const attribution = mapStyle === "street"
      ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
      : "Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community";

    const newTileLayer = L.tileLayer(url, {
      maxZoom: 19,
      attribution
    }).addTo(mapRef.current);

    tileLayerRef.current = newTileLayer;
  }, [mapStyle, isMapInitialized]);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    let active = true;

    // Try to get user current location first for initialization
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!active) return;
        const { latitude, longitude } = position.coords;
        setCurrentLocation({ lat: latitude, lng: longitude });
        initMap(latitude, longitude);
      },
      () => {
        if (!active) return;
        // Fallback
        initMap(defaultLat, defaultLng);
      },
      { enableHighAccuracy: true, timeout: 5000 }
    );

    function initMap(initialLat: number, initialLng: number) {
      if (!active || !mapContainerRef.current || mapRef.current) return;
      
      const container = mapContainerRef.current as any;
      // Double check Leaflet's own internal tracker to be 100% safe
      if (container._leaflet_id) {
        return;
      }
      
      const isFallback = initialLat === 22.3511 && initialLng === 78.6677;
      const map = L.map(container, {
        zoomControl: true,
        attributionControl: false
      }).setView([initialLat, initialLng], isFallback ? 5 : 14);

      mapRef.current = map;
      setIsMapInitialized(true);

      // Add click listener in reporting mode
      map.on("click", (e: L.LeafletMouseEvent) => {
        if (reportingMode && onLocationSelect) {
          const { lat, lng } = e.latlng;
          onLocationSelect(lat, lng);
          updateReportMarker(lat, lng);
        }
      });
    }

    return () => {
      active = false;
      setIsMapInitialized(false);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // Update report marker position
  const updateReportMarker = (lat: number, lng: number) => {
    if (!mapRef.current) return;

    const reportIcon = L.divIcon({
      className: "custom-leaflet-marker",
      html: `
        <div class="relative flex items-center justify-center" style="width: 44px; height: 44px;">
          <div class="absolute inset-0 rounded-full bg-red-500 animate-ping opacity-40"></div>
          <div class="relative w-8 h-8 rounded-full border-2 border-white shadow-lg bg-red-600 flex items-center justify-center text-white font-bold">
            📍
          </div>
        </div>
      `,
      iconSize: [44, 44],
      iconAnchor: [22, 22]
    });

    if (reportMarkerRef.current) {
      reportMarkerRef.current.setLatLng([lat, lng]);
    } else {
      reportMarkerRef.current = L.marker([lat, lng], { icon: reportIcon, draggable: true })
        .addTo(mapRef.current)
        .on("dragend", (e) => {
          const marker = e.target;
          const position = marker.getLatLng();
          if (onLocationSelect) {
            onLocationSelect(position.lat, position.lng);
          }
        });
    }
    
    mapRef.current.panTo([lat, lng]);
  };

  // Sync Reporting Mode location
  useEffect(() => {
    if (reportingMode && mapRef.current) {
      // Clear any existing issue markers on reporting mode to focus the user
      Object.keys(markersRef.current).forEach((key) => {
        markersRef.current[key].remove();
      });
      markersRef.current = {};

      // Trigger default or current coordinate
      const targetLat = defaultLat;
      const targetLng = defaultLng;
      updateReportMarker(targetLat, targetLng);
    } else if (!reportingMode && reportMarkerRef.current) {
      reportMarkerRef.current.remove();
      reportMarkerRef.current = null;
    }
  }, [reportingMode, defaultLat, defaultLng]);

  // Sync Issues Pins
  useEffect(() => {
    if (reportingMode || !mapRef.current) return;

    const map = mapRef.current;
    const currentMarkers = markersRef.current;

    // Remove obsolete markers
    Object.keys(currentMarkers).forEach((id) => {
      if (!issues.find((issue) => issue.id === id)) {
        currentMarkers[id].remove();
        delete currentMarkers[id];
      }
    });

    // Add or update markers
    issues.forEach((issue) => {
      const size = SEVERITY_SIZES[issue.severity] || 32;
      const isCritical = issue.severity === "Critical";
      const isResolved = issue.status === "Resolved";
      
      // Let's use premium desaturated category colors
      const categoryColors: Record<IssueCategory, string> = {
        "Pothole": "#c2593f",              // Rust / Muted terracotta
        "Water Leakage": "#0f766e",         // Premium Teal
        "Streetlight": "#d97706",           // Warm Gold
        "Waste Management": "#15803d",      // Forest/Sage green
        "Public Infrastructure": "#4338ca",  // Deep Indigo
        "Other": "#475569"                  // Slate gray
      };
      const color = categoryColors[issue.category] || "#475569";

      // Icon HTML
      const isSelected = selectedIssueId === issue.id;
      const html = `
        <div class="relative flex items-center justify-center animate-bounce-in" style="width: ${size + 12}px; height: ${size + 12}px;" id="pin-${issue.id}">
          ${isCritical && !isResolved 
            ? `<div class="absolute w-8 h-8 rounded-full animate-pulse-ring" style="background-color: ${color};"></div>` 
            : ""}
          
          <div class="relative rounded-full border-2 border-white shadow-xl flex items-center justify-center transition-all duration-300 hover:scale-125 hover:z-50 ${
            isSelected 
              ? 'ring-4 ring-offset-2 ring-indigo-600 scale-110 z-50 animate-glow-pulse' 
              : 'z-10'
          }" 
               style="background-color: ${isResolved ? '#0f766e' : color}; width: ${size}px; height: ${size}px; color: white;">
            <span style="font-size: ${Math.max(10, size * 0.45)}px; font-weight: 800; font-family: var(--font-display, sans-serif);">
              ${isResolved ? "✓" : issue.category[0]}
            </span>
          </div>
        </div>
      `;

      const customIcon = L.divIcon({
        className: "custom-leaflet-marker",
        html: html,
        iconSize: [size + 12, size + 12],
        iconAnchor: [(size + 12) / 2, (size + 12) / 2]
      });

      if (currentMarkers[issue.id]) {
        currentMarkers[issue.id].setLatLng([issue.lat, issue.lng]);
        currentMarkers[issue.id].setIcon(customIcon);
      } else {
        const marker = L.marker([issue.lat, issue.lng], { icon: customIcon })
          .addTo(map)
          .on("click", () => {
            onSelectIssue(issue);
          });
        currentMarkers[issue.id] = marker;
      }
    });
  }, [issues, selectedIssueId, reportingMode]);

  // Center on selected issue
  useEffect(() => {
    if (selectedIssueId && !reportingMode && mapRef.current) {
      const selectedIssue = issues.find((i) => i.id === selectedIssueId);
      if (selectedIssue) {
        mapRef.current.setView([selectedIssue.lat, selectedIssue.lng], 16, {
          animate: true,
          duration: 1
        });
      }
    }
  }, [selectedIssueId]);

  return (
    <div className="relative w-full h-full rounded-2xl overflow-hidden shadow-inner border border-gray-100">
      <div ref={mapContainerRef} className="w-full h-full bg-slate-50 z-10" id="spotit-leaflet-map" />
      
      {/* Map Style Layer Controller */}
      <div className="absolute bottom-4 left-4 bg-white/90 dark:bg-slate-900/95 backdrop-blur-md p-1 rounded-xl shadow-lg border border-slate-200/80 dark:border-slate-800/80 flex gap-1 z-20 transition-all duration-300">
        <button
          type="button"
          onClick={() => setMapStyle("street")}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] md:text-xs font-bold tracking-wider uppercase transition-all duration-300 cursor-pointer ${
            mapStyle === "street"
              ? "bg-indigo-600 text-white shadow-sm scale-105"
              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800"
          }`}
        >
          <MapIcon className="w-3.5 h-3.5" />
          <span>Street</span>
        </button>
        <button
          type="button"
          onClick={() => setMapStyle("satellite")}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] md:text-xs font-bold tracking-wider uppercase transition-all duration-300 cursor-pointer ${
            mapStyle === "satellite"
              ? "bg-indigo-600 text-white shadow-sm scale-105"
              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800"
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>Satellite</span>
        </button>
      </div>

      {reportingMode && (
        <div className="absolute top-3 left-1/2 transform -translate-x-1/2 bg-slate-900/95 text-white px-4 py-2 rounded-full text-xs font-semibold shadow-md backdrop-blur-sm z-20 pointer-events-none flex items-center gap-1.5 border border-white/10 animate-fade-in">
          <span>🎯 Drag the pin or tap the map to place the issue exactly</span>
        </div>
      )}
    </div>
  );
}
