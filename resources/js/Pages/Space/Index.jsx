import { Head, Link, router, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CloudflareSfuAudioClient } from '../../lib/cloudflareSfu';
import { createSchoolAvatar, updateSchoolAvatarPose } from '../../lib/schoolAvatar';

const PAIR_TABLES = [
    { slug: 'meja-1', name: 'Meja Ngobrol 1 (2 Kursi)', x: 10, z: 11.5, radius: 2.2 },
    { slug: 'meja-2', name: 'Meja Ngobrol 2 (2 Kursi)', x: 19, z: 11.5, radius: 2.2 },
    { slug: 'meja-3', name: 'Meja Ngobrol 3 (2 Kursi)', x: 10, z: 18.5, radius: 2.2 },
    { slug: 'meja-4', name: 'Meja Ngobrol 4 (2 Kursi)', x: 19, z: 18.5, radius: 2.2 },
];

const SHORT_ROOM_NAMES = {
    kelas: 'Ruang Kelas',
    media: 'Ruang Media',
    gazebo: 'Gazebo',
    'meja-1': 'Meja Ngobrol 1',
    'meja-2': 'Meja Ngobrol 2',
    'meja-3': 'Meja Ngobrol 3',
    'meja-4': 'Meja Ngobrol 4',
    hall: 'Koridor',
    yard: 'Halaman',
};

const GAZEBO_POS = { x: -14, z: 15, radius: 4.7 };

const ROOMS_META = {
    kelas: {
        name: 'Ruang Kelas (40 Kursi)',
        capacity: 40,
        openChat: false,
        stage: { minX: -20, maxX: -10, minZ: -13.2, maxZ: -9.8 },
    },
    media: {
        name: 'Ruang Media (20 Kursi)',
        capacity: 20,
        openChat: false,
        stage: { minX: 10, maxX: 20, minZ: -13.2, maxZ: -10.2 },
    },
    gazebo: { name: 'Gazebo Halaman (10 Kursi)', capacity: 10, openChat: true },
    'meja-1': { name: 'Meja Ngobrol 1 (2 Kursi)', capacity: 2, openChat: true },
    'meja-2': { name: 'Meja Ngobrol 2 (2 Kursi)', capacity: 2, openChat: true },
    'meja-3': { name: 'Meja Ngobrol 3 (2 Kursi)', capacity: 2, openChat: true },
    'meja-4': { name: 'Meja Ngobrol 4 (2 Kursi)', capacity: 2, openChat: true },
    hall: { name: 'Koridor Sekolah', capacity: 0, openChat: true },
    yard: { name: 'Halaman Sekolah', capacity: 0, openChat: true },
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
    if (Math.hypot(x - GAZEBO_POS.x, z - GAZEBO_POS.z) <= GAZEBO_POS.radius) return 'gazebo';
    for (const tbl of PAIR_TABLES) {
        if (Math.hypot(x - tbl.x, z - tbl.z) <= tbl.radius) {
            return tbl.slug;
        }
    }
    return 'yard';
}

function isInStageCoord(x, z) {
    const rm = getRoomOfCoord(x, z);
    if (rm !== 'kelas' && rm !== 'media') return false;
    const st = ROOMS_META[rm].stage;
    return x >= st.minX && x <= st.maxX && z >= st.minZ && z <= st.maxZ;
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
    const [sfuSessionId, setSfuSessionId] = useState(null);
    const [sfuOpen, setSfuOpen] = useState(false);
    const [sfuError, setSfuError] = useState(null);
    const [autoplayBlocked, setAutoplayBlocked] = useState(false);
    const [speakerMode, setSpeakerMode] = useState('loudspeaker');
    const [speakerMenuOpen, setSpeakerMenuOpen] = useState(false);
    const [chatOpen, setChatOpen] = useState(false);
    const [chatInput, setChatInput] = useState('');
    const [notice, setNotice] = useState(null);
    const chatInputRef = useRef(null);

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
        const rmMeta = ROOMS_META[uiState.room] || ROOMS_META.yard;
        const canSpeakNowInner = isGuruOrAdmin || Boolean(rmMeta.openChat) || uiState.inStage || uiState.micAllowed;
        sfuClientRef.current?.setMicEnabled(Boolean(canSpeakNowInner && uiState.micOn));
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

        const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.5, 120);
        camera.position.set(0, 16, 22);

        const isMobileDevice = container.clientWidth < 768;
        const renderer = new THREE.WebGLRenderer({ antialias: !isMobileDevice, powerPreference: 'high-performance' });
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobileDevice ? 1.5 : 2));
        renderer.shadowMap.enabled = !isMobileDevice;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        scene.add(new THREE.AmbientLight(0xffffff, isMobileDevice ? 1.05 : 0.85));
        const sun = new THREE.DirectionalLight(0xffffff, isMobileDevice ? 0.65 : 0.88);
        sun.position.set(16, 28, 18);
        sun.castShadow = !isMobileDevice;
        sun.shadow.mapSize.set(2048, 2048);
        sun.shadow.camera.left = -30;
        sun.shadow.camera.right = 30;
        sun.shadow.camera.top = 22;
        sun.shadow.camera.bottom = -22;
        scene.add(sun);

        // Ground & Floors
        const grass = new THREE.Mesh(
            new THREE.PlaneGeometry(62, 46),
            new THREE.MeshStandardMaterial({ color: '#BBF7D0', roughness: 0.95 })
        );
        grass.rotation.x = -Math.PI / 2;
        grass.position.set(0, -0.02, 5);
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
            new THREE.PlaneGeometry(6, 17),
            new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.9 })
        );
        pathMesh.rotation.x = -Math.PI / 2;
        pathMesh.position.set(0, 0.01, 14.5);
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

        // ============================================================
        // 3. GAZEBO HALAMAN (10 KURSI MELINGKAR)
        // ============================================================
        const gzDeck = new THREE.Mesh(
            new THREE.CylinderGeometry(GAZEBO_POS.radius, GAZEBO_POS.radius + 0.15, 0.14, 8),
            new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.75 })
        );
        gzDeck.position.set(GAZEBO_POS.x, 0.07, GAZEBO_POS.z);
        gzDeck.receiveShadow = true;
        scene.add(gzDeck);

        const gzPillarMat = new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.7 });
        for (let i = 0; i < 8; i++) {
            const pAngle = (i / 8) * Math.PI * 2 + Math.PI / 8;
            const px = GAZEBO_POS.x + Math.cos(pAngle) * 4.3;
            const pz = GAZEBO_POS.z + Math.sin(pAngle) * 4.3;
            const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.1, 8), gzPillarMat);
            pillar.position.set(px, 1.62, pz);
            pillar.castShadow = true;
            scene.add(pillar);
        }

        const gzRoof = new THREE.Mesh(
            new THREE.ConeGeometry(5.3, 1.7, 8),
            new THREE.MeshStandardMaterial({ color: '#9A3412', roughness: 0.65 })
        );
        gzRoof.position.set(GAZEBO_POS.x, 4.0, GAZEBO_POS.z);
        gzRoof.rotation.y = Math.PI / 8;
        gzRoof.castShadow = true;
        scene.add(gzRoof);

        const gzTable = new THREE.Mesh(
            new THREE.CylinderGeometry(1.75, 1.75, 0.68, 24),
            new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.6 })
        );
        gzTable.position.set(GAZEBO_POS.x, 0.42, GAZEBO_POS.z);
        gzTable.castShadow = true;
        scene.add(gzTable);
        wallColliders.push({
            minX: GAZEBO_POS.x - 1.55,
            maxX: GAZEBO_POS.x + 1.55,
            minZ: GAZEBO_POS.z - 1.55,
            maxZ: GAZEBO_POS.z + 1.55,
        });

        for (let i = 0; i < 10; i++) {
            const angle = (i / 10) * Math.PI * 2;
            const sx = GAZEBO_POS.x + Math.cos(angle) * 3.0;
            const sz = GAZEBO_POS.z + Math.sin(angle) * 3.0;
            const rotY = Math.atan2(GAZEBO_POS.x - sx, GAZEBO_POS.z - sz);

            const chair = new THREE.Mesh(
                new THREE.BoxGeometry(0.78, 0.38, 0.78),
                new THREE.MeshStandardMaterial({ color: '#FDE68A' })
            );
            chair.position.set(sx, 0.28, sz);
            chair.rotation.y = rotY;
            chair.castShadow = true;
            chair.userData = { seatId: nextSeatId };
            scene.add(chair);

            seats.push({ id: nextSeatId++, room: 'gazebo', x: sx, z: sz, rotY, mesh: chair });
        }

        // ============================================================
        // 4. MEJA NGOBROL BERDUA (4 MEJA x 2 KURSI DI HALAMAN)
        // ============================================================
        PAIR_TABLES.forEach((tbl, idx) => {
            const padMesh = new THREE.Mesh(
                new THREE.CylinderGeometry(tbl.radius, tbl.radius, 0.05, 28),
                new THREE.MeshStandardMaterial({ color: '#FEF3C7', roughness: 0.9 })
            );
            padMesh.position.set(tbl.x, 0.025, tbl.z);
            padMesh.receiveShadow = true;
            scene.add(padMesh);

            const tTop = new THREE.Mesh(
                new THREE.CylinderGeometry(0.72, 0.72, 0.66, 20),
                new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.6 })
            );
            tTop.position.set(tbl.x, 0.36, tbl.z);
            tTop.castShadow = true;
            scene.add(tTop);

            const pole = new THREE.Mesh(
                new THREE.CylinderGeometry(0.06, 0.06, 2.7, 8),
                new THREE.MeshStandardMaterial({ color: '#CBD5E1' })
            );
            pole.position.set(tbl.x, 1.38, tbl.z);
            scene.add(pole);

            const umbrellaColors = ['#FB7185', '#38BDF8', '#34D399', '#A78BFA'];
            const umbrella = new THREE.Mesh(
                new THREE.ConeGeometry(1.65, 0.65, 12),
                new THREE.MeshStandardMaterial({ color: umbrellaColors[idx % 4], roughness: 0.6 })
            );
            umbrella.position.set(tbl.x, 2.85, tbl.z);
            umbrella.castShadow = true;
            scene.add(umbrella);

            wallColliders.push({
                minX: tbl.x - 0.6,
                maxX: tbl.x + 0.6,
                minZ: tbl.z - 0.6,
                maxZ: tbl.z + 0.6,
            });

            // 2 chairs facing each other (left & right of the small round table)
            [
                { dx: -1.25, rotY: Math.PI / 2 },
                { dx: 1.25, rotY: -Math.PI / 2 },
            ].forEach(({ dx, rotY }) => {
                const sx = tbl.x + dx;
                const sz = tbl.z;
                const chair = new THREE.Mesh(
                    new THREE.BoxGeometry(0.74, 0.38, 0.74),
                    new THREE.MeshStandardMaterial({ color: '#FED7AA' })
                );
                chair.position.set(sx, 0.22, sz);
                chair.rotation.y = rotY;
                chair.castShadow = true;
                chair.userData = { seatId: nextSeatId };
                scene.add(chair);

                seats.push({ id: nextSeatId++, room: tbl.slug, x: sx, z: sz, rotY, mesh: chair });
            });
        });

        // Courtyard Trees
        [[-23, 8.5], [-23, 21.5], [-5.5, 21.5], [5.5, 8.5], [24, 15.0]].forEach(([tx, tz]) => {
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.32, 1.2, 6), new THREE.MeshStandardMaterial({ color: '#92400E' }));
            trunk.position.set(tx, 0.6, tz);
            trunk.castShadow = true;
            const leaves = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.4, 7), new THREE.MeshStandardMaterial({ color: '#16A34A' }));
            leaves.position.set(tx, 2.2, tz);
            leaves.castShadow = true;
            scene.add(trunk, leaves);
        });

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

        const spawnOffsetX = ((meUser.id % 5) - 2) * 0.9;
        const localActor = {
            user_id: meUser.id,
            name: meUser.name,
            gender: meUser.gender || 'L',
            role: meUser.role,
            color: meUser.avatar_color || '#FF85BB',
            x: isGuruOrAdmin ? -15 : spawnOffsetX,
            z: isGuruOrAdmin ? -11.5 : 10.5,
            rotY: isGuruOrAdmin ? 0 : Math.PI,
            seatId: null,
            pendingSeatId: null,
            targetX: null,
            targetZ: null,
            micOn: isGuruOrAdmin || Boolean(ROOMS_META[isGuruOrAdmin ? 'kelas' : 'yard']?.openChat),
            micAllowed: isGuruOrAdmin,
            userMutedOpen: false,
            lastRoom: isGuruOrAdmin ? 'kelas' : 'yard',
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

        function collidesWall(nx, nz) {
            const pad = 0.45;
            if (nx < -25.6 || nx > 25.6 || nz < -13.6 || nz > 23.6) return true;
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
            if (ROOMS_META[rm]?.openChat) return true;
            return isInStageCoord(localActor.x, localActor.z) || localActor.micAllowed;
        }

        function pushUiSnapshot() {
            const rm = getRoomOfCoord(localActor.x, localActor.z);
            const inStage = isInStageCoord(localActor.x, localActor.z);
            const isOpenChat = Boolean(ROOMS_META[rm]?.openChat);

            if (isSiswa && rm !== localActor.lastRoom) {
                const prevOpenChat = Boolean(ROOMS_META[localActor.lastRoom]?.openChat);
                localActor.lastRoom = rm;
                if (isOpenChat) {
                    if (!prevOpenChat) {
                        localActor.userMutedOpen = false;
                    }
                    if (!localActor.userMutedOpen) {
                        localActor.micOn = true;
                    }
                } else {
                    localActor.micOn = inStage ? true : Boolean(localActor.micAllowed);
                }
            }

            const occupiedSet = new Set(participantsRef.current.map((p) => p.seat_id).filter(Boolean));
            if (localActor.seatId) occupiedSet.add(localActor.seatId);
            const roomSeats = seats.filter((s) => s.room === rm);
            const filledSeats = roomSeats.filter((s) => occupiedSet.has(s.id)).length;

            const sig = `${rm}|${localActor.seatId ?? ''}|${localActor.micOn ? 1 : 0}|${localActor.micAllowed ? 1 : 0}|${localActor.handRaised ? 1 : 0}|${inStage ? 1 : 0}|${filledSeats}`;
            if (sig === lastUiSnapRef.current) return;
            lastUiSnapRef.current = sig;

            setUiState({
                room: rm,
                seatId: localActor.seatId,
                micOn: localActor.micOn,
                micAllowed: localActor.micAllowed,
                handRaised: localActor.handRaised,
                inStage,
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
            if (localActor.seatId) {
                const rm = getRoomOfCoord(localActor.x, localActor.z);
                standUpLocal();
                if (rm === 'media') {
                    const angle = Math.atan2(localActor.z - -2.5, localActor.x - 15);
                    localActor.x = 15 + Math.cos(angle) * 7.2;
                    localActor.z = -2.5 + Math.sin(angle) * 7.2;
                } else if (rm === 'gazebo') {
                    const angle = Math.atan2(localActor.z - GAZEBO_POS.z, localActor.x - GAZEBO_POS.x);
                    localActor.x = GAZEBO_POS.x + Math.cos(angle) * 3.9;
                    localActor.z = GAZEBO_POS.z + Math.sin(angle) * 3.9;
                } else {
                    localActor.z += 0.95;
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
                if (dest === 'gazebo') { localActor.x = GAZEBO_POS.x; localActor.z = GAZEBO_POS.z + 4.1; }
                if (dest === 'meja-1') { localActor.x = 10; localActor.z = 13.3; }
                pushUiSnapshot();
            },
            toggleMic() {
                if (!canLocalSpeak()) return;
                localActor.micOn = !localActor.micOn;
                const rm = getRoomOfCoord(localActor.x, localActor.z);
                if (isSiswa && ROOMS_META[rm]?.openChat) {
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
            showLocalChat(text) {
                localActor.chatMessage = text;
                localActor.chatExpiresAt = Date.now() + 10000;
                localActor.pendingChat = text;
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

            const chairHits = raycaster.intersectObjects(seats.map((s) => s.mesh));
            if (chairHits.length > 0) {
                const sid = chairHits[0].object.userData.seatId;
                const seat = seats.find((s) => s.id === sid);
                const occupied = participantsRef.current.some((p) => p.user_id !== meUser.id && p.seat_id === sid);
                if (seat && !occupied && (isSiswa || ROOMS_META[seat.room]?.openChat)) {
                    standUpLocal();
                    localActor.targetX = seat.x;
                    localActor.targetZ = seat.z;
                    localActor.pendingSeatId = seat.id;
                    return;
                }
            }

            const floorHits = raycaster.intersectObjects([indoorFloor, hallFloor, grass, gzDeck]);
            if (floorHits.length > 0) {
                const pt = floorHits[0].point;
                standUpLocal();
                localActor.pendingSeatId = null;
                localActor.targetX = Math.max(-25.5, Math.min(25.5, pt.x));
                localActor.targetZ = Math.max(-13.5, Math.min(23.5, pt.z));
            }
        };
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

        // Prevent two tabs in the same browser with the same account from fighting over SpacePresence
        const tabId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        let isSupersededTab = false;
        let bc = null;
        if (typeof BroadcastChannel !== 'undefined') {
            bc = new BroadcastChannel(`virtualsatria-space-${meUser.id}`);
            bc.postMessage({ type: 'claim', tabId });
            bc.onmessage = (ev) => {
                if (ev.data?.type === 'claim' && ev.data.tabId !== tabId) {
                    isSupersededTab = true;
                    setNotice('⚠️ Akun ini aktif di tab lain — tutup salah satu tab agar tidak bentrok.');
                }
            };
        }

        // Sequential sync loop (260ms) with zero unnecessary React re-renders
        let syncDisposed = false;
        let syncTimer = null;
        async function runSync() {
            if (syncDisposed || isSupersededTab) return;
            const rm = getRoomOfCoord(localActor.x, localActor.z);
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
                        setNotice('⚠️ Akun ini aktif di perangkat/tab lain — refresh halaman ini untuk mengambil alih.');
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
                        // Immediately update ref for 60fps Three.js loop without waiting for React
                        participantsRef.current = data.participants;

                        const selfP = data.participants.find((p) => p.user_id === meUser.id);
                        if (selfP && isSiswa) {
                            localActor.micAllowed = Boolean(selfP.mic_allowed);
                            if (selfP.mic_allowed && !localActor.micOn) {
                                localActor.micOn = true;
                            }
                            pushUiSnapshot();
                        }

                        // Only re-render React UI when discrete room/audio/hand state changes (NOT x,z movement)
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

        function drawMinimap() {
            mCtx.clearRect(0, 0, 200, 120);
            const toMX = (x) => ((x + 27) / 54) * 200;
            const toMZ = (z) => ((z + 15) / 40) * 120;

            mCtx.fillStyle = '#DCFCE7';
            mCtx.fillRect(0, toMZ(6), 200, 120 - toMZ(6));
            mCtx.fillStyle = '#EFF6FF';
            mCtx.fillRect(toMX(-26), toMZ(-14), toMX(-4) - toMX(-26), toMZ(6) - toMZ(-14));
            mCtx.fillStyle = '#ECFDF5';
            mCtx.fillRect(toMX(4), toMZ(-14), toMX(26) - toMX(4), toMZ(6) - toMZ(-14));
            mCtx.fillStyle = '#E2E8F0';
            mCtx.fillRect(toMX(-4), toMZ(-14), toMX(4) - toMX(-4), toMZ(7.5) - toMZ(-14));

            // Media circular table
            mCtx.strokeStyle = '#60A5FA';
            mCtx.lineWidth = 2;
            mCtx.beginPath();
            mCtx.arc(toMX(15), toMZ(-2.5), 16, 0, Math.PI * 2);
            mCtx.stroke();

            // Gazebo on minimap
            mCtx.fillStyle = '#FDE68A';
            mCtx.strokeStyle = '#B45309';
            mCtx.lineWidth = 1.5;
            mCtx.beginPath();
            mCtx.arc(toMX(GAZEBO_POS.x), toMZ(GAZEBO_POS.z), 14, 0, Math.PI * 2);
            mCtx.fill();
            mCtx.stroke();

            // 4 Pair tables on minimap
            PAIR_TABLES.forEach((tbl) => {
                mCtx.fillStyle = '#FEF3C7';
                mCtx.strokeStyle = '#D97706';
                mCtx.lineWidth = 1;
                mCtx.beginPath();
                mCtx.arc(toMX(tbl.x), toMZ(tbl.z), 6.5, 0, Math.PI * 2);
                mCtx.fill();
                mCtx.stroke();
            });

            mCtx.fillStyle = '#09090B';
            mCtx.font = 'bold 8.5px system-ui';
            mCtx.fillText('Kelas (40)', 18, 16);
            mCtx.fillText('Media (20)', 128, 16);
            mCtx.fillText('Gazebo', 33, 93);
            mCtx.fillText('Meja 2P', 136, 93);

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
        const targetCamPos = new THREE.Vector3();

        function shortestAngleDiff(current, target) {
            let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
            if (diff < -Math.PI) diff += Math.PI * 2;
            return diff;
        }

        function resolvePersonalSpace(nx, nz) {
            if (localActor.seatId) return [nx, nz];
            let rx = nx;
            let rz = nz;
            const minSep = 0.72;
            remoteActors.forEach((rem) => {
                if (rem.seatId) return;
                const ddx = rx - rem.x;
                const ddz = rz - rem.z;
                const d = Math.hypot(ddx, ddz);
                if (d > 0.001 && d < minSep) {
                    const push = (minSep - d) * 0.55;
                    rx += (ddx / d) * push;
                    rz += (ddz / d) * push;
                }
            });
            return [rx, rz];
        }

        function animate(now = performance.now()) {
            rafId = requestAnimationFrame(animate);
            const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
            lastTime = now;
            const nowMs = Date.now();
            const remoteSmooth = 1 - Math.exp(-7.5 * dt);
            const rotSmooth = 1 - Math.exp(-16 * dt);
            const camSmooth = 1 - Math.exp(-8.5 * dt);

            // Sync 3D door visuals
            ['kelas', 'media'].forEach((key) => {
                const locked = Boolean(roomsRef.current?.[key]?.door_locked);
                const d = doors[key];
                const targetRot = locked ? 0 : (key === 'kelas' ? Math.PI * 0.48 : -Math.PI * 0.48);
                d.group.rotation.y += (targetRot - d.group.rotation.y) * 0.18;
                d.panel.material.color.set(locked ? '#B42318' : '#16A34A');
            });

            // Time-delta Local Movement (consistent speed on 60Hz, 90Hz, 120Hz phones)
            let dx = joyDx;
            let dz = joyDz;
            if (keys['w'] || keys['arrowup']) dz -= 1;
            if (keys['s'] || keys['arrowdown']) dz += 1;
            if (keys['a'] || keys['arrowleft']) dx -= 1;
            if (keys['d'] || keys['arrowright']) dx += 1;

            let moving = false;
            const baseSpeed = 8.4 * dt;

            if (Math.abs(dx) > 0.05 || Math.abs(dz) > 0.05) {
                standUpLocal();
                localActor.pendingSeatId = null;
                localActor.targetX = null;
                localActor.targetZ = null;
                const len = Math.hypot(dx, dz);
                const step = Math.min(1, len) * baseSpeed;
                let nx = localActor.x + (dx / len) * step;
                let nz = localActor.z + (dz / len) * step;
                [nx, nz] = resolvePersonalSpace(nx, nz);
                if (!collidesWall(nx, localActor.z)) localActor.x = nx;
                if (!collidesWall(localActor.x, nz)) localActor.z = nz;
                const desiredRot = Math.atan2(dx, dz);
                localActor.rotY += shortestAngleDiff(localActor.rotY, desiredRot) * rotSmooth;
                localActor.walkPhase += dt * 15;
                moving = true;
                if (isSiswa) {
                    const curRm = getRoomOfCoord(localActor.x, localActor.z);
                    if (ROOMS_META[curRm]?.openChat) {
                        if (!localActor.userMutedOpen) localActor.micOn = true;
                    } else {
                        localActor.micOn = isInStageCoord(localActor.x, localActor.z)
                            ? true
                            : (localActor.micAllowed ? localActor.micOn : false);
                    }
                }
                pushUiSnapshot();
            } else if (localActor.targetX !== null && localActor.targetZ !== null) {
                const dist = Math.hypot(localActor.targetX - localActor.x, localActor.targetZ - localActor.z);
                if (dist <= Math.max(0.16, baseSpeed)) {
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
                    let nx = localActor.x + vx * baseSpeed;
                    let nz = localActor.z + vz * baseSpeed;
                    if (!localActor.pendingSeatId) {
                        [nx, nz] = resolvePersonalSpace(nx, nz);
                    }
                    if (!collidesWall(nx, nz)) {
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

            // Camera Follow (zero per-frame allocations)
            const isPortrait = container.clientWidth < 640;
            targetCamPos.set(
                localActor.x,
                isPortrait ? 16.5 : 14.5,
                localActor.z + (isPortrait ? 15.0 : 13.5)
            );
            camera.position.lerp(targetCamPos, camSmooth);
            camera.lookAt(localActor.x, 0.75, localActor.z - 0.5);

            // Render local SMP/Guru avatar
            const localSpk = canLocalSpeak() && localActor.micOn;
            localActor.mesh.position.set(localActor.x, localActor.seatId ? 0.14 : 0, localActor.z);
            localActor.mesh.rotation.y = localActor.rotY;
            updateSchoolAvatarPose(localActor.mesh, {
                moving,
                walkPhase: localActor.walkPhase,
                sitting: Boolean(localActor.seatId),
                handRaised: localActor.handRaised,
                speaking: localSpk,
                nowMs,
            });

            const w = container.clientWidth;
            const h = container.clientHeight;
            proj.set(localActor.x, localActor.seatId ? 2.05 : 2.15, localActor.z).project(camera);
            localActor.lbl.wrap.style.display = proj.z < 1 ? 'flex' : 'none';
            localActor.lbl.wrap.style.left = `${(proj.x * 0.5 + 0.5) * w}px`;
            localActor.lbl.wrap.style.top = `${(-proj.y * 0.5 + 0.5) * h}px`;
            const localLblText = `${localActor.handRaised ? '✋ ' : ''}${localActor.name}${localSpk ? ' 🎙️' : ''}`;
            const activeLocalChat = localActor.chatMessage && nowMs < localActor.chatExpiresAt ? localActor.chatMessage : '';
            setLabelData(localActor.lbl, localLblText, activeLocalChat);

            // Render remote avatars with hysteresis + 10s grace period (no blink/disappear!)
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
                if (remMoving) {
                    rem.walkPhase += dt * 14.5;
                }

                rem.mesh.position.set(rem.x, p.seat_id ? 0.14 : 0, rem.z);
                rem.mesh.rotation.y = rem.rotY;
                updateSchoolAvatarPose(rem.mesh, {
                    moving: remMoving,
                    walkPhase: rem.walkPhase,
                    sitting: Boolean(p.seat_id),
                    handRaised: Boolean(p.hand_raised),
                    speaking: Boolean(p.mic_on),
                    nowMs,
                });

                proj.set(rem.x, p.seat_id ? 2.05 : 2.15, rem.z).project(camera);
                rem.lbl.wrap.style.display = proj.z < 1 ? 'flex' : 'none';
                rem.lbl.wrap.style.left = `${(proj.x * 0.5 + 0.5) * w}px`;
                rem.lbl.wrap.style.top = `${(-proj.y * 0.5 + 0.5) * h}px`;
                const remLblText = `${p.hand_raised ? '✋ ' : ''}${p.name}${p.mic_on ? ' 🎙️' : ''}`;
                setLabelData(rem.lbl, remLblText, p.chat_message || '');
            });

            // Only remove remote actor if unseen for > 10 seconds (prevents blink on transient poll delay)
            remoteActors.forEach((rem, uid) => {
                if (now - rem.lastSeenAt > 10000) {
                    scene.remove(rem.mesh);
                    rem.lbl.wrap.remove();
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
            bc?.close();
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

    const myRoomMeta = ROOMS_META[uiState.room] || ROOMS_META.yard;
    const sameRoomParticipants = participantsState.filter((p) => p.room_slug === uiState.room);
    const activeSpeakers = sameRoomParticipants.filter((p) => p.user_id !== meUser.id && p.mic_on);
    const canSpeakNow = isGuruOrAdmin || Boolean(myRoomMeta.openChat) || uiState.inStage || uiState.micAllowed;
    const isPublishing = canSpeakNow && uiState.micOn;
    const pubCount = isPublishing ? 1 : 0;
    const subCount = activeSpeakers.length;
    const estKbps = pubCount * 32 + subCount * 32;

    return (
        <div className={isSiswa ? 'flex h-[100dvh] flex-col overflow-hidden bg-zinc-100' : 'min-h-screen bg-zinc-100 flex flex-col'}>
            <Head title="Virtual Space" />

            <style>{`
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
                    {isSiswa ? (
                        <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5">
                            <span className="rounded-full border border-zinc-200/90 bg-white/90 px-3 py-1 text-xs font-semibold text-zinc-900 shadow-sm backdrop-blur">
                                {notice || `📍 ${SHORT_ROOM_NAMES[uiState.room] || myRoomMeta.name}`}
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
                                    {notice || `Lokasi: ${myRoomMeta.name}`}
                                </span>
                                <span className="rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 font-semibold">
                                    {uiState.seatId ? `Duduk #${uiState.seatId}` : 'Berdiri'}
                                </span>
                                {myRoomMeta.capacity > 0 && (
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
                            <span className="hidden text-[11px] text-zinc-500 sm:inline">
                                WASD / Panah / Tap Lantai • Duduk: E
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
                            className="pointer-events-none absolute top-2.5 right-2.5 h-[64px] w-[106px] rounded-lg border border-zinc-900/80 bg-white/90 shadow-sm sm:h-[102px] sm:w-[170px]"
                        />

                        {/* Virtual Joystick for HP */}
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

                    {/* Loudspeaker Floating Menu */}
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
                                        speakerMode === opt.id
                                            ? 'bg-zinc-900 text-white'
                                            : 'text-zinc-900 hover:bg-zinc-100'
                                    }`}
                                >
                                    <span className="text-base">{opt.icon}</span>
                                    <div className="leading-tight">
                                        <div className="font-semibold">{opt.label}</div>
                                        <div className={`text-[10px] ${speakerMode === opt.id ? 'text-zinc-300' : 'text-zinc-500'}`}>
                                            {opt.sub}
                                        </div>
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Floating Chat Input Bar */}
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
                            <button
                                type="submit"
                                className="h-9 rounded-xl bg-zinc-900 px-3 text-xs font-semibold text-white cursor-pointer hover:bg-zinc-800"
                            >
                                Kirim
                            </button>
                        </form>
                    )}

                    {/* Controls Dock (Single-row minimal core icons for Siswa, full labeled bar for Guru) */}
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

                            {(uiState.room === 'kelas' || uiState.room === 'media') && (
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
                                    <span>{canSpeakNow ? '🎙️' : '🔒'}</span>
                                    <span className="ml-1">{canSpeakNow ? (uiState.micOn ? 'Mic: ON' : 'Mic: OFF') : 'Terkunci'}</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => {
                                        setSpeakerMenuOpen((v) => !v);
                                        setChatOpen(false);
                                    }}
                                    className={`inline-flex items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                                        speakerMode === 'loudspeaker'
                                            ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                            : speakerMode === 'mute'
                                              ? 'border-red-200 bg-red-50 text-red-700'
                                              : 'border-zinc-200 bg-white text-zinc-900'
                                    }`}
                                >
                                    <span>{speakerMode === 'loudspeaker' ? '🔊' : speakerMode === 'normal' ? '🎧' : '🔇'}</span>
                                    <span className="ml-1">
                                        {speakerMode === 'loudspeaker' ? 'Loudspeaker' : speakerMode === 'normal' ? 'Earphone' : 'Mute'}
                                    </span>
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
                                    <span>💬</span>
                                    <span className="ml-1">Chat</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => apiRef.current.goStage?.()}
                                    className="inline-flex items-center justify-center rounded-lg border border-pink-300 bg-pink-200 px-3 py-1.5 text-xs font-semibold text-zinc-900 cursor-pointer"
                                >
                                    🎤 Podium
                                </button>

                                <button
                                    type="button"
                                    onClick={() => handleToggleDoor(apiRef.current.getSideRoomForDoor?.() || 'kelas')}
                                    className="inline-flex items-center rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer hover:bg-zinc-50"
                                >
                                    🚪 Tutup / Buka Pintu
                                </button>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                                <button type="button" onClick={() => apiRef.current.teleport?.('gazebo')} className="inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold cursor-pointer">
                                    🛖 Gazebo
                                </button>
                                <button type="button" onClick={() => apiRef.current.teleport?.('meja-1')} className="inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold cursor-pointer">
                                    ☕ Meja 2P
                                </button>
                                <button type="button" onClick={() => apiRef.current.teleport?.('kelas')} className="inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold cursor-pointer">
                                    🏫 Kelas
                                </button>
                                <button type="button" onClick={() => apiRef.current.teleport?.('media')} className="inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold cursor-pointer">
                                    🎬 Media
                                </button>
                            </div>
                        </div>
                    )}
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
