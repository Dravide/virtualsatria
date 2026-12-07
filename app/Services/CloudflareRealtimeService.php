<?php

namespace App\Services;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;

class CloudflareRealtimeService
{
    public function isConfigured(): bool
    {
        return filled(config('services.cloudflare_realtime.app_id'))
            && filled(config('services.cloudflare_realtime.app_secret'));
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    public function createSession(array $payload = []): array
    {
        if (! $this->isConfigured()) {
            return [
                'simulated' => true,
                'sessionId' => 'cf-sfu-sim-'.substr(md5((string) microtime(true)), 0, 8),
            ];
        }

        $client = $this->client();

        $response = $payload === []
            ? $client->withBody('{}', 'application/json')->post('/sessions/new')
            : $client->post('/sessions/new', $payload);

        return $response->throw()->json();
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    public function addTracks(string $sessionId, array $payload): array
    {
        if (! $this->isConfigured()) {
            return [
                'simulated' => true,
                'sessionId' => $sessionId,
                'tracks' => $payload['tracks'] ?? [],
            ];
        }

        return $this->client()
            ->post("/sessions/{$sessionId}/tracks/new", $payload)
            ->throw()
            ->json();
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    public function renegotiate(string $sessionId, array $payload): array
    {
        if (! $this->isConfigured()) {
            return ['simulated' => true, 'sessionId' => $sessionId];
        }

        return $this->client()
            ->put("/sessions/{$sessionId}/renegotiate", $payload)
            ->throw()
            ->json();
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    public function closeTracks(string $sessionId, array $payload): array
    {
        if (! $this->isConfigured()) {
            return ['simulated' => true, 'sessionId' => $sessionId];
        }

        return $this->client()
            ->put("/sessions/{$sessionId}/tracks/close", $payload)
            ->throw()
            ->json();
    }

    private function client(): PendingRequest
    {
        $baseUrl = rtrim((string) config('services.cloudflare_realtime.base_url'), '/');
        $appId = (string) config('services.cloudflare_realtime.app_id');
        $appSecret = (string) config('services.cloudflare_realtime.app_secret');

        return Http::baseUrl("{$baseUrl}/apps/{$appId}")
            ->withToken($appSecret)
            ->acceptJson()
            ->asJson()
            ->timeout(10);
    }
}
