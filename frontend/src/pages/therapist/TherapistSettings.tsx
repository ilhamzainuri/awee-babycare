import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { 
  User, 
  Lock, 
  Camera, 
  Save, 
  AlertTriangle, 
  CheckCircle2, 
  Loader2,
  ShieldCheck,
  Phone,
  IdCard,
  Landmark
} from 'lucide-react';

export default function TherapistSettings() {
  const [userId, setUserId] = useState<string | null>(null);
  
  // State untuk tabel users
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);
  const [fotoFile, setFotoFile] = useState<File | null>(null);

  // State tambahan untuk tabel therapists
  const [namaTerapis, setNamaTerapis] = useState('');
  const [noWhatsapp, setNoWhatsapp] = useState('');
  const [ktp, setKtp] = useState({
    nik: '', tempat_lahir: '', tanggal_lahir: '', jenis_kelamin: '',
    alamat: '', kelurahan: '', kecamatan: '', kota_kabupaten: '', provinsi: '',
    agama: '', status_perkawinan: '',
    nama_bank: '', nomor_rekening: '', nama_pemilik_rekening: '',
  });
  
  const [isFetching, setIsFetching] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error' | null, text: string }>({ type: null, text: '' });
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost/awee-babycare/backend/api';

  useEffect(() => {
    const fetchUserData = async () => {
      try {
        const sessionStr = localStorage.getItem('user_session');
        if (!sessionStr) throw new Error("Sesi login tidak ditemukan.");
        
        const sessionData = JSON.parse(sessionStr);
        setUserId(sessionData.id);

        const response = await fetch(`${baseUrl}/get_user.php?id=${sessionData.id}`);
        const result = await response.json();

        if (result.status === 200) {
          // Set data dari tabel users
          setUsername(result.data.username || '');
          
          // Set data dari tabel therapists
          setNamaTerapis(result.data.nama_terapis || '');
          setNoWhatsapp(result.data.no_whatsapp || '');
          setKtp({
            nik: result.data.nik || '',
            tempat_lahir: result.data.tempat_lahir || '',
            tanggal_lahir: result.data.tanggal_lahir || '',
            jenis_kelamin: result.data.jenis_kelamin || '',
            alamat: result.data.alamat || '',
            kelurahan: result.data.kelurahan || '',
            kecamatan: result.data.kecamatan || '',
            kota_kabupaten: result.data.kota_kabupaten || '',
            provinsi: result.data.provinsi || '',
            agama: result.data.agama || '',
            status_perkawinan: result.data.status_perkawinan || '',
            nama_bank: result.data.nama_bank || '',
            nomor_rekening: result.data.nomor_rekening || '',
            nama_pemilik_rekening: result.data.nama_pemilik_rekening || '',
          });
          
          if (result.data.foto) {
            const uploadsUrl = baseUrl.replace('/api', '/uploads');
            setFotoPreview(`${uploadsUrl}/${result.data.foto}`);
          }
        } else {
          throw new Error(result.message);
        }
      } catch (error: any) {
        setMessage({ type: 'error', text: error.message || 'Gagal memuat data profil.' });
      } finally {
        setIsFetching(false);
      }
    };

    fetchUserData();
  }, [baseUrl]);

  const handleFotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFotoFile(file);
      setFotoPreview(URL.createObjectURL(file)); 
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;

    setIsSaving(true);
    setMessage({ type: null, text: '' });

    try {
      const formData = new FormData();
      formData.append('id', userId); // Ini adalah users.id
      
      // Data tabel users
      formData.append('username', username);
      if (password) formData.append('password', password);
      if (fotoFile) formData.append('foto', fotoFile);

      // Data tabel therapists
      formData.append('nama_terapis', namaTerapis);
      formData.append('no_whatsapp', noWhatsapp);
      formData.append('nik', ktp.nik);
      formData.append('tempat_lahir', ktp.tempat_lahir);
      formData.append('tanggal_lahir', ktp.tanggal_lahir);
      formData.append('jenis_kelamin', ktp.jenis_kelamin);
      formData.append('alamat', ktp.alamat);
      formData.append('kelurahan', ktp.kelurahan);
      formData.append('kecamatan', ktp.kecamatan);
      formData.append('kota_kabupaten', ktp.kota_kabupaten);
      formData.append('provinsi', ktp.provinsi);
      formData.append('agama', ktp.agama);
      formData.append('status_perkawinan', ktp.status_perkawinan);
      formData.append('nama_bank', ktp.nama_bank);
      formData.append('nomor_rekening', ktp.nomor_rekening);
      formData.append('nama_pemilik_rekening', ktp.nama_pemilik_rekening);

      const response = await fetch(`${baseUrl}/update_settings.php`, {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (result.status === 200) {
        setMessage({ type: 'success', text: 'Profil Terapis berhasil diperbarui!' });
        setPassword(''); 
        
        const sessionStr = localStorage.getItem('user_session');
        if (sessionStr) {
          const sessionData = JSON.parse(sessionStr);
          const updatedSession = { 
            ...sessionData, 
            username: username,
            nama_terapis: namaTerapis, // Simpan juga di session jika diperlukan
            foto: result.data?.foto || sessionData.foto 
          };
          localStorage.setItem('user_session', JSON.stringify(updatedSession));
          window.dispatchEvent(new Event('storage')); 
        }
      } else {
        throw new Error(result.message || "Gagal memperbarui pengaturan.");
      }
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  if (isFetching) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <Loader2 className="w-10 h-10 text-primary animate-spin mb-4" />
        <p className="text-on-surface-variant font-medium">Memuat data profil terapis...</p>
      </div>
    );
  }

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-2xl mx-auto"
    >
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <h1 className="text-3xl font-black text-on-surface tracking-tight">Profil Terapis</h1>
          <div className="bg-primary-container/20 text-primary-container px-3 py-1 rounded-full flex items-center gap-1.5 border border-primary-container/20">
            <ShieldCheck className="w-4 h-4" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Official</span>
          </div>
        </div>
        <p className="text-sm font-medium text-on-surface-variant">Kelola informasi identitas, kredensial, dan keamanan akun Anda.</p>
      </div>

      <div className="bg-surface-container-lowest rounded-[2rem] p-8 shadow-sm border border-surface-container">
        
        {message.type && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }} 
            animate={{ opacity: 1, height: 'auto' }} 
            className={`mb-6 p-4 flex items-center gap-3 rounded-2xl border ${
              message.type === 'error' 
                ? 'bg-error-container/50 text-error border-error/20' 
                : 'bg-green-100 text-green-800 border-green-200'
            }`}
          >
            {message.type === 'error' ? <AlertTriangle className="w-5 h-5 flex-shrink-0" /> : <CheckCircle2 className="w-5 h-5 flex-shrink-0" />}
            <span className="text-sm font-bold">{message.text}</span>
          </motion.div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Bagian Foto Profil */}
          <div className="flex flex-col sm:flex-row items-center gap-6 pb-6 border-b border-surface-container">
            <div className="relative group flex-shrink-0">
              <div className="w-24 h-24 rounded-full overflow-hidden border-4 border-surface-container bg-surface-container-high flex items-center justify-center shadow-md transition-all group-hover:border-primary/30">
                {fotoPreview ? (
                  <img src={fotoPreview} alt="Preview" className="w-full h-full object-cover" />
                ) : (
                  <User className="w-10 h-10 text-on-surface-variant opacity-50" />
                )}
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute -bottom-1 -right-1 p-2.5 bg-primary text-on-primary rounded-full shadow-lg hover:bg-primary/90 active:scale-95 transition-all border-2 border-surface-container-lowest"
              >
                <Camera className="w-4 h-4" />
              </button>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFotoChange}
                accept="image/png, image/jpeg, image/jpg"
                className="hidden"
              />
            </div>
            <div className="text-center sm:text-left">
              <h3 className="text-sm font-bold text-on-surface uppercase tracking-wider">Foto Profil</h3>
              <p className="text-xs text-on-surface-variant mt-1 leading-relaxed max-w-[200px] mx-auto sm:mx-0">
                Gunakan foto profesional dengan format JPG atau PNG (Maksimal 2MB).
              </p>
            </div>
          </div>

          {/* Bagian Data Pribadi (Tabel Therapists) */}
          <div className="space-y-5 pt-2 pb-6 border-b border-surface-container">
            <h3 className="text-sm font-bold text-primary uppercase tracking-wider mb-4">Informasi Pribadi</h3>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-2 sm:col-span-2">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">Nama Lengkap (sesuai KTP)</label>
                <div className="relative">
                  <IdCard className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-outline" />
                  <input
                    type="text"
                    required
                    value={namaTerapis}
                    onChange={(e) => setNamaTerapis(e.target.value)}
                    className="w-full pl-12 pr-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                    placeholder="Masukkan nama lengkap"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">NIK (16 digit)</label>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={16}
                  pattern="\d{16}"
                  value={ktp.nik}
                  onChange={(e) => setKtp({ ...ktp, nik: e.target.value.replace(/\D/g, '') })}
                  className="w-full px-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                  placeholder="3271234567890001"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">No. WhatsApp</label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-outline" />
                  <input
                    type="text"
                    required
                    value={noWhatsapp}
                    onChange={(e) => setNoWhatsapp(e.target.value)}
                    className="w-full pl-12 pr-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                    placeholder="Contoh: 081234567890"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">Tempat Lahir</label>
                <input
                  type="text"
                  required
                  value={ktp.tempat_lahir}
                  onChange={(e) => setKtp({ ...ktp, tempat_lahir: e.target.value })}
                  className="w-full px-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                  placeholder="Kota kelahiran"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">Tanggal Lahir</label>
                <input
                  type="date"
                  required
                  value={ktp.tanggal_lahir}
                  onChange={(e) => setKtp({ ...ktp, tanggal_lahir: e.target.value })}
                  className="w-full px-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">Jenis Kelamin</label>
                <select
                  required
                  value={ktp.jenis_kelamin}
                  onChange={(e) => setKtp({ ...ktp, jenis_kelamin: e.target.value })}
                  className="w-full px-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                >
                  <option value="" disabled>-- Pilih --</option>
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">Agama</label>
                <select
                  value={ktp.agama}
                  onChange={(e) => setKtp({ ...ktp, agama: e.target.value })}
                  className="w-full px-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                >
                  <option value="">-- Pilih --</option>
                  <option value="Islam">Islam</option>
                  <option value="Kristen">Kristen</option>
                  <option value="Katolik">Katolik</option>
                  <option value="Hindu">Hindu</option>
                  <option value="Buddha">Buddha</option>
                  <option value="Konghucu">Konghucu</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">Status Perkawinan</label>
                <select
                  value={ktp.status_perkawinan}
                  onChange={(e) => setKtp({ ...ktp, status_perkawinan: e.target.value })}
                  className="w-full px-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                >
                  <option value="">-- Pilih --</option>
                  <option value="Belum Menikah">Belum Menikah</option>
                  <option value="Menikah">Menikah</option>
                  <option value="Cerai Hidup">Cerai Hidup</option>
                  <option value="Cerai Mati">Cerai Mati</option>
                </select>
              </div>

              <div className="space-y-2 sm:col-span-2">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">Alamat (Jalan, RT/RW)</label>
                <input
                  type="text"
                  required
                  value={ktp.alamat}
                  onChange={(e) => setKtp({ ...ktp, alamat: e.target.value })}
                  className="w-full px-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                  placeholder="Jl. Contoh No. 1, RT 01/RW 02"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">Kelurahan / Desa</label>
                <input
                  type="text"
                  required
                  value={ktp.kelurahan}
                  onChange={(e) => setKtp({ ...ktp, kelurahan: e.target.value })}
                  className="w-full px-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">Kecamatan</label>
                <input
                  type="text"
                  required
                  value={ktp.kecamatan}
                  onChange={(e) => setKtp({ ...ktp, kecamatan: e.target.value })}
                  className="w-full px-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">Kabupaten / Kota</label>
                <input
                  type="text"
                  required
                  value={ktp.kota_kabupaten}
                  onChange={(e) => setKtp({ ...ktp, kota_kabupaten: e.target.value })}
                  className="w-full px-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">Provinsi</label>
                <input
                  type="text"
                  required
                  value={ktp.provinsi}
                  onChange={(e) => setKtp({ ...ktp, provinsi: e.target.value })}
                  className="w-full px-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                />
              </div>
            </div>
          </div>

          {/* Bagian Rekening Penerimaan Komisi */}
          <div className="space-y-5 pt-2 pb-6 border-b border-surface-container">
            <div>
              <h3 className="text-sm font-bold text-primary uppercase tracking-wider flex items-center gap-2">
                <Landmark className="w-4 h-4" /> Rekening Penerimaan Komisi
              </h3>
              <p className="text-xs text-on-surface-variant mt-1">
                Digunakan oleh admin sebagai tujuan transfer pencairan komisi Anda.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-2">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">Nama Bank</label>
                <input
                  type="text"
                  list="therapist-bank-options"
                  value={ktp.nama_bank}
                  onChange={(e) => setKtp({ ...ktp, nama_bank: e.target.value })}
                  className="w-full px-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                  placeholder="BCA / Mandiri / BRI / BNI / BSI"
                />
                <datalist id="therapist-bank-options">
                  <option value="BCA" />
                  <option value="Mandiri" />
                  <option value="BRI" />
                  <option value="BNI" />
                  <option value="BSI" />
                  <option value="CIMB Niaga" />
                  <option value="SeaBank" />
                </datalist>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">Nomor Rekening</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={25}
                  value={ktp.nomor_rekening}
                  onChange={(e) => setKtp({ ...ktp, nomor_rekening: e.target.value.replace(/\D/g, '') })}
                  className="w-full px-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                  placeholder="Hanya angka (6-25 digit)"
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">Nama Pemilik Rekening</label>
                <input
                  type="text"
                  value={ktp.nama_pemilik_rekening}
                  onChange={(e) => setKtp({ ...ktp, nama_pemilik_rekening: e.target.value })}
                  className="w-full px-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                  placeholder="Sesuai buku tabungan / e-banking"
                />
              </div>
            </div>
          </div>

          {/* Bagian Kredensial Akun (Tabel Users) */}
          <div className="space-y-5 pt-2">
            <h3 className="text-sm font-bold text-primary uppercase tracking-wider mb-4">Kredensial Akun</h3>
            
            <div className="space-y-2">
              <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">Username Akun</label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-outline" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-12 pr-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                  placeholder="Masukkan username"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest ml-1">Password Baru (Opsional)</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-outline" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-12 pr-4 py-3.5 bg-surface-container-low border border-surface-container focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl outline-none font-medium text-on-surface transition-all"
                  placeholder="Isi hanya jika ingin mengubah password"
                />
              </div>
            </div>
          </div>

          <div className="pt-6">
            <button
              type="submit"
              disabled={isSaving}
              className="w-full sm:w-auto ml-auto flex items-center justify-center gap-2 bg-primary text-on-primary px-8 py-4 rounded-2xl font-bold hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-70 disabled:cursor-not-allowed shadow-md shadow-primary/20"
            >
              {isSaving ? (
                <div className="w-5 h-5 border-2 border-on-primary border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <Save className="w-5 h-5" />
                  <span>Simpan Perubahan</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </motion.div>
  );
}