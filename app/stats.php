<?php
/*
 * Little Lotus usage counter: anonymous daily totals, nothing else.
 *
 * The app and website send one word for something that happened (a quiz finished, a talk
 * opened, a game started); this adds 1 to that word's count for today. No cookies, no IDs,
 * no IP addresses or anything else about the person are stored. To stop one person
 * inflating the counts, a scrambled (hashed) form of the sender's address is kept in the
 * temporary folder for up to an hour, and at most RATE_MAX counts an hour are accepted from it.
 *
 * POST a=hit, e=<event>[, v=<1-80>]   -> {ok}
 * POST a=view, key=<stats password>   -> {since, days: {date: {event: count}}}
 * The stats password itself is not stored here, only its SHA-256 fingerprint.
 */

const VIEW_KEY_SHA256 = '135297f85dd707c504a6c3a5dd42dd8678773c14f979ca798201c5c964a91e1d';
const EVENTS = ['open_web', 'open_app', 'quiz', 'talk', 'print', 'room_online', 'room_local', 'game_cards', 'players', 'feedback'];
const RATE_MAX = 120;
const KEEP_DAYS = 800;

header('Access-Control-Allow-Origin: *');      // the Android app sends from its own files (origin "null")
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('X-Content-Type-Options: nosniff');
function out($d, $code = 200) { http_response_code($code); echo json_encode($d); exit; }
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') out(['ok' => true]);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(['error' => 'method'], 405);
$a = isset($_POST['a']) && is_string($_POST['a']) ? $_POST['a'] : '';

/** Where the totals live: beside the website folder, so redeploys don't wipe them; the temporary folder if that isn't writable. */
function store_dir() {
    foreach ([dirname(__DIR__, 2) . '/little-lotus-stats', rtrim(sys_get_temp_dir(), '/') . '/little-lotus-stats'] as $d) {
        if (is_dir($d) || @mkdir($d, 0700, true)) { if (is_writable($d)) return $d; }
    }
    out(['error' => 'storage'], 500);
}
$file = store_dir() . '/totals.json';

if ($a === 'view') {
    $key = isset($_POST['key']) && is_string($_POST['key']) ? $_POST['key'] : '';
    if (!hash_equals(VIEW_KEY_SHA256, hash('sha256', $key))) { usleep(400000); out(['error' => 'key'], 403); }
    $data = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
    out(is_array($data) ? $data : ['since' => null, 'days' => new stdClass()]);
}
if ($a !== 'hit') out(['error' => 'action'], 400);
$e = isset($_POST['e']) && is_string($_POST['e']) ? $_POST['e'] : '';
if (!in_array($e, EVENTS, true)) out(['error' => 'event'], 400);
$v = isset($_POST['v']) && is_string($_POST['v']) && ctype_digit($_POST['v']) ? max(1, min(80, (int) $_POST['v'])) : 1;

// Rate limit by a scrambled form of the address (kept at most an hour, in the temporary folder).
$tmp = rtrim(sys_get_temp_dir(), '/') . '/little-lotus-stats-rate';
if (!is_dir($tmp)) @mkdir($tmp, 0700, true);
$slot = $tmp . '/' . hash('sha256', 'stats|' . date('YmdH') . '|' . (isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : ''));
$n = is_file($slot) ? (int) @file_get_contents($slot) : 0;
if ($n >= RATE_MAX) out(['ok' => true]);           // quietly ignore the excess
@file_put_contents($slot, (string) ($n + 1), LOCK_EX);
if (mt_rand(1, 50) === 1) foreach (glob($tmp . '/*') ?: [] as $f) { if (filemtime($f) < time() - 3600) @unlink($f); }

$fh = fopen($file, 'c+'); if (!$fh) out(['error' => 'storage'], 500);
flock($fh, LOCK_EX);
$data = json_decode((string) stream_get_contents($fh), true);
if (!is_array($data) || !isset($data['days']) || !is_array($data['days'])) $data = ['since' => date('Y-m-d'), 'days' => []];
$day = date('Y-m-d');
$data['days'][$day][$e] = (isset($data['days'][$day][$e]) ? $data['days'][$day][$e] : 0) + ($e === 'players' ? $v : 1);
if (count($data['days']) > KEEP_DAYS) { ksort($data['days']); $data['days'] = array_slice($data['days'], -KEEP_DAYS, null, true); }
ftruncate($fh, 0); rewind($fh); fwrite($fh, json_encode($data)); fflush($fh); flock($fh, LOCK_UN); fclose($fh);
out(['ok' => true]);
