import { useState } from 'react';
import { AlertCircle, CheckCircle2, FileText, ScanText, Upload } from 'lucide-react';
import type { LegalDocument, Plot } from '../types/agritrace';

interface DocumentAiPanelProps {
  plots: Plot[];
  documents: LegalDocument[];
  onAddDocument: (doc: LegalDocument) => Promise<void>;
}

export function DocumentAiPanel({ plots, documents, onAddDocument }: DocumentAiPanelProps) {
  const [selectedPlotId, setSelectedPlotId] = useState<string>(plots[0]?.id ?? '');
  const [docType, setDocType] = useState<LegalDocument['docType']>('e-STDB');
  const [declaredArea, setDeclaredArea] = useState<string>('1.85');
  const [ownerInput, setOwnerInput] = useState<string>('');
  const [fileName, setFileName] = useState<string>('eSTDB_Upload_Lapangan.pdf');
  const [scanning, setScanning] = useState(false);

  const selectedPlot = plots.find((p) => p.id === selectedPlotId) ?? plots[0];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFileName(file.name);
      if (selectedPlot && !ownerInput) {
        setOwnerInput(selectedPlot.farmerName);
        setDeclaredArea(selectedPlot.areaHa.toFixed(2));
      }
    }
  };

  const handleRunOcr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlot) return;
    setScanning(true);

    const areaVal = parseFloat(declaredArea) || selectedPlot.areaHa;
    const ownerVal = ownerInput.trim() || selectedPlot.farmerName;
    const areaDiffPct = Math.abs(areaVal - selectedPlot.areaHa) / Math.max(selectedPlot.areaHa, 0.01);

    const flags: string[] = [];
    if (areaDiffPct > 0.15) {
      flags.push(
        `Selisih luas dokumen (${areaVal.toFixed(2)} Ha) vs poligon GPS (${selectedPlot.areaHa.toFixed(2)} Ha) > 15%`
      );
    }
    if (!ownerVal.toLowerCase().includes(selectedPlot.farmerName.split(' ')[0].toLowerCase())) {
      flags.push(`Nama pemilik di dokumen ("${ownerVal}") berbeda dengan data petani ("${selectedPlot.farmerName}")`);
    }

    const newDoc: LegalDocument = {
      id: `DOC-${Math.floor(100 + Math.random() * 900)}`,
      plotId: selectedPlot.id,
      farmerId: selectedPlot.farmerId,
      docType,
      fileName,
      uploadedAt: new Date().toISOString(),
      ocrConfidence: Number((91 + Math.random() * 7).toFixed(1)),
      extractedFields: {
        ownerName: ownerVal,
        plotRef: `${selectedPlot.id} / REG-${Math.floor(1000 + Math.random() * 8999)}`,
        declaredAreaHa: areaVal,
        issueDate: new Date().toISOString().slice(0, 10),
      },
      verificationStatus: flags.length === 0 ? 'verified' : 'mismatch',
      flags,
    };

    await onAddDocument(newDoc);
    setScanning(false);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <ScanText className="h-5 w-5 text-emerald-700" />
          Legal Document AI (OCR, NLP & Cross-Check)
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Ekstraksi atribut dokumen (e-STDB, SHM/SKT, SVLK/V-Legal, Nota Angkutan) dan pencocokan otomatis terhadap Farmer ID & luas poligon GPS. AI hanya membantu pemeriksaan administratif.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Upload & Run OCR */}
        <form
          onSubmit={handleRunOcr}
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3"
        >
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Upload className="h-4 w-4 text-emerald-700" />
            Uji Pemeriksaan Dokumen
          </h3>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Plot Lahan</label>
            <select
              value={selectedPlotId}
              onChange={(e) => {
                setSelectedPlotId(e.target.value);
                const p = plots.find((pl) => pl.id === e.target.value);
                if (p) {
                  setOwnerInput(p.farmerName);
                  setDeclaredArea(p.areaHa.toFixed(2));
                }
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium"
            >
              {plots.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.areaHa.toFixed(2)} Ha)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Dokumen</label>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as any)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium"
            >
              <option value="e-STDB">e-STDB (Surat Tanda Daftar Budidaya)</option>
              <option value="SHM/SKT">SHM / SKT (Alas Hak Lahan)</option>
              <option value="SVLK/V-Legal">SVLK / V-Legal (Legalitas Kayu)</option>
              <option value="Nota Angkutan">Nota Angkutan</option>
              <option value="KTP/Identitas">KTP / Identitas Petani</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Unggah Berkas (PDF/JPG/PNG)</label>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={handleFileChange}
              className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-emerald-700 hover:file:bg-emerald-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Terbaca OCR</label>
              <input
                type="text"
                value={ownerInput}
                onChange={(e) => setOwnerInput(e.target.value)}
                placeholder={selectedPlot?.farmerName ?? 'Nama pemilik'}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Luas di Dokumen (Ha)</label>
              <input
                type="number"
                step="0.01"
                value={declaredArea}
                onChange={(e) => setDeclaredArea(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={scanning || !selectedPlot}
            className="w-full rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {scanning ? 'Memproses OCR & NLP...' : 'Jalankan Ekstraksi & Pencocokan'}
          </button>
        </form>

        {/* Document Verification Table */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Hasil Pemeriksaan Dokumen ({documents.length})
          </h3>
          <div className="space-y-2.5">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="rounded-xl border border-slate-200 p-3 hover:border-slate-300 transition"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <FileText className="h-5 w-5 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">{doc.fileName}</span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          {doc.docType}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Plot: <strong>{doc.plotId}</strong> • Pemilik OCR:{' '}
                        <strong>{doc.extractedFields.ownerName}</strong> • Luas:{' '}
                        <strong>{doc.extractedFields.declaredAreaHa} Ha</strong> • Confidence:{' '}
                        <strong>{doc.ocrConfidence}%</strong>
                      </div>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      doc.verificationStatus === 'verified'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {doc.verificationStatus === 'verified' ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5" />
                    )}
                    {doc.verificationStatus === 'verified' ? 'Cocok' : 'Perlu Cek'}
                  </span>
                </div>

                {doc.flags.length > 0 && (
                  <div className="mt-2 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-900">
                    {doc.flags.map((f, i) => (
                      <div key={i}>• {f}</div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
