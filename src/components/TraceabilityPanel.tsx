import { useState } from 'react';
import { ArrowRight, CheckCircle2, Plus, QrCode, ShieldCheck } from 'lucide-react';
import { COMMODITY_CONFIGS } from '../data/commodityConfig';
import type { Plot, TraceLot } from '../types/agritrace';
import { QrCanvas } from './QrCanvas';

interface TraceabilityPanelProps {
  plots: Plot[];
  lots: TraceLot[];
  onSaveLot: (lot: TraceLot) => Promise<void>;
}

export function TraceabilityPanel({ plots, lots, onSaveLot }: TraceabilityPanelProps) {
  const [selectedPlotId, setSelectedPlotId] = useState<string>(plots[0]?.id ?? '');
  const [quantityKg, setQuantityKg] = useState<string>('500');
  const [stage, setStage] = useState<TraceLot['currentStage']>('processing');
  const [customAttrs, setCustomAttrs] = useState<Record<string, string | number>>({});
  const [activeQrLot, setActiveQrLot] = useState<TraceLot | null>(lots[0] ?? null);
  const [creating, setCreating] = useState(false);

  const selectedPlot = plots.find((p) => p.id === selectedPlotId) ?? plots[0];
  const commodityCfg = selectedPlot ? COMMODITY_CONFIGS[selectedPlot.commodity] : null;

  const handleCreateLot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlot || !commodityCfg) return;
    setCreating(true);

    const rnd = Math.floor(100 + Math.random() * 900);
    const prefix = selectedPlot.commodity.slice(0, 3).toUpperCase();
    const newLot: TraceLot = {
      id: `LOT-${prefix}-2026-${rnd}`,
      processingBatchId: `BCH-${prefix}-2026-${Math.floor(10 + Math.random() * 89)}`,
      shipmentId: `SHP-ID-2026-${rnd}`,
      plotId: selectedPlot.id,
      farmerId: selectedPlot.farmerId,
      farmerName: selectedPlot.farmerName,
      commodity: selectedPlot.commodity,
      harvestDate: new Date().toISOString().slice(0, 10),
      quantityKg: Number(quantityKg) || 100,
      currentStage: stage,
      commodityAttributes: customAttrs,
      eudrReady: selectedPlot.satellite.eudrCutoffStatus === 'compliant',
      createdAt: new Date().toISOString(),
    };

    await onSaveLot(newLot);
    setActiveQrLot(newLot);
    setCustomAttrs({});
    setCreating(false);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <QrCode className="h-5 w-5 text-emerald-700" />
          Traceability & Commodity Configuration Engine
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Menghubungkan <code>Farmer ID</code> → <code>Land/Plot ID</code> → <code>Production Lot ID</code> → <code>Processing Batch ID</code> → <code>Shipment ID</code> dengan formulir adaptif per komoditas.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Commodity Configuration Form */}
        <form
          onSubmit={handleCreateLot}
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3"
        >
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Plus className="h-4 w-4 text-emerald-700" />
            Buat Lot Produksi Baru
          </h3>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Sumber Lahan (Plot ID)
            </label>
            <select
              value={selectedPlotId}
              onChange={(e) => {
                setSelectedPlotId(e.target.value);
                setCustomAttrs({});
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium"
            >
              {plots.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} — {p.name} ({COMMODITY_CONFIGS[p.commodity].shortName})
                </option>
              ))}
            </select>
          </div>

          {commodityCfg && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-[11px] text-slate-600">
              <strong>Alur {commodityCfg.shortName}:</strong>{' '}
              {commodityCfg.workflowStages.join(' → ')}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Volume (kg)</label>
              <input
                type="number"
                required
                value={quantityKg}
                onChange={(e) => setQuantityKg(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tahap Saat Ini</label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as any)}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
              >
                <option value="harvest">Panen</option>
                <option value="processing">Pengolahan</option>
                <option value="warehouse">Gudang / Sortasi</option>
                <option value="shipped">Pengiriman / Ekspor</option>
              </select>
            </div>
          </div>

          {/* Dynamic Commodity-Specific Fields */}
          {commodityCfg && (
            <div className="space-y-2 pt-1 border-t border-slate-100">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Atribut Khusus {commodityCfg.shortName}
              </div>
              {commodityCfg.lotFields.map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {field.label} {field.unit ? `(${field.unit})` : ''}
                  </label>
                  {field.type === 'select' ? (
                    <select
                      value={String(customAttrs[field.key] ?? '')}
                      onChange={(e) =>
                        setCustomAttrs((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
                    >
                      <option value="">Pilih...</option>
                      {field.options?.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={field.type}
                      step="any"
                      placeholder={field.placeholder}
                      value={String(customAttrs[field.key] ?? '')}
                      onChange={(e) =>
                        setCustomAttrs((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          <button
            type="submit"
            disabled={creating || !selectedPlot}
            className="w-full rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {creating ? 'Menyimpan Lot...' : 'Generate Lot & QR Code'}
          </button>
        </form>

        {/* Lots List + Digital Product Passport QR */}
        <div className="lg:col-span-2 space-y-4">
          {activeQrLot && (
            <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-white p-4 shadow-sm flex flex-col sm:flex-row items-center gap-4">
              <QrCanvas
                value={JSON.stringify({
                  lot: activeQrLot.id,
                  batch: activeQrLot.processingBatchId,
                  shipment: activeQrLot.shipmentId,
                  plot: activeQrLot.plotId,
                  farmer: activeQrLot.farmerId,
                  commodity: activeQrLot.commodity,
                  eudrReady: activeQrLot.eudrReady,
                })}
                size={140}
              />
              <div className="flex-1 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Digital Traceability Passport
                  </span>
                  {activeQrLot.eudrReady && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      <ShieldCheck className="h-3 w-3" /> EUDR Verified
                    </span>
                  )}
                </div>
                <div className="text-base font-extrabold text-slate-900">{activeQrLot.id}</div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                  <span className="font-mono bg-white px-2 py-0.5 rounded border border-slate-200">
                    {activeQrLot.farmerId}
                  </span>
                  <ArrowRight className="h-3 w-3" />
                  <span className="font-mono bg-white px-2 py-0.5 rounded border border-slate-200">
                    {activeQrLot.plotId}
                  </span>
                  <ArrowRight className="h-3 w-3" />
                  <span className="font-mono bg-white px-2 py-0.5 rounded border border-slate-200">
                    {activeQrLot.processingBatchId}
                  </span>
                  <ArrowRight className="h-3 w-3" />
                  <span className="font-mono bg-white px-2 py-0.5 rounded border border-slate-200">
                    {activeQrLot.shipmentId}
                  </span>
                </div>
                <div className="text-xs text-slate-600">
                  Petani: <strong>{activeQrLot.farmerName}</strong> • Volume:{' '}
                  <strong>{activeQrLot.quantityKg} kg</strong> • Tanggal Panen:{' '}
                  <strong>{activeQrLot.harvestDate}</strong>
                </div>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">
              Riwayat Rantai Pasok & Lot ({lots.length})
            </h3>
            {lots.map((lot) => {
              const cfg = COMMODITY_CONFIGS[lot.commodity];
              return (
                <div
                  key={lot.id}
                  onClick={() => setActiveQrLot(lot)}
                  className={`cursor-pointer rounded-xl border p-3 transition ${
                    activeQrLot?.id === lot.id
                      ? 'border-emerald-600 bg-emerald-50/40'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 font-mono">{lot.id}</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cfg.bgBadge}`}>
                        {cfg.shortName}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> {lot.currentStage.toUpperCase()}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-600">
                    Plot {lot.plotId} • {lot.farmerName} • <strong>{lot.quantityKg} kg</strong>
                  </div>
                  {Object.keys(lot.commodityAttributes).length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {Object.entries(lot.commodityAttributes).map(([k, v]) => (
                        <span
                          key={k}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-700"
                        >
                          {k}: <strong>{String(v)}</strong>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
