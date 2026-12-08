import { Head, Link, router, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildCampusMap } from '../../lib/campusMap';
import { CloudflareSfuAudioClient } from '../../lib/cloudflareSfu';
import { createSchoolAvatar, updateSchoolAvatarAppearance, updateSchoolAvatarPose } from '../../lib/schoolAvatar';

const OUTDOOR_ZONES = new Set(['yard', 'lapangan', 'panggung', 'gazebo-taman']);

function canHearRemoteSpeaker(p, myUserId, myRoom, mx, mz) {
    if (p.user_id === myUserId || !p.mic_on || !p.sfu_session_id || !p.sfu_track_name) {
        return false;
    }

    const myOutdoor = OUTDOOR_ZONES.has(myRoom);
    const speakerOutdoor = OUTDOOR_ZONES.has(p.room_slug);

    // Indoor rooms remain isolated per classroom/lab so lessons don't leak across walls
    if (!myOutdoor || !speakerOutdoor) {
        return p.room_slug === myRoom;
    }

    const dist = Math.hypot((p.x || 0) - mx, (p.z || 0) - mz);

    // Panggung broadcasts across all outdoor zones (Lapangan, Yard, Gazebo)
    if (p.room_slug === 'panggung') {
        return dist <= 75;
    }

    // Speaker on Panggung can hear active voices from Lapangan & nearby Yard
    if (myRoom === 'panggung') {
        return dist <= 52;
    }

    //Guru/Admin outdoor announcements carry further than student proximity chat
    if (p.role === 'guru' || p.role === 'admin') {
        return dist <= 45;
    }

    // Seamless outdoor proximity audio across yard <-> lapangan <-> gazebo-taman
    return dist <= 30;
}

function csrfHeaders() {
    const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
    return {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-CSRF-TOKEN': token,
    };
}

export default function SpaceIndex({
    rooms: initialRooms,
    participants: initialParticipants,
    trophies = [],
    passusPhotos = [],
    madingPosts = [],
    activeSummon: initialSummon = null,
    satriaBadges = [],
    claimedBadgeIds: initialClaimedBadgeIds = [],
    badgeLeaderboard: initialBadgeLeaderboard = [],
    basketLeaderboard: initialBasketLeaderboard = [],
    wishes: initialWishes = [],
    curhats: initialCurhats = [],
    environment: initialEnv = { time_mode: 'auto', weather: 'auto', campfire: false },
    photoCountdown: initialPhotoCountdown = null,
    sfuConfigured,
    clientToken,
}) {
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
    const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
    const [avatarModalOpen, setAvatarModalOpen] = useState(false);
    const [myAccessory, setMyAccessory] = useState(meUser.accessory || 'none');
    const [myColor, setMyColor] = useState(meUser.avatar_color || '#FF85BB');
    const [savingAvatar, setSavingAvatar] = useState(false);
    const [madingModalOpen, setMadingModalOpen] = useState(false);
    const [trophyModalOpen, setTrophyModalOpen] = useState(false);
    const [passusPhotoModalOpen, setPassusPhotoModalOpen] = useState(false);
    const [whiteboardRoomSlug, setWhiteboardRoomSlug] = useState(null);
    const [whiteboardDraft, setWhiteboardDraft] = useState('');
    const [savingWhiteboard, setSavingWhiteboard] = useState(false);
    const [activeSummon, setActiveSummon] = useState(initialSummon);
    const [dismissedSummonId, setDismissedSummonId] = useState(null);
    const [claimedBadgeIds, setClaimedBadgeIds] = useState(initialClaimedBadgeIds);
    const [badgeLeaderboard, setBadgeLeaderboard] = useState(initialBadgeLeaderboard);
    const [basketLeaderboard, setBasketLeaderboard] = useState(initialBasketLeaderboard);
    const [activeBadgeModal, setActiveBadgeModal] = useState(null);
    const [badgeAnswer, setBadgeAnswer] = useState(null);
    const [badgeFeedback, setBadgeFeedback] = useState(null);
    const [submittingBadge, setSubmittingBadge] = useState(false);
    const [badgeProgressOpen, setBadgeProgressOpen] = useState(false);
    const [basketModalOpen, setBasketModalOpen] = useState(false);
    const [basketPlaying, setBasketPlaying] = useState(false);
    const [basketTimeLeft, setBasketTimeLeft] = useState(30);
    const [basketScore, setBasketScore] = useState(0);
    const [basketMeter, setBasketMeter] = useState(50);
    const [basketShotMsg, setBasketShotMsg] = useState('Tekan TEMBAK saat jarum di zona hijau!');
    const [basketLeaderboardOpen, setBasketLeaderboardOpen] = useState(false);
    const [learningStudioOpen, setLearningStudioOpen] = useState(false);
    const [savingLearning, setSavingLearning] = useState(false);
    const [uploadingSlide, setUploadingSlide] = useState(false);
    const [learningForm, setLearningForm] = useState({
        active: true,
        type: 'board',
        title: '',
        board_text: '',
        slide_url: '',
        slide_notes: '',
        quiz_question: '',
        quiz_options: { a: '', b: '', c: '', d: '' },
        quiz_correct: 'a',
    });
    const [boardMinimized, setBoardMinimized] = useState(false);
    const [submittingQuizAnswer, setSubmittingQuizAnswer] = useState(false);
    const [quizAnswerResult, setQuizAnswerResult] = useState(null);
    const [wishes, setWishes] = useState(initialWishes);
    const [wishModalOpen, setWishModalOpen] = useState(false);
    const [wishText, setWishText] = useState('');
    const [wishColor, setWishColor] = useState('#F59E0B');
    const [savingWish, setSavingWish] = useState(false);
    const [curhats, setCurhats] = useState(initialCurhats);
    const [curhatModalOpen, setCurhatModalOpen] = useState(false);
    const [curhatSubject, setCurhatSubject] = useState('');
    const [curhatMessage, setCurhatMessage] = useState('');
    const [curhatAnon, setCurhatAnon] = useState(true);
    const [savingCurhat, setSavingCurhat] = useState(false);
    const [envState, setEnvState] = useState(initialEnv);
    const [envModalOpen, setEnvModalOpen] = useState(false);
    const [savingEnv, setSavingEnv] = useState(false);
    const [droneMode, setDroneMode] = useState(false);
    const [photoCountdown, setPhotoCountdown] = useState(initialPhotoCountdown);
    const [photoSecondsLeft, setPhotoSecondsLeft] = useState(null);
    const [photoFlash, setPhotoFlash] = useState(false);
    const [capturedPhotoUrl, setCapturedPhotoUrl] = useState(null);
    const droneModeRef = useRef(false);
    const envRef = useRef(initialEnv);
    const lastEnvSigRef = useRef(JSON.stringify(initialEnv));
    const lastPhotoIdRef = useRef(initialPhotoCountdown?.id ?? null);
    const basketDirRef = useRef(1);
    const basketScoreRef = useRef(0);
    const chatInputRef = useRef(null);

    const [uiState, setUiState] = useState({
        room: isGuruOrAdmin ? 'panggung' : 'lapangan',
        roomName: isGuruOrAdmin ? 'Panggung' : 'Lapangan SATRIA',
        isTeacherRoom: false,
        inFps: false,
        seatId: null,
        isTeacherSeat: false,
        bikeId: null,
        micOn: isGuruOrAdmin,
        micAllowed: isGuruOrAdmin,
        handRaised: false,
    });

    const roomsRef = useRef(initialRooms);
    const participantsRef = useRef(initialParticipants);
    const mePosRef = useRef({ x: isGuruOrAdmin ? 5 : -34, z: isGuruOrAdmin ? 3 : 7 });
    const uiRoomRef = useRef(isGuruOrAdmin ? 'panggung' : 'lapangan');
    const lastAudioSigRef = useRef('');
    const [subCountState, setSubCountState] = useState(0);
    const lastSummonIdRef = useRef(initialSummon?.id ?? null);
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
        uiRoomRef.current = uiState.room;
    }, [uiState.room]);

    useEffect(() => {
        function reconcileProximityAudio() {
            const list = participantsRef.current || [];
            const myRoom = uiRoomRef.current;
            const mx = mePosRef.current.x;
            const mz = mePosRef.current.z;

            const candidates = list.filter((p) => canHearRemoteSpeaker(p, meUser.id, myRoom, mx, mz));
            const selected = [...candidates]
                .sort((a, b) => {
                    const aPri = a.room_slug === 'panggung' ? 0 : (a.role === 'guru' || a.role === 'admin' ? 1 : 2);
                    const bPri = b.room_slug === 'panggung' ? 0 : (b.role === 'guru' || b.role === 'admin' ? 1 : 2);
                    if (aPri !== bPri) return aPri - bPri;
                    return Math.hypot(a.x - mx, a.z - mz) - Math.hypot(b.x - mx, b.z - mz);
                })
                .slice(0, 8);

            const sig = selected.map((s) => `${s.sfu_session_id}:${s.sfu_track_name}`).join('|');
            if (sig !== lastAudioSigRef.current) {
                lastAudioSigRef.current = sig;
                setSubCountState(selected.length);
                sfuClientRef.current?.syncRemoteSpeakers(selected);
            }
        }

        reconcileProximityAudio();
        const timer = setInterval(reconcileProximityAudio, 1200);
        return () => clearInterval(timer);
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
        const renderer = new THREE.WebGLRenderer({
            antialias: !isMobileDevice,
            powerPreference: 'high-performance',
        });
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobileDevice ? 1.25 : 1.75));
        renderer.shadowMap.enabled = false;
        container.innerHTML = '';
        labelsLayer.innerHTML = '';
        container.appendChild(renderer.domElement);

        const ambientLight = new THREE.AmbientLight(0xffffff, 0.94);
        scene.add(ambientLight);
        const sun = new THREE.DirectionalLight(0xffffff, 0.65);
        sun.position.set(30, 55, 35);
        scene.add(sun);

        const campus = buildCampusMap(scene, labelsLayer, satriaBadges, passusPhotos);
        campus.updateBadgeMeshes?.(initialClaimedBadgeIds);
        setBuildingsList(campus.buildings);

        let lastAppliedEnvKey = '';
        function applyCipanasEnvironment() {
            const env = envRef.current || { time_mode: 'auto', weather: 'auto', campfire: false };
            const wibHour = (new Date().getUTCHours() + 7) % 24;
            let resolvedTime = env.time_mode;
            if (resolvedTime === 'auto') {
                if (wibHour >= 5 && wibHour < 9) resolvedTime = 'pagi';
                else if (wibHour >= 9 && wibHour < 16) resolvedTime = 'siang';
                else if (wibHour >= 16 && wibHour < 19) resolvedTime = 'sore';
                else resolvedTime = 'malam';
            }
            const resolvedWeather = env.weather === 'auto'
                ? (resolvedTime === 'pagi' ? 'kabut' : 'cerah')
                : env.weather;

            campus.campfireGroup.visible = Boolean(env.campfire);
            const envKey = `${resolvedTime}|${resolvedWeather}|${env.campfire ? 1 : 0}`;
            if (envKey === lastAppliedEnvKey) return;
            lastAppliedEnvKey = envKey;
            campus.setNightMode?.(resolvedTime === 'malam');

            let skyHex = '#CBE4F9';
            let ambInt = 0.94;
            let sunInt = 0.65;
            let sunHex = '#FFFFFF';
            if (resolvedTime === 'pagi') {
                skyHex = '#DBEAFE';
                ambInt = 0.86;
                sunInt = 0.58;
                sunHex = '#FEF3C7';
            } else if (resolvedTime === 'sore') {
                skyHex = '#FDBA74';
                ambInt = 0.8;
                sunInt = 0.72;
                sunHex = '#FB923C';
            } else if (resolvedTime === 'malam') {
                skyHex = '#0F172A';
                ambInt = 0.42;
                sunInt = 0.28;
                sunHex = '#93C5FD';
            }

            scene.background = new THREE.Color(skyHex);
            ambientLight.intensity = ambInt;
            sun.intensity = sunInt;
            sun.color.set(sunHex);
            scene.fog = resolvedWeather === 'kabut'
                ? new THREE.Fog(skyHex, 18, 72)
                : new THREE.Fog(skyHex, 65, 165);
        }
        applyCipanasEnvironment();

        function createLabelWrap(isMe) {
            const wrap = document.createElement('div');
            wrap.className = 'char-wrap';

            const emojiEl = document.createElement('div');
            emojiEl.className = 'emoji-float';
            emojiEl.style.display = 'none';

            const bubble = document.createElement('div');
            bubble.className = 'chat-bubble';
            bubble.style.display = 'none';

            const namePill = document.createElement('div');
            namePill.className = isMe ? 'char-label me' : 'char-label';

            wrap.appendChild(emojiEl);
            wrap.appendChild(bubble);
            wrap.appendChild(namePill);
            labelsLayer.appendChild(wrap);
            return { wrap, emojiEl, bubble, namePill, lastName: '', lastChat: '', lastEmoji: '' };
        }

        function setLabelData(lbl, nameText, chatText, emojiText = '') {
            if (lbl.lastName !== nameText) {
                lbl.lastName = nameText;
                lbl.namePill.textContent = nameText;
            }
            const cleanEmoji = emojiText || '';
            if (lbl.lastEmoji !== cleanEmoji) {
                lbl.lastEmoji = cleanEmoji;
                lbl.emojiEl.textContent = cleanEmoji;
                lbl.emojiEl.style.display = cleanEmoji ? 'block' : 'none';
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
            y: isGuruOrAdmin ? 0.98 : 0,
            z: isGuruOrAdmin ? 3 : 7,
            vx: 0,
            vz: 0,
            rotY: isGuruOrAdmin ? -Math.PI / 2 : Math.PI,
            fpsYaw: isGuruOrAdmin ? -Math.PI / 2 : Math.PI,
            fpsPitch: -0.04,
            wasInFps: false,
            seatId: null,
            pendingSeatId: null,
            targetX: null,
            targetZ: null,
            micOn: isGuruOrAdmin,
            micAllowed: isGuruOrAdmin,
            userMutedOpen: !isGuruOrAdmin,
            lastRoom: isGuruOrAdmin ? 'panggung' : 'lapangan',
            handRaised: false,
            chatMessage: '',
            chatExpiresAt: 0,
            pendingChat: null,
            emojiReaction: '',
            emojiExpiresAt: 0,
            pendingEmoji: null,
            accessory: meUser.accessory || 'none',
            bikeId: null,
            throwUntil: 0,
            walkPhase: 0,
            mesh: createSchoolAvatar({
                role: meUser.role,
                gender: meUser.gender || 'L',
                accentColor: meUser.avatar_color || '#FF85BB',
                accessory: meUser.accessory || 'none',
            }),
            lbl: createLabelWrap(true),
        };
        scene.add(localActor.mesh);

        const remoteActors = new Map();

        function canLocalSpeak() {
            const b = campus.getBuildingAt(localActor.x, localActor.z, localActor.y);
            if (isGuruOrAdmin) return true;
            if (!campus.isTeacherControlledRoom(b)) return true;
            return Boolean(localActor.micAllowed);
        }

        function checkFps(b) {
            return alwaysFpsRef.current || Boolean(localActor.bikeId) || campus.isFpsRoom(b);
        }

        function pushUiSnapshot() {
            const b = campus.getBuildingAt(localActor.x, localActor.z, localActor.y);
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
                    if (prevTeacher) localActor.micOn = false;
                } else {
                    localActor.micOn = Boolean(localActor.micAllowed);
                }
            }

            const curSeatObj = localActor.seatId ? campus.seats.find((s) => s.id === localActor.seatId) : null;
            const isTeacherSeat = Boolean(curSeatObj?.isTeacherSeat);
            const sig = `${rm}|${isTeacherRoom ? 1 : 0}|${inFps ? 1 : 0}|${localActor.seatId ?? ''}|${isTeacherSeat ? 1 : 0}|${localActor.bikeId ?? ''}|${localActor.micOn ? 1 : 0}|${localActor.micAllowed ? 1 : 0}|${localActor.handRaised ? 1 : 0}`;
            if (sig === lastUiSnapRef.current) return;
            lastUiSnapRef.current = sig;

            setUiState({
                room: rm,
                roomName,
                isTeacherRoom,
                inFps,
                seatId: localActor.seatId,
                isTeacherSeat,
                bikeId: localActor.bikeId,
                micOn: localActor.micOn,
                micAllowed: localActor.micAllowed,
                handRaised: localActor.handRaised,
            });
        }

        function standUpLocal() {
            localActor.seatId = null;
        }

        function isSeatLockedByLearning() {
            if (!isSiswa || !localActor.seatId) return false;
            const slug = campus.getRoomSlugAt(localActor.x, localActor.z, localActor.y);
            return Boolean(roomsRef.current?.[slug]?.learning_mode_active);
        }

        function sitAtSeat(seat) {
            const occupiedByOther = participantsRef.current.some((p) => p.user_id !== meUser.id && p.seat_id === seat.id);
            if (occupiedByOther) return;
            localActor.seatId = seat.id;
            localActor.x = seat.x;
            localActor.y = seat.y || 0;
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
                if (isSeatLockedByLearning()) {
                    setNotice('🔒 Learning Mode aktif — tetap duduk fokus belajar');
                    setTimeout(() => setNotice(null), 2000);
                    return;
                }
                standUpLocal();
                localActor.z += 0.85;
                pushUiSnapshot();
                return;
            }
            const occupied = new Set(participantsRef.current.map((p) => p.seat_id).filter(Boolean));
            let nearest = null;
            let best = Infinity;
            campus.seats.forEach((s) => {
                if (isSiswa && s.isTeacherSeat) return;
                if (!occupied.has(s.id) && Math.abs((s.y || 0) - localActor.y) < 1.5) {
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
                if (isSeatLockedByLearning()) {
                    setNotice('🔒 Learning Mode aktif — tetap duduk fokus belajar');
                    setTimeout(() => setNotice(null), 2000);
                    return;
                }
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
                localActor.y = b.floorY || 0;
                localActor.z = b.spawnZ;
                pushUiSnapshot();
            },
            toggleMic() {
                if (!canLocalSpeak()) return;
                localActor.micOn = !localActor.micOn;
                const b = campus.getBuildingAt(localActor.x, localActor.z, localActor.y);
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
            toggleBike(targetBikeId = null) {
                if (isSeatLockedByLearning()) return;
                if (localActor.bikeId) {
                    const activeBike = campus.bikes?.find((b) => b.id === localActor.bikeId);
                    if (activeBike) {
                        activeBike.x = localActor.x;
                        activeBike.z = localActor.z;
                        activeBike.rotY = localActor.rotY;
                    }
                    localActor.bikeId = null;
                    pushUiSnapshot();
                    return;
                }
                const bikes = campus.bikes || [];
                let chosen = targetBikeId ? bikes.find((b) => b.id === targetBikeId) : null;
                if (!chosen) {
                    let best = Infinity;
                    bikes.forEach((b) => {
                        const d = Math.hypot(localActor.x - b.x, localActor.z - b.z);
                        if (d < 12 && d < best) {
                            best = d;
                            chosen = b;
                        }
                    });
                }
                if (!chosen) {
                    setNotice('🚲 Dekati sepeda di Lapangan Basket untuk menaiki');
                    setTimeout(() => setNotice(null), 2000);
                    return;
                }
                standUpLocal();
                localActor.pendingSeatId = null;
                localActor.targetX = null;
                localActor.targetZ = null;
                localActor.x = chosen.x;
                localActor.z = chosen.z;
                localActor.rotY = chosen.rotY;
                localActor.fpsYaw = chosen.rotY;
                localActor.fpsPitch = -0.08;
                localActor.bikeId = chosen.id;
                pushUiSnapshot();
                setNotice('🚲 Mode Sepeda (POV FPS aktif)');
                setTimeout(() => setNotice(null), 2000);
            },
            sitAtTeacherDesk() {
                if (!isGuruOrAdmin) return;
                if (localActor.seatId) {
                    standUpLocal();
                    localActor.z += 0.65;
                    pushUiSnapshot();
                    return;
                }
                const rm = campus.getRoomSlugAt(localActor.x, localActor.z, localActor.y);
                const occupied = new Set(participantsRef.current.map((p) => p.seat_id).filter(Boolean));
                const seat = campus.seats.find((s) => s.isTeacherSeat && s.room === rm && !occupied.has(s.id));
                if (seat) {
                    sitAtSeat(seat);
                } else {
                    setNotice('🪑 Tidak ada meja guru kosong di ruangan ini');
                    setTimeout(() => setNotice(null), 2000);
                }
            },
            showLocalChat(text) {
                localActor.chatMessage = text;
                localActor.chatExpiresAt = Date.now() + 10000;
                localActor.pendingChat = text;
            },
            showLocalEmoji(emoji) {
                localActor.emojiReaction = emoji;
                localActor.emojiExpiresAt = Date.now() + 4200;
                localActor.pendingEmoji = emoji;
            },
            updateLocalAvatar(accessory, color) {
                localActor.accessory = accessory;
                localActor.color = color;
                updateSchoolAvatarAppearance(localActor.mesh, { accessory, accentColor: color });
            },
            updateClaimedBadges(ids) {
                campus.updateBadgeMeshes?.(ids);
            },
            focusBoardCamera() {
                localActor.fpsYaw = Math.PI;
                localActor.fpsPitch = 0.04;
            },
            throwBasketball3D(pts) {
                const hoopX = localActor.x < -34 ? -45.55 : -22.45;
                const desiredRot = Math.atan2(hoopX - localActor.x, 7 - localActor.z);
                localActor.rotY = desiredRot;
                localActor.fpsYaw = desiredRot;
                localActor.throwUntil = Date.now() + 480;
                campus.throwBasketball3D?.(localActor.x, localActor.z, pts);
            },
            setDroneEnabled(enabled) {
                droneModeRef.current = enabled;
                if (enabled) {
                    droneState.x = localActor.x;
                    droneState.y = Math.max(10, localActor.y + 10);
                    droneState.z = localActor.z + 10;
                    droneState.yaw = localActor.rotY;
                    droneState.pitch = -0.32;
                }
            },
            moveDroneAltitude(deltaY) {
                droneState.y = Math.max(2.5, Math.min(44, droneState.y + deltaY));
            },
            captureFramedPhoto() {
                renderer.render(scene, camera);
                const rawDataUrl = renderer.domElement.toDataURL('image/png');
                const img = new Image();
                img.onload = () => {
                    const out = document.createElement('canvas');
                    out.width = img.width;
                    out.height = img.height + 76;
                    const ctx = out.getContext('2d');
                    ctx.fillStyle = '#021A54';
                    ctx.fillRect(0, 0, out.width, out.height);
                    ctx.drawImage(img, 0, 0);
                    ctx.fillStyle = '#F59E0B';
                    ctx.fillRect(0, img.height, out.width, 4);
                    ctx.fillStyle = '#FFFFFF';
                    ctx.font = 'bold 24px system-ui, sans-serif';
                    ctx.fillText('SMP NEGERI 1 CIPANAS — VIRTUAL SATRIA', 24, img.height + 46);
                    ctx.fillStyle = '#CBD5E1';
                    ctx.font = '16px system-ui, sans-serif';
                    const dateStr = new Date().toLocaleDateString('id-ID', { dateStyle: 'long' });
                    ctx.fillText(dateStr, Math.max(24, out.width - 230), img.height + 46);
                    setCapturedPhotoUrl(out.toDataURL('image/png'));
                };
                img.src = rawDataUrl;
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
            if (droneModeRef.current) {
                droneState.yaw -= ddx * 0.0055;
                droneState.pitch = Math.max(-1.1, Math.min(0.45, droneState.pitch - ddy * 0.004));
            } else if (checkFps(curB)) {
                localActor.fpsYaw -= ddx * 0.0055;
                localActor.fpsPitch = Math.max(-0.55, Math.min(1.28, localActor.fpsPitch - ddy * 0.0045));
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

            const interactiveTargets = [
                campus.madingMesh,
                campus.trophyMesh,
                campus.curhatBoxMesh,
                campus.wishingTreeMesh,
                ...(campus.passusPhotoMeshes || []),
                ...(campus.whiteboardMeshes || []),
                ...(campus.basketMeshes || []),
                ...(campus.bikeMeshes || []),
                ...(campus.badgeMeshes || []),
            ].filter(Boolean);
            if (interactiveTargets.length > 0) {
                const interactiveHits = raycaster.intersectObjects(interactiveTargets, true);
                if (interactiveHits.length > 0) {
                    let obj = interactiveHits[0].object;
                    while (obj) {
                        if (obj === campus.curhatBoxMesh) {
                            openCurhatModal();
                            return;
                        }
                        if (obj === campus.wishingTreeMesh) {
                            setWishModalOpen(true);
                            return;
                        }
                        if (obj.userData?.passusPhotoIndex !== undefined) {
                            setPassusPhotoModalOpen(true);
                            return;
                        }
                        if (obj.userData?.bikeId) {
                            apiRef.current.toggleBike?.(obj.userData.bikeId);
                            return;
                        }
                        if (obj === campus.madingMesh) {
                            setMadingModalOpen(true);
                            return;
                        }
                        if (obj === campus.trophyMesh) {
                            setTrophyModalOpen(true);
                            return;
                        }
                        if ((campus.basketMeshes || []).includes(obj)) {
                            setBasketModalOpen(true);
                            return;
                        }
                        if (obj.userData?.badgeId) {
                            const found = satriaBadges.find((b) => b.id === obj.userData.badgeId);
                            if (found) {
                                setBadgeAnswer(null);
                                setBadgeFeedback(null);
                                setActiveBadgeModal(found);
                                return;
                            }
                        }
                        if (obj.userData?.roomSlug) {
                            const slug = obj.userData.roomSlug;
                            setWhiteboardDraft(roomsRef.current?.[slug]?.whiteboard_content || '');
                            setWhiteboardRoomSlug(slug);
                            return;
                        }
                        obj = obj.parent;
                    }
                }
            }

            if (isSeatLockedByLearning()) {
                return;
            }

            const teacherChairHits = raycaster.intersectObjects(campus.teacherChairMeshes || []);
            if (teacherChairHits.length > 0) {
                const seatId = teacherChairHits[0].object?.userData?.seatId;
                const seat = campus.seats.find((s) => s.id === seatId);
                if (isSiswa) {
                    setNotice('🪑 Kursi khusus Guru');
                    setTimeout(() => setNotice(null), 1600);
                    return;
                }
                const occupied = seat && participantsRef.current.some((p) => p.user_id !== meUser.id && p.seat_id === seat.id);
                if (seat && !occupied) {
                    standUpLocal();
                    localActor.targetX = seat.x;
                    localActor.targetZ = seat.z;
                    localActor.pendingSeatId = seat.id;
                    return;
                }
            }

            const chairHits = raycaster.intersectObject(campus.chairInst);
            if (chairHits.length > 0 && chairHits[0].instanceId !== undefined) {
                const studentSeats = campus.seats.filter((s) => !s.isTeacherSeat);
                const seat = studentSeats[chairHits[0].instanceId];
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
        let lastSentX = localActor.x;
        let lastSentZ = localActor.z;
        let lastSentMovingAt = Date.now();
        let roomsVer = null;

        async function runSync() {
            if (syncDisposed || isSupersededTab) return;
            const rm = campus.getRoomSlugAt(localActor.x, localActor.z, localActor.y);
            const spk = canLocalSpeak();
            const isPub = Boolean(sfuClientRef.current?.isPublished());
            const outgoingChat = localActor.pendingChat;
            const outgoingEmoji = localActor.pendingEmoji;
            if (
                Math.hypot(localActor.x - lastSentX, localActor.z - lastSentZ) > 0.04 ||
                Math.hypot(localActor.vx, localActor.vz) > 0.2
            ) {
                lastSentX = localActor.x;
                lastSentZ = localActor.z;
                lastSentMovingAt = Date.now();
            }
            const useFastPulse = Boolean(clientToken);
            const endpoint = useFastPulse ? '/api/space/pulse' : '/space/sync';
            try {
                const res = await fetch(endpoint, {
                    method: 'POST',
                    headers: useFastPulse
                        ? { 'Content-Type': 'application/json', Accept: 'application/json' }
                        : csrfHeaders(),
                    body: JSON.stringify({
                        user_id: meUser.id,
                        client_token: clientToken || null,
                        rooms_ver: roomsVer,
                        room_slug: rm,
                        x: Number(localActor.x.toFixed(2)),
                        z: Number(localActor.z.toFixed(2)),
                        vx: Number(localActor.vx.toFixed(2)),
                        vz: Number(localActor.vz.toFixed(2)),
                        rot_y: Number(localActor.rotY.toFixed(3)),
                        seat_id: localActor.seatId,
                        mic_on: spk && localActor.micOn,
                        hand_raised: localActor.handRaised,
                        chat_message: outgoingChat,
                        emoji_reaction: outgoingEmoji,
                        sfu_session_id: sfuSessionRef.current,
                        sfu_track_name: spk && localActor.micOn && isPub ? `mic-${meUser.id}` : null,
                    }),
                });
                if (res.ok) {
                    if (outgoingChat && localActor.pendingChat === outgoingChat) {
                        localActor.pendingChat = null;
                    }
                    if (outgoingEmoji && localActor.pendingEmoji === outgoingEmoji) {
                        localActor.pendingEmoji = null;
                    }
                    const data = await res.json();
                    if (data?.superseded) {
                        isSupersededTab = true;
                        setNotice('⚠️ Akun ini aktif di perangkat/tab lain.');
                        return;
                    }
                    if (data?.rooms_ver) {
                        roomsVer = data.rooms_ver;
                    }
                    const nextSummon = data?.active_summon || null;
                    const nextSummonId = nextSummon?.id ?? null;
                    if (nextSummonId !== lastSummonIdRef.current) {
                        lastSummonIdRef.current = nextSummonId;
                        setActiveSummon(nextSummon);
                    }
                    if (data?.environment) {
                        const envSig = JSON.stringify(data.environment);
                        if (envSig !== lastEnvSigRef.current) {
                            lastEnvSigRef.current = envSig;
                            envRef.current = data.environment;
                            setEnvState(data.environment);
                        }
                    }
                    if (data?.photo_countdown && data.photo_countdown.id !== lastPhotoIdRef.current) {
                        lastPhotoIdRef.current = data.photo_countdown.id;
                        setPhotoCountdown(data.photo_countdown);
                    }
                    if (data?.rooms) {
                        roomsRef.current = data.rooms;
                        setRoomsState((prev) => {
                            const changed = Object.keys(data.rooms).some(
                                (k) =>
                                    prev?.[k]?.door_locked !== data.rooms[k]?.door_locked ||
                                    prev?.[k]?.whiteboard_content !== data.rooms[k]?.whiteboard_content ||
                                    prev?.[k]?.learning_mode_active !== data.rooms[k]?.learning_mode_active ||
                                    prev?.[k]?.learning_mode_type !== data.rooms[k]?.learning_mode_type ||
                                    JSON.stringify(prev?.[k]?.learning_payload ?? null) !== JSON.stringify(data.rooms[k]?.learning_payload ?? null)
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
                            .map((p) => `${p.user_id}:${p.room_slug}:${p.seat_id ?? ''}:${p.mic_on ? 1 : 0}:${p.mic_allowed ? 1 : 0}:${p.hand_raised ? 1 : 0}:${p.chat_message ?? ''}:${p.emoji_reaction ?? ''}:${p.accessory ?? ''}:${p.sfu_session_id ?? ''}:${p.sfu_track_name ?? ''}`)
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
                    const recentlyActive =
                        Date.now() - lastSentMovingAt < 2200 ||
                        localActor.targetX !== null ||
                        Boolean(outgoingChat) ||
                        Boolean(outgoingEmoji);
                    syncTimer = setTimeout(runSync, recentlyActive ? 180 : 650);
                }
            }
        }
        runSync();

        let rafId = 0;
        let lastTime = performance.now();
        let lastMinimapAt = 0;
        const droneState = { x: 5, y: 14, z: 16, yaw: 0, pitch: -0.32 };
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
            const remoteChase = 1 - Math.exp(-12.5 * dt);
            const rotSmooth = 1 - Math.exp(-16 * dt);
            const camSmooth = 1 - Math.exp(-9.0 * dt);
            const prevLocalX = localActor.x;
            const prevLocalZ = localActor.z;

            campus.updateDoors(roomsRef.current);
            applyCipanasEnvironment();

            const curBuilding = campus.getBuildingAt(localActor.x, localActor.z, localActor.y);
            const inFps = checkFps(curBuilding);
            campus.updateRoofs?.(curBuilding?.slug || null, inFps);

            let dx = joyDx;
            let dz = joyDz;
            if (keys['w'] || keys['arrowup']) dz -= 1;
            if (keys['s'] || keys['arrowdown']) dz += 1;
            if (keys['a'] || keys['arrowleft']) dx -= 1;
            if (keys['d'] || keys['arrowright']) dx += 1;

            let moving = false;
            const baseSpeed = (localActor.bikeId ? 16.5 : (inFps ? 7.5 : 11.5)) * dt;

            if (droneModeRef.current) {
                const droneSpeed = 20 * dt;
                const sinY = Math.sin(droneState.yaw);
                const cosY = Math.cos(droneState.yaw);
                if (Math.abs(dx) > 0.05 || Math.abs(dz) > 0.05) {
                    const forward = -dz;
                    const strafe = dx;
                    droneState.x = Math.max(-68, Math.min(68, droneState.x + (forward * sinY - strafe * cosY) * droneSpeed));
                    droneState.z = Math.max(-72, Math.min(80, droneState.z + (forward * cosY + strafe * sinY) * droneSpeed));
                }
                if (keys['q']) droneState.y = Math.min(44, droneState.y + 12 * dt);
                if (keys['e']) droneState.y = Math.max(2.5, droneState.y - 12 * dt);
                dx = 0;
                dz = 0;
            } else if (Math.abs(dx) > 0.05 || Math.abs(dz) > 0.05) {
                if (!isSeatLockedByLearning()) {
                    standUpLocal();
                    localActor.pendingSeatId = null;
                    localActor.targetX = null;
                    localActor.targetZ = null;
                } else {
                    dx = 0;
                    dz = 0;
                }
            }
            if (droneModeRef.current) {
                const droneSpeed = 20 * dt;
                const sinY = Math.sin(droneState.yaw);
                const cosY = Math.cos(droneState.yaw);
                if (Math.abs(dx) > 0.05 || Math.abs(dz) > 0.05) {
                    const forward = -dz;
                    const strafe = dx;
                    droneState.x = Math.max(-68, Math.min(68, droneState.x + (forward * sinY - strafe * cosY) * droneSpeed));
                    droneState.z = Math.max(-72, Math.min(80, droneState.z + (forward * cosY + strafe * sinY) * droneSpeed));
                }
                if (keys['q']) droneState.y = Math.min(44, droneState.y + 12 * dt);
                if (keys['e']) droneState.y = Math.max(2.5, droneState.y - 12 * dt);
                dx = 0;
                dz = 0;
            } else if (Math.abs(dx) > 0.05 || Math.abs(dz) > 0.05) {
                const len = Math.hypot(dx, dz);
                const ix = dx / len;
                const iz = dz / len;

                let moveX = ix;
                let moveZ = iz;
                if (droneModeRef.current) {
                desiredCamPos.set(droneState.x, droneState.y, droneState.z);
                camera.position.lerp(desiredCamPos, 0.25);
                const cosP = Math.cos(droneState.pitch);
                lookTarget.set(
                    camera.position.x + Math.sin(droneState.yaw) * cosP * 10,
                    camera.position.y + Math.sin(droneState.pitch) * 10,
                    camera.position.z + Math.cos(droneState.yaw) * cosP * 10
                );
                camera.lookAt(lookTarget);
                localActor.mesh.visible = true;
                localActor.mesh.position.set(localActor.x, baseY + (localActor.seatId ? 0.14 : 0), localActor.z);
                localActor.lbl.wrap.style.display = 'none';
            } else if (inFps) {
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
                if (!campus.collides(nx, localActor.z, roomsRef.current, localActor.y)) localActor.x = nx;
                if (!campus.collides(localActor.x, nz, roomsRef.current, localActor.y)) localActor.z = nz;
                localActor.y = campus.getFloorHeightAt(localActor.x, localActor.z, localActor.y);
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
                    if (!campus.collides(nx, nz, roomsRef.current, localActor.y)) {
                        localActor.x = nx;
                        localActor.z = nz;
                        localActor.y = campus.getFloorHeightAt(localActor.x, localActor.z, localActor.y);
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

            const instVx = (localActor.x - prevLocalX) / dt;
            const instVz = (localActor.z - prevLocalZ) / dt;
            if (Math.hypot(instVx, instVz) > 28) {
                localActor.vx = 0;
                localActor.vz = 0;
            } else {
                localActor.vx = localActor.vx * 0.45 + instVx * 0.55;
                localActor.vz = localActor.vz * 0.45 + instVz * 0.55;
            }
            mePosRef.current.x = localActor.x;
            mePosRef.current.z = localActor.z;

            const baseY = localActor.y;
            const localSpk = canLocalSpeak() && localActor.micOn;
            const w = container.clientWidth;
            const h = container.clientHeight;

            if (droneModeRef.current) {
                desiredCamPos.set(droneState.x, droneState.y, droneState.z);
                camera.position.lerp(desiredCamPos, 0.25);
                const cosP = Math.cos(droneState.pitch);
                lookTarget.set(
                    camera.position.x + Math.sin(droneState.yaw) * cosP * 10,
                    camera.position.y + Math.sin(droneState.pitch) * 10,
                    camera.position.z + Math.cos(droneState.yaw) * cosP * 10
                );
                camera.lookAt(lookTarget);
                localActor.mesh.visible = true;
                localActor.mesh.position.set(localActor.x, baseY + (localActor.seatId ? 0.14 : 0), localActor.z);
                localActor.lbl.wrap.style.display = 'none';
            } else if (inFps) {
                if (localActor.bikeId) {
                    const activeBike = campus.bikes?.find((b) => b.id === localActor.bikeId);
                    if (activeBike) {
                        activeBike.x = localActor.x;
                        activeBike.z = localActor.z;
                        activeBike.rotY = localActor.fpsYaw;
                        activeBike.mesh.position.set(localActor.x, localActor.y, localActor.z);
                        activeBike.mesh.rotation.y = localActor.fpsYaw;
                    }
                }
                const eyeY = baseY + (localActor.seatId ? 0.98 : (localActor.bikeId ? 1.48 : 1.32));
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
                    baseY + (isPortrait ? 22 : 18),
                    localActor.z + (isPortrait ? 18 : 15)
                );
                camera.position.lerp(desiredCamPos, camSmooth);
                camera.lookAt(localActor.x, baseY + 0.75, localActor.z - 0.5);

                localActor.mesh.visible = true;
                localActor.mesh.position.set(localActor.x, baseY + (localActor.seatId ? 0.14 : 0), localActor.z);
                localActor.mesh.rotation.y = localActor.rotY;
                updateSchoolAvatarPose(localActor.mesh, {
                    moving,
                    walkPhase: localActor.walkPhase,
                    sitting: Boolean(localActor.seatId),
                    handRaised: localActor.handRaised,
                    speaking: localSpk,
                    throwing: Date.now() < localActor.throwUntil,
                    nowMs,
                });

                proj.set(localActor.x, baseY + (localActor.seatId ? 1.55 : 1.6), localActor.z).project(camera);
                if (proj.z < 1) {
                    const lx = Math.round((proj.x * 0.5 + 0.5) * w);
                    const ly = Math.round((-proj.y * 0.5 + 0.5) * h);
                    localActor.lbl.wrap.style.display = 'flex';
                    localActor.lbl.wrap.style.transform = `translate3d(${lx}px, ${ly}px, 0) translate(-50%, -100%)`;
                } else {
                    localActor.lbl.wrap.style.display = 'none';
                }
                const localLblText = `${localActor.handRaised ? '✋ ' : ''}${localActor.name}${localSpk ? ' 🎙️' : ''}`;
                const activeLocalChat = localActor.chatMessage && nowMs < localActor.chatExpiresAt ? localActor.chatMessage : '';
                const activeLocalEmoji = localActor.emojiReaction && nowMs < localActor.emojiExpiresAt ? localActor.emojiReaction : '';
                setLabelData(localActor.lbl, localLblText, activeLocalChat, activeLocalEmoji);
            }

            // Room labels (hidden in FPS / Drone mode)
            campus.buildings.forEach((b) => {
                if (inFps || droneModeRef.current) {
                    b.labelEl.style.display = 'none';
                    return;
                }
                const dist = Math.hypot(b.x - localActor.x, b.z - localActor.z);
                if (dist > 36) {
                    b.labelEl.style.display = 'none';
                    return;
                }
                proj.set(b.x, (b.floorY || 0) + 0.4, b.z + ((b.floorY || 0) > 0 ? 1.6 : 0)).project(camera);
                if (proj.z < 1) {
                    const bx = Math.round((proj.x * 0.5 + 0.5) * w);
                    const by = Math.round((-proj.y * 0.5 + 0.5) * h);
                    b.labelEl.style.display = 'block';
                    b.labelEl.style.transform = `translate3d(${bx}px, ${by}px, 0) translate(-50%, -50%)`;
                } else {
                    b.labelEl.style.display = 'none';
                }
            });

            // Remote avatars
            participantsRef.current.forEach((p) => {
                if (p.user_id === meUser.id) return;
                let rem = remoteActors.get(p.user_id);
                if (!rem) {
                    const mesh = createSchoolAvatar({
                        role: p.role,
                        gender: p.gender || 'L',
                        accentColor: p.color,
                        accessory: p.accessory || 'none',
                    });
                    scene.add(mesh);
                    rem = {
                        x: p.x,
                        z: p.z,
                        rotY: p.rot_y,
                        packetX: p.x,
                        packetZ: p.z,
                        packetRotY: p.rot_y,
                        packetAt: now,
                        vx: p.vx || 0,
                        vz: p.vz || 0,
                        seatId: p.seat_id,
                        walkPhase: 0,
                        lastSeenAt: now,
                        lastAccessory: p.accessory || 'none',
                        lastColor: p.color,
                        mesh,
                        lbl: createLabelWrap(false),
                    };
                    remoteActors.set(p.user_id, rem);
                }

                rem.lastSeenAt = now;
                rem.seatId = p.seat_id;

                // Detect freshly arrived server packet & update dead-reckoning anchor + velocity
                if (
                    Math.abs(p.x - rem.packetX) > 0.005 ||
                    Math.abs(p.z - rem.packetZ) > 0.005 ||
                    Math.abs((p.vx || 0) - rem.vx) > 0.05 ||
                    Math.abs((p.vz || 0) - rem.vz) > 0.05
                ) {
                    const elapsedSec = Math.max(0.08, (now - rem.packetAt) / 1000);
                    const hasServerVel = p.vx !== undefined || p.vz !== undefined;
                    rem.vx = hasServerVel ? (p.vx || 0) : Math.max(-18, Math.min(18, (p.x - rem.packetX) / elapsedSec));
                    rem.vz = hasServerVel ? (p.vz || 0) : Math.max(-18, Math.min(18, (p.z - rem.packetZ) / elapsedSec));
                    rem.packetX = p.x;
                    rem.packetZ = p.z;
                    rem.packetRotY = p.rot_y;
                    rem.packetAt = now;
                } else {
                    rem.packetRotY = p.rot_y;
                }

                // Extrapolate smoothly up to 480ms ahead using velocity so avatars never pause between packets
                const ageSec = p.seat_id ? 0 : Math.min(0.48, Math.max(0, (now - rem.packetAt) / 1000));
                const predX = rem.packetX + rem.vx * ageSec;
                const predZ = rem.packetZ + rem.vz * ageSec;

                const dist = Math.hypot(predX - rem.x, predZ - rem.z);
                if (dist > 26 || (p.seat_id && dist < 0.02)) {
                    rem.x = predX;
                    rem.z = predZ;
                } else {
                    rem.x += (predX - rem.x) * remoteChase;
                    rem.z += (predZ - rem.z) * remoteChase;
                }
                rem.mesh.visible = true;
                rem.rotY += shortestAngleDiff(rem.rotY, rem.packetRotY) * rotSmooth;

                const velMag = Math.hypot(rem.vx, rem.vz);
                const remMoving = !p.seat_id && ((velMag > 0.32 && (now - rem.packetAt) < 950) || dist > 0.07);
                if (remMoving) {
                    const strideRate = Math.min(22, Math.max(12, velMag * 1.3));
                    rem.walkPhase += dt * strideRate;
                }

                const remBuilding = campus.buildings.find((b) => b.slug === p.room_slug);
                const remBaseY = p.room_slug === 'panggung' ? 0.98 : (remBuilding?.floorY || 0);
                rem.mesh.position.set(rem.x, remBaseY + (p.seat_id ? 0.14 : 0), rem.z);
                rem.mesh.rotation.y = rem.rotY;

                const nextAcc = p.accessory || 'none';
                if (rem.lastAccessory !== nextAcc || rem.lastColor !== p.color) {
                    rem.lastAccessory = nextAcc;
                    rem.lastColor = p.color;
                    updateSchoolAvatarAppearance(rem.mesh, {
                        accessory: nextAcc,
                        accentColor: p.color,
                    });
                }

                const camDist = Math.hypot(rem.x - camera.position.x, rem.z - camera.position.z);
                if (camDist < 42) {
                    updateSchoolAvatarPose(rem.mesh, {
                        moving: remMoving,
                        walkPhase: rem.walkPhase,
                        sitting: Boolean(p.seat_id),
                        handRaised: Boolean(p.hand_raised),
                        speaking: Boolean(p.mic_on),
                        nowMs,
                    });

                    proj.set(rem.x, remBaseY + (p.seat_id ? 1.55 : 1.6), rem.z).project(camera);
                    if (proj.z < 1) {
                        const rx = Math.round((proj.x * 0.5 + 0.5) * w);
                        const ry = Math.round((-proj.y * 0.5 + 0.5) * h);
                        rem.lbl.wrap.style.display = 'flex';
                        rem.lbl.wrap.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -100%)`;
                    } else {
                        rem.lbl.wrap.style.display = 'none';
                    }
                    const remLblText = `${p.hand_raised ? '✋ ' : ''}${p.name}${p.mic_on ? ' 🎙️' : ''}`;
                    setLabelData(rem.lbl, remLblText, p.chat_message || '', p.emoji_reaction || '');
                } else {
                    rem.lbl.wrap.style.display = 'none';
                }
            });

            remoteActors.forEach((rem, uid) => {
                if (now - rem.lastSeenAt > 10000) {
                    scene.remove(rem.mesh);
                    rem.lbl.wrap.remove();
                    remoteActors.delete(uid);
                }
            });

            campus.animateCampusProps?.(nowMs);
            if (now - lastMinimapAt > 120) {
                lastMinimapAt = now;
                campus.drawMinimap(mCtx, localActor.x, localActor.z, participantsRef.current, meUser.id);
            }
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

    function openWhiteboardForRoom(slug) {
        if (!roomsState?.[slug]) return;
        setWhiteboardDraft(roomsState[slug]?.whiteboard_content || '');
        setWhiteboardRoomSlug(slug);
    }

    async function handleSaveAvatar(e) {
        e.preventDefault();
        setSavingAvatar(true);
        try {
            const res = await fetch('/space/avatar', {
                method: 'POST',
                headers: csrfHeaders(),
                body: JSON.stringify({ accessory: myAccessory, avatar_color: myColor }),
            });
            if (res.ok) {
                apiRef.current.updateLocalAvatar?.(myAccessory, myColor);
                setAvatarModalOpen(false);
                setNotice('✅ Tampilan seragam diperbarui');
                setTimeout(() => setNotice(null), 2000);
            }
        } finally {
            setSavingAvatar(false);
        }
    }

    async function handleSaveWhiteboard(e) {
        e.preventDefault();
        if (!whiteboardRoomSlug) return;
        setSavingWhiteboard(true);
        try {
            const res = await fetch(`/space/rooms/${whiteboardRoomSlug}/whiteboard`, {
                method: 'POST',
                headers: csrfHeaders(),
                body: JSON.stringify({ content: whiteboardDraft }),
            });
            if (res.ok) {
                const data = await res.json();
                setRoomsState((prev) => ({
                    ...prev,
                    [whiteboardRoomSlug]: {
                        ...prev[whiteboardRoomSlug],
                        whiteboard_content: data.whiteboard_content,
                    },
                }));
                if (roomsRef.current?.[whiteboardRoomSlug]) {
                    roomsRef.current[whiteboardRoomSlug].whiteboard_content = data.whiteboard_content;
                }
                setWhiteboardRoomSlug(null);
                setNotice('📋 Papan tulis disimpan');
                setTimeout(() => setNotice(null), 2000);
            }
        } finally {
            setSavingWhiteboard(false);
        }
    }

    async function handleSummon() {
        const res = await fetch('/space/summon', {
            method: 'POST',
            headers: csrfHeaders(),
            body: JSON.stringify({ room_slug: uiState.room, room_name: uiState.roomName }),
        });
        if (res.ok) {
            const data = await res.json();
            setActiveSummon(data.summon || null);
            setNotice(`📢 Panggilan ke ${uiState.roomName} terkirim`);
            setTimeout(() => setNotice(null), 2500);
        }
    }

    async function handleClaimBadge(e) {
        e.preventDefault();
        if (!activeBadgeModal || !badgeAnswer) return;
        setSubmittingBadge(true);
        setBadgeFeedback(null);
        try {
            const res = await fetch(`/space/badges/${activeBadgeModal.id}/claim`, {
                method: 'POST',
                headers: csrfHeaders(),
                body: JSON.stringify({ answer: badgeAnswer }),
            });
            const data = await res.json();
            if (res.ok && data.correct) {
                const nextIds = data.claimed_badge_ids || [];
                setClaimedBadgeIds(nextIds);
                setBadgeLeaderboard(data.badge_leaderboard || []);
                apiRef.current.updateClaimedBadges?.(nextIds);
                setBadgeFeedback({ ok: true, text: `🎉 Benar! Kamu mendapatkan ${activeBadgeModal.title} (+${activeBadgeModal.points} poin)!` });
                setNotice(`🏅 Lencana didapat (${nextIds.length}/${satriaBadges.length})`);
                setTimeout(() => setNotice(null), 2600);
            } else {
                setBadgeFeedback({ ok: false, text: data.message || 'Jawaban belum tepat, coba lagi!' });
            }
        } finally {
            setSubmittingBadge(false);
        }
    }

    useEffect(() => {
        if (!basketPlaying) return undefined;
        const meterTimer = setInterval(() => {
            setBasketMeter((prev) => {
                let next = prev + basketDirRef.current * 4.5;
                if (next >= 100) {
                    next = 100;
                    basketDirRef.current = -1;
                } else if (next <= 0) {
                    next = 0;
                    basketDirRef.current = 1;
                }
                return next;
            });
        }, 28);
        const countdownTimer = setInterval(() => {
            setBasketTimeLeft((prev) => {
                if (prev <= 1) {
                    setBasketPlaying(false);
                    const finalScore = basketScoreRef.current;
                    fetch('/space/games/basket', {
                        method: 'POST',
                        headers: csrfHeaders(),
                        body: JSON.stringify({ score: finalScore }),
                    })
                        .then((r) => (r.ok ? r.json() : null))
                        .then((data) => {
                            if (data?.basket_leaderboard) setBasketLeaderboard(data.basket_leaderboard);
                        })
                        .catch(() => {});
                    setBasketShotMsg(`⏱️ Waktu habis! Skor akhir: ${finalScore}`);
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
        return () => {
            clearInterval(meterTimer);
            clearInterval(countdownTimer);
        };
    }, [basketPlaying]);

    async function handleUploadLearningFile(e) {
        const file = e.target.files?.[0];
        if (!file || !roomsState?.[uiState.room]) return;
        setUploadingSlide(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
            const res = await fetch(`/space/rooms/${uiState.room}/learning-upload`, {
                method: 'POST',
                headers: { Accept: 'application/json', 'X-CSRF-TOKEN': token },
                body: fd,
            });
            if (res.ok) {
                const data = await res.json();
                setLearningForm((f) => ({
                    ...f,
                    slide_url: data.url,
                    title: f.title || data.filename.replace(/\.[^.]+$/, ''),
                }));
                setNotice(`✅ File ${data.filename} siap ditampilkan`);
                setTimeout(() => setNotice(null), 2400);
            } else {
                setNotice('⚠️ Gagal upload file (maks 20MB: PDF/PPT/PPTX/Gambar)');
                setTimeout(() => setNotice(null), 3000);
            }
        } finally {
            setUploadingSlide(false);
            e.target.value = '';
        }
    }

    function startBasketGame() {
        basketScoreRef.current = 0;
        basketDirRef.current = 1;
        setBasketScore(0);
        setBasketTimeLeft(30);
        setBasketMeter(20);
        setBasketLeaderboardOpen(false);
        setBasketShotMsg('Tekan TEMBAK saat jarum di zona hijau!');
        setBasketPlaying(true);
    }

    function shootBasket() {
        if (!basketPlaying) return;
        const dist = Math.abs(basketMeter - 50);
        let pts = 0;
        if (dist <= 8) {
            pts = 3;
            setBasketShotMsg('🔥 SWISH! +3 Poin!');
        } else if (dist <= 20) {
            pts = 2;
            setBasketShotMsg('🏀 Masuk Ring! +2 Poin');
        } else {
            setBasketShotMsg('😅 Meleset! Arahkan lebih dekat ke tengah');
        }

        apiRef.current.throwBasketball3D?.(pts);

        if (pts > 0) {
            setTimeout(() => {
                basketScoreRef.current += pts;
                setBasketScore(basketScoreRef.current);
            }, 420);
        }
    }

    const currentRoomObj = roomsState?.[uiState.room];
    const isLearningActive = Boolean(currentRoomObj?.learning_mode_active);
    const isSeatedLearningFocus = isSiswa && isLearningActive && Boolean(uiState.seatId);

    useEffect(() => {
        if (isSeatedLearningFocus) {
            setBoardMinimized(false);
            apiRef.current.focusBoardCamera?.();
        }
    }, [isSeatedLearningFocus, currentRoomObj?.learning_mode_type, currentRoomObj?.learning_payload?.updated_at]);

    useEffect(() => {
        setQuizAnswerResult(null);
    }, [currentRoomObj?.learning_payload?.quiz_question, uiState.room]);

    function openLearningStudio() {
        const rm = roomsState?.[uiState.room];
        const p = rm?.learning_payload || {};
        setLearningForm({
            active: rm?.learning_mode_active ?? true,
            type: rm?.learning_mode_type || 'board',
            title: p.title || '',
            board_text: p.board_text ?? rm?.whiteboard_content ?? '',
            slide_url: p.slide_url || '',
            slide_notes: p.slide_notes || '',
            quiz_question: p.quiz_question || '',
            quiz_options: {
                a: p.quiz_options?.a || '',
                b: p.quiz_options?.b || '',
                c: p.quiz_options?.c || '',
                d: p.quiz_options?.d || '',
            },
            quiz_correct: p.quiz_correct || 'a',
        });
        setLearningStudioOpen(true);
    }

    async function handleSaveLearningMode(e, overrideActive = null) {
        if (e) e.preventDefault();
        if (!roomsState?.[uiState.room]) return;
        setSavingLearning(true);
        const payloadToSend = {
            ...learningForm,
            active: overrideActive !== null ? overrideActive : learningForm.active,
        };
        try {
            const res = await fetch(`/space/rooms/${uiState.room}/learning-mode`, {
                method: 'POST',
                headers: csrfHeaders(),
                body: JSON.stringify(payloadToSend),
            });
            if (res.ok) {
                const data = await res.json();
                setRoomsState((prev) => ({
                    ...prev,
                    [uiState.room]: {
                        ...prev[uiState.room],
                        learning_mode_active: data.learning_mode_active,
                        learning_mode_type: data.learning_mode_type,
                        learning_payload: data.learning_payload,
                    },
                }));
                if (roomsRef.current?.[uiState.room]) {
                    roomsRef.current[uiState.room].learning_mode_active = data.learning_mode_active;
                    roomsRef.current[uiState.room].learning_mode_type = data.learning_mode_type;
                    roomsRef.current[uiState.room].learning_payload = data.learning_payload;
                }
                setLearningStudioOpen(false);
                setNotice(data.learning_mode_active ? '🎓 Learning Mode AKTIF — siswa duduk fokus ke board' : '🎓 Learning Mode dimatikan');
                setTimeout(() => setNotice(null), 2600);
            }
        } finally {
            setSavingLearning(false);
        }
    }

    async function handleSubmitLearningAnswer(optKey) {
        if (!roomsState?.[uiState.room] || submittingQuizAnswer) return;
        setSubmittingQuizAnswer(true);
        try {
            const res = await fetch(`/space/rooms/${uiState.room}/learning-answer`, {
                method: 'POST',
                headers: csrfHeaders(),
                body: JSON.stringify({ answer: optKey }),
            });
            if (res.ok) {
                const data = await res.json();
                setQuizAnswerResult({ answer: data.answer, correct: data.correct });
            }
        } finally {
            setSubmittingQuizAnswer(false);
        }
    }

    async function openCurhatModal() {
        setCurhatModalOpen(true);
        if (isGuruOrAdmin) {
            try {
                const res = await fetch('/space/curhats', { headers: { Accept: 'application/json' } });
                if (res.ok) {
                    const data = await res.json();
                    if (Array.isArray(data.curhats)) setCurhats(data.curhats);
                }
            } catch {}
        }
    }

    async function handleSaveWish(e) {
        e.preventDefault();
        if (!wishText.trim()) return;
        setSavingWish(true);
        try {
            const res = await fetch('/space/wishes', {
                method: 'POST',
                headers: csrfHeaders(),
                body: JSON.stringify({ message: wishText.trim(), color: wishColor }),
            });
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data.wishes)) setWishes(data.wishes);
                setWishText('');
                setNotice('🌳 Harapanmu sudah digantung di Pohon Harapan!');
                setTimeout(() => setNotice(null), 2500);
            }
        } finally {
            setSavingWish(false);
        }
    }

    async function handleSaveCurhat(e) {
        e.preventDefault();
        if (!curhatSubject.trim() || !curhatMessage.trim()) return;
        setSavingCurhat(true);
        try {
            const res = await fetch('/space/curhats', {
                method: 'POST',
                headers: csrfHeaders(),
                body: JSON.stringify({
                    subject: curhatSubject.trim(),
                    message: curhatMessage.trim(),
                    is_anonymous: curhatAnon,
                }),
            });
            if (res.ok) {
                setCurhatSubject('');
                setCurhatMessage('');
                setCurhatModalOpen(false);
                setNotice('💌 Pesan curhat aman terkirim ke Ruang BK');
                setTimeout(() => setNotice(null), 2600);
            }
        } finally {
            setSavingCurhat(false);
        }
    }

    async function handleSaveEnvironment(nextEnv) {
        setSavingEnv(true);
        try {
            const res = await fetch('/space/environment', {
                method: 'POST',
                headers: csrfHeaders(),
                body: JSON.stringify(nextEnv),
            });
            if (res.ok) {
                const data = await res.json();
                if (data.environment) {
                    envRef.current = data.environment;
                    lastEnvSigRef.current = JSON.stringify(data.environment);
                    setEnvState(data.environment);
                }
                setEnvModalOpen(false);
                setNotice('🌤️ Suasana Cipanas diperbarui');
                setTimeout(() => setNotice(null), 2200);
            }
        } finally {
            setSavingEnv(false);
        }
    }

    async function handleTriggerPhotoSession() {
        const res = await fetch('/space/photo-session', {
            method: 'POST',
            headers: csrfHeaders(),
        });
        if (res.ok) {
            const data = await res.json();
            if (data.photo_countdown) {
                lastPhotoIdRef.current = data.photo_countdown.id;
                setPhotoCountdown(data.photo_countdown);
            }
        }
    }

    useEffect(() => {
        if (!photoCountdown?.trigger_at_ms) return undefined;
        let captured = false;
        const timer = setInterval(() => {
            const remMs = photoCountdown.trigger_at_ms - Date.now();
            if (remMs > 0) {
                setPhotoSecondsLeft(Math.ceil(remMs / 1000));
            } else if (!captured) {
                captured = true;
                setPhotoSecondsLeft(null);
                setPhotoCountdown(null);
                setPhotoFlash(true);
                setTimeout(() => setPhotoFlash(false), 320);
                if (isGuruOrAdmin) {
                    apiRef.current.captureFramedPhoto?.();
                } else {
                    setNotice('📸 Cekrek! Foto bersama diambil oleh Guru');
                    setTimeout(() => setNotice(null), 2400);
                }
            }
        }, 120);
        return () => clearInterval(timer);
    }, [photoCountdown, isGuruOrAdmin]);

    const sameRoomParticipants = participantsState.filter((p) => p.room_slug === uiState.room);
    const canSpeakNow = isGuruOrAdmin || !uiState.isTeacherRoom || uiState.micAllowed;
    const isPublishing = canSpeakNow && uiState.micOn;
    const pubCount = isPublishing ? 1 : 0;
    const subCount = subCountState;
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
                .emoji-float {
                    font-size: 26px;
                    line-height: 1;
                    filter: drop-shadow(0 3px 6px rgba(0,0,0,0.22));
                    animation: emojiPop 0.35s ease-out;
                }
                @keyframes emojiPop {
                    0% { transform: scale(0.4) translateY(8px); opacity: 0; }
                    70% { transform: scale(1.15) translateY(-2px); opacity: 1; }
                    100% { transform: scale(1) translateY(0); opacity: 1; }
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

                        {activeSummon && activeSummon.id !== dismissedSummonId && uiState.room !== activeSummon.room_slug && (
                            <div className="absolute top-12 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50/95 px-3 py-2 text-xs text-amber-950 shadow-lg backdrop-blur">
                                <span className="font-semibold whitespace-nowrap">
                                    📢 {activeSummon.by} memanggil ke {activeSummon.room_name}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        apiRef.current.teleport?.(activeSummon.room_slug);
                                        setDismissedSummonId(activeSummon.id);
                                    }}
                                    className="rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer hover:bg-zinc-800"
                                >
                                    Gabung
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setDismissedSummonId(activeSummon.id)}
                                    className="px-1 text-zinc-500 cursor-pointer hover:text-zinc-900"
                                    title="Tutup"
                                >
                                    ✕
                                </button>
                            </div>
                        )}

                        <canvas
                            ref={minimapRef}
                            width={170}
                            height={220}
                            className="pointer-events-none absolute top-2.5 right-2.5 h-[135px] w-[104px] rounded-lg border border-zinc-900/80 bg-white/92 shadow-sm sm:h-[200px] sm:w-[155px]"
                        />

                        <div
                            ref={joystickZoneRef}
                            className={`absolute left-3 z-20 flex h-[84px] w-[84px] touch-none select-none items-center justify-center rounded-full border-2 border-white/80 bg-zinc-950/20 backdrop-blur-xs ${
                                isSiswa ? 'bottom-20' : 'bottom-3'
                            }`}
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

                    {/* Quick Emoji Picker */}
                    {emojiPickerOpen && (
                        <div
                            className={`absolute z-30 flex items-center gap-1 rounded-2xl border border-zinc-200 bg-white/95 p-1.5 shadow-xl backdrop-blur ${
                                isSiswa ? 'right-3 bottom-16' : 'bottom-16 left-3'
                            }`}
                        >
                            {['👏', '🎉', '❤️', '😂', '❓'].map((em) => (
                                <button
                                    key={em}
                                    type="button"
                                    onClick={() => {
                                        apiRef.current.showLocalEmoji?.(em);
                                        setEmojiPickerOpen(false);
                                    }}
                                    className="flex h-9 w-9 items-center justify-center rounded-xl text-lg cursor-pointer hover:bg-zinc-100"
                                >
                                    {em}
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
                        <div className="absolute right-3 bottom-3 z-20 flex max-w-[calc(100%-24px)] items-center gap-1.5 overflow-x-auto rounded-2xl border border-zinc-200/90 bg-white/92 p-1.5 shadow-lg backdrop-blur">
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
                                    setEmojiPickerOpen(false);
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
                                onClick={() => {
                                    setEmojiPickerOpen((v) => !v);
                                    setChatOpen(false);
                                    setSpeakerMenuOpen(false);
                                }}
                                title="Reaksi Emoji"
                                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border text-base cursor-pointer ${
                                    emojiPickerOpen ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white text-zinc-900'
                                }`}
                            >
                                😊
                            </button>
                            <button
                                type="button"
                                onClick={() => setAvatarModalOpen(true)}
                                title="Seragam & Aksesoris"
                                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-white text-base text-zinc-900 cursor-pointer"
                            >
                                👕
                            </button>
                            {currentRoomHasDoor && (
                                <button
                                    type="button"
                                    onClick={() => openWhiteboardForRoom(uiState.room)}
                                    title="Papan Tulis"
                                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-white text-base text-zinc-900 cursor-pointer"
                                >
                                    📋
                                </button>
                            )}
                            {(uiState.room === 'lapangan' || uiState.room === 'yard') && (
                                <button
                                    type="button"
                                    onClick={() => setMadingModalOpen(true)}
                                    title="Mading Digital"
                                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-white text-base text-zinc-900 cursor-pointer"
                                >
                                    📰
                                </button>
                            )}
                            {uiState.room === 'ruang-passus' && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => setTrophyModalOpen(true)}
                                        title="Piala PASSUS"
                                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-white text-base text-zinc-900 cursor-pointer"
                                    >
                                        🏆
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setPassusPhotoModalOpen(true)}
                                        title="Galeri Foto PASSUS"
                                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-white text-base text-zinc-900 cursor-pointer"
                                    >
                                        🖼️
                                    </button>
                                </>
                            )}
                            <button
                                type="button"
                                onClick={() => setBadgeProgressOpen(true)}
                                title={`Lencana SATRIA (${claimedBadgeIds.length}/${satriaBadges.length})`}
                                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-amber-300 bg-amber-50 text-base text-amber-900 cursor-pointer"
                            >
                                🏅
                            </button>
                            {(uiState.room === 'gazebo-taman' || uiState.room === 'yard') && (
                                <button
                                    type="button"
                                    onClick={() => setWishModalOpen(true)}
                                    title="Pohon Harapan"
                                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-base text-emerald-900 cursor-pointer"
                                >
                                    🌳
                                </button>
                            )}
                            {uiState.room === 'ruang-konseling' && (
                                <button
                                    type="button"
                                    onClick={openCurhatModal}
                                    title="Kotak Curhat BK"
                                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-violet-200 bg-violet-50 text-base text-violet-900 cursor-pointer"
                                >
                                    💌
                                </button>
                            )}
                            {uiState.room === 'lapangan' && (
                                <button
                                    type="button"
                                    onClick={() => setBasketModalOpen(true)}
                                    title="Mini-Game Basket"
                                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-orange-300 bg-orange-50 text-base text-orange-900 cursor-pointer"
                                >
                                    🏀
                                </button>
                            )}
                            {(uiState.room === 'lapangan' || uiState.bikeId) && (
                                <button
                                    type="button"
                                    onClick={() => apiRef.current.toggleBike?.()}
                                    title={uiState.bikeId ? 'Turun dari Sepeda' : 'Naik Sepeda'}
                                    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border text-base cursor-pointer ${
                                        uiState.bikeId ? 'border-emerald-500 bg-emerald-600 text-white' : 'border-zinc-200 bg-white text-zinc-900'
                                    }`}
                                >
                                    🚲
                                </button>
                            )}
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
                                disabled={isSeatedLearningFocus}
                                onClick={() => apiRef.current.toggleSit?.()}
                                title={isSeatedLearningFocus ? 'Terkunci selama Learning Mode' : 'Duduk / Berdiri'}
                                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border text-base cursor-pointer disabled:opacity-45 ${
                                    uiState.seatId ? 'border-blue-300 bg-blue-50 text-blue-900' : 'border-zinc-200 bg-white text-zinc-900'
                                }`}
                            >
                                {isSeatedLearningFocus ? '🔒' : '🪑'}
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
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEmojiPickerOpen((v) => !v);
                                        setChatOpen(false);
                                        setSpeakerMenuOpen(false);
                                    }}
                                    className={`inline-flex items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                                        emojiPickerOpen ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white text-zinc-900'
                                    }`}
                                >
                                    😊 Reaksi
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setAvatarModalOpen(true)}
                                    className="inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer hover:bg-zinc-50"
                                >
                                    👕 Seragam
                                </button>
                                {currentRoomHasDoor && (
                                    <button
                                        type="button"
                                        onClick={() => openWhiteboardForRoom(uiState.room)}
                                        className="inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer hover:bg-zinc-50"
                                    >
                                        📋 Papan Tulis
                                    </button>
                                )}
                                {currentRoomHasDoor && (
                                    <button
                                        type="button"
                                        onClick={() => apiRef.current.sitAtTeacherDesk?.()}
                                        className={`inline-flex items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                                            uiState.isTeacherSeat
                                                ? 'border-blue-300 bg-blue-50 text-blue-900'
                                                : 'border-zinc-200 bg-white text-zinc-900 hover:bg-zinc-50'
                                        }`}
                                    >
                                        {uiState.seatId ? '🪑 Berdiri' : '🪑 Duduk Meja Guru'}
                                    </button>
                                )}
                                {currentRoomHasDoor && uiState.isTeacherSeat && (
                                    <button
                                        type="button"
                                        onClick={openLearningStudio}
                                        className={`inline-flex items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                                            isLearningActive
                                                ? 'border-indigo-500 bg-indigo-600 text-white hover:bg-indigo-500'
                                                : 'border-indigo-200 bg-indigo-50 text-indigo-900 hover:bg-indigo-100'
                                        }`}
                                    >
                                        🎓 Learning Mode{isLearningActive ? ': ON' : ''}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setEnvModalOpen(true)}
                                    className="inline-flex items-center justify-center rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 cursor-pointer hover:bg-sky-100"
                                >
                                    🌤️ Cuaca &amp; Api Unggun
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const next = !droneMode;
                                        setDroneMode(next);
                                        apiRef.current.setDroneEnabled?.(next);
                                    }}
                                    className={`inline-flex items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                                        droneMode ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-zinc-200 bg-white hover:bg-zinc-50'
                                    }`}
                                >
                                    🚁 {droneMode ? 'Drone: ON' : 'Drone Cam'}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleTriggerPhotoSession}
                                    className="inline-flex items-center justify-center rounded-lg border border-zinc-900 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer hover:bg-zinc-800"
                                >
                                    📸 Foto Bersama
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setWishModalOpen(true)}
                                    className="inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer hover:bg-zinc-50"
                                >
                                    🌳 Harapan
                                </button>
                                <button
                                    type="button"
                                    onClick={openCurhatModal}
                                    className="inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer hover:bg-zinc-50"
                                >
                                    💌 Curhat BK
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSummon}
                                    className="inline-flex items-center justify-center rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 cursor-pointer hover:bg-amber-100"
                                >
                                    📢 Panggil Siswa
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMadingModalOpen(true)}
                                    className="inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer hover:bg-zinc-50"
                                >
                                    📰 Mading
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setTrophyModalOpen(true)}
                                    className="inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer hover:bg-zinc-50"
                                >
                                    🏆 Piala
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPassusPhotoModalOpen(true)}
                                    className="inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer hover:bg-zinc-50"
                                >
                                    🖼️ Foto PASSUS
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setBadgeProgressOpen(true)}
                                    className="inline-flex items-center justify-center rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 cursor-pointer hover:bg-amber-100"
                                >
                                    🏅 Lencana ({claimedBadgeIds.length}/{satriaBadges.length})
                                </button>
                                {(uiState.room === 'gazebo-taman' || uiState.room === 'yard') && (
                                <button
                                    type="button"
                                    onClick={() => setWishModalOpen(true)}
                                    title="Pohon Harapan"
                                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-base text-emerald-900 cursor-pointer"
                                >
                                    🌳
                                </button>
                            )}
                            {uiState.room === 'ruang-konseling' && (
                                <button
                                    type="button"
                                    onClick={openCurhatModal}
                                    title="Kotak Curhat BK"
                                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-violet-200 bg-violet-50 text-base text-violet-900 cursor-pointer"
                                >
                                    💌
                                </button>
                            )}
                            {uiState.room === 'lapangan' && (
                                    <button
                                        type="button"
                                        onClick={() => setBasketModalOpen(true)}
                                        className="inline-flex items-center justify-center rounded-lg border border-orange-300 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-900 cursor-pointer hover:bg-orange-100"
                                    >
                                        🏀 Mini-Game Basket
                                    </button>
                                )}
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

            {/* Drone Cam Altitude Controls */}
            {droneMode && isGuruOrAdmin && (
                <div className="fixed top-20 right-4 z-40 flex flex-col gap-1.5 rounded-2xl border border-zinc-700 bg-zinc-950/90 p-2 text-xs text-white shadow-xl backdrop-blur">
                    <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">🚁 Drone Cam</div>
                    <button
                        type="button"
                        onClick={() => apiRef.current.moveDroneAltitude?.(3)}
                        className="rounded-lg bg-zinc-800 px-2.5 py-1.5 font-semibold cursor-pointer hover:bg-zinc-700"
                    >
                        ⬆️ Naik (Q)
                    </button>
                    <button
                        type="button"
                        onClick={() => apiRef.current.moveDroneAltitude?.(-3)}
                        className="rounded-lg bg-zinc-800 px-2.5 py-1.5 font-semibold cursor-pointer hover:bg-zinc-700"
                    >
                        ⬇️ Turun (E)
                    </button>
                </div>
            )}

            {/* Foto Bersama Countdown & Flash */}
            {photoSecondsLeft !== null && (
                <div className="pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/30">
                    <div className="text-7xl font-black text-white drop-shadow-2xl animate-bounce">{photoSecondsLeft}</div>
                    <div className="mt-2 rounded-full bg-zinc-950/80 px-4 py-1.5 text-sm font-bold text-amber-300">
                        📸 Bersiap Foto Bersama!
                    </div>
                </div>
            )}
            {photoFlash && <div className="pointer-events-none fixed inset-0 z-50 bg-white/90" />}

            {/* Captured Framed Photo Preview Modal */}
            {capturedPhotoUrl && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-xl rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-base font-bold text-zinc-900">📸 Foto Kenangan Virtual Satria</h2>
                            <button
                                type="button"
                                onClick={() => setCapturedPhotoUrl(null)}
                                className="rounded-lg px-2 py-1 text-xs font-semibold text-zinc-500 cursor-pointer hover:bg-zinc-100"
                            >
                                ✕ Tutup
                            </button>
                        </div>
                        <img src={capturedPhotoUrl} alt="Foto Bersama Virtual Satria" className="mb-3 w-full rounded-xl border border-zinc-200" />
                        <div className="flex justify-end gap-2">
                            <a
                                href={capturedPhotoUrl}
                                download={`virtual-satria-${Date.now()}.png`}
                                className="rounded-xl bg-[#021A54] px-4 py-2 text-xs font-bold text-white hover:bg-[#032675]"
                            >
                                ⬇️ Simpan Foto PNG
                            </a>
                        </div>
                    </div>
                </div>
            )}

            {/* Cuaca & Waktu Cipanas + Api Unggun Modal */}
            {envModalOpen && isGuruOrAdmin && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-base font-bold text-zinc-900">🌤️ Cuaca Cipanas &amp; Api Unggun</h2>
                            <button
                                type="button"
                                onClick={() => setEnvModalOpen(false)}
                                className="rounded-lg px-2 py-1 text-xs font-semibold text-zinc-500 cursor-pointer hover:bg-zinc-100"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="mb-3">
                            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">Waktu Kampus</label>
                            <div className="grid grid-cols-5 gap-1.5">
                                {[
                                    { id: 'auto', label: 'Auto WIB' },
                                    { id: 'pagi', label: '🌅 Pagi' },
                                    { id: 'siang', label: '☀️ Siang' },
                                    { id: 'sore', label: '🌇 Sore' },
                                    { id: 'malam', label: '🌙 Malam' },
                                ].map((t) => (
                                    <button
                                        key={t.id}
                                        type="button"
                                        onClick={() => setEnvState((prev) => ({ ...prev, time_mode: t.id }))}
                                        className={`rounded-lg border py-2 text-[11px] font-semibold cursor-pointer ${
                                            envState.time_mode === t.id ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white'
                                        }`}
                                    >
                                        {t.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="mb-3">
                            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">Cuaca Khas Cipanas</label>
                            <div className="grid grid-cols-3 gap-2">
                                {[
                                    { id: 'auto', label: 'Otomatis' },
                                    { id: 'cerah', label: '☀️ Cerah' },
                                    { id: 'kabut', label: '🌫️ Kabut Sejuk' },
                                ].map((wOpt) => (
                                    <button
                                        key={wOpt.id}
                                        type="button"
                                        onClick={() => setEnvState((prev) => ({ ...prev, weather: wOpt.id }))}
                                        className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                                            envState.weather === wOpt.id ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white'
                                        }`}
                                    >
                                        {wOpt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <label className="mb-4 flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 p-3 text-xs font-semibold text-orange-950 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={Boolean(envState.campfire)}
                                onChange={(e) => setEnvState((prev) => ({ ...prev, campfire: e.target.checked }))}
                                className="h-4 w-4 accent-orange-600"
                            />
                            🔥 Nyalakan Api Unggun Pramuka di Lapangan SATRIA
                        </label>

                        <div className="flex flex-wrap justify-between gap-2">
                            <button
                                type="button"
                                onClick={() => handleSaveEnvironment({ time_mode: 'malam', weather: 'cerah', campfire: true })}
                                className="rounded-xl border border-orange-300 bg-orange-100 px-3 py-2 text-xs font-bold text-orange-950 cursor-pointer hover:bg-orange-200"
                            >
                                🔥 Preset Malam Api Unggun
                            </button>
                            <button
                                type="button"
                                disabled={savingEnv}
                                onClick={() => handleSaveEnvironment(envState)}
                                className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-bold text-white cursor-pointer hover:bg-zinc-800 disabled:opacity-50"
                            >
                                {savingEnv ? 'Menyimpan...' : 'Terapkan'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Pohon Harapan Gazebo Modal */}
            {wishModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-base font-bold text-zinc-900">🌳 Pohon Harapan Gazebo Taman</h2>
                            <button
                                type="button"
                                onClick={() => setWishModalOpen(false)}
                                className="rounded-lg px-2 py-1 text-xs font-semibold text-zinc-500 cursor-pointer hover:bg-zinc-100"
                            >
                                ✕ Tutup
                            </button>
                        </div>

                        <form onSubmit={handleSaveWish} className="mb-4 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                            <textarea
                                rows={2}
                                maxLength={240}
                                value={wishText}
                                onChange={(e) => setWishText(e.target.value)}
                                placeholder="Tulis cita-cita, harapan, atau pesan kenanganmu untuk digantung di pohon..."
                                className="w-full rounded-lg border border-zinc-200 bg-white p-2.5 text-xs focus:border-zinc-900 focus:outline-none"
                                required
                            />
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                    {['#F59E0B', '#EC4899', '#10B981', '#3B82F6', '#8B5CF6'].map((c) => (
                                        <button
                                            key={c}
                                            type="button"
                                            onClick={() => setWishColor(c)}
                                            className={`h-6 w-6 rounded-full border-2 cursor-pointer ${wishColor === c ? 'border-zinc-900 scale-110' : 'border-white'}`}
                                            style={{ backgroundColor: c }}
                                        />
                                    ))}
                                </div>
                                <button
                                    type="submit"
                                    disabled={savingWish}
                                    className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer hover:bg-emerald-600 disabled:opacity-50"
                                >
                                    {savingWish ? 'Menggantung...' : '🎀 Gantung Harapan'}
                                </button>
                            </div>
                        </form>

                        <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                            {wishes.map((w) => (
                                <div
                                    key={w.id}
                                    className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs"
                                    style={{ borderLeftWidth: 4, borderLeftColor: w.color || '#F59E0B' }}
                                >
                                    <div className="font-bold text-zinc-900">{w.author_name}</div>
                                    <p className="mt-0.5 text-zinc-700">{w.message}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Kotak Curhat Ruang BK Modal */}
            {curhatModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-base font-bold text-zinc-900">💌 Kotak Curhat Ruang BK</h2>
                            <button
                                type="button"
                                onClick={() => setCurhatModalOpen(false)}
                                className="rounded-lg px-2 py-1 text-xs font-semibold text-zinc-500 cursor-pointer hover:bg-zinc-100"
                            >
                                ✕ Tutup
                            </button>
                        </div>

                        {isGuruOrAdmin ? (
                            <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
                                {curhats.length === 0 ? (
                                    <p className="py-6 text-center text-xs text-zinc-500">Belum ada surat curhat masuk di Kotak BK.</p>
                                ) : (
                                    curhats.map((c) => (
                                        <div key={c.id} className="rounded-xl border border-violet-200 bg-violet-50/60 p-3 text-xs">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-bold text-violet-950">{c.subject}</span>
                                                <span className="rounded-full bg-violet-200 px-2 py-0.5 text-[10px] font-bold text-violet-900">
                                                    {c.sender_name}
                                                </span>
                                            </div>
                                            <p className="mt-1 whitespace-pre-line text-zinc-700">{c.message}</p>
                                        </div>
                                    ))
                                )}
                            </div>
                        ) : (
                            <form onSubmit={handleSaveCurhat} className="space-y-3">
                                <p className="text-xs text-zinc-600">
                                    Ceritakan keluh kesah atau konsultasi belajarmu secara aman. Hanya Guru/Admin BK yang dapat membaca kotak ini.
                                </p>
                                <input
                                    type="text"
                                    maxLength={120}
                                    value={curhatSubject}
                                    onChange={(e) => setCurhatSubject(e.target.value)}
                                    placeholder="Topik singkat (misal: Kesulitan belajar / Pertemanan)"
                                    className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs focus:border-zinc-900 focus:outline-none"
                                    required
                                />
                                <textarea
                                    rows={4}
                                    maxLength={1500}
                                    value={curhatMessage}
                                    onChange={(e) => setCurhatMessage(e.target.value)}
                                    placeholder="Tulis pesanmu untuk Guru BK..."
                                    className="w-full rounded-xl border border-zinc-200 p-3 text-xs focus:border-zinc-900 focus:outline-none"
                                    required
                                />
                                <label className="flex items-center gap-2 text-xs font-semibold text-zinc-700 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={curhatAnon}
                                        onChange={(e) => setCurhatAnon(e.target.checked)}
                                        className="h-4 w-4 accent-violet-600"
                                    />
                                    Kirim sebagai Anonim (tanpa nama)
                                </label>
                                <button
                                    type="submit"
                                    disabled={savingCurhat}
                                    className="w-full rounded-xl bg-violet-700 py-2.5 text-xs font-bold text-white cursor-pointer hover:bg-violet-600 disabled:opacity-50"
                                >
                                    {savingCurhat ? 'Mengirim...' : '💌 Masukkan ke Kotak BK'}
                                </button>
                            </form>
                        )}
                    </div>
                </div>
            )}

            {/* Mading Digital Modal */}
            {madingModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-base font-bold text-zinc-900">📰 Mading Digital SMPN 1 Cipanas</h2>
                            <button
                                type="button"
                                onClick={() => setMadingModalOpen(false)}
                                className="rounded-lg px-2 py-1 text-xs font-semibold text-zinc-500 cursor-pointer hover:bg-zinc-100"
                            >
                                ✕ Tutup
                            </button>
                        </div>
                        <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
                            {madingPosts.length === 0 ? (
                                <p className="py-6 text-center text-xs text-zinc-500">Belum ada pengumuman di Mading.</p>
                            ) : (
                                madingPosts.map((post) => (
                                    <div key={post.id} className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                                        <div className="flex items-center justify-between gap-2">
                                            <h3 className="text-sm font-bold text-zinc-900">{post.title}</h3>
                                            <span className="text-[11px] text-zinc-500">{post.published_at}</span>
                                        </div>
                                        <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-zinc-700">{post.content}</p>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Galeri Foto Ruang PASSUS Modal */}
            {passusPhotoModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-base font-bold text-zinc-900">🖼️ Galeri Gantungan Foto PASSUS</h2>
                            <button
                                type="button"
                                onClick={() => setPassusPhotoModalOpen(false)}
                                className="rounded-lg px-2 py-1 text-xs font-semibold text-zinc-500 cursor-pointer hover:bg-zinc-100"
                            >
                                ✕ Tutup
                            </button>
                        </div>
                        <div className="max-h-96 overflow-y-auto pr-1">
                            {passusPhotos.length === 0 ? (
                                <p className="py-8 text-center text-xs text-zinc-500">
                                    Belum ada foto diunggah. Admin dapat mengunggah foto pada tab Piala PASSUS di Dashboard Admin.
                                </p>
                            ) : (
                                <div className="grid gap-3 sm:grid-cols-2">
                                    {passusPhotos.map((p) => (
                                        <div key={p.id} className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50">
                                            <img src={p.image_url} alt={p.title} className="h-44 w-full object-cover" />
                                            <div className="p-2.5">
                                                <div className="text-xs font-bold text-zinc-900">{p.title}</div>
                                                {p.caption && <p className="mt-0.5 text-[11px] text-zinc-600">{p.caption}</p>}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Piala PASSUS Modal */}
            {trophyModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-base font-bold text-zinc-900">🏆 Etalase Piala Ruang PASSUS</h2>
                            <button
                                type="button"
                                onClick={() => setTrophyModalOpen(false)}
                                className="rounded-lg px-2 py-1 text-xs font-semibold text-zinc-500 cursor-pointer hover:bg-zinc-100"
                            >
                                ✕ Tutup
                            </button>
                        </div>
                        <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
                            {trophies.length === 0 ? (
                                <p className="py-6 text-center text-xs text-zinc-500">Belum ada data piala.</p>
                            ) : (
                                trophies.map((t) => (
                                    <div key={t.id} className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                                        <div className="flex items-center justify-between gap-2">
                                            <h3 className="text-sm font-bold text-zinc-900">🏆 {t.title}</h3>
                                            <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-950">{t.year}</span>
                                        </div>
                                        <div className="mt-0.5 text-xs font-semibold text-amber-900">
                                            {t.rank} • Tingkat {t.level}
                                        </div>
                                        {t.description && <p className="mt-1 text-xs text-zinc-700">{t.description}</p>}
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Kustomisasi Seragam & Aksesoris Modal */}
            {avatarModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <form onSubmit={handleSaveAvatar} className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-base font-bold text-zinc-900">👕 Seragam & Aksesoris</h2>
                            <button
                                type="button"
                                onClick={() => setAvatarModalOpen(false)}
                                className="rounded-lg px-2 py-1 text-xs font-semibold text-zinc-500 cursor-pointer hover:bg-zinc-100"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="mb-3">
                            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">Aksesoris Kepala</label>
                            <div className="grid grid-cols-2 gap-2">
                                {[
                                    { id: 'none', label: 'Tanpa Aksesoris' },
                                    { id: 'hijab', label: '🧕 Hijab Putih' },
                                    { id: 'topi', label: '🧢 Topi Upacara' },
                                    { id: 'peci', label: '🎩 Peci Hitam' },
                                ].map((item) => (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => setMyAccessory(item.id)}
                                        className={`rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                                            myAccessory === item.id
                                                ? 'border-zinc-900 bg-zinc-900 text-white'
                                                : 'border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50'
                                        }`}
                                    >
                                        {item.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="mb-4">
                            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">Warna Tas / Aksen</label>
                            <div className="flex flex-wrap gap-2">
                                {['#3B82F6', '#EC4899', '#10B981', '#F59E0B', '#8B5CF6', '#EF4444', '#18181B'].map((c) => (
                                    <button
                                        key={c}
                                        type="button"
                                        onClick={() => setMyColor(c)}
                                        className={`h-8 w-8 rounded-full border-2 cursor-pointer ${
                                            myColor === c ? 'border-zinc-900 scale-110' : 'border-white shadow'
                                        }`}
                                        style={{ backgroundColor: c }}
                                        title={c}
                                    />
                                ))}
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={savingAvatar}
                            className="w-full rounded-xl bg-zinc-900 py-2.5 text-xs font-bold text-white cursor-pointer hover:bg-zinc-800 disabled:opacity-50"
                        >
                            {savingAvatar ? 'Menyimpan...' : 'Simpan Tampilan'}
                        </button>
                    </form>
                </div>
            )}

            {/* Papan Tulis Interaktif Modal */}
            {whiteboardRoomSlug && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-base font-bold text-zinc-900">
                                📋 Papan Tulis — {roomsState?.[whiteboardRoomSlug]?.name || whiteboardRoomSlug}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setWhiteboardRoomSlug(null)}
                                className="rounded-lg px-2 py-1 text-xs font-semibold text-zinc-500 cursor-pointer hover:bg-zinc-100"
                            >
                                ✕ Tutup
                            </button>
                        </div>

                        {isGuruOrAdmin ? (
                            <form onSubmit={handleSaveWhiteboard} className="space-y-3">
                                <textarea
                                    rows={6}
                                    maxLength={2000}
                                    value={whiteboardDraft}
                                    onChange={(e) => setWhiteboardDraft(e.target.value)}
                                    placeholder="Tulis materi pelajaran, tugas, atau pengumuman untuk kelas ini..."
                                    className="w-full rounded-xl border border-zinc-200 bg-emerald-950 p-3.5 text-sm leading-relaxed text-emerald-50 placeholder:text-emerald-400/60 focus:border-zinc-900 focus:outline-none"
                                />
                                <div className="flex justify-end gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setWhiteboardRoomSlug(null)}
                                        className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 cursor-pointer"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={savingWhiteboard}
                                        className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-bold text-white cursor-pointer hover:bg-zinc-800 disabled:opacity-50"
                                    >
                                        {savingWhiteboard ? 'Menyimpan...' : 'Simpan ke Papan Tulis'}
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <div className="min-h-[140px] whitespace-pre-line rounded-xl border border-emerald-900 bg-emerald-950 p-4 text-sm leading-relaxed text-emerald-50">
                                {roomsState?.[whiteboardRoomSlug]?.whiteboard_content || 'Papan tulis masih kosong.'}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Kuis & Klaim Lencana SATRIA Modal */}
            {activeBadgeModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <form onSubmit={handleClaimBadge} className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl">
                        <div className="mb-2 flex items-center justify-between">
                            <div>
                                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-600">
                                    📍 {activeBadgeModal.location_name}
                                </div>
                                <h2 className="text-base font-bold text-zinc-900">🏅 {activeBadgeModal.title}</h2>
                            </div>
                            <button
                                type="button"
                                onClick={() => setActiveBadgeModal(null)}
                                className="rounded-lg px-2 py-1 text-xs font-semibold text-zinc-500 cursor-pointer hover:bg-zinc-100"
                            >
                                ✕
                            </button>
                        </div>

                        {claimedBadgeIds.includes(activeBadgeModal.id) ? (
                            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center text-xs font-semibold text-emerald-900">
                                ✅ Lencana ini sudah kamu dapatkan! (+{activeBadgeModal.points} poin)
                            </div>
                        ) : (
                            <>
                                <p className="mb-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm font-semibold text-zinc-900">
                                    {activeBadgeModal.question}
                                </p>
                                <div className="mb-3 space-y-2">
                                    {[
                                        { key: 'a', label: activeBadgeModal.option_a },
                                        { key: 'b', label: activeBadgeModal.option_b },
                                        { key: 'c', label: activeBadgeModal.option_c },
                                        { key: 'd', label: activeBadgeModal.option_d },
                                    ].map((opt) => (
                                        <button
                                            key={opt.key}
                                            type="button"
                                            onClick={() => setBadgeAnswer(opt.key)}
                                            className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold cursor-pointer ${
                                                badgeAnswer === opt.key
                                                    ? 'border-zinc-900 bg-zinc-900 text-white'
                                                    : 'border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50'
                                            }`}
                                        >
                                            <span className="uppercase">{opt.key}.</span>
                                            <span>{opt.label}</span>
                                        </button>
                                    ))}
                                </div>

                                {badgeFeedback && (
                                    <p
                                        className={`mb-3 rounded-xl p-2.5 text-xs font-semibold ${
                                            badgeFeedback.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'
                                        }`}
                                    >
                                        {badgeFeedback.text}
                                    </p>
                                )}

                                <button
                                    type="submit"
                                    disabled={!badgeAnswer || submittingBadge}
                                    className="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-zinc-950 cursor-pointer hover:bg-amber-400 disabled:opacity-50"
                                >
                                    {submittingBadge ? 'Memeriksa...' : 'Jawab & Klaim Lencana'}
                                </button>
                            </>
                        )}
                    </form>
                </div>
            )}

            {/* Progress & Leaderboard Lencana SATRIA Modal */}
            {badgeProgressOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-base font-bold text-zinc-900">
                                🏅 Berburu Lencana SATRIA ({claimedBadgeIds.length}/{satriaBadges.length})
                            </h2>
                            <button
                                type="button"
                                onClick={() => setBadgeProgressOpen(false)}
                                className="rounded-lg px-2 py-1 text-xs font-semibold text-zinc-500 cursor-pointer hover:bg-zinc-100"
                            >
                                ✕ Tutup
                            </button>
                        </div>

                        <p className="mb-3 text-xs text-zinc-600">
                            Cari &amp; klik permata emas 3D di berbagai sudut sekolah, lalu jawab soal kuisnya untuk mengumpulkan semua lencana!
                        </p>

                        <div className="mb-4 grid max-h-48 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                            {satriaBadges.map((b) => {
                                const done = claimedBadgeIds.includes(b.id);
                                return (
                                    <div
                                        key={b.id}
                                        className={`rounded-xl border p-2.5 text-xs ${
                                            done ? 'border-emerald-200 bg-emerald-50 text-emerald-950' : 'border-zinc-200 bg-zinc-50 text-zinc-800'
                                        }`}
                                    >
                                        <div className="font-bold">
                                            {done ? '✅' : '🔒'} {b.title}
                                        </div>
                                        <div className="text-[11px] opacity-80">📍 {b.location_name}</div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                            <div className="mb-1.5 text-xs font-bold text-amber-950">🏆 Papan Peringkat Penjelajah</div>
                            {badgeLeaderboard.length === 0 ? (
                                <p className="text-[11px] text-zinc-600">Belum ada yang mengklaim lencana.</p>
                            ) : (
                                <div className="space-y-1 text-xs">
                                    {badgeLeaderboard.map((row, idx) => (
                                        <div key={row.user_id} className="flex items-center justify-between">
                                            <span className="font-semibold">
                                                #{idx + 1} {row.name}
                                            </span>
                                            <span className="font-mono text-[11px] font-bold text-amber-900">
                                                {row.badge_count} lencana ({row.total_points} pts)
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Mini-Game Basket HUD (transparan di atas dunia 3D agar avatar terlihat melempar bola) */}
            {basketModalOpen && (
                <>
                    <div className="pointer-events-auto fixed top-14 left-1/2 z-40 flex w-[calc(100%-24px)] max-w-md -translate-x-1/2 items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-zinc-950/90 px-4 py-2.5 text-white shadow-xl backdrop-blur">
                        <div className="flex items-center gap-3">
                            <div>
                                <div className="text-[10px] uppercase tracking-wider text-zinc-400">Skor</div>
                                <div className="text-lg font-black text-amber-400 leading-none">{basketScore}</div>
                            </div>
                            <div className="h-6 w-px bg-zinc-700" />
                            <div>
                                <div className="text-[10px] uppercase tracking-wider text-zinc-400">Waktu</div>
                                <div className="text-lg font-black leading-none">{basketTimeLeft}d</div>
                            </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => setBasketLeaderboardOpen((v) => !v)}
                                className="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-amber-300 cursor-pointer hover:bg-zinc-700"
                            >
                                🏆 Skor
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setBasketPlaying(false);
                                    setBasketModalOpen(false);
                                }}
                                className="rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 cursor-pointer hover:bg-zinc-700"
                            >
                                ✕ Tutup
                            </button>
                        </div>
                    </div>

                    {basketLeaderboardOpen && (
                        <div className="fixed top-28 left-1/2 z-50 w-[calc(100%-24px)] max-w-sm -translate-x-1/2 rounded-2xl border border-orange-200 bg-white/95 p-4 shadow-2xl backdrop-blur">
                            <div className="mb-2 flex items-center justify-between">
                                <span className="text-xs font-bold text-orange-950">🏆 Top Skor Lapangan SATRIA</span>
                                <button
                                    type="button"
                                    onClick={() => setBasketLeaderboardOpen(false)}
                                    className="text-xs text-zinc-500 cursor-pointer"
                                >
                                    ✕
                                </button>
                            </div>
                            {basketLeaderboard.length === 0 ? (
                                <p className="text-[11px] text-zinc-600">Belum ada skor tercatat.</p>
                            ) : (
                                <div className="space-y-1 text-xs">
                                    {basketLeaderboard.map((row, idx) => (
                                        <div key={row.user_id} className="flex items-center justify-between">
                                            <span className="font-semibold">
                                                #{idx + 1} {row.name}
                                            </span>
                                            <span className="font-mono text-[11px] font-bold text-orange-900">{row.best_score} pts</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    <div className="fixed bottom-16 left-1/2 z-40 w-[calc(100%-24px)] max-w-md -translate-x-1/2 rounded-2xl border border-zinc-200 bg-white/92 p-3 shadow-2xl backdrop-blur">
                        <p className="mb-2 text-center text-xs font-bold text-zinc-900">{basketShotMsg}</p>

                        {/* Power / Aim Meter */}
                        <div className="relative mb-2.5 h-6 w-full overflow-hidden rounded-full border border-zinc-300 bg-zinc-100">
                            <div className="absolute inset-y-0 left-[30%] w-[40%] bg-amber-200/80" />
                            <div className="absolute inset-y-0 left-[42%] w-[16%] bg-emerald-400" />
                            <div
                                className="absolute top-0 bottom-0 w-2 -translate-x-1/2 rounded-full bg-zinc-950 shadow"
                                style={{ left: `${basketMeter}%` }}
                            />
                        </div>

                        {basketPlaying ? (
                            <button
                                type="button"
                                onClick={shootBasket}
                                className="w-full rounded-xl bg-orange-600 py-2.5 text-sm font-black text-white shadow-md cursor-pointer active:scale-95 hover:bg-orange-500"
                            >
                                🏀 LEMPAR BOLA!
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={startBasketGame}
                                className="w-full rounded-xl bg-zinc-900 py-2.5 text-sm font-bold text-white cursor-pointer hover:bg-zinc-800"
                            >
                                {basketTimeLeft === 0 ? '🔄 Main Lagi (30 Detik)' : '▶️ Mulai Main (30 Detik)'}
                            </button>
                        )}
                    </div>
                </>
            )}

            {/* Siswa Seated Focus Board Overlay (Learning Mode) */}
            {isSeatedLearningFocus && (
                boardMinimized ? (
                    <button
                        type="button"
                        onClick={() => setBoardMinimized(false)}
                        className="fixed top-14 left-1/2 z-40 -translate-x-1/2 rounded-full border border-indigo-400 bg-indigo-600 px-4 py-1.5 text-xs font-bold text-white shadow-lg cursor-pointer hover:bg-indigo-500"
                    >
                        🎓 Buka Papan Belajar ({currentRoomObj?.name})
                    </button>
                ) : (
                    <div className="fixed inset-x-3 top-14 z-40 mx-auto max-w-2xl rounded-2xl border border-zinc-700 bg-zinc-950/95 p-4 text-white shadow-2xl backdrop-blur-md">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2.5">
                            <div>
                                <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                                    🎓 Learning Mode • {currentRoomObj?.name}
                                    {currentRoomObj?.learning_payload?.teacher_name ? ` • ${currentRoomObj.learning_payload.teacher_name}` : ''}
                                </div>
                                <h2 className="text-sm font-bold text-white">
                                    {currentRoomObj?.learning_payload?.title ||
                                        (currentRoomObj?.learning_mode_type === 'slide'
                                            ? 'Slide Materi'
                                            : currentRoomObj?.learning_mode_type === 'quiz'
                                              ? 'Soal / Kuis Kelas'
                                              : 'Papan Tulis Kelas')}
                                </h2>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <span className="rounded-lg border border-indigo-500/40 bg-indigo-500/20 px-2.5 py-1 text-[11px] font-semibold text-indigo-200">
                                    🔒 Fokus Belajar
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setBoardMinimized(true)}
                                    className="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 cursor-pointer hover:bg-zinc-700"
                                >
                                    Perkecil
                                </button>
                            </div>
                        </div>

                        {currentRoomObj?.learning_mode_type === 'board' && (
                            <div className="max-h-72 overflow-y-auto whitespace-pre-line rounded-xl border border-emerald-800 bg-emerald-950 p-4 text-sm leading-relaxed text-emerald-50">
                                {currentRoomObj?.learning_payload?.board_text || currentRoomObj?.whiteboard_content || 'Guru sedang menyiapkan materi di papan tulis...'}
                            </div>
                        )}

                        {currentRoomObj?.learning_mode_type === 'slide' && (
                            <div className="space-y-3">
                                {currentRoomObj?.learning_payload?.slide_url && (() => {
                                    const storedUrl = currentRoomObj.learning_payload.slide_url;
                                    const rawUrl = storedUrl.replace(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i, '');
                                    const absUrl = rawUrl.startsWith('http') ? rawUrl : `${window.location.origin}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
                                    const isImage = /\.(png|jpe?g|gif|webp)(\?.*)?$/i.test(rawUrl);
                                    const isPpt = /\.(ppt|pptx)(\?.*)?$/i.test(rawUrl);
                                    const isPdf = /\.pdf(\?.*)?$/i.test(rawUrl);
                                    const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
                                    const embedUrl = isPpt
                                        ? `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(absUrl)}`
                                        : rawUrl;

                                    return (
                                        <div className="space-y-2">
                                            <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900">
                                                {isImage ? (
                                                    <img
                                                        src={rawUrl}
                                                        alt="Slide Materi"
                                                        className="max-h-72 w-full object-contain bg-black"
                                                    />
                                                ) : isPpt && isLocalHost ? (
                                                    <div className="p-5 text-center text-xs text-zinc-300">
                                                        <p className="mb-2 font-semibold text-white">📊 Slide PowerPoint siap dibuka</p>
                                                        <p className="mb-3 text-[11px] text-zinc-400">
                                                            Preview interaktif PowerPoint otomatis berjalan di domain publik/production. Di localhost silakan buka/unduh langsung.
                                                        </p>
                                                        <a
                                                            href={rawUrl}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="inline-flex items-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-500"
                                                        >
                                                            📥 Buka / Unduh PowerPoint
                                                        </a>
                                                    </div>
                                                ) : (
                                                    <iframe
                                                        src={embedUrl}
                                                        title="Slide Materi"
                                                        className="h-72 w-full border-0 bg-white"
                                                        allowFullScreen
                                                    />
                                                )}
                                            </div>
                                            {(isPdf || isPpt) && (
                                                <div className="flex justify-end">
                                                    <a
                                                        href={rawUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-700"
                                                    >
                                                        {isPdf ? '📄 Buka PDF Layar Penuh' : '📥 Unduh PowerPoint'}
                                                    </a>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })()}
                                {currentRoomObj?.learning_payload?.slide_notes && (
                                    <div className="max-h-40 overflow-y-auto whitespace-pre-line rounded-xl border border-zinc-800 bg-zinc-900/90 p-3 text-xs leading-relaxed text-zinc-200">
                                        {currentRoomObj.learning_payload.slide_notes}
                                    </div>
                                )}
                            </div>
                        )}

                        {currentRoomObj?.learning_mode_type === 'quiz' && (
                            <div className="space-y-3">
                                <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3.5 text-sm font-semibold text-white">
                                    {currentRoomObj?.learning_payload?.quiz_question || 'Menunggu soal dari guru...'}
                                </div>
                                <div className="grid gap-2 sm:grid-cols-2">
                                    {['a', 'b', 'c', 'd'].map((k) => {
                                        const optText = currentRoomObj?.learning_payload?.quiz_options?.[k];
                                        if (!optText) return null;
                                        const myAns = quizAnswerResult || currentRoomObj?.learning_payload?.my_answer;
                                        const selected = myAns?.answer === k;
                                        return (
                                            <button
                                                key={k}
                                                type="button"
                                                disabled={submittingQuizAnswer}
                                                onClick={() => handleSubmitLearningAnswer(k)}
                                                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold cursor-pointer transition-colors ${
                                                    selected
                                                        ? myAns.is_correct || myAns.correct
                                                            ? 'border-emerald-400 bg-emerald-600 text-white'
                                                            : 'border-red-400 bg-red-600 text-white'
                                                        : 'border-zinc-700 bg-zinc-900 text-zinc-100 hover:border-indigo-400 hover:bg-zinc-800'
                                                }`}
                                            >
                                                <span className="uppercase font-bold">{k}.</span>
                                                <span>{optText}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                                {(quizAnswerResult || currentRoomObj?.learning_payload?.my_answer) && (
                                    <div
                                        className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                                            (quizAnswerResult?.correct ?? currentRoomObj?.learning_payload?.my_answer?.is_correct)
                                                ? 'bg-emerald-900/80 text-emerald-200'
                                                : 'bg-red-900/80 text-red-200'
                                        }`}
                                    >
                                        {(quizAnswerResult?.correct ?? currentRoomObj?.learning_payload?.my_answer?.is_correct)
                                            ? '✅ Jawaban kamu benar!'
                                            : '❌ Jawaban belum tepat, kamu bisa memilih ulang jika guru mengizinkan.'}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )
            )}

            {/* Guru Learning Mode Studio Modal */}
            {learningStudioOpen && isGuruOrAdmin && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <form onSubmit={(e) => handleSaveLearningMode(e)} className="w-full max-w-xl rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl">
                        <div className="mb-3 flex items-center justify-between">
                            <div>
                                <h2 className="text-base font-bold text-zinc-900">🎓 Learning Mode — {uiState.roomName}</h2>
                                <p className="text-[11px] text-zinc-500">Siswa yang duduk di ruangan ini otomatis fokus ke tampilan pilihan Anda.</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setLearningStudioOpen(false)}
                                className="rounded-lg px-2 py-1 text-xs font-semibold text-zinc-500 cursor-pointer hover:bg-zinc-100"
                            >
                                ✕ Tutup
                            </button>
                        </div>

                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5">
                            <label className="flex items-center gap-2 text-xs font-semibold text-zinc-800 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={learningForm.active}
                                    onChange={(e) => setLearningForm((f) => ({ ...f, active: e.target.checked }))}
                                    className="h-4 w-4 accent-indigo-600"
                                />
                                Aktifkan Learning Mode untuk siswa yang duduk
                            </label>
                            {isLearningActive && (
                                <button
                                    type="button"
                                    onClick={() => handleSaveLearningMode(null, false)}
                                    className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 cursor-pointer hover:bg-red-100"
                                >
                                    Matikan Sekarang
                                </button>
                            )}
                        </div>

                        <div className="mb-3 grid grid-cols-3 gap-1.5 rounded-xl bg-zinc-100 p-1">
                            {[
                                { id: 'board', label: '📋 Papan Tulis' },
                                { id: 'slide', label: '🖼️ Slide / Materi' },
                                { id: 'quiz', label: '❓ Soal / Kuis' },
                            ].map((tab) => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setLearningForm((f) => ({ ...f, type: tab.id }))}
                                    className={`rounded-lg py-2 text-xs font-semibold cursor-pointer ${
                                        learningForm.type === tab.id ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>

                        <input
                            type="text"
                            maxLength={140}
                            value={learningForm.title}
                            onChange={(e) => setLearningForm((f) => ({ ...f, title: e.target.value }))}
                            placeholder="Judul materi / sesi (opsional)"
                            className="mb-3 w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs focus:border-zinc-900 focus:outline-none"
                        />

                        {learningForm.type === 'board' && (
                            <textarea
                                rows={6}
                                maxLength={3000}
                                value={learningForm.board_text}
                                onChange={(e) => setLearningForm((f) => ({ ...f, board_text: e.target.value }))}
                                placeholder="Tulis materi papan tulis untuk siswa yang duduk..."
                                className="mb-3 w-full rounded-xl border border-zinc-200 bg-emerald-950 p-3.5 text-sm text-emerald-50 placeholder:text-emerald-400/60 focus:outline-none"
                            />
                        )}

                        {learningForm.type === 'slide' && (
                            <div className="mb-3 space-y-2.5">
                                <div className="rounded-xl border border-dashed border-indigo-300 bg-indigo-50/60 p-3">
                                    <label className="mb-1 block text-xs font-semibold text-indigo-950">
                                        📤 Upload File Materi (PDF / PowerPoint .ppt / .pptx / Gambar)
                                    </label>
                                    <input
                                        type="file"
                                        accept=".pdf,.ppt,.pptx,.png,.jpg,.jpeg,.webp"
                                        disabled={uploadingSlide}
                                        onChange={handleUploadLearningFile}
                                        className="block w-full text-xs text-zinc-700 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-indigo-500 cursor-pointer"
                                    />
                                    {uploadingSlide && (
                                        <p className="mt-1 text-[11px] font-semibold text-indigo-700">Mengunggah file...</p>
                                    )}
                                </div>
                                <input
                                    type="text"
                                    maxLength={500}
                                    value={learningForm.slide_url}
                                    onChange={(e) => setLearningForm((f) => ({ ...f, slide_url: e.target.value }))}
                                    placeholder="URL File / Google Slides / PDF (terisi otomatis setelah upload)"
                                    className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs focus:border-zinc-900 focus:outline-none"
                                />
                                <textarea
                                    rows={4}
                                    maxLength={2000}
                                    value={learningForm.slide_notes}
                                    onChange={(e) => setLearningForm((f) => ({ ...f, slide_notes: e.target.value }))}
                                    placeholder="Poin-poin ringkasan slide..."
                                    className="w-full rounded-xl border border-zinc-200 p-3 text-xs focus:border-zinc-900 focus:outline-none"
                                />
                            </div>
                        )}

                        {learningForm.type === 'quiz' && (
                            <div className="mb-3 space-y-2">
                                <textarea
                                    rows={2}
                                    maxLength={500}
                                    value={learningForm.quiz_question}
                                    onChange={(e) => setLearningForm((f) => ({ ...f, quiz_question: e.target.value }))}
                                    placeholder="Tulis pertanyaan kuis untuk siswa..."
                                    className="w-full rounded-xl border border-zinc-200 p-2.5 text-xs focus:border-zinc-900 focus:outline-none"
                                />
                                <div className="grid grid-cols-2 gap-2">
                                    {['a', 'b', 'c', 'd'].map((k) => (
                                        <input
                                            key={k}
                                            type="text"
                                            maxLength={180}
                                            value={learningForm.quiz_options[k]}
                                            onChange={(e) =>
                                                setLearningForm((f) => ({
                                                    ...f,
                                                    quiz_options: { ...f.quiz_options, [k]: e.target.value },
                                                }))
                                            }
                                            placeholder={`Opsi ${k.toUpperCase()}`}
                                            className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs focus:border-zinc-900 focus:outline-none"
                                        />
                                    ))}
                                </div>
                                <select
                                    value={learningForm.quiz_correct}
                                    onChange={(e) => setLearningForm((f) => ({ ...f, quiz_correct: e.target.value }))}
                                    className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                                >
                                    <option value="a">Kunci Jawaban: A</option>
                                    <option value="b">Kunci Jawaban: B</option>
                                    <option value="c">Kunci Jawaban: C</option>
                                    <option value="d">Kunci Jawaban: D</option>
                                </select>

                                {currentRoomObj?.learning_payload?.quiz_answers &&
                                    Object.keys(currentRoomObj.learning_payload.quiz_answers).length > 0 && (
                                        <div className="max-h-28 overflow-y-auto rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-[11px]">
                                            <div className="mb-1 font-bold text-zinc-700">
                                                Jawaban Masuk ({Object.keys(currentRoomObj.learning_payload.quiz_answers).length}):
                                            </div>
                                            {Object.values(currentRoomObj.learning_payload.quiz_answers).map((ans) => (
                                                <div key={ans.user_id} className="flex justify-between">
                                                    <span>{ans.name}</span>
                                                    <span className={ans.is_correct ? 'font-bold text-emerald-700' : 'font-bold text-red-600'}>
                                                        {ans.answer.toUpperCase()} {ans.is_correct ? '✅' : '❌'}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                            </div>
                        )}

                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setLearningStudioOpen(false)}
                                className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 cursor-pointer"
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                disabled={savingLearning}
                                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer hover:bg-indigo-500 disabled:opacity-50"
                            >
                                {savingLearning ? 'Menyimpan...' : 'Tampilkan ke Board'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
