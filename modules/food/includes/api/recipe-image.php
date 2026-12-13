<?php
// Sert une photo de recette téléversée (stockée hors de la racine web, dans /uploads/food/). Connexion requise.
require dirname(__DIR__, 4) . '/includes/auth.php';
require_login();
$f = (string)($_GET['f'] ?? '');
if (!preg_match('/^[a-f0-9]{24}\.(jpg|png|webp)$/', $f, $m) || !is_file('/uploads/food/' . $f)) { http_response_code(404); exit; }
$types = ['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'];
header('Content-Type: ' . $types[$m[1]]);
header('Cache-Control: private, max-age=2592000, immutable');
header('X-Content-Type-Options: nosniff');
readfile('/uploads/food/' . $f);
