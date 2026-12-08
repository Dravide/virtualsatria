<?php

use App\Http\Controllers\Space\SpaceController;
use Illuminate\Support\Facades\Route;

Route::post('/space/pulse', [SpaceController::class, 'pulse'])->name('api.space.pulse');
