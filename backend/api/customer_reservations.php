<?php
// backend/api/customer_reservations.php

header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization");

if ($_SERVER['REQUEST_METHOD'] == 'OPTIONS') {
    http_response_code(200);
    exit();
}

ini_set('display_errors', 0);
require_once '../config/koneksi.php';
require_once '../config/whatsapp.php';

function fetchServicesDetail($conn, array $serviceIds) {
    $ids = array_values(array_unique(array_filter(array_map('intval', $serviceIds))));
    if (empty($ids)) return [];
    $ph = implode(',', array_fill(0, count($ids), '?'));
    $stmt = $conn->prepare("
        SELECT s.id, s.kategori_id, s.nama_layanan, s.harga_saat_ini, s.persentase_komisi, k.nama_kategori
        FROM services s
        LEFT JOIN kategori k ON s.kategori_id = k.id_kategori
        WHERE s.id IN ($ph)
    ");
    $stmt->execute($ids);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
    foreach ($rows as &$r) {
        $r['id'] = (int)$r['id'];
        $r['kategori_id'] = (int)$r['kategori_id'];
        $r['harga_saat_ini'] = (float)$r['harga_saat_ini'];
    }
    return $rows;
}

try {
    $method = $_SERVER['REQUEST_METHOD'];
    $action = $_GET['action'] ?? '';
    $input = json_decode(file_get_contents("php://input"), true) ?: [];

    if ($method === 'GET') {
        $q = trim($_GET['q'] ?? '');
        $showAll = isset($_GET['all']) && $_GET['all'] === '1';

        $where = $showAll ? "1=1" : "status = 'Menunggu Konfirmasi'";
        $params = [];

        if ($q !== '') {
            $where .= " AND (nama_pasien LIKE :q OR kode_booking LIKE :q OR no_hp_ortu LIKE :q)";
            $params[':q'] = '%' . $q . '%';
        }

        $stmt = $conn->prepare("
            SELECT *
            FROM customer_reservations
            WHERE $where
            ORDER BY created_at DESC
            LIMIT 50
        ");
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($rows as &$row) {
            $row['id'] = (int)$row['id'];
            $row['estimasi_total'] = (float)$row['estimasi_total'];
            $serviceIds = json_decode($row['service_ids_json'], true) ?: [];
            $row['service_ids'] = array_map('intval', $serviceIds);
            $row['services'] = fetchServicesDetail($conn, $row['service_ids']);
        }

        echo json_encode([
            "status" => 200,
            "message" => "Berhasil memuat reservasi mandiri customer.",
            "data" => $rows
        ]);
        exit();
    }

    if ($method === 'POST') {
        if ($action === 'cancel') {
            $id = (int)($input['id'] ?? 0);
            if ($id <= 0) {
                http_response_code(400);
                echo json_encode(["status" => 400, "message" => "ID reservasi tidak valid."]);
                exit();
            }
            $stmt = $conn->prepare("UPDATE customer_reservations SET status = 'Dibatalkan' WHERE id = ? AND status = 'Menunggu Konfirmasi'");
            $stmt->execute([$id]);
            if ($stmt->rowCount() === 0) {
                http_response_code(400);
                echo json_encode(["status" => 400, "message" => "Reservasi tidak ditemukan atau sudah diproses."]);
                exit();
            }
            echo json_encode(["status" => 200, "message" => "Reservasi mandiri berhasil dibatalkan."]);
            exit();
        }

        // CREATE reservasi mandiri customer
        $nama_pasien = trim($input['nama_pasien'] ?? '');
        $usia_saat_ini = trim($input['usia_saat_ini'] ?? '');
        $bb_saat_ini = trim((string)($input['bb_saat_ini'] ?? ''));
        $jenis_kelamin = trim($input['jenis_kelamin'] ?? 'Laki-laki');
        $no_hp_ortu = preg_replace('/[^0-9]/', '', trim($input['no_hp_ortu'] ?? ''));
        $alamat_lengkap = trim($input['alamat_lengkap'] ?? '');
        $link_shareloc = trim($input['link_shareloc'] ?? '');
        $keluhan_awal = trim($input['keluhan_awal'] ?? '');
        $waktu_pilihan = trim($input['waktu_pilihan'] ?? '');
        $rawServices = $input['service_ids'] ?? [];

        if (!is_array($rawServices) && isset($input['treatments']) && is_array($input['treatments'])) {
            $rawServices = array_column($input['treatments'], 'id_service');
        }
        $serviceIds = array_values(array_unique(array_filter(array_map('intval', is_array($rawServices) ? $rawServices : []))));

        if ($nama_pasien === '') {
            $nama_pasien = '-';
        }
        if ($no_hp_ortu === '' || strlen($no_hp_ortu) < 8) {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => "Nomor WhatsApp wajib diisi (minimal 8 digit)."]);
            exit();
        }
        if (!in_array($jenis_kelamin, ['Laki-laki', 'Perempuan'], true)) {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => "Jenis kelamin tidak valid."]);
            exit();
        }
        if (empty($serviceIds)) {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => "Minimal pilih 1 layanan treatment."]);
            exit();
        }
        if ($waktu_pilihan === '' || strtotime($waktu_pilihan) === false) {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => "Tanggal dan jam reservasi wajib dipilih."]);
            exit();
        }
        $waktu_mysql = date('Y-m-d H:i:s', strtotime($waktu_pilihan));
        if (strtotime($waktu_mysql) < strtotime(date('Y-m-d H:i:s'))) {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => "Waktu reservasi tidak boleh di masa lalu."]);
            exit();
        }
        if (!isWithinOperatingHours($waktu_mysql)) {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => "Gagal: Jam reservasi hanya tersedia pukul 08:00 hingga 16:00 WIB."]);
            exit();
        }

        // Ambil detail layanan & validasi satu tipe lokasi
        $servicesDetail = fetchServicesDetail($conn, $serviceIds);
        if (count($servicesDetail) === 0) {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => "Layanan yang dipilih tidak ditemukan."]);
            exit();
        }

        $hasOutlet = false;
        $hasHomecare = false;
        $estimasiTotal = 0.0;
        foreach ($servicesDetail as $svc) {
            $kLower = strtolower($svc['nama_kategori'] ?? '');
            if (strpos($kLower, 'outlet') !== false) $hasOutlet = true;
            if (strpos($kLower, 'homecare') !== false) $hasHomecare = true;
            $estimasiTotal += (float)$svc['harga_saat_ini'];
        }

        if ($hasOutlet && $hasHomecare) {
            http_response_code(400);
            echo json_encode([
                "status" => 400,
                "message" => "Reservasi hanya dapat memilih 1 jenis layanan (Homecare saja atau Outlet saja)."
            ]);
            exit();
        }

        $isOutletOnly = $hasOutlet && !$hasHomecare;
        if (!$isOutletOnly && ($alamat_lengkap === '' || $alamat_lengkap === '-')) {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => "Alamat lengkap wajib diisi untuk layanan Homecare."]);
            exit();
        }
        if ($isOutletOnly && $alamat_lengkap === '') {
            $alamat_lengkap = '-';
        }

        $tempKode = 'REQ-' . date('Ymd') . '-' . strtoupper(substr(uniqid(), -4));

        $stmt = $conn->prepare("
            INSERT INTO customer_reservations (
                kode_booking, nama_pasien, usia_saat_ini, bb_saat_ini, jenis_kelamin,
                no_hp_ortu, alamat_lengkap, link_shareloc, keluhan_awal, waktu_pilihan,
                service_ids_json, estimasi_total, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu Konfirmasi')
        ");
        $stmt->execute([
            $tempKode, $nama_pasien, $usia_saat_ini, $bb_saat_ini, $jenis_kelamin,
            $no_hp_ortu, $alamat_lengkap, $link_shareloc, $keluhan_awal, $waktu_mysql,
            json_encode($serviceIds), $estimasiTotal
        ]);

        $newId = (int)$conn->lastInsertId();
        $finalKode = 'REQ-' . date('Ymd') . '-' . str_pad((string)$newId, 3, '0', STR_PAD_LEFT);
        $conn->prepare("UPDATE customer_reservations SET kode_booking = ? WHERE id = ?")->execute([$finalKode, $newId]);

        $svcNames = array_column($servicesDetail, 'nama_layanan');
        $jenisLabel = $isOutletOnly ? 'Outlet' : 'Homecare';
        $waktuLabel = date('d M Y, H:i', strtotime($waktu_mysql)) . ' WIB';
        $totalLabel = 'Rp ' . number_format($estimasiTotal, 0, ',', '.');

        $msgCustomer = "Halo {$nama_pasien}, reservasi mandiri Anda di *Awee Babycare* berhasil kami terima!\n"
            . "Kode Booking: *{$finalKode}*\n"
            . "Layanan ({$jenisLabel}): " . implode(', ', $svcNames) . "\n"
            . "Jadwal Pilihan: {$waktuLabel}\n"
            . "Estimasi Biaya: {$totalLabel}\n\n"
            . "Admin kami akan segera mengonfirmasi bidan & jadwal Anda. Terima kasih!";

        $msgAdmin = "🔔 *RESERVASI MANDIRI BARU*\n"
            . "Kode: *{$finalKode}*\n"
            . "Pasien: {$nama_pasien}\n"
            . "No. WA: {$no_hp_ortu}\n"
            . "Layanan ({$jenisLabel}): " . implode(', ', $svcNames) . "\n"
            . "Jadwal Pilihan: {$waktuLabel}\n"
            . "Estimasi: {$totalLabel}\n"
            . "Silakan konfirmasi di menu New Reservation Admin.";

        $waCust = sendWhatsAppMessage($conn, 'customer_booking_created', $no_hp_ortu, $msgCustomer);
        $waAdmin = sendWhatsAppMessage($conn, 'admin_new_customer_booking', WA_ADMIN_PHONE, $msgAdmin);

        echo json_encode([
            "status" => 201,
            "message" => "Reservasi mandiri berhasil dikirim! Tim admin akan segera mengonfirmasi jadwal Anda.",
            "data" => [
                "id" => $newId,
                "kode_booking" => $finalKode,
                "nama_pasien" => $nama_pasien,
                "waktu_pilihan" => $waktu_mysql,
                "estimasi_total" => $estimasiTotal,
                "jenis_layanan" => $jenisLabel,
                "services" => $servicesDetail,
                "wa_admin_link" => $waAdmin['wa_link'],
                "wa_status" => $waCust['status']
            ]
        ]);
        exit();
    }

    http_response_code(405);
    echo json_encode(["status" => 405, "message" => "Method Not Allowed"]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["status" => 500, "message" => "Database Error: " . $e->getMessage()]);
}
?>
