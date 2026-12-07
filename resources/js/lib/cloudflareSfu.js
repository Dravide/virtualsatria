function csrfHeaders() {
    const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
    return {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-CSRF-TOKEN': token,
    };
}

function waitForIceConnected(pc, timeoutMs = 6000) {
    if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        return Promise.resolve();
    }
    return new Promise((resolve) => {
        const timer = setTimeout(() => {
            pc.removeEventListener('iceconnectionstatechange', onChange);
            resolve();
        }, timeoutMs);

        function onChange() {
            if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
                clearTimeout(timer);
                pc.removeEventListener('iceconnectionstatechange', onChange);
                resolve();
            }
        }

        pc.addEventListener('iceconnectionstatechange', onChange);
    });
}

export class CloudflareSfuAudioClient {
    constructor({ userId, onStatusChange }) {
        this.userId = userId;
        this.onStatusChange = onStatusChange;
        this.sessionId = null;
        this.simulated = false;
        this.pc = null;
        this.localStream = null;
        this.localTrack = null;
        this.localTransceiver = null;
        this.published = false;
        this.subscribed = new Map(); // key -> { mid, audioEl }
        this.audioContainer = null;
        this.autoplayBlocked = false;
        this.desiredMicEnabled = false;
        this.queue = Promise.resolve();

        this.unlockAudio = this.unlockAudio.bind(this);
    }

    enqueue(fn) {
        this.queue = this.queue.then(fn).catch((err) => {
            console.warn('[SFU]', err);
        });
        return this.queue;
    }

    unlockAudio() {
        if (!this.audioContainer) return;
        const audios = this.audioContainer.querySelectorAll('audio');
        audios.forEach((audio) => {
            audio.muted = false;
            audio.volume = 1;
            audio.play()
                .then(() => {
                    if (this.autoplayBlocked) {
                        this.autoplayBlocked = false;
                        this.onStatusChange?.({ autoplayBlocked: false });
                    }
                })
                .catch(() => {});
        });
    }

    isPublished() {
        return this.published;
    }

    async init() {
        const res = await fetch('/space/sfu/sessions', {
            method: 'POST',
            headers: csrfHeaders(),
            body: JSON.stringify({}),
        });
        if (!res.ok) {
            let errMsg = `SFU session error (${res.status})`;
            try {
                const errData = await res.json();
                if (errData?.message) errMsg = `${errMsg}: ${errData.message}`;
            } catch {
                // ignore non-json error body
            }
            this.onStatusChange?.({ micError: errMsg });
            return null;
        }

        const data = await res.json();
        this.sessionId = data.sessionId;
        this.simulated = Boolean(data.simulated);

        if (!this.simulated) {
            this.pc = new RTCPeerConnection({
                iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }],
                bundlePolicy: 'max-bundle',
            });

            this.audioContainer = document.createElement('div');
            this.audioContainer.style.display = 'none';
            document.body.appendChild(this.audioContainer);

            window.addEventListener('pointerdown', this.unlockAudio, { passive: true });
            window.addEventListener('keydown', this.unlockAudio, { passive: true });

            this.pc.ontrack = (event) => {
                const stream = event.streams?.[0] || new MediaStream([event.track]);
                const audio = document.createElement('audio');
                audio.autoplay = true;
                audio.playsInline = true;
                audio.muted = false;
                audio.volume = 1;
                audio.srcObject = stream;
                this.audioContainer?.appendChild(audio);

                audio.play().catch(() => {
                    this.autoplayBlocked = true;
                    this.onStatusChange?.({ autoplayBlocked: true });
                });

                const mid = event.transceiver?.mid;
                if (mid) {
                    for (const entry of this.subscribed.values()) {
                        if (entry.mid === mid) {
                            entry.audioEl = audio;
                        }
                    }
                }
            };
        }

        this.onStatusChange?.({
            sessionId: this.sessionId,
            simulated: this.simulated,
            micError: null,
        });

        if (this.desiredMicEnabled) {
            this.setMicEnabled(true);
        }

        return this.sessionId;
    }

    async setMicEnabled(enabled) {
        this.desiredMicEnabled = enabled;
        return this.enqueue(async () => {
            if (!this.sessionId) return;

            if (this.localTrack) {
                this.localTrack.enabled = enabled;
                return;
            }

            if (!enabled || this.simulated) return;

            if (!navigator.mediaDevices?.getUserMedia) {
                this.onStatusChange?.({
                    micError: 'Browser memblokir mic (butuh HTTPS / localhost).',
                });
                return;
            }

            try {
                this.localStream = await navigator.mediaDevices.getUserMedia({
                    audio: {
                        echoCancellation: true,
                        noiseSuppression: true,
                        autoGainControl: true,
                    },
                });
                this.localTrack = this.localStream.getAudioTracks()[0];
                this.localTrack.enabled = enabled;

                if (!this.published && this.pc) {
                    this.localTransceiver = this.pc.addTransceiver(this.localTrack, { direction: 'sendonly' });
                    const offer = await this.pc.createOffer();
                    await this.pc.setLocalDescription(offer);

                    const trackName = `mic-${this.userId}`;
                    const res = await fetch(`/space/sfu/sessions/${this.sessionId}/tracks`, {
                        method: 'POST',
                        headers: csrfHeaders(),
                        body: JSON.stringify({
                            sessionDescription: { type: offer.type, sdp: offer.sdp },
                            tracks: [
                                {
                                    location: 'local',
                                    mid: this.localTransceiver.mid,
                                    trackName,
                                },
                            ],
                        }),
                    });

                    if (!res.ok) {
                        let msg = `Gagal publish mic (${res.status})`;
                        try {
                            const errData = await res.json();
                            if (errData?.message) msg = `${msg}: ${errData.message}`;
                        } catch {}
                        this.onStatusChange?.({ micError: msg });
                        return;
                    }

                    const data = await res.json();
                    if (data.sessionDescription) {
                        await this.pc.setRemoteDescription(new RTCSessionDescription(data.sessionDescription));
                    }

                    // Wait until ICE is connected and initial RTP packets reach Cloudflare SFU
                    await waitForIceConnected(this.pc);
                    await new Promise((r) => setTimeout(r, 300));

                    this.published = true;
                    this.onStatusChange?.({ micError: null });
                }
            } catch {
                this.onStatusChange?.({
                    micError: 'Izin mikrofon ditolak atau perangkat tidak ditemukan.',
                });
            }
        });
    }

    async syncRemoteSpeakers(speakers) {
        return this.enqueue(async () => {
            if (!this.sessionId || this.simulated || !this.pc) return;

            const desired = new Map();
            speakers.forEach((s) => {
                if (s.sfu_session_id && s.sfu_track_name) {
                    desired.set(`${s.sfu_session_id}:${s.sfu_track_name}`, s);
                }
            });

            // Close tracks no longer in room or muted
            const toClose = [];
            for (const [key, entry] of this.subscribed.entries()) {
                if (!desired.has(key)) {
                    if (entry.mid) toClose.push({ mid: entry.mid });
                    entry.audioEl?.remove();
                    this.subscribed.delete(key);
                }
            }
            if (toClose.length > 0) {
                await fetch(`/space/sfu/sessions/${this.sessionId}/tracks/close`, {
                    method: 'PUT',
                    headers: csrfHeaders(),
                    body: JSON.stringify({ tracks: toClose, force: true }),
                });
            }

            // Pull newly active speakers
            const toPull = [];
            for (const [key, speaker] of desired.entries()) {
                if (!this.subscribed.has(key)) {
                    toPull.push({
                        key,
                        track: {
                            location: 'remote',
                            sessionId: speaker.sfu_session_id,
                            trackName: speaker.sfu_track_name,
                        },
                    });
                }
            }

            if (toPull.length === 0) return;

            const res = await fetch(`/space/sfu/sessions/${this.sessionId}/tracks`, {
                method: 'POST',
                headers: csrfHeaders(),
                body: JSON.stringify({
                    tracks: toPull.map((item) => item.track),
                }),
            });

            if (!res.ok) {
                return;
            }

            const data = await res.json();

            (data.tracks || []).forEach((t, idx) => {
                const key = toPull[idx]?.key;
                if (key && t.mid && !t.errorCode) {
                    this.subscribed.set(key, { mid: t.mid, audioEl: null });
                }
            });

            if (data.requiresImmediateRenegotiation && data.sessionDescription) {
                await this.pc.setRemoteDescription(new RTCSessionDescription(data.sessionDescription));
                const answer = await this.pc.createAnswer();
                await this.pc.setLocalDescription(answer);

                await fetch(`/space/sfu/sessions/${this.sessionId}/renegotiate`, {
                    method: 'PUT',
                    headers: csrfHeaders(),
                    body: JSON.stringify({
                        sessionDescription: { type: answer.type, sdp: answer.sdp },
                    }),
                });
            }
        });
    }

    destroy() {
        window.removeEventListener('pointerdown', this.unlockAudio);
        window.removeEventListener('keydown', this.unlockAudio);
        this.localStream?.getTracks().forEach((t) => t.stop());
        this.subscribed.forEach((entry) => entry.audioEl?.remove());
        this.subscribed.clear();
        this.audioContainer?.remove();
        this.pc?.close();
    }
}
