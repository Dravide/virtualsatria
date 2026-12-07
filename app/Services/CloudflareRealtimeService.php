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

        $payload = $this->normalizeSdp($payload);

        if ($payload === []) {
            $baseUrl = rtrim((string) config('services.cloudflare_realtime.base_url'), '/');
            $appId = (string) config('services.cloudflare_realtime.app_id');
            $appSecret = (string) config('services.cloudflare_realtime.app_secret');

            return Http::baseUrl("{$baseUrl}/apps/{$appId}")
                ->withToken($appSecret)
                ->acceptJson()
                ->timeout(10)
                ->send('POST', '/sessions/new')
                ->throw()
                ->json();
        }

        return $this->client()
            ->post('/sessions/new', $payload)
            ->throw()
            ->json();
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
            ->post("/sessions/{$sessionId}/tracks/new", $this->normalizeSdp($payload))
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
            ->put("/sessions/{$sessionId}/renegotiate", $this->normalizeSdp($payload))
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
            ->put("/sessions/{$sessionId}/tracks/close", $this->normalizeSdp($payload))
            ->throw()
            ->json();
    }

    /**
     * RFC 4566 requires every SDP line (including the last) to end with CRLF (\r\n).
     *
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    private function normalizeSdp(array $payload): array
    {
        if (isset($payload['sessionDescription']['sdp']) && is_string($payload['sessionDescription']['sdp'])) {
            $sdp = str_replace(["\r\n", "\n", "\r"], "\r\n", trim($payload['sessionDescription']['sdp']));
            $payload['sessionDescription']['sdp'] = $sdp."\r\n";
        }

        return $payload;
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
