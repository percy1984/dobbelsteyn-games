-- De spelcomputer die Commander speelt meldt zich hier: wanneer hij er voor het laatst was en met welke
-- decks er gespeeld kan worden. Er is er hooguit een (id 1). Zie docs/commander.md.
CREATE TABLE IF NOT EXISTS commander_engine (
    id         TINYINT UNSIGNED NOT NULL,
    seen_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    decks_hash CHAR(64) NOT NULL DEFAULT '',
    decks      MEDIUMTEXT NOT NULL,
    PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
