# Rencana Demo Sidang & Skenario Pengujian — Awee Babycare

Dokumen ini berisi panduan persiapan **Discord Call + Screensharing dari HP** serta langkah-langkah skenario demo yang dijalankan langsung melalui antarmuka aplikasi (tanpa mengubah atau menyuntikkan data tambahan langsung ke database).

---

## 1. Persiapan Teknis Demo via HP & Discord Screenshare

Aplikasi sudah dikonfigurasi agar bisa diakses dari HP melalui **1 port saja (`3000`)** karena `frontend/.env` memakai `VITE_API_BASE_URL=/awee-babycare/backend/api` dan `frontend/vite.config.ts` mem-proxy seluruh path `/awee-babycare` ke Apache lokal (`http://localhost`).

### A. Menjalankan Server di Laptop
1. Buka **XAMPP Control Panel**, lalu jalankan **Apache** dan **MySQL** hingga berstatus **Running**.
2. Buka terminal di folder `frontend/`, lalu jalankan:
   ```powershell
   npm run dev
   ```
   *(Vite berjalan di `0.0.0.0:3000` sehingga dapat diakses dari perangkat lain di jaringan yang sama).*

### B. Akses Aplikasi dari HP
- **Cara 1 — Wi-Fi / Hotspot HP (Disarankan):**
  1. Hubungkan laptop dan HP ke Wi-Fi yang sama *(atau nyalakan **Hotspot HP** lalu hubungkan laptop ke hotspot tersebut)*.
  2. Cek IP laptop di terminal dengan perintah `ipconfig` (lihat **IPv4 Address**, misal `192.168.43.10`).
  3. Pastikan Windows Firewall mengizinkan akses ke port `3000`.
  4. Di browser HP, buka `http://<IP_LAPTOP>:3000`.
- **Cara 2 — Tunneling (Jika berbeda jaringan / butuh HTTPS):**
  1. Jalankan `ngrok http 3000` atau `cloudflared tunnel --url http://localhost:3000` di laptop.
  2. Buka URL HTTPS dari tunnel tersebut di browser HP.

### C. Tips Kelancaran Discord Screenshare di HP
- **Gunakan 2 browser / sesi terpisah di HP** agar tidak bolak-balik logout-login:
  - **Browser Normal (Chrome):** login sebagai **Admin** (`admin` / `admin`).
  - **Tab Incognito / Browser kedua:** login sebagai **Terapis / Bidan** (lihat daftar akun di `USERACC.md`, misal `karin` / `karin` atau `sari` / `sari1234`).
- **Siapkan 1 foto contoh bukti bayar** di galeri HP sebelum sidang untuk demo upload bukti pembayaran pada menu **Submit Report**.
- **Aktifkan mode Jangan Ganggu (*Do Not Disturb*)** di HP sebelum memulai share screen di Discord.

---

## 2. Daftar Akun Login (`USERACC.md`)

| Role | Nama | Username | Password |
| :--- | :--- | :--- | :--- |
| `admin` | Admin Klinik | `admin` | `admin` |
| `therapist` | Bidan Karina Wati | `karin` | `karin` |
| `therapist` | Bidan Sari Rahmawati | `sari` | `sari1234` |
| `therapist` | Bidan Nadia Putri | `nadia` | `nadia1234` |
| `therapist` | Bidan Putri Lestari | `putri` | `putri1234` |
| `therapist` | Bidan Dewi Anggraini | `dewi` | `dewi1234` |

---

## 3. Alur & Skenario Demo Saat Sidang

### Skenario 1 — Gambaran Awal Data Klinik (Role: `admin`)
1. Login sebagai `admin` → buka **Dashboard (`/`)**.
2. Tunjukkan ringkasan data historis yang sudah berjalan (**29 transaksi selesai & terverifikasi** di database, status bidan `Standby` / `On Process`).
3. Buka sekilas **Master Data (`/master-data`)** untuk memperlihatkan **6 kategori layanan** (`Outlet` & `Homecare`), **42 layanan** beserta harga & persentase komisinya, serta **5 profil bidan/terapis** yang aktif.

---

### Skenario 2 — Buat Reservasi & Validasi Aturan Bisnis (Role: `admin` → `/reservation`)
Siapkan **3 data reservasi baru** langsung melalui form **New Reservation** saat demo (atau sebelum sesi dimulai):

1. **Reservasi #1 (Untuk alur Terapis & Selisih Metode Bayar Admin vs Real):**
   - **Tipe Layanan:** pilih kategori **Homecare** (misal `Moms Treatment Homecare` → `Pijat Ibu Hamil`).
   - **Alamat & Shareloc:** wajib diisi lengkap (tunjukkan validasi bahwa layanan Homecare tidak bisa dikosongkan alamatnya).
   - **Bidan:** `Bidan Karina Wati` (`karin`).
   - **Waktu Pelayanan:** pilih **jam saat ini / 1–2 menit ke depan** agar tombol **Mulai Layanan** di akun terapis bisa langsung dijalankan.
   - **Metode Bayar (Rencana Admin):** pilih **`Transfer Bank`**.
2. **Reservasi #2 (Untuk demo layanan Outlet, Reschedule & Uji Bentrok Jadwal):**
   - **Tipe Layanan:** pilih kategori **Outlet** (misal `Baby and Kids Outlet` → `Baby Spa (Massage + Gym + Renang)`).
   - **Shareloc & Alamat:** tunjukkan bahwa untuk layanan **Outlet**, **Shareloc Link** dan **Alamat Lengkap** menjadi **opsional** (bisa dikosongkan atau diisi `-`).
   - **Uji Tolak Campur Tipe:** coba klik **Tambah Layanan** lalu pilih kategori **Homecare** → tunjukkan pesan peringatan bahwa layanan Outlet dan Homecare tidak boleh digabung dalam satu reservasi.
   - **Bidan & Waktu:** `Bidan Sari Rahmawati` (`sari`), jadwal **besok jam `10:00`**, metode bayar **`QRIS`**.
3. **Reservasi #3 (Pembanding Bentrok Jadwal & Demo Pembatalan):**
   - **Bidan & Waktu:** `Bidan Sari Rahmawati` (`sari`), jadwal **besok jam `13:00`** (berjarak 3 jam dari Reservasi #2).
   - **Uji Anti Double-Booking saat input:** sebelum menyimpan ke jam `13:00`, coba dulu isi jam `10:30` (jarak `< 1 jam` dari Reservasi #2 pada bidan yang sama) → tunjukkan bahwa sistem **menolak** bentrok jadwal 1 jam, lalu ubah ke `13:00` dan simpan.

---

### Skenario 3 — Alur Pelayanan Terapis dari HP (Role: `therapist` → `karin`)
Buka browser kedua / tab Incognito di HP dan login sebagai `karin` / `karin`:

1. **Mulai Layanan (`Menunggu` → `Diproses`):**
   - Buka **Schedules** / **Start Service** pada **Reservasi #1**.
   - Input **Suhu Pasien** (misal `36.5`) dan **BB Real** → klik **Mulai Layanan**.
   - *(Opsional)* Tunjukkan di tab Admin bahwa status `Bidan Karina Wati` otomatis berubah menjadi **`On Process`**.
2. **Selesaikan Layanan & Input Pembayaran Aktual (`Diproses` → `Selesai`):**
   - Buka menu **Submit Report** untuk **Reservasi #1**.
   - Isi **Catatan Terapis**, lalu pada **Metode Bayar Aktual** pilih **`Cash`** (sengaja dibuat berbeda dari rencana Admin `Transfer Bank`!).
   - Upload foto bukti pembayaran dari galeri HP → simpan laporan. Status jadwal berubah menjadi **`Selesai`** dan masuk antrean verifikasi Admin.

---

### Skenario 4 — Metode Pembayaran Admin vs Real, Penolakan & Verifikasi (Role: `admin` → `/verify`)
Kembali ke browser **Admin** dan buka menu **Verifikasi (`/verify`)**:

1. **Deteksi Selisih Metode Bayar (*Mismatch*):**
   - Tunjukkan **Reservasi #1** muncul dengan status **Mismatch** (`Plan Admin: Transfer Bank` vs `Aktual Terapis: Cash`).
   - Klik detail untuk meninjau foto bukti pembayaran yang baru di-upload terapis dari HP.
2. **Uji Tolak Pembayaran (`Rejected`) & Notifikasi Terapis:**
   - Klik **Tolak Pembayaran** dengan alasan (misal: *"Nominal pada bukti pembayaran belum jelas, mohon kirim ulang"*).
   - Cek di browser **Terapis (`karin`)**: buka ikon **Lonceng Notifikasi** → tampil notifikasi **Pembayaran Ditolak** beserta alasannya.
3. **Verifikasi Pembayaran (`Verified`):**
   - Kembali ke Admin (`/verify`), buka kembali transaksi tersebut (atau buat 1 transaksi cepat dengan metode yang sama, misal `QRIS` → `QRIS`), lalu klik **Verifikasi**.
   - Status berubah menjadi **`Verified`** dan kolom **`total_bersih`** (`total_harga_kunjungan - total_komisi_kunjungan`) otomatis terhitung dan tersimpan.

---

### Skenario 5 — Reschedule, Uji Bentrok & Pembatalan Jadwal (Role: `admin` → `/admin-schedule`)
Buka menu **Jadwal (`/admin-schedule`)** dan pilih tanggal **besok**:

1. **Reschedule & Uji Bentrok 1 Jam:**
   - Pilih **Reservasi #2** (`Bidan Sari`, jam `10:00`) → klik **Reschedule**.
   - Coba ubah ke jam **`13:30`** (selisih `< 1 jam` dari **Reservasi #3** jam `13:00` pada bidan yang sama) → sistem **menolak** dengan validasi batas aman 1 jam.
   - Ubah ke jam **`15:00`** → **berhasil** di-reschedule, dan notifikasi perubahan jadwal masuk ke akun `sari`.
2. **Pembatalan Jadwal (`Dibatalkan`):**
   - Pilih **Reservasi #3** (`Bidan Sari`, jam `13:00`) → klik **Batalkan** dan isi alasan pembatalan (misal: *"Pasien berhalangan hadir"*).
   - Status berubah menjadi **`Dibatalkan`**, alasan tercatat di `catatan_terapis`, notifikasi pembatalan terkirim ke `sari`, dan nominalnya **tidak masuk** ke perhitungan omzet.

---

### Skenario 6 — Laporan Keuangan, Total Tabel, Ekspor & Audit Log
1. **Laporan Admin (`/reports`):**
   - Tunjukkan bahwa widget **Total Omzet (Kotor)** hanya menghitung transaksi berstatus **`Selesai`**, sedangkan **Pendapatan Bersih (Net)** hanya yang berstatus **`Verified`**.
   - Uji filter pada tabel **Daftar Transaksi** (berdasarkan status, metode bayar, atau terapis) → tunjukkan baris **Total** di bawah tabel ikut terhitung dinamis sesuai data yang tampil.
   - Tunjukkan tombol **Export Excel** dan **Export PDF**.
2. **Laporan Terapis (`/therapist/TherapistReport`):**
   - Login / buka akun terapis (`karin`), tunjukkan **Daftar Transaksi Saya** beserta total **My Commission** di bawah tabel.
   - Uji **Export Excel / PDF** terapis → hasil ekspor menampilkan kolom **Komisi Didapat** dan baris **TOTAL**.
3. **Audit Log (`/audit-log`):**
   - Tunjukkan seluruh aktivitas demo barusan (pembuatan reservasi, mulai layanan, kirim laporan, penolakan/verifikasi pembayaran, reschedule, dan pembatalan) tercatat lengkap pada **Audit Log** termasuk data sebelum dan sesudahnya.
