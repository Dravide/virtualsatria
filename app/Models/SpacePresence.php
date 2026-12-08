<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SpacePresence extends Model
{
    use HasFactory;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'user_id',
        'active_client_token',
        'room_slug',
        'x',
        'z',
        'rot_y',
        'seat_id',
        'mic_on',
        'mic_allowed',
        'hand_raised',
        'chat_message',
        'chat_expires_at',
        'emoji_reaction',
        'emoji_expires_at',
        'sfu_session_id',
        'sfu_track_name',
        'last_seen_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'x' => 'float',
            'z' => 'float',
            'rot_y' => 'float',
            'seat_id' => 'integer',
            'mic_on' => 'boolean',
            'mic_allowed' => 'boolean',
            'hand_raised' => 'boolean',
            'chat_expires_at' => 'datetime',
            'emoji_expires_at' => 'datetime',
            'last_seen_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
