import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { DoorClosed, DoorOpen, LayoutDashboard, LogOut, Plus, Rocket, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table';

export default function Dashboard({ stats, rooms, users }) {
    const { auth, flash } = usePage().props;
    const [showCreateUser, setShowCreateUser] = useState(false);

    const { data, setData, post, processing, errors, reset } = useForm({
        name: '',
        username: '',
        password: 'password',
        role: 'siswa',
        avatar_color: '#FF85BB',
    });

    function handleCreateUser(e) {
        e.preventDefault();
        post('/admin/users', {
            onSuccess: () => {
                reset();
                setShowCreateUser(false);
            },
        });
    }

    function roleBadgeVariant(role) {
        if (role === 'admin') return 'default';
        if (role === 'guru') return 'pink';
        return 'blue';
    }

    function layoutLabel(layoutType) {
        if (layoutType === 'classroom_grid') return 'Grid Klasikal (5×8)';
        if (layoutType === 'circular_table') return 'Meja Melingkar';
        if (layoutType === 'gazebo_circle') return 'Gazebo Taman (10 Orang)';
        if (layoutType === 'pair_table') return 'Meja Ngobrol Berdua (2 Orang)';
        return layoutType;
    }

    function hasPhysicalDoor(slug) {
        return slug === 'kelas' || slug === 'media';
    }

    return (
        <div className="min-h-screen bg-zinc-50">
            <Head title="Admin Dashboard" />

            <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white">
                <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
                    <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-white">
                            <LayoutDashboard className="h-4 w-4" />
                        </div>
                        <div>
                            <div className="text-sm font-semibold">Virtual Satria Admin</div>
                            <div className="text-xs text-zinc-500">@{auth.user.username}</div>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <Link href="/space">
                            <Button size="sm">
                                <Rocket className="h-3.5 w-3.5" />
                                Masuk 3D Space
                            </Button>
                        </Link>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => router.post('/logout')}
                        >
                            <LogOut className="h-3.5 w-3.5" />
                            Keluar
                        </Button>
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
                {flash?.success && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
                        {flash.success}
                    </div>
                )}
                {flash?.error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
                        {flash.error}
                    </div>
                )}

                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>Total Ruangan Virtual</CardDescription>
                            <CardTitle className="text-2xl">{stats.total_rooms}</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <p className="text-xs text-zinc-500">Kelas, Media, Gazebo &amp; Meja Ngobrol</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>Kapasitas Total</CardDescription>
                            <CardTitle className="text-2xl">{stats.total_capacity}</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <p className="text-xs text-zinc-500">40 Kelas • 20 Media • 10 Gazebo • 4×2 Meja</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>Total Guru</CardDescription>
                            <CardTitle className="text-2xl">{stats.total_guru}</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <p className="text-xs text-zinc-500">Login langsung ke /space</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>Total Siswa</CardDescription>
                            <CardTitle className="text-2xl">{stats.total_siswa}</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <p className="text-xs text-zinc-500">Mode full-screen HP</p>
                        </CardContent>
                    </Card>
                </div>

                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0">
                        <div>
                            <CardTitle>Daftar Ruangan Virtual</CardTitle>
                            <CardDescription>Ruangan Three.js yang tersedia untuk Guru dan Siswa.</CardDescription>
                        </div>
                        <Badge variant="success">Online</Badge>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Ruangan</TableHead>
                                    <TableHead>Layout</TableHead>
                                    <TableHead>Kapasitas</TableHead>
                                    <TableHead>Penghuni Aktif</TableHead>
                                    <TableHead>Status Pintu</TableHead>
                                    <TableHead className="text-right">Aksi</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rooms.map((room) => (
                                    <TableRow key={room.id}>
                                        <TableCell className="font-medium">{room.name}</TableCell>
                                        <TableCell className="text-zinc-500">
                                            {layoutLabel(room.layout_type)}
                                        </TableCell>
                                        <TableCell>{room.capacity} Kursi</TableCell>
                                        <TableCell>{room.active_count} orang</TableCell>
                                        <TableCell>
                                            {hasPhysicalDoor(room.slug) ? (
                                                <Badge variant={room.door_locked ? 'destructive' : 'success'}>
                                                    {room.door_locked ? 'Tertutup' : 'Terbuka'}
                                                </Badge>
                                            ) : (
                                                <Badge variant="blue">Area Halaman (Bebas Ngobrol)</Badge>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {hasPhysicalDoor(room.slug) ? (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => router.post(`/admin/rooms/${room.id}/toggle-lock`)}
                                                >
                                                    {room.door_locked ? <DoorOpen className="h-3.5 w-3.5" /> : <DoorClosed className="h-3.5 w-3.5" />}
                                                    {room.door_locked ? 'Buka Pintu' : 'Tutup Pintu'}
                                                </Button>
                                            ) : (
                                                <Link href="/space">
                                                    <Button variant="ghost" size="sm">Lihat di 3D</Button>
                                                </Link>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0">
                        <div>
                            <CardTitle className="flex items-center gap-2">
                                <Users className="h-4 w-4" />
                                Manajemen Pengguna
                            </CardTitle>
                            <CardDescription>Kelola akun Admin, Guru, dan Siswa.</CardDescription>
                        </div>
                        <Button size="sm" onClick={() => setShowCreateUser(!showCreateUser)}>
                            <Plus className="h-3.5 w-3.5" />
                            Tambah User
                        </Button>
                    </CardHeader>

                    {showCreateUser && (
                        <CardContent className="border-t border-b border-zinc-200 bg-zinc-50/70 pt-4">
                            <form onSubmit={handleCreateUser} className="grid gap-3 sm:grid-cols-5">
                                <div>
                                    <Input
                                        placeholder="Nama lengkap"
                                        value={data.name}
                                        onChange={(e) => setData('name', e.target.value)}
                                        required
                                    />
                                    {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
                                </div>
                                <div>
                                    <Input
                                        type="text"
                                        placeholder="Username (tanpa spasi)"
                                        value={data.username}
                                        onChange={(e) => setData('username', e.target.value)}
                                        required
                                    />
                                    {errors.username && <p className="mt-1 text-xs text-red-600">{errors.username}</p>}
                                </div>
                                <div>
                                    <Input
                                        type="password"
                                        placeholder="Password"
                                        value={data.password}
                                        onChange={(e) => setData('password', e.target.value)}
                                        required
                                    />
                                </div>
                                <div>
                                    <select
                                        className="flex h-9 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm"
                                        value={data.role}
                                        onChange={(e) => setData('role', e.target.value)}
                                    >
                                        <option value="siswa">Siswa</option>
                                        <option value="guru">Guru</option>
                                        <option value="admin">Admin</option>
                                    </select>
                                </div>
                                <Button type="submit" disabled={processing}>
                                    Simpan
                                </Button>
                            </form>
                        </CardContent>
                    )}

                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Nama</TableHead>
                                    <TableHead>Username</TableHead>
                                    <TableHead>Role</TableHead>
                                    <TableHead>Redirect Login</TableHead>
                                    <TableHead className="text-right">Aksi</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {users.map((user) => (
                                    <TableRow key={user.id}>
                                        <TableCell className="font-medium">{user.name}</TableCell>
                                        <TableCell className="font-mono text-xs text-zinc-600">@{user.username}</TableCell>
                                        <TableCell>
                                            <Badge variant={roleBadgeVariant(user.role)}>{user.role}</Badge>
                                        </TableCell>
                                        <TableCell className="font-mono text-xs text-zinc-500">
                                            {user.role === 'admin' ? '/admin/dashboard' : '/space'}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {user.id !== auth.user.id && (
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => router.delete(`/admin/users/${user.id}`)}
                                                    title="Hapus user"
                                                >
                                                    <Trash2 className="h-4 w-4 text-red-600" />
                                                </Button>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </main>
        </div>
    );
}
