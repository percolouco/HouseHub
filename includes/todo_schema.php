<?php
// Todo : sous-tâches (parent_id) et rappel activable (remind). Ajout automatique des colonnes pour les bases existantes.
function todoEnsureSchema(PDO $pdo): void {
    $has = function (string $col) use ($pdo): bool {
        $s = $pdo->prepare("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pf_todos' AND COLUMN_NAME = ?"); $s->execute([$col]); return (int)$s->fetchColumn() > 0;
    };
    if (!$has('remind')) {
        $pdo->exec("ALTER TABLE pf_todos ADD COLUMN remind TINYINT(1) NOT NULL DEFAULT 1");
        // Tâches existantes : le rappel n'était actif que si une heure était renseignée
        $pdo->exec("UPDATE pf_todos SET remind = 0 WHERE due_time IS NULL");
    }
    if (!$has('parent_id')) {
        $pdo->exec("ALTER TABLE pf_todos ADD COLUMN parent_id INT DEFAULT NULL, ADD KEY k_todo_parent (parent_id)");
        $pdo->exec("ALTER TABLE pf_todos ADD CONSTRAINT fk_todo_parent FOREIGN KEY (parent_id) REFERENCES pf_todos(id) ON DELETE CASCADE");
    }
}
