<?php

declare(strict_types=1);

namespace Dg\Games\Search;

use RuntimeException;

/** Intern signaal van `AlphaBeta`: de tijd is op, stop met deze diepte. */
final class SearchTimeout extends RuntimeException
{
}
