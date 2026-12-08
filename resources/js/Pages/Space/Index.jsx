import { Head, Link, router, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildCampusMap } from '../../lib/campusMap';
import { CloudflareSfuAudioClient } from '../../lib/cloudflareSfu';
import { createSchoolAvatar, updateSchoolAvatarPose } from '../../lib/schoolAvatar';

function csrfHeaders() {
    const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
    return {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-CSRF-TOKEN': token,
    };
}

export default function SpaceIndex({ rooms: initialRooms, participants: initialParticipants, sfuConfigured, clientToken }) {
    const { auth } = usePage().props;
    const meUser = auth.user;
    const isSiswa = meUser.role === 'siswa';
    const isGuruOrAdmin = meUser.role === 'guru' || meUser.role === 'admin';

    const containerRef = useRef(null);
    const labelsRef = useRef(null);
    const minimapRef = useRef(null);
    const joystickZoneRef = useRef(null);
    const joystickKnobRef = useRef(null);

    const [roomsState, setRoomsState] = useState(initialRooms);
    const [participantsState, setParticipantsState] = useState(initialParticipants);
    const [buildingsList, setBuildingsList] = useState([]);
    const [sfuSessionId, setSfuSessionId] = useState(null);
    const [sfuOpen, setSfuOpen] = useState(false);
    const [sfuError, setSfuError] = useState(null);
    const [autoplayBlocked, setAutoplayBlocked] = useState(false);
    const [speakerMode, setSpeakerMode] = useState('loudspeaker');
    const [speakerMenuOpen, setSpeakerMenuOpen] = useState(false);
    const [chatOpen, setChatOpen] = useState(false);
    const [chatInput, setChatInput] = useState('');
    const [alwaysFps, setAlwaysFps] = useState(false);
    const [notice, setNotice] = useState(null);
    const chatInputRef = useRef(null);

    const [uiState, setUiState] = useState({
        room: isGuruOrAdmin ? 'panggung' : 'lapangan',
        roomName: isGuruOrAdmin ? 'Panggung' : 'Lapangan SATRIA',
        isTeacherRoom: false,
        inFps: false,
        seatId: null,
        micOn: true,
        micAllowed: isGuruOrAdmin,
        handRaised: false,
    });

    const roomsRef = useRef(initialRooms);
    const participantsRef = useRef(initialParticipants);
    const alwaysFpsRef = useRef(false);
    const lastParticipantsSigRef = useRef('');
    const lastUiSnapRef = useRef('');
    const sfuSessionRef = useRef(null);
    const sfuClientRef = useRef(null);
    const apiRef = useRef({});

    useEffect(() => {
        roomsRef.current = roomsState;
    }, [roomsState]);

    useEffect(() => {
        participantsRef.current = participantsState;
    }, [participantsState]);

    useEffect(() => {
        alwaysFpsRef.current = alwaysFps;
        apiRef.current.onAlwaysFpsChange?.(alwaysFps);
    }, [alwaysFps]);

    useEffect(() => {
        const client = new CloudflareSfuAudioClient({
            userId: meUser.id,
            onStatusChange: ({ sessionId, micError, autoplayBlocked: blocked, speakerMode: nextSpeaker }) => {
                if (sessionId) {
                    sfuSessionRef.current = sessionId;
                    setSfuSessionId(sessionId);
                }
                if (micError !== undefined) setSfuError(micError);
                if (blocked !== undefined) setAutoplayBlocked(blocked);
                if (nextSpeaker) setSpeakerMode(nextSpeaker);
            },
        });
        sfuClientRef.current = client;
        client.init().catch(() => {});

        return () => {
            client.destroy();
            sfuClientRef.current = null;
        };
    }, [meUser.id]);

    useEffect(() => {
        const canSpeakNowInner = isGuruOrAdmin || !uiState.isTeacherRoom || uiState.micAllowed;
        sfuClientRef.current?.setMicEnabled(Boolean(canSpeakNowInner && uiState.micOn));
    }, [uiState.micOn, uiState.isTeacherRoom, uiState.micAllowed, isGuruOrAdmin]);

    useEffect(() => {
        const speakersInRoom = participantsState.filter((p) => {
            if (p.user_id === meUser.id || !p.mic_on) return false;
            if (p.room_slug === uiState.room) return true;
            // Panggung broadcasts directly to everyone in Lapangan SATRIA
            if (uiState.room === 'lapangan' && p.room_slug === 'panggung') return true;
            return false;
        });
        sfuClientRef.current?.syncRemoteSpeakers(speakersInRoom);
    }, [participantsState, uiState.room, meUser.id]);

    useEffect(() => {
        const container = containerRef.current;
        const labelsLayer = labelsRef.current;
        const minimap = minimapRef.current;
        if (!container || !labelsLayer || !minimap) return;

        const mCtx = minimap.getContext('2d');
        const scene = new THREE.Scene();
        scene.background = new THREE.Color('#CBE4F9');

        const camera = new THREE.PerspectiveCamera(46, container.clientWidth / container.clientHeight, 0.5, 220);
        camera.position.set(-34, 20, 23);

        const isMobileDevice = container.clientWidth < 768;
        const renderer = new THREE.WebGLRenderer({ antialias: !isMobileDevice, powerPreference: 'high-performance' });
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobileDevice ? 1.5 : 2));
        renderer.shadowMap.enabled = false;
        container.innerHTML = '';
        labelsLayer.innerHTML = '';
        container.appendChild(renderer.domElement);

        scene.add(new THREE.AmbientLight(0xffffff, 0.94));
        const sun = new THREE.DirectionalLight(0xffffff, 0.65);
        sun.position.set(30, 55, 35);
        scene.add(sun);

        const campus = buildCampusMap(scene, labelsLayer);
        setBuildingsList(campus.buildings);

        function createLabelWrap(isMe) {
            const wrap = document.createElement('div');
            wrap.className = 'char-wrap';

            const bubble = document.createElement('div');
            bubble.className = 'chat-bubble';
            bubble.style.display = 'none';

            const namePill = document.createElement('div');
            namePill.className = isMe ? 'char-label me' : 'char-label';

            wrap.appendChild(bubble);
            wrap.appendChild(namePill);
            labelsLayer.appendChild(wrap);
            return { wrap, bubble, namePill, lastName: '', lastChat: '' };
        }

        function setLabelData(lbl, nameText, chatText) {
            if (lbl.lastName !== nameText) {
                lbl.lastName = nameText;
                lbl.namePill.textContent = nameText;
            }
            const cleanChat = chatText || '';
            if (lbl.lastChat !== cleanChat) {
                lbl.lastChat = cleanChat;
                lbl.bubble.textContent = cleanChat;
                lbl.bubble.style.display = cleanChat ? 'block' : 'none';
            }
        }

        const spawnOffsetX = ((meUser.id % 5) - 2) * 1.1;
        const localActor = {
            user_id: meUser.id,
            name: meUser.name,
            gender: meUser.gender || 'L',
            role: meUser.role,
            color: meUser.avatar_color || '#FF85BB',
            x: isGuruOrAdmin ? 5 : -34 + spawnOffsetX,
            z: isGuruOrAdmin ? 3 : 7,
            rotY: isGuruOrAdmin ? -Math.PI / 2 : Math.PI,
            fpsYaw: isGuruOrAdmin ? -Math.PI / 2 : Math.PI,
            fpsPitch: -0.04,
            wasInFps: false,
            seatId: null,
            pendingSeatId: null,
            targetX: null,
            targetZ: null,
            micOn: true,
            micAllowed: isGuruOrAdmin,
            userMutedOpen: false,
            lastRoom: isGuruOrAdmin ? 'panggung' : 'lapangan',
            handRaised: false,
            chatMessage: '',
            chatExpiresAt: 0,
            pendingChat: null,
            walkPhase: 0,
            mesh: createSchoolAvatar({ role: meUser.role, gender: meUser.gender || 'L', accentColor: meUser.avatar_color || '#FF85BB' }),
            lbl: createLabelWrap(true),
        };
        scene.add(localActor.mesh);

        const remoteActors = new Map();

        function canLocalSpeak() {
            const b = campus.getBuildingAt(localActor.x, localActor.z);
            if (isGuruOrAdmin) return true;
            if (!campus.isTeacherControlledRoom(b)) return true;
            return Boolean(localActor.micAllowed);
        }

        function checkFps(b) {
            return alwaysFpsRef.current || campus.isFpsRoom(b);
        }

        function pushUiSnapshot() {
            const b = campus.getBuildingAt(localActor.x, localActor.z);
            const rm = b?.slug || 'yard';
            const roomName = b?.name || 'Halaman / Koridor';
            const isTeacherRoom = campus.isTeacherControlledRoom(b);
            const inFps = checkFps(b);

            if (inFps && !localActor.wasInFps) {
                localActor.fpsYaw = localActor.rotY;
                localActor.fpsPitch = -0.04;
            }
            localActor.wasInFps = inFps;

            if (isSiswa && rm !== localActor.lastRoom) {
                const prevB = campus.buildings.find((item) => item.slug === localActor.lastRoom);
                const prevTeacher = campus.isTeacherControlledRoom(prevB);
                localActor.lastRoom = rm;

                if (!isTeacherRoom) {
                    if (prevTeacher) localActor.userMutedOpen = false;
                    if (!localActor.userMutedOpen) localActor.micOn = true;
                } else {
                    localActor.micOn = Boolean(localActor.micAllowed);
                }
            }

            const sig = `${rm}|${isTeacherRoom ? 1 : 0}|${inFps ? 1 : 0}|${localActor.seatId ?? ''}|${localActor.micOn ? 1 : 0}|${localActor.micAllowed ? 1 : 0}|${localActor.handRaised ? 1 : 0}`;
            if (sig === lastUiSnapRef.current) return;
            lastUiSnapRef.current = sig;

            setUiState({
                room: rm,
                roomName,
                isTeacherRoom,
                inFps,
                seatId: localActor.seatId,
                micOn: localActor.micOn,
                micAllowed: localActor.micAllowed,
                handRaised: localActor.handRaised,
            });
        }

        function standUpLocal() {
            localActor.seatId = null;
        }

        function sitAtSeat(seat) {
            const occupiedByOther = participantsRef.current.some((p) => p.user_id !== meUser.id && p.seat_id === seat.id);
            if (occupiedByOther) return;
            localActor.seatId = seat.id;
            localActor.x = seat.x;
            localActor.z = seat.z;
            localActor.rotY = seat.rotY;
            localActor.fpsYaw = seat.rotY;
            localActor.fpsPitch = -0.02;
            localActor.targetX = null;
            localActor.targetZ = null;
            pushUiSnapshot();
        }

        function toggleSitNearest() {
            if (localActor.seatId) {
                standUpLocal();
                localActor.z += 0.85;
                pushUiSnapshot();
                return;
            }
            const occupied = new Set(participantsRef.current.map((p) => p.seat_id).filter(Boolean));
            let nearest = null;
            let best = Infinity;
            campus.seats.forEach((s) => {
                if (!occupied.has(s.id)) {
                    const d = Math.hypot(localActor.x - s.x, localActor.z - s.z);
                    if (d < 8 && d < best) {
                        best = d;
                        nearest = s;
                    }
                }
            });
            if (nearest) {
                localActor.targetX = nearest.x;
                localActor.targetZ = nearest.z;
                localActor.pendingSeatId = nearest.id;
            }
        }

        apiRef.current = {
            teleport(slug) {
                const b = campus.buildings.find((item) => item.slug === slug);
                if (!b) return;
                if (isSiswa && roomsRef.current?.[slug]?.door_locked) {
                    setNotice(`🔒 Pintu ${b.name} ditutup Guru`);
                    setTimeout(() => setNotice(null), 1800);
                    return;
                }
                standUpLocal();
                localActor.pendingSeatId = null;
                localActor.targetX = null;
                localActor.targetZ = null;
                localActor.x = b.spawnX;
                localActor.z = b.spawnZ;
                pushUiSnapshot();
            },
            toggleMic() {
                if (!canLocalSpeak()) return;
                localActor.micOn = !localActor.micOn;
                const b = campus.getBuildingAt(localActor.x, localActor.z);
                if (isSiswa && !campus.isTeacherControlledRoom(b)) {
                    localActor.userMutedOpen = !localActor.micOn;
                }
                pushUiSnapshot();
            },
            toggleHand() {
                if (!isSiswa) return;
                localActor.handRaised = !localActor.handRaised;
                pushUiSnapshot();
            },
            toggleSit: toggleSitNearest,
            showLocalChat(text) {
                localActor.chatMessage = text;
                localActor.chatExpiresAt = Date.now() + 10000;
                localActor.pendingChat = text;
            },
            onAlwaysFpsChange(enabled) {
                if (enabled) {
                    localActor.fpsYaw = localActor.rotY;
                    localActor.fpsPitch = -0.04;
                }
                pushUiSnapshot();
            },
        };

        // Joystick
        const joystickZone = joystickZoneRef.current;
        const joystickKnob = joystickKnobRef.current;
        let joyActive = false;
        let joyDx = 0;
        let joyDz = 0;
        const joyMaxR = 28;

        function updateJoystick(clientX, clientY) {
            if (!joystickZone || !joystickKnob) return;
            const rect = joystickZone.getBoundingClientRect();
            let dx = clientX - (rect.left + rect.width / 2);
            let dy = clientY - (rect.top + rect.height / 2);
            const dist = Math.hypot(dx, dy);
            if (dist > joyMaxR) {
                dx = (dx / dist) * joyMaxR;
                dy = (dy / dist) * joyMaxR;
            }
            joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
            joyDx = Math.abs(dx) < 4 ? 0 : dx / joyMaxR;
            joyDz = Math.abs(dy) < 4 ? 0 : dy / joyMaxR;
        }
        function resetJoystick() {
            joyActive = false;
            joyDx = 0;
            joyDz = 0;
            if (joystickKnob) joystickKnob.style.transform = 'translate(0px, 0px)';
        }

        const onJoyDown = (e) => {
            e.stopPropagation();
            joyActive = true;
            joystickZone?.setPointerCapture(e.pointerId);
            updateJoystick(e.clientX, e.clientY);
        };
        const onJoyMove = (e) => {
            if (!joyActive) return;
            e.stopPropagation();
            updateJoystick(e.clientX, e.clientY);
        };
        const onJoyUp = (e) => {
            e.stopPropagation();
            resetJoystick();
        };
        joystickZone?.addEventListener('pointerdown', onJoyDown);
        joystickZone?.addEventListener('pointermove', onJoyMove);
        joystickZone?.addEventListener('pointerup', onJoyUp);
        joystickZone?.addEventListener('pointercancel', resetJoystick);

        // Drag-to-look in FPS + Tap-to-walk/sit
        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();
        let lookDragging = false;
        let lookMoved = false;
        let lookLastX = 0;
        let lookLastY = 0;

        const onCanvasPointerDown = (e) => {
            lookDragging = true;
            lookMoved = false;
            lookLastX = e.clientX;
            lookLastY = e.clientY;
        };
        const onWindowPointerMove = (e) => {
            if (!lookDragging) return;
            const ddx = e.clientX - lookLastX;
            const ddy = e.clientY - lookLastY;
            if (Math.hypot(ddx, ddy) > 4) lookMoved = true;
            lookLastX = e.clientX;
            lookLastY = e.clientY;

            const curB = campus.getBuildingAt(localActor.x, localActor.z);
            if (checkFps(curB)) {
                localActor.fpsYaw -= ddx * 0.0055;
                localActor.fpsPitch = Math.max(-0.55, Math.min(0.45, localActor.fpsPitch - ddy * 0.004));
                localActor.rotY = localActor.fpsYaw;
            }
        };
        const onWindowPointerUp = () => {
            lookDragging = false;
        };

        const onCanvasClick = (e) => {
            if (lookMoved) return;
            const rect = renderer.domElement.getBoundingClientRect();
            pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(pointer, camera);

            const chairHits = raycaster.intersectObject(campus.chairInst);
            if (chairHits.length > 0 && chairHits[0].instanceId !== undefined) {
                const seat = campus.seats[chairHits[0].instanceId];
                const occupied = seat && participantsRef.current.some((p) => p.user_id !== meUser.id && p.seat_id === seat.id);
                if (seat && !occupied) {
                    standUpLocal();
                    localActor.targetX = seat.x;
                    localActor.targetZ = seat.z;
                    localActor.pendingSeatId = seat.id;
                    return;
                }
            }

            const floorHits = raycaster.intersectObjects(campus.groundMeshes);
            if (floorHits.length > 0) {
                const pt = floorHits[0].point;
                standUpLocal();
                localActor.pendingSeatId = null;
                localActor.targetX = Math.max(-56, Math.min(56, pt.x));
                localActor.targetZ = Math.max(-62, Math.min(70, pt.z));
            }
        };

        renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);
        window.addEventListener('pointermove', onWindowPointerMove);
        window.addEventListener('pointerup', onWindowPointerUp);
        renderer.domElement.addEventListener('click', onCanvasClick);

        // Keyboard
        const keys = {};
        const onKeyDown = (e) => {
            const tag = e.target?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA') return;
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
            const k = e.key.toLowerCase();
            keys[k] = true;
            if (k === 'e') toggleSitNearest();
        };
        const onKeyUp = (e) => {
            keys[e.key.toLowerCase()] = false;
        };
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);

        const onResize = () => {
            if (!container.clientWidth || !container.clientHeight) return;
            camera.aspect = container.clientWidth / container.clientHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(container.clientWidth, container.clientHeight);
        };
        window.addEventListener('resize', onResize);

        // Multi-tab guard + sequential sync
        const tabId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        let isSupersededTab = false;
        let bc = null;
        if (typeof BroadcastChannel !== 'undefined') {
            bc = new BroadcastChannel(`virtualsatria-space-${meUser.id}`);
            bc.postMessage({ type: 'claim', tabId });
            bc.onmessage = (ev) => {
                if (ev.data?.type === 'claim' && ev.data.tabId !== tabId) {
                    isSupersededTab = true;
                    setNotice('⚠️ Akun ini aktif di tab lain.');
                }
            };
        }

        let syncDisposed = false;
        let syncTimer = null;
        async function runSync() {
            if (syncDisposed || isSupersededTab) return;
            const rm = campus.getRoomSlugAt(localActor.x, localActor.z);
            const spk = canLocalSpeak();
            const isPub = Boolean(sfuClientRef.current?.isPublished());
            const outgoingChat = localActor.pendingChat;
            try {
                const res = await fetch('/space/sync', {
                    method: 'POST',
                    headers: csrfHeaders(),
                    body: JSON.stringify({
                        client_token: clientToken || null,
                        room_slug: rm,
                        x: Number(localActor.x.toFixed(2)),
                        z: Number(localActor.z.toFixed(2)),
                        rot_y: Number(localActor.rotY.toFixed(3)),
                        seat_id: localActor.seatId,
                        mic_on: spk && localActor.micOn,
                        hand_raised: localActor.handRaised,
                        chat_message: outgoingChat,
                        sfu_session_id: sfuSessionRef.current,
                        sfu_track_name: spk && localActor.micOn && isPub ? `mic-${meUser.id}` : null,
                    }),
                });
                if (res.ok) {
                    if (outgoingChat && localActor.pendingChat === outgoingChat) {
                        localActor.pendingChat = null;
                    }
                    const data = await res.json();
                    if (data?.superseded) {
                        isSupersededTab = true;
                        setNotice('⚠️ Akun ini aktif di perangkat/tab lain.');
                        return;
                    }
                    if (data?.rooms) {
                        roomsRef.current = data.rooms;
                        setRoomsState((prev) => {
                            const changed = Object.keys(data.rooms).some(
                                (k) => prev?.[k]?.door_locked !== data.rooms[k]?.door_locked
                            );
                            return changed ? data.rooms : prev;
                        });
                    }
                    if (Array.isArray(data?.participants)) {
                        participantsRef.current = data.participants;
                        const selfP = data.participants.find((p) => p.user_id === meUser.id);
                        if (selfP && isSiswa) {
                            localActor.micAllowed = Boolean(selfP.mic_allowed);
                            if (selfP.mic_allowed && !localActor.micOn) {
                                localActor.micOn = true;
                            }
                            pushUiSnapshot();
                        }

                        const uiSig = data.participants
                            .map((p) => `${p.user_id}:${p.room_slug}:${p.seat_id ?? ''}:${p.mic_on ? 1 : 0}:${p.mic_allowed ? 1 : 0}:${p.hand_raised ? 1 : 0}:${p.chat_message ?? ''}:${p.sfu_session_id ?? ''}:${p.sfu_track_name ?? ''}`)
                            .join('|');
                        if (uiSig !== lastParticipantsSigRef.current) {
                            lastParticipantsSigRef.current = uiSig;
                            setParticipantsState(data.participants);
                        }
                    }
                }
            } catch {
                // ignore transient network errors
            } finally {
                if (!syncDisposed && !isSupersededTab) {
                    syncTimer = setTimeout(runSync, 260);
                }
            }
        }
        runSync();

        let rafId = 0;
        let lastTime = performance.now();
        const proj = new THREE.Vector3();
        const desiredCamPos = new THREE.Vector3();
        const lookTarget = new THREE.Vector3();

        function shortestAngleDiff(current, target) {
            let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
            if (diff < -Math.PI) diff += Math.PI * 2;
            return diff;
        }

        function animate(now = performance.now()) {
            rafId = requestAnimationFrame(animate);
            const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
            lastTime = now;
            const nowMs = Date.now();
            const remoteSmooth = 1 - Math.exp(-7.5 * dt);
            const rotSmooth = 1 - Math.exp(-16 * dt);
            const camSmooth = 1 - Math.exp(-9.0 * dt);

            campus.updateDoors(roomsRef.current);

            const curBuilding = campus.getBuildingAt(localActor.x, localActor.z);
            const inFps = checkFps(curBuilding);

            let dx = joyDx;
            let dz = joyDz;
            if (keys['w'] || keys['arrowup']) dz -= 1;
            if (keys['s'] || keys['arrowdown']) dz += 1;
            if (keys['a'] || keys['arrowleft']) dx -= 1;
            if (keys['d'] || keys['arrowright']) dx += 1;

            let moving = false;
            const baseSpeed = (inFps ? 7.5 : 11.5) * dt;

            if (Math.abs(dx) > 0.05 || Math.abs(dz) > 0.05) {
                standUpLocal();
                localActor.pendingSeatId = null;
                localActor.targetX = null;
                localActor.targetZ = null;
                const len = Math.hypot(dx, dz);
                const ix = dx / len;
                const iz = dz / len;

                let moveX = ix;
                let moveZ = iz;
                if (inFps) {
                    const forward = -iz;
                    const strafe = ix;
                    const sinY = Math.sin(localActor.fpsYaw);
                    const cosY = Math.cos(localActor.fpsYaw);
                    moveX = forward * sinY - strafe * cosY;
                    moveZ = forward * cosY + strafe * sinY;
                } else {
                    const desiredRot = Math.atan2(ix, iz);
                    localActor.rotY += shortestAngleDiff(localActor.rotY, desiredRot) * rotSmooth;
                }

                const nx = localActor.x + moveX * baseSpeed;
                const nz = localActor.z + moveZ * baseSpeed;
                if (!campus.collides(nx, localActor.z, roomsRef.current)) localActor.x = nx;
                if (!campus.collides(localActor.x, nz, roomsRef.current)) localActor.z = nz;
                localActor.walkPhase += dt * 15;
                moving = true;
                pushUiSnapshot();
            } else if (localActor.targetX !== null && localActor.targetZ !== null) {
                const dist = Math.hypot(localActor.targetX - localActor.x, localActor.targetZ - localActor.z);
                if (dist <= Math.max(0.2, baseSpeed)) {
                    localActor.x = localActor.targetX;
                    localActor.z = localActor.targetZ;
                    localActor.targetX = null;
                    localActor.targetZ = null;
                    if (localActor.pendingSeatId) {
                        const s = campus.seats.find((seat) => seat.id === localActor.pendingSeatId);
                        localActor.pendingSeatId = null;
                        if (s) sitAtSeat(s);
                    }
                    pushUiSnapshot();
                } else {
                    const vx = (localActor.targetX - localActor.x) / dist;
                    const vz = (localActor.targetZ - localActor.z) / dist;
                    const nx = localActor.x + vx * baseSpeed;
                    const nz = localActor.z + vz * baseSpeed;
                    if (!campus.collides(nx, nz, roomsRef.current)) {
                        localActor.x = nx;
                        localActor.z = nz;
                    } else {
                        localActor.targetX = null;
                        localActor.targetZ = null;
                    }
                    const desiredRot = Math.atan2(vx, vz);
                    localActor.rotY += shortestAngleDiff(localActor.rotY, desiredRot) * rotSmooth;
                    localActor.walkPhase += dt * 15;
                    moving = true;
                    pushUiSnapshot();
                }
            }

            const onStage = curBuilding?.slug === 'panggung';
            const localSpk = canLocalSpeak() && localActor.micOn;
            const w = container.clientWidth;
            const h = container.clientHeight;

            if (inFps) {
                const eyeY = localActor.seatId ? 1.22 : (onStage ? 2.6 : 1.62);
                desiredCamPos.set(localActor.x, eyeY, localActor.z);
                camera.position.lerp(desiredCamPos, 0.24);

                const cosP = Math.cos(localActor.fpsPitch);
                lookTarget.set(
                    camera.position.x + Math.sin(localActor.fpsYaw) * cosP * 8,
                    camera.position.y + Math.sin(localActor.fpsPitch) * 8,
                    camera.position.z + Math.cos(localActor.fpsYaw) * cosP * 8
                );
                camera.lookAt(lookTarget);

                localActor.mesh.visible = false;
                localActor.lbl.wrap.style.display = 'none';
            } else {
                const isPortrait = container.clientWidth < 640;
                desiredCamPos.set(
                    localActor.x,
                    isPortrait ? 22 : 18,
                    localActor.z + (isPortrait ? 18 : 15)
                );
                camera.position.lerp(desiredCamPos, camSmooth);
                camera.lookAt(localActor.x, 0.75, localActor.z - 0.5);

                localActor.mesh.visible = true;
                localActor.mesh.position.set(localActor.x, localActor.seatId ? 0.14 : (onStage ? 0.98 : 0), localActor.z);
                localActor.mesh.rotation.y = localActor.rotY;
                updateSchoolAvatarPose(localActor.mesh, {
                    moving,
                    walkPhase: localActor.walkPhase,
                    sitting: Boolean(localActor.seatId),
                    handRaised: localActor.handRaised,
                    speaking: localSpk,
                    nowMs,
                });

                proj.set(localActor.x, localActor.seatId ? 2.05 : (onStage ? 3.1 : 2.15), localActor.z).project(camera);
                localActor.lbl.wrap.style.display = proj.z < 1 ? 'flex' : 'none';
                localActor.lbl.wrap.style.left = `${(proj.x * 0.5 + 0.5) * w}px`;
                localActor.lbl.wrap.style.top = `${(-proj.y * 0.5 + 0.5) * h}px`;
                const localLblText = `${localActor.handRaised ? '✋ ' : ''}${localActor.name}${localSpk ? ' 🎙️' : ''}`;
                const activeLocalChat = localActor.chatMessage && nowMs < localActor.chatExpiresAt ? localActor.chatMessage : '';
                setLabelData(localActor.lbl, localLblText, activeLocalChat);
            }

            // Room labels (hidden in FPS mode)
            campus.buildings.forEach((b) => {
                if (inFps) {
                    b.labelEl.style.display = 'none';
                    return;
                }
                const dist = Math.hypot(b.x - localActor.x, b.z - localActor.z);
                if (dist > 36) {
                    b.labelEl.style.display = 'none';
                    return;
                }
                proj.set(b.x, 0.4, b.z).project(camera);
                b.labelEl.style.display = proj.z < 1 ? 'block' : 'none';
                b.labelEl.style.left = `${(proj.x * 0.5 + 0.5) * w}px`;
                b.labelEl.style.top = `${(-proj.y * 0.5 + 0.5) * h}px`;
            });

            // Remote avatars
            participantsRef.current.forEach((p) => {
                if (p.user_id === meUser.id) return;
                let rem = remoteActors.get(p.user_id);
                if (!rem) {
                    const mesh = createSchoolAvatar({ role: p.role, gender: p.gender || 'L', accentColor: p.color });
                    scene.add(mesh);
                    rem = {
                        x: p.x,
                        z: p.z,
                        rotY: p.rot_y,
                        targetX: p.x,
                        targetZ: p.z,
                        targetRotY: p.rot_y,
                        seatId: p.seat_id,
                        walkPhase: 0,
                        movingUntil: 0,
                        lastSeenAt: now,
                        mesh,
                        lbl: createLabelWrap(false),
                    };
                    remoteActors.set(p.user_id, rem);
                }

                rem.lastSeenAt = now;
                rem.seatId = p.seat_id;

                if (Math.hypot(p.x - rem.targetX, p.z - rem.targetZ) > 0.03 && !p.seat_id) {
                    rem.movingUntil = now + 700;
                }
                rem.targetX = p.x;
                rem.targetZ = p.z;
                rem.targetRotY = p.rot_y;

                const dist = Math.hypot(rem.targetX - rem.x, rem.targetZ - rem.z);
                if (dist > 9 || dist < 0.01) {
                    rem.x = rem.targetX;
                    rem.z = rem.targetZ;
                } else {
                    rem.x += (rem.targetX - rem.x) * remoteSmooth;
                    rem.z += (rem.targetZ - rem.z) * remoteSmooth;
                }
                rem.mesh.visible = true;
                rem.rotY += shortestAngleDiff(rem.rotY, rem.targetRotY) * rotSmooth;

                const remMoving = !p.seat_id && (now < rem.movingUntil || dist > 0.04);
                if (remMoving) rem.walkPhase += dt * 14.5;

                const remOnStage = p.room_slug === 'panggung';
                rem.mesh.position.set(rem.x, p.seat_id ? 0.14 : (remOnStage ? 0.98 : 0), rem.z);
                rem.mesh.rotation.y = rem.rotY;
                updateSchoolAvatarPose(rem.mesh, {
                    moving: remMoving,
                    walkPhase: rem.walkPhase,
                    sitting: Boolean(p.seat_id),
                    handRaised: Boolean(p.hand_raised),
                    speaking: Boolean(p.mic_on),
                    nowMs,
                });

                proj.set(rem.x, p.seat_id ? 2.05 : (remOnStage ? 3.1 : 2.15), rem.z).project(camera);
                rem.lbl.wrap.style.display = proj.z < 1 ? 'flex' : 'none';
                rem.lbl.wrap.style.left = `${(proj.x * 0.5 + 0.5) * w}px`;
                rem.lbl.wrap.style.top = `${(-proj.y * 0.5 + 0.5) * h}px`;
                const remLblText = `${p.hand_raised ? '✋ ' : ''}${p.name}${p.mic_on ? ' 🎙️' : ''}`;
                setLabelData(rem.lbl, remLblText, p.chat_message || '');
            });

            remoteActors.forEach((rem, uid) => {
                if (now - rem.lastSeenAt > 10000) {
                    scene.remove(rem.mesh);
                    rem.lbl.wrap.remove();
                    remoteActors.delete(uid);
                }
            });

            campus.drawMinimap(mCtx, localActor.x, localActor.z, participantsRef.current, meUser.id);
            renderer.render(scene, camera);
        }

        pushUiSnapshot();
        animate();

        return () => {
            cancelAnimationFrame(rafId);
            syncDisposed = true;
            bc?.close();
            if (syncTimer) clearTimeout(syncTimer);
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
            window.removeEventListener('resize', onResize);
            window.removeEventListener('pointermove', onWindowPointerMove);
            window.removeEventListener('pointerup', onWindowPointerUp);
            renderer.domElement.removeEventListener('pointerdown', onCanvasPointerDown);
            renderer.domElement.removeEventListener('click', onCanvasClick);
            joystickZone?.removeEventListener('pointerdown', onJoyDown);
            joystickZone?.removeEventListener('pointermove', onJoyMove);
            joystickZone?.removeEventListener('pointerup', onJoyUp);
            joystickZone?.removeEventListener('pointercancel', resetJoystick);
            renderer.dispose();
        };
    }, [meUser.id]);

    async function handleToggleDoor(slug) {
        const res = await fetch(`/space/rooms/${slug}/toggle-door`, {
            method: 'POST',
            headers: csrfHeaders(),
        });
        if (res.ok) {
            const data = await res.json();
            setRoomsState((prev) => ({
                ...prev,
                [slug]: { ...prev[slug], door_locked: data.room.door_locked },
            }));
        }
    }

    async function handleToggleStudentMic(userId) {
        const res = await fetch(`/space/students/${userId}/toggle-mic`, {
            method: 'POST',
            headers: csrfHeaders(),
        });
        if (res.ok) {
            const data = await res.json();
            setParticipantsState((prev) =>
                prev.map((p) =>
                    p.user_id === userId
                        ? { ...p, mic_allowed: data.mic_allowed, mic_on: data.mic_allowed, hand_raised: false }
                        : p
                )
            );
        }
    }

    async function handleSendChat(e) {
        e.preventDefault();
        const msg = chatInput.trim();
        if (!msg) return;

        apiRef.current.showLocalChat?.(msg);
        setChatInput('');
        setChatOpen(false);

        try {
            const res = await fetch('/space/chat', {
                method: 'POST',
                headers: csrfHeaders(),
                body: JSON.stringify({ message: msg }),
            });
            if (!res.ok) {
                setNotice(`⚠️ Gagal kirim chat (${res.status})`);
                setTimeout(() => setNotice(null), 2500);
            }
        } catch {
            setNotice('⚠️ Koneksi terputus saat kirim chat');
            setTimeout(() => setNotice(null), 2500);
        }
    }

    const sameRoomParticipants = participantsState.filter((p) => p.room_slug === uiState.room);
    const activeSpeakers = sameRoomParticipants.filter((p) => p.user_id !== meUser.id && p.mic_on);
    const canSpeakNow = isGuruOrAdmin || !uiState.isTeacherRoom || uiState.micAllowed;
    const isPublishing = canSpeakNow && uiState.micOn;
    const pubCount = isPublishing ? 1 : 0;
    const subCount = activeSpeakers.length;
    const estKbps = pubCount * 32 + subCount * 32;
    const currentRoomHasDoor = Boolean(roomsState?.[uiState.room]);

    return (
        <div className={isSiswa ? 'flex h-[100dvh] flex-col overflow-hidden bg-zinc-100' : 'min-h-screen bg-zinc-100 flex flex-col'}>
            <Head title="SMPN 1 Cipanas — Virtual Space" />

            <style>{`
                .room-tag {
                    position: absolute;
                    transform: translate(-50%, -50%);
                    background: rgba(255, 255, 255, 0.88);
                    color: #09090B;
                    border: 1px solid rgba(9, 9, 11, 0.16);
                    border-radius: 5px;
                    padding: 1px 6px;
                    font-size: 10px;
                    font-weight: 700;
                    white-space: nowrap;
                    pointer-events: none;
                }
                .char-wrap {
                    position: absolute;
                    transform: translate(-50%, -100%);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 5px;
                    pointer-events: none;
                    z-index: 15;
                }
                .chat-bubble {
                    position: relative;
                    max-width: 210px;
                    background: #FFFFFF;
                    color: #09090B;
                    border: 1.5px solid #09090B;
                    border-radius: 11px;
                    padding: 5px 10px;
                    font-size: 12px;
                    font-weight: 600;
                    line-height: 1.3;
                    word-break: break-word;
                    text-align: center;
                    box-shadow: 0 4px 14px rgba(0,0,0,0.18);
                }
                .chat-bubble::after {
                    content: '';
                    position: absolute;
                    left: 50%;
                    bottom: -5px;
                    transform: translateX(-50%) rotate(45deg);
                    width: 8px;
                    height: 8px;
                    background: #FFFFFF;
                    border-right: 1.5px solid #09090B;
                    border-bottom: 1.5px solid #09090B;
                }
                .char-label {
                    background: rgba(255, 255, 255, 0.94);
                    color: #021A54;
                    border: 1px solid #CBD5E1;
                    border-radius: 6px;
                    padding: 2px 7px;
                    font-size: 11px;
                    font-weight: 700;
                    white-space: nowrap;
                    box-shadow: 0 2px 6px rgba(2,26,84,0.12);
                }
                .char-label.me { background: #09090B; color: #fff; border-color: #09090B; }
            `}</style>

            {!isSiswa && (
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-white px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                            ● SMPN 1 CIPANAS 3D
                        </span>
                        <strong className="text-sm">{meUser.name}</strong>
                    </div>
                    <div className="flex items-center gap-2">
                        <select
                            className="h-8 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-semibold"
                            defaultValue=""
                            onChange={(e) => {
                                if (e.target.value) {
                                    apiRef.current.teleport?.(e.target.value);
                                    e.target.value = '';
                                }
                            }}
                        >
                            <option value="">📍 Lompat ke Ruangan...</option>
                            {buildingsList.map((b) => (
                                <option key={b.slug} value={b.slug}>
                                    {b.name}
                                </option>
                            ))}
                        </select>
                        {meUser.role === 'admin' && (
                            <Link href="/admin/dashboard" className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-zinc-50">
                                ← Admin
                            </Link>
                        )}
                        <button
                            onClick={() => router.post('/logout')}
                            className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-zinc-50 cursor-pointer"
                        >
                            Keluar
                        </button>
                    </div>
                </header>
            )}

            <main className={isSiswa ? 'relative flex-1 overflow-hidden' : 'mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-3.5 p-3.5 lg:grid-cols-[1fr_320px]'}>
                <section className={isSiswa ? 'relative h-full w-full' : 'relative flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white'}>
                    {/* Top Status Bar */}
                    {isSiswa ? (
                        <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5">
                            <span className="rounded-full border border-zinc-200/90 bg-white/90 px-3 py-1 text-xs font-semibold text-zinc-900 shadow-sm backdrop-blur">
                                {notice || `📍 ${uiState.roomName}`}
                            </span>
                            {autoplayBlocked && (
                                <button
                                    type="button"
                                    onClick={() => sfuClientRef.current?.unlockAudio()}
                                    className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 shadow-sm cursor-pointer animate-pulse"
                                >
                                    🔊 Aktifkan
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => router.post('/logout')}
                                title="Keluar"
                                className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-200/90 bg-white/90 text-xs text-zinc-600 shadow-sm backdrop-blur cursor-pointer hover:bg-red-50 hover:text-red-600"
                            >
                                ⏻
                            </button>
                        </div>
                    ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs">
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded-full border border-pink-200 bg-pink-50 px-2.5 py-0.5 font-semibold text-zinc-900">
                                    {notice || `Lokasi: ${uiState.roomName}`}
                                </span>
                                <span className="rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 font-semibold">
                                    {uiState.room === 'panggung' ? '📢 Siaran ke Lapangan SATRIA' : (uiState.inFps ? '👁️ Mode FPS' : '🗺️ Mode 3D Map')}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setSfuOpen((v) => !v)}
                                    className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700 cursor-pointer"
                                >
                                    ☁️ SFU: {pubCount}↑ {subCount}↓
                                </button>
                                {autoplayBlocked && (
                                    <button
                                        type="button"
                                        onClick={() => sfuClientRef.current?.unlockAudio()}
                                        className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 font-bold text-amber-900 cursor-pointer animate-pulse"
                                    >
                                        🔊 Aktifkan Suara
                                    </button>
                                )}
                            </div>
                            <span className="hidden text-[11px] text-zinc-500 sm:inline">
                                WASD / Tap Lantai • Geser layar untuk lihat sekitar (FPS)
                            </span>
                        </div>
                    )}

                    {/* SFU Popover */}
                    {sfuOpen && (
                        <div className="absolute top-12 left-2.5 z-30 w-64 rounded-xl border border-zinc-200 bg-white/95 p-3 text-xs shadow-lg backdrop-blur">
                            <div className="mb-2 flex items-center justify-between">
                                <strong>☁️ Cloudflare Realtime (SFU)</strong>
                                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                    {sfuConfigured ? 'Live SFU' : 'Simulasi'}
                                </span>
                            </div>
                            <div className="space-y-1 text-[11px]">
                                <div className="flex justify-between"><span>Session</span><span className="font-mono">{sfuSessionId || '...'}</span></div>
                                <div className="flex justify-between"><span>Room</span><span className="font-mono">space:{uiState.room}</span></div>
                                <div className="flex justify-between"><span>Push / Pull</span><span>{pubCount}↑ / {subCount}↓</span></div>
                                <div className="flex justify-between"><span>Est. BW</span><span>~{estKbps} kbps</span></div>
                                {sfuError && <p className="mt-1 rounded bg-red-50 p-1.5 text-[10px] text-red-700">{sfuError}</p>}
                            </div>
                        </div>
                    )}

                    {/* 3D Viewport */}
                    <div className={isSiswa ? 'relative h-full w-full touch-none bg-[#CBE4F9]' : 'relative h-[540px] w-full touch-none bg-[#CBE4F9]'}>
                        <div ref={containerRef} className="h-full w-full cursor-pointer touch-none" />
                        <div ref={labelsRef} className="pointer-events-none absolute inset-0 overflow-hidden" />

                        <canvas
                            ref={minimapRef}
                            width={170}
                            height={220}
                            className="pointer-events-none absolute top-2.5 right-2.5 h-[135px] w-[104px] rounded-lg border border-zinc-900/80 bg-white/92 shadow-sm sm:h-[200px] sm:w-[155px]"
                        />

                        <div
                            ref={joystickZoneRef}
                            className="absolute bottom-3 left-3 z-20 flex h-[84px] w-[84px] touch-none select-none items-center justify-center rounded-full border-2 border-white/80 bg-zinc-950/20 backdrop-blur-xs"
                        >
                            <div
                                ref={joystickKnobRef}
                                className="pointer-events-none h-9 w-9 rounded-full border-2 border-zinc-950 bg-white/95 shadow-md"
                            />
                        </div>
                    </div>

                    {/* Loudspeaker Menu */}
                    {speakerMenuOpen && (
                        <div
                            className={`absolute z-30 w-52 rounded-2xl border border-zinc-200 bg-white/95 p-1.5 text-xs shadow-xl backdrop-blur ${
                                isSiswa ? 'right-3 bottom-16' : 'bottom-16 left-3'
                            }`}
                        >
                            <div className="px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-zinc-400">
                                Output Suara (HP)
                            </div>
                            {[
                                { id: 'loudspeaker', icon: '🔊', label: 'Loudspeaker (Keras)', sub: 'Speaker HP + Boost' },
                                { id: 'normal', icon: '🎧', label: 'Normal / Earphone', sub: 'Volume standar' },
                                { id: 'mute', icon: '🔇', label: 'Matikan Suara', sub: 'Bisukan suara masuk' },
                            ].map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => {
                                        sfuClientRef.current?.setSpeakerMode(opt.id);
                                        setSpeakerMode(opt.id);
                                        setSpeakerMenuOpen(false);
                                    }}
                                    className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left cursor-pointer transition-colors ${
                                        speakerMode === opt.id ? 'bg-zinc-900 text-white' : 'text-zinc-900 hover:bg-zinc-100'
                                    }`}
                                >
                                    <span className="text-base">{opt.icon}</span>
                                    <div className="leading-tight">
                                        <div className="font-semibold">{opt.label}</div>
                                        <div className={`text-[10px] ${speakerMode === opt.id ? 'text-zinc-300' : 'text-zinc-500'}`}>{opt.sub}</div>
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Floating Chat Bar */}
                    {chatOpen && (
                        <form
                            onSubmit={handleSendChat}
                            className={`absolute z-30 flex items-center gap-1.5 rounded-2xl border border-zinc-200 bg-white/95 p-1.5 shadow-xl backdrop-blur ${
                                isSiswa ? 'right-3 bottom-16 w-[calc(100%-24px)] max-w-xs' : 'bottom-16 left-3 w-80'
                            }`}
                        >
                            <input
                                ref={chatInputRef}
                                type="text"
                                maxLength={140}
                                value={chatInput}
                                onChange={(e) => setChatInput(e.target.value)}
                                placeholder="Ketik pesan chat..."
                                className="h-9 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-900 focus:border-zinc-900 focus:bg-white focus:outline-none"
                                autoFocus
                            />
                            <button type="submit" className="h-9 rounded-xl bg-zinc-900 px-3 text-xs font-semibold text-white cursor-pointer hover:bg-zinc-800">
                                Kirim
                            </button>
                        </form>
                    )}

                    {/* Controls Dock */}
                    {isSiswa ? (
                        <div className="absolute right-3 bottom-3 z-20 flex items-center gap-1.5 rounded-2xl border border-zinc-200/90 bg-white/92 p-1.5 shadow-lg backdrop-blur">
                            <button
                                type="button"
                                disabled={!canSpeakNow}
                                onClick={() => apiRef.current.toggleMic?.()}
                                title="Mic ON / OFF"
                                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border text-base cursor-pointer disabled:opacity-45 ${
                                    canSpeakNow && uiState.micOn ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white text-zinc-900'
                                }`}
                            >
                                {canSpeakNow ? '🎙️' : '🔒'}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setSpeakerMenuOpen((v) => !v);
                                    setChatOpen(false);
                                }}
                                title="Output Suara / Loudspeaker"
                                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border text-base cursor-pointer ${
                                    speakerMode === 'loudspeaker'
                                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                        : speakerMode === 'mute'
                                          ? 'border-red-200 bg-red-50 text-red-700'
                                          : 'border-zinc-200 bg-white text-zinc-900'
                                }`}
                            >
                                {speakerMode === 'loudspeaker' ? '🔊' : speakerMode === 'normal' ? '🎧' : '🔇'}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setChatOpen((v) => !v);
                                    setSpeakerMenuOpen(false);
                                }}
                                title="Chat"
                                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border text-base cursor-pointer ${
                                    chatOpen ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white text-zinc-900'
                                }`}
                            >
                                💬
                            </button>
                            <button
                                type="button"
                                onClick={() => setAlwaysFps((v) => !v)}
                                title="Mode FPS Dari Awal"
                                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border text-base cursor-pointer ${
                                    alwaysFps ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white text-zinc-900'
                                }`}
                            >
                                🎮
                            </button>
                            {uiState.isTeacherRoom && (
                                <button
                                    type="button"
                                    onClick={() => apiRef.current.toggleHand?.()}
                                    title="Angkat Tangan"
                                    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border text-base cursor-pointer ${
                                        uiState.handRaised ? 'border-pink-400 bg-pink-200' : 'border-zinc-200 bg-white'
                                    }`}
                                >
                                    ✋
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => apiRef.current.toggleSit?.()}
                                title="Duduk / Berdiri"
                                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border text-base cursor-pointer ${
                                    uiState.seatId ? 'border-blue-300 bg-blue-50 text-blue-900' : 'border-zinc-200 bg-white text-zinc-900'
                                }`}
                            >
                                🪑
                            </button>
                        </div>
                    ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-white p-2.5">
                            <div className="flex flex-wrap gap-1.5">
                                <button
                                    type="button"
                                    disabled={!canSpeakNow}
                                    onClick={() => apiRef.current.toggleMic?.()}
                                    className={`inline-flex items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45 ${
                                        canSpeakNow && uiState.micOn ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white text-zinc-900'
                                    }`}
                                >
                                    {canSpeakNow ? (uiState.micOn ? '🎙️ Mic: ON' : '🎙️ Mic: OFF') : '🔒 Terkunci'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSpeakerMenuOpen((v) => !v);
                                        setChatOpen(false);
                                    }}
                                    className="inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                                >
                                    {speakerMode === 'loudspeaker' ? '🔊 Loudspeaker' : speakerMode === 'normal' ? '🎧 Earphone' : '🔇 Mute'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setChatOpen((v) => !v);
                                        setSpeakerMenuOpen(false);
                                    }}
                                    className={`inline-flex items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                                        chatOpen ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white text-zinc-900'
                                    }`}
                                >
                                    💬 Chat
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setAlwaysFps((v) => !v)}
                                    className={`inline-flex items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                                        alwaysFps ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white text-zinc-900'
                                    }`}
                                >
                                    {alwaysFps ? '🎮 FPS: ON' : '🎮 FPS: Auto'}
                                </button>
                                {currentRoomHasDoor && (
                                    <button
                                        type="button"
                                        onClick={() => handleToggleDoor(uiState.room)}
                                        className={`inline-flex items-center rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                                            roomsState?.[uiState.room]?.door_locked
                                                ? 'border-red-200 bg-red-50 text-red-700'
                                                : 'border-zinc-200 bg-white hover:bg-zinc-50'
                                        }`}
                                    >
                                        {roomsState?.[uiState.room]?.door_locked ? '🔒 Buka Pintu' : '🔓 Tutup Pintu'}
                                    </button>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                <button type="button" onClick={() => apiRef.current.teleport?.('lapangan')} className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold cursor-pointer">
                                    🏀 Lapangan
                                </button>
                                <button type="button" onClick={() => apiRef.current.teleport?.('panggung')} className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold cursor-pointer">
                                    🎤 Panggung
                                </button>
                                <button type="button" onClick={() => apiRef.current.teleport?.('media-center')} className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold cursor-pointer">
                                    🎬 Media
                                </button>
                                <button type="button" onClick={() => apiRef.current.teleport?.('ruang-passus')} className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold cursor-pointer">
                                    🏆 PASSUS
                                </button>
                            </div>
                        </div>
                    )}
                </section>

                {/* Teacher Sidebar */}
                {!isSiswa && (
                    <aside className="flex flex-col gap-3">
                        <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
                            <div className="mb-2 flex items-center justify-between">
                                <h3 className="text-xs font-bold">☁️ Cloudflare Realtime (SFU)</h3>
                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                    {sfuConfigured ? 'Connected' : 'Simulasi'}
                                </span>
                            </div>
                            <div className="space-y-1 text-xs text-zinc-600">
                                <div className="flex justify-between"><span>Session</span><span className="font-mono text-[11px]">{sfuSessionId || '...'}</span></div>
                                <div className="flex justify-between"><span>Room</span><span className="font-mono text-[11px]">{uiState.room}</span></div>
                                <div className="flex justify-between"><span>Push / Pull</span><span>{pubCount}↑ / {subCount}↓</span></div>
                                <div className="flex justify-between"><span>Est. Bandwidth</span><span>~{estKbps} kbps</span></div>
                            </div>
                        </div>

                        <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
                            <h3 className="mb-2 text-xs font-bold">👥 Penghuni {uiState.roomName} ({sameRoomParticipants.length})</h3>
                            <div className="flex max-h-80 flex-col gap-1.5 overflow-y-auto">
                                {sameRoomParticipants.map((p) => (
                                    <div
                                        key={p.user_id}
                                        className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs ${
                                            p.hand_raised ? 'border-pink-300 bg-pink-50' : 'border-zinc-200'
                                        }`}
                                    >
                                        <div>
                                            <div className="font-semibold">
                                                {p.hand_raised ? '✋ ' : ''}{p.name} {p.mic_on ? '🎙️' : ''}
                                            </div>
                                            <div className="text-[11px] text-zinc-500">
                                                {p.role === 'guru' ? 'Pengajar' : p.mic_allowed ? 'Diizinkan' : p.seat_id ? `Kursi #${p.seat_id}` : 'Berdiri'}
                                            </div>
                                            {p.chat_message && (
                                                <div className="mt-0.5 text-[11px] font-medium text-zinc-800">
                                                    💬 {p.chat_message}
                                                </div>
                                            )}
                                        </div>
                                        {p.role === 'siswa' && (
                                            <button
                                                type="button"
                                                onClick={() => handleToggleStudentMic(p.user_id)}
                                                className={`rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                                                    p.mic_allowed ? 'border-red-200 bg-red-50 text-red-700' : 'border-pink-300 bg-pink-200 text-zinc-900'
                                                }`}
                                            >
                                                {p.mic_allowed ? 'Kunci' : 'Izinkan'}
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </aside>
                )}
            </main>
        </div>
    );
}
