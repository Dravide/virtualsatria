import { Head, useForm, usePage } from '@inertiajs/react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';

export default function Login() {
    const { flash } = usePage().props;
    const inactiveUsername = flash?.inactive_username || '';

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

                {flash?.success && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
                        {flash.success}
                    </div>
                )}

                <Card>
                    <CardHeader>
                        <CardTitle>Masuk Akun</CardTitle>
                        <CardDescription>Gunakan username dan password terdaftar.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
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

                        {inactiveUsername && (
                            <form
                                onSubmit={submitActivation}
                                className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5"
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
                                    className="bg-white text-xs"
                                />
                                <Button
                                    type="submit"
                                    variant="outline"
                                    size="sm"
                                    className="w-full border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                                    disabled={activationForm.processing}
                                >
                                    {activationForm.processing ? 'Mengirim...' : '📩 Ajukan Pengaktifan Akun'}
                                </Button>
                            </form>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
