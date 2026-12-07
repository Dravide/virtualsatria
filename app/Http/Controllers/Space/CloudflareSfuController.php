<?php

namespace App\Http\Controllers\Space;

use App\Http\Controllers\Controller;
use App\Services\CloudflareRealtimeService;
use Illuminate\Http\Client\RequestException;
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

        try {
            return response()->json($this->realtime->createSession($payload));
        } catch (RequestException $e) {
            return response()->json([
                'message' => $e->response?->json('errorDescription') ?? $e->getMessage(),
                'cloudflare' => $e->response?->json(),
            ], $e->response?->status() ?? 502);
        }
    }

    public function addTracks(Request $request, string $sessionId): JsonResponse
    {
        $payload = $request->validate([
            'sessionDescription' => ['nullable', 'array'],
            'tracks' => ['required', 'array'],
        ]);

        try {
            return response()->json($this->realtime->addTracks($sessionId, $payload));
        } catch (RequestException $e) {
            return response()->json([
                'message' => $e->response?->json('errorDescription') ?? $e->getMessage(),
                'cloudflare' => $e->response?->json(),
            ], $e->response?->status() ?? 502);
        }
    }

    public function renegotiate(Request $request, string $sessionId): JsonResponse
    {
        $payload = $request->validate([
            'sessionDescription' => ['required', 'array'],
        ]);

        try {
            return response()->json($this->realtime->renegotiate($sessionId, $payload));
        } catch (RequestException $e) {
            return response()->json([
                'message' => $e->response?->json('errorDescription') ?? $e->getMessage(),
                'cloudflare' => $e->response?->json(),
            ], $e->response?->status() ?? 502);
        }
    }

    public function closeTracks(Request $request, string $sessionId): JsonResponse
    {
        $payload = $request->validate([
            'tracks' => ['required', 'array'],
            'sessionDescription' => ['nullable', 'array'],
            'force' => ['nullable', 'boolean'],
        ]);

        try {
            return response()->json($this->realtime->closeTracks($sessionId, $payload));
        } catch (RequestException $e) {
            return response()->json([
                'message' => $e->response?->json('errorDescription') ?? $e->getMessage(),
                'cloudflare' => $e->response?->json(),
            ], $e->response?->status() ?? 502);
        }
    }
}
