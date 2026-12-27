import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  MapPin,
  Network,
  QrCode,
  RefreshCw,
  Satellite,
  ScanText,
  Sprout,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { DocumentAiPanel } from './components/DocumentAiPanel';
import { FieldFencing } from './components/FieldFencing';
import { InteropPanel } from './components/InteropPanel';
import { OverviewDashboard } from './components/OverviewDashboard';
import { SatellitePanel } from './components/SatellitePanel';
import { TraceabilityPanel } from './components/TraceabilityPanel';
import {
  deletePlotById,
  fetchNetworkInfo,
  getOfflinePlotQueue,
  loadInitialState,
  saveDocument,
  saveLot,
  savePlot,
  setCachedState,
  syncOfflinePlots,
  type NetworkInfo,
} from './lib/storage';
import type { AgriTraceState, LegalDocument, Plot, TraceLot } from './types/agritrace';

type TabId = 'overview' | 'fence' | 'satellite' | 'documents' | 'traceability' | 'interop';

function getInitialTab(): TabId {
  const params = new URLSearchParams(window.location.search);
  const t = params.get('tab');
  if (
    t === 'overview' ||
    t === 'fence' ||
    t === 'satellite' ||
    t === 'documents' ||
    t === 'traceability' ||
    t === 'interop'
  ) {
    return t;
  }
  return 'overview';
}

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>(getInitialTab);
  const [state, setState] = useState<AgriTraceState>({ plots: [], lots: [], documents: [] });
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [pendingCount, setPendingCount] = useState<number>(getOfflinePlotQueue().length);
  const [syncing, setSyncing] = useState(false);
  const [networkInfo, setNetworkInfo] = useState<NetworkInfo | null>(null);

  const refreshData = useCallback(async () => {
    const [{ state: loaded, online }, net] = await Promise.all([
      loadInitialState(),
      fetchNetworkInfo(),
    ]);
    setState(loaded);
    setIsOnline(online && navigator.onLine);
    setPendingCount(getOfflinePlotQueue().length);
    if (net) setNetworkInfo(net);
    setLoading(false);
  }, []);

  useEffect(() => {
    refreshData();
    const handleOnline = () => {
      setIsOnline(true);
      syncOfflinePlots().then(() => refreshData());
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshData]);

  const handleSavePlot = async (plot: Plot) => {
    const res = await savePlot(plot);
    setState((prev) => {
      const exists = prev.plots.some((p) => p.id === res.saved.id);
      const nextPlots = exists
        ? prev.plots.map((p) => (p.id === res.saved.id ? res.saved : p))
        : [res.saved, ...prev.plots];
      const next = { ...prev, plots: nextPlots };
      setCachedState(next);
      return next;
    });
    setPendingCount(getOfflinePlotQueue().length);
    return res;
  };

  const handleDeletePlot = async (plotId: string) => {
    await deletePlotById(plotId);
    setState((prev) => {
      const next = { ...prev, plots: prev.plots.filter((p) => p.id !== plotId) };
      setCachedState(next);
      return next;
    });
    setPendingCount(getOfflinePlotQueue().length);
  };

  const handleSaveLot = async (lot: TraceLot) => {
    const saved = await saveLot(lot);
    setState((prev) => {
      const next = { ...prev, lots: [saved, ...prev.lots.filter((l) => l.id !== saved.id)] };
      setCachedState(next);
      return next;
    });
  };

  const handleAddDocument = async (doc: LegalDocument) => {
    const saved = await saveDocument(doc);
    setState((prev) => {
      const next = {
        ...prev,
        documents: [saved, ...prev.documents.filter((d) => d.id !== saved.id)],
      };
      setCachedState(next);
      return next;
    });
  };

  const handleManualSync = async () => {
    setSyncing(true);
    await syncOfflinePlots();
    await refreshData();
    setSyncing(false);
  };

  const navItems: { id: TabId; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
    { id: 'fence', label: 'GPS Fencing', shortLabel: 'Fencing', icon: MapPin },
    { id: 'satellite', label: 'Satellite AI', shortLabel: 'Satelit', icon: Satellite },
    { id: 'documents', label: 'Legal Doc AI', shortLabel: 'Dokumen', icon: ScanText },
    { id: 'traceability', label: 'Traceability & QR', shortLabel: 'Trace QR', icon: QrCode },
    { id: 'interop', label: 'Interoperabilitas', shortLabel: 'Interop', icon: Network },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-20 md:pb-8">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-800 text-white shadow-sm">
              <Sprout className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-slate-900">
                  AGRI-TRACE+
                </h1>
                <span className="hidden sm:inline-block rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  5 Komoditas Strategis
                </span>
              </div>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                Ekosistem Keterlacakan Geospasial Adaptif & Hilirisasi Ekonomi Hijau
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {pendingCount > 0 && (
              <button
                onClick={handleManualSync}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-200"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                Sync ({pendingCount})
              </button>
            )}
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                isOnline ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'
              }`}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {isOnline ? 'Online' : 'Offline'}
            </span>
          </div>
        </div>

        {/* Desktop Nav */}
        <div className="hidden md:block border-t border-slate-100 bg-slate-50/70">
          <nav className="mx-auto flex max-w-7xl gap-1 px-4 py-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-emerald-800 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-3 sm:px-4 py-5">
        {loading ? (
          <div className="flex h-64 items-center justify-center text-sm font-medium text-slate-500">
            Memuat ekosistem AGRI-TRACE+...
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <OverviewDashboard
                plots={state.plots}
                lots={state.lots}
                documents={state.documents}
                networkInfo={networkInfo}
                onGoToFencing={() => setActiveTab('fence')}
              />
            )}
            {activeTab === 'fence' && (
              <FieldFencing
                plots={state.plots}
                onSavePlot={handleSavePlot}
                onDeletePlot={handleDeletePlot}
                isOnline={isOnline}
              />
            )}
            {activeTab === 'satellite' && (
              <SatellitePanel plots={state.plots} onUpdatePlot={handleSavePlot} />
            )}
            {activeTab === 'documents' && (
              <DocumentAiPanel
                plots={state.plots}
                documents={state.documents}
                onAddDocument={handleAddDocument}
              />
            )}
            {activeTab === 'traceability' && (
              <TraceabilityPanel
                plots={state.plots}
                lots={state.lots}
                onSaveLot={handleSaveLot}
              />
            )}
            {activeTab === 'interop' && <InteropPanel />}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex md:hidden border-t border-slate-200 bg-white/95 backdrop-blur px-1 py-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold transition ${
                active ? 'text-emerald-800 bg-emerald-50' : 'text-slate-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default App;
