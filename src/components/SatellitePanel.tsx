import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Radar, Satellite } from 'lucide-react';
import { COMMODITY_CONFIGS } from '../data/commodityConfig';
import type { Plot } from '../types/agritrace';
import { LeafletMap } from './LeafletMap';

interface SatellitePanelProps {
  plots: Plot[];
  onUpdatePlot: (plot: Plot) => Promise<{ saved: Plot; synced: boolean }>;
}

export function SatellitePanel({ plots, onUpdatePlot }: SatellitePanelProps) {
  const [selectedId, setSelectedId] = useState<string>(plots[0]?.id ?? '');
  const selected = plots.find((p) => p.id === selectedId) ?? plots[0] ?? null;
  const [updating, setUpdating] = useState(false);

  const handleMarkVerified = async (plot: Plot, status: 'compliant' | 'needs_verification' | 'flagged') => {
    setUpdating(true);
    await onUpdatePlot({
      ...plot,
      satellite: {
        ...plot.satellite,
        eudrCutoffStatus: status,
        lastChecked: new Date().toISOString().slice(0, 10),
        notes:
          status === 'compliant'
            ? 'Diverifikasi lapangan & arsip historis Sentinel-1/2 (bebas deforestasi pasca-31 Des 2020).'
            : plot.satellite.notes,
      },
    });
    setUpdating(false);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Satellite className="h-5 w-5 text-emerald-700" />
              Satellite Intelligence & AI Change Detection
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Integrasi Sentinel-1 (Radar/SAR) & Sentinel-2 (Optik) via Google Earth Engine — Random Forest, XGBoost Risk Score, & U-Net.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 border border-blue-200 px-3 py-1.5 text-[11px] font-medium text-blue-900 max-w-md">
            <Info className="h-4 w-4 shrink-0 text-blue-600" />
            Indikasi AI merupakan peringatan dini; penetapan EUDR wajib dicek terhadap tanggal batas 31 Des 2020 & verifikasi lapangan.
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Plot List */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm space-y-2 max-h-[540px] overflow-y-auto">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">
            Daftar Plot & Skor Risiko XGBoost
          </div>
          {plots.map((plot) => {
            const cfg = COMMODITY_CONFIGS[plot.commodity];
            const status = plot.satellite.eudrCutoffStatus;
            return (
              <button
                key={plot.id}
                onClick={() => setSelectedId(plot.id)}
                className={`w-full text-left rounded-xl border p-3 transition ${
                  selected?.id === plot.id
                    ? 'border-emerald-600 bg-emerald-50/50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 truncate">{plot.name}</span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      status === 'compliant'
                        ? 'bg-emerald-100 text-emerald-800'
                        : status === 'needs_verification'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-red-100 text-red-800'
                    }`}
                  >
                    Risk {plot.satellite.xgboostRiskScore}/100
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                  <span>{cfg.shortName} • {plot.areaHa.toFixed(2)} Ha</span>
                  <span>NDVI {plot.satellite.ndvi.toFixed(2)}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Detail + Map */}
        {selected && (
          <div className="lg:col-span-2 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <LeafletMap
                plots={plots}
                selectedPlotId={selected.id}
                onSelectPlot={setSelectedId}
                mapStyle="satellite"
                focusCenter={selected.coordinates[0] ?? null}
                focusZoom={17}
                className="h-[300px] w-full rounded-xl"
              />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{selected.name}</h3>
                  <p className="text-xs text-slate-500">
                    {selected.id} • {selected.village} • Dicek: {selected.satellite.lastChecked}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                    selected.satellite.eudrCutoffStatus === 'compliant'
                      ? 'bg-emerald-100 text-emerald-800'
                      : selected.satellite.eudrCutoffStatus === 'needs_verification'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-red-100 text-red-800'
                  }`}
                >
                  {selected.satellite.eudrCutoffStatus === 'compliant' ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <AlertTriangle className="h-4 w-4" />
                  )}
                  {selected.satellite.eudrCutoffStatus === 'compliant'
                    ? 'Patuh Cutoff EUDR'
                    : selected.satellite.eudrCutoffStatus === 'needs_verification'
                      ? 'Perlu Verifikasi Lapangan'
                      : 'Flagged: Gangguan Kanopi'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                  <div className="text-[11px] text-slate-500">Sentinel-2 NDVI</div>
                  <div className="text-lg font-bold text-slate-900">{selected.satellite.ndvi}</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                  <div className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Radar className="h-3 w-3" /> Sentinel-1 SAR
                  </div>
                  <div className="text-lg font-bold text-slate-900">
                    {selected.satellite.sarChangeDb} dB
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                  <div className="text-[11px] text-slate-500">XGBoost Risk</div>
                  <div className="text-lg font-bold text-slate-900">
                    {selected.satellite.xgboostRiskScore} / 100
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                  <div className="text-[11px] text-slate-500">U-Net Mask</div>
                  <div className="text-sm font-bold text-slate-900 mt-1">
                    {selected.satellite.unetChangeDetected ? 'Ada Perubahan' : 'Stabil'}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
                <div>
                  <strong>Klasifikasi Random Forest:</strong> {selected.satellite.landCoverClass}
                </div>
                <div className="mt-1">
                  <strong>Catatan Analisis:</strong> {selected.satellite.notes}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  disabled={updating}
                  onClick={() => handleMarkVerified(selected, 'needs_verification')}
                  className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                >
                  Tandai Perlu Cek Lapangan
                </button>
                <button
                  disabled={updating}
                  onClick={() => handleMarkVerified(selected, 'compliant')}
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  Verifikasi Patuh EUDR
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
