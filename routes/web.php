<?php

use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\Space\CloudflareSfuController;
use App\Http\Controllers\Space\SpaceController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/', function (Request $request) {
    if ($user = $request->user()) {
        return redirect()->route($user->role->homeRoute());
    }

    return redirect()->route('login');
});

Route::middleware('guest')->group(function () {
    Route::get('/login', [LoginController::class, 'create'])->name('login');
    Route::post('/login', [LoginController::class, 'store'])->name('login.store');
    Route::post('/activation-request', [LoginController::class, 'requestActivation'])->name('activation.request');
});

Route::post('/logout', [LoginController::class, 'destroy'])
    ->middleware('auth')
    ->name('logout');

Route::middleware(['auth', 'role:admin'])
    ->prefix('admin')
    ->name('admin.')
    ->group(function () {
        Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');
        Route::post('/users', [DashboardController::class, 'storeUser'])->name('users.store');
        Route::post('/users/import', [DashboardController::class, 'importUsers'])->name('users.import');
        Route::get('/users/template', [DashboardController::class, 'downloadTemplate'])->name('users.template');
        Route::post('/users/{user}/toggle-active', [DashboardController::class, 'toggleUserActive'])->name('users.toggle-active');
        Route::post('/users/activate-all', [DashboardController::class, 'activateAllUsers'])->name('users.activate-all');
        Route::delete('/users/{user}', [DashboardController::class, 'destroyUser'])->name('users.destroy');
        Route::post('/rooms/{room}/toggle-lock', [DashboardController::class, 'toggleRoomLock'])->name('rooms.toggle-lock');
        Route::post('/rooms/bulk-lock', [DashboardController::class, 'bulkRoomLock'])->name('rooms.bulk-lock');
        Route::post('/trophies', [DashboardController::class, 'storeTrophy'])->name('trophies.store');
        Route::delete('/trophies/{trophy}', [DashboardController::class, 'destroyTrophy'])->name('trophies.destroy');
        Route::post('/passus-photos', [DashboardController::class, 'storePassusPhoto'])->name('passus-photos.store');
        Route::delete('/passus-photos/{passusPhoto}', [DashboardController::class, 'destroyPassusPhoto'])->name('passus-photos.destroy');
        Route::post('/mading', [DashboardController::class, 'storeMading'])->name('mading.store');
        Route::delete('/mading/{madingPost}', [DashboardController::class, 'destroyMading'])->name('mading.destroy');
        Route::post('/badges', [DashboardController::class, 'storeBadge'])->name('badges.store');
        Route::delete('/badges/{satriaBadge}', [DashboardController::class, 'destroyBadge'])->name('badges.destroy');
    });

Route::middleware(['auth', 'role:admin,guru,siswa'])->group(function () {
    Route::get('/space', [SpaceController::class, 'index'])->name('space.index');
    Route::post('/space/sync', [SpaceController::class, 'sync'])->name('space.sync');
    Route::post('/space/chat', [SpaceController::class, 'sendChat'])->name('space.chat');
    Route::post('/space/avatar', [SpaceController::class, 'updateAvatar'])->name('space.avatar');
    Route::post('/space/summon', [SpaceController::class, 'summon'])->name('space.summon');
    Route::post('/space/environment', [SpaceController::class, 'updateEnvironment'])->name('space.environment');
    Route::post('/space/wishes', [SpaceController::class, 'storeWish'])->name('space.wishes.store');
    Route::get('/space/curhats', [SpaceController::class, 'listCurhats'])->name('space.curhats.index');
    Route::post('/space/curhats', [SpaceController::class, 'storeCurhat'])->name('space.curhats.store');
    Route::post('/space/photo-session', [SpaceController::class, 'triggerPhotoSession'])->name('space.photo-session');
    Route::post('/space/badges/{satriaBadge}/claim', [SpaceController::class, 'claimBadge'])->name('space.badges.claim');
    Route::post('/space/games/basket', [SpaceController::class, 'submitBasketScore'])->name('space.games.basket');
    Route::post('/space/rooms/{room:slug}/whiteboard', [SpaceController::class, 'updateWhiteboard'])->name('space.rooms.whiteboard');
    Route::post('/space/rooms/{room:slug}/learning-mode', [SpaceController::class, 'updateLearningMode'])->name('space.rooms.learning-mode');
    Route::post('/space/rooms/{room:slug}/learning-upload', [SpaceController::class, 'uploadLearningFile'])->name('space.rooms.learning-upload');
    Route::post('/space/rooms/{room:slug}/learning-answer', [SpaceController::class, 'submitLearningAnswer'])->name('space.rooms.learning-answer');
    Route::post('/space/rooms/{room:slug}/toggle-door', [SpaceController::class, 'toggleDoor'])->name('space.rooms.toggle-door');
    Route::post('/space/students/{user}/toggle-mic', [SpaceController::class, 'toggleStudentMic'])->name('space.students.toggle-mic');

    Route::prefix('space/sfu')->name('space.sfu.')->group(function () {
        Route::post('/sessions', [CloudflareSfuController::class, 'createSession'])->name('sessions.create');
        Route::post('/sessions/{sessionId}/tracks', [CloudflareSfuController::class, 'addTracks'])->name('tracks.add');
        Route::put('/sessions/{sessionId}/renegotiate', [CloudflareSfuController::class, 'renegotiate'])->name('renegotiate');
        Route::put('/sessions/{sessionId}/tracks/close', [CloudflareSfuController::class, 'closeTracks'])->name('tracks.close');
    });
});
