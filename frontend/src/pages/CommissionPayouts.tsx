import React, { useState, useEffect } from 'react';
import {
  Wallet, Landmark, Upload, CheckCircle2, Clock, XCircle, AlertTriangle,
  Eye, X, RefreshCw, Plus, FileImage
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import toast from 'react-hot-toast';
import { cn, localDateKey } from '@/lib/utils';

const FALLBACK_BASE_URL = 'http://localhost/awee-babycare/backend/api';

const STATUS_STYLE: Record<string, string> = {
  'Menunggu Konfirmasi': 'bg-amber-100 text-amber-800 border-amber-200',
  'Diterima': 'bg-emerald-100 text-emerald-800 border-emerald-200',
  'Ditolak': 'bg-error-container/40 text-error border-error/30',
};

export default function CommissionPayouts() {
  const baseUrl = import.meta.env.VITE_API_BASE_URL || FALLBACK_BASE_URL;
  const commissionsUploadUrl = baseUrl.replace('/api', '/uploads/commissions');

  const actorId = (() => {
    try { return JSON.parse(localStorage.getItem('user_session') || '{}').id ?? 1; } catch { return 1; }
  })();

  const [summaries, setSummaries] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [isLoading, setIsLoading] = useState(true);

  // Modal buat pencairan
  const [selectedTherapist, setSelectedTherapist] = useState<any | null>(null);
  const [eligibleItems, setEligibleItems] = useState<any[]>([]);
  const [selectedApptIds, setSelectedApptIds] = useState<number[]>([]);
  const [isLoadingEligible, setIsLoadingEligible] = useState(false);
  const [tanggalTransfer, setTanggalTransfer] = useState(localDateKey(new Date()));
  const [catatanAdmin, setCatatanAdmin] = useState('');
  const [buktiFile, setBuktiFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal detail / resubmit
  const [detailPayout, setDetailPayout] = useState<any | null>(null);
  const [resubmitPayout, setResubmitPayout] = useState<any | null>(null);
  const [resubmitDate, setResubmitDate] = useState(localDateKey(new Date()));
  const [resubmitNote, setResubmitNote] = useState('');
  const [resubmitFile, setResubmitFile] = useState<File | null>(null);

  const formatRupiah = (n: number | string) =>
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(Number(n) || 0);

  const fetchAll = async () => {
    setIsLoading(true);
    try {
      const [resSum, resList] = await Promise.all([
        fetch(`${baseUrl}/commission_payouts.php?action=summary`),
        fetch(`${baseUrl}/commission_payouts.php${statusFilter !== 'All' ? `?status=${encodeURIComponent(statusFilter)}` : ''}`),
      ]);
      const jsonSum = await resSum.json();
      const jsonList = await resList.json();
      if (jsonSum.status === 200) setSummaries(jsonSum.data || []);
      if (jsonList.status === 200) setPayouts(jsonList.data || []);
    } catch {
      toast.error('Gagal memuat data komisi.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [statusFilter]);

  const openCreateModal = async (therapistSummary: any) => {
    setSelectedTherapist(therapistSummary);
    setTanggalTransfer(localDateKey(new Date()));
    setCatatanAdmin('');
    setBuktiFile(null);
    setIsLoadingEligible(true);
    try {
      const res = await fetch(`${baseUrl}/commission_payouts.php?action=eligible&id_therapist=${therapistSummary.id_therapist}`);
      const json = await res.json();
      if (json.status === 200) {
        const list = json.data || [];
        setEligibleItems(list);
        setSelectedApptIds(list.map((it: any) => it.id));
      } else {
        setEligibleItems([]);
        setSelectedApptIds([]);
      }
    } catch {
      toast.error('Gagal memuat daftar transaksi eligible.');
    } finally {
      setIsLoadingEligible(false);
    }
  };

  const toggleAppt = (id: number) => {
    setSelectedApptIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const selectedTotal = eligibleItems
    .filter(it => selectedApptIds.includes(it.id))
    .reduce((sum, it) => sum + Number(it.total_komisi_kunjungan || 0), 0);

  const handleCreatePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTherapist) return;
    if (selectedApptIds.length === 0) {
      toast.error('Pilih minimal 1 transaksi untuk dicairkan.');
      return;
    }
    if (!buktiFile) {
      toast.error('Wajib mengunggah bukti transfer komisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('id_therapist', String(selectedTherapist.id_therapist));
      fd.append('appointment_ids', JSON.stringify(selectedApptIds));
      fd.append('tanggal_transfer', tanggalTransfer);
      fd.append('catatan_admin', catatanAdmin);
      fd.append('actor_id', String(actorId));
      fd.append('bukti_transfer', buktiFile);

      const res = await fetch(`${baseUrl}/commission_payouts.php`, { method: 'POST', body: fd });
      const json = await res.json();
      if (json.status === 201) {
        toast.success(json.message);
        setSelectedTherapist(null);
        fetchAll();
      } else {
        toast.error(json.message || 'Gagal membuat pencairan.');
      }
    } catch {
      toast.error('Terjadi kesalahan jaringan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resubmitPayout) return;
    setIsSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('id', String(resubmitPayout.id));
      fd.append('tanggal_transfer', resubmitDate);
      fd.append('catatan_admin', resubmitNote);
      fd.append('actor_id', String(actorId));
      if (resubmitFile) fd.append('bukti_transfer', resubmitFile);

      const res = await fetch(`${baseUrl}/commission_payouts.php?action=resubmit`, { method: 'POST', body: fd });
      const json = await res.json();
      if (json.status === 200) {
        toast.success(json.message);
        setResubmitPayout(null);
        fetchAll();
      } else {
        toast.error(json.message || 'Gagal mengirim ulang pencairan.');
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
          <h1 className="text-3xl font-extrabold text-on-surface tracking-tight">Pencairan Komisi Terapis</h1>
          <p className="text-on-surface-variant mt-1">
            Kelola pembayaran komisi untuk transaksi berstatus <strong>Selesai</strong> &amp; <strong>Verified</strong>, lalu tunggu konfirmasi terima dari terapis.
          </p>
        </div>
        <button
          onClick={fetchAll}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-surface-container-lowest border border-surface-container-high hover:bg-surface-container rounded-full text-sm font-bold"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {/* Ringkasan per Terapis */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {summaries.map((t) => (
          <div key={t.id_therapist} className="bg-surface-container-lowest rounded-3xl p-6 border border-surface-container-high shadow-sm flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-extrabold text-lg text-on-surface">{t.nama_terapis}</h3>
                  {t.nomor_rekening ? (
                    <p className="text-xs font-semibold text-primary flex items-center gap-1 mt-1">
                      <Landmark className="w-3.5 h-3.5" /> {t.nama_bank} • {t.nomor_rekening} ({t.nama_pemilik_rekening})
                    </p>
                  ) : (
                    <p className="text-xs font-semibold text-error flex items-center gap-1 mt-1">
                      <AlertTriangle className="w-3.5 h-3.5" /> Rekening belum dilengkapi
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-2xl bg-surface-container-low border border-surface-container">
                  <span className="text-on-surface-variant block font-bold">Belum Dibayar</span>
                  <span className="font-black text-sm text-secondary mt-0.5 block">{formatRupiah(t.belum_dibayar)}</span>
                </div>
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200/70">
                  <span className="text-amber-700 block font-bold">Menunggu Konf.</span>
                  <span className="font-black text-sm text-amber-800 mt-0.5 block">{formatRupiah(t.menunggu_konfirmasi)}</span>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200/70">
                  <span className="text-emerald-700 block font-bold">Sudah Diterima</span>
                  <span className="font-black text-sm text-emerald-700 mt-0.5 block">{formatRupiah(t.sudah_diterima)}</span>
                </div>
                <div className="p-3 rounded-2xl bg-error-container/20 border border-error/20">
                  <span className="text-error block font-bold">Ditolak</span>
                  <span className="font-black text-sm text-error mt-0.5 block">{formatRupiah(t.ditolak)}</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => openCreateModal(t)}
              disabled={t.belum_dibayar <= 0}
              className="w-full py-3 bg-primary-container text-on-primary-container font-bold text-sm rounded-2xl hover:brightness-110 transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" /> Cairkan Komisi
            </button>
          </div>
        ))}
      </div>

      {/* Daftar Riwayat Pencairan */}
      <div className="bg-surface-container-lowest rounded-3xl border border-surface-container-high shadow-sm overflow-hidden">
        <div className="p-6 border-b border-surface-container flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h2 className="text-xl font-bold text-on-surface flex items-center gap-2">
              <Wallet className="w-5 h-5 text-primary-container" /> Riwayat Pencairan Komisi
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">Pantau status konfirmasi terima dari masing-masing terapis.</p>
          </div>
          <div className="flex flex-wrap gap-1.5 bg-surface-container-low p-1 rounded-2xl">
            {['All', 'Menunggu Konfirmasi', 'Diterima', 'Ditolak'].map(st => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={cn(
                  "px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all",
                  statusFilter === st ? "bg-primary-container text-on-primary-container shadow-sm" : "text-on-surface-variant hover:bg-surface-container"
                )}
              >
                {st === 'All' ? 'Semua' : st}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low">
                <th className="p-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider border-b border-surface-container">ID / Tgl Transfer</th>
                <th className="p-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider border-b border-surface-container">Terapis</th>
                <th className="p-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider border-b border-surface-container">Rekening Tujuan</th>
                <th className="p-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider border-b border-surface-container text-right">Total Komisi</th>
                <th className="p-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider border-b border-surface-container">Status</th>
                <th className="p-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider border-b border-surface-container text-center">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={6} className="p-8 text-center text-sm font-bold text-on-surface-variant">Memuat data...</td></tr>
              ) : payouts.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-sm font-bold text-on-surface-variant">Belum ada data pencairan komisi.</td></tr>
              ) : (
                payouts.map(p => (
                  <tr key={p.id} className="hover:bg-surface-container-low/40 transition-colors">
                    <td className="p-4 border-b border-surface-container">
                      <p className="font-bold text-sm text-on-surface">#KOM-{p.id}</p>
                      <p className="text-xs text-on-surface-variant mt-0.5">{p.tanggal_transfer} • {p.items?.length || 0} TRX</p>
                    </td>
                    <td className="p-4 border-b border-surface-container font-bold text-sm text-on-surface">{p.nama_terapis}</td>
                    <td className="p-4 border-b border-surface-container text-xs">
                      <p className="font-bold text-on-surface">{p.nama_bank_snapshot || '-'} • {p.nomor_rekening_snapshot || '-'}</p>
                      <p className="text-on-surface-variant">{p.nama_pemilik_snapshot || '-'}</p>
                    </td>
                    <td className="p-4 border-b border-surface-container text-right font-black text-emerald-600 whitespace-nowrap">
                      {formatRupiah(p.total_komisi)}
                    </td>
                    <td className="p-4 border-b border-surface-container">
                      <span className={cn("inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border", STATUS_STYLE[p.status] || '')}>
                        {p.status === 'Diterima' && <CheckCircle2 className="w-3 h-3" />}
                        {p.status === 'Menunggu Konfirmasi' && <Clock className="w-3 h-3" />}
                        {p.status === 'Ditolak' && <XCircle className="w-3 h-3" />}
                        {p.status}
                      </span>
                    </td>
                    <td className="p-4 border-b border-surface-container text-center">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => setDetailPayout(p)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-primary-container/10 text-primary-container rounded-xl text-xs font-bold hover:bg-primary-container/20"
                        >
                          <Eye className="w-3.5 h-3.5" /> Detail
                        </button>
                        {p.status === 'Ditolak' && (
                          <button
                            onClick={() => {
                              setResubmitPayout(p);
                              setResubmitDate(localDateKey(new Date()));
                              setResubmitNote(p.catatan_admin || '');
                              setResubmitFile(null);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-secondary-container text-on-secondary-container rounded-xl text-xs font-bold hover:brightness-95"
                          >
                            <Upload className="w-3.5 h-3.5" /> Perbaiki
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Buat Pencairan */}
      <AnimatePresence>
        {selectedTherapist && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setSelectedTherapist(null)}>
            <motion.div initial={{ scale: 0.95, y: 15 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 15 }} onClick={e => e.stopPropagation()} className="bg-surface-container-lowest w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl">
              <div className="sticky top-0 bg-surface-container-lowest px-6 py-4 border-b border-surface-container flex justify-between items-center z-10">
                <h2 className="text-lg font-black text-on-surface">Cairkan Komisi — {selectedTherapist.nama_terapis}</h2>
                <button onClick={() => setSelectedTherapist(null)} className="p-2 bg-surface-container rounded-full"><X className="w-4 h-4" /></button>
              </div>
              <form onSubmit={handleCreatePayout} className="p-6 space-y-5">
                {/* Rekening Snapshot */}
                <div className={cn("p-4 rounded-2xl border text-sm", selectedTherapist.nomor_rekening ? "bg-primary-container/10 border-primary-container/20" : "bg-error-container/20 border-error/30")}>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant mb-1">Rekening Tujuan Transfer</p>
                  {selectedTherapist.nomor_rekening ? (
                    <p className="font-extrabold text-on-surface">{selectedTherapist.nama_bank} • {selectedTherapist.nomor_rekening} a.n. {selectedTherapist.nama_pemilik_rekening}</p>
                  ) : (
                    <p className="font-bold text-error">Terapis belum mengisi data rekening di Master Data / Profil. Anda tetap bisa mengunggah bukti transfer manual.</p>
                  )}
                </div>

                {/* Daftar Transaksi Eligible */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold uppercase text-on-surface-variant">Pilih Transaksi ({selectedApptIds.length}/{eligibleItems.length})</span>
                    {eligibleItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedApptIds(selectedApptIds.length === eligibleItems.length ? [] : eligibleItems.map(i => i.id))}
                        className="text-xs font-bold text-primary-container hover:underline"
                      >
                        {selectedApptIds.length === eligibleItems.length ? 'Batalkan Semua' : 'Pilih Semua'}
                      </button>
                    )}
                  </div>
                  <div className="max-h-56 overflow-y-auto border border-surface-container rounded-2xl divide-y divide-surface-container">
                    {isLoadingEligible ? (
                      <p className="p-4 text-center text-xs font-bold text-on-surface-variant">Memuat transaksi...</p>
                    ) : eligibleItems.length === 0 ? (
                      <p className="p-4 text-center text-xs font-bold text-on-surface-variant">Tidak ada komisi eligible yang belum dibayarkan.</p>
                    ) : (
                      eligibleItems.map(it => (
                        <label key={it.id} className="flex items-center justify-between gap-3 p-3.5 hover:bg-surface-container-low cursor-pointer">
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={selectedApptIds.includes(it.id)}
                              onChange={() => toggleAppt(it.id)}
                              className="w-4 h-4 accent-primary"
                            />
                            <div>
                              <p className="font-bold text-sm text-on-surface">#TRX-{it.id} • {it.nama_pasien}</p>
                              <p className="text-xs text-on-surface-variant">{it.waktu_reservasi}</p>
                            </div>
                          </div>
                          <span className="font-black text-sm text-emerald-600 whitespace-nowrap">{formatRupiah(it.total_komisi_kunjungan)}</span>
                        </label>
                      ))
                    )}
                  </div>
                  <div className="flex justify-between items-center p-3.5 bg-surface-container-low rounded-2xl">
                    <span className="text-xs font-bold uppercase text-on-surface-variant">Total Pencairan</span>
                    <span className="text-lg font-black text-emerald-600">{formatRupiah(selectedTotal)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-on-surface-variant block mb-1">Tanggal Transfer</label>
                    <input type="date" required value={tanggalTransfer} onChange={e => setTanggalTransfer(e.target.value)} className="w-full p-3 bg-surface-container-low border border-surface-container rounded-xl text-sm font-medium outline-none" />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-on-surface-variant block mb-1">Bukti Transfer (Wajib)</label>
                    <input type="file" required accept="image/png,image/jpeg,image/webp" onChange={e => setBuktiFile(e.target.files?.[0] || null)} className="w-full p-2.5 bg-surface-container-low border border-surface-container rounded-xl text-xs font-medium" />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-on-surface-variant block mb-1">Catatan Admin (Opsional)</label>
                  <textarea value={catatanAdmin} onChange={e => setCatatanAdmin(e.target.value)} rows={2} placeholder="Misal: Pencairan komisi periode Desember 2026" className="w-full p-3 bg-surface-container-low border border-surface-container rounded-xl text-sm outline-none resize-none" />
                </div>

                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setSelectedTherapist(null)} className="flex-1 py-3 bg-surface-container rounded-xl font-bold text-sm">Batal</button>
                  <button type="submit" disabled={isSubmitting || selectedApptIds.length === 0} className="flex-1 py-3 bg-primary-container text-on-primary-container rounded-xl font-bold text-sm disabled:opacity-50">
                    {isSubmitting ? 'Menyimpan...' : 'Kirim & Minta Konfirmasi'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Detail Pencairan */}
      <AnimatePresence>
        {detailPayout && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setDetailPayout(null)}>
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} onClick={e => e.stopPropagation()} className="bg-surface-container-lowest w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl">
              <div className="sticky top-0 bg-surface-container-lowest px-6 py-4 border-b border-surface-container flex justify-between items-center z-10">
                <h2 className="text-lg font-black">Detail Pencairan #KOM-{detailPayout.id}</h2>
                <button onClick={() => setDetailPayout(null)} className="p-2 bg-surface-container rounded-full"><X className="w-4 h-4" /></button>
              </div>
              <div className="p-6 space-y-5 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="text-xs text-on-surface-variant">Terapis</p>
                    <p className="font-extrabold text-base">{detailPayout.nama_terapis}</p>
                    <p className="text-xs text-on-surface-variant mt-0.5">{detailPayout.nama_bank_snapshot || '-'} • {detailPayout.nomor_rekening_snapshot || '-'} ({detailPayout.nama_pemilik_snapshot || '-'})</p>
                  </div>
                  <span className={cn("h-fit px-3 py-1 rounded-full text-xs font-bold border", STATUS_STYLE[detailPayout.status] || '')}>{detailPayout.status}</span>
                </div>

                {detailPayout.status === 'Ditolak' && detailPayout.alasan_penolakan && (
                  <div className="p-4 bg-error-container/30 border border-error/30 rounded-2xl text-error">
                    <p className="font-bold text-xs uppercase">Alasan Penolakan / Kendala Terapis:</p>
                    <p className="mt-1 font-medium">{detailPayout.alasan_penolakan}</p>
                  </div>
                )}

                <div className="border border-surface-container rounded-2xl overflow-hidden">
                  <div className="bg-surface-container-low px-4 py-2.5 text-xs font-bold uppercase text-on-surface-variant">Rincian Transaksi</div>
                  <div className="divide-y divide-surface-container">
                    {detailPayout.items?.map((it: any) => (
                      <div key={it.id_appointment} className="px-4 py-3 flex justify-between items-center">
                        <div>
                          <p className="font-bold">#TRX-{it.id_appointment} • {it.nama_pasien}</p>
                          <p className="text-xs text-on-surface-variant">{it.waktu_reservasi}</p>
                        </div>
                        <span className="font-black text-emerald-600">{formatRupiah(it.nominal_komisi_snapshot)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="bg-surface-container-low px-4 py-3 flex justify-between items-center font-black">
                    <span>Total Komisi Ditransfer</span>
                    <span className="text-emerald-600 text-base">{formatRupiah(detailPayout.total_komisi)}</span>
                  </div>
                </div>

                {detailPayout.bukti_transfer_url && (
                  <div>
                    <p className="text-xs font-bold uppercase text-on-surface-variant mb-2 flex items-center gap-1"><FileImage className="w-4 h-4" /> Bukti Transfer</p>
                    <img src={`${commissionsUploadUrl}/${detailPayout.bukti_transfer_url}`} alt="Bukti Transfer Komisi" className="w-full max-h-80 object-contain rounded-2xl border border-surface-container bg-surface-container-low" />
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Kirim Ulang (Ditolak) */}
      <AnimatePresence>
        {resubmitPayout && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setResubmitPayout(null)}>
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} onClick={e => e.stopPropagation()} className="bg-surface-container-lowest w-full max-w-md rounded-3xl shadow-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-surface-container flex justify-between items-center">
                <h2 className="text-lg font-black">Perbaiki #KOM-{resubmitPayout.id}</h2>
                <button onClick={() => setResubmitPayout(null)} className="p-2 bg-surface-container rounded-full"><X className="w-4 h-4" /></button>
              </div>
              <form onSubmit={handleResubmit} className="p-6 space-y-4">
                <div className="p-3 rounded-xl bg-error-container/25 border border-error/20 text-xs text-error font-medium">
                  <strong>Catatan Terapis:</strong> {resubmitPayout.alasan_penolakan}
                </div>
                <div>
                  <label className="text-xs font-bold text-on-surface-variant block mb-1">Tanggal Transfer Baru</label>
                  <input type="date" required value={resubmitDate} onChange={e => setResubmitDate(e.target.value)} className="w-full p-3 bg-surface-container-low border border-surface-container rounded-xl text-sm" />
                </div>
                <div>
                  <label className="text-xs font-bold text-on-surface-variant block mb-1">Upload Bukti Transfer Baru (Opsional)</label>
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => setResubmitFile(e.target.files?.[0] || null)} className="w-full p-2.5 bg-surface-container-low border border-surface-container rounded-xl text-xs" />
                </div>
                <div>
                  <label className="text-xs font-bold text-on-surface-variant block mb-1">Catatan Admin</label>
                  <textarea value={resubmitNote} onChange={e => setResubmitNote(e.target.value)} rows={2} className="w-full p-3 bg-surface-container-low border border-surface-container rounded-xl text-sm resize-none" />
                </div>
                <div className="flex gap-3">
                  <button type="button" onClick={() => setResubmitPayout(null)} className="flex-1 py-3 bg-surface-container rounded-xl font-bold text-sm">Batal</button>
                  <button type="submit" disabled={isSubmitting} className="flex-1 py-3 bg-primary-container text-on-primary-container rounded-xl font-bold text-sm">Kirim Ulang</button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
