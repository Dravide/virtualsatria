<?php

namespace App\Http\Controllers\Space;

use App\Http\Controllers\Controller;
use App\Services\CloudflareRealtimeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CloudflareSfuController extends Controller
{
    public function __construct(
        private readonly CloudflareRealtimeService $realtime,
    ) {}

    public function createSession(Request $request): JsonResponse
    {
        $payload = $request->validate([
            'sessionDescription' => ['nullable', 'array'],
        ]);

        return response()->json(
            $this->realtime->createSession($payload)
        );
    }

    public function addTracks(Request $request, string $sessionId): JsonResponse
    {
        $payload = $request->validate([
            'sessionDescription' => ['nullable', 'array'],
            'tracks' => ['required', 'array'],
        ]);

        return response()->json(
            $this->realtime->addTracks($sessionId, $payload)
        );
    }

    public function renegotiate(Request $request, string $sessionId): JsonResponse
    {
        $payload = $request->validate([
            'sessionDescription' => ['required', 'array'],
        ]);

        return response()->json(
            $this->realtime->renegotiate($sessionId, $payload)
        );
    }

    public function closeTracks(Request $request, string $sessionId): JsonResponse
    {
        $payload = $request->validate([
            'tracks' => ['required', 'array'],
            'sessionDescription' => ['nullable', 'array'],
            'force' => ['nullable', 'boolean'],
        ]);

        return response()->json(
            $this->realtime->closeTracks($sessionId, $payload)
        );
    }
}
