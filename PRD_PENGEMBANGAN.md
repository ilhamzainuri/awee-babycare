# Product Requirements Document (PRD) — Pengembangan Lanjutan Awee Babycare

**Sumber Kebutuhan:** [saran.md](file:///c:/xampp/htdocs/awee-babycare/saran.md)  
**Tanggal:** 31 Desember 2026  
**Stack Saat Ini:** Backend PHP Native (PDO) + MySQL (`db_awee_babycare`) | Frontend React 19 + Vite 6 + TypeScript + Tailwind v4

---

## 1. Ringkasan Eksekutif & Tujuan

Dokumen ini menjabarkan spesifikasi produk dan teknis untuk **5 fitur pengembangan baru** pada sistem manajemen klinik **Awee Babycare**:

1. **Dashboard Customer tanpa login (Reservasi Mandiri)** + **Autocomplete Nama Pasien di Admin**
2. **Notifikasi WhatsApp Otomatis** (reservasi baru & jadwal baru terapis)
3. **Pembatasan Jam Reservasi** (`08:00` – `16:00`)
4. **Halaman Penerimaan & Konfirmasi Komisi** (untuk Admin & Terapis, meniru alur Verifikasi Pembayaran)
5. **Data Rekening Bank pada Profil Terapis**

---

## 2. Daftar Fitur & Spesifikasi Kebutuhan

### F1. Dashboard Customer (Reservasi Mandiri) & Autocomplete di Admin

#### Latar Belakang & Tujuan
Mengurangi beban admin dalam mengetik ulang data pasien dari chat WhatsApp dengan menyediakan halaman reservasi mandiri publik bagi pelanggan, serta memungkinkan admin memanggil nama pasien yang sudah mendaftar agar form reservasi terisi otomatis.

#### Kebutuhan Fungsional
- **Halaman Publik Customer** (route baru di luar `ProtectedRoute`, mis. `/booking` atau `/reservasi-mandiri`):
  - Pelanggan tidak perlu login.
  - Input data pasien: Nama Pasien, Usia Saat Ini, Berat Badan (kg), Jenis Kelamin, No. WhatsApp Orang Tua, Keluhan/Catatan Awal.
  - Pemilihan Layanan Treatment: mendukung multi-treatment, tetap menerapkan aturan **1 tipe lokasi per reservasi (Outlet saja atau Homecare saja)**.
  - Input Lokasi: jika **Outlet**, `alamat_lengkap` dan `link_shareloc` bersifat opsional (boleh kosong / `-`). Jika **Homecare**, `alamat_lengkap` wajib diisi.
  - Input Jadwal yang Diinginkan: wajib mematuhi batasan jam operasional **08:00 – 16:00** (lihat **F3**).
  - Setelah submit: tampilkan kode booking (mis. `#REQ-001`) + pesan sukses.
- **Autocomplete / Panggil Nama Pasien di Form Reservasi Admin (`/reservation`):**
  - Tambahkan kolom pencarian/dropdown **Cari Reservasi Mandiri / Pasien Lama** di bagian atas form `Reservation.tsx`.
  - Sumber data pencarian (prioritas urutan):
    1. Data **Reservasi Mandiri Customer** yang masih berstatus `Menunggu Konfirmasi` (badge khusus, mis. `Baru dari Customer`).
    2. Riwayat pasien dari tabel `appointments` (untuk *repeat order* pasien lama).
  - Saat admin memilih salah satu hasil:
    - Form otomatis mengisi: `nama_pasien`, `usia_saat_ini`, `bb_saat_ini`, `jenis_kelamin`, `no_hp_ortu`, `alamat_lengkap`, `link_shareloc`, `keluhan_awal`, serta daftar `treatments` (dan `waktu_reservasi` jika berasal dari reservasi mandiri).
    - Admin tinggal memilih **Terapis Bertugas**, memastikan jadwal tidak bentrok (`≥ 1 jam`), dan memilih **Metode Bayar (Rencana Admin)**, lalu klik **Simpan Reservasi**.
    - Jika bersumber dari reservasi mandiri customer, status record customer otomatis diperbarui menjadi `Dikonfirmasi` dan dikaitkan ke `appointment_id`.

#### Kriteria Penerimaan (Acceptance Criteria)
- Customer dapat mengirim reservasi mandiri tanpa login melalui HP maupun desktop.
- Validasi tipe lokasi tunggal (Outlet vs Homecare) dan jam `08:00–16:00` aktif di sisi customer.
- Admin dapat mengetik sebagian nama pasien, memilih dari daftar, dan seluruh field pasien/layanan/alamat terisi otomatis.
- Reservasi mandiri yang sudah dikonversi menjadi `appointments` tidak lagi muncul sebagai `Menunggu Konfirmasi`.

---

### F2. Notifikasi WhatsApp Otomatis

#### Latar Belakang & Tujuan
Memberi informasi instan kepada admin/pelanggan saat reservasi baru masuk dan kepada bidan/terapis saat jadwal baru ditugaskan kepada mereka.

#### Pemicu (Triggers)
| Event | Penerima | Isi Pesan Utama |
| :--- | :--- | :--- |
| **Reservasi Baru (Mandiri Customer)** | No. WA Customer & Admin Klinik | Kode booking, nama pasien, daftar layanan, waktu pilihan, status menunggu konfirmasi admin |
| **Reservasi Baru / Konfirmasi Jadwal (Admin)** | No. WA Customer | Konfirmasi jadwal, nama bidan, lokasi (Outlet/Homecare), total biaya |
| **Jadwal Baru untuk Terapis** | `therapists.no_whatsapp` | ID transaksi, nama pasien, jenis layanan (Outlet/Homecare), tanggal & jam, alamat + link Maps (jika Homecare), keluhan awal |
| *(Opsional – Tahap 2)* Pembayaran Komisi | `therapists.no_whatsapp` | Periode/ID pencairan komisi, nominal ditransfer, permintaan konfirmasi terima di aplikasi |

#### Kebutuhan Non-Fungsional & Arsitektur (API Gratis)
- Buat modul terpusat `backend/config/whatsapp.php` dengan pola **adapter provider** sehingga mudah diganti tanpa mengubah endpoint reservasi:
  - **Opsi Default (Gratis & Paling Praktis untuk PHP/XAMPP):** **Fonnte Free Tier** (`POST https://api.fonnte.com/send`, header `Authorization: <TOKEN>`, payload `target` + `message` via cURL).
  - **Alternatif Resmi (Gratis Terbatas):** **Meta WhatsApp Business Cloud API** (memerlukan registrasi Meta Developer & template pesan untuk pesan keluar).
  - **Alternatif Self-Hosted (Gratis Tanpa Kuota):** **WAHA / Baileys** (berjalan lokal via Node.js/Docker, opsional jika tidak ingin bergantung kuota pihak ketiga).
  - **Fallback Manual Tanpa Token:** sertakan juga generator link `https://wa.me/628...` yang sudah terisi teks pesan otomatis sehingga admin tetap bisa mengirim pesan 1 klik bila API belum diisi token / kuota habis.
- Konfigurasi disimpan di satu tempat (`backend/config/whatsapp.php`: `WA_ENABLED`, `WA_PROVIDER`, `WA_API_URL`, `WA_API_TOKEN`, `WA_ADMIN_PHONE`).
- **Normalisasi Nomor WA:** ubah awalan `08...` menjadi `628...` dan hapus karakter non-digit.
- **Fail-safe (Non-blocking):** kegagalan API WhatsApp **tidak boleh** menggagalkan penyimpanan reservasi (`appointments` / `customer_reservations`). Gunakan `timeout` pendek (mis. 5 detik) dan catat hasilnya ke tabel `whatsapp_logs`.

#### Kriteria Penerimaan
- Setiap reservasi baru memicu pengiriman WA (atau tercatat di `whatsapp_logs` dengan status `skipped` jika `WA_ENABLED=false`).
- Setiap jadwal baru yang ditugaskan ke terapis mengirim detail jadwal ke `no_whatsapp` terapis terkait.
- API tetap mengembalikan `201 Created` meskipun gateway WA sedang offline.

---

### F3. Batasan Jam Reservasi (`08:00` – `16:00`)

#### Latar Belakang & Tujuan
Menyesuaikan sistem dengan jam operasional klinik agar tidak ada reservasi atau jadwal ulang di luar jam kerja.

#### Aturan Bisnis
- Jam reservasi yang diizinkan: **`08:00` sampai dengan `16:00`** (WIB).
- Berlaku di seluruh titik input waktu pelayanan:
  1. Form **Reservasi Mandiri Customer** (`/booking`)
  2. Form **Reservasi Admin** (`/reservation` & `POST backend/api/appointments.php`)
  3. Modal **Reschedule Jadwal Admin** (`/admin-schedule` & `POST backend/api/update_schedule.php`)
- **Validasi Ganda:**
  - **Frontend:** validasi jam pada `<input type="datetime-local">` (atau pisah `date` + `time`/slot jam `08:00`–`16:00`) dengan pesan error ramah dalam Bahasa Indonesia: *"Jam reservasi hanya tersedia pukul 08:00 hingga 16:00 WIB."*
  - **Backend:** cek `date('H:i', strtotime($waktu))` berada dalam rentang `'08:00' <= $jam && $jam <= '16:00'`. Jika di luar rentang, tolak dengan HTTP `400`.
- Tetap berjalan berdampingan dengan aturan existing: tidak boleh di masa lalu dan tidak boleh bentrok `< 1 jam` pada terapis yang sama.

#### Catatan Desain
> [!TIP]
> Memisahkan input **Tanggal** (`type="date"`) dan **Jam** (`select` slot per 30 menit dari `08:00` s.d. `16:00`, atau `type="time" min="08:00" max="16:00"`) jauh lebih ramah di perangkat mobile (HP) dibandingkan `datetime-local`.

---

### F4. Halaman Penerimaan Komisi (Admin & Terapis)

#### Latar Belakang & Tujuan
Saat ini sistem hanya menghitung angka komisi di laporan, namun belum ada pencatatan status **sudah dibayarkan / belum dibayarkan** dan **konfirmasi terima oleh terapis**. Fitur ini dibuat menyerupai alur **Verifikasi Pembayaran** (`Verification.tsx`).

#### Sumber Komisi yang Berhak Dicairkan (Eligible)
- Hanya transaksi dengan kondisi **`status_jadwal = 'Selesai'`** **AND** **`status_pembayaran = 'Verified'`** **AND** `deleted_at IS NULL`.
- Aturan ini sekaligus menyelaraskan perbedaan definisi komisi yang sebelumnya tercatat di `reports.php` vs `therapist_dashboard.php`.

#### Alur Status Pencairan Komisi
```mermaid
stateDiagram-v2
    [*] --> Belum_Dibayar: Transaksi Selesai & Verified
    Belum_Dibayar --> Menunggu_Konfirmasi: Admin buat pencairan & upload bukti transfer
    Menunggu_Konfirmasi --> Diterima: Terapis konfirmasi terima
    Menunggu_Konfirmasi --> Ditolak_Terapis: Terapis lapor selisih / belum masuk
    Ditolak_Terapis --> Menunggu_Konfirmasi: Admin perbaiki bukti / nominal & kirim ulang
    Diterima --> [*]
```

#### Sisi Admin — Halaman **Pencairan Komisi** (`/commission-payouts`)
- Menampilkan ringkasan per terapis: **Total Komisi Eligible**, **Sudah Diterima**, **Menunggu Konfirmasi Terapis**, **Belum Dibayarkan**.
- Tab / filter daftar pencairan: `Semua`, `Belum Dibayar`, `Menunggu Konfirmasi`, `Diterima`, `Ditolak`.
- Form **Buat Pencairan Komisi**:
  - Pilih terapis → sistem otomatis menampilkan daftar transaksi `Selesai & Verified` yang **belum masuk batch pencairan** beserta total nominal komisinya.
  - Menampilkan **snapshot rekening bank terapis** dari **F5** (jika rekening belum diisi, tampilkan peringatan agar dilengkapi terlebih dahulu).
  - Input tanggal transfer, catatan admin, dan **upload foto bukti transfer** (disimpan di `backend/uploads/commissions/`).
  - Simpan → status pencairan menjadi **`Menunggu Konfirmasi`**, tercatat di `audit_logs` (dan opsional kirim WA ke terapis).
- Admin dapat meninjau & memperbaiki pencairan berstatus **`Ditolak`**.

#### Sisi Terapis — Halaman **Penerimaan Komisi** (`/therapist/commissions`)
- UI menyerupai halaman **Verifikasi Pembayaran Admin (`Verification.tsx`)**:
  - Daftar pencairan komisi milik terapis yang login (filter: `Menunggu Konfirmasi`, `Diterima`, `Ditolak`).
  - Modal detail berisi: rincian transaksi yang dicairkan, total nominal komisi, nomor rekening tujuan (snapshot), tanggal transfer, dan **preview foto bukti transfer**.
  - Aksi saat status **`Menunggu Konfirmasi`**:
    - **Konfirmasi Terima (`Diterima`)** → menandai komisi resmi diterima.
    - **Tolak / Laporkan Masalah (`Ditolak`)** → wajib isi `alasan_penolakan` (mis. *"Nominal transfer kurang Rp 10.000"* atau *"Bukti transfer tidak terbaca"*).
- Terapis mendapat notifikasi di lonceng (`therapist_notifications.php`) saat admin membuat/mengirim ulang pencairan komisi.

---

### F5. Data Rekening Bank pada Data Terapis

#### Kebutuhan Fungsional
- Tambahkan 3 kolom pada tabel `therapists`:
  - `nama_bank` (mis. `BCA`, `BRI`, `Mandiri`, `BNI`, `BSI`, `SeaBank`, atau input bebas)
  - `nomor_rekening` (hanya digit angka, validasi panjang wajar 6–25 digit)
  - `nama_pemilik_rekening` (sesuai buku tabungan/e-banking)
- **Integrasi Backend:**
  - `backend/api/therapists.php` (`GET`, `POST`, `PUT`): terima, validasi, dan kembalikan field rekening (serta catat ke `audit_logs` dengan masking sebagian nomor rekening untuk keamanan log, konsisten dengan `maskNik()`).
  - `backend/api/get_user.php` & `backend/api/update_settings.php`: dukung baca & ubah data rekening oleh terapis sendiri.
- **Integrasi Frontend:**
  - **Admin (`MasterData.tsx`):** tambah section **Data Rekening Bank** pada form tambah/edit terapis & tampilan detail terapis.
  - **Terapis (`TherapistSettings.tsx`):** tambah section **Rekening Penerimaan Komisi** agar terapis dapat mengisi/memperbarui rekeningnya sendiri.
  - **Pencairan Komisi (F4):** otomatis menampilkan data rekening tujuan dan menyimpan snapshot-nya ke record pencairan.

---

## 3. Rancangan Perubahan Database (`db_awee_babycare`)

### 3.1. Perubahan Tabel Existing: `therapists`
```sql
ALTER TABLE `therapists`
  ADD COLUMN `nama_bank` VARCHAR(100) NULL AFTER `status_perkawinan`,
  ADD COLUMN `nomor_rekening` VARCHAR(50) NULL AFTER `nama_bank`,
  ADD COLUMN `nama_pemilik_rekening` VARCHAR(150) NULL AFTER `nomor_rekening`;
```

### 3.2. Tabel Baru: `customer_reservations` (Reservasi Mandiri)
```sql
CREATE TABLE `customer_reservations` (
  `id` BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `kode_booking` VARCHAR(30) NOT NULL,
  `nama_pasien` VARCHAR(150) NOT NULL,
  `usia_saat_ini` VARCHAR(50) NULL,
  `bb_saat_ini` VARCHAR(20) NULL,
  `jenis_kelamin` ENUM('Laki-laki','Perempuan') NOT NULL,
  `no_hp_ortu` VARCHAR(20) NOT NULL,
  `alamat_lengkap` TEXT NOT NULL,
  `link_shareloc` TEXT NULL,
  `keluhan_awal` TEXT NULL,
  `waktu_pilihan` DATETIME NOT NULL,
  `service_ids_json` LONGTEXT NOT NULL CHECK (json_valid(`service_ids_json`)),
  `estimasi_total` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `status` ENUM('Menunggu Konfirmasi','Dikonfirmasi','Dibatalkan') NOT NULL DEFAULT 'Menunggu Konfirmasi',
  `appointment_id` BIGINT(20) UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT current_timestamp(),
  `updated_at` TIMESTAMP NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_kode_booking` (`kode_booking`),
  CONSTRAINT `fk_cust_res_appt` FOREIGN KEY (`appointment_id`) REFERENCES `appointments` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
```

### 3.3. Tabel Baru: `commission_payouts` & `commission_payout_items`
```sql
CREATE TABLE `commission_payouts` (
  `id` BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_therapist` BIGINT(20) UNSIGNED NOT NULL,
  `total_komisi` DECIMAL(12,2) NOT NULL,
  `nama_bank_snapshot` VARCHAR(100) NULL,
  `nomor_rekening_snapshot` VARCHAR(50) NULL,
  `nama_pemilik_snapshot` VARCHAR(150) NULL,
  `bukti_transfer_url` VARCHAR(255) NOT NULL,
  `tanggal_transfer` DATE NOT NULL,
  `catatan_admin` TEXT NULL,
  `status` ENUM('Menunggu Konfirmasi','Diterima','Ditolak') NOT NULL DEFAULT 'Menunggu Konfirmasi',
  `alasan_penolakan` TEXT NULL,
  `waktu_konfirmasi` DATETIME NULL,
  `created_by` BIGINT(20) UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT current_timestamp(),
  `updated_at` TIMESTAMP NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_comm_payout_therapist` FOREIGN KEY (`id_therapist`) REFERENCES `therapists` (`id`),
  CONSTRAINT `fk_comm_payout_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `commission_payout_items` (
  `id` BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_payout` BIGINT(20) UNSIGNED NOT NULL,
  `id_appointment` BIGINT(20) UNSIGNED NOT NULL,
  `nominal_komisi_snapshot` DECIMAL(12,2) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_payout_appointment` (`id_appointment`),
  CONSTRAINT `fk_payout_item_header` FOREIGN KEY (`id_payout`) REFERENCES `commission_payouts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_payout_item_appt` FOREIGN KEY (`id_appointment`) REFERENCES `appointments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
```

> [!NOTE]
> `UNIQUE KEY uq_payout_appointment (id_appointment)` menjamin satu transaksi tidak bisa dibayarkan komisinya dua kali secara tidak sengaja.

### 3.4. Tabel Baru: `whatsapp_logs`
```sql
CREATE TABLE `whatsapp_logs` (
  `id` BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `event_type` VARCHAR(50) NOT NULL,
  `target_phone` VARCHAR(20) NOT NULL,
  `message` TEXT NOT NULL,
  `status` ENUM('sent','failed','skipped') NOT NULL,
  `response_raw` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
```

---

## 4. Rancangan Endpoint Backend (`backend/api/`)

| File Endpoint | Method | Fungsi |
| :--- | :--- | :--- |
| `customer_reservations.php` | `POST` | Simpan reservasi mandiri customer (validasi jam `08:00–16:00`, tipe lokasi tunggal, trigger WA) |
| `customer_reservations.php` | `GET` | Cari reservasi mandiri `Menunggu Konfirmasi` (param `?q=`) untuk autocomplete admin |
| `patient_lookup.php` | `GET` | Gabungan pencarian nama pasien (`?q=`) dari `customer_reservations` + riwayat `appointments` |
| `commission_payouts.php` | `GET` | Daftar pencairan komisi, filter status/terapis, & daftar transaksi eligible belum cair (`?action=eligible&id_therapist=`) |
| `commission_payouts.php` | `POST` | Multipart: admin buat pencairan baru / kirim ulang setelah ditolak (+ upload `bukti_transfer`) |
| `commission_payouts.php` | `POST` (`?action=confirm` / `?action=reject`) | Terapis mengonfirmasi terima komisi atau menolak dengan alasan |
| `therapists.php` *(update)* | `GET/POST/PUT` | Tambah dukungan `nama_bank`, `nomor_rekening`, `nama_pemilik_rekening` |
| `update_settings.php` *(update)* | `POST` | Izinkan terapis mengedit data rekening sendiri |
| `appointments.php` *(update)* | `POST` | Validasi jam `08:00–16:00`, tandai `customer_reservation_id` menjadi `Dikonfirmasi`, pemicu WA ke customer & terapis |
| `update_schedule.php` *(update)* | `POST` | Validasi jam `08:00–16:00` saat reschedule |
| `config/whatsapp.php` *(baru)* | Helper | Fungsi `sendWhatsAppMessage($conn, $eventType, $phone, $message)` + normalisasi nomor + logging |

---

## 5. Rancangan Route & Halaman Frontend (`frontend/src/`)

| Route | Akses | Komponen | Keterangan |
| :--- | :--- | :--- | :--- |
| `/booking` | Publik | `pages/CustomerBooking.tsx` | Dashboard / form reservasi mandiri customer |
| `/reservation` *(update)* | Admin | `pages/Reservation.tsx` | Tambah autocomplete nama pasien + batasan jam `08:00–16:00` |
| `/admin-schedule` *(update)* | Admin | `pages/AdminSchedules.tsx` | Batasan jam `08:00–16:00` pada modal reschedule |
| `/master-data` *(update)* | Admin | `pages/MasterData.tsx` | Tambah field rekening bank pada form & tampilan terapis |
| `/commission-payouts` | Admin | `pages/CommissionPayouts.tsx` | Halaman kelola & pencairan komisi terapis |
| `/therapist/commissions` | Terapis | `pages/therapist/TherapistCommissions.tsx` | Halaman penerimaan & konfirmasi komisi (gaya `Verification.tsx`) |
| `/therapist/settings` *(update)* | Terapis | `pages/therapist/TherapistSettings.tsx` | Tambah form rekening bank terapis |

*Tambahkan tautan menu baru di `Layout.tsx` (Admin: **Komisi**) dan `TherapistLayout.tsx` (Terapis: **Komisi**), serta route di `App.tsx`.*

---

## 6. Tahapan Implementasi yang Disarankan

1. **Fase 1 — Quick Wins (Skema & Validasi Inti)**
   - Migrasi DB: tambah kolom rekening di `therapists` (**F5**).
   - Update `therapists.php`, `update_settings.php`, `MasterData.tsx`, `TherapistSettings.tsx`.
   - Tambah validasi jam `08:00–16:00` di `Reservation.tsx`, `AdminSchedules.tsx`, `appointments.php`, `update_schedule.php` (**F3**).
2. **Fase 2 — Alur Customer Mandiri & Autocomplete Admin (**F1**)**
   - Buat tabel `customer_reservations`, API `customer_reservations.php` & `patient_lookup.php`.
   - Bangun halaman publik `CustomerBooking.tsx` dan integrasikan autocomplete di `Reservation.tsx`.
3. **Fase 3 — Sistem Pencairan & Konfirmasi Komisi (**F4**)**
   - Buat tabel `commission_payouts` & `commission_payout_items`, folder `backend/uploads/commissions/`.
   - Bangun `commission_payouts.php`, halaman admin `CommissionPayouts.tsx`, dan halaman terapis `TherapistCommissions.tsx`.
4. **Fase 4 — Integrasi WhatsApp Otomatis (**F2**)**
   - Buat tabel `whatsapp_logs` dan helper `backend/config/whatsapp.php`.
   - Hubungkan trigger pada `customer_reservations.php`, `appointments.php`, dan (opsional) `commission_payouts.php`.

---

## 7. Keputusan Terbuka yang Perlu Dikonfirmasi Sebelum Coding

1. **Provider WhatsApp Gateway:** sudah ditetapkan memakai **API gratis** dengan default **Fonnte Free Tier** (serta arsitektur adapter agar bisa dialihkan ke Meta Cloud API / self-hosted WAHA, plus fallback link `wa.me`). *(API token & nomor pengirim/admin cukup diisikan saat siap mengaktifkan `WA_ENABLED=true`.)*
2. **Aturan Slot Terakhir Jam `16:00`:** apakah jam `16:00` masih boleh dipilih sebagai jam *mulai* layanan (inklusif sampai `16:00`), atau jam mulai terakhir `15:00` agar sesi selesai pukul `16:00`?
3. **Skema Pencairan Komisi:** apakah pencairan dilakukan **per transaksi** atau **gabungan beberapa transaksi (batch)** sekaligus? *(Rancangan di PRD ini sudah mendukung keduanya melalui `commission_payout_items`).*
4. **Keamanan Data Rekening:** apakah `nomor_rekening` boleh ditampilkan penuh di layar Admin & Terapis, atau perlu *masking* pada tampilan tabel ringkasan dan hanya tampil penuh di detail pencairan?
