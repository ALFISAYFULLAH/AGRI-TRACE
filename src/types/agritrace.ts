export type CommodityType = 'coffee' | 'cocoa' | 'palm_oil' | 'rubber' | 'timber';

export interface GpsPoint {
  lat: number;
  lng: number;
  accuracy: number; // meters
  timestamp: number;
  speed?: number | null;
  headingDeg?: number | null;
  isMoving?: boolean;
}

export interface EmaPoint extends GpsPoint {
  rawLat: number;
  rawLng: number;
  alpha: number;
  isOutlier: boolean;
  distanceFromPrevM: number;
}

export interface SatelliteAssessment {
  ndvi: number;
  sarChangeDb: number;
  landCoverClass: string;
  xgboostRiskScore: number; // 0 - 100
  unetChangeDetected: boolean;
  eudrCutoffStatus: 'compliant' | 'needs_verification' | 'flagged';
  lastChecked: string;
  notes: string;
}

export interface Plot {
  id: string;
  name: string;
  farmerId: string;
  farmerName: string;
  cooperative: string;
  village: string;
  commodity: CommodityType;
  coordinates: [number, number][]; // [lat, lng] smoothed polygon vertices
  rawTrack?: GpsPoint[];
  emaTrack?: EmaPoint[];
  areaHa: number;
  perimeterM: number;
  avgAccuracyM: number;
  outlierCount: number;
  captureMethod: 'gps_walk' | 'gps_corner' | 'manual_map' | 'imported';
  syncStatus: 'synced' | 'pending_sync';
  createdAt: string;
  satellite: SatelliteAssessment;
  documentStatus: 'complete' | 'partial' | 'missing';
}

export interface TraceLot {
  id: string; // Production Lot ID
  processingBatchId: string;
  shipmentId: string;
  plotId: string;
  farmerId: string;
  farmerName: string;
  commodity: CommodityType;
  harvestDate: string;
  quantityKg: number;
  currentStage: 'harvest' | 'processing' | 'warehouse' | 'shipped';
  commodityAttributes: Record<string, string | number>;
  eudrReady: boolean;
  createdAt: string;
}

export interface LegalDocument {
  id: string;
  plotId: string;
  farmerId: string;
  docType: 'e-STDB' | 'SHM/SKT' | 'SVLK/V-Legal' | 'Nota Angkutan' | 'KTP/Identitas';
  fileName: string;
  uploadedAt: string;
  ocrConfidence: number;
  extractedFields: {
    ownerName: string;
    plotRef: string;
    declaredAreaHa: number;
    issueDate: string;
  };
  verificationStatus: 'verified' | 'mismatch' | 'incomplete';
  flags: string[];
}

export interface CommodityFieldDef {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select';
  unit?: string;
  options?: string[];
  placeholder?: string;
}

export interface CommodityConfig {
  id: CommodityType;
  name: string;
  shortName: string;
  color: string;
  bgBadge: string;
  eudrScope: string;
  requiredDocs: string[];
  workflowStages: string[];
  lotFields: CommodityFieldDef[];
}

export interface AgriTraceState {
  plots: Plot[];
  lots: TraceLot[];
  documents: LegalDocument[];
}
