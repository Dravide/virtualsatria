<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PassusPhoto extends Model
{
    protected $fillable = [
        'title',
        'caption',
        'image_url',
    ];
}
