<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class LoginController extends Controller
{
    public function create(Request $request): Response|RedirectResponse
    {
        if ($user = $request->user()) {
            return redirect()->route($user->role->homeRoute());
        }

        return Inertia::render('Auth/Login');
    }

    public function store(Request $request): RedirectResponse
    {
        $credentials = $request->validate([
            'username' => ['required', 'string'],
            'password' => ['required', 'string'],
        ]);

        if (! Auth::attempt([
            'username' => strtolower(trim($credentials['username'])),
            'password' => $credentials['password'],
        ], $request->boolean('remember'))) {
            return back()->withErrors([
                'username' => 'Username atau password tidak sesuai.',
            ])->onlyInput('username');
        }

        if (! $request->user()->is_active) {
            $inactiveUsername = $request->user()->username;
            Auth::logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return back()
                ->with('inactive_username', $inactiveUsername)
                ->withErrors([
                    'username' => 'Belum tersedia untuk akun Anda.',
                ])
                ->onlyInput('username');
        }

        $request->session()->regenerate();

        return redirect()->route($request->user()->role->homeRoute());
    }

    public function requestActivation(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'username' => ['required', 'string', 'max:60'],
            'note' => ['nullable', 'string', 'max:200'],
        ]);

        $user = User::query()
            ->where('username', strtolower(trim($validated['username'])))
            ->first();

        if (! $user || $user->is_active) {
            return back()->withErrors([
                'username' => 'Pengajuan pengaktifan tidak valid atau akun sudah aktif.',
            ]);
        }

        $user->update([
            'activation_requested_at' => now(),
            'activation_note' => filled($validated['note'] ?? null) ? trim((string) $validated['note']) : null,
        ]);

        return back()->with('success', "Pengajuan pengaktifan untuk @{$user->username} berhasil dikirim ke Admin.");
    }

    public function destroy(Request $request): RedirectResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('login');
    }
}
