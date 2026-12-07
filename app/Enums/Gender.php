<?php

namespace App\Enums;

enum Gender: string
{
    case Male = 'L';
    case Female = 'P';

    public function label(): string
    {
        return match ($this) {
            self::Male => 'Laki-laki',
            self::Female => 'Perempuan',
        };
    }

    /**
     * Parse loose spreadsheet input such as "L", "Laki-laki", "P", "Perempuan", "F".
     */
    public static function fromInput(?string $value): self
    {
        $normalized = strtolower(trim((string) $value));

        return match (true) {
            in_array($normalized, ['p', 'perempuan', 'wanita', 'f', 'female', 'pr'], true) => self::Female,
            default => self::Male,
        };
    }
}
