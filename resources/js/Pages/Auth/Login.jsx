import { Head, useForm } from '@inertiajs/react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';

export default function Login() {
    const { data, setData, post, processing, errors } = useForm({
        username: '',
        password: '',
        remember: false,
    });

    function submit(e) {
        e.preventDefault();
        post('/login');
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
                        <CardDescription>Gunakan username dan password terdaftar.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={submit} className="space-y-4">
                            <div className="space-y-1.5">
                                <label className="text-xs font-medium text-zinc-700" htmlFor="username">
                                    Username
                                </label>
                                <Input
                                    id="username"
                                    type="text"
                                    autoCapitalize="none"
                                    autoCorrect="off"
                                    value={data.username}
                                    onChange={(e) => setData('username', e.target.value)}
                                    placeholder="Masukkan username"
                                    required
                                />
                                {errors.username && (
                                    <p className="text-xs text-red-600">{errors.username}</p>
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
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
