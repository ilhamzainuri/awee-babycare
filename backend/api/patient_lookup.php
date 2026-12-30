<?php
// backend/api/patient_lookup.php

header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");
header("Access-Control-Allow-Methods: GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization");

if ($_SERVER['REQUEST_METHOD'] == 'OPTIONS') {
    http_response_code(200);
    exit();
}

ini_set('display_errors', 0);
require_once '../config/koneksi.php';

function lookupServices($conn, array $ids) {
    $clean = array_values(array_unique(array_filter(array_map('intval', $ids))));
    if (empty($clean)) return [];
    $ph = implode(',', array_fill(0, count($clean), '?'));
    $stmt = $conn->prepare("
        SELECT s.id, s.kategori_id, s.nama_layanan, s.harga_saat_ini, k.nama_kategori
        FROM services s
        LEFT JOIN kategori k ON s.kategori_id = k.id_kategori
        WHERE s.id IN ($ph) AND s.deleted_at IS NULL
    ");
    $stmt->execute($clean);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
    foreach ($rows as &$r) {
        $r['id'] = (int)$r['id'];
        $r['kategori_id'] = (int)$r['kategori_id'];
        $r['harga_saat_ini'] = (float)$r['harga_saat_ini'];
    }
    return $rows;
}

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(["status" => 405, "message" => "Method Not Allowed"]);
        exit();
    }

    $q = trim($_GET['q'] ?? '');
    $like = '%' . $q . '%';
    $results = [];

    // 1. Reservasi mandiri customer yang menunggu konfirmasi (prioritas utama)
    $sqlCust = "
        SELECT *
        FROM customer_reservations
        WHERE status = 'Menunggu Konfirmasi'
    ";
    $paramsCust = [];
    if ($q !== '') {
        $sqlCust .= " AND (nama_pasien LIKE ? OR kode_booking LIKE ? OR no_hp_ortu LIKE ?)";
        $paramsCust = [$like, $like, $like];
    }
    $sqlCust .= " ORDER BY created_at DESC LIMIT 15";
    $stmtCust = $conn->prepare($sqlCust);
    $stmtCust->execute($paramsCust);
    foreach ($stmtCust->fetchAll(PDO::FETCH_ASSOC) as $c) {
        $serviceIds = json_decode($c['service_ids_json'], true) ?: [];
        $results[] = [
            "source" => "customer_booking",
            "customer_reservation_id" => (int)$c['id'],
            "kode_booking" => $c['kode_booking'],
            "nama_pasien" => $c['nama_pasien'],
            "usia_saat_ini" => $c['usia_saat_ini'] ?? '',
            "bb_saat_ini" => $c['bb_saat_ini'] ?? '',
            "jenis_kelamin" => $c['jenis_kelamin'],
            "no_hp_ortu" => $c['no_hp_ortu'],
            "alamat_lengkap" => $c['alamat_lengkap'],
            "link_shareloc" => $c['link_shareloc'] ?? '',
            "keluhan_awal" => $c['keluhan_awal'] ?? '',
            "waktu_pilihan" => $c['waktu_pilihan'],
            "estimasi_total" => (float)$c['estimasi_total'],
            "services" => lookupServices($conn, $serviceIds),
        ];
    }

    // 2. Riwayat pasien lama dari tabel appointments (ambil entri terbaru per nama_pasien + no_hp_ortu)
    $sqlHist = "
        SELECT a.id, a.nama_pasien, a.usia_saat_ini, a.bb_saat_ini, a.jenis_kelamin,
               a.no_hp_ortu, a.alamat_lengkap, a.link_shareloc, a.keluhan_awal, a.waktu_reservasi
        FROM appointments a
        INNER JOIN (
            SELECT MAX(id) AS max_id
            FROM appointments
            WHERE deleted_at IS NULL
              AND nama_pasien IS NOT NULL
              AND nama_pasien != ''
              AND nama_pasien != '-'
            " . ($q !== '' ? " AND (nama_pasien LIKE ? OR no_hp_ortu LIKE ?)" : "") . "
            GROUP BY LOWER(nama_pasien), no_hp_ortu
        ) latest ON a.id = latest.max_id
        ORDER BY a.waktu_reservasi DESC
        LIMIT 15
    ";
    $stmtHist = $conn->prepare($sqlHist);
    $stmtHist->execute($q !== '' ? [$like, $like] : []);

    $stmtApptSvcs = $conn->prepare("
        SELECT id_service FROM appointment_details WHERE id_appointment = ? AND deleted_at IS NULL
    ");

    foreach ($stmtHist->fetchAll(PDO::FETCH_ASSOC) as $h) {
        $stmtApptSvcs->execute([$h['id']]);
        $svcIds = $stmtApptSvcs->fetchAll(PDO::FETCH_COLUMN, 0);
        $results[] = [
            "source" => "history",
            "customer_reservation_id" => null,
            "kode_booking" => null,
            "nama_pasien" => $h['nama_pasien'],
            "usia_saat_ini" => $h['usia_saat_ini'] ?? '',
            "bb_saat_ini" => $h['bb_saat_ini'] ?? '',
            "jenis_kelamin" => $h['jenis_kelamin'],
            "no_hp_ortu" => $h['no_hp_ortu'],
            "alamat_lengkap" => $h['alamat_lengkap'],
            "link_shareloc" => $h['link_shareloc'] ?? '',
            "keluhan_awal" => '',
            "waktu_pilihan" => null,
            "estimasi_total" => null,
            "services" => lookupServices($conn, $svcIds),
        ];
    }

    echo json_encode([
        "status" => 200,
        "message" => "Berhasil memuat data pencarian pasien.",
        "data" => $results
    ]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["status" => 500, "message" => "Database Error: " . $e->getMessage()]);
}
?>
