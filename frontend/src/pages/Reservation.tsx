import React, { useState, useEffect } from 'react';
import { 
  Baby, UserPlus, Stethoscope, Plus, Trash2, Save, 
  MapPin, Phone, ChevronDown, Calendar, X, AlertTriangle, CheckCircle2, Search, Sparkles
} from 'lucide-react';
import { cn, isWithinOperatingHours, OPERATING_HOUR_START, OPERATING_HOUR_END } from '@/lib/utils';
import { motion, AnimatePresence } from 'motion/react';

const FALLBACK_BASE_URL = 'http://localhost/awee-babycare/backend/api';

export default function Reservation() {
  // Master Data States (untuk Dropdown)
  const [therapists, setTherapists] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  
  // UI States
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);
  const [waLinks, setWaLinks] = useState<{ customer?: string | null; therapist?: string | null } | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    nama_pasien: '', usia_saat_ini: '', bb_saat_ini: '', jenis_kelamin: 'Laki-laki',
    no_hp_ortu: '', link_shareloc: '', alamat_lengkap: '', keluhan_awal: '',
    id_therapist: '', waktu_reservasi: '', metode_bayar_admin: 'Cash'
  });

  // Array untuk Multi-Service / Treatments (setiap item memiliki kategori dan layanan tersendiri)
  const [treatments, setTreatments] = useState<{ id: number; kategori_id: string; id_service: string }[]>([
    { id: Date.now(), kategori_id: '', id_service: '' }
  ]);

  // Autocomplete / Panggil Nama Pasien (Reservasi Mandiri Customer & Riwayat Pasien)
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResults, setLookupResults] = useState<any[]>([]);
  const [showLookupDropdown, setShowLookupDropdown] = useState(false);
  const [isSearchingLookup, setIsSearchingLookup] = useState(false);
  const [linkedCustomerBooking, setLinkedCustomerBooking] = useState<{ id: number; kode_booking: string; nama_pasien: string } | null>(null);

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (!showLookupDropdown) return;
      setIsSearchingLookup(true);
      try {
        const baseUrl = import.meta.env.VITE_API_BASE_URL || FALLBACK_BASE_URL;
        const res = await fetch(`${baseUrl}/patient_lookup.php?q=${encodeURIComponent(lookupQuery.trim())}`);
        const json = await res.json();
        if (json.status === 200) {
          setLookupResults(json.data || []);
        }
      } catch (err) {
        console.error('Gagal mencari data pasien', err);
      } finally {
        setIsSearchingLookup(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [lookupQuery, showLookupDropdown]);

  const applyLookupItem = (item: any) => {
    setFormData(prev => ({
      ...prev,
      nama_pasien: item.nama_pasien || '',
      usia_saat_ini: item.usia_saat_ini || '',
      bb_saat_ini: item.bb_saat_ini || '',
      jenis_kelamin: item.jenis_kelamin || 'Laki-laki',
      no_hp_ortu: (item.no_hp_ortu || '').replace(/[^0-9]/g, ''),
      alamat_lengkap: item.alamat_lengkap || '',
      link_shareloc: item.link_shareloc || '',
      keluhan_awal: item.keluhan_awal || '',
      waktu_reservasi: item.waktu_pilihan
        ? item.waktu_pilihan.replace(' ', 'T').slice(0, 16)
        : prev.waktu_reservasi,
    }));

    if (Array.isArray(item.services) && item.services.length > 0) {
      setTreatments(
        item.services.map((s: any, idx: number) => ({
          id: Date.now() + idx,
          kategori_id: s.kategori_id ? s.kategori_id.toString() : '',
          id_service: s.id ? s.id.toString() : '',
        }))
      );
      setCategoryError(null);
    }

    if (item.source === 'customer_booking' && item.customer_reservation_id) {
      setLinkedCustomerBooking({
        id: item.customer_reservation_id,
        kode_booking: item.kode_booking,
        nama_pasien: item.nama_pasien,
      });
    } else {
      setLinkedCustomerBooking(null);
    }

    setLookupQuery(item.nama_pasien || '');
    setShowLookupDropdown(false);
  };

  // Ambil Data Master saat komponen dimuat
  useEffect(() => {
    const fetchMasterData = async () => {
      const baseUrl = import.meta.env.VITE_API_BASE_URL || FALLBACK_BASE_URL;
      try {
        const [resTherapists, resServices, resCategories] = await Promise.all([
          fetch(`${baseUrl}/therapists.php`),
          fetch(`${baseUrl}/services.php`),
          fetch(`${baseUrl}/categories.php`)
        ]);
        
        const dataT = await resTherapists.json();
        const dataS = await resServices.json();
        const dataC = await resCategories.json();

        if (dataT.status === 200) setTherapists(dataT.data.filter((t: any) => t.status_aktif === 1)); // Hanya ambil terapis On-Duty
        if (dataS.status === 200) setServices(dataS.data);
        if (dataC.status === 200) setCategories(dataC.data);
      } catch (error) {
        console.error("Gagal mengambil master data", error);
      }
    };
    fetchMasterData();
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    let value = e.target.value;
    if (e.target.name === 'no_hp_ortu') {
      // Hanya izinkan karakter angka (0-9)
      value = value.replace(/[^0-9]/g, '');
    }
    setFormData({ ...formData, [e.target.name]: value });
  };

  // Helper: Deteksi tipe kategori ('outlet', 'homecare', atau 'other')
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

  // Treatment Handlers
  const addTreatment = () => setTreatments([...treatments, { id: Date.now(), kategori_id: '', id_service: '' }]);
  const removeTreatment = (id: number) => {
    if (treatments.length > 1) {
      const remaining = treatments.filter(t => t.id !== id);
      setTreatments(remaining);
      // Cek apakah sisa treatment masih punya konflik
      const types = remaining.map(t => getCategoryType(t.kategori_id));
      const hasOutlet = types.includes('outlet');
      const hasHomecare = types.includes('homecare');
      if (!hasOutlet || !hasHomecare) {
        setCategoryError(null);
      }
    }
  };
  const updateTreatmentCategory = (id: number, kategori_id: string) => {
    if (!kategori_id) {
      setTreatments(treatments.map(t => t.id === id ? { ...t, kategori_id: '', id_service: '' } : t));
      setCategoryError(null);
      return;
    }

    const newType = getCategoryType(kategori_id);

    // Cek apakah ada treatment lain yang sudah dipilih kategorinya
    const otherSelected = treatments.filter(t => t.id !== id && t.kategori_id);
    if (otherSelected.length > 0 && (newType === 'outlet' || newType === 'homecare')) {
      const existingTypes = otherSelected.map(t => getCategoryType(t.kategori_id));
      const hasConflict = existingTypes.some(t => (t === 'outlet' || t === 'homecare') && t !== newType);

      if (hasConflict) {
        const currentActiveType = existingTypes.find(t => t === 'outlet' || t === 'homecare');
        const activeLabel = currentActiveType === 'outlet' ? 'Outlet' : 'Homecare';
        const chosenLabel = newType === 'outlet' ? 'Outlet' : 'Homecare';

        setCategoryError(
          `Perhatian: Reservasi hanya dapat memilih 1 jenis layanan (${activeLabel}). Anda tidak dapat menambahkan layanan kategori ${chosenLabel} dalam satu reservasi yang sama.`
        );
        return;
      }
    }

    // Jika tidak ada konflik, bersihkan categoryError
    setCategoryError(null);
    setTreatments(treatments.map(t => t.id === id ? { ...t, kategori_id, id_service: '' } : t));
  };
  const updateTreatmentService = (id: number, id_service: string) => {
    setTreatments(treatments.map(t => t.id === id ? { ...t, id_service } : t));
  };

  const getMinDatetimeLocal = () => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setMessage(null);

    // Validasi basic
    if (!formData.id_therapist || treatments.some(t => !t.id_service)) {
      setMessage({ type: 'error', text: 'Mohon lengkapi pilihan Terapis dan Layanan.' });
      setIsLoading(false);
      return;
    }

    // Validasi waktu tidak boleh mundur (masa lalu)
    const selectedTime = new Date(formData.waktu_reservasi);
    if (selectedTime.getTime() < Date.now()) {
      setMessage({
        type: 'error',
        text: 'Waktu pelayanan tidak boleh di masa lalu. Silakan pilih waktu saat ini atau di masa depan.'
      });
      setIsLoading(false);
      return;
    }

    // Validasi jam operasional (08:00 - 16:00 WIB)
    if (!isWithinOperatingHours(formData.waktu_reservasi)) {
      setMessage({
        type: 'error',
        text: `Jam reservasi hanya tersedia pukul ${OPERATING_HOUR_START} hingga ${OPERATING_HOUR_END} WIB.`
      });
      setIsLoading(false);
      return;
    }

    // Validasi konsistensi tipe layanan (Outlet vs Homecare)
    const types = treatments.map(t => getCategoryType(t.kategori_id));
    const hasOutlet = types.includes('outlet');
    const hasHomecare = types.includes('homecare');
    if (hasOutlet && hasHomecare) {
      setMessage({
        type: 'error',
        text: 'Perhatian: Reservasi hanya dapat memilih 1 jenis layanan (Homecare saja atau Outlet saja). Tidak dapat menggabungkan layanan Outlet dan Homecare dalam satu reservasi.'
      });
      setIsLoading(false);
      return;
    }

    const trimmedAddress = formData.alamat_lengkap.trim();
    const trimmedShareloc = formData.link_shareloc.trim();

    if (!isOutletService && (!trimmedAddress || trimmedAddress === '-')) {
      setMessage({
        type: 'error',
        text: 'Mohon isi Alamat Lengkap untuk layanan Homecare.'
      });
      setIsLoading(false);
      return;
    }

    // Ubah format HTML datetime-local (T) menjadi format MySQL (Spasi)
    const formattedDate = formData.waktu_reservasi.replace('T', ' ') + ':00';

    // Dapatkan user_id dari session di local storage
    const sessionStr = localStorage.getItem('user_session');
    let userId = null;
    if (sessionStr) {
      try {
        const sessionData = JSON.parse(sessionStr);
        userId = sessionData.id;
      } catch (e) {
        console.error("Gagal membaca session data", e);
      }
    }

    const payload = {
      ...formData,
      alamat_lengkap: isOutletService ? (trimmedAddress || '-') : trimmedAddress,
      link_shareloc: isOutletService ? trimmedShareloc : trimmedShareloc,
      waktu_reservasi: formattedDate,
      treatments,
      user_id: userId,
      customer_reservation_id: linkedCustomerBooking?.id || null,
    };

    try {
      const baseUrl = import.meta.env.VITE_API_BASE_URL || FALLBACK_BASE_URL;
      const response = await fetch(`${baseUrl}/appointments.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      const result = await response.json();
      
      if (result.status === 201) {
        setMessage({ type: 'success', text: result.message });
        setWaLinks(result.data?.wa_links || null);
        // Reset Form setelah sukses
        setFormData({
          nama_pasien: '', usia_saat_ini: '', bb_saat_ini: '', jenis_kelamin: 'Laki-laki',
          no_hp_ortu: '', link_shareloc: '', alamat_lengkap: '', keluhan_awal: '',
          id_therapist: '', waktu_reservasi: '', metode_bayar_admin: 'Cash'
        });
        setTreatments([{ id: Date.now(), kategori_id: '', id_service: '' }]);
        setLinkedCustomerBooking(null);
        setLookupQuery('');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setMessage({ type: 'error', text: result.message });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Terjadi kesalahan jaringan.' });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-8 max-w-3xl mx-auto">
      <div className="text-center sm:text-left">
        <h1 className="text-3xl font-extrabold text-on-surface tracking-tight">New Reservation</h1>
        <p className="text-on-surface-variant font-medium mt-1">Schedule specialized pediatric treatments for your patient.</p>
      </div>

      {message && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className={cn("p-4 rounded-2xl border space-y-3", message.type === 'success' ? "bg-tertiary-container/20 text-tertiary border-tertiary/20" : "bg-error-container/20 text-error border-error/20")}>
          <div className="flex items-center gap-3">
            {message.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
            <span className="font-bold">{message.text}</span>
          </div>
          {message.type === 'success' && (waLinks?.customer || waLinks?.therapist) && (
            <div className="flex flex-wrap gap-2 pl-8">
              {waLinks.customer && (
                <a href={waLinks.customer} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#25D366] text-white text-xs font-bold hover:brightness-95">
                  <Phone className="w-3.5 h-3.5" /> Kirim WA Customer
                </a>
              )}
              {waLinks.therapist && (
                <a href={waLinks.therapist} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-bold hover:brightness-110">
                  <Phone className="w-3.5 h-3.5" /> Kirim WA Terapis
                </a>
              )}
            </div>
          )}
        </motion.div>
      )}

      <form className="space-y-6" onSubmit={handleSubmit}>
        {/* Autocomplete / Panggil Nama Pasien dari Reservasi Mandiri atau Riwayat */}
        <motion.section className="bg-surface-container-lowest p-5 md:p-6 rounded-[2rem] shadow-md border border-primary-container/25 space-y-3 relative z-20">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label className="text-xs font-extrabold text-primary-container uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> Panggil Reservasi Mandiri / Pasien Lama
            </label>
            {linkedCustomerBooking && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-tertiary-container/20 text-tertiary text-[11px] font-bold">
                Terhubung: {linkedCustomerBooking.kode_booking}
                <button
                  type="button"
                  onClick={() => setLinkedCustomerBooking(null)}
                  className="hover:text-error"
                  title="Lepas tautan"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
          </div>
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-outline pointer-events-none" />
            <input
              type="text"
              value={lookupQuery}
              onFocus={() => setShowLookupDropdown(true)}
              onChange={(e) => {
                setLookupQuery(e.target.value);
                setShowLookupDropdown(true);
              }}
              placeholder="Ketik nama pasien, no. WA, atau kode booking (REQ-...) untuk isi otomatis"
              className="w-full pl-11 pr-10 py-3.5 bg-surface-container-low border border-surface-container-highest rounded-2xl text-sm font-medium focus:ring-2 focus:ring-primary-container outline-none"
            />
            {showLookupDropdown && (
              <button
                type="button"
                onClick={() => setShowLookupDropdown(false)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-on-surface-variant hover:text-error"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {showLookupDropdown && (
              <div className="absolute left-0 right-0 mt-2 bg-surface-container-lowest border border-surface-container-high rounded-2xl shadow-2xl max-h-72 overflow-y-auto divide-y divide-surface-container z-30">
                {isSearchingLookup ? (
                  <p className="p-4 text-xs font-bold text-on-surface-variant text-center">Mencari data...</p>
                ) : lookupResults.length === 0 ? (
                  <p className="p-4 text-xs font-medium text-on-surface-variant text-center">
                    Belum ada reservasi mandiri atau riwayat pasien yang cocok.
                  </p>
                ) : (
                  lookupResults.map((item, idx) => (
                    <button
                      type="button"
                      key={`${item.source}-${item.customer_reservation_id || item.nama_pasien}-${idx}`}
                      onClick={() => applyLookupItem(item)}
                      className="w-full text-left p-3.5 hover:bg-primary-container/5 transition-colors flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-on-surface truncate">{item.nama_pasien}</span>
                          {item.source === 'customer_booking' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-tertiary-container/20 text-tertiary uppercase">
                              Mandiri • {item.kode_booking}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-surface-container text-on-surface-variant uppercase">
                              Pasien Lama
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-on-surface-variant mt-0.5 truncate">
                          {item.no_hp_ortu} • {item.services?.map((s: any) => s.nama_layanan).join(', ') || '-'}
                        </p>
                        {item.waktu_pilihan && (
                          <p className="text-[11px] font-semibold text-primary-container mt-0.5">
                            Jadwal pilihan: {item.waktu_pilihan.slice(0, 16).replace('T', ' ')} WIB
                          </p>
                        )}
                      </div>
                      <span className="text-[11px] font-bold text-primary-container shrink-0 mt-1">Pilih</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </motion.section>

        {/* Patient Info Section (Identitas Pasien) */}
        <motion.section className="bg-surface-container-lowest p-6 md:p-8 rounded-[2.5rem] shadow-xl border border-surface-container-high space-y-8">
          <div className="flex items-center gap-4 border-b border-surface-container pb-4">
            <div className="p-3 bg-primary-container/10 text-primary-container rounded-2xl"><Baby className="w-6 h-6" /></div>
            <h2 className="text-xl font-bold text-primary-container">Patient Information</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
            <div className="space-y-2 md:col-span-2">
              <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1">Nama Pasien</label>
              <input name="nama_pasien" value={formData.nama_pasien} onChange={handleInputChange} type="text" placeholder="Nama Lengkap Pasien (Kosongkan jika treatment Ibu)" className="w-full px-5 py-4 bg-surface-container border border-surface-container-highest rounded-2xl text-base font-medium focus:ring-2 focus:ring-primary-container outline-none" />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1">Usia Saat Ini</label>
              <input name="usia_saat_ini" value={formData.usia_saat_ini} onChange={handleInputChange} type="text" placeholder="Misal: 12 Bulan" className="w-full px-5 py-4 bg-surface-container border border-surface-container-highest rounded-2xl text-base font-medium focus:ring-2 focus:ring-primary-container outline-none" />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1">Berat Badan (kg)</label>
              <input name="bb_saat_ini" value={formData.bb_saat_ini} onChange={handleInputChange} type="number" step="0.1" placeholder="0.0" className="w-full px-5 py-4 bg-surface-container border border-surface-container-highest rounded-2xl text-base font-medium focus:ring-2 focus:ring-primary-container outline-none" />
            </div>

            <div className="space-y-2 md:col-span-2">
              <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1">Jenis Kelamin</label>
              <select name="jenis_kelamin" value={formData.jenis_kelamin} onChange={handleInputChange} className="w-full px-5 py-4 bg-surface-container border border-surface-container-highest rounded-2xl text-base font-medium focus:ring-2 focus:ring-primary-container outline-none appearance-none">
                 <option value="Laki-laki">Laki-laki</option>
                 <option value="Perempuan">Perempuan</option>
              </select>
            </div>
          </div>
        </motion.section>

        {/* Treatment Details Dynamic Selection (Ditaruh sebelum Alamat) */}
        <motion.section className="bg-surface-container-lowest p-6 md:p-8 rounded-[2.5rem] shadow-xl border border-surface-container-high space-y-8">
          <div className="flex items-center justify-between border-b border-surface-container pb-4">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-tertiary-container/10 text-tertiary rounded-2xl"><Stethoscope className="w-6 h-6" /></div>
              <div>
                <h2 className="text-xl font-bold text-tertiary">Layanan Treatment</h2>
                <p className="text-xs text-on-surface-variant font-medium">Reservasi hanya dapat memilih 1 tipe lokasi layanan (Outlet saja atau Homecare saja).</p>
              </div>
            </div>
            {activeServiceType && (
              <span className={cn(
                "text-xs font-black px-3 py-1 rounded-full border uppercase tracking-wider hidden sm:inline-block",
                activeServiceType === 'outlet' ? "bg-blue-500/10 text-blue-600 border-blue-500/20" : "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
              )}>
                Tipe: {activeServiceType === 'outlet' ? 'Outlet' : 'Homecare'}
              </span>
            )}
          </div>

          <div className="space-y-6">
              <AnimatePresence mode="popLayout">
                 {treatments.map((t, index) => (
                    <motion.div layout initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} key={t.id} className="p-4 md:p-6 bg-surface-container-low rounded-[2rem] border border-surface-container relative group transition-all">
                       {treatments.length > 1 && (
                         <button type="button" onClick={() => removeTreatment(t.id)} className="absolute top-4 right-4 p-2 text-on-surface-variant hover:text-error hover:bg-error-container/30 rounded-full transition-all md:opacity-0 group-hover:opacity-100" title="Hapus Layanan">
                            <X className="w-4 h-4" />
                         </button>
                       )}
 
                       <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pr-6 sm:pr-8">
                          {/* Dropdown Kategori per Item */}
                          <div className="space-y-2">
                             <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1">Kategori Layanan {index + 1}</label>
                             <div className="relative">
                                <select required value={t.kategori_id} onChange={(e) => updateTreatmentCategory(t.id, e.target.value)} className="w-full appearance-none px-4 py-3 bg-surface-container-lowest border border-surface-container rounded-xl text-sm font-bold focus:ring-2 focus:ring-tertiary outline-none cursor-pointer">
                                   <option value="">-- Pilih Kategori --</option>
                                   {categories.map(c => (
                                      <option key={c.id} value={c.id}>{c.nama_kategori}</option>
                                   ))}
                                </select>
                                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-outline pointer-events-none" />
                             </div>
                          </div>

                          {/* Dropdown Layanan per Item */}
                          <div className="space-y-2">
                             <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1">Pilih Layanan {index + 1}</label>
                             <div className="relative">
                                <select required value={t.id_service} onChange={(e) => updateTreatmentService(t.id, e.target.value)} disabled={!t.kategori_id} className="w-full appearance-none px-4 py-3 bg-surface-container-lowest border border-surface-container rounded-xl text-sm font-bold focus:ring-2 focus:ring-tertiary outline-none cursor-pointer disabled:opacity-50">
                                   <option value="" disabled>
                                      {t.kategori_id ? "Pilih Layanan..." : "Pilih Kategori Terlebih Dahulu"}
                                   </option>
                                   {services
                                      .filter(s => s.kategori_id !== null && s.kategori_id.toString() === t.kategori_id)
                                      .map(s => (
                                         <option key={s.id} value={s.id}>
                                            {s.nama_layanan} - Rp {Number(s.harga_saat_ini).toLocaleString('id-ID')}
                                         </option>
                                      ))
                                   }
                                </select>
                                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-outline pointer-events-none" />
                             </div>
                          </div>
                       </div>
                    </motion.div>
                 ))}
              </AnimatePresence>

             <button type="button" onClick={addTreatment} className="w-full py-4 border-2 border-dashed border-tertiary/30 text-tertiary font-black rounded-3xl hover:bg-tertiary-container/10 hover:border-tertiary transition-all flex items-center justify-center gap-2 text-sm tracking-widest">
                <Plus className="w-5 h-5" /> TAMBAH LAYANAN (MULTI-ORDER)
             </button>
          </div>
        </motion.section>

        {/* Alert Error Khusus Pemilihan Layanan */}
        <AnimatePresence>
          {categoryError && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              className="p-5 rounded-3xl bg-error-container/25 text-error border border-error/30 flex items-start gap-3.5 shadow-sm"
            >
              <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0" />
              <div className="flex-1">
                <p className="font-extrabold text-sm leading-snug">{categoryError}</p>
                <p className="text-xs text-error/80 mt-1 font-medium">
                  Silakan pilih kategori yang sejenis atau buat reservasi terpisah jika pasien membutuhkan kedua tipe pelayanan tersebut.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Contact, Address & Notes Section */}
        <motion.section className="bg-surface-container-lowest p-6 md:p-8 rounded-[2.5rem] shadow-xl border border-surface-container-high space-y-8">
          <div className="flex items-center gap-4 border-b border-surface-container pb-4">
            <div className="p-3 bg-primary-container/10 text-primary-container rounded-2xl"><MapPin className="w-6 h-6" /></div>
            <h2 className="text-xl font-bold text-primary-container">Kontak & Alamat Pelanggan</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
            <div className="space-y-2 md:col-span-2 flex flex-col sm:flex-row gap-6">
               <div className="flex-1 space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1 flex items-center gap-1"><Phone className="w-3 h-3" /> No. WhatsApp Ortu</label>
                  <input required name="no_hp_ortu" value={formData.no_hp_ortu} onChange={handleInputChange} type="tel" inputMode="numeric" pattern="[0-9]*" placeholder="08..." className="w-full px-5 py-4 bg-surface-container border border-surface-container-highest rounded-2xl text-base font-medium focus:ring-2 focus:ring-primary-container outline-none" />
               </div>
               <div className="flex-1 space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1 flex items-center gap-1 flex-wrap">
                    <MapPin className="w-3 h-3" /> Shareloc Link
                    {isOutletService && <span className="text-blue-600 normal-case font-semibold">(Opsional, kosongkan atau isi '-')</span>}
                  </label>
                  <input
                    name="link_shareloc"
                    value={formData.link_shareloc}
                    onChange={handleInputChange}
                    type={isOutletService ? 'text' : 'url'}
                    placeholder={isOutletService ? "Opsional (kosongkan atau isi '-' untuk Outlet)" : "Google Maps URL"}
                    className="w-full px-5 py-4 bg-surface-container border border-surface-container-highest rounded-2xl text-base font-medium focus:ring-2 focus:ring-primary-container outline-none"
                  />
               </div>
            </div>

            <div className="space-y-2 md:col-span-2">
              <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1 flex items-center gap-1 flex-wrap">
                Alamat Lengkap
                {isOutletService && <span className="text-blue-600 normal-case font-semibold">(Opsional untuk Outlet/Klinik, kosongkan atau isi '-')</span>}
              </label>
              <textarea
                required={!isOutletService}
                name="alamat_lengkap"
                value={formData.alamat_lengkap}
                onChange={handleInputChange}
                placeholder={isOutletService ? "Opsional (kosongkan atau isi '-' untuk layanan di Outlet/Klinik)..." : "Detail alamat..."}
                rows={3}
                className="w-full px-5 py-4 bg-surface-container border border-surface-container-highest rounded-2xl text-base font-medium focus:ring-2 focus:ring-primary-container outline-none resize-none"
              />
            </div>
            
            <div className="space-y-2 md:col-span-2">
              <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1">Keluhan / Catatan</label>
              <textarea name="keluhan_awal" value={formData.keluhan_awal} onChange={handleInputChange} placeholder="Catatan kunjungan..." rows={2} className="w-full px-5 py-4 bg-surface-container border border-surface-container-highest rounded-2xl text-base font-medium focus:ring-2 focus:ring-primary-container outline-none resize-none" />
            </div>
          </div>
        </motion.section>

        {/* Assignment Section */}
        <motion.section className="bg-surface-container-lowest p-6 md:p-8 rounded-[2.5rem] shadow-xl border border-surface-container-high space-y-8">
          <div className="flex items-center gap-4 border-b border-surface-container pb-4">
            <div className="p-3 bg-secondary-container/20 text-secondary rounded-2xl"><UserPlus className="w-6 h-6" /></div>
            <h2 className="text-xl font-bold text-secondary">Assignment & Payment</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
             <div className="space-y-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1">Terapis Bertugas</label>
                <div className="relative">
                   <select required name="id_therapist" value={formData.id_therapist} onChange={handleInputChange} className="w-full appearance-none px-5 py-4 bg-surface-container border border-surface-container-highest rounded-2xl text-base font-medium focus:ring-2 focus:ring-secondary outline-none cursor-pointer">
                      <option value="" disabled>Pilih Terapis</option>
                      {therapists.map(t => <option key={t.id} value={t.id}>{t.nama_terapis}</option>)}
                   </select>
                   <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-outline pointer-events-none" />
                </div>
             </div>
             <div className="space-y-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1">
                  Waktu Pelayanan <span className="text-secondary normal-case font-semibold">({OPERATING_HOUR_START} – {OPERATING_HOUR_END} WIB)</span>
                </label>
                <div className="relative">
                   <input required name="waktu_reservasi" value={formData.waktu_reservasi} onChange={handleInputChange} type="datetime-local" min={getMinDatetimeLocal()} className="w-full px-5 py-4 bg-surface-container border border-surface-container-highest rounded-2xl text-base font-medium focus:ring-2 focus:ring-secondary outline-none text-on-surface" />
                </div>
             </div>
             <div className="space-y-2 md:col-span-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase px-1">Metode Bayar (Rencana Admin)</label>
                <div className="relative">
                   <select required name="metode_bayar_admin" value={formData.metode_bayar_admin} onChange={handleInputChange} className="w-full appearance-none px-5 py-4 bg-surface-container border border-surface-container-highest rounded-2xl text-base font-medium focus:ring-2 focus:ring-secondary outline-none cursor-pointer">
                      <option value="Cash">Cash (Tunai)</option>
                      <option value="Transfer Bank">Transfer Bank</option>
                      <option value="QRIS">QRIS</option>
                   </select>
                   <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-outline pointer-events-none" />
                </div>
             </div>
          </div>
        </motion.section>

        <div className="pb-12">
           <button type="submit" disabled={isLoading} className="w-full py-5 bg-primary-container text-on-primary-container font-black rounded-[2rem] shadow-2xl hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-3 text-lg disabled:opacity-50">
             <Save className="w-6 h-6" />
             {isLoading ? 'MENYIMPAN...' : 'SIMPAN RESERVASI SEKARANG'}
           </button>
        </div>
      </form>
    </div>
  );
}