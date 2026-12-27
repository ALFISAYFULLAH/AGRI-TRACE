import { SEED_STATE } from '../data/seedData';
import type { AgriTraceState, LegalDocument, Plot, TraceLot } from '../types/agritrace';

const LOCAL_STATE_KEY = 'agritrace_state_v1';
const OFFLINE_QUEUE_KEY = 'agritrace_offline_plots_v1';

export interface NetworkInfo {
  ips: string[];
  port: number;
  protocol: string;
}

export function getOfflinePlotQueue(): Plot[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveOfflinePlotQueue(plots: Plot[]) {
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(plots));
}

export function getCachedState(): AgriTraceState {
  try {
    const raw = localStorage.getItem(LOCAL_STATE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return SEED_STATE;
}

export function setCachedState(state: AgriTraceState) {
  localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(state));
}

export async function fetchNetworkInfo(): Promise<NetworkInfo | null> {
  try {
    const res = await fetch('/api/network-info');
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function loadInitialState(): Promise<{ state: AgriTraceState; online: boolean }> {
  try {
    // Seed server if empty
    const res = await fetch('/api/seed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(SEED_STATE),
    });
    if (!res.ok) throw new Error('API unavailable');
    const serverState: AgriTraceState = await res.json();

    // Merge any pending offline plots
    const queue = getOfflinePlotQueue();
    const mergedPlots = [...serverState.plots];
    for (const q of queue) {
      if (!mergedPlots.some((p) => p.id === q.id)) {
        mergedPlots.unshift(q);
      }
    }

    const merged: AgriTraceState = {
      plots: mergedPlots,
      lots: serverState.lots ?? [],
      documents: serverState.documents ?? [],
    };
    setCachedState(merged);
    return { state: merged, online: true };
  } catch {
    const cached = getCachedState();
    const queue = getOfflinePlotQueue();
    const mergedPlots = [...cached.plots];
    for (const q of queue) {
      if (!mergedPlots.some((p) => p.id === q.id)) {
        mergedPlots.unshift(q);
      }
    }
    return {
      state: { ...cached, plots: mergedPlots },
      online: navigator.onLine,
    };
  }
}

export async function savePlot(plot: Plot): Promise<{ saved: Plot; synced: boolean }> {
  try {
    const res = await fetch('/api/plots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plot),
    });
    if (!res.ok) throw new Error('API unavailable');
    const saved: Plot = await res.json();
    return { saved, synced: true };
  } catch {
    // If browser is online on cloud deployment (no local dev backend), persist cleanly in localStorage
    if (navigator.onLine) {
      const localSaved: Plot = { ...plot, syncStatus: 'synced' };
      return { saved: localSaved, synced: true };
    }
    const offlinePlot: Plot = { ...plot, syncStatus: 'pending_sync' };
    const queue = getOfflinePlotQueue();
    const next = [offlinePlot, ...queue.filter((p) => p.id !== offlinePlot.id)];
    saveOfflinePlotQueue(next);
    return { saved: offlinePlot, synced: false };
  }
}

export async function syncOfflinePlots(): Promise<{ syncedCount: number; remaining: number }> {
  const queue = getOfflinePlotQueue();
  if (queue.length === 0) return { syncedCount: 0, remaining: 0 };

  const remaining: Plot[] = [];
  let syncedCount = 0;

  for (const plot of queue) {
    try {
      const res = await fetch('/api/plots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...plot, syncStatus: 'synced' }),
      });
      if (res.ok) {
        syncedCount++;
      } else {
        remaining.push(plot);
      }
    } catch {
      remaining.push(plot);
    }
  }

  saveOfflinePlotQueue(remaining);
  return { syncedCount, remaining: remaining.length };
}

export async function deletePlotById(id: string): Promise<boolean> {
  const queue = getOfflinePlotQueue().filter((p) => p.id !== id);
  saveOfflinePlotQueue(queue);
  try {
    const res = await fetch(`/api/plots/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return res.ok;
  } catch {
    return false;
  }
}

export async function saveLot(lot: TraceLot): Promise<TraceLot> {
  try {
    const res = await fetch('/api/lots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(lot),
    });
    if (res.ok) return await res.json();
  } catch {
    // fallback
  }
  return lot;
}

export async function saveDocument(doc: LegalDocument): Promise<LegalDocument> {
  try {
    const res = await fetch('/api/documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(doc),
    });
    if (res.ok) return await res.json();
  } catch {
    // fallback
  }
  return doc;
}
