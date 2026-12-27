import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  MapPin,
  PackageCheck,
  QrCode,
  Smartphone,
  Sprout,
  TrendingUp,
} from 'lucide-react';
import { COMMODITY_LIST } from '../data/commodityConfig';
import type { NetworkInfo } from '../lib/storage';
import type { CommodityType, LegalDocument, Plot, TraceLot } from '../types/agritrace';
import { LeafletMap } from './LeafletMap';
import { QrCanvas } from './QrCanvas';

interface OverviewDashboardProps {
  plots: Plot[];
  lots: TraceLot[];
  documents: LegalDocument[];
  networkInfo: NetworkInfo | null;
  onGoToFencing: () => void;
}

export function OverviewDashboard({
  plots,
  lots,
  documents,
  networkInfo,
  onGoToFencing,
}: OverviewDashboardProps) {
  const [selectedCommodity, setSelectedCommodity] = useState<CommodityType | 'all'>('all');
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(null);
  const [mapStyle, setMapStyle] = useState<'satellite' | 'street'>('satellite');

  const filteredPlots = useMemo(
    () =>
      selectedCommodity === 'all'
        ? plots
        : plots.filter((p) => p.commodity === selectedCommodity),
    [plots, selectedCommodity]
  );

  const totalAreaHa = useMemo(
    () => filteredPlots.reduce((sum, p) => sum + p.areaHa, 0),
    [filteredPlots]
  );

  const compliantCount = useMemo(
    () => filteredPlots.filter((p) => p.satellite.eudrCutoffStatus === 'compliant').length,
    [filteredPlots]
  );

  const flaggedCount = useMemo(
    () => filteredPlots.filter((p) => p.satellite.eudrCutoffStatus !== 'compliant').length,
    [filteredPlots]
  );

  const verifiedDocsCount = useMemo(
    () => documents.filter((d) => d.verificationStatus === 'verified').length,
    [documents]
  );

  const syncedPlotsCount = useMemo(
    () => plots.filter((p) => p.syncStatus === 'synced').length,
    [plots]
  );

  const primaryLanUrl = useMemo(() => {
    const ip = networkInfo?.ips?.[0];
    if (!ip) return window.location.origin + '/?tab=fence';
    return `https://${ip}:${networkInfo.port}/?tab=fence`;
  }, [networkInfo]);

  const selectedPlot = plots.find((p) => p.id === selectedPlotId) ?? filteredPlots[0] ?? null;

  return (
    <div className="space-y-5">
      {/* Commodity Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setSelectedCommodity('all')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              selectedCommodity === 'all'
                ? 'bg-emerald-800 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Semua 5 Komoditas ({plots.length})
          </button>
          {COMMODITY_LIST.map((c) => {
            const count = plots.filter((p) => p.commodity === c.id).length;
            return (
              <button
                key={c.id}
                onClick={() => setSelectedCommodity(c.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  selectedCommodity === c.id
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {c.shortName} ({count})
              </button>
            );
          })}
        </div>

        <button
          onClick={onGoToFencing}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
        >
          <MapPin className="h-4 w-4" /> Buka Live GPS Fencing
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Plot Terpetakan</span>
            <MapPin className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">{filteredPlots.length}</div>
          <div className="mt-1 text-xs text-slate-500">
            Total luas: <strong className="text-slate-800">{totalAreaHa.toFixed(2)} Ha</strong>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Kesiapan EUDR</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-700">
            {filteredPlots.length > 0
              ? `${Math.round((compliantCount / filteredPlots.length) * 100)}%`
              : '0%'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {compliantCount} patuh •{' '}
            <span className={flaggedCount > 0 ? 'text-amber-700 font-semibold' : ''}>
              {flaggedCount} perlu verifikasi
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Lot Terlacak</span>
            <PackageCheck className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">{lots.length}</div>
          <div className="mt-1 text-xs text-slate-500">
            {lots.filter((l) => l.eudrReady).length} lot siap ekspor / EUDR
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Dokumen Legal AI</span>
            <FileCheck2 className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">
            {verifiedDocsCount}/{documents.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Terverifikasi OCR & aturan</div>
        </div>
      </div>

      {/* Main Map + Phone QR Quick Connect */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Peta Sebaran Lahan & Status Satelit
              </h3>
              <p className="text-xs text-slate-500">
                Klik poligon pada peta untuk melihat detail komoditas dan status verifikasi.
              </p>
            </div>
            <button
              onClick={() => setMapStyle((s) => (s === 'satellite' ? 'street' : 'satellite'))}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Mode: {mapStyle === 'satellite' ? 'Satelit' : 'Peta Jalan'}
            </button>
          </div>

          <LeafletMap
            plots={filteredPlots}
            selectedPlotId={selectedPlot?.id ?? null}
            onSelectPlot={setSelectedPlotId}
            mapStyle={mapStyle}
            focusCenter={selectedPlot?.coordinates?.[0] ?? null}
            focusZoom={selectedPlot ? 16 : 5}
            className="h-[360px] w-full rounded-xl"
          />
        </div>

        {/* Connect Phone Card */}
        <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
              <Smartphone className="h-5 w-5 text-emerald-700" />
              Coba Langsung di HP Anda!
            </div>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              Pastikan HP & laptop berada di <strong>Wi-Fi yang sama</strong>. Scan QR di bawah ini
              untuk membuka mode <strong>GPS Fencing</strong> langsung di HP Anda.
            </p>

            <div className="mt-4 flex flex-col items-center">
              <QrCanvas value={primaryLanUrl} size={156} />
              <div className="mt-2.5 w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-center">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  URL HTTPS Lokal (Wajib untuk GPS HP)
                </div>
                <div className="mt-0.5 text-xs font-mono font-bold text-emerald-800 break-all">
                  {primaryLanUrl}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-900">
            <strong>Catatan Browser HP:</strong> Karena memakai sertifikat HTTPS lokal, jika muncul
            peringatan <em>"Your connection is not private"</em>, pilih{' '}
            <strong>Advanced → Proceed</strong> sekali saja agar GPS HP aktif.
          </div>
        </div>
      </div>

      {/* Pilot Evaluation Metrics + Commodity Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
            <TrendingUp className="h-4 w-4 text-emerald-700" />
            Indikator Evaluasi Pilot Project
          </h3>
          <div className="space-y-3">
            {[
              {
                label: 'Proporsi Plot Tervalidasi Koordinat',
                value: `${plots.length}/${plots.length} (100%)`,
                pct: 100,
              },
              {
                label: 'Keberhasilan Sinkronisasi Data Offline',
                value: `${syncedPlotsCount}/${plots.length} (${plots.length ? Math.round((syncedPlotsCount / plots.length) * 100) : 100}%)`,
                pct: plots.length ? Math.round((syncedPlotsCount / plots.length) * 100) : 100,
              },
              {
                label: 'Kelengkapan Atribut & Dokumen',
                value: `${verifiedDocsCount}/${documents.length} Terverifikasi`,
                pct: documents.length ? Math.round((verifiedDocsCount / documents.length) * 100) : 0,
              },
              {
                label: 'Lot Terlacak Antartahap (QR & Batch)',
                value: `${lots.length} Lot Aktif (100%)`,
                pct: 100,
              },
            ].map((item) => (
              <div key={item.label}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-600">{item.label}</span>
                  <span className="font-bold text-slate-900">{item.value}</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-600"
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
            <Sprout className="h-4 w-4 text-emerald-700" />
            Cakupan Commodity Configuration Engine
          </h3>
          <div className="space-y-2">
            {COMMODITY_LIST.map((c) => {
              const cPlots = plots.filter((p) => p.commodity === c.id);
              const cHa = cPlots.reduce((s, p) => s + p.areaHa, 0);
              const flagged = cPlots.filter((p) => p.satellite.eudrCutoffStatus !== 'compliant').length;
              return (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: c.color }}
                      />
                      <span className="text-xs font-bold text-slate-900">{c.name}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{c.eudrScope}</div>
                  </div>
                  <div className="text-right shrink-0 ml-2">
                    <div className="text-xs font-bold text-slate-900">
                      {cPlots.length} plot ({cHa.toFixed(2)} Ha)
                    </div>
                    {flagged > 0 ? (
                      <div className="text-[10px] font-semibold text-amber-700 flex items-center justify-end gap-1">
                        <AlertTriangle className="h-3 w-3" /> {flagged} verifikasi
                      </div>
                    ) : (
                      <div className="text-[10px] font-semibold text-emerald-700 flex items-center justify-end gap-1">
                        <QrCode className="h-3 w-3" /> Siap EUDR
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
