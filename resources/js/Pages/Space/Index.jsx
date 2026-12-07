import { Head, Link, router, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CloudflareSfuAudioClient } from '../../lib/cloudflareSfu';

const ROOMS_META = {
    kelas: {
        name: 'Ruang Kelas (40 Kursi)',
        capacity: 40,
        stage: { minX: -20, maxX: -10, minZ: -13.2, maxZ: -9.8 },
    },
    media: {
        name: 'Ruang Media (20 Kursi)',
        capacity: 20,
        stage: { minX: 10, maxX: 20, minZ: -13.2, maxZ: -10.2 },
    },
    hall: { name: 'Koridor Sekolah', capacity: 0 },
    yard: { name: 'Halaman Sekolah', capacity: 0 },
};

function csrfHeaders() {
    const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
    return {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-CSRF-TOKEN': token,
    };
}

function getRoomOfCoord(x, z) {
    if (x < -4 && z <= 6) return 'kelas';
    if (x > 4 && z <= 6) return 'media';
    if (x >= -4 && x <= 4 && z <= 7.5) return 'hall';
    return 'yard';
}

function isInStageCoord(x, z) {
    const rm = getRoomOfCoord(x, z);
    if (rm !== 'kelas' && rm !== 'media') return false;
    const st = ROOMS_META[rm].stage;
    return x >= st.minX && x <= st.maxX && z >= st.minZ && z <= st.maxZ;
}

export default function SpaceIndex({ rooms: initialRooms, participants: initialParticipants, sfuConfigured }) {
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
    const [sfuSessionId, setSfuSessionId] = useState(null);
    const [sfuOpen, setSfuOpen] = useState(false);
    const [sfuError, setSfuError] = useState(null);
    const [autoplayBlocked, setAutoplayBlocked] = useState(false);
    const [notice, setNotice] = useState(null);

    const [uiState, setUiState] = useState({
        room: isGuruOrAdmin ? 'kelas' : 'yard',
        seatId: null,
        micOn: isGuruOrAdmin,
        micAllowed: isGuruOrAdmin,
        handRaised: false,
        inStage: false,
        filledSeats: 0,
    });

    const roomsRef = useRef(initialRooms);
    const participantsRef = useRef(initialParticipants);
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
        const client = new CloudflareSfuAudioClient({
            userId: meUser.id,
            onStatusChange: ({ sessionId, micError, autoplayBlocked: blocked }) => {
                if (sessionId) {
                    sfuSessionRef.current = sessionId;
                    setSfuSessionId(sessionId);
                }
                if (micError !== undefined) setSfuError(micError);
                if (blocked !== undefined) setAutoplayBlocked(blocked);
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
        const canSpeakNow = isGuruOrAdmin || uiState.room === 'hall' || uiState.room === 'yard' || uiState.inStage || uiState.micAllowed;
        sfuClientRef.current?.setMicEnabled(Boolean(canSpeakNow && uiState.micOn));
    }, [uiState.micOn, uiState.room, uiState.inStage, uiState.micAllowed, isGuruOrAdmin]);

    useEffect(() => {
        const speakersInRoom = participantsState.filter(
            (p) => p.user_id !== meUser.id && p.room_slug === uiState.room && p.mic_on
        );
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

        const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 150);
        camera.position.set(0, 16, 22);

        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        scene.add(new THREE.AmbientLight(0xffffff, 0.82));
        const sun = new THREE.DirectionalLight(0xffffff, 0.9);
        sun.position.set(16, 28, 18);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        sun.shadow.camera.left = -30;
        sun.shadow.camera.right = 30;
        sun.shadow.camera.top = 22;
        sun.shadow.camera.bottom = -22;
        scene.add(sun);

        // Ground & Floors
        const grass = new THREE.Mesh(
            new THREE.PlaneGeometry(60, 36),
            new THREE.MeshStandardMaterial({ color: '#BBF7D0', roughness: 0.95 })
        );
        grass.rotation.x = -Math.PI / 2;
        grass.position.set(0, -0.02, 0.5);
        grass.receiveShadow = true;
        scene.add(grass);

        const indoorFloor = new THREE.Mesh(
            new THREE.PlaneGeometry(52, 20),
            new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.85 })
        );
        indoorFloor.rotation.x = -Math.PI / 2;
        indoorFloor.position.set(0, 0, -4);
        indoorFloor.receiveShadow = true;
        scene.add(indoorFloor);

        const hallFloor = new THREE.Mesh(
            new THREE.PlaneGeometry(8, 21.5),
            new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.85 })
        );
        hallFloor.rotation.x = -Math.PI / 2;
        hallFloor.position.set(0, 0.01, -3.25);
        hallFloor.receiveShadow = true;
        scene.add(hallFloor);

        const pathMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(6, 9),
            new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.9 })
        );
        pathMesh.rotation.x = -Math.PI / 2;
        pathMesh.position.set(0, 0.01, 10.5);
        pathMesh.receiveShadow = true;
        scene.add(pathMesh);

        // Walls
        const wallColliders = [];
        const wallMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.7 });
        function addWall(x, z, w, d, h = 2.5) {
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
            mesh.position.set(x, h / 2, z);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            scene.add(mesh);
            wallColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
        }

        addWall(0, -14.2, 52.4, 0.4);
        addWall(-26.2, -4, 0.4, 20.4);
        addWall(26.2, -4, 0.4, 20.4);
        addWall(-14.5, 6.2, 23.4, 0.4);
        addWall(14.5, 6.2, 23.4, 0.4);
        addWall(-4, -7.75, 0.35, 12.5);
        addWall(-4, 4.1, 0.35, 4.2);
        addWall(4, -7.75, 0.35, 12.5);
        addWall(4, 4.1, 0.35, 4.2);

        // 3D Doors
        const doors = {
            kelas: { x: -4, z: 0.25, w: 0.35, d: 3.5, pivotX: -4, pivotZ: -1.5, group: null, panel: null },
            media: { x: 4, z: 0.25, w: 0.35, d: 3.5, pivotX: 4, pivotZ: -1.5, group: null, panel: null },
        };
        Object.entries(doors).forEach(([key, d]) => {
            const pivot = new THREE.Group();
            pivot.position.set(d.pivotX, 0, d.pivotZ);
            const panel = new THREE.Mesh(
                new THREE.BoxGeometry(0.28, 2.4, d.d),
                new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.5 })
            );
            panel.position.set(0, 1.2, d.d / 2);
            panel.castShadow = true;
            panel.receiveShadow = true;
            pivot.add(panel);
            scene.add(pivot);
            d.group = pivot;
            d.panel = panel;
        });

        // Seats
        const seats = [];
        let nextSeatId = 1;

        // Ruang Kelas (40 seats: 5 rows x 8 cols)
        const kCarpet = new THREE.Mesh(
            new THREE.PlaneGeometry(11, 3.4),
            new THREE.MeshStandardMaterial({ color: '#FFE4F0', roughness: 0.85 })
        );
        kCarpet.rotation.x = -Math.PI / 2;
        kCarpet.position.set(-15, 0.02, -11.5);
        kCarpet.receiveShadow = true;
        scene.add(kCarpet);

        const board = new THREE.Mesh(
            new THREE.BoxGeometry(7.2, 1.6, 0.14),
            new THREE.MeshStandardMaterial({ color: '#021A54', roughness: 0.4 })
        );
        board.position.set(-15, 1.45, -13.9);
        scene.add(board);

        const tDesk = new THREE.Mesh(
            new THREE.BoxGeometry(2.2, 0.72, 0.9),
            new THREE.MeshStandardMaterial({ color: '#94A3B8' })
        );
        tDesk.position.set(-9.8, 0.36, -11.8);
        tDesk.castShadow = true;
        scene.add(tDesk);

        const colXs = [-22.5, -20.5, -18.5, -16.5, -13.5, -11.5, -9.5, -7.5];
        const rowZs = [-7.0, -4.5, -2.0, 0.5, 3.0];
        rowZs.forEach((sz) => {
            colXs.forEach((sx) => {
                const desk = new THREE.Mesh(
                    new THREE.BoxGeometry(1.3, 0.62, 0.65),
                    new THREE.MeshStandardMaterial({ color: '#CBD5E1' })
                );
                desk.position.set(sx, 0.31, sz - 0.62);
                desk.castShadow = true;
                scene.add(desk);

                const chair = new THREE.Mesh(
                    new THREE.BoxGeometry(0.78, 0.38, 0.78),
                    new THREE.MeshStandardMaterial({ color: '#FFCEE3' })
                );
                chair.position.set(sx, 0.19, sz);
                chair.castShadow = true;
                chair.userData = { seatId: nextSeatId };
                scene.add(chair);

                seats.push({ id: nextSeatId++, room: 'kelas', x: sx, z: sz, rotY: Math.PI, mesh: chair });
            });
        });

        // Ruang Media (20 seats around 1 circular table)
        const mCarpet = new THREE.Mesh(
            new THREE.PlaneGeometry(10, 3.0),
            new THREE.MeshStandardMaterial({ color: '#DBEAFE', roughness: 0.85 })
        );
        mCarpet.rotation.x = -Math.PI / 2;
        mCarpet.position.set(15, 0.02, -11.7);
        mCarpet.receiveShadow = true;
        scene.add(mCarpet);

        const mediaScreen = new THREE.Mesh(
            new THREE.BoxGeometry(8.5, 2.0, 0.16),
            new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.3 })
        );
        mediaScreen.position.set(15, 1.55, -13.9);
        scene.add(mediaScreen);

        const outerTable = new THREE.Mesh(
            new THREE.CylinderGeometry(5.3, 5.3, 0.68, 40),
            new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.6 })
        );
        outerTable.position.set(15, 0.34, -2.5);
        outerTable.castShadow = true;
        outerTable.receiveShadow = true;
        scene.add(outerTable);

        const innerHub = new THREE.Mesh(
            new THREE.CylinderGeometry(2.4, 2.4, 0.72, 32),
            new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.4 })
        );
        innerHub.position.set(15, 0.36, -2.5);
        scene.add(innerHub);

        wallColliders.push({ minX: 15 - 5.1, maxX: 15 + 5.1, minZ: -2.5 - 5.1, maxZ: -2.5 + 5.1 });

        for (let i = 0; i < 20; i++) {
            const angle = (i / 20) * Math.PI * 2;
            const sx = 15 + Math.cos(angle) * 6.2;
            const sz = -2.5 + Math.sin(angle) * 6.2;
            const rotY = Math.atan2(15 - sx, -2.5 - sz);

            const chair = new THREE.Mesh(
                new THREE.BoxGeometry(0.8, 0.38, 0.8),
                new THREE.MeshStandardMaterial({ color: '#93C5FD' })
            );
            chair.position.set(sx, 0.19, sz);
            chair.rotation.y = rotY;
            chair.castShadow = true;
            chair.userData = { seatId: nextSeatId };
            scene.add(chair);

            seats.push({ id: nextSeatId++, room: 'media', x: sx, z: sz, rotY, mesh: chair });
        }

        // Courtyard Trees
        [[-18, 10.5], [-9, 12.0], [9, 12.0], [18, 10.5]].forEach(([tx, tz]) => {
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.32, 1.2, 6), new THREE.MeshStandardMaterial({ color: '#92400E' }));
            trunk.position.set(tx, 0.6, tz);
            trunk.castShadow = true;
            const leaves = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.4, 7), new THREE.MeshStandardMaterial({ color: '#16A34A' }));
            leaves.position.set(tx, 2.2, tz);
            leaves.castShadow = true;
            scene.add(trunk, leaves);
        });

        function createAvatar(bodyColor) {
            const g = new THREE.Group();
            const ring = new THREE.Mesh(
                new THREE.RingGeometry(0.65, 0.8, 28),
                new THREE.MeshBasicMaterial({ color: '#12B76A', side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
            );
            ring.rotation.x = -Math.PI / 2;
            ring.position.y = 0.04;
            ring.visible = false;
            g.add(ring);

            const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor || '#FF85BB', roughness: 0.5 });
            const bellyMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.6 });
            const eyeMat = new THREE.MeshStandardMaterial({ color: '#09090B' });

            const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.85, 0.65), bodyMat);
            body.position.y = 0.75;
            body.castShadow = true;
            const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.55, 0.78), bodyMat);
            head.position.set(0, 1.35, 0.12);
            head.castShadow = true;
            const belly = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.1), bellyMat);
            belly.position.set(0, 0.72, 0.34);
            const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.08), eyeMat);
            eyeL.position.set(-0.18, 1.42, 0.51);
            const eyeR = eyeL.clone();
            eyeR.position.x = 0.18;
            const footL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.34), bodyMat);
            footL.position.set(-0.2, 0.16, 0.05);
            const footR = footL.clone();
            footR.position.x = 0.2;

            g.add(body, head, belly, eyeL, eyeR, footL, footR);
            g.userData = { ring, footL, footR };
            scene.add(g);
            return g;
        }

        const localActor = {
            user_id: meUser.id,
            name: meUser.name,
            role: meUser.role,
            color: meUser.avatar_color || '#FF85BB',
            x: isGuruOrAdmin ? -15 : 0,
            z: isGuruOrAdmin ? -11.5 : 10.5,
            rotY: isGuruOrAdmin ? 0 : Math.PI,
            seatId: null,
            pendingSeatId: null,
            targetX: null,
            targetZ: null,
            micOn: isGuruOrAdmin,
            micAllowed: isGuruOrAdmin,
            handRaised: false,
            walkPhase: 0,
            mesh: createAvatar(meUser.avatar_color || '#FF85BB'),
            labelEl: document.createElement('div'),
        };
        localActor.labelEl.className = 'char-label me';
        labelsLayer.appendChild(localActor.labelEl);

        const remoteActors = new Map();

        function collidesWall(nx, nz) {
            const pad = 0.45;
            if (nx < -25.6 || nx > 25.6 || nz < -13.6 || nz > 14.6) return true;
            if (wallColliders.some((w) => nx + pad > w.minX && nx - pad < w.maxX && nz + pad > w.minZ && nz - pad < w.maxZ)) {
                return true;
            }
            for (const key of ['kelas', 'media']) {
                const d = doors[key];
                const locked = Boolean(roomsRef.current?.[key]?.door_locked);
                if (locked && nx + pad > d.x - d.w / 2 && nx - pad < d.x + d.w / 2 && nz + pad > d.z - d.d / 2 && nz - pad < d.z + d.d / 2) {
                    return true;
                }
            }
            return false;
        }

        function canLocalSpeak() {
            const rm = getRoomOfCoord(localActor.x, localActor.z);
            if (isGuruOrAdmin) return true;
            if (rm === 'hall' || rm === 'yard') return true;
            return isInStageCoord(localActor.x, localActor.z) || localActor.micAllowed;
        }

        function pushUiSnapshot() {
            const rm = getRoomOfCoord(localActor.x, localActor.z);
            const occupiedSet = new Set(participantsRef.current.map((p) => p.seat_id).filter(Boolean));
            if (localActor.seatId) occupiedSet.add(localActor.seatId);
            const roomSeats = seats.filter((s) => s.room === rm);
            const filledSeats = roomSeats.filter((s) => occupiedSet.has(s.id)).length;

            setUiState({
                room: rm,
                seatId: localActor.seatId,
                micOn: localActor.micOn,
                micAllowed: localActor.micAllowed,
                handRaised: localActor.handRaised,
                inStage: isInStageCoord(localActor.x, localActor.z),
                filledSeats,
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
            localActor.targetX = null;
            localActor.targetZ = null;
            if (isSiswa && !localActor.micAllowed) localActor.micOn = false;
            pushUiSnapshot();
        }

        function toggleSitNearest() {
            if (isGuruOrAdmin) return;
            if (localActor.seatId) {
                const rm = getRoomOfCoord(localActor.x, localActor.z);
                standUpLocal();
                if (rm === 'media') {
                    const angle = Math.atan2(localActor.z - -2.5, localActor.x - 15);
                    localActor.x = 15 + Math.cos(angle) * 7.2;
                    localActor.z = -2.5 + Math.sin(angle) * 7.2;
                } else {
                    localActor.z += 0.9;
                }
                pushUiSnapshot();
                return;
            }
            const occupied = new Set(participantsRef.current.map((p) => p.seat_id).filter(Boolean));
            const myRoom = getRoomOfCoord(localActor.x, localActor.z);
            let nearest = null;
            let best = Infinity;
            seats.forEach((s) => {
                if (!occupied.has(s.id) && (myRoom === s.room || Math.hypot(localActor.x - s.x, localActor.z - s.z) < 6)) {
                    const d = Math.hypot(localActor.x - s.x, localActor.z - s.z);
                    if (d < best) {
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
            teleport(dest) {
                if (isSiswa && roomsRef.current?.[dest]?.door_locked) {
                    setNotice(`🔒 Pintu ${ROOMS_META[dest].name} ditutup Guru`);
                    setTimeout(() => setNotice(null), 1800);
                    return;
                }
                standUpLocal();
                localActor.pendingSeatId = null;
                localActor.targetX = null;
                localActor.targetZ = null;
                if (dest === 'yard') { localActor.x = 0; localActor.z = 10.5; }
                if (dest === 'hall') { localActor.x = 0; localActor.z = 0; }
                if (dest === 'kelas') { localActor.x = -15; localActor.z = 4.5; }
                if (dest === 'media') { localActor.x = 15; localActor.z = 4.8; }
                pushUiSnapshot();
            },
            toggleMic() {
                if (!canLocalSpeak()) return;
                localActor.micOn = !localActor.micOn;
                pushUiSnapshot();
            },
            toggleHand() {
                if (!isSiswa) return;
                localActor.handRaised = !localActor.handRaised;
                pushUiSnapshot();
            },
            toggleSit: toggleSitNearest,
            goStage() {
                const rm = getRoomOfCoord(localActor.x, localActor.z);
                standUpLocal();
                localActor.pendingSeatId = null;
                if (rm === 'media') {
                    localActor.targetX = 15;
                    localActor.targetZ = -11.5;
                } else {
                    localActor.targetX = -15;
                    localActor.targetZ = -11.5;
                }
            },
            getCurrentRoom() {
                return getRoomOfCoord(localActor.x, localActor.z);
            },
            getSideRoomForDoor() {
                const rm = getRoomOfCoord(localActor.x, localActor.z);
                if (rm === 'media' || localActor.x > 0) return 'media';
                return 'kelas';
            },
        };

        // Joystick
        const joystickZone = joystickZoneRef.current;
        const joystickKnob = joystickKnobRef.current;
        let joyActive = false;
        let joyDx = 0;
        let joyDz = 0;
        const joyMaxR = 32;

        function updateJoystick(clientX, clientY) {
            if (!joystickZone || !joystickKnob) return;
            const rect = joystickZone.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            let dx = clientX - cx;
            let dy = clientY - cy;
            const dist = Math.hypot(dx, dy);
            if (dist > joyMaxR) {
                dx = (dx / dist) * joyMaxR;
                dy = (dy / dist) * joyMaxR;
            }
            joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
            joyDx = Math.abs(dx) < 5 ? 0 : dx / joyMaxR;
            joyDz = Math.abs(dy) < 5 ? 0 : dy / joyMaxR;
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

        // Raycaster click / tap
        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();
        const onCanvasClick = (e) => {
            const rect = renderer.domElement.getBoundingClientRect();
            pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(pointer, camera);

            if (isSiswa) {
                const chairHits = raycaster.intersectObjects(seats.map((s) => s.mesh));
                if (chairHits.length > 0) {
                    const sid = chairHits[0].object.userData.seatId;
                    const seat = seats.find((s) => s.id === sid);
                    const occupied = participantsRef.current.some((p) => p.user_id !== meUser.id && p.seat_id === sid);
                    if (seat && !occupied) {
                        standUpLocal();
                        localActor.targetX = seat.x;
                        localActor.targetZ = seat.z;
                        localActor.pendingSeatId = seat.id;
                        return;
                    }
                }
            }

            const floorHits = raycaster.intersectObjects([indoorFloor, hallFloor, grass]);
            if (floorHits.length > 0) {
                const pt = floorHits[0].point;
                standUpLocal();
                localActor.pendingSeatId = null;
                localActor.targetX = Math.max(-25.5, Math.min(25.5, pt.x));
                localActor.targetZ = Math.max(-13.5, Math.min(14.5, pt.z));
            }
        };
        renderer.domElement.addEventListener('click', onCanvasClick);

        // Keyboard
        const keys = {};
        const onKeyDown = (e) => {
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

        // Sequential sync loop (350ms) so requests never pile up on mobile
        let syncDisposed = false;
        let syncTimer = null;
        async function runSync() {
            if (syncDisposed) return;
            const rm = getRoomOfCoord(localActor.x, localActor.z);
            const spk = canLocalSpeak();
            const isPub = Boolean(sfuClientRef.current?.isPublished());
            try {
                const res = await fetch('/space/sync', {
                    method: 'POST',
                    headers: csrfHeaders(),
                    body: JSON.stringify({
                        room_slug: rm,
                        x: Number(localActor.x.toFixed(2)),
                        z: Number(localActor.z.toFixed(2)),
                        rot_y: Number(localActor.rotY.toFixed(3)),
                        seat_id: localActor.seatId,
                        mic_on: spk && localActor.micOn,
                        hand_raised: localActor.handRaised,
                        sfu_session_id: sfuSessionRef.current,
                        sfu_track_name: spk && localActor.micOn && isPub ? `mic-${meUser.id}` : null,
                    }),
                });
                if (res.ok) {
                    const data = await res.json();
                    if (data?.rooms) setRoomsState(data.rooms);
                    if (data?.participants) {
                        setParticipantsState(data.participants);
                        const selfP = data.participants.find((p) => p.user_id === meUser.id);
                        if (selfP && isSiswa) {
                            localActor.micAllowed = Boolean(selfP.mic_allowed);
                            if (selfP.mic_allowed && !localActor.micOn) {
                                localActor.micOn = true;
                            }
                            pushUiSnapshot();
                        }
                    }
                }
            } catch {
                // ignore transient network errors
            } finally {
                if (!syncDisposed) {
                    syncTimer = setTimeout(runSync, 350);
                }
            }
        }
        runSync();

        function drawMinimap() {
            mCtx.clearRect(0, 0, 200, 120);
            const toMX = (x) => ((x + 27) / 54) * 200;
            const toMZ = (z) => ((z + 15) / 31) * 120;

            mCtx.fillStyle = '#DCFCE7';
            mCtx.fillRect(0, toMZ(6), 200, 120 - toMZ(6));
            mCtx.fillStyle = '#EFF6FF';
            mCtx.fillRect(toMX(-26), toMZ(-14), toMX(-4) - toMX(-26), toMZ(6) - toMZ(-14));
            mCtx.fillStyle = '#ECFDF5';
            mCtx.fillRect(toMX(4), toMZ(-14), toMX(26) - toMX(4), toMZ(6) - toMZ(-14));
            mCtx.fillStyle = '#E2E8F0';
            mCtx.fillRect(toMX(-4), toMZ(-14), toMX(4) - toMX(-4), toMZ(7.5) - toMZ(-14));

            mCtx.strokeStyle = '#60A5FA';
            mCtx.lineWidth = 2;
            mCtx.beginPath();
            mCtx.arc(toMX(15), toMZ(-2.5), 18, 0, Math.PI * 2);
            mCtx.stroke();

            mCtx.fillStyle = '#09090B';
            mCtx.font = 'bold 9px system-ui';
            mCtx.fillText('Kelas (40)', 18, 18);
            mCtx.fillText('Media (20)', 128, 18);
            mCtx.fillText('Halaman', 82, 112);

            participantsRef.current.forEach((p) => {
                if (p.user_id === meUser.id) return;
                mCtx.fillStyle = p.role === 'guru' ? '#09090B' : '#3B82F6';
                mCtx.beginPath();
                mCtx.arc(toMX(p.x), toMZ(p.z), 2.6, 0, Math.PI * 2);
                mCtx.fill();
            });

            mCtx.fillStyle = '#FF85BB';
            mCtx.beginPath();
            mCtx.arc(toMX(localActor.x), toMZ(localActor.z), 4, 0, Math.PI * 2);
            mCtx.fill();
        }

        let rafId = 0;
        let lastTime = performance.now();
        const proj = new THREE.Vector3();

        function shortestAngleDiff(current, target) {
            let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
            if (diff < -Math.PI) diff += Math.PI * 2;
            return diff;
        }

        function animate(now = performance.now()) {
            rafId = requestAnimationFrame(animate);
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;
            const smoothFactor = 1 - Math.exp(-8.5 * dt);

            // Sync 3D door visuals
            ['kelas', 'media'].forEach((key) => {
                const locked = Boolean(roomsRef.current?.[key]?.door_locked);
                const d = doors[key];
                const targetRot = locked ? 0 : (key === 'kelas' ? Math.PI * 0.48 : -Math.PI * 0.48);
                d.group.rotation.y += (targetRot - d.group.rotation.y) * 0.18;
                d.panel.material.color.set(locked ? '#B42318' : '#16A34A');
            });

            // Local Movement
            let dx = joyDx;
            let dz = joyDz;
            if (keys['w'] || keys['arrowup']) dz -= 1;
            if (keys['s'] || keys['arrowdown']) dz += 1;
            if (keys['a'] || keys['arrowleft']) dx -= 1;
            if (keys['d'] || keys['arrowright']) dx += 1;

            let moving = false;
            if (Math.abs(dx) > 0.05 || Math.abs(dz) > 0.05) {
                standUpLocal();
                localActor.pendingSeatId = null;
                localActor.targetX = null;
                localActor.targetZ = null;
                const len = Math.hypot(dx, dz);
                const speed = Math.min(1, len) * 0.14;
                const nx = localActor.x + (dx / len) * speed;
                const nz = localActor.z + (dz / len) * speed;
                if (!collidesWall(nx, localActor.z)) localActor.x = nx;
                if (!collidesWall(localActor.x, nz)) localActor.z = nz;
                localActor.rotY = Math.atan2(dx, dz);
                localActor.walkPhase += 0.28;
                moving = true;
                if (isSiswa) {
                    localActor.micOn = isInStageCoord(localActor.x, localActor.z)
                        ? true
                        : (localActor.micAllowed ? localActor.micOn : false);
                }
                pushUiSnapshot();
            } else if (localActor.targetX !== null && localActor.targetZ !== null) {
                const dist = Math.hypot(localActor.targetX - localActor.x, localActor.targetZ - localActor.z);
                if (dist < 0.16) {
                    localActor.x = localActor.targetX;
                    localActor.z = localActor.targetZ;
                    localActor.targetX = null;
                    localActor.targetZ = null;
                    if (localActor.pendingSeatId) {
                        const s = seats.find((seat) => seat.id === localActor.pendingSeatId);
                        localActor.pendingSeatId = null;
                        if (s) sitAtSeat(s);
                    } else if (isSiswa && isInStageCoord(localActor.x, localActor.z)) {
                        localActor.micOn = true;
                    }
                    pushUiSnapshot();
                } else {
                    const vx = (localActor.targetX - localActor.x) / dist;
                    const vz = (localActor.targetZ - localActor.z) / dist;
                    const nx = localActor.x + vx * 0.15;
                    const nz = localActor.z + vz * 0.15;
                    if (!collidesWall(nx, nz)) {
                        localActor.x = nx;
                        localActor.z = nz;
                    } else {
                        localActor.targetX = null;
                        localActor.targetZ = null;
                    }
                    localActor.rotY = Math.atan2(vx, vz);
                    localActor.walkPhase += 0.28;
                    moving = true;
                    pushUiSnapshot();
                }
            }

            // Camera Follow (adaptive for portrait HP)
            const isPortrait = container.clientWidth < 640;
            const targetCamPos = isPortrait
                ? new THREE.Vector3(localActor.x, 16.5, localActor.z + 15.0)
                : new THREE.Vector3(localActor.x, 14.5, localActor.z + 13.5);
            camera.position.lerp(targetCamPos, 0.08);
            camera.lookAt(localActor.x, 0.6, localActor.z - 0.5);

            // Render local avatar
            localActor.mesh.position.set(localActor.x, localActor.seatId ? 0.2 : 0, localActor.z);
            localActor.mesh.rotation.y = localActor.rotY;
            const { ring, footL, footR } = localActor.mesh.userData;
            if (moving) {
                footL.rotation.x = Math.sin(localActor.walkPhase) * 0.5;
                footR.rotation.x = -Math.sin(localActor.walkPhase) * 0.5;
                localActor.mesh.position.y = Math.abs(Math.sin(localActor.walkPhase)) * 0.08;
            } else {
                footL.rotation.x = 0;
                footR.rotation.x = 0;
            }
            const localSpk = canLocalSpeak() && localActor.micOn;
            ring.visible = localSpk;
            if (localSpk) {
                const sc = 1 + Math.sin(Date.now() / 160) * 0.12;
                ring.scale.set(sc, sc, 1);
            }

            const w = container.clientWidth;
            const h = container.clientHeight;
            proj.set(localActor.x, localActor.seatId ? 2.15 : 1.95, localActor.z).project(camera);
            localActor.labelEl.style.display = proj.z < 1 ? 'block' : 'none';
            localActor.labelEl.style.left = `${(proj.x * 0.5 + 0.5) * w}px`;
            localActor.labelEl.style.top = `${(-proj.y * 0.5 + 0.5) * h}px`;
            localActor.labelEl.textContent = `${localActor.handRaised ? '✋ ' : ''}${localActor.name}${localSpk ? ' 🎙️' : ''}`;

            // Render remote avatars with smooth time-based interpolation + walk animation
            const seenIds = new Set();
            participantsRef.current.forEach((p) => {
                if (p.user_id === meUser.id) return;
                seenIds.add(p.user_id);
                let rem = remoteActors.get(p.user_id);
                if (!rem) {
                    const lbl = document.createElement('div');
                    lbl.className = 'char-label';
                    labelsLayer.appendChild(lbl);
                    rem = {
                        x: p.x,
                        z: p.z,
                        rotY: p.rot_y,
                        targetX: p.x,
                        targetZ: p.z,
                        targetRotY: p.rot_y,
                        walkPhase: 0,
                        mesh: createAvatar(p.color),
                        labelEl: lbl,
                    };
                    remoteActors.set(p.user_id, rem);
                }
                rem.targetX = p.x;
                rem.targetZ = p.z;
                rem.targetRotY = p.rot_y;

                const dist = Math.hypot(rem.targetX - rem.x, rem.targetZ - rem.z);
                if (dist > 8) {
                    // Teleport jump if very far
                    rem.x = rem.targetX;
                    rem.z = rem.targetZ;
                } else {
                    rem.x += (rem.targetX - rem.x) * smoothFactor;
                    rem.z += (rem.targetZ - rem.z) * smoothFactor;
                }
                rem.rotY += shortestAngleDiff(rem.rotY, rem.targetRotY) * smoothFactor;

                const remMoving = dist > 0.05 && !p.seat_id;
                const { ring: remRing, footL: remFootL, footR: remFootR } = rem.mesh.userData;
                if (remMoving) {
                    rem.walkPhase += dt * 14;
                    remFootL.rotation.x = Math.sin(rem.walkPhase) * 0.5;
                    remFootR.rotation.x = -Math.sin(rem.walkPhase) * 0.5;
                    rem.mesh.position.set(rem.x, Math.abs(Math.sin(rem.walkPhase)) * 0.08, rem.z);
                } else {
                    remFootL.rotation.x = 0;
                    remFootR.rotation.x = 0;
                    rem.mesh.position.set(rem.x, p.seat_id ? 0.2 : 0, rem.z);
                }
                rem.mesh.rotation.y = rem.rotY;
                remRing.visible = Boolean(p.mic_on);

                proj.set(rem.x, p.seat_id ? 2.15 : 1.95, rem.z).project(camera);
                rem.labelEl.style.display = proj.z < 1 ? 'block' : 'none';
                rem.labelEl.style.left = `${(proj.x * 0.5 + 0.5) * w}px`;
                rem.labelEl.style.top = `${(-proj.y * 0.5 + 0.5) * h}px`;
                rem.labelEl.textContent = `${p.hand_raised ? '✋ ' : ''}${p.name}${p.mic_on ? ' 🎙️' : ''}`;
            });

            remoteActors.forEach((rem, uid) => {
                if (!seenIds.has(uid)) {
                    scene.remove(rem.mesh);
                    rem.labelEl.remove();
                    remoteActors.delete(uid);
                }
            });

            drawMinimap();
            renderer.render(scene, camera);
        }

        pushUiSnapshot();
        animate();

        return () => {
            cancelAnimationFrame(rafId);
            syncDisposed = true;
            if (syncTimer) clearTimeout(syncTimer);
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
            window.removeEventListener('resize', onResize);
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

    const myRoomMeta = ROOMS_META[uiState.room] || ROOMS_META.yard;
    const sameRoomParticipants = participantsState.filter((p) => p.room_slug === uiState.room);
    const activeSpeakers = sameRoomParticipants.filter((p) => p.user_id !== meUser.id && p.mic_on);
    const canSpeakNow = isGuruOrAdmin || uiState.room === 'hall' || uiState.room === 'yard' || uiState.inStage || uiState.micAllowed;
    const isPublishing = canSpeakNow && uiState.micOn;
    const pubCount = isPublishing ? 1 : 0;
    const subCount = activeSpeakers.length;
    const estKbps = pubCount * 32 + subCount * 32;

    return (
        <div className={isSiswa ? 'flex h-[100dvh] flex-col overflow-hidden bg-zinc-100' : 'min-h-screen bg-zinc-100 flex flex-col'}>
            <Head title="Virtual Space" />

            <style>{`
                .char-label {
                    position: absolute;
                    transform: translate(-50%, -100%);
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
                        <span className="rounded-full border border-pink-200 bg-pink-50 px-2.5 py-0.5 text-xs font-bold text-pink-900">
                            ● LIVE 3D SPACE
                        </span>
                        <strong className="text-sm">{meUser.name}</strong>
                    </div>
                    <div className="flex items-center gap-2">
                        {meUser.role === 'admin' && (
                            <Link href="/admin/dashboard" className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-zinc-50">
                                ← Dashboard Admin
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
                    {/* Floating or Top Status Bar */}
                    <div className={isSiswa ? 'absolute top-2.5 left-2.5 z-20 flex flex-wrap items-center gap-1.5 rounded-full border border-zinc-200 bg-white/90 px-2.5 py-1 text-xs shadow-sm backdrop-blur' : 'flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs'}>
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full border border-pink-200 bg-pink-50 px-2.5 py-0.5 font-semibold text-zinc-900">
                                {notice || `Lokasi: ${myRoomMeta.name}`}
                            </span>
                            <span className="rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 font-semibold">
                                {uiState.seatId ? `Duduk #${uiState.seatId}` : 'Berdiri'}
                            </span>
                            {!isSiswa && myRoomMeta.capacity > 0 && (
                                <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-semibold text-blue-700">
                                    Kursi: {uiState.filledSeats}/{myRoomMeta.capacity}
                                </span>
                            )}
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
                        {!isSiswa && (
                            <span className="hidden text-[11px] text-zinc-500 sm:inline">
                                WASD / Panah / Tap Lantai • Duduk: E
                            </span>
                        )}
                    </div>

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
                                <div className="flex justify-between"><span>Push</span><span>{pubCount} track</span></div>
                                <div className="flex justify-between"><span>Pull</span><span>{subCount} track</span></div>
                                <div className="flex justify-between"><span>Est. BW</span><span>~{estKbps} kbps</span></div>
                                {!sfuConfigured && (
                                    <p className="mt-1.5 rounded bg-amber-50 p-1.5 text-[10px] text-amber-800">
                                        Mode simulasi: isi <code>CLOUDFLARE_REALTIME_APP_ID</code> &amp; <code>SECRET</code> di <code>.env</code> untuk audio WebRTC asli.
                                    </p>
                                )}
                                {sfuError && (
                                    <p className="mt-1 rounded bg-red-50 p-1.5 text-[10px] text-red-700">{sfuError}</p>
                                )}
                            </div>
                        </div>
                    )}

                    {/* 3D Viewport */}
                    <div className={isSiswa ? 'relative h-full w-full touch-none bg-[#CBE4F9]' : 'relative h-[520px] w-full touch-none bg-[#CBE4F9]'}>
                        <div ref={containerRef} className="h-full w-full cursor-pointer touch-none" />
                        <div ref={labelsRef} className="pointer-events-none absolute inset-0 overflow-hidden" />

                        <canvas
                            ref={minimapRef}
                            width={200}
                            height={120}
                            className="pointer-events-none absolute top-2.5 right-2.5 h-[72px] w-[120px] rounded-lg border-2 border-zinc-950 bg-white/90 shadow-md sm:h-[102px] sm:w-[170px]"
                        />

                        {/* Virtual Joystick for HP */}
                        <div
                            ref={joystickZoneRef}
                            className="absolute bottom-3.5 left-3.5 z-20 flex h-24 w-24 touch-none select-none items-center justify-center rounded-full border-2 border-white/80 bg-zinc-950/20 backdrop-blur-xs"
                        >
                            <div
                                ref={joystickKnobRef}
                                className="pointer-events-none h-10 w-10 rounded-full border-2 border-zinc-950 bg-white/95 shadow-md"
                            />
                        </div>
                    </div>

                    {/* Controls Dock (Icon-only floating for Siswa, full labeled bar for Guru) */}
                    <div
                        className={
                            isSiswa
                                ? 'absolute right-2.5 bottom-3 z-20 flex max-w-[240px] flex-wrap justify-end gap-1.5 rounded-2xl border border-zinc-200 bg-white/90 p-1.5 shadow-lg backdrop-blur'
                                : 'flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-white p-2.5'
                        }
                    >
                        <div className="flex flex-wrap gap-1.5">
                            <button
                                type="button"
                                disabled={!canSpeakNow}
                                onClick={() => apiRef.current.toggleMic?.()}
                                title="Mic ON / OFF"
                                className={`inline-flex items-center justify-center rounded-lg border text-xs font-semibold cursor-pointer disabled:opacity-45 ${
                                    isSiswa ? 'h-9 w-9 text-base' : 'px-3 py-1.5'
                                } ${canSpeakNow && uiState.micOn ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white text-zinc-900'}`}
                            >
                                <span>{canSpeakNow ? '🎙️' : '🔒'}</span>
                                {!isSiswa && <span className="ml-1">{canSpeakNow ? (uiState.micOn ? 'Mic: ON' : 'Mic: OFF') : 'Terkunci'}</span>}
                            </button>

                            {isSiswa && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => apiRef.current.toggleHand?.()}
                                        title="Angkat Tangan"
                                        className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border text-base cursor-pointer ${
                                            uiState.handRaised ? 'border-pink-400 bg-pink-200' : 'border-zinc-200 bg-white'
                                        }`}
                                    >
                                        ✋
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => apiRef.current.toggleSit?.()}
                                        title="Duduk / Berdiri"
                                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-base cursor-pointer"
                                    >
                                        🪑
                                    </button>
                                </>
                            )}

                            <button
                                type="button"
                                onClick={() => apiRef.current.goStage?.()}
                                title="Ke Depan / Podium"
                                className={`inline-flex items-center justify-center rounded-lg border border-pink-300 bg-pink-200 font-semibold text-zinc-900 cursor-pointer ${
                                    isSiswa ? 'h-9 w-9 text-base' : 'px-3 py-1.5 text-xs'
                                }`}
                            >
                                <span>🎤</span>
                                {!isSiswa && <span className="ml-1">Podium</span>}
                            </button>

                            {isGuruOrAdmin && (
                                <button
                                    type="button"
                                    onClick={() => handleToggleDoor(apiRef.current.getSideRoomForDoor?.() || 'kelas')}
                                    className="inline-flex items-center rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer hover:bg-zinc-50"
                                >
                                    🚪 Tutup / Buka Pintu
                                </button>
                            )}
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                            <button type="button" onClick={() => apiRef.current.teleport?.('yard')} title="Halaman" className={`inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white cursor-pointer ${isSiswa ? 'h-9 w-9 text-base' : 'px-2.5 py-1.5 text-xs font-semibold'}`}>
                                🌳{!isSiswa && ' Halaman'}
                            </button>
                            <button type="button" onClick={() => apiRef.current.teleport?.('hall')} title="Koridor" className={`inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white cursor-pointer ${isSiswa ? 'h-9 w-9 text-base' : 'px-2.5 py-1.5 text-xs font-semibold'}`}>
                                🚪{!isSiswa && ' Koridor'}
                            </button>
                            <button type="button" onClick={() => apiRef.current.teleport?.('kelas')} title="Kelas (40 Kursi)" className={`inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white cursor-pointer ${isSiswa ? 'h-9 w-9 text-base' : 'px-2.5 py-1.5 text-xs font-semibold'}`}>
                                🏫{!isSiswa && ' Kelas'}
                            </button>
                            <button type="button" onClick={() => apiRef.current.teleport?.('media')} title="Ruang Media (20 Kursi)" className={`inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white cursor-pointer ${isSiswa ? 'h-9 w-9 text-base' : 'px-2.5 py-1.5 text-xs font-semibold'}`}>
                                🎬{!isSiswa && ' Media'}
                            </button>
                            {isSiswa && (
                                <button
                                    type="button"
                                    onClick={() => router.post('/logout')}
                                    title="Keluar"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-base cursor-pointer"
                                >
                                    ⏻
                                </button>
                            )}
                        </div>
                    </div>
                </section>

                {/* Teacher Sidebar */}
                {!isSiswa && (
                    <aside className="flex flex-col gap-3">
                        <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
                            <h3 className="mb-2 text-xs font-bold">🚪 Kontrol Pintu Ruangan</h3>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => handleToggleDoor('kelas')}
                                    className={`rounded-lg border px-2.5 py-2 text-xs font-semibold cursor-pointer ${
                                        roomsState?.kelas?.door_locked ? 'border-red-200 bg-red-50 text-red-700' : 'border-zinc-200 bg-white'
                                    }`}
                                >
                                    {roomsState?.kelas?.door_locked ? '🔒 Kelas: Tutup' : '🔓 Kelas: Buka'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleToggleDoor('media')}
                                    className={`rounded-lg border px-2.5 py-2 text-xs font-semibold cursor-pointer ${
                                        roomsState?.media?.door_locked ? 'border-red-200 bg-red-50 text-red-700' : 'border-zinc-200 bg-white'
                                    }`}
                                >
                                    {roomsState?.media?.door_locked ? '🔒 Media: Tutup' : '🔓 Media: Buka'}
                                </button>
                            </div>
                        </div>

                        <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
                            <div className="mb-2 flex items-center justify-between">
                                <h3 className="text-xs font-bold">☁️ Cloudflare Realtime (SFU)</h3>
                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                    {sfuConfigured ? 'Connected' : 'Simulasi'}
                                </span>
                            </div>
                            <div className="space-y-1 text-xs text-zinc-600">
                                <div className="flex justify-between"><span>Session</span><span className="font-mono text-[11px]">{sfuSessionId || '...'}</span></div>
                                <div className="flex justify-between"><span>Push / Pull</span><span>{pubCount}↑ / {subCount}↓</span></div>
                                <div className="flex justify-between"><span>Est. Bandwidth</span><span>~{estKbps} kbps</span></div>
                            </div>
                        </div>

                        <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
                            <h3 className="mb-2 text-xs font-bold">👥 Penghuni Ruangan ({sameRoomParticipants.length})</h3>
                            <div className="flex max-h-64 flex-col gap-1.5 overflow-y-auto">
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
