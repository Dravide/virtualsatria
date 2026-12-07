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

        return $this->proxy(fn () => $this->realtime->createSession($payload));
    }

    public function addTracks(Request $request, string $sessionId): JsonResponse
    {
        $payload = $request->validate([
            'sessionDescription' => ['nullable', 'array'],
            'tracks' => ['required', 'array'],
        ]);

        return $this->proxy(fn () => $this->realtime->addTracks($sessionId, $payload));
    }

    public function renegotiate(Request $request, string $sessionId): JsonResponse
    {
        $payload = $request->validate([
            'sessionDescription' => ['required', 'array'],
        ]);

        return $this->proxy(fn () => $this->realtime->renegotiate($sessionId, $payload));
    }

    public function closeTracks(Request $request, string $sessionId): JsonResponse
    {
        $payload = $request->validate([
            'tracks' => ['required', 'array'],
            'sessionDescription' => ['nullable', 'array'],
            'force' => ['nullable', 'boolean'],
        ]);

        return $this->proxy(fn () => $this->realtime->closeTracks($sessionId, $payload));
    }

    /**
     * @param  callable(): array<string, mixed>  $callback
     */
    private function proxy(callable $callback): JsonResponse
    {
        try {
            return response()->json($callback());
        } catch (RequestException $e) {
            report($e);

            return response()->json([
                'message' => $e->response?->json('errorDescription') ?? $e->getMessage(),
                'cloudflare' => $e->response?->json(),
            ], $e->response?->status() ?? 502);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'message' => $e->getMessage(),
            ], 502);
        }
    }
}
