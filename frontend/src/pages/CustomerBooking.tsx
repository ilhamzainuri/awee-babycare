import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Baby, Stethoscope, Plus, X, MapPin, Phone, Calendar, Clock,
  AlertTriangle, CheckCircle2, ChevronDown, Send, ArrowLeft
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, RESERVATION_TIME_SLOTS, OPERATING_HOUR_START, OPERATING_HOUR_END, localDateKey } from '@/lib/utils';
import logo from '../assets/logo.jpg';

const FALLBACK_BASE_URL = 'http://localhost/awee-babycare/backend/api';

interface SuccessInfo {
  kode_booking: string;
  nama_pasien: string;
  waktu_pilihan: string;
  estimasi_total: number;
  jenis_layanan: string;
  wa_admin_link?: string | null;
}

export default function CustomerBooking() {
  const [services, setServices] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<SuccessInfo | null>(null);

  const [formData, setFormData] = useState({
    nama_pasien: '',
    usia_saat_ini: '',
    bb_saat_ini: '',
    jenis_kelamin: 'Laki-laki',
    no_hp_ortu: '',
    link_shareloc: '',
    alamat_lengkap: '',
    keluhan_awal: '',
    tanggal: localDateKey(new Date()),
    jam: '09:00',
  });

  const [treatments, setTreatments] = useState<{ id: number; kategori_id: string; id_service: string }[]>([
    { id: Date.now(), kategori_id: '', id_service: '' },
  ]);

  const baseUrl = import.meta.env.VITE_API_BASE_URL || FALLBACK_BASE_URL;

  useEffect(() => {
    const fetchCatalog = async () => {
      try {
        const [resS, resC] = await Promise.all([
          fetch(`${baseUrl}/services.php`),
          fetch(`${baseUrl}/categories.php`),
        ]);
        const dataS = await resS.json();
        const dataC = await resC.json();
        if (dataS.status === 200) setServices(dataS.data || []);
        if (dataC.status === 200) setCategories(dataC.data || []);
      } catch (e) {
        console.error('Gagal memuat daftar layanan', e);
      }
    };
    fetchCatalog();
  }, [baseUrl]);

  const getCategoryType = (katId: string): 'outlet' | 'homecare' | 'other' => {
    const found = categories.find(c => c.id.toString() === katId.toString());
    if (!found) return 'other';
    const name = (found.nama_kategori || '').toLowerCase();
    if (name.includes('outlet')) return 'outlet';
    if (name.includes('homecare')) return 'homecare';
    return 'other';
  };

  const selectedTypes = treatments
    .map(t => getCategoryType(t.kategori_id))
    .filter((t): t is 'outlet' | 'homecare' => t === 'outlet' || t === 'homecare');
  const activeServiceType: 'outlet' | 'homecare' | null =
    selectedTypes.length > 0 ? selectedTypes[0] : null;
  const isOutletService = activeServiceType === 'outlet';

  const estimatedTotal = treatments.reduce((sum, t) => {
    const svc = services.find(s => s.id.toString() === t.id_service.toString());
    return sum + (svc ? Number(svc.harga_saat_ini) : 0);
  }, 0);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    let val = e.target.value;
    if (e.target.name === 'no_hp_ortu') val = val.replace(/[^0-9]/g, '');
    setFormData(prev => ({ ...prev, [e.target.name]: val }));
  };

  const addTreatment = () => setTreatments([...treatments, { id: Date.now() + Math.random(), kategori_id: '', id_service: '' }]);

  const removeTreatment = (id: number) => {
    if (treatments.length > 1) {
      const remaining = treatments.filter(t => t.id !== id);
      setTreatments(remaining);
      const types = remaining.map(t => getCategoryType(t.kategori_id));
      if (!types.includes('outlet') || !types.includes('homecare')) setCategoryError(null);
    }
  };

  const updateTreatmentCategory = (id: number, kategori_id: string) => {
    if (!kategori_id) {
      setTreatments(treatments.map(t => t.id === id ? { ...t, kategori_id: '', id_service: '' } : t));
      setCategoryError(null);
      return;
    }
    const newType = getCategoryType(kategori_id);
    const otherSelected = treatments.filter(t => t.id !== id && t.kategori_id);
    if (otherSelected.length > 0 && (newType === 'outlet' || newType === 'homecare')) {
      const existingTypes = otherSelected.map(t => getCategoryType(t.kategori_id));
      if (existingTypes.some(t => (t === 'outlet' || t === 'homecare') && t !== newType)) {
        const activeLabel = existingTypes.find(t => t === 'outlet' || t === 'homecare') === 'outlet' ? 'Outlet' : 'Homecare';
        setCategoryError(`Reservasi hanya bisa memilih 1 tipe lokasi layanan (${activeLabel} saja). Buat reservasi terpisah jika ingin tipe lainnya.`);
        return;
      }
    }
    setCategoryError(null);
    setTreatments(treatments.map(t => t.id === id ? { ...t, kategori_id, id_service: '' } : t));
  };

  const updateTreatmentService = (id: number, id_service: string) => {
    setTreatments(treatments.map(t => t.id === id ? { ...t, id_service } : t));
  };

  const formatRupiah = (angka: number) =>
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(angka);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (treatments.some(t => !t.id_service)) {
      setErrorMsg('Mohon lengkapi pilihan layanan treatment Anda.');
      return;
    }

    const waktuPilihan = `${formData.tanggal} ${formData.jam}:00`;
    if (new Date(`${formData.tanggal}T${formData.jam}:00`).getTime() < Date.now()) {
      setErrorMsg('Tanggal dan jam yang dipilih tidak boleh di masa lalu. Silakan pilih waktu mendatang.');
      return;
    }

    const trimmedAddr = formData.alamat_lengkap.trim();
    if (!isOutletService && (!trimmedAddr || trimmedAddr === '-')) {
      setErrorMsg('Alamat lengkap wajib diisi untuk layanan Homecare.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(`${baseUrl}/customer_reservations.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nama_pasien: formData.nama_pasien.trim(),
          usia_saat_ini: formData.usia_saat_ini.trim(),
          bb_saat_ini: formData.bb_saat_ini.trim(),
          jenis_kelamin: formData.jenis_kelamin,
          no_hp_ortu: formData.no_hp_ortu.trim(),
          alamat_lengkap: isOutletService ? (trimmedAddr || '-') : trimmedAddr,
          link_shareloc: formData.link_shareloc.trim(),
          keluhan_awal: formData.keluhan_awal.trim(),
          waktu_pilihan: waktuPilihan,
          service_ids: treatments.map(t => Number(t.id_service)),
        }),
      });
      const result = await res.json();
      if (result.status === 201) {
        setSuccessInfo(result.data);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setErrorMsg(result.message || 'Gagal mengirim reservasi.');
      }
    } catch {
      setErrorMsg('Terjadi kesalahan jaringan. Silakan coba beberapa saat lagi.');
    } finally {
      setIsLoading(false);
    }
  };

  const resetForm = () => {
    setSuccessInfo(null);
    setErrorMsg(null);
    setCategoryError(null);
    setFormData({
      nama_pasien: '',
      usia_saat_ini: '',
      bb_saat_ini: '',
      jenis_kelamin: 'Laki-laki',
      no_hp_ortu: '',
      link_shareloc: '',
      alamat_lengkap: '',
      keluhan_awal: '',
      tanggal: localDateKey(new Date()),
      jam: '09:00',
    });
    setTreatments([{ id: Date.now(), kategori_id: '', id_service: '' }]);
  };

  return (
    <div className="min-h-screen bg-surface py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Header Brand */}
        <div className="flex items-center justify-between bg-surface-container-lowest p-5 rounded-3xl border border-surface-container shadow-sm">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl overflow-hidden border border-surface-container-high shrink-0">
              <img src={logo} alt="Awee Babycare" className="w-full h-full object-cover" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-primary-container tracking-tight">Reservasi Mandiri</h1>
              <p className="text-xs sm:text-sm text-on-surface-variant font-medium">Awee Babycare • Jam operasional {OPERATING_HOUR_START} – {OPERATING_HOUR_END} WIB</p>
            </div>
          </div>
          <Link to="/login" className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-on-surface-variant bg-surface-container hover:bg-surface-container-high rounded-full transition-all">
            <ArrowLeft className="w-3.5 h-3.5" /> Login Staf
          </Link>
        </div>

        {/* Kartu Sukses */}
        {successInfo ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-surface-container-lowest p-8 rounded-[2.5rem] border border-tertiary/30 shadow-xl text-center space-y-6"
          >
            <div className="w-20 h-20 mx-auto rounded-full bg-tertiary-container/20 text-tertiary flex items-center justify-center">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <div>
              <h2 className="text-2xl font-black text-on-surface">Reservasi Terkirim!</h2>
              <p className="text-sm text-on-surface-variant mt-2">
                Terima kasih telah melakukan reservasi mandiri. Admin kami akan segera menghubungi Anda melalui WhatsApp untuk konfirmasi bidan & jadwal.
              </p>
            </div>
            <div className="bg-surface-container-low rounded-2xl p-5 border border-surface-container text-left space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Kode Booking</span>
                <span className="font-black text-primary-container">{successInfo.kode_booking}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Nama Pasien</span>
                <span className="font-bold text-on-surface">{successInfo.nama_pasien}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Jenis Layanan</span>
                <span className="font-bold text-on-surface">{successInfo.jenis_layanan}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Waktu Pilihan</span>
                <span className="font-bold text-on-surface">
                  {new Date(successInfo.waktu_pilihan.replace(' ', 'T')).toLocaleString('id-ID', {
                    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
                  })} WIB
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-surface-container">
                <span className="font-bold text-on-surface">Estimasi Biaya</span>
                <span className="font-black text-emerald-600">{formatRupiah(successInfo.estimasi_total)}</span>
              </div>
            </div>
            {successInfo.wa_admin_link && (
              <a
                href={successInfo.wa_admin_link}
                target="_blank"
                rel="noreferrer"
                className="w-full py-3.5 bg-[#25D366] text-white font-black rounded-2xl hover:brightness-95 transition-all flex items-center justify-center gap-2 text-sm"
              >
                <Phone className="w-4 h-4" /> Kirim Konfirmasi via WhatsApp
              </a>
            )}
            <button
              type="button"
              onClick={resetForm}
              className="w-full py-4 bg-primary-container text-on-primary-container font-black rounded-2xl hover:brightness-110 transition-all"
            >
              Buat Reservasi Lainnya
            </button>
          </motion.div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {errorMsg && (
              <div className="p-4 rounded-2xl bg-error-container/30 text-error border border-error/30 flex items-center gap-3 text-sm font-bold">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Identitas Pasien */}
            <section className="bg-surface-container-lowest p-6 rounded-[2rem] border border-surface-container-high shadow-sm space-y-5">
              <div className="flex items-center gap-3 border-b border-surface-container pb-3">
                <div className="p-2.5 bg-primary-container/10 text-primary-container rounded-xl"><Baby className="w-5 h-5" /></div>
                <h2 className="text-lg font-bold text-primary-container">Data Pasien</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1">Nama Pasien</label>
                  <input required name="nama_pasien" value={formData.nama_pasien} onChange={handleInputChange} type="text" placeholder="Nama lengkap bayi / anak / ibu" className="w-full px-4 py-3.5 bg-surface-container border border-surface-container-highest rounded-2xl text-sm font-medium focus:ring-2 focus:ring-primary-container outline-none" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1">Usia Saat Ini</label>
                  <input name="usia_saat_ini" value={formData.usia_saat_ini} onChange={handleInputChange} type="text" placeholder="Misal: 8 Bulan" className="w-full px-4 py-3.5 bg-surface-container border border-surface-container-highest rounded-2xl text-sm font-medium focus:ring-2 focus:ring-primary-container outline-none" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1">Berat Badan (kg)</label>
                  <input name="bb_saat_ini" value={formData.bb_saat_ini} onChange={handleInputChange} type="number" step="0.1" placeholder="0.0" className="w-full px-4 py-3.5 bg-surface-container border border-surface-container-highest rounded-2xl text-sm font-medium focus:ring-2 focus:ring-primary-container outline-none" />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1">Jenis Kelamin</label>
                  <select name="jenis_kelamin" value={formData.jenis_kelamin} onChange={handleInputChange} className="w-full px-4 py-3.5 bg-surface-container border border-surface-container-highest rounded-2xl text-sm font-medium focus:ring-2 focus:ring-primary-container outline-none">
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </div>
              </div>
            </section>

            {/* Pilihan Layanan */}
            <section className="bg-surface-container-lowest p-6 rounded-[2rem] border border-surface-container-high shadow-sm space-y-5">
              <div className="flex items-center justify-between border-b border-surface-container pb-3">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-tertiary-container/10 text-tertiary rounded-xl"><Stethoscope className="w-5 h-5" /></div>
                  <div>
                    <h2 className="text-lg font-bold text-tertiary">Pilih Layanan Treatment</h2>
                    <p className="text-[11px] text-on-surface-variant">Pilih 1 tipe lokasi saja (Outlet atau Homecare).</p>
                  </div>
                </div>
                {activeServiceType && (
                  <span className={cn(
                    "text-[10px] font-black px-3 py-1 rounded-full border uppercase",
                    activeServiceType === 'outlet' ? "bg-blue-500/10 text-blue-600 border-blue-500/20" : "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                  )}>
                    {activeServiceType}
                  </span>
                )}
              </div>

              <div className="space-y-4">
                <AnimatePresence mode="popLayout">
                  {treatments.map((t, idx) => (
                    <motion.div layout key={t.id} className="p-4 bg-surface-container-low rounded-2xl border border-surface-container relative">
                      {treatments.length > 1 && (
                        <button type="button" onClick={() => removeTreatment(t.id)} className="absolute top-3 right-3 p-1.5 text-on-surface-variant hover:text-error rounded-full">
                          <X className="w-4 h-4" />
                        </button>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pr-6">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-on-surface-variant uppercase">Kategori {idx + 1}</label>
                          <div className="relative">
                            <select required value={t.kategori_id} onChange={e => updateTreatmentCategory(t.id, e.target.value)} className="w-full appearance-none px-3 py-3 bg-surface-container-lowest border border-surface-container rounded-xl text-xs font-bold focus:ring-2 focus:ring-tertiary outline-none">
                              <option value="">-- Pilih Kategori --</option>
                              {categories.map(c => <option key={c.id} value={c.id}>{c.nama_kategori}</option>)}
                            </select>
                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-outline pointer-events-none" />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-on-surface-variant uppercase">Layanan {idx + 1}</label>
                          <div className="relative">
                            <select required disabled={!t.kategori_id} value={t.id_service} onChange={e => updateTreatmentService(t.id, e.target.value)} className="w-full appearance-none px-3 py-3 bg-surface-container-lowest border border-surface-container rounded-xl text-xs font-bold focus:ring-2 focus:ring-tertiary outline-none disabled:opacity-50">
                              <option value="" disabled>{t.kategori_id ? 'Pilih Layanan...' : 'Pilih kategori dulu'}</option>
                              {services.filter(s => s.kategori_id?.toString() === t.kategori_id).map(s => (
                                <option key={s.id} value={s.id}>{s.nama_layanan} - {formatRupiah(Number(s.harga_saat_ini))}</option>
                              ))}
                            </select>
                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-outline pointer-events-none" />
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>

                {categoryError && (
                  <p className="text-xs font-bold text-error bg-error-container/20 p-3 rounded-xl border border-error/20">{categoryError}</p>
                )}

                <button type="button" onClick={addTreatment} className="w-full py-3 border-2 border-dashed border-tertiary/30 text-tertiary font-bold rounded-2xl hover:bg-tertiary-container/10 transition-all flex items-center justify-center gap-2 text-xs uppercase tracking-wider">
                  <Plus className="w-4 h-4" /> Tambah Layanan
                </button>

                {estimatedTotal > 0 && (
                  <div className="flex justify-between items-center p-4 bg-primary-container/10 rounded-2xl border border-primary-container/20">
                    <span className="text-xs font-bold text-primary-container uppercase">Estimasi Total Biaya</span>
                    <span className="text-lg font-black text-primary-container">{formatRupiah(estimatedTotal)}</span>
                  </div>
                )}
              </div>
            </section>

            {/* Jadwal & Kontak */}
            <section className="bg-surface-container-lowest p-6 rounded-[2rem] border border-surface-container-high shadow-sm space-y-5">
              <div className="flex items-center gap-3 border-b border-surface-container pb-3">
                <div className="p-2.5 bg-secondary-container/20 text-secondary rounded-xl"><Calendar className="w-5 h-5" /></div>
                <h2 className="text-lg font-bold text-secondary">Jadwal, Kontak & Lokasi</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1 flex items-center gap-1"><Calendar className="w-3 h-3" /> Tanggal</label>
                  <input required type="date" name="tanggal" min={localDateKey(new Date())} value={formData.tanggal} onChange={handleInputChange} className="w-full px-4 py-3.5 bg-surface-container border border-surface-container-highest rounded-2xl text-sm font-medium focus:ring-2 focus:ring-secondary outline-none" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1 flex items-center gap-1"><Clock className="w-3 h-3" /> Jam ({OPERATING_HOUR_START}–{OPERATING_HOUR_END} WIB)</label>
                  <select required name="jam" value={formData.jam} onChange={handleInputChange} className="w-full px-4 py-3.5 bg-surface-container border border-surface-container-highest rounded-2xl text-sm font-bold focus:ring-2 focus:ring-secondary outline-none">
                    {RESERVATION_TIME_SLOTS.map(slot => (
                      <option key={slot} value={slot}>{slot} WIB</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1 flex items-center gap-1"><Phone className="w-3 h-3" /> No. WhatsApp</label>
                  <input required name="no_hp_ortu" value={formData.no_hp_ortu} onChange={handleInputChange} type="tel" inputMode="numeric" placeholder="08..." className="w-full px-4 py-3.5 bg-surface-container border border-surface-container-highest rounded-2xl text-sm font-medium focus:ring-2 focus:ring-primary-container outline-none" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1 flex items-center gap-1 flex-wrap">
                    <MapPin className="w-3 h-3" /> Shareloc Link {isOutletService && <span className="text-blue-600 normal-case">(Opsional)</span>}
                  </label>
                  <input name="link_shareloc" value={formData.link_shareloc} onChange={handleInputChange} type={isOutletService ? 'text' : 'url'} placeholder={isOutletService ? "Kosongkan atau isi '-'" : "Google Maps URL"} className="w-full px-4 py-3.5 bg-surface-container border border-surface-container-highest rounded-2xl text-sm font-medium focus:ring-2 focus:ring-primary-container outline-none" />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1 flex items-center gap-1 flex-wrap">
                    Alamat Lengkap {isOutletService && <span className="text-blue-600 normal-case">(Opsional untuk Outlet/Klinik)</span>}
                  </label>
                  <textarea required={!isOutletService} name="alamat_lengkap" value={formData.alamat_lengkap} onChange={handleInputChange} rows={2} placeholder={isOutletService ? "Opsional — kosongkan atau isi '-' untuk Outlet" : "Alamat lengkap kunjungan homecare..."} className="w-full px-4 py-3.5 bg-surface-container border border-surface-container-highest rounded-2xl text-sm font-medium focus:ring-2 focus:ring-primary-container outline-none resize-none" />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1">Keluhan / Catatan (Opsional)</label>
                  <textarea name="keluhan_awal" value={formData.keluhan_awal} onChange={handleInputChange} rows={2} placeholder="Misal: batuk ringan, pijat rutin bulanan, dll." className="w-full px-4 py-3.5 bg-surface-container border border-surface-container-highest rounded-2xl text-sm font-medium focus:ring-2 focus:ring-primary-container outline-none resize-none" />
                </div>
              </div>
            </section>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-4 bg-primary-container text-on-primary-container font-black rounded-2xl shadow-lg hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-base disabled:opacity-50"
            >
              <Send className="w-5 h-5" />
              {isLoading ? 'MENGIRIM RESERVASI...' : 'KIRIM RESERVASI MANDIRI'}
            </button>

            <div className="text-center sm:hidden pb-4">
              <Link to="/login" className="text-xs font-bold text-on-surface-variant underline">
                Masuk sebagai Admin / Terapis
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
