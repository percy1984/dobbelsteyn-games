<?php

declare(strict_types=1);

namespace Dg;

use PDO;
use PDOException;

/** Maakt PDO-verbindingen. Eén verbinding per request, snel weer sluiten. */
final class Database
{
    /**
     * Pauzes in milliseconden voor een nieuwe poging. Hostinger weigert bij een piek (veel spelers die
     * tegelijk pollen) heel even nieuwe verbindingen: "[2002] Operation not permitted".
     */
    private const RETRY_MS = [40, 80, 160, 320, 640];

    /** De database is niet bereikbaar; bij een fout wachtwoord heeft opnieuw proberen geen zin. */
    private const CONNECTION_REFUSED = 2002;

    /** @param array{host: string, port: int, name: string, user: string, password: string} $db */
    public static function connect(array $db, bool $allowMultipleStatements = false): PDO
    {
        $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $db['host'], $db['port'], $db['name']);

        return self::withRetry(static fn (): PDO => new PDO($dsn, $db['user'], $db['password'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            // Alleen het migratiescript mag meerdere statements per aanroep uitvoeren.
            PDO::MYSQL_ATTR_MULTI_STATEMENTS => $allowMultipleStatements,
        ]));
    }

    /**
     * @template T
     * @param callable(): T $connect
     * @param null|callable(int): void $pause wacht dit aantal milliseconden (tests geven een eigen versie mee)
     * @return T
     */
    public static function withRetry(callable $connect, ?callable $pause = null): mixed
    {
        // Met wat toeval, zodat verzoeken die samen geweigerd zijn niet ook samen terugkomen.
        $pause ??= static fn (int $ms) => usleep(random_int(intdiv($ms * 1000, 2), $ms * 1000));
        foreach (self::RETRY_MS as $ms) {
            try {
                return $connect();
            } catch (PDOException $e) {
                if ($e->getCode() !== self::CONNECTION_REFUSED) {
                    throw $e;
                }
                $pause($ms);
            }
        }

        return $connect();
    }
}
