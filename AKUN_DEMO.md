# Daftar Akun Login Demo — Awee Babycare

Gunakan akun di bawah ini untuk login dan mendemokan aplikasi sesuai peran masing-masing (`admin` dan `therapist`).

## 1. Akun Admin

| Role | Username | Password | Hak Akses |
| :--- | :--- | :--- | :--- |
| `admin` | `admin` | `admin` | Akses penuh: Dashboard, Jadwal, Reservasi Baru, Verifikasi Pembayaran, Master Data, Laporan, Pengaturan, dan Audit Log |

---

## 2. Akun Bidan / Terapis

Seluruh transaksi yang ada di database (**28 transaksi**) sudah berstatus **`Selesai`** dan **`Verified`**, serta seluruh bidan/terapis sudah menginputkan metode pembayaran aktual dan bukti pembayaran:

| No | Nama Bidan / Terapis | Username | Password | Transaksi Selesai & Verified | Status Input Pembayaran Terapis |
| :-: | :--- | :--- | :--- | :-: | :--- |
| 1 | Bidan Karina Wati | `karin` | `karin` | 6 | Lengkap (`metode_bayar_terapis` & `bukti_bayar_url` terisi) |
| 2 | Bidan Sari Rahmawati | `sari` | `sari1234` | 5 | Lengkap (`metode_bayar_terapis` & `bukti_bayar_url` terisi) |
| 3 | Bidan Nadia Putri | `nadia` | `nadia1234` | 6 | Lengkap (`metode_bayar_terapis` & `bukti_bayar_url` terisi) |
| 4 | Bidan Putri Lestari | `putri` | `putri1234` | 6 | Lengkap (`metode_bayar_terapis` & `bukti_bayar_url` terisi) |
| 5 | Bidan Dewi Anggraini | `dewi` | `dewi1234` | 5 | Lengkap (`metode_bayar_terapis` & `bukti_bayar_url` terisi) |

---

## 3. Ringkasan Data Demo

- **Layanan & Kategori:** Seluruh **6 kategori** dan **42 layanan** dari `Layanan AWEE.xlsx` (`Moms Treatment Outlet`, `Moms Treatment Homecare`, `Baby and Kids Homecare`, `Pediatric Massage Homecare`, `Baby and Kids Outlet`, `Pediatric Massage Outlet`) sudah terisi di database.
- **Status Transaksi & Pembayaran:** Seluruh **28 transaksi** pada bulan **Desember 2026** (termasuk 7 hari terakhir dan hari ini `2026-12-25`) berstatus `Selesai`, `Verified`, serta seluruh akun terapis sudah mengisi metode bayar aktual (`Cash` / `Transfer Bank` / `QRIS`) dan bukti pembayaran.
- **Laporan Keuangan (Admin `/reports` & Terapis `/therapist/TherapistReport`):** Semua filter (`Daily`, `Weekly`, `Monthly`, `Yearly`) langsung menampilkan data grafik, komisi terapis, pendapatan bersih, dan tabel transaksi lengkap beserta totalnya.
