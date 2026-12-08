<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SatriaBadge extends Model
{
    protected $fillable = [
        'slug',
        'title',
        'location_name',
        'x',
        'z',
        'question',
        'option_a',
        'option_b',
        'option_c',
        'option_d',
        'correct_option',
        'points',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'x' => 'float',
            'z' => 'float',
            'points' => 'integer',
        ];
    }

    public function claims(): HasMany
    {
        return $this->hasMany(BadgeClaim::class);
    }
}
