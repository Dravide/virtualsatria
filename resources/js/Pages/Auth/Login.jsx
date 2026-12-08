import { Head, useForm, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildCampusMap } from '../../lib/campusMap';
import { createSchoolAvatar, updateSchoolAvatarPose } from '../../lib/schoolAvatar';

export default function Login() {
    const { flash } = usePage().props;
    const inactiveUsername = flash?.inactive_username || '';
    const bgRef = useRef(null);

    const [cardFocused, setCardFocused] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [motionPaused, setMotionPaused] = useState(() => {
        if (typeof window !== 'undefined' && window.matchMedia) {
            return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        }
        return false;
    });

    const motionPausedRef = useRef(motionPaused);
    useEffect(() => {
        motionPausedRef.current = motionPaused;
    }, [motionPaused]);

    useEffect(() => {
        const container = bgRef.current;
        if (!container) return undefined;

        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        } catch {
            return undefined;
        }

        const scene = new THREE.Scene();
        scene.background = new THREE.Color('#CBE4F9');
        scene.fog = new THREE.Fog('#CBE4F9', 42, 120);

        const camera = new THREE.PerspectiveCamera(44, container.clientWidth / Math.max(1, container.clientHeight), 0.5, 220);
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
        container.appendChild(renderer.domElement);

        scene.add(new THREE.AmbientLight(0xffffff, 0.92));
        const sun = new THREE.DirectionalLight(0xffffff, 0.72);
        sun.position.set(32, 54, 34);
        scene.add(sun);

        const hiddenLabels = document.createElement('div');
        buildCampusMap(scene, hiddenLabels);

        const demoActors = [
            {
                mesh: createSchoolAvatar({ role: 'siswa', gender: 'P', accentColor: '#021A54', accessory: 'hijab' }),
                cx: -26,
                cz: 7,
                rx: 7,
                rz: 3.5,
                speed: 0.45,
                phase: 0,
            },
            {
                mesh: createSchoolAvatar({ role: 'siswa', gender: 'L', accentColor: '#D97706', accessory: 'topi' }),
                cx: -14,
                cz: -8,
                rx: 8,
                rz: 5,
                speed: 0.38,
                phase: 2.1,
            },
            {
                mesh: createSchoolAvatar({ role: 'guru', gender: 'L', accentColor: '#021A54', accessory: 'peci' }),
                cx: 5,
                cz: 3,
                rx: 1.5,
                rz: 2.5,
                speed: 0.3,
                phase: 1.0,
                baseY: 0.98,
            },
        ];
        demoActors.forEach((a) => scene.add(a.mesh));

        const onResize = () => {
            if (!container.clientWidth || !container.clientHeight) return;
            camera.aspect = container.clientWidth / container.clientHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(container.clientWidth, container.clientHeight);
        };
        window.addEventListener('resize', onResize);

        let virtualNow = 0;
        let lastFrame = performance.now();
        let rafId = 0;

        const renderFrame = (timeMs) => {
            const t = timeMs * 0.00018;
            const camX = -12 + Math.sin(t) * 24;
            const camZ = 18 + Math.cos(t * 0.85) * 14;
            camera.position.set(camX, 14 + Math.sin(t * 1.4) * 2.5, camZ);
            camera.lookAt(-10 + Math.sin(t * 0.6) * 8, 1.5, -14);

            demoActors.forEach((a, idx) => {
                const ang = timeMs * 0.0006 * a.speed + a.phase;
                const x = a.cx + Math.cos(ang) * a.rx;
                const z = a.cz + Math.sin(ang) * a.rz;
                const vx = -Math.sin(ang) * a.rx;
                const vz = Math.cos(ang) * a.rz;
                a.mesh.position.set(x, a.baseY || 0, z);
                a.mesh.rotation.y = Math.atan2(vx, vz);
                updateSchoolAvatarPose(a.mesh, {
                    moving: !motionPausedRef.current,
                    walkPhase: timeMs * 0.012 + idx,
                    sitting: false,
                    handRaised: false,
                    speaking: false,
                    nowMs: timeMs,
                });
            });

            renderer.render(scene, camera);
        };

        renderFrame(0);

        const animate = (now = performance.now()) => {
            rafId = requestAnimationFrame(animate);
            const dt = Math.min(60, now - lastFrame);
            lastFrame = now;
            if (!motionPausedRef.current) {
                virtualNow += dt;
                renderFrame(virtualNow);
            }
        };
        animate();

        return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener('resize', onResize);
            renderer.dispose();
            if (renderer.domElement.parentNode === container) {
                container.removeChild(renderer.domElement);
            }
        };
    }, []);

    const { data, setData, post, processing, errors } = useForm({
        username: '',
        password: '',
        remember: false,
    });

    const activationForm = useForm({
        username: inactiveUsername,
        note: '',
    });

    function submit(e) {
        e.preventDefault();
        post('/login');
    }

    function submitActivation(e) {
        e.preventDefault();
        activationForm.transform((d) => ({
            username: d.username || inactiveUsername || data.username,
            note: d.note,
        }));
        activationForm.post('/activation-request', {
            onSuccess: () => activationForm.reset('note'),
        });
    }

    const isFormActive =
        cardFocused || Boolean(data.username || data.password || inactiveUsername || errors.username || errors.password);

    return (
        <div className="relative flex min-h-dvh flex-col justify-between overflow-x-hidden bg-[#CBE4F9] p-4 sm:p-6">
            <Head title="Masuk Virtual Satria" />

            {/* Live 3D Campus Background */}
            <div ref={bgRef} className="pointer-events-none fixed inset-0 z-0" aria-hidden="true" />
            <div
                className={`pointer-events-none fixed inset-0 z-0 transition-colors duration-300 ${
                    isFormActive ? 'bg-zinc-950/25' : 'bg-zinc-950/5'
                }`}
                aria-hidden="true"
            />

            {/* Top bar: motion pause control for accessibility (R-39) */}
            <div className="relative z-10 flex justify-end">
                <button
                    type="button"
                    aria-pressed={motionPaused}
                    onClick={() => setMotionPaused((v) => !v)}
                    className="min-h-[44px] cursor-pointer rounded-lg border border-zinc-300 bg-white/90 px-3.5 py-2 text-xs font-semibold text-[#021A54] shadow-sm transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#021A54]"
                >
                    {motionPaused ? 'Putar latar 3D' : 'Jeda latar 3D'}
                </button>
            </div>

            <main className="relative z-10 mx-auto my-auto w-full max-w-[400px] py-4">
                {flash?.success && (
                    <div
                        role="status"
                        className="mb-3 rounded-xl border border-emerald-700/20 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 shadow-sm"
                    >
                        {flash.success}
                    </div>
                )}

                <section
                    aria-label="Formulir masuk akun"
                    onFocusCapture={() => setCardFocused(true)}
                    onBlurCapture={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget)) {
                            setCardFocused(false);
                        }
                    }}
                    className={`overflow-hidden rounded-2xl border transition-all duration-300 ${
                        isFormActive
                            ? 'border-zinc-200 bg-white shadow-2xl'
                            : 'border-white/80 bg-white/80 shadow-xl backdrop-blur-md'
                    }`}
                >
                    {/* Gapura gold-ochre identity motif + Navy institutional header */}
                    <div className="h-1.5 w-full bg-[#D97706]" aria-hidden="true" />
                    <div className="bg-[#021A54] px-6 py-5 text-white">
                        <p className="text-[11px] font-semibold tracking-wider text-amber-300 uppercase">
                            SMP Negeri 1 Cipanas
                        </p>
                        <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
                            Virtual Satria
                        </h1>
                        <p className="mt-1 text-xs leading-relaxed text-zinc-200">
                            Masuk dengan akun sekolah untuk membuka ruang belajar 3D.
                        </p>
                    </div>

                    <div className="space-y-4 p-5 sm:p-6">
                        <form onSubmit={submit} className="space-y-4">
                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-[#021A54]" htmlFor="username">
                                    Username
                                </label>
                                <input
                                    id="username"
                                    type="text"
                                    autoCapitalize="none"
                                    autoCorrect="off"
                                    autoComplete="username"
                                    value={data.username}
                                    onChange={(e) => setData('username', e.target.value)}
                                    placeholder="Masukkan username"
                                    aria-invalid={Boolean(errors.username)}
                                    className="h-11 w-full rounded-lg border border-zinc-300 bg-white px-3.5 text-sm text-zinc-950 placeholder:text-zinc-500 focus:border-[#021A54] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#021A54]"
                                    required
                                />
                                {errors.username && (
                                    <p role="alert" className="text-xs font-medium text-red-700">
                                        {errors.username}
                                    </p>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-[#021A54]" htmlFor="password">
                                    Password
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        id="password"
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="current-password"
                                        value={data.password}
                                        onChange={(e) => setData('password', e.target.value)}
                                        placeholder="Masukkan password"
                                        aria-invalid={Boolean(errors.password)}
                                        className="h-11 min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3.5 text-sm text-zinc-950 placeholder:text-zinc-500 focus:border-[#021A54] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#021A54]"
                                        required
                                    />
                                    <button
                                        type="button"
                                        aria-pressed={showPassword}
                                        aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                                        onClick={() => setShowPassword((v) => !v)}
                                        className="min-h-[44px] shrink-0 cursor-pointer rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-xs font-semibold text-[#021A54] transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#021A54]"
                                    >
                                        {showPassword ? 'Tutup' : 'Lihat'}
                                    </button>
                                </div>
                                {errors.password && (
                                    <p role="alert" className="text-xs font-medium text-red-700">
                                        {errors.password}
                                    </p>
                                )}
                            </div>

                            <button
                                type="submit"
                                disabled={processing}
                                className="min-h-[44px] w-full cursor-pointer rounded-lg bg-[#021A54] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#032675] active:bg-[#01123B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#021A54] disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {processing ? 'Memproses...' : 'Masuk ke Ruang 3D'}
                            </button>
                        </form>

                        {inactiveUsername && (
                            <form
                                onSubmit={submitActivation}
                                className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4"
                            >
                                <div>
                                    <p className="text-xs font-bold text-[#92400E]">
                                        Akun @{inactiveUsername} belum aktif
                                    </p>
                                    <p className="mt-0.5 text-xs text-[#92400E]">
                                        Kirim pengajuan agar Admin mengaktifkan akun Anda.
                                    </p>
                                </div>
                                <div>
                                    <label className="sr-only" htmlFor="activation_note">
                                        Catatan kelas atau keterangan
                                    </label>
                                    <input
                                        id="activation_note"
                                        type="text"
                                        maxLength={200}
                                        value={activationForm.data.note}
                                        onChange={(e) => activationForm.setData('note', e.target.value)}
                                        placeholder="Catatan kelas (misal: Kelas 7-A)"
                                        className="h-11 w-full rounded-lg border border-amber-300 bg-white px-3 text-xs text-zinc-950 placeholder:text-zinc-500 focus:border-[#021A54] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#021A54]"
                                    />
                                </div>
                                <button
                                    type="submit"
                                    disabled={activationForm.processing}
                                    className="min-h-[44px] w-full cursor-pointer rounded-lg border border-amber-400 bg-white px-3 py-2 text-xs font-semibold text-[#92400E] transition-colors hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#021A54] disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {activationForm.processing ? 'Mengirim...' : 'Ajukan Pengaktifan Akun'}
                                </button>
                            </form>
                        )}
                    </div>
                </section>
            </main>

            <footer className="relative z-10 text-center">
                <span className="inline-block rounded-lg bg-white/85 px-3 py-1.5 text-[11px] font-medium text-[#021A54]">
                    Portal Pembelajaran 3D SMP Negeri 1 Cipanas
                </span>
            </footer>
        </div>
    );
}
