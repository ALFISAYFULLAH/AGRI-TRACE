import { Database, Lock, Network, Shield } from 'lucide-react';

export function InteropPanel() {
  const systems = [
    {
      name: 'e-STDB (Kementerian Pertanian)',
      scope: 'Kopi, Kakao, Kelapa Sawit, Karet',
      role: 'Sinkronisasi data pekebun swadaya & poligon STDB sesuai persetujuan pemilik data.',
      status: 'Siap Adapter API',
    },
    {
      name: 'SIMONTANA (KLHK)',
      scope: 'Pemantauan Tutupan Hutan Nasional',
      role: 'Referensi silang peta tutupan lahan resmi terhadap batas cutoff EUDR.',
      status: 'Referensi Layer',
    },
    {
      name: 'SVLK / SILK (Sistem Verifikasi Legalitas Kayu)',
      scope: 'Kayu & Produk Turunan',
      role: 'Validasi nomor V-Legal, nota angkutan, dan asal tegakan hutan rakyat.',
      status: 'Siap Adapter API',
    },
    {
      name: 'Sistem Internal Koperasi & Pabrik (ERP)',
      scope: '5 Komoditas Strategis',
      role: 'Pertukaran data timbangan, batch pengolahan, dan sertifikat pengiriman (REST API / GeoJSON).',
      status: 'Aktif (Local REST)',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Network className="h-5 w-5 text-emerald-700" />
          Interoperabilitas & Tata Kelola Data
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          AGRI-TRACE+ tidak menggantikan e-STDB, SIMONTANA, SVLK, atau sistem perusahaan—melainkan berperan sebagai lapisan penghubung sesuai hak akses dan persetujuan pemilik data.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {systems.map((sys) => (
          <div key={sys.name} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-emerald-700 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900">{sys.name}</h3>
              </div>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                {sys.status}
              </span>
            </div>
            <div className="mt-1 text-[11px] font-semibold text-slate-500">Cakupan: {sys.scope}</div>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">{sys.role}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex items-start gap-3">
          <Lock className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-bold text-slate-900">Pembatasan Akses & Persetujuan</h4>
            <p className="text-xs text-slate-600 mt-1">
              Data pribadi petani dan koordinat poligon dikelola berbasis peran (Petani, Koperasi, Pengolah, Pembeli). Pembeli hanya menerima bukti kepatuhan lot & poligon yang telah disetujui.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Shield className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-bold text-slate-900">Pencatatan Aktivitas (Audit Trail)</h4>
            <p className="text-xs text-slate-600 mt-1">
              Setiap perekaman GPS, penyaringan Adaptive EMA, verifikasi dokumen OCR, dan perpindahan lot dicatat waktunya untuk mendukung uji tuntas yang transparan.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
