<?php
// backend/api/commission_payouts.php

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

function maskRekPayout($norek) {
    if (!$norek || strlen($norek) < 6) return $norek;
    return substr($norek, 0, 3) . str_repeat('*', max(0, strlen($norek) - 6)) . substr($norek, -3);
}

try {
    $method = $_SERVER['REQUEST_METHOD'];
    $action = $_GET['action'] ?? '';

    if ($method === 'GET') {
        // 1. Ringkasan komisi per terapis
        if ($action === 'summary') {
            $sql = "
                SELECT
                    t.id AS id_therapist,
                    t.nama_terapis,
                    t.no_whatsapp,
                    t.nama_bank,
                    t.nomor_rekening,
                    t.nama_pemilik_rekening,
                    COALESCE((
                        SELECT SUM(a.total_komisi_kunjungan)
                        FROM appointments a
                        WHERE a.id_therapist = t.id
                          AND a.deleted_at IS NULL
                          AND a.status_jadwal = 'Selesai'
                          AND a.status_pembayaran = 'Verified'
                    ), 0) AS total_eligible,
                    COALESCE((
                        SELECT SUM(a.total_komisi_kunjungan)
                        FROM appointments a
                        LEFT JOIN commission_payout_items cpi ON a.id = cpi.id_appointment
                        WHERE a.id_therapist = t.id
                          AND a.deleted_at IS NULL
                          AND a.status_jadwal = 'Selesai'
                          AND a.status_pembayaran = 'Verified'
                          AND cpi.id IS NULL
                    ), 0) AS belum_dibayar,
                    COALESCE((
                        SELECT SUM(cp.total_komisi)
                        FROM commission_payouts cp
                        WHERE cp.id_therapist = t.id
                          AND cp.status = 'Menunggu Konfirmasi'
                    ), 0) AS menunggu_konfirmasi,
                    COALESCE((
                        SELECT SUM(cp.total_komisi)
                        FROM commission_payouts cp
                        WHERE cp.id_therapist = t.id
                          AND cp.status = 'Diterima'
                    ), 0) AS sudah_diterima,
                    COALESCE((
                        SELECT SUM(cp.total_komisi)
                        FROM commission_payouts cp
                        WHERE cp.id_therapist = t.id
                          AND cp.status = 'Ditolak'
                    ), 0) AS ditolak
                FROM therapists t
                WHERE t.deleted_at IS NULL
                ORDER BY t.nama_terapis ASC
            ";
            $rows = $conn->query($sql)->fetchAll(PDO::FETCH_ASSOC);
            foreach ($rows as &$r) {
                $r['id_therapist'] = (int)$r['id_therapist'];
                $r['total_eligible'] = (float)$r['total_eligible'];
                $r['belum_dibayar'] = (float)$r['belum_dibayar'];
                $r['menunggu_konfirmasi'] = (float)$r['menunggu_konfirmasi'];
                $r['sudah_diterima'] = (float)$r['sudah_diterima'];
                $r['ditolak'] = (float)$r['ditolak'];
            }
            echo json_encode(["status" => 200, "message" => "Sukses", "data" => $rows]);
            exit();
        }

        // 2. Transaksi eligible yang belum pernah masuk payout
        if ($action === 'eligible') {
            $idTherapist = (int)($_GET['id_therapist'] ?? 0);
            if ($idTherapist <= 0) {
                http_response_code(400);
                echo json_encode(["status" => 400, "message" => "ID terapis tidak valid."]);
                exit();
            }

            $stmt = $conn->prepare("
                SELECT a.id, a.nama_pasien, a.waktu_reservasi, a.total_harga_kunjungan, a.total_komisi_kunjungan
                FROM appointments a
                LEFT JOIN commission_payout_items cpi ON a.id = cpi.id_appointment
                WHERE a.id_therapist = ?
                  AND a.deleted_at IS NULL
                  AND a.status_jadwal = 'Selesai'
                  AND a.status_pembayaran = 'Verified'
                  AND cpi.id IS NULL
                ORDER BY a.waktu_reservasi ASC
            ");
            $stmt->execute([$idTherapist]);
            $items = $stmt->fetchAll(PDO::FETCH_ASSOC);
            foreach ($items as &$it) {
                $it['id'] = (int)$it['id'];
                $it['total_harga_kunjungan'] = (float)$it['total_harga_kunjungan'];
                $it['total_komisi_kunjungan'] = (float)$it['total_komisi_kunjungan'];
            }

            echo json_encode(["status" => 200, "message" => "Sukses", "data" => $items]);
            exit();
        }

        // 3. List payout (admin: semua / filter, terapis: filter via user_id)
        $where = "1=1";
        $params = [];

        if (!empty($_GET['user_id'])) {
            $stmtT = $conn->prepare("SELECT id FROM therapists WHERE user_id = ? AND deleted_at IS NULL LIMIT 1");
            $stmtT->execute([(int)$_GET['user_id']]);
            $tid = $stmtT->fetchColumn();
            if (!$tid) {
                http_response_code(404);
                echo json_encode(["status" => 404, "message" => "Profil terapis tidak ditemukan."]);
                exit();
            }
            $where .= " AND cp.id_therapist = :tid";
            $params[':tid'] = (int)$tid;
        } elseif (!empty($_GET['id_therapist'])) {
            $where .= " AND cp.id_therapist = :tid";
            $params[':tid'] = (int)$_GET['id_therapist'];
        }

        if (!empty($_GET['status']) && in_array($_GET['status'], ['Menunggu Konfirmasi', 'Diterima', 'Ditolak'], true)) {
            $where .= " AND cp.status = :status";
            $params[':status'] = $_GET['status'];
        }

        $stmt = $conn->prepare("
            SELECT cp.*, t.nama_terapis, t.no_whatsapp, COALESCE(u.username, 'Admin') AS created_by_name
            FROM commission_payouts cp
            JOIN therapists t ON cp.id_therapist = t.id
            LEFT JOIN users u ON cp.created_by = u.id
            WHERE $where
            ORDER BY cp.created_at DESC
        ");
        $stmt->execute($params);
        $payouts = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $stmtItems = $conn->prepare("
            SELECT cpi.id_appointment, cpi.nominal_komisi_snapshot,
                   a.nama_pasien, a.waktu_reservasi, a.total_harga_kunjungan
            FROM commission_payout_items cpi
            JOIN appointments a ON cpi.id_appointment = a.id
            WHERE cpi.id_payout = ?
            ORDER BY a.waktu_reservasi ASC
        ");

        foreach ($payouts as &$p) {
            $p['id'] = (int)$p['id'];
            $p['id_therapist'] = (int)$p['id_therapist'];
            $p['total_komisi'] = (float)$p['total_komisi'];
            $stmtItems->execute([$p['id']]);
            $p['items'] = $stmtItems->fetchAll(PDO::FETCH_ASSOC);
            foreach ($p['items'] as &$it) {
                $it['id_appointment'] = (int)$it['id_appointment'];
                $it['nominal_komisi_snapshot'] = (float)$it['nominal_komisi_snapshot'];
                $it['total_harga_kunjungan'] = (float)$it['total_harga_kunjungan'];
            }
        }

        echo json_encode(["status" => 200, "message" => "Sukses", "data" => $payouts]);
        exit();
    }

    if ($method === 'POST') {
        // Konfirmasi Terima oleh Terapis
        if ($action === 'confirm' || $action === 'reject') {
            $input = json_decode(file_get_contents("php://input"), true) ?: [];
            $payoutId = (int)($input['id'] ?? 0);
            $userId = (int)($input['user_id'] ?? 0);

            if ($payoutId <= 0 || $userId <= 0) {
                http_response_code(400);
                echo json_encode(["status" => 400, "message" => "Parameter id dan user_id wajib diisi."]);
                exit();
            }

            $stmtT = $conn->prepare("SELECT id, nama_terapis FROM therapists WHERE user_id = ? AND deleted_at IS NULL LIMIT 1");
            $stmtT->execute([$userId]);
            $therapist = $stmtT->fetch(PDO::FETCH_ASSOC);
            if (!$therapist) {
                http_response_code(404);
                echo json_encode(["status" => 404, "message" => "Profil terapis tidak ditemukan."]);
                exit();
            }

            $stmtP = $conn->prepare("SELECT * FROM commission_payouts WHERE id = ? AND id_therapist = ? LIMIT 1");
            $stmtP->execute([$payoutId, $therapist['id']]);
            $payout = $stmtP->fetch(PDO::FETCH_ASSOC);
            if (!$payout) {
                http_response_code(404);
                echo json_encode(["status" => 404, "message" => "Data pencairan komisi tidak ditemukan."]);
                exit();
            }
            if ($payout['status'] !== 'Menunggu Konfirmasi') {
                http_response_code(400);
                echo json_encode(["status" => 400, "message" => "Pencairan ini tidak berada dalam status Menunggu Konfirmasi."]);
                exit();
            }

            if ($action === 'confirm') {
                $stmtUp = $conn->prepare("
                    UPDATE commission_payouts
                    SET status = 'Diterima', alasan_penolakan = NULL, waktu_konfirmasi = NOW()
                    WHERE id = ?
                ");
                $stmtUp->execute([$payoutId]);

                $stmtLog = $conn->prepare("INSERT INTO audit_logs (user_id, aksi, nama_tabel, record_id, data_lama, data_baru) VALUES (?, 'update', 'commission_payouts', ?, ?, ?)");
                $stmtLog->execute([
                    $userId,
                    $payoutId,
                    json_encode(["status" => $payout['status'], "total_komisi" => (float)$payout['total_komisi']]),
                    json_encode(["status" => "Diterima", "nama_terapis" => $therapist['nama_terapis'], "total_komisi" => (float)$payout['total_komisi']])
                ]);

                echo json_encode(["status" => 200, "message" => "Penerimaan komisi berhasil dikonfirmasi."]);
                exit();
            } else {
                $alasan = trim($input['alasan_penolakan'] ?? '');
                if ($alasan === '') {
                    http_response_code(400);
                    echo json_encode(["status" => 400, "message" => "Alasan penolakan / kendala wajib diisi."]);
                    exit();
                }

                $stmtUp = $conn->prepare("
                    UPDATE commission_payouts
                    SET status = 'Ditolak', alasan_penolakan = ?, waktu_konfirmasi = NOW()
                    WHERE id = ?
                ");
                $stmtUp->execute([$alasan, $payoutId]);

                $stmtLog = $conn->prepare("INSERT INTO audit_logs (user_id, aksi, nama_tabel, record_id, data_lama, data_baru) VALUES (?, 'update', 'commission_payouts', ?, ?, ?)");
                $stmtLog->execute([
                    $userId,
                    $payoutId,
                    json_encode(["status" => $payout['status'], "total_komisi" => (float)$payout['total_komisi']]),
                    json_encode(["status" => "Ditolak", "alasan_penolakan" => $alasan, "nama_terapis" => $therapist['nama_terapis']])
                ]);

                echo json_encode(["status" => 200, "message" => "Laporan penolakan / kendala komisi berhasil dikirim ke admin."]);
                exit();
            }
        }

        // Kirim ulang pencairan yang Ditolak (multipart)
        if ($action === 'resubmit') {
            $payoutId = (int)($_POST['id'] ?? 0);
            $tanggalTransfer = trim($_POST['tanggal_transfer'] ?? '');
            $catatanAdmin = trim($_POST['catatan_admin'] ?? '');
            $actorId = isset($_POST['actor_id']) && $_POST['actor_id'] !== '' ? (int)$_POST['actor_id'] : 1;

            if ($payoutId <= 0 || $tanggalTransfer === '') {
                http_response_code(400);
                echo json_encode(["status" => 400, "message" => "ID pencairan dan tanggal transfer wajib diisi."]);
                exit();
            }

            $stmtOld = $conn->prepare("SELECT * FROM commission_payouts WHERE id = ? LIMIT 1");
            $stmtOld->execute([$payoutId]);
            $old = $stmtOld->fetch(PDO::FETCH_ASSOC);
            if (!$old) {
                http_response_code(404);
                echo json_encode(["status" => 404, "message" => "Data pencairan tidak ditemukan."]);
                exit();
            }
            if ($old['status'] !== 'Ditolak') {
                http_response_code(400);
                echo json_encode(["status" => 400, "message" => "Hanya pencairan berstatus Ditolak yang dapat dikirim ulang."]);
                exit();
            }

            $buktiName = $old['bukti_transfer_url'];
            if (isset($_FILES['bukti_transfer']) && $_FILES['bukti_transfer']['error'] === UPLOAD_ERR_OK) {
                $ext = strtolower(pathinfo($_FILES['bukti_transfer']['name'], PATHINFO_EXTENSION));
                if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true)) {
                    http_response_code(400);
                    echo json_encode(["status" => 400, "message" => "Format bukti transfer harus JPG, JPEG, PNG, atau WEBP."]);
                    exit();
                }
                if ($_FILES['bukti_transfer']['size'] > 5242880) {
                    http_response_code(400);
                    echo json_encode(["status" => 400, "message" => "Ukuran bukti transfer maksimal 5MB."]);
                    exit();
                }
                $uploadDir = '../uploads/commissions/';
                if (!is_dir($uploadDir)) mkdir($uploadDir, 0777, true);
                $buktiName = 'comm_' . $payoutId . '_' . time() . '.' . $ext;
                if (!move_uploaded_file($_FILES['bukti_transfer']['tmp_name'], $uploadDir . $buktiName)) {
                    http_response_code(500);
                    echo json_encode(["status" => 500, "message" => "Gagal mengunggah bukti transfer."]);
                    exit();
                }
            }

            $stmtUp = $conn->prepare("
                UPDATE commission_payouts
                SET bukti_transfer_url = ?, tanggal_transfer = ?, catatan_admin = ?,
                    status = 'Menunggu Konfirmasi', alasan_penolakan = NULL, waktu_konfirmasi = NULL
                WHERE id = ?
            ");
            $stmtUp->execute([$buktiName, $tanggalTransfer, $catatanAdmin, $payoutId]);

            $stmtLog = $conn->prepare("INSERT INTO audit_logs (user_id, aksi, nama_tabel, record_id, data_lama, data_baru) VALUES (?, 'update', 'commission_payouts', ?, ?, ?)");
            $stmtLog->execute([
                $actorId,
                $payoutId,
                json_encode(["status" => $old['status'], "bukti_transfer_url" => $old['bukti_transfer_url']]),
                json_encode(["status" => "Menunggu Konfirmasi", "tanggal_transfer" => $tanggalTransfer, "bukti_transfer_url" => $buktiName])
            ]);

            echo json_encode(["status" => 200, "message" => "Bukti transfer berhasil diperbarui dan dikirim ulang untuk konfirmasi terapis."]);
            exit();
        }

        // Buat pencairan komisi baru (multipart)
        $idTherapist = (int)($_POST['id_therapist'] ?? 0);
        $rawIds = $_POST['appointment_ids'] ?? '[]';
        $appointmentIds = is_array($rawIds) ? $rawIds : (json_decode($rawIds, true) ?: explode(',', $rawIds));
        $appointmentIds = array_values(array_unique(array_filter(array_map('intval', $appointmentIds))));
        $tanggalTransfer = trim($_POST['tanggal_transfer'] ?? date('Y-m-d'));
        $catatanAdmin = trim($_POST['catatan_admin'] ?? '');
        $actorId = isset($_POST['actor_id']) && $_POST['actor_id'] !== '' ? (int)$_POST['actor_id'] : 1;

        if ($idTherapist <= 0 || empty($appointmentIds)) {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => "Pilih terapis dan minimal 1 transaksi komisi."]);
            exit();
        }

        if (!isset($_FILES['bukti_transfer']) || $_FILES['bukti_transfer']['error'] !== UPLOAD_ERR_OK) {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => "Bukti transfer komisi wajib diunggah."]);
            exit();
        }

        $ext = strtolower(pathinfo($_FILES['bukti_transfer']['name'], PATHINFO_EXTENSION));
        if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true)) {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => "Format bukti transfer harus JPG, JPEG, PNG, atau WEBP."]);
            exit();
        }
        if ($_FILES['bukti_transfer']['size'] > 5242880) {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => "Ukuran bukti transfer maksimal 5MB."]);
            exit();
        }

        $stmtT = $conn->prepare("SELECT * FROM therapists WHERE id = ? AND deleted_at IS NULL LIMIT 1");
        $stmtT->execute([$idTherapist]);
        $therapist = $stmtT->fetch(PDO::FETCH_ASSOC);
        if (!$therapist) {
            http_response_code(404);
            echo json_encode(["status" => 404, "message" => "Data terapis tidak ditemukan."]);
            exit();
        }

        $ph = implode(',', array_fill(0, count($appointmentIds), '?'));
        $stmtChk = $conn->prepare("
            SELECT a.id, a.total_komisi_kunjungan
            FROM appointments a
            LEFT JOIN commission_payout_items cpi ON a.id = cpi.id_appointment
            WHERE a.id IN ($ph)
              AND a.id_therapist = ?
              AND a.deleted_at IS NULL
              AND a.status_jadwal = 'Selesai'
              AND a.status_pembayaran = 'Verified'
              AND cpi.id IS NULL
        ");
        $stmtChk->execute(array_merge($appointmentIds, [$idTherapist]));
        $eligibleRows = $stmtChk->fetchAll(PDO::FETCH_ASSOC);

        if (count($eligibleRows) !== count($appointmentIds)) {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => "Sebagian transaksi tidak valid, belum Selesai/Verified, atau sudah pernah dicairkan."]);
            exit();
        }

        $totalKomisi = 0.0;
        foreach ($eligibleRows as $er) {
            $totalKomisi += (float)$er['total_komisi_kunjungan'];
        }

        $uploadDir = '../uploads/commissions/';
        if (!is_dir($uploadDir)) mkdir($uploadDir, 0777, true);
        $buktiName = 'comm_' . $idTherapist . '_' . time() . '.' . $ext;
        if (!move_uploaded_file($_FILES['bukti_transfer']['tmp_name'], $uploadDir . $buktiName)) {
            http_response_code(500);
            echo json_encode(["status" => 500, "message" => "Gagal menyimpan file bukti transfer."]);
            exit();
        }

        $conn->beginTransaction();
        $stmtIns = $conn->prepare("
            INSERT INTO commission_payouts (
                id_therapist, total_komisi, nama_bank_snapshot, nomor_rekening_snapshot,
                nama_pemilik_snapshot, bukti_transfer_url, tanggal_transfer, catatan_admin,
                status, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu Konfirmasi', ?)
        ");
        $stmtIns->execute([
            $idTherapist,
            $totalKomisi,
            $therapist['nama_bank'] ?: null,
            $therapist['nomor_rekening'] ?: null,
            $therapist['nama_pemilik_rekening'] ?: null,
            $buktiName,
            $tanggalTransfer,
            $catatanAdmin,
            $actorId
        ]);
        $payoutId = (int)$conn->lastInsertId();

        $stmtItemIns = $conn->prepare("
            INSERT INTO commission_payout_items (id_payout, id_appointment, nominal_komisi_snapshot)
            VALUES (?, ?, ?)
        ");
        foreach ($eligibleRows as $er) {
            $stmtItemIns->execute([$payoutId, (int)$er['id'], (float)$er['total_komisi_kunjungan']]);
        }

        $stmtLog = $conn->prepare("INSERT INTO audit_logs (user_id, aksi, nama_tabel, record_id, data_lama, data_baru) VALUES (?, 'create', 'commission_payouts', ?, NULL, ?)");
        $stmtLog->execute([
            $actorId,
            $payoutId,
            json_encode([
                "nama_terapis" => $therapist['nama_terapis'],
                "total_komisi" => $totalKomisi,
                "jumlah_transaksi" => count($eligibleRows),
                "bank" => $therapist['nama_bank'],
                "nomor_rekening" => maskRekPayout($therapist['nomor_rekening']),
                "tanggal_transfer" => $tanggalTransfer,
                "status" => "Menunggu Konfirmasi"
            ])
        ]);
        $conn->commit();

        // Kirim notifikasi WA komisi ke terapis (non-blocking)
        $msgKom = "💸 *PENCAIRAN KOMISI DIKIRIM*\n"
            . "No. Pencairan: *#KOM-{$payoutId}*\n"
            . "Total Komisi: *Rp " . number_format($totalKomisi, 0, ',', '.') . "* (" . count($eligibleRows) . " transaksi)\n"
            . "Tujuan: " . ($therapist['nama_bank'] ?: '-') . " • " . ($therapist['nomor_rekening'] ?: '-') . "\n"
            . "Tanggal Transfer: {$tanggalTransfer}\n"
            . "Silakan cek bukti transfer dan lakukan konfirmasi terima di menu *Komisi* aplikasi.";
        $waRes = sendWhatsAppMessage($conn, 'commission_payout_sent', $therapist['no_whatsapp'] ?? '', $msgKom);

        echo json_encode([
            "status" => 201,
            "message" => "Pencairan komisi berhasil dibuat dan menunggu konfirmasi terapis.",
            "data" => ["id" => $payoutId, "total_komisi" => $totalKomisi, "wa_link" => $waRes['wa_link']]
        ]);
        exit();
    }

    http_response_code(405);
    echo json_encode(["status" => 405, "message" => "Method Not Allowed"]);
} catch (Exception $e) {
    if ($conn->inTransaction()) $conn->rollBack();
    http_response_code(500);
    echo json_encode(["status" => 500, "message" => "Error: " . $e->getMessage()]);
}
?>
