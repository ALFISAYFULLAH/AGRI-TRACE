import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { COMMODITY_CONFIGS } from '../data/commodityConfig';
import type { EmaPoint, GpsPoint, Plot } from '../types/agritrace';

interface LeafletMapProps {
  plots: Plot[];
  selectedPlotId?: string | null;
  onSelectPlot?: (plotId: string) => void;
  mapStyle: 'satellite' | 'street';
  // Live fencing overlay props
  livePosition?: GpsPoint | null;
  rawTrack?: GpsPoint[];
  emaTrack?: EmaPoint[];
  draftPolygon?: [number, number][];
  showRawTrack?: boolean;
  interactiveDraw?: boolean;
  onMapClick?: (lat: number, lng: number) => void;
  focusCenter?: [number, number] | null;
  focusZoom?: number;
  className?: string;
}

export function LeafletMap({
  plots,
  selectedPlotId,
  onSelectPlot,
  mapStyle,
  livePosition,
  rawTrack = [],
  emaTrack = [],
  draftPolygon = [],
  showRawTrack = true,
  interactiveDraw = false,
  onMapClick,
  focusCenter,
  focusZoom = 17,
  className = 'h-[420px] w-full rounded-xl',
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const plotsLayerRef = useRef<L.LayerGroup | null>(null);
  const draftLayerRef = useRef<L.LayerGroup | null>(null);
  const liveGpsLayerRef = useRef<L.LayerGroup | null>(null);
  const onMapClickRef = useRef(onMapClick);
  const interactiveDrawRef = useRef(interactiveDraw);

  onMapClickRef.current = onMapClick;
  interactiveDrawRef.current = interactiveDraw;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [-2.5, 115.0],
      zoom: 5,
      zoomControl: true,
    });

    plotsLayerRef.current = L.layerGroup().addTo(map);
    draftLayerRef.current = L.layerGroup().addTo(map);
    liveGpsLayerRef.current = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (interactiveDrawRef.current && onMapClickRef.current) {
        onMapClickRef.current(e.latlng.lat, e.latlng.lng);
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch tile layer (Satellite vs Street)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const layer =
      mapStyle === 'satellite'
        ? L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            {
              attribution: 'Esri World Imagery',
              maxZoom: 20,
            }
          )
        : L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors',
            maxZoom: 20,
          });

    layer.addTo(map);
    tileLayerRef.current = layer;
  }, [mapStyle]);

  // Cursor style when drawing
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.style.cursor = interactiveDraw ? 'crosshair' : '';
  }, [interactiveDraw]);

  // Render saved plots
  useEffect(() => {
    const group = plotsLayerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const plot of plots) {
      if (!plot.coordinates || plot.coordinates.length < 3) continue;
      const cfg = COMMODITY_CONFIGS[plot.commodity];
      const isSelected = plot.id === selectedPlotId;

      const poly = L.polygon(plot.coordinates, {
        color: isSelected ? '#ffffff' : cfg.color,
        weight: isSelected ? 3 : 2,
        fillColor: cfg.color,
        fillOpacity: isSelected ? 0.45 : 0.28,
      });

      poly.bindPopup(
        `<div style="min-width:180px">
          <div style="font-weight:700;font-size:13px;margin-bottom:2px">${plot.name}</div>
          <div style="font-size:11px;color:#475569">${plot.farmerName} (${plot.farmerId})</div>
          <div style="font-size:11px;margin-top:4px">
            <strong>Komoditas:</strong> ${cfg.shortName}<br/>
            <strong>Luas:</strong> ${plot.areaHa.toFixed(3)} Ha<br/>
            <strong>EUDR:</strong> ${plot.satellite.eudrCutoffStatus}
          </div>
        </div>`
      );

      poly.on('click', () => {
        onSelectPlot?.(plot.id);
      });

      poly.addTo(group);
    }
  }, [plots, selectedPlotId, onSelectPlot]);

  // Render live fencing draft (Raw vs Adaptive EMA + Polygon)
  useEffect(() => {
    const group = draftLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (showRawTrack && rawTrack.length > 1) {
      L.polyline(
        rawTrack.map((p) => [p.lat, p.lng] as [number, number]),
        {
          color: '#f59e0b',
          weight: 2,
          dashArray: '5, 6',
          opacity: 0.85,
        }
      ).addTo(group);
    }

    // Outlier markers
    for (const pt of emaTrack) {
      if (pt.isOutlier) {
        L.circleMarker([pt.rawLat, pt.rawLng], {
          radius: 6,
          color: '#dc2626',
          fillColor: '#ef4444',
          fillOpacity: 0.85,
          weight: 2,
        })
          .bindPopup(`Outlier GPS ditandai (akurasi ±${pt.accuracy.toFixed(1)} m, lonjakan ${pt.distanceFromPrevM} m)`)
          .addTo(group);
      }
    }

    if (draftPolygon.length >= 3) {
      L.polygon(draftPolygon, {
        color: '#10b981',
        weight: 3,
        fillColor: '#10b981',
        fillOpacity: 0.25,
      }).addTo(group);
    } else if (draftPolygon.length === 2) {
      L.polyline(draftPolygon, {
        color: '#10b981',
        weight: 3,
      }).addTo(group);
    }

    draftPolygon.forEach((coord, idx) => {
      L.circleMarker(coord, {
        radius: 5,
        color: '#065f46',
        fillColor: '#34d399',
        fillOpacity: 1,
        weight: 2,
      })
        .bindTooltip(`Titik ${idx + 1}`, { direction: 'top' })
        .addTo(group);
    });
  }, [rawTrack, emaTrack, draftPolygon, showRawTrack]);

  // Render live GPS marker + accuracy circle
  useEffect(() => {
    const group = liveGpsLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!livePosition) return;

    L.circle([livePosition.lat, livePosition.lng], {
      radius: Math.max(livePosition.accuracy, 2),
      color: '#2563eb',
      fillColor: '#3b82f6',
      fillOpacity: 0.14,
      weight: 1,
    }).addTo(group);

    L.circleMarker([livePosition.lat, livePosition.lng], {
      radius: 7,
      color: '#ffffff',
      fillColor: '#2563eb',
      fillOpacity: 1,
      weight: 2.5,
    })
      .bindPopup(`Posisi GPS Anda (±${livePosition.accuracy.toFixed(1)} m)`)
      .addTo(group);
  }, [livePosition]);

  // Fly to focus center when requested
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusCenter) return;
    map.flyTo(focusCenter, focusZoom, { duration: 0.8 });
  }, [focusCenter, focusZoom]);

  return <div ref={containerRef} className={className} />;
}
