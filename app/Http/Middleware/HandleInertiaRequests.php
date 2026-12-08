<?php

namespace App\Http\Middleware;

use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();

        return [
            ...parent::share($request),
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'username' => $user->username,
                    'gender' => $user->gender?->value ?? 'L',
                    'email' => $user->email,
                    'role' => $user->role->value,
                    'is_active' => $user->is_active,
                    'avatar_color' => $user->avatar_color,
                    'accessory' => $user->accessory ?? 'none',
                ] : null,
            ],
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
                'inactive_username' => fn () => $request->session()->get('inactive_username'),
            ],
        ];
    }
}
