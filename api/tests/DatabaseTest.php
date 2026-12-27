<?php

declare(strict_types=1);

namespace Dg\Tests;

use Dg\Database;
use PDO;
use PDOException;
use PHPUnit\Framework\TestCase;

final class DatabaseTest extends TestCase
{
    public function testTriesAgainWhenTheConnectionIsRefused(): void
    {
        $attempts = 0;
        $pauses = [];
        $result = Database::withRetry(
            static function () use (&$attempts): string {
                if (++$attempts < 4) {
                    throw new PDOException('SQLSTATE[HY000] [2002] Operation not permitted', 2002);
                }

                return 'verbonden';
            },
            static function (int $ms) use (&$pauses): void {
                $pauses[] = $ms;
            },
        );

        $this->assertSame('verbonden', $result);
        $this->assertSame([40, 80, 160], $pauses);
    }

    public function testGivesUpAfterTheLastAttempt(): void
    {
        $attempts = 0;
        try {
            Database::withRetry(static function () use (&$attempts): void {
                $attempts++;
                throw new PDOException('weg', 2002);
            }, static function (): void {
            });
            $this->fail('Had moeten mislukken.');
        } catch (PDOException) {
            $this->assertSame(6, $attempts);
        }
    }

    /** Met een echte PDO, want de foutcode moet kloppen met wat MySQL geeft. */
    public function testRealErrorsCarryTheExpectedCodes(): void
    {
        try {
            new PDO('mysql:host=127.0.0.1;port=1;dbname=x', 'x', 'x');
            $this->fail('Had moeten mislukken.');
        } catch (PDOException $e) {
            $this->assertSame(2002, $e->getCode());
        }
    }

    public function testDoesNotRetryOtherErrors(): void
    {
        $attempts = 0;
        try {
            Database::withRetry(static function () use (&$attempts): void {
                $attempts++;
                throw new PDOException('Access denied', 1045);
            }, static function (): void {
            });
            $this->fail('Had moeten mislukken.');
        } catch (PDOException) {
            $this->assertSame(1, $attempts);
        }
    }
}
