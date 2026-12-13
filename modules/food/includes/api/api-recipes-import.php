<?php
require dirname(__DIR__, 4) . '/includes/auth.php';
require dirname(__DIR__, 4) . '/includes/db.php';
require_login();

header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit;
}

$input = trim($_POST['import_data'] ?? '');
if (empty($input)) {
    echo json_encode(['success' => false, 'error' => 'Aucune donnée fournie.']);
    exit;
}

// 1. TENTATIVE : Extraction JSON-LD si c'est une URL
if (filter_var($input, FILTER_VALIDATE_URL)) {
    $html = @file_get_contents($input);
    if ($html) {
        preg_match_all('/<script type="application\/ld\+json">(.*?)<\/script>/is', $html, $matches);
        foreach ($matches[1] as $match) {
            $jsonld = json_decode($match, true);
            // Parfois le JSON-LD est un tableau d'objets, parfois un objet direct
            if (isset($jsonld['@graph'])) $jsonld = $jsonld['@graph'];
            if (!is_array($jsonld)) $jsonld = [$jsonld];

            foreach ($jsonld as $item) {
                if (isset($item['@type']) && (is_array($item['@type']) ? in_array('Recipe', $item['@type']) : $item['@type'] === 'Recipe')) {
                    // On a trouvé une recette standardisée ! On la formate pour notre frontend.
                    $recipe = [
                        'title' => $item['name'] ?? '',
                        'image_url' => is_array($item['image']) ? ($item['image'][0] ?? '') : ($item['image'] ?? ''),
                        'prep_time' => parseISO8601Duration($item['prepTime'] ?? ''),
                        'cook_time' => parseISO8601Duration($item['cookTime'] ?? ''),
                        'base_servings' => (int)preg_replace('/\D/', '', $item['recipeYield'] ?? '4') ?: 4,
                        'ingredients' => [],
                        'steps' => []
                    ];

                    if (!empty($item['recipeIngredient'])) {
                        foreach ($item['recipeIngredient'] as $ing) {
                            $recipe['ingredients'][] = ['qty' => '', 'unit' => '', 'name' => trim($ing)];
                        }
                    }

                    if (!empty($item['recipeInstructions'])) {
                        foreach ($item['recipeInstructions'] as $step) {
                            $text = is_array($step) ? ($step['text'] ?? '') : $step;
                            if ($text) $recipe['steps'][] = ['title' => '', 'instruction' => strip_tags(trim($text))];
                        }
                    }

                    echo json_encode(['success' => true, 'data' => $recipe]);
                    exit;
                }
            }
        }
    }
    // Si l'URL n'avait pas de JSON-LD, on passe la requête à l'IA en tant que texte.
}

// 1bis. Lien Facebook (vidéo / reel partagé) : la recette est dans la description de la publication.
// Facebook sert cette description aux robots de partage (balises og:description, tronquée ; texte complet dans un attribut title).
// On ne lit que le texte public de la page, jamais la vidéo.
if (filter_var($input, FILTER_VALIDATE_URL) && preg_match('~^https://([a-z0-9-]+\.)*(facebook\.com|fb\.watch)/~i', $input)) {
    $ch = curl_init($input);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 5,
        CURLOPT_TIMEOUT => 20, CURLOPT_USERAGENT => 'facebookexternalhit/1.1', CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS]);
    $fbHtml = curl_exec($ch);
    curl_close($ch);
    $texte = '';
    if ($fbHtml) {
        $court = '';
        if (preg_match('/property="og:description" content="([^"]*)"/i', $fbHtml, $m)) $court = trim(html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5, 'UTF-8'));
        $texte = $court;
        $debut = mb_substr(rtrim($court, '. '), 0, 30);
        if ($debut !== '' && preg_match_all('/="([^"]{200,})"/', $fbHtml, $all)) {
            foreach ($all[1] as $v) {
                $v = trim(html_entity_decode($v, ENT_QUOTES | ENT_HTML5, 'UTF-8'));
                if (mb_strpos($v, $debut) === 0 && mb_strlen($v) > mb_strlen($texte)) $texte = $v;
            }
        }
    }
    if (mb_strlen($texte) < 40) {
        echo json_encode(['success' => false, 'error' => "Impossible de lire la description de ce lien Facebook (publication privée ou sans texte). Copie-colle le texte de la recette à la place."]);
        exit;
    }
    $input = mb_substr($texte, 0, 8000);
}

// 2. EXTRACTION LLM (Texte brut ou URL sans JSON-LD)
$stmt = $pdo->query("SELECT setting_key, setting_value FROM pf_settings WHERE module = 'ai'");
$aiSettings = $stmt->fetchAll(PDO::FETCH_KEY_PAIR);

$apiUrl = $aiSettings['ai_base_url'] ?? '';
$apiKey = $aiSettings['ai_api_key'] ?? '';
$model = $aiSettings['ai_model'] ?? 'gpt-4o-mini';

if (empty($apiUrl) || empty($apiKey)) {
    echo json_encode(['success' => false, 'error' => 'Veuillez configurer la clé API dans les paramètres pour utiliser l\'import textuel.']);
    exit;
}

$systemPrompt = 'Tu es un extracteur de recettes de cuisine. Analyse le texte fourni et extrais les informations dans CE FORMAT JSON EXACT ET RIEN D\'AUTRE. 
{
  "title": "Titre",
  "prep_time": 15, 
  "cook_time": 30, 
  "base_servings": 4, 
  "difficulty": 1, 
  "ingredients": [
    {"qty": 200, "unit": "g", "name": "Farine"}
  ],
  "steps": [
    {"title": "Optionnel", "instruction": "Faire chauffer..."}
  ],
  "chef_tip": "Astuce si présente"
}
Sépare bien les quantités, unités et noms pour les ingrédients. Si une quantité est introuvable, mets "". Si le texte contient une URL, ignore le formatage web et trouve le sens.';

// Détection du fournisseur selon l'URL
$isGemini = strpos($apiUrl, 'generativelanguage.googleapis.com') !== false;

if ($isGemini) {
    // --- FORMAT GOOGLE GEMINI ---
    $headers = [
        'Content-Type: application/json',
        'x-goog-api-key: ' . $apiKey
    ];
    $data = [
        "contents" => [
            [
                "role" => "user",
                "parts" => [
                    ["text" => $systemPrompt . "\n\nTexte à analyser :\n" . $input]
                ]
            ]
        ],
        "generationConfig" => [
            "responseMimeType" => "application/json"
        ]
    ];
} else {
    // --- FORMAT STANDARD (OpenAI, Groq, Ollama...) ---
    $headers = [
        'Content-Type: application/json',
        'Authorization: Bearer ' . $apiKey
    ];
    $data = [
        'model' => $model,
        'messages' => [
            ['role' => 'system', 'content' => $systemPrompt],
            ['role' => 'user', 'content' => "Extrais cette recette :\n\n" . $input]
        ],
        'temperature' => 0.1 // Température basse pour forcer la structure
    ];

    // On active le mode JSON strict uniquement pour OpenAI pour éviter les erreurs 400 sur Groq/Ollama
    if (strpos($apiUrl, 'api.openai.com') !== false) {
        $data['response_format'] = ['type' => 'json_object'];
    }
}

// --- EXÉCUTION DE LA REQUÊTE AVEC RETRY (Exponential Backoff) ---
$maxRetries = 3;
$retryCount = 0;
$sleepTime = 2; // Temps d'attente initial en secondes
$response = false;
$httpCode = 0;

do {
    $ch = curl_init($apiUrl);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_POSTFIELDS => json_encode($data),
        CURLOPT_TIMEOUT => 20 // Sécurité
    ]);

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    // Si c'est un succès, on sort immédiatement
    if ($httpCode === 200) {
        break;
    }

    // Si le serveur est surchargé (503) ou qu'on dépasse le quota (429), on patiente
    if (in_array($httpCode, [429, 503, 502, 504])) {
        $retryCount++;
        if ($retryCount < $maxRetries) {
            sleep($sleepTime);
            $sleepTime *= 2; 
            continue;
        }
    }
    
    // Pour toute autre erreur (400, 401, 404), on sort et on échoue
    break;

} while ($retryCount < $maxRetries);

if ($httpCode !== 200 || !$response) {
    // Gestion ultra-robuste de l'erreur (anti-crash PHP)
    $errorDetail = 'Erreur inconnue';
    
    if (!$response) {
        $errorDetail = 'Erreur réseau/cURL : ' . curl_error($ch);
    } else {
        $apiError = json_decode($response, true);
        if (is_array($apiError) && isset($apiError['error']['message'])) {
            $errorDetail = $apiError['error']['message'];
        } elseif (is_array($apiError) && isset($apiError['error'])) {
            $errorDetail = json_encode($apiError['error']);
        } else {
            // Si l'API renvoie du HTML (ex: 502 Bad Gateway), on le nettoie
            $errorDetail = substr(strip_tags($response), 0, 200); 
        }
    }
    
    echo json_encode([
        'success' => false, 
        'error' => "Erreur IA (HTTP $httpCode) : " . $errorDetail
    ]);
    exit;
}

$decoded = json_decode($response, true);

// L'emplacement de la réponse diffère entre Gemini et OpenAI/Groq
if ($isGemini) {
    $aiContent = $decoded['candidates'][0]['content']['parts'][0]['text'] ?? '{}';
} else {
    $aiContent = $decoded['choices'][0]['message']['content'] ?? '{}';
}

// Nettoyage éventuel si l'IA encapsule dans des balises Markdown (ex: ```json ... ```)
$aiContent = str_replace(['```json', '```'], '', $aiContent);
$recipeJson = json_decode(trim($aiContent), true);

if (!$recipeJson) {
    echo json_encode(['success' => false, 'error' => 'Le modèle IA n\'a pas renvoyé un JSON valide.']);
    exit;
}

echo json_encode(['success' => true, 'data' => $recipeJson]);

// Helper for ISO8601 durations (PT30M -> 30)
function parseISO8601Duration($iso) {
    preg_match('/PT(?:(\d+)H)?(?:(\d+)M)?/', $iso, $matches);
    $h = isset($matches[1]) ? (int)$matches[1] : 0;
    $m = isset($matches[2]) ? (int)$matches[2] : 0;
    return ($h * 60) + $m;
}