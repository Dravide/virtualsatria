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
        this.subscribed = new Map(); // key -> { mid, audioEl, sourceNode }
        this.remoteEntries = new Set(); // { audioEl, sourceNode }
        this.audioContainer = null;
        this.audioCtx = null;
        this.masterGain = null;
        this.speakerMode = 'loudspeaker'; // 'loudspeaker' | 'normal' | 'mute'
        this.autoplayBlocked = false;
        this.desiredMicEnabled = false;
        this.lastSpeakers = [];
        this.retryTimer = null;
        this.iceRecoveryTimer = null;
        this.reconnecting = false;
        this.destroyed = false;
        this.queue = Promise.resolve();

        this.unlockAudio = this.unlockAudio.bind(this);
    }

    enqueue(fn) {
        this.queue = this.queue.then(fn).catch((err) => {
            console.warn('[SFU]', err);
        });
        return this.queue;
    }

    ensureAudioGraph() {
        if (this.audioCtx) return true;
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return false;
            this.audioCtx = new AudioCtx();
            this.masterGain = this.audioCtx.createGain();
            this.masterGain.gain.value = this.getGainForMode(this.speakerMode);
            this.masterGain.connect(this.audioCtx.destination);
            return true;
        } catch {
            return false;
        }
    }

    getGainForMode(mode) {
        if (mode === 'mute') return 0;
        if (mode === 'loudspeaker') return 2.2;
        return 1.0;
    }

    async applyOutputSink(mode) {
        if (!navigator.mediaDevices?.enumerateDevices) return;
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const outputs = devices.filter((d) => d.kind === 'audiooutput' && d.deviceId);
            if (outputs.length === 0) return;

            let targetDevice = null;
            if (mode === 'loudspeaker') {
                targetDevice = outputs.find((d) => /speaker|loud|hands-free/i.test(d.label));
            } else if (mode === 'normal') {
                targetDevice = outputs.find((d) => /headset|headphone|earpiece|bluetooth|wired/i.test(d.label))
                    || outputs.find((d) => d.deviceId === 'default');
            }

            const sinkId = targetDevice?.deviceId || 'default';

            if (this.audioCtx && typeof this.audioCtx.setSinkId === 'function') {
                await this.audioCtx.setSinkId(sinkId).catch(() => {});
            }

            this.remoteEntries.forEach(({ audioEl }) => {
                if (audioEl && typeof audioEl.setSinkId === 'function') {
                    audioEl.setSinkId(sinkId).catch(() => {});
                }
            });
        } catch {
            // ignore sink selection errors on unsupported mobile browsers
        }
    }

    async setSpeakerMode(mode) {
        this.speakerMode = mode;
        const hasGraph = this.ensureAudioGraph();

        if (hasGraph && this.audioCtx && this.masterGain) {
            if (this.audioCtx.state === 'suspended') {
                await this.audioCtx.resume().catch(() => {});
            }
            this.masterGain.gain.setTargetAtTime(
                this.getGainForMode(mode),
                this.audioCtx.currentTime,
                0.03
            );
        }

        this.remoteEntries.forEach((entry) => {
            const { audioEl, usingGraph } = entry;
            if (!audioEl) return;
            if (usingGraph) {
                // Keep element muted so Chromium pumps WebRTC stream while GainNode plays boosted audio
                audioEl.muted = true;
            } else {
                audioEl.muted = mode === 'mute';
                audioEl.volume = 1;
            }
            if (mode !== 'mute') {
                audioEl.play().catch(() => {});
            }
        });

        if (mode !== 'mute') {
            await this.applyOutputSink(mode);
        }

        this.onStatusChange?.({ speakerMode: mode });
    }

    unlockAudio() {
        if (this.audioCtx && this.audioCtx.state === 'suspended') {
            this.audioCtx.resume().catch(() => {});
        }
        if (!this.audioContainer) return;
        const audios = this.audioContainer.querySelectorAll('audio');
        audios.forEach((audio) => {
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
            const iceServers = Array.isArray(data.iceServers) && data.iceServers.length > 0
                ? data.iceServers
                : [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];

            this.pc = new RTCPeerConnection({
                iceServers,
                bundlePolicy: 'max-bundle',
            });

            this.pc.addEventListener('iceconnectionstatechange', () => {
                if (this.destroyed || !this.pc) return;
                const state = this.pc.iceConnectionState;
                if (state === 'connected' || state === 'completed') {
                    clearTimeout(this.iceRecoveryTimer);
                } else if (state === 'failed') {
                    clearTimeout(this.iceRecoveryTimer);
                    this.recoverConnection();
                } else if (state === 'disconnected') {
                    clearTimeout(this.iceRecoveryTimer);
                    this.iceRecoveryTimer = setTimeout(() => {
                        if (this.pc && (this.pc.iceConnectionState === 'disconnected' || this.pc.iceConnectionState === 'failed')) {
                            this.recoverConnection();
                        }
                    }, 5000);
                }
            });

            if (!this.audioContainer) {
                this.audioContainer = document.createElement('div');
                this.audioContainer.style.display = 'none';
                document.body.appendChild(this.audioContainer);
            }

            window.addEventListener('pointerdown', this.unlockAudio, { passive: true });
            window.addEventListener('keydown', this.unlockAudio, { passive: true });

            this.pc.ontrack = (event) => {
                const stream = event.streams?.[0] || new MediaStream([event.track]);
                const audio = document.createElement('audio');
                audio.autoplay = true;
                audio.playsInline = true;
                audio.srcObject = stream;
                this.audioContainer?.appendChild(audio);

                let sourceNode = null;
                let usingGraph = false;
                if (this.ensureAudioGraph() && this.audioCtx && this.masterGain) {
                    try {
                        sourceNode = this.audioCtx.createMediaStreamSource(stream);
                        sourceNode.connect(this.masterGain);
                        usingGraph = true;
                        if (this.audioCtx.state === 'suspended') {
                            this.audioCtx.resume().catch(() => {});
                        }
                    } catch {
                        usingGraph = false;
                    }
                }

                if (usingGraph) {
                    audio.muted = true;
                } else {
                    audio.muted = this.speakerMode === 'mute';
                    audio.volume = 1;
                }

                const remoteEntry = { audioEl: audio, sourceNode, usingGraph };
                this.remoteEntries.add(remoteEntry);

                audio.play().catch(() => {
                    this.autoplayBlocked = true;
                    this.onStatusChange?.({ autoplayBlocked: true });
                });

                this.applyOutputSink(this.speakerMode);

                const mid = event.transceiver?.mid;
                if (mid) {
                    for (const entry of this.subscribed.values()) {
                        if (entry.mid === mid) {
                            entry.remoteEntry = remoteEntry;
                        }
                    }
                }
            };
        }

        this.onStatusChange?.({
            sessionId: this.sessionId,
            simulated: this.simulated,
            micError: null,
            speakerMode: this.speakerMode,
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

                // Re-apply loudspeaker routing after getUserMedia switches mobile OS to voice mode
                await this.applyOutputSink(this.speakerMode);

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

                    await waitForIceConnected(this.pc);
                    await new Promise((r) => setTimeout(r, 300));

                    this.published = true;
                    this.onStatusChange?.({ micError: null, published: true });
                }
            } catch {
                this.onStatusChange?.({
                    micError: 'Izin mikrofon ditolak atau perangkat tidak ditemukan.',
                });
            }
        });
    }

    async syncRemoteSpeakers(speakers) {
        this.lastSpeakers = speakers;
        return this.enqueue(async () => {
            if (!this.sessionId || this.simulated || !this.pc) return;

            if (this.audioCtx && this.audioCtx.state === 'suspended') {
                this.audioCtx.resume().catch(() => {});
            }

            const desired = new Map();
            speakers.forEach((s) => {
                if (s.sfu_session_id && s.sfu_track_name) {
                    desired.set(`${s.sfu_session_id}:${s.sfu_track_name}`, s);
                }
            });

            const toClose = [];
            for (const [key, entry] of this.subscribed.entries()) {
                if (!desired.has(key)) {
                    if (entry.mid) toClose.push({ mid: entry.mid });
                    if (entry.remoteEntry) {
                        entry.remoteEntry.sourceNode?.disconnect();
                        entry.remoteEntry.audioEl?.remove();
                        this.remoteEntries.delete(entry.remoteEntry);
                    }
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
                clearTimeout(this.retryTimer);
                this.retryTimer = setTimeout(() => this.syncRemoteSpeakers(this.lastSpeakers), 2000);
                return;
            }

            const data = await res.json();
            let hasTrackError = false;

            (data.tracks || []).forEach((t, idx) => {
                const key = toPull[idx]?.key;
                if (key && t.mid && !t.errorCode) {
                    this.subscribed.set(key, { mid: t.mid, remoteEntry: null });
                } else if (t.errorCode) {
                    hasTrackError = true;
                }
            });

            if (hasTrackError) {
                clearTimeout(this.retryTimer);
                this.retryTimer = setTimeout(() => this.syncRemoteSpeakers(this.lastSpeakers), 2000);
            }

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

    async recoverConnection() {
        if (this.reconnecting || this.destroyed) return;
        this.reconnecting = true;
        try {
            clearTimeout(this.retryTimer);
            clearTimeout(this.iceRecoveryTimer);
            this.remoteEntries.forEach((entry) => {
                entry.sourceNode?.disconnect();
                entry.audioEl?.remove();
            });
            this.remoteEntries.clear();
            this.subscribed.clear();
            this.localStream?.getTracks().forEach((t) => t.stop());
            this.localStream = null;
            this.localTrack = null;
            this.localTransceiver = null;
            this.published = false;
            this.pc?.close();
            this.pc = null;
            this.sessionId = null;

            await this.init();
            if (this.lastSpeakers.length > 0) {
                this.syncRemoteSpeakers(this.lastSpeakers);
            }
        } catch {
            // retry on next sync tick if network is still offline
        } finally {
            this.reconnecting = false;
        }
    }

    destroy() {
        this.destroyed = true;
        clearTimeout(this.retryTimer);
        clearTimeout(this.iceRecoveryTimer);
        window.removeEventListener('pointerdown', this.unlockAudio);
        window.removeEventListener('keydown', this.unlockAudio);
        this.localStream?.getTracks().forEach((t) => t.stop());
        this.remoteEntries.forEach((entry) => {
            entry.sourceNode?.disconnect();
            entry.audioEl?.remove();
        });
        this.remoteEntries.clear();
        this.subscribed.clear();
        this.audioCtx?.close().catch(() => {});
        this.audioContainer?.remove();
        this.pc?.close();
    }
}
