<?php
// Letak file: backend/api/update_settings.php

header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization");

if ($_SERVER['REQUEST_METHOD'] == 'OPTIONS') { http_response_code(200); exit(); }
ini_set('display_errors', 0);

require_once '../config/koneksi.php';

function maskNik($nik) {
    if (!$nik || strlen($nik) < 8) return $nik;
    return substr($nik, 0, 4) . str_repeat('*', strlen($nik) - 8) . substr($nik, -4);
}

function maskRekening($norek) {
    if (!$norek || strlen($norek) < 6) return $norek;
    return substr($norek, 0, 3) . str_repeat('*', max(0, strlen($norek) - 6)) . substr($norek, -3);
}

function validateTherapistProfile($profile) {
    if (!preg_match('/^\d{16}$/', $profile['nik'])) {
        return "NIK harus terdiri dari 16 digit angka.";
    }
    if ($profile['tempat_lahir'] === '') return "Tempat lahir wajib diisi.";
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $profile['tanggal_lahir'])) {
        return "Tanggal lahir tidak valid.";
    }
    if (!in_array($profile['jenis_kelamin'], ['Laki-laki', 'Perempuan'], true)) {
        return "Jenis kelamin tidak valid.";
    }
    foreach (['alamat', 'kelurahan', 'kecamatan', 'kota_kabupaten', 'provinsi'] as $field) {
        if ($profile[$field] === '') return "Data alamat KTP belum lengkap.";
    }
    $hasAnyBank = $profile['nama_bank'] !== '' || $profile['nomor_rekening'] !== '' || $profile['nama_pemilik_rekening'] !== '';
    if ($hasAnyBank) {
        if ($profile['nama_bank'] === '') return "Nama bank wajib diisi jika mengisi data rekening.";
        if (!preg_match('/^\d{6,25}$/', $profile['nomor_rekening'])) {
            return "Nomor rekening harus terdiri dari 6-25 digit angka.";
        }
        if ($profile['nama_pemilik_rekening'] === '') return "Nama pemilik rekening wajib diisi.";
    }
    return null;
}

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        echo json_encode(["status" => 405, "message" => "Method Not Allowed"]);
        exit();
    }

    // Validasi input mandatory
    if (!isset($_POST['id']) || !isset($_POST['username'])) {
        echo json_encode(["status" => 400, "message" => "ID dan Username tidak boleh kosong."]);
        exit();
    }

    $id_target = (int)$_POST['id'];
    $username = trim($_POST['username']);
    $actor_id = isset($_POST['actor_id']) && $_POST['actor_id'] !== '' ? (int)$_POST['actor_id'] : null;

    if ($username === '' || strlen($username) < 3 || strlen($username) > 100) {
        http_response_code(400);
        echo json_encode(["status" => 400, "message" => "Username harus terdiri dari 3-100 karakter."]);
        exit();
    }

    if (!preg_match('/^[A-Za-z0-9._-]+$/', $username)) {
        http_response_code(400);
        echo json_encode(["status" => 400, "message" => "Username hanya boleh berisi huruf, angka, titik, underscore, atau strip (tanpa spasi)."]);
        exit();
    }

    $cek_username = $conn->prepare("SELECT id FROM users WHERE username = ? AND id != ?");
    $cek_username->execute([$username, $id_target]);

    if ($cek_username->fetch()) {
        http_response_code(409);
        echo json_encode([
            "status" => 409,
            "message" => "Username \"$username\" sudah digunakan. Silakan pilih username lain."
        ]);
        exit();
    }
    
    // 1. Ambil data lama untuk Audit Log (Dari tabel users dan therapists)
    $old_stmt = $conn->prepare("
        SELECT u.username, u.password, u.foto, u.role, t.id AS therapist_id, t.nama_terapis, t.no_whatsapp,
               t.nik, t.tempat_lahir, t.tanggal_lahir, t.jenis_kelamin, t.alamat,
               t.kelurahan, t.kecamatan, t.kota_kabupaten, t.provinsi, t.agama, t.status_perkawinan,
               t.nama_bank, t.nomor_rekening, t.nama_pemilik_rekening
        FROM users u 
        LEFT JOIN therapists t ON u.id = t.user_id 
        WHERE u.id = ?
    ");
    $old_stmt->execute([$id_target]);
    $data_lama = $old_stmt->fetch(PDO::FETCH_ASSOC);

    if (!$data_lama) {
        echo json_encode(["status" => 404, "message" => "User tidak ditemukan."]);
        exit();
    }

    // ==========================================
    // BAGIAN 1: UPDATE TABEL USERS
    // ==========================================
    $query_updates_users = ["username = :username"];
    $params_users = [
        ':username' => $username,
        ':id' => $id_target
    ];
    
    $new_file_name = null;
    $data_baru_log_users = ["username" => $username];

    // Handle Password (Jika diubah)
    if (isset($_POST['password']) && trim($_POST['password']) !== "") {
        $password = trim($_POST['password']);

        if (strlen($password) < 8 || strlen($password) > 255) {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => "Password harus terdiri dari 8-255 karakter."]);
            exit();
        }

        if (!preg_match('/[A-Za-z]/', $password) || !preg_match('/[0-9]/', $password)) {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => "Password harus mengandung huruf dan angka."]);
            exit();
        }

        $query_updates_users[] = "password = :password";
        $params_users[':password'] = $password;
        $data_baru_log_users['password'] = "[PASSWORD_DIUBAH]"; 
    }

    if (isset($_POST['role']) && in_array($_POST['role'], ['admin', 'therapist'], true)) {
        $query_updates_users[] = "role = :role";
        $params_users[':role'] = $_POST['role'];
        $data_baru_log_users['role'] = $_POST['role'];
    }

    // Handle Upload Foto (Jika ada)
    if (isset($_FILES['foto']) && $_FILES['foto']['error'] === UPLOAD_ERR_OK) {
        $file_tmp = $_FILES['foto']['tmp_name'];
        $file_name = $_FILES['foto']['name'];
        $file_size = $_FILES['foto']['size'];
        $file_ext = strtolower(pathinfo($file_name, PATHINFO_EXTENSION));
        
        $allowed_ext = ['jpg', 'jpeg', 'png'];
        
        if (in_array($file_ext, $allowed_ext) && $file_size <= 2097152) { // Maks 2MB
            $new_file_name = "user_" . $id_target . "_" . time() . "." . $file_ext;
            $upload_path = "../uploads/" . $new_file_name;
            
            // Pastikan folder uploads ada
            if (!is_dir("../uploads")) {
                mkdir("../uploads", 0777, true);
            }

            if (move_uploaded_file($file_tmp, $upload_path)) {
                $query_updates_users[] = "foto = :foto";
                $params_users[':foto'] = $new_file_name;
                $data_baru_log_users['foto'] = $new_file_name;
            } else {
                echo json_encode(["status" => 500, "message" => "Gagal menyimpan foto ke server."]);
                exit();
            }
        } else {
            echo json_encode(["status" => 400, "message" => "Format foto tidak valid atau ukuran melebihi 2MB."]);
            exit();
        }
    }

    // Eksekusi Update ke tabel users
    $set_query_users = implode(", ", $query_updates_users);
    $stmt_users = $conn->prepare("UPDATE users SET $set_query_users WHERE id = :id");
    $stmt_users->execute($params_users);

    // Menyiapkan statement Audit Log
    $log_stmt = $conn->prepare("
        INSERT INTO audit_logs (user_id, aksi, nama_tabel, record_id, data_lama, data_baru) 
        VALUES (?, 'update', ?, ?, ?, ?)
    ");

    // Eksekusi Log untuk Users
    $data_lama_users_log = [
        "username" => $data_lama['username'],
        "role" => $data_lama['role'],
        "foto" => $data_lama['foto'],
        "password" => "[HIDDEN]"
    ];
    
    $log_stmt->execute([
        $actor_id, 'users', $id_target, json_encode($data_lama_users_log), json_encode($data_baru_log_users)
    ]);


    // ==========================================
    // BAGIAN 2: UPDATE TABEL THERAPISTS
    // ==========================================
    if (isset($_POST['nama_terapis']) && !empty($data_lama['therapist_id'])) {

        $nama_terapis = trim($_POST['nama_terapis']);
        $no_whatsapp = trim($_POST['no_whatsapp'] ?? '');
        $profile = [
            'nik' => trim($_POST['nik'] ?? ''),
            'tempat_lahir' => trim($_POST['tempat_lahir'] ?? ''),
            'tanggal_lahir' => trim($_POST['tanggal_lahir'] ?? ''),
            'jenis_kelamin' => trim($_POST['jenis_kelamin'] ?? ''),
            'alamat' => trim($_POST['alamat'] ?? ''),
            'kelurahan' => trim($_POST['kelurahan'] ?? ''),
            'kecamatan' => trim($_POST['kecamatan'] ?? ''),
            'kota_kabupaten' => trim($_POST['kota_kabupaten'] ?? ''),
            'provinsi' => trim($_POST['provinsi'] ?? ''),
            'agama' => trim($_POST['agama'] ?? ''),
            'status_perkawinan' => trim($_POST['status_perkawinan'] ?? ''),
            'nama_bank' => trim($_POST['nama_bank'] ?? ''),
            'nomor_rekening' => preg_replace('/\D/', '', trim($_POST['nomor_rekening'] ?? '')),
            'nama_pemilik_rekening' => trim($_POST['nama_pemilik_rekening'] ?? ''),
        ];

        if ($nama_terapis === '' || $no_whatsapp === '') {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => "Nama dan no WhatsApp wajib diisi."]);
            exit();
        }

        if ($error = validateTherapistProfile($profile)) {
            http_response_code(400);
            echo json_encode(["status" => 400, "message" => $error]);
            exit();
        }

        $cek_nik = $conn->prepare("SELECT id FROM therapists WHERE nik = ? AND id != ? LIMIT 1");
        $cek_nik->execute([$profile['nik'], $data_lama['therapist_id']]);
        if ($cek_nik->fetch()) {
            http_response_code(409);
            echo json_encode(["status" => 409, "message" => "NIK sudah terdaftar pada terapis lain."]);
            exit();
        }

        $stmt_therapists = $conn->prepare("
            UPDATE therapists SET
                nama_terapis = :nama, no_whatsapp = :wa, nik = :nik, tempat_lahir = :tempat,
                tanggal_lahir = :tgl, jenis_kelamin = :jk, alamat = :alamat, kelurahan = :kel,
                kecamatan = :kec, kota_kabupaten = :kota, provinsi = :prov, agama = :agama,
                status_perkawinan = :status, nama_bank = :bank, nomor_rekening = :norek,
                nama_pemilik_rekening = :pemilik
            WHERE user_id = :uid
        ");
        $stmt_therapists->execute([
            ':nama' => $nama_terapis,
            ':wa' => $no_whatsapp,
            ':nik' => $profile['nik'],
            ':tempat' => $profile['tempat_lahir'],
            ':tgl' => $profile['tanggal_lahir'],
            ':jk' => $profile['jenis_kelamin'],
            ':alamat' => $profile['alamat'],
            ':kel' => $profile['kelurahan'],
            ':kec' => $profile['kecamatan'],
            ':kota' => $profile['kota_kabupaten'],
            ':prov' => $profile['provinsi'],
            ':agama' => $profile['agama'],
            ':status' => $profile['status_perkawinan'],
            ':bank' => $profile['nama_bank'] !== '' ? $profile['nama_bank'] : null,
            ':norek' => $profile['nomor_rekening'] !== '' ? $profile['nomor_rekening'] : null,
            ':pemilik' => $profile['nama_pemilik_rekening'] !== '' ? $profile['nama_pemilik_rekening'] : null,
            ':uid' => $id_target
        ]);

        $data_lama_therapist_log = [
            "nama_terapis" => $data_lama['nama_terapis'],
            "no_whatsapp" => $data_lama['no_whatsapp'],
            "nik" => maskNik($data_lama['nik']),
            "tempat_lahir" => $data_lama['tempat_lahir'],
            "tanggal_lahir" => $data_lama['tanggal_lahir'],
            "jenis_kelamin" => $data_lama['jenis_kelamin'],
            "alamat" => $data_lama['alamat'],
            "kelurahan" => $data_lama['kelurahan'],
            "kecamatan" => $data_lama['kecamatan'],
            "kota_kabupaten" => $data_lama['kota_kabupaten'],
            "provinsi" => $data_lama['provinsi'],
            "agama" => $data_lama['agama'],
            "status_perkawinan" => $data_lama['status_perkawinan'],
            "nama_bank" => $data_lama['nama_bank'],
            "nomor_rekening" => maskRekening($data_lama['nomor_rekening']),
            "nama_pemilik_rekening" => $data_lama['nama_pemilik_rekening']
        ];

        $data_baru_therapist_log = array_merge($profile, [
            "nik" => maskNik($profile['nik']),
            "nomor_rekening" => maskRekening($profile['nomor_rekening']),
            "nama_terapis" => $nama_terapis,
            "no_whatsapp" => $no_whatsapp
        ]);

        $log_stmt->execute([
            $actor_id, 'therapists', $data_lama['therapist_id'], json_encode($data_lama_therapist_log), json_encode($data_baru_therapist_log)
        ]);
    }

    // ==========================================
    // RESPONSE SUKSES
    // ==========================================
    $response = [
        "status" => 200,
        "message" => "Pengaturan akun berhasil diperbarui."
    ];
    
    if ($new_file_name) {
        $response["data"]["foto"] = $new_file_name;
    }
    
    echo json_encode($response);
    exit();

} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        http_response_code(409);
        echo json_encode([
            "status" => 409,
            "message" => "Username \"$username\" sudah digunakan. Silakan pilih username lain."
        ]);
        exit();
    }

    http_response_code(500); 
    echo json_encode(["status" => 500, "message" => "Database Error: " . $e->getMessage()]);
    exit();
}
?>