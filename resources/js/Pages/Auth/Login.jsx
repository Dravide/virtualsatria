import { Head, useForm, usePage } from '@inertiajs/react';
import { Lock, LogIn, Sparkles, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildCampusMap } from '../../lib/campusMap';
import { createSchoolAvatar, updateSchoolAvatarPose } from '../../lib/schoolAvatar';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';

export default function Login() {
    const { flash } = usePage().props;
    const inactiveUsername = flash?.inactive_username || '';
    const bgRef = useRef(null);
    const [cardFocused, setCardFocused] = useState(false);

    useEffect(() => {
        const container = bgRef.current;
        if (!container) return undefined;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color('#CBE4F9');
        scene.fog = new THREE.Fog('#CBE4F9', 42, 120);

        const camera = new THREE.PerspectiveCamera(44, container.clientWidth / Math.max(1, container.clientHeight), 0.5, 220);
        const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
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
                mesh: createSchoolAvatar({ role: 'siswa', gender: 'P', accentColor: '#EC4899', accessory: 'hijab' }),
                cx: -26,
                cz: 7,
                rx: 7,
                rz: 3.5,
                speed: 0.45,
                phase: 0,
            },
            {
                mesh: createSchoolAvatar({ role: 'siswa', gender: 'L', accentColor: '#3B82F6', accessory: 'topi' }),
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

        let rafId = 0;
        const animate = (now = performance.now()) => {
            rafId = requestAnimationFrame(animate);
            const t = now * 0.00018;

            // Smooth cinematic orbit across Gapura, Lapangan SATRIA, and school buildings
            const camX = -12 + Math.sin(t) * 24;
            const camZ = 18 + Math.cos(t * 0.85) * 14;
            camera.position.set(camX, 14 + Math.sin(t * 1.4) * 2.5, camZ);
            camera.lookAt(-10 + Math.sin(t * 0.6) * 8, 1.5, -14);

            demoActors.forEach((a, idx) => {
                const ang = now * 0.0006 * a.speed + a.phase;
                const x = a.cx + Math.cos(ang) * a.rx;
                const z = a.cz + Math.sin(ang) * a.rz;
                const vx = -Math.sin(ang) * a.rx;
                const vz = Math.cos(ang) * a.rz;
                a.mesh.position.set(x, a.baseY || 0, z);
                a.mesh.rotation.y = Math.atan2(vx, vz);
                updateSchoolAvatarPose(a.mesh, {
                    moving: true,
                    walkPhase: now * 0.012 + idx,
                    sitting: false,
                    handRaised: idx === 0 && Math.sin(now * 0.002) > 0.6,
                    speaking: false,
                    nowMs: now,
                });
            });

            renderer.render(scene, camera);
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

    const isFormActive = cardFocused || Boolean(data.username || data.password || inactiveUsername || errors.username || errors.password);

    return (
        <div className="relative min-h-screen flex items-center justify-center overflow-hidden bg-[#CBE4F9] p-4">
            <Head title="Login" />

            {/* Live 3D Virtual School Background */}
            <div ref={bgRef} className="pointer-events-none fixed inset-0 z-0" aria-hidden="true" />
            <div
                className={`pointer-events-none fixed inset-0 z-0 transition-all duration-300 ${
                    isFormActive ? 'bg-zinc-950/20 backdrop-blur-[1.5px]' : 'bg-transparent'
                }`}
            />

            <div className="relative z-10 w-full max-w-[390px] space-y-3">
                {flash?.success && (
                    <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/90 px-4 py-3 text-xs font-medium text-emerald-900 shadow-lg backdrop-blur-md">
                        {flash.success}
                    </div>
                )}

                <Card
                    onFocusCapture={() => setCardFocused(true)}
                    onBlurCapture={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget)) {
                            setCardFocused(false);
                        }
                    }}
                    className={`overflow-hidden rounded-2xl transition-all duration-300 ${
                        isFormActive
                            ? 'border-white/90 bg-white/92 shadow-2xl backdrop-blur-xl'
                            : 'border-white/45 bg-white/24 shadow-lg backdrop-blur-[3px]'
                    }`}
                >
                    <div
                        className={`border-b border-white/15 px-6 py-4 text-white transition-all duration-300 ${
                            isFormActive ? 'bg-[#021A54]' : 'bg-[#021A54]/65 backdrop-blur-md'
                        }`}
                    >
                        <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-amber-300 uppercase">
                            <Sparkles className="h-3 w-3" />
                            SMPN 1 Cipanas • 3D Space
                        </div>
                        <h1 className="text-xl font-bold tracking-tight">Virtual Satria</h1>
                        <p className="text-xs text-sky-100/85">
                            Masuk ke ruang belajar &amp; lapangan virtual 3D
                        </p>
                    </div>

                    <CardContent className="space-y-4 p-6">
                        <form onSubmit={submit} className="space-y-3.5">
                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-[#021A54]" htmlFor="username">
                                    Username
                                </label>
                                <div className="relative">
                                    <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                                    <Input
                                        id="username"
                                        type="text"
                                        autoCapitalize="none"
                                        autoCorrect="off"
                                        value={data.username}
                                        onChange={(e) => setData('username', e.target.value)}
                                        placeholder="Masukkan username"
                                        className={`h-10 rounded-xl pl-9 text-sm transition-colors duration-300 focus-visible:ring-[#021A54] ${
                                            isFormActive ? 'border-zinc-200 bg-white' : 'border-white/55 bg-white/45 placeholder:text-zinc-700'
                                        }`}
                                        required
                                    />
                                </div>
                                {errors.username && (
                                    <p className="text-xs font-medium text-red-600">{errors.username}</p>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-[#021A54]" htmlFor="password">
                                    Password
                                </label>
                                <div className="relative">
                                    <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                                    <Input
                                        id="password"
                                        type="password"
                                        value={data.password}
                                        onChange={(e) => setData('password', e.target.value)}
                                        placeholder="••••••••"
                                        className={`h-10 rounded-xl pl-9 text-sm transition-colors duration-300 focus-visible:ring-[#021A54] ${
                                            isFormActive ? 'border-zinc-200 bg-white' : 'border-white/55 bg-white/45 placeholder:text-zinc-700'
                                        }`}
                                        required
                                    />
                                </div>
                                {errors.password && (
                                    <p className="text-xs font-medium text-red-600">{errors.password}</p>
                                )}
                            </div>

                            <Button
                                type="submit"
                                className={`h-10 w-full rounded-xl text-sm font-semibold text-white shadow-md transition-all duration-300 ${
                                    isFormActive ? 'bg-[#021A54] hover:bg-[#032675]' : 'bg-[#021A54]/75 hover:bg-[#021A54]'
                                }`}
                                disabled={processing}
                            >
                                <LogIn className="h-4 w-4" />
                                {processing ? 'Memproses...' : 'Masuk ke Virtual Space'}
                            </Button>
                        </form>

                        {inactiveUsername && (
                            <form
                                onSubmit={submitActivation}
                                className="space-y-2.5 rounded-xl border border-amber-300/80 bg-amber-50/90 p-3.5"
                            >
                                <div>
                                    <div className="text-xs font-semibold text-amber-900">
                                        Akun @{inactiveUsername} belum aktif
                                    </div>
                                    <p className="text-[11px] text-amber-800">
                                        Ajukan pengaktifan akun agar Admin segera mengaktifkan akun Anda.
                                    </p>
                                </div>
                                <Input
                                    type="text"
                                    maxLength={200}
                                    value={activationForm.data.note}
                                    onChange={(e) => activationForm.setData('note', e.target.value)}
                                    placeholder="Catatan (opsional, misal: Kelas 7-A)"
                                    className="rounded-lg bg-white text-xs"
                                />
                                <Button
                                    type="submit"
                                    variant="outline"
                                    size="sm"
                                    className="w-full rounded-lg border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                                    disabled={activationForm.processing}
                                >
                                    {activationForm.processing ? 'Mengirim...' : 'Ajukan Pengaktifan Akun'}
                                </Button>
                            </form>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
