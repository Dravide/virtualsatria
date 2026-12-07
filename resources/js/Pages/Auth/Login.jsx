import { Head, useForm } from '@inertiajs/react';
import { GraduationCap, ShieldCheck, UserCheck } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';

export default function Login() {
    const { data, setData, post, processing, errors } = useForm({
        email: '',
        password: '',
        remember: false,
    });

    function submit(e) {
        e.preventDefault();
        post('/login');
    }

    function fillDemo(email) {
        setData({
            email,
            password: 'password',
            remember: true,
        });
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-zinc-50 p-4">
            <Head title="Login" />

            <div className="w-full max-w-md space-y-4">
                <div className="text-center space-y-1">
                    <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Virtual Satria</h1>
                    <p className="text-sm text-zinc-500">
                        Admin masuk ke Dashboard • Guru &amp; Siswa langsung masuk ke 3D Space
                    </p>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle>Masuk Akun</CardTitle>
                        <CardDescription>Gunakan email dan password terdaftar.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={submit} className="space-y-4">
                            <div className="space-y-1.5">
                                <label className="text-xs font-medium text-zinc-700" htmlFor="email">
                                    Email
                                </label>
                                <Input
                                    id="email"
                                    type="email"
                                    value={data.email}
                                    onChange={(e) => setData('email', e.target.value)}
                                    placeholder="nama@virtualsatria.test"
                                    required
                                />
                                {errors.email && (
                                    <p className="text-xs text-red-600">{errors.email}</p>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-xs font-medium text-zinc-700" htmlFor="password">
                                    Password
                                </label>
                                <Input
                                    id="password"
                                    type="password"
                                    value={data.password}
                                    onChange={(e) => setData('password', e.target.value)}
                                    placeholder="••••••••"
                                    required
                                />
                                {errors.password && (
                                    <p className="text-xs text-red-600">{errors.password}</p>
                                )}
                            </div>

                            <Button type="submit" className="w-full" disabled={processing}>
                                {processing ? 'Memproses...' : 'Masuk'}
                            </Button>
                        </form>

                        <div className="mt-5 pt-4 border-t border-zinc-200 space-y-2">
                            <p className="text-xs font-medium text-zinc-500">Akun Demo Cepat (password: password):</p>
                            <div className="grid grid-cols-2 gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => fillDemo('admin@virtualsatria.test')}
                                >
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    Admin
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => fillDemo('guru@virtualsatria.test')}
                                >
                                    <UserCheck className="w-3.5 h-3.5" />
                                    Guru
                                </Button>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => fillDemo('siswa@virtualsatria.test')}
                                >
                                    <GraduationCap className="w-3.5 h-3.5" />
                                    Siswa 1
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => fillDemo('budi@virtualsatria.test')}
                                >
                                    <GraduationCap className="w-3.5 h-3.5" />
                                    Budi
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => fillDemo('rina@virtualsatria.test')}
                                >
                                    <GraduationCap className="w-3.5 h-3.5" />
                                    Rina
                                </Button>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
