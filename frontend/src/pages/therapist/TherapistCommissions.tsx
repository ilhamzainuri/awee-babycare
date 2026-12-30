import React, { useState, useEffect } from 'react';
import {
  Wallet, CheckCircle2, Clock, XCircle, Landmark, Eye, X, AlertTriangle, FileImage, RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import toast from 'react-hot-toast';
import { cn } from '@/lib/utils';

const FALLBACK_BASE_URL = 'http://localhost/awee-babycare/backend/api';

const STATUS_STYLE: Record<string, string> = {
  'Menunggu Konfirmasi': 'bg-amber-100 text-amber-800 border-amber-200',
  'Diterima': 'bg-emerald-100 text-emerald-800 border-emerald-200',
  'Ditolak': 'bg-error-container/40 text-error border-error/30',
};

export default function TherapistCommissions() {
  const baseUrl = import.meta.env.VITE_API_BASE_URL || FALLBACK_BASE_URL;
  const commissionsUploadUrl = baseUrl.replace('/api', '/uploads/commissions');

  const userId = (() => {
    try { return JSON.parse(localStorage.getItem('user_session') || '{}').id ?? null; } catch { return null; }
  })();

  const [payouts, setPayouts] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [isLoading, setIsLoading] = useState(true);

  const [selectedPayout, setSelectedPayout] = useState<any | null>(null);
  const [rejectMode, setRejectMode] = useState(false);
  const [alasanPenolakan, setAlasanPenolakan] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const formatRupiah = (n: number | string) =>
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(Number(n) || 0);

  const fetchPayouts = async () => {
    if (!userId) return;
    setIsLoading(true);
    try {
      const res = await fetch(`${baseUrl}/commission_payouts.php?user_id=${userId}`);
      const json = await res.json();
      if (json.status === 200) setPayouts(json.data || []);
    } catch {
      toast.error('Gagal memuat data penerimaan komisi.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPayouts();
  }, [userId]);

  const filtered = payouts.filter(p => statusFilter === 'All' || p.status === statusFilter);

  const totalPending = payouts.filter(p => p.status === 'Menunggu Konfirmasi').reduce((s, p) => s + Number(p.total_komisi || 0), 0);
  const totalReceived = payouts.filter(p => p.status === 'Diterima').reduce((s, p) => s + Number(p.total_komisi || 0), 0);
  const totalRejected = payouts.filter(p => p.status === 'Ditolak').reduce((s, p) => s + Number(p.total_komisi || 0), 0);

  const handleConfirm = async () => {
    if (!selectedPayout || !userId) return;
    setIsSubmitting(true);
    try {
      const res = await fetch(`${baseUrl}/commission_payouts.php?action=confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selectedPayout.id, user_id: userId }),
      });
      const json = await res.json();
      if (json.status === 200) {
        toast.success('Penerimaan komisi berhasil dikonfirmasi!');
        setSelectedPayout(null);
        fetchPayouts();
      } else {
        toast.error(json.message || 'Gagal mengonfirmasi.');
      }
    } catch {
      toast.error('Terjadi kesalahan jaringan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPayout || !userId) return;
    if (!alasanPenolakan.trim()) {
      toast.error('Wajib mengisi alasan penolakan / kendala.');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await fetch(`${baseUrl}/commission_payouts.php?action=reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selectedPayout.id, user_id: userId, alasan_penolakan: alasanPenolakan.trim() }),
      });
      const json = await res.json();
      if (json.status === 200) {
        toast.success('Laporan kendala komisi dikirim ke admin.');
        setRejectMode(false);
        setAlasanPenolakan('');
        setSelectedPayout(null);
        fetchPayouts();
      } else {
        toast.error(json.message || 'Gagal mengirim laporan.');
      }
    } catch {
      toast.error('Terjadi kesalahan jaringan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-on-surface tracking-tight">Penerimaan Komisi</h1>
          <p className="text-on-surface-variant mt-1">
            Periksa bukti transfer komisi dari admin, lalu konfirmasi terima atau laporkan jika terdapat kendala.
          </p>
        </div>
        <button
          onClick={fetchPayouts}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-surface-container-lowest border border-surface-container-high hover:bg-surface-container rounded-full text-sm font-bold"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {/* Ringkasan KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-amber-50 border border-amber-200 rounded-3xl p-5">
          <p className="text-xs font-bold text-amber-700 uppercase tracking-wider flex items-center gap-1.5">
            <Clock className="w-4 h-4" /> Menunggu Konfirmasi
          </p>
          <p className="text-2xl font-black text-amber-800 mt-1">{formatRupiah(totalPending)}</p>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-5">
          <p className="text-xs font-bold text-emerald-700 uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> Sudah Diterima
          </p>
          <p className="text-2xl font-black text-emerald-700 mt-1">{formatRupiah(totalReceived)}</p>
        </div>
        <div className="bg-error-container/25 border border-error/20 rounded-3xl p-5">
          <p className="text-xs font-bold text-error uppercase tracking-wider flex items-center gap-1.5">
            <XCircle className="w-4 h-4" /> Ditolak / Kendala
          </p>
          <p className="text-2xl font-black text-error mt-1">{formatRupiah(totalRejected)}</p>
        </div>
      </div>

      {/* Filter & Daftar Pencairan */}
      <div className="bg-surface-container-lowest rounded-3xl border border-surface-container-high shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-surface-container flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Wallet className="w-5 h-5 text-primary-container" /> Daftar Transfer Komisi Saya
          </h2>
          <div className="flex flex-wrap gap-1.5 bg-surface-container-low p-1 rounded-2xl">
            {['All', 'Menunggu Konfirmasi', 'Diterima', 'Ditolak'].map(st => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-bold transition-all",
                  statusFilter === st ? "bg-primary-container text-on-primary-container shadow-sm" : "text-on-surface-variant hover:bg-surface-container"
                )}
              >
                {st === 'All' ? 'Semua' : st}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-surface-container">
          {isLoading ? (
            <p className="p-8 text-center text-sm font-bold text-on-surface-variant">Memuat data komisi...</p>
          ) : filtered.length === 0 ? (
            <p className="p-8 text-center text-sm font-bold text-on-surface-variant">Belum ada data transfer komisi pada filter ini.</p>
          ) : (
            filtered.map(p => (
              <div key={p.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-surface-container-low/40 transition-colors">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-black text-on-surface">#KOM-{p.id}</span>
                    <span className={cn("inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border", STATUS_STYLE[p.status] || '')}>
                      {p.status}
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant flex items-center gap-1.5">
                    <Landmark className="w-3.5 h-3.5" /> {p.nama_bank_snapshot || '-'} • {p.nomor_rekening_snapshot || '-'} ({p.tanggal_transfer})
                  </p>
                  <p className="text-xs text-on-surface-variant">{p.items?.length || 0} transaksi termasuk</p>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-4">
                  <span className="text-lg font-black text-emerald-600">{formatRupiah(p.total_komisi)}</span>
                  <button
                    onClick={() => {
                      setSelectedPayout(p);
                      setRejectMode(false);
                      setAlasanPenolakan('');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary-container text-on-primary-container rounded-xl text-xs font-bold hover:brightness-110"
                  >
                    <Eye className="w-3.5 h-3.5" /> {p.status === 'Menunggu Konfirmasi' ? 'Verifikasi' : 'Detail'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Modal Detail & Konfirmasi (mirip Verification Admin) */}
      <AnimatePresence>
        {selectedPayout && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setSelectedPayout(null)}>
            <motion.div initial={{ scale: 0.95, y: 15 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 15 }} onClick={e => e.stopPropagation()} className="bg-surface-container-lowest w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl">
              <div className="sticky top-0 bg-surface-container-lowest px-6 py-4 border-b border-surface-container flex justify-between items-center z-10">
                <h2 className="text-lg font-black">Verifikasi Komisi #KOM-{selectedPayout.id}</h2>
                <button onClick={() => setSelectedPayout(null)} className="p-2 bg-surface-container rounded-full"><X className="w-4 h-4" /></button>
              </div>
              <div className="p-6 space-y-5 text-sm">
                <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container flex flex-wrap justify-between gap-3">
                  <div>
                    <p className="text-xs text-on-surface-variant">Rekening Tujuan Transfer</p>
                    <p className="font-extrabold text-on-surface">{selectedPayout.nama_bank_snapshot || '-'} • {selectedPayout.nomor_rekening_snapshot || '-'}</p>
                    <p className="text-xs text-on-surface-variant">a.n. {selectedPayout.nama_pemilik_snapshot || '-'} • Tgl Transfer: {selectedPayout.tanggal_transfer}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-on-surface-variant">Nominal Ditransfer</p>
                    <p className="text-xl font-black text-emerald-600">{formatRupiah(selectedPayout.total_komisi)}</p>
                  </div>
                </div>

                {selectedPayout.catatan_admin && (
                  <p className="text-xs bg-primary-container/10 text-primary-container p-3 rounded-xl font-medium">
                    <strong>Catatan Admin:</strong> {selectedPayout.catatan_admin}
                  </p>
                )}

                {selectedPayout.status === 'Ditolak' && selectedPayout.alasan_penolakan && (
                  <div className="p-4 bg-error-container/30 border border-error/30 rounded-2xl text-error flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-xs uppercase">Alasan Penolakan Anda</p>
                      <p className="mt-0.5">{selectedPayout.alasan_penolakan}</p>
                    </div>
                  </div>
                )}

                <div className="border border-surface-container rounded-2xl overflow-hidden">
                  <div className="bg-surface-container-low px-4 py-2.5 text-xs font-bold uppercase text-on-surface-variant">Rincian Transaksi</div>
                  <div className="divide-y divide-surface-container">
                    {selectedPayout.items?.map((it: any) => (
                      <div key={it.id_appointment} className="px-4 py-3 flex justify-between items-center">
                        <div>
                          <p className="font-bold">#TRX-{it.id_appointment} • {it.nama_pasien}</p>
                          <p className="text-xs text-on-surface-variant">{it.waktu_reservasi}</p>
                        </div>
                        <span className="font-black text-emerald-600">{formatRupiah(it.nominal_komisi_snapshot)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {selectedPayout.bukti_transfer_url && (
                  <div>
                    <p className="text-xs font-bold uppercase text-on-surface-variant mb-2 flex items-center gap-1"><FileImage className="w-4 h-4" /> Bukti Transfer Admin</p>
                    <img src={`${commissionsUploadUrl}/${selectedPayout.bukti_transfer_url}`} alt="Bukti Transfer" className="w-full max-h-80 object-contain rounded-2xl border border-surface-container bg-surface-container-low" />
                  </div>
                )}

                {selectedPayout.status === 'Menunggu Konfirmasi' && !rejectMode && (
                  <div className="flex flex-col sm:flex-row gap-3 pt-2">
                    <button
                      onClick={() => setRejectMode(true)}
                      disabled={isSubmitting}
                      className="flex-1 py-3 bg-error-container/40 text-error border border-error/30 rounded-xl font-bold text-sm hover:bg-error-container/60"
                    >
                      Tolak / Ada Kendala
                    </button>
                    <button
                      onClick={handleConfirm}
                      disabled={isSubmitting}
                      className="flex-1 py-3 bg-emerald-600 text-white rounded-xl font-bold text-sm hover:bg-emerald-700 flex items-center justify-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4" /> {isSubmitting ? 'Memproses...' : 'Konfirmasi Komisi Diterima'}
                    </button>
                  </div>
                )}

                {selectedPayout.status === 'Menunggu Konfirmasi' && rejectMode && (
                  <form onSubmit={handleReject} className="space-y-3 pt-2 border-t border-surface-container">
                    <label className="text-xs font-bold text-error block">Jelaskan alasan penolakan / kendala:</label>
                    <textarea
                      required
                      rows={3}
                      value={alasanPenolakan}
                      onChange={e => setAlasanPenolakan(e.target.value)}
                      placeholder="Contoh: Dana belum masuk ke rekening / nominal kurang Rp 15.000"
                      className="w-full p-3 bg-surface-container-low border border-error/40 rounded-xl text-sm outline-none resize-none"
                    />
                    <div className="flex gap-3">
                      <button type="button" onClick={() => setRejectMode(false)} className="flex-1 py-3 bg-surface-container rounded-xl font-bold text-sm">Batal</button>
                      <button type="submit" disabled={isSubmitting} className="flex-1 py-3 bg-error text-white rounded-xl font-bold text-sm">Kirim Laporan Kendala</button>
                    </div>
                  </form>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
