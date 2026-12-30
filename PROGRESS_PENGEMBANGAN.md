# Progress Pengembangan — Awee Babycare

Dokumen ini mencatat urutan dan status pengerjaan bertahap berdasarkan [PRD_PENGEMBANGAN.md](file:///c:/xampp/htdocs/awee-babycare/PRD_PENGEMBANGAN.md) (sumber: [saran.md](file:///c:/xampp/htdocs/awee-babycare/saran.md)).

## Urutan Pengerjaan

| Urutan | Kode | Fitur | Alasan Urutan | Status |
| :-: | :-: | :--- | :--- | :--- |
| 1 | **F5** | Data Rekening Bank pada Data Terapis | Dasar skema untuk fitur pencairan komisi (**F4**) | ✅ Selesai |
| 2 | **F3** | Batasan Jam Reservasi (`08:00` – `16:00`) | Aturan validasi waktu yang dipakai ulang oleh **F1** dan form existing | ✅ Selesai |
| 3 | **F1** | Dashboard Customer (Reservasi Mandiri) & Autocomplete Nama Pasien di Admin | Memakai aturan jam (**F3**) dan mempercepat input reservasi | ✅ Selesai |
| 4 | **F4** | Halaman Penerimaan & Konfirmasi Komisi (Admin & Terapis) | Memakai snapshot rekening terapis (**F5**) dan menyatukan basis komisi `Selesai + Verified` | ✅ Selesai |
| 5 | **F2** | Notifikasi WhatsApp Otomatis (API Gratis — Fonnte + Adapter + Fallback `wa.me`) | Menghubungkan trigger ke seluruh alur final (**F1**, `appointments.php`, **F4**) | ✅ Selesai |

## Asumsi & Keputusan Default

- **Batas jam reservasi (`F3`):** inklusif `08:00` s.d. `16:00` WIB (sesuai kalimat di `saran.md`: "jam 8 pagi hingga jam 4 sore").
- **Skema pencairan komisi (`F4`):** mendukung per transaksi maupun gabungan beberapa transaksi (*batch*) melalui tabel `commission_payout_items`.
- **Keamanan nomor rekening (`F5`):** ditampilkan penuh pada form edit/detail pencairan komisi, dan di-*mask* pada `audit_logs` (mengikuti pola `maskNik()`).
- **WhatsApp API gratis (`F2`):** adapter default **Fonnte Free Tier** dengan `WA_ENABLED = false` sampai token diisi user, plus fallback tautan `https://wa.me/628...` dan log ke tabel `whatsapp_logs` (non-blocking).

---

## Log Penyelesaian Fitur

### ✅ Tahap 1 — F5: Data Rekening Bank pada Data Terapis
- **Database:** menambahkan kolom `nama_bank`, `nomor_rekening`, dan `nama_pemilik_rekening` pada tabel `therapists` (serta data rekening contoh untuk 5 terapis demo).
- **Backend:** memperbarui `backend/api/therapists.php`, `backend/api/get_user.php`, dan `backend/api/update_settings.php` (validasi 6–25 digit angka jika diisi + masking `nomor_rekening` di `audit_logs`).
- **Frontend:** menambahkan section **Data Rekening Bank** & tampilan ter-mask pada kartu terapis di `MasterData.tsx`, serta section **Rekening Penerimaan Komisi** di `TherapistSettings.tsx`.
- **Verifikasi:** migrasi MySQL sukses dan `php -l` bersih untuk ketiga endpoint.

### ✅ Tahap 2 — F3: Batasan Jam Reservasi (`08:00` – `16:00`)
- **Backend:** menambahkan helper `isWithinOperatingHours()` di `backend/config/koneksi.php`, serta validasi jam operasional `08:00–16:00` WIB di `backend/api/appointments.php` (reservasi baru) dan `backend/api/update_schedule.php` (reschedule).
- **Frontend:** menambahkan konstanta & helper `OPERATING_HOUR_START`, `OPERATING_HOUR_END`, `RESERVATION_TIME_SLOTS`, dan `isWithinOperatingHours()` di `frontend/src/lib/utils.ts`; memasang validasi & petunjuk jam operasional di `Reservation.tsx` dan modal reschedule `AdminSchedules.tsx`.
- **Verifikasi:** `php -l` bersih untuk `koneksi.php`, `appointments.php`, dan `update_schedule.php`.

### ✅ Tahap 3 — F1: Dashboard Customer (Reservasi Mandiri) & Autocomplete Nama Pasien di Admin
- **Database:** membuat tabel `customer_reservations` (`kode_booking`, `service_ids_json`, `estimasi_total`, `status`, `appointment_id`).
- **Backend:** membuat `backend/api/customer_reservations.php` (POST/GET/cancel dengan validasi jam `08:00–16:00` & tipe lokasi tunggal Outlet/Homecare) dan `backend/api/patient_lookup.php` (gabungan reservasi mandiri `Menunggu Konfirmasi` + riwayat pasien `appointments`), serta memperbarui `backend/api/appointments.php` untuk menandai `customer_reservations.status = 'Dikonfirmasi'` saat admin menyimpan reservasi.
- **Frontend:** membuat halaman publik `frontend/src/pages/CustomerBooking.tsx` (route `/booking`), menambahkan tautan di `Login.tsx`, dan memasang kotak autocomplete **Panggil Reservasi Mandiri / Pasien Lama** di `Reservation.tsx`.
- **Verifikasi:** migrasi tabel sukses dan `php -l` bersih untuk seluruh endpoint F1.

### ✅ Tahap 4 — F4: Halaman Penerimaan & Konfirmasi Komisi (Admin & Terapis)
- **Database:** membuat tabel `commission_payouts` dan `commission_payout_items` (dengan `UNIQUE KEY uq_payout_appointment` agar transaksi tidak terbayar ganda), serta folder `backend/uploads/commissions/`.
- **Backend:** membuat `backend/api/commission_payouts.php` (`summary`, `eligible`, create batch payout + snapshot rekening bank terapis + upload bukti transfer, `resubmit`, `confirm`, dan `reject`, semuanya dicatat di `audit_logs`).
- **Frontend:** membuat `frontend/src/pages/CommissionPayouts.tsx` (`/commission-payouts`) untuk Admin dan `frontend/src/pages/therapist/TherapistCommissions.tsx` (`/therapist/commissions`) untuk Terapis; menambahkan route di `App.tsx` serta menu **Komisi** di `Layout.tsx` dan `TherapistLayout.tsx`.
- **Verifikasi:** migrasi tabel sukses dan `php -l` bersih untuk `commission_payouts.php`.

### ✅ Tahap 5 — F2: Notifikasi WhatsApp Otomatis (API Gratis)
- **Database:** membuat tabel `whatsapp_logs` (`event_type`, `target_phone`, `message`, `status`, `response_raw`).
- **Backend:** membuat `backend/config/whatsapp.php` (adapter gratis default **Fonnte Free Tier**, opsi `waha` & `meta`, normalisasi `08...` → `628...`, toggle `WA_ENABLED=false` default, logging non-blocking, serta generator fallback `https://wa.me/...`); menghubungkan trigger ke `customer_reservations.php`, `appointments.php`, dan `commission_payouts.php`.
- **Frontend:** menambahkan tombol 1 klik fallback **Kirim Konfirmasi via WhatsApp** di layar sukses `CustomerBooking.tsx`, serta **Kirim WA Customer** & **Kirim WA Terapis** di notifikasi sukses `Reservation.tsx`.
- **Verifikasi:** `php -l` bersih untuk seluruh 10 file PHP yang dibuat/diubah, smoke test `isWithinOperatingHours()` & `sendWhatsAppMessage()` lulus.

### ✅ Verifikasi Akhir
- `php -l` lulus (`No syntax errors detected`) untuk `koneksi.php`, `whatsapp.php`, `therapists.php`, `get_user.php`, `update_settings.php`, `appointments.php`, `update_schedule.php`, `customer_reservations.php`, `patient_lookup.php`, dan `commission_payouts.php`.
- `npm run lint` (`tsc --noEmit`) dan `npm run build` (`vite build`) di `frontend/` lulus tanpa error (`exit code 0`, `built in 15.08s`).
- Seluruh 11 tabel di `db_awee_babycare` aktif dan data existing tetap utuh.
