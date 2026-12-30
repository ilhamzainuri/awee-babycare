<?php
// backend/config/whatsapp.php
// Modul notifikasi WhatsApp otomatis (API Gratis) dengan pola adapter + fallback wa.me.
// Default provider: Fonnte Free Tier (https://api.fonnte.com/send)
// Ubah WA_ENABLED menjadi true dan isi WA_API_TOKEN setelah mendaftar akun gratis Fonnte.

if (!defined('WA_ENABLED')) {
    define('WA_ENABLED', getenv('WA_ENABLED') === 'true' ? true : false);
}
if (!defined('WA_PROVIDER')) {
    // Pilihan: 'fonnte' | 'waha' | 'meta'
    define('WA_PROVIDER', getenv('WA_PROVIDER') ?: 'fonnte');
}
if (!defined('WA_API_URL')) {
    define('WA_API_URL', getenv('WA_API_URL') ?: 'https://api.fonnte.com/send');
}
if (!defined('WA_API_TOKEN')) {
    define('WA_API_TOKEN', getenv('WA_API_TOKEN') ?: '');
}
if (!defined('WA_ADMIN_PHONE')) {
    define('WA_ADMIN_PHONE', getenv('WA_ADMIN_PHONE') ?: '6285820664592');
}

function normalizeWaPhone($phone) {
    $digits = preg_replace('/\D/', '', (string)$phone);
    if ($digits === '') return '';
    if (strpos($digits, '0') === 0) {
        return '62' . substr($digits, 1);
    }
    if (strpos($digits, '8') === 0) {
        return '62' . $digits;
    }
    return $digits;
}

function buildWaMeLink($phone, $message) {
    $target = normalizeWaPhone($phone);
    if ($target === '') return null;
    return 'https://wa.me/' . $target . '?text=' . rawurlencode($message);
}

function logWhatsAppAttempt($conn, $eventType, $targetPhone, $message, $status, $responseRaw = null) {
    try {
        $stmt = $conn->prepare("
            INSERT INTO whatsapp_logs (event_type, target_phone, message, status, response_raw)
            VALUES (?, ?, ?, ?, ?)
        ");
        $stmt->execute([$eventType, $targetPhone, $message, $status, $responseRaw]);
    } catch (Exception $e) {
        // Non-blocking: jangan ganggu transaksi utama bila tabel log bermasalah
    }
}

function sendWhatsAppMessage($conn, $eventType, $phone, $message) {
    $target = normalizeWaPhone($phone);
    $waLink = buildWaMeLink($target, $message);

    if ($target === '') {
        logWhatsAppAttempt($conn, $eventType, '', $message, 'skipped', 'Nomor WhatsApp tujuan kosong');
        return ['status' => 'skipped', 'wa_link' => null];
    }

    if (!WA_ENABLED || (WA_PROVIDER !== 'waha' && WA_API_TOKEN === '')) {
        logWhatsAppAttempt(
            $conn,
            $eventType,
            $target,
            $message,
            'skipped',
            'WA_ENABLED=false atau WA_API_TOKEN belum diisi (gunakan fallback wa.me)'
        );
        return ['status' => 'skipped', 'wa_link' => $waLink];
    }

    if (!function_exists('curl_init')) {
        logWhatsAppAttempt($conn, $eventType, $target, $message, 'failed', 'Ekstensi PHP cURL tidak tersedia');
        return ['status' => 'failed', 'wa_link' => $waLink];
    }

    $ch = curl_init();
    $headers = [];
    $postFields = '';

    if (WA_PROVIDER === 'fonnte') {
        $headers = ['Authorization: ' . WA_API_TOKEN];
        $postFields = http_build_query([
            'target' => $target,
            'message' => $message,
            'countryCode' => '62',
        ]);
    } elseif (WA_PROVIDER === 'waha') {
        $headers = ['Content-Type: application/json'];
        if (WA_API_TOKEN !== '') {
            $headers[] = 'X-Api-Key: ' . WA_API_TOKEN;
        }
        $postFields = json_encode([
            'chatId' => $target . '@c.us',
            'text' => $message,
            'session' => 'default',
        ]);
    } elseif (WA_PROVIDER === 'meta') {
        $headers = [
            'Authorization: Bearer ' . WA_API_TOKEN,
            'Content-Type: application/json',
        ];
        $postFields = json_encode([
            'messaging_product' => 'whatsapp',
            'to' => $target,
            'type' => 'text',
            'text' => ['body' => $message],
        ]);
    }

    curl_setopt_array($ch, [
        CURLOPT_URL => WA_API_URL,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $postFields,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_TIMEOUT => 5,
        CURLOPT_CONNECTTIMEOUT => 3,
    ]);

    $response = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlErr = curl_error($ch);
    curl_close($ch);

    if ($curlErr || $httpCode < 200 || $httpCode >= 300) {
        logWhatsAppAttempt($conn, $eventType, $target, $message, 'failed', $curlErr ?: "HTTP $httpCode: $response");
        return ['status' => 'failed', 'wa_link' => $waLink];
    }

    logWhatsAppAttempt($conn, $eventType, $target, $message, 'sent', (string)$response);
    return ['status' => 'sent', 'wa_link' => $waLink];
}
?>
