import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    DoorClosed,
    DoorOpen,
    Download,
    FileSpreadsheet,
    LayoutDashboard,
    LogOut,
    Plus,
    Power,
    Rocket,
    Search,
    Trash2,
    Upload,
    Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table';

export default function Dashboard({ stats, rooms, users }) {
    const { auth, flash } = usePage().props;
    const [showCreateUser, setShowCreateUser] = useState(false);
    const [showImport, setShowImport] = useState(false);

    // Search & Filters
    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');
    const [genderFilter, setGenderFilter] = useState('all');

    const { data, setData, post, processing, errors, reset } = useForm({
        name: '',
        username: '',
        gender: 'L',
        password: '',
        role: 'siswa',
        is_active: true,
        avatar_color: '#3B82F6',
    });

    const importForm = useForm({
        file: null,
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

    function handleImportSubmit(e) {
        e.preventDefault();
        if (!importForm.data.file) return;
        importForm.post('/admin/users/import', {
            forceFormData: true,
            onSuccess: () => {
                importForm.reset();
                setShowImport(false);
            },
        });
    }

    const filteredUsers = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return users.filter((u) => {
            if (roleFilter !== 'all' && u.role !== roleFilter) return false;
            if (statusFilter === 'active' && !u.is_active) return false;
            if (statusFilter === 'inactive' && u.is_active) return false;
            if (statusFilter === 'requested' && (u.is_active || !u.activation_requested_at)) return false;
            if (genderFilter !== 'all' && u.gender !== genderFilter) return false;
            if (q !== '') {
                const matchName = u.name.toLowerCase().includes(q);
                const matchUser = (u.username || '').toLowerCase().includes(q);
                if (!matchName && !matchUser) return false;
            }
            return true;
        });
    }, [users, searchQuery, roleFilter, statusFilter, genderFilter]);

    function roleBadgeVariant(role) {
        if (role === 'admin') return 'default';
        if (role === 'guru') return 'pink';
        return 'blue';
    }

    function layoutLabel(layoutType) {
        if (layoutType === 'classroom_grid') return 'Kelas 40 Kursi (5×8)';
        if (layoutType === 'circular_table') return 'Meja Melingkar (20 Kursi)';
        if (layoutType === 'gazebo_circle') return 'Gazebo Taman (10 Kursi)';
        if (layoutType === 'lab') return 'Ruang Lab';
        if (layoutType === 'court') return 'Lapangan Upacara/Basket';
        if (layoutType === 'stage') return 'Panggung';
        return 'Fasilitas Sekolah';
    }

    function hasPhysicalDoor(slug) {
        return slug.startsWith('kelas-') || slug.startsWith('lab-') || slug === 'media-center' || slug === 'ruang-konseling' || slug === 'ruang-passus';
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
                            <p className="text-xs text-zinc-500">SMP Negeri 1 Cipanas</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>Kapasitas Total</CardDescription>
                            <CardTitle className="text-2xl">{stats.total_capacity}</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <p className="text-xs text-zinc-500">31 Kelas × 40 + Media + Gazebo</p>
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
                                        <TableCell className="text-zinc-500">{layoutLabel(room.layout_type)}</TableCell>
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
                    <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <CardTitle className="flex flex-wrap items-center gap-2">
                                <Users className="h-4 w-4" />
                                Manajemen Pengguna ({filteredUsers.length}/{users.length})
                                {stats.pending_activations > 0 && (
                                    <Badge variant="pink">
                                        📩 {stats.pending_activations} Pengajuan Aktif
                                    </Badge>
                                )}
                            </CardTitle>
                            <CardDescription>
                                Kelola akun, jenis kelamin (menyesuaikan avatar 3D), status aktif, &amp; import Excel.
                            </CardDescription>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    setShowImport(!showImport);
                                    setShowCreateUser(false);
                                }}
                            >
                                <FileSpreadsheet className="h-3.5 w-3.5" />
                                Import Excel
                            </Button>
                            <Button
                                size="sm"
                                onClick={() => {
                                    setShowCreateUser(!showCreateUser);
                                    setShowImport(false);
                                }}
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Tambah User
                            </Button>
                        </div>
                    </CardHeader>

                    {/* Import Excel Panel */}
                    {showImport && (
                        <CardContent className="border-t border-b border-zinc-200 bg-zinc-50/70 pt-4">
                            <form onSubmit={handleImportSubmit} className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="text-xs text-zinc-600">
                                        Format kolom: <code>nama, username, jenis_kelamin (L/P), role (siswa/guru/admin), status (aktif/nonaktif)</code>.
                                        Password otomatis sama dengan <strong>username</strong>.
                                    </div>
                                    <a href="/admin/users/template">
                                        <Button type="button" variant="outline" size="sm">
                                            <Download className="h-3.5 w-3.5" />
                                            Download Template
                                        </Button>
                                    </a>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <input
                                        type="file"
                                        accept=".xlsx,.csv,.txt"
                                        onChange={(e) => importForm.setData('file', e.target.files?.[0] || null)}
                                        className="block w-full max-w-sm rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs"
                                        required
                                    />
                                    <Button type="submit" size="sm" disabled={importForm.processing || !importForm.data.file}>
                                        <Upload className="h-3.5 w-3.5" />
                                        {importForm.processing ? 'Mengimpor...' : 'Upload & Import'}
                                    </Button>
                                </div>
                                {importForm.errors.file && (
                                    <p className="text-xs text-red-600">{importForm.errors.file}</p>
                                )}
                            </form>
                        </CardContent>
                    )}

                    {/* Create User Panel */}
                    {showCreateUser && (
                        <CardContent className="border-t border-b border-zinc-200 bg-zinc-50/70 pt-4">
                            <form onSubmit={handleCreateUser} className="grid gap-3 sm:grid-cols-6">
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
                                        placeholder="Username"
                                        value={data.username}
                                        onChange={(e) => setData('username', e.target.value)}
                                        required
                                    />
                                    {errors.username && <p className="mt-1 text-xs text-red-600">{errors.username}</p>}
                                </div>
                                <div>
                                    <select
                                        className="flex h-9 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm"
                                        value={data.gender}
                                        onChange={(e) => setData('gender', e.target.value)}
                                    >
                                        <option value="L">Laki-laki (L)</option>
                                        <option value="P">Perempuan (P)</option>
                                    </select>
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
                                <div>
                                    <Input
                                        type="password"
                                        placeholder="Password (opsional = username)"
                                        value={data.password}
                                        onChange={(e) => setData('password', e.target.value)}
                                    />
                                </div>
                                <Button type="submit" disabled={processing}>
                                    Simpan
                                </Button>
                            </form>
                        </CardContent>
                    )}

                    {/* Search & Filter Bar */}
                    <CardContent className="border-t border-zinc-200 bg-white py-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative flex-1 min-w-[200px]">
                                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
                                <Input
                                    placeholder="Cari nama atau username..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="pl-9"
                                />
                            </div>
                            <select
                                className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium"
                                value={roleFilter}
                                onChange={(e) => setRoleFilter(e.target.value)}
                            >
                                <option value="all">Semua Role</option>
                                <option value="siswa">Siswa</option>
                                <option value="guru">Guru</option>
                                <option value="admin">Admin</option>
                            </select>
                            <select
                                className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium"
                                value={genderFilter}
                                onChange={(e) => setGenderFilter(e.target.value)}
                            >
                                <option value="all">Semua Gender</option>
                                <option value="L">Laki-laki (L)</option>
                                <option value="P">Perempuan (P)</option>
                            </select>
                            <select
                                className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium"
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                            >
                                <option value="all">Semua Status</option>
                                <option value="active">Aktif</option>
                                <option value="inactive">Nonaktif</option>
                                <option value="requested">📩 Pengajuan Aktif</option>
                            </select>
                        </div>
                    </CardContent>

                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Nama</TableHead>
                                    <TableHead>Username</TableHead>
                                    <TableHead>Jenis Kelamin</TableHead>
                                    <TableHead>Role</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">Aksi</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredUsers.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={6} className="py-8 text-center text-sm text-zinc-500">
                                            Tidak ada pengguna yang cocok dengan pencarian.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    filteredUsers.map((user) => (
                                        <TableRow key={user.id}>
                                            <TableCell className="font-medium">{user.name}</TableCell>
                                            <TableCell className="font-mono text-xs text-zinc-600">@{user.username}</TableCell>
                                            <TableCell className="text-xs">
                                                {user.gender === 'P' ? '👩 Perempuan' : '🧑 Laki-laki'}
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={roleBadgeVariant(user.role)}>{user.role}</Badge>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-col items-start gap-1">
                                                    <Badge variant={user.is_active ? 'success' : 'destructive'}>
                                                        {user.is_active ? 'Aktif' : 'Nonaktif'}
                                                    </Badge>
                                                    {!user.is_active && user.activation_requested_at && (
                                                        <span className="text-[11px] font-medium text-amber-700">
                                                            📩 Ajukan aktif ({user.activation_requested_at})
                                                            {user.activation_note ? ` • ${user.activation_note}` : ''}
                                                        </span>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {user.id !== auth.user.id && (
                                                    <div className="inline-flex items-center gap-1">
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => router.post(`/admin/users/${user.id}/toggle-active`)}
                                                            title={user.is_active ? 'Nonaktifkan akun' : 'Aktifkan akun'}
                                                        >
                                                            <Power className="h-3.5 w-3.5" />
                                                            {user.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => router.delete(`/admin/users/${user.id}`)}
                                                            title="Hapus user"
                                                        >
                                                            <Trash2 className="h-4 w-4 text-red-600" />
                                                        </Button>
                                                    </div>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </main>
        </div>
    );
}
