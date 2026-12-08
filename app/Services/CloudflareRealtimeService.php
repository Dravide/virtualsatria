<?php

namespace App\Services;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Cache;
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

            $session = Http::baseUrl("{$baseUrl}/apps/{$appId}")
                ->withToken($appSecret)
                ->acceptJson()
                ->timeout(10)
                ->send('POST', '/sessions/new')
                ->throw()
                ->json();

            return [
                ...(is_array($session) ? $session : []),
                'iceServers' => $this->getIceServers(),
            ];
        }

        $session = $this->client()
            ->post('/sessions/new', $payload)
            ->throw()
            ->json();

        return [
            ...(is_array($session) ? $session : []),
            'iceServers' => $this->getIceServers(),
        ];
    }

    /**
     * Generate STUN + Cloudflare TURN (UDP/TCP/TLS 443) ICE servers so audio works across NAT/firewalls.
     *
     * @return list<array<string, mixed>>
     */
    public function getIceServers(): array
    {
        $defaultStun = [
            [
                'urls' => [
                    'stun:stun.cloudflare.com:3478',
                    'stun:stun.l.google.com:19302',
                ],
            ],
        ];

        $turnKeyId = config('services.cloudflare_realtime.turn_key_id');
        $turnApiToken = config('services.cloudflare_realtime.turn_api_token');

        if (! filled($turnKeyId) || ! filled($turnApiToken)) {
            return $defaultStun;
        }

        try {
            return Cache::remember('cf_turn_ice_servers', 600, function () use ($turnKeyId, $turnApiToken, $defaultStun): array {
                $baseUrl = rtrim((string) config('services.cloudflare_realtime.base_url'), '/');
                $response = Http::withToken((string) $turnApiToken)
                    ->acceptJson()
                    ->timeout(6)
                    ->post("{$baseUrl}/turn/keys/{$turnKeyId}/credentials/generate-ice-servers", [
                        'ttl' => 86400,
                    ]);

                if ($response->successful()) {
                    $iceServers = $response->json('iceServers');
                    if (is_array($iceServers) && $iceServers !== []) {
                        return $iceServers;
                    }
                }

                return $defaultStun;
            });
        } catch (\Throwable) {
            return $defaultStun;
        }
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
