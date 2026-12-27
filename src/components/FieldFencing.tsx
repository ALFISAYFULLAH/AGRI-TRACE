import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Compass,
  Crosshair,
  Footprints,
  HelpCircle,
  Layers,
  MapPin,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Save,
  Timer,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { COMMODITY_CONFIGS, COMMODITY_LIST } from '../data/commodityConfig';
import { useFieldSensors } from '../hooks/useFieldSensors';
import {
  applyAdaptiveEma,
  averageGpsPoints,
  computePerimeterM,
  computePolygonAreaHa,
  hasPolygonSelfIntersection,
  simplifyVertices,
} from '../lib/geo';
import type { CommodityType, GpsPoint, Plot } from '../types/agritrace';
import { LeafletMap } from './LeafletMap';

interface FieldFencingProps {
  plots: Plot[];
  onSavePlot: (plot: Plot) => Promise<{ saved: Plot; synced: boolean }>;
  onDeletePlot: (plotId: string) => Promise<void>;
  isOnline: boolean;
}

export function FieldFencing({ plots, onSavePlot, onDeletePlot, isOnline }: FieldFencingProps) {
  const [mapStyle, setMapStyle] = useState<'satellite' | 'street'>('satellite');
  const [captureMode, setCaptureMode] = useState<'gps_corner' | 'gps_walk' | 'manual_map'>('gps_corner');
  const [sensitivity, setSensitivity] = useState<'balanced' | 'high_smooth' | 'raw_strict'>('balanced');
  const [showRawTrack, setShowRawTrack] = useState(true);
  const [showGuide, setShowGuide] = useState(true);
  const [motionGating, setMotionGating] = useState(true);

  const [isRecording, setIsRecording] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'acquiring' | 'locked' | 'error'>('idle');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [livePos, setLivePos] = useState<GpsPoint | null>(null);

  // 5-second Corner Averaging state
  const [isAveragingCorner, setIsAveragingCorner] = useState(false);
  const [avgCountdown, setAvgCountdown] = useState(5);
  const [avgSamplesCount, setAvgSamplesCount] = useState(0);
  const avgSamplesRef = useRef<GpsPoint[]>([]);

  const [rawTrack, setRawTrack] = useState<GpsPoint[]>([]);
  const [manualCoords, setManualCoords] = useState<[number, number][]>([]);
  const [focusCenter, setFocusCenter] = useState<[number, number] | null>(null);
  const [focusZoom, setFocusZoom] = useState(18);
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(null);

  // Save form state
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [plotName, setPlotName] = useState('');
  const [farmerName, setFarmerName] = useState('');
  const [farmerId, setFarmerId] = useState('');
  const [cooperative, setCooperative] = useState('Koperasi Tani Mandiri');
  const [village, setVillage] = useState('');
  const [commodity, setCommodity] = useState<CommodityType>('coffee');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const { sensor, requestSensorPermission, resetSteps } = useFieldSensors();

  const watchIdRef = useRef<number | null>(null);
  const hasCenteredRef = useRef(false);
  const isRecordingRef = useRef(isRecording);
  const captureModeRef = useRef(captureMode);
  const motionGatingRef = useRef(motionGating);
  const sensorRef = useRef(sensor);
  const isAveragingRef = useRef(isAveragingCorner);

  isRecordingRef.current = isRecording;
  captureModeRef.current = captureMode;
  motionGatingRef.current = motionGating;
  sensorRef.current = sensor;
  isAveragingRef.current = isAveragingCorner;

  const startGpsWatch = () => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('error');
      setGpsError('Browser tidak mendukung Geolocation API.');
      return;
    }

    setGpsStatus('acquiring');
    setGpsError(null);

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const pt: GpsPoint = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? 10,
          timestamp: pos.timestamp || Date.now(),
          speed: pos.coords.speed,
          headingDeg: sensorRef.current.headingDeg,
          isMoving: sensorRef.current.isMoving,
        };
        setLivePos(pt);
        setGpsStatus('locked');
        setGpsError(null);

        if (!hasCenteredRef.current) {
          setFocusCenter([pt.lat, pt.lng]);
          setFocusZoom(18);
          hasCenteredRef.current = true;
        }

        if (isAveragingRef.current) {
          avgSamplesRef.current.push(pt);
          setAvgSamplesCount(avgSamplesRef.current.length);
        }

        if (isRecordingRef.current && captureModeRef.current === 'gps_walk') {
          // Motion gating: if accelerometer shows user is standing still and we already have points, skip jitter
          const shouldSkip =
            motionGatingRef.current &&
            sensorRef.current.permissionGranted &&
            !sensorRef.current.isMoving;
          if (!shouldSkip) {
            setRawTrack((prev) => [...prev, pt]);
          }
        }
      },
      (err) => {
        setGpsStatus('error');
        setGpsError(
          err.code === 1
            ? 'Izin lokasi ditolak. Pastikan buka via HTTPS dan izinkan akses GPS di browser HP.'
            : err.message || 'Gagal membaca GPS.'
        );
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 }
    );
  };

  useEffect(() => {
    startGpsWatch();
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 5-second Corner Averaging Timer
  useEffect(() => {
    if (!isAveragingCorner) return;

    const timer = setInterval(() => {
      setAvgCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setIsAveragingCorner(false);
          const samples = avgSamplesRef.current;
          const averaged = averageGpsPoints(samples.length > 0 ? samples : livePos ? [livePos] : []);
          if (averaged) {
            setRawTrack((track) => [...track, averaged]);
          }
          avgSamplesRef.current = [];
          setAvgSamplesCount(0);
          return 5;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isAveragingCorner, livePos]);

  const startCornerAveraging = () => {
    if (!livePos) return;
    avgSamplesRef.current = [livePos];
    setAvgSamplesCount(1);
    setAvgCountdown(5);
    setIsAveragingCorner(true);
  };

  const emaTrack = useMemo(
    () => applyAdaptiveEma(rawTrack, sensitivity),
    [rawTrack, sensitivity]
  );

  const draftPolygon = useMemo<[number, number][]>(() => {
    if (captureMode === 'manual_map') return manualCoords;
    return simplifyVertices(emaTrack, captureMode === 'gps_walk' ? 2 : 0.4);
  }, [captureMode, emaTrack, manualCoords]);

  const areaHa = useMemo(() => computePolygonAreaHa(draftPolygon), [draftPolygon]);
  const areaM2 = areaHa * 10000;
  const perimeterM = useMemo(() => computePerimeterM(draftPolygon), [draftPolygon]);
  const outlierCount = useMemo(
    () => emaTrack.filter((p) => p.isOutlier).length,
    [emaTrack]
  );
  const selfIntersecting = useMemo(
    () => hasPolygonSelfIntersection(draftPolygon),
    [draftPolygon]
  );
  const avgAccuracy = useMemo(() => {
    if (rawTrack.length === 0) return livePos?.accuracy ?? 0;
    return rawTrack.reduce((s, p) => s + p.accuracy, 0) / rawTrack.length;
  }, [rawTrack, livePos]);

  // Interactive Wizard Current Step
  const wizardStep = useMemo(() => {
    if (gpsStatus !== 'locked' && captureMode !== 'manual_map') return 1;
    if (draftPolygon.length < 3) return 2;
    return 3;
  }, [gpsStatus, captureMode, draftPolygon.length]);

  const handleRecordCornerNow = () => {
    if (!livePos) return;
    setRawTrack((prev) => [
      ...prev,
      {
        ...livePos,
        timestamp: Date.now(),
        headingDeg: sensor.headingDeg,
        isMoving: sensor.isMoving,
      },
    ]);
  };

  const handleMapClick = (lat: number, lng: number) => {
    if (captureMode !== 'manual_map') return;
    setManualCoords((prev) => [...prev, [lat, lng]]);
  };

  const handleReset = () => {
    setIsRecording(false);
    setIsAveragingCorner(false);
    setRawTrack([]);
    setManualCoords([]);
    setShowSaveForm(false);
    setSaveFeedback(null);
    resetSteps();
  };

  const handleUndoLast = () => {
    if (captureMode === 'manual_map') {
      setManualCoords((prev) => prev.slice(0, -1));
    } else {
      setRawTrack((prev) => prev.slice(0, -1));
    }
  };

  const handleSavePolygon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftPolygon.length < 3) return;
    setSaving(true);

    const idNum = Math.floor(100 + Math.random() * 900);
    const prefix = commodity.slice(0, 3).toUpperCase();
    const newPlot: Plot = {
      id: `PLT-${prefix}-${idNum}`,
      name: plotName.trim() || `Lahan ${COMMODITY_CONFIGS[commodity].shortName} #${idNum}`,
      farmerId: farmerId.trim() || `FRM-USR-${idNum}`,
      farmerName: farmerName.trim() || 'Petani Lapangan',
      cooperative: cooperative.trim() || 'Koperasi Mandiri',
      village: village.trim() || 'Lokasi GPS Lapangan',
      commodity,
      coordinates: draftPolygon,
      rawTrack: rawTrack.length > 0 ? rawTrack : undefined,
      emaTrack: emaTrack.length > 0 ? emaTrack : undefined,
      areaHa: Number(areaHa.toFixed(4)),
      perimeterM: Number(perimeterM.toFixed(1)),
      avgAccuracyM: Number(avgAccuracy.toFixed(1)),
      outlierCount,
      captureMethod: captureMode,
      syncStatus: isOnline ? 'synced' : 'pending_sync',
      createdAt: new Date().toISOString(),
      satellite: {
        ndvi: 0.74,
        sarChangeDb: -0.2,
        landCoverClass: `Lahan ${COMMODITY_CONFIGS[commodity].shortName} (Menunggu Verifikasi GEE)`,
        xgboostRiskScore: 15,
        unetChangeDetected: false,
        eudrCutoffStatus: 'compliant',
        lastChecked: new Date().toISOString().slice(0, 10),
        notes: 'Poligon baru hasil fencing lapangan. Siap diuji silang dengan arsip Sentinel-1/2.',
      },
      documentStatus: 'missing',
    };

    const { saved, synced } = await onSavePlot(newPlot);
    setSaving(false);
    setShowSaveForm(false);
    setSelectedPlotId(saved.id);
    setSaveFeedback(
      synced
        ? `Poligon "${saved.name}" (${saved.areaHa.toFixed(4)} Ha) tersimpan & tersinkron ke server!`
        : `Mode Offline: "${saved.name}" disimpan di perangkat dan akan otomatis sync saat online.`
    );
    setIsRecording(false);
    setRawTrack([]);
    setManualCoords([]);
  };

  return (
    <div className="space-y-4">
      {/* Top GPS & Sensor Fusion Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Navigation className="h-5 w-5 text-emerald-700" />
              Georeferencing & Live GPS Fencing
            </h2>
            <p className="text-xs text-slate-500">
              Sensor Fusion: <strong>GPS + Kompas + Akselerometer</strong> dengan filter <strong>Adaptive EMA</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                gpsStatus === 'locked'
                  ? 'bg-emerald-100 text-emerald-800'
                  : gpsStatus === 'acquiring'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-red-100 text-red-800'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  gpsStatus === 'locked'
                    ? 'bg-emerald-600 animate-pulse'
                    : gpsStatus === 'acquiring'
                      ? 'bg-amber-500 animate-ping'
                      : 'bg-red-600'
                }`}
              />
              {gpsStatus === 'locked' && livePos
                ? `GPS ±${livePos.accuracy.toFixed(1)} m`
                : gpsStatus === 'acquiring'
                  ? 'Mencari GPS...'
                  : 'GPS Error'}
            </span>

            <button
              onClick={() => setShowGuide((g) => !g)}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold border transition ${
                showGuide
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Panduan
            </button>

            {!isOnline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                <WifiOff className="h-3.5 w-3.5" /> Offline
              </span>
            )}
          </div>
        </div>

        {/* Live Compass & Accelerometer HUD */}
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-slate-700">
            <Compass className="h-4 w-4 text-emerald-700" />
            Kompas:{' '}
            <span className="font-mono text-slate-900">
              {sensor.headingDeg !== null ? `${sensor.headingDeg}°` : '—'}
            </span>
          </div>
          <span className="text-slate-300">|</span>
          <div className="flex items-center gap-1.5 font-semibold text-slate-700">
            <Footprints className="h-4 w-4 text-emerald-700" />
            Akselerometer:{' '}
            <span
              className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                sensor.isMoving
                  ? 'bg-blue-100 text-blue-800'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {sensor.isMoving ? 'Bergerak' : 'Diam (Stabil)'}
            </span>
            <span className="text-[11px] text-slate-500">({sensor.stepCount} langkah)</span>
          </div>

          {sensor.permissionNeeded && !sensor.permissionGranted && (
            <button
              onClick={requestSensorPermission}
              className="ml-auto rounded-lg bg-emerald-700 px-3 py-1 text-[11px] font-bold text-white hover:bg-emerald-800"
            >
              Aktifkan Kompas & Aksel (iOS)
            </button>
          )}
        </div>

        {/* Interactive Guided Field Wizard */}
        {showGuide && (
          <div className="mt-3 rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-xs font-extrabold text-emerald-900 uppercase tracking-wider">
                Panduan Interaktif Lapangan — Langkah {wizardStep} dari 3
              </span>
              <div className="flex gap-1">
                {[1, 2, 3].map((s) => (
                  <span
                    key={s}
                    className={`h-2 w-6 rounded-full ${
                      wizardStep >= s ? 'bg-emerald-600' : 'bg-emerald-200'
                    }`}
                  />
                ))}
              </div>
            </div>

            {wizardStep === 1 && (
              <p className="text-xs text-emerald-950">
                <strong>1. Tunggu Sinyal GPS Stabil:</strong> Berdiri di area terbuka hingga badge di atas hijau (ideal <strong>≤ 10 m</strong>). Jika di dalam ruangan, gunakan mode <strong>Tap Peta Manual</strong>.
              </p>
            )}
            {wizardStep === 2 && captureMode === 'gps_corner' && (
              <p className="text-xs text-emerald-950">
                <strong>2. Berdiri Diam di Tiap Pojok Lahan ({draftPolygon.length}/3 titik min):</strong> Berdiri tenang di pojok kebun, lalu tekan <strong>"Rekam Pojok (Rata-rata 5 Detik)"</strong> agar posisi dirata-ratakan dan bebas <em>noise</em>. Ulangi di setiap sudut.
              </p>
            )}
            {wizardStep === 2 && captureMode === 'gps_walk' && (
              <p className="text-xs text-emerald-950">
                <strong>2. Jalan Menyusuri Batas ({draftPolygon.length}/3 titik min):</strong> Tekan <strong>"Mulai Jalan Keliling"</strong>. Akselerometer otomatis menahan titik saat Anda berhenti, dan kompas membantu menjaga sudut tetap tajam saat berbelok.
              </p>
            )}
            {wizardStep === 2 && captureMode === 'manual_map' && (
              <p className="text-xs text-emerald-950">
                <strong>2. Tandai Sudut di Peta ({draftPolygon.length}/3 titik min):</strong> Ketuk titik-titik sudut lahan Anda langsung di atas citra satelit secara berurutan searah jarum jam.
              </p>
            )}
            {wizardStep === 3 && (
              <p className="text-xs text-emerald-950">
                <strong>3. Poligon Siap ({draftPolygon.length} titik, {areaHa.toFixed(4)} Ha):</strong> Periksa bentuk poligon hijau di peta. Jika masih ada sudut tambahan, teruskan merekam; jika sudah pas, tekan <strong>Simpan Poligon</strong>.
              </p>
            )}
          </div>
        )}

        {gpsError && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center justify-between gap-2">
            <span>{gpsError}</span>
            <button
              onClick={startGpsWatch}
              className="shrink-0 rounded-lg bg-red-600 px-2.5 py-1 font-semibold text-white hover:bg-red-700"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {selfIntersecting && (
          <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Peringatan Topologi:</strong> Garis poligon terlihat bersilangan. Gunakan <strong>Undo</strong> untuk merapikan urutan titik sudut.
            </span>
          </div>
        )}

        {saveFeedback && (
          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{saveFeedback}</span>
          </div>
        )}

        {/* Mode & EMA Settings */}
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="flex rounded-xl bg-slate-100 p-1">
            {[
              { id: 'gps_corner', label: 'Titik Sudut (Akurat)' },
              { id: 'gps_walk', label: 'Jalan Keliling' },
              { id: 'manual_map', label: 'Tap Peta' },
            ].map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  setCaptureMode(m.id as any);
                  setIsRecording(false);
                }}
                className={`flex-1 rounded-lg px-2 py-2 text-xs font-semibold transition ${
                  captureMode === m.id
                    ? 'bg-white text-emerald-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2">
            <span className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-emerald-600" />
              Adaptive EMA:
            </span>
            <select
              value={sensitivity}
              onChange={(e) => setSensitivity(e.target.value as any)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-800"
            >
              <option value="balanced">Seimbang (Sensor Fusion)</option>
              <option value="high_smooth">Halus Maksimal (Kanopi)</option>
              <option value="raw_strict">Responsif (Terbuka)</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={captureMode === 'gps_walk' ? motionGating : showRawTrack}
                onChange={(e) =>
                  captureMode === 'gps_walk'
                    ? setMotionGating(e.target.checked)
                    : setShowRawTrack(e.target.checked)
                }
                className="rounded text-emerald-600"
              />
              {captureMode === 'gps_walk' ? 'Tahan Saat Diam (Aksel)' : 'Jejak GPS Mentah'}
            </label>
            <button
              onClick={() => setMapStyle((s) => (s === 'satellite' ? 'street' : 'satellite'))}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              <Layers className="h-3.5 w-3.5" />
              {mapStyle === 'satellite' ? 'Satelit' : 'Jalan'}
            </button>
          </div>
        </div>
      </div>

      {/* Live Map + Floating Mobile Controls */}
      <div className="relative rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        <LeafletMap
          plots={plots}
          selectedPlotId={selectedPlotId}
          onSelectPlot={setSelectedPlotId}
          mapStyle={mapStyle}
          livePosition={livePos}
          rawTrack={rawTrack}
          emaTrack={emaTrack}
          draftPolygon={draftPolygon}
          showRawTrack={showRawTrack}
          interactiveDraw={captureMode === 'manual_map'}
          onMapClick={handleMapClick}
          focusCenter={focusCenter}
          focusZoom={focusZoom}
          className="h-[440px] sm:h-[500px] w-full rounded-xl"
        />

        {/* Center on My GPS button */}
        <button
          onClick={() => {
            if (livePos) {
              setFocusCenter([livePos.lat, livePos.lng]);
              setFocusZoom(19);
            } else {
              startGpsWatch();
            }
          }}
          title="Pusatkan ke Lokasi Saya"
          className="absolute right-5 top-5 z-20 flex h-11 w-11 items-center justify-center rounded-xl bg-white/95 text-slate-800 shadow-md border border-slate-200 hover:bg-emerald-50 hover:text-emerald-700"
        >
          <Crosshair className="h-5 w-5" />
        </button>

        {/* Live Metrics Strip */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <div className="rounded-xl bg-slate-50 p-2.5 border border-slate-100">
            <div className="text-[11px] text-slate-500">Titik Poligon</div>
            <div className="text-base font-bold text-slate-900">
              {draftPolygon.length}{' '}
              <span className="text-xs font-normal text-slate-500">
                ({rawTrack.length} raw)
              </span>
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50 p-2.5 border border-emerald-100">
            <div className="text-[11px] text-emerald-700">Estimasi Luas</div>
            <div className="text-base font-bold text-emerald-900">
              {areaHa >= 0.01 ? `${areaHa.toFixed(4)} Ha` : `${areaM2.toFixed(1)} m²`}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-2.5 border border-slate-100">
            <div className="text-[11px] text-slate-500">Keliling</div>
            <div className="text-base font-bold text-slate-900">{perimeterM.toFixed(1)} m</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-2.5 border border-slate-100">
            <div className="text-[11px] text-slate-500">Akurasi Rata-rata</div>
            <div className="text-base font-bold text-slate-900">
              {avgAccuracy > 0 ? `±${avgAccuracy.toFixed(1)} m` : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-2.5 border border-slate-100 col-span-2 sm:col-span-1">
            <div className="text-[11px] text-slate-500">Outlier Ditandai</div>
            <div
              className={`text-base font-bold ${
                outlierCount > 0 ? 'text-red-600' : 'text-slate-900'
              }`}
            >
              {outlierCount} titik
            </div>
          </div>
        </div>

        {/* Thumb-friendly Action Buttons */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {captureMode === 'gps_walk' && (
            <button
              onClick={() => setIsRecording((r) => !r)}
              disabled={!livePos}
              className={`flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white shadow-sm transition disabled:opacity-50 ${
                isRecording
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              {isRecording ? (
                <>
                  <Pause className="h-4 w-4" /> Jeda Rekam Jalan
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" /> Mulai Jalan Keliling
                </>
              )}
            </button>
          )}

          {captureMode === 'gps_corner' && (
            <>
              <button
                onClick={startCornerAveraging}
                disabled={!livePos || isAveragingCorner}
                className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
              >
                <Timer className={`h-4 w-4 ${isAveragingCorner ? 'animate-spin' : ''}`} />
                {isAveragingCorner
                  ? `Merata-ratakan... (${avgCountdown}s • ${avgSamplesCount} sampel)`
                  : 'Rekam Pojok (Rata-rata 5 Detik)'}
              </button>

              <button
                onClick={handleRecordCornerNow}
                disabled={!livePos || isAveragingCorner}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-40"
              >
                <MapPin className="h-4 w-4" /> Cepat (1x Tap)
              </button>
            </>
          )}

          {captureMode === 'manual_map' && (
            <div className="flex-1 min-w-[200px] rounded-xl bg-blue-50 border border-blue-200 px-3 py-2.5 text-xs font-medium text-blue-800">
              Ketuk langsung pada peta satelit di atas untuk menaruh titik sudut lahan.
            </div>
          )}

          <button
            onClick={handleUndoLast}
            disabled={draftPolygon.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <RotateCcw className="h-4 w-4" /> Undo
          </button>

          <button
            onClick={handleReset}
            disabled={draftPolygon.length === 0 && rawTrack.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40"
          >
            <Trash2 className="h-4 w-4" /> Reset
          </button>

          <button
            onClick={() => setShowSaveForm(true)}
            disabled={draftPolygon.length < 3}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-40"
          >
            <Save className="h-4 w-4" /> Simpan Poligon ({draftPolygon.length} titik)
          </button>
        </div>
      </div>

      {/* Save Plot Modal / Drawer */}
      {showSaveForm && (
        <form
          onSubmit={handleSavePolygon}
          className="rounded-2xl border-2 border-emerald-500 bg-white p-5 shadow-lg space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">
              Simpan Data Poligon Lahan ({areaHa.toFixed(4)} Ha)
            </h3>
            <button
              type="button"
              onClick={() => setShowSaveForm(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Tutup
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Lahan / Blok
              </label>
              <input
                type="text"
                required
                value={plotName}
                onChange={(e) => setPlotName(e.target.value)}
                placeholder="Contoh: Kebun Kopi Blok B"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Komoditas Strategis
              </label>
              <select
                value={commodity}
                onChange={(e) => setCommodity(e.target.value as CommodityType)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                {COMMODITY_LIST.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Petani / Pemilik
              </label>
              <input
                type="text"
                required
                value={farmerName}
                onChange={(e) => setFarmerName(e.target.value)}
                placeholder="Nama lengkap petani"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ID Petani (Opsional)
              </label>
              <input
                type="text"
                value={farmerId}
                onChange={(e) => setFarmerId(e.target.value)}
                placeholder="Otomatis jika kosong"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Koperasi / Kelompok Tani
              </label>
              <input
                type="text"
                value={cooperative}
                onChange={(e) => setCooperative(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Desa / Kecamatan
              </label>
              <input
                type="text"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                placeholder="Contoh: Kec. Pegasing, Aceh Tengah"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowSaveForm(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan ke Database'}
            </button>
          </div>
        </form>
      )}

      {/* Saved Plots List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          Daftar Lahan Terpetakan ({plots.length})
        </h3>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {plots.map((plot) => {
            const cfg = COMMODITY_CONFIGS[plot.commodity];
            return (
              <div
                key={plot.id}
                onClick={() => {
                  setSelectedPlotId(plot.id);
                  if (plot.coordinates[0]) {
                    setFocusCenter(plot.coordinates[0]);
                    setFocusZoom(17);
                  }
                }}
                className={`cursor-pointer rounded-xl border p-3 transition ${
                  selectedPlotId === plot.id
                    ? 'border-emerald-600 bg-emerald-50/40'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{plot.name}</span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cfg.bgBadge}`}
                      >
                        {cfg.shortName}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {plot.farmerName} • {plot.village}
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeletePlot(plot.id);
                    }}
                    title="Hapus plot"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                  <span>
                    Luas: <strong>{plot.areaHa.toFixed(3)} Ha</strong>
                  </span>
                  <span>
                    Titik: <strong>{plot.coordinates.length}</strong>
                  </span>
                  <span>
                    Akurasi: <strong>±{plot.avgAccuracyM} m</strong>
                  </span>
                  <span
                    className={`ml-auto font-semibold ${
                      plot.syncStatus === 'synced' ? 'text-emerald-700' : 'text-amber-600'
                    }`}
                  >
                    {plot.syncStatus === 'synced' ? 'Synced' : 'Pending Sync'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
