<?php
// Le serveur PHP et MariaDB tournent en UTC : toute heure AFFICHÉE doit être convertie en heure de Paris
// (heure d'été / d'hiver gérée). hhParis() convertit une date/heure UTC de la base.
if (!function_exists('hhParis')) {
    function hhParis($datetime, string $format = 'd/m/Y H:i'): string
    {
        if (!$datetime) return '';
        try {
            $d = new DateTime((string)$datetime, new DateTimeZone('UTC'));
            $d->setTimezone(new DateTimeZone('Europe/Paris'));
            return $d->format($format);
        } catch (Throwable $e) {
            return (string)$datetime;
        }
    }
}
