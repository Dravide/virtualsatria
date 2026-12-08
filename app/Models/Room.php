<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Room extends Model
{
    use HasFactory;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'slug',
        'name',
        'layout_type',
        'capacity',
        'door_locked',
        'is_active',
        'whiteboard_content',
        'learning_mode_active',
        'learning_mode_type',
        'learning_payload',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'capacity' => 'integer',
            'door_locked' => 'boolean',
            'is_active' => 'boolean',
            'learning_mode_active' => 'boolean',
            'learning_payload' => 'array',
        ];
    }
}
