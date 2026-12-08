import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Award,
    Building2,
    DoorClosed,
    DoorOpen,
    Download,
    FileSpreadsheet,
    LayoutDashboard,
    LogOut,
    Newspaper,
    Plus,
    Power,
    Rocket,
    Search,
    Trash2,
    Trophy,
    Upload,
    Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table';

export default function Dashboard({ stats, rooms, users, trophies = [], passusPhotos = [], madingPosts = [], satriaBadges = [] }) {
    const { auth, flash } = usePage().props;
    const [activeMenu, setActiveMenu] = useState('overview'); // 'overview' | 'rooms' | 'users' | 'import' | 'trophies' | 'mading'
    const [showCreateUser, setShowCreateUser] = useState(false);

    // Search & Filters
    const [searchQuery, setSearchQuery] = useState('');
    const [roomSearch, setRoomSearch] = useState('');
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

    const trophyForm = useForm({
        title: '',
        rank: 'Juara 1',
        level: 'Kabupaten Cianjur',
        year: 2025,
        description: '',
    });

    const passusPhotoForm = useForm({
        title: '',
        caption: '',
        photo: null,
    });

    const madingForm = useForm({
        title: '',
        content: '',
    });

    const badgeForm = useForm({
        slug: '',
        title: '',
        location_name: '',
        x: '0',
        z: '0',
        question: '',
        option_a: '',
        option_b: '',
        option_c: '',
        option_d: '',
        correct_option: 'a',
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
                setActiveMenu('users');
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

    const filteredRooms = useMemo(() => {
        const q = roomSearch.trim().toLowerCase();
        if (!q) return rooms;
        return rooms.filter((r) => r.name.toLowerCase().includes(q) || r.slug.toLowerCase().includes(q));
    }, [rooms, roomSearch]);

    function roleBadgeVariant(role) {
        if (role === 'admin') return 'default';
        if (role === 'guru') return 'secondary';
        return 'outline';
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

    const navItems = [
        { id: 'overview', label: 'Overview', icon: LayoutDashboard },
        { id: 'rooms', label: 'Ruangan Virtual', icon: Building2, badge: rooms.length },
        { id: 'users', label: 'Pengguna', icon: Users, badge: stats.pending_activations > 0 ? `${stats.pending_activations} baru` : null },
        { id: 'import', label: 'Import Excel', icon: FileSpreadsheet },
        { id: 'trophies', label: 'Piala PASSUS', icon: Trophy, badge: trophies.length },
        { id: 'mading', label: 'Mading Digital', icon: Newspaper, badge: madingPosts.length },
        { id: 'badges', label: 'Lencana SATRIA', icon: Award, badge: satriaBadges.length },
    ];

    return (
        <div className="min-h-screen bg-zinc-50 flex flex-col">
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

            <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 p-4 sm:p-6 md:flex-row">
                {/* Sidebar Navigation */}
                <aside className="w-full shrink-0 md:w-60">
                    <div className="rounded-xl border border-zinc-200 bg-white p-2 shadow-xs">
                        <div className="hidden px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 md:block">
                            Menu Admin
                        </div>
                        <nav className="flex gap-1 overflow-x-auto md:flex-col">
                            {navItems.map((item) => {
                                const Icon = item.icon;
                                const active = activeMenu === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => setActiveMenu(item.id)}
                                        className={`flex shrink-0 items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer md:w-full ${
                                            active
                                                ? 'bg-zinc-900 text-white'
                                                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                                        }`}
                                    >
                                        <span className="flex items-center gap-2">
                                            <Icon className="h-4 w-4" />
                                            {item.label}
                                        </span>
                                        {item.badge !== null && item.badge !== undefined && (
                                            <span
                                                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                                                    active
                                                        ? 'bg-white/20 text-white'
                                                        : 'bg-zinc-100 text-zinc-600'
                                                }`}
                                            >
                                                {item.badge}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </nav>
                    </div>
                </aside>

                {/* Main Content Area */}
                <main className="min-w-0 flex-1 space-y-5">
                    {flash?.success && (
                        <div className="rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-sm text-zinc-800">
                            {flash.success}
                        </div>
                    )}
                    {flash?.error && (
                        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
                            {flash.error}
                        </div>
                    )}

                    {/* TAB 1: OVERVIEW */}
                    {activeMenu === 'overview' && (
                        <div className="space-y-5">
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

                            {stats.pending_activations > 0 && (
                                <Card className="border-zinc-300 bg-zinc-100/70">
                                    <CardHeader className="flex flex-row items-center justify-between space-y-0">
                                        <div>
                                            <CardTitle className="text-sm text-zinc-900">
                                                Ada {stats.pending_activations} Pengajuan Pengaktifan Akun
                                            </CardTitle>
                                            <CardDescription className="text-zinc-600">
                                                Siswa menunggu akunnya diaktifkan agar bisa masuk ke Virtual Space.
                                            </CardDescription>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => router.post('/admin/users/activate-all')}
                                            >
                                                <Power className="h-3.5 w-3.5" />
                                                Aktifkan Semua
                                            </Button>
                                            <Button
                                                size="sm"
                                                onClick={() => {
                                                    setStatusFilter('requested');
                                                    setActiveMenu('users');
                                                }}
                                            >
                                                Tinjau Sekarang
                                            </Button>
                                        </div>
                                    </CardHeader>
                                </Card>
                            )}

                            <Card>
                                <CardHeader>
                                    <CardTitle>Akses Cepat</CardTitle>
                                    <CardDescription>Pilih menu di sidebar atau langsung kelola data berikut.</CardDescription>
                                </CardHeader>
                                <CardContent className="flex flex-wrap gap-2">
                                    <Button variant="outline" size="sm" onClick={() => setActiveMenu('rooms')}>
                                        <Building2 className="h-3.5 w-3.5" />
                                        Kelola Ruangan ({rooms.length})
                                    </Button>
                                    <Button variant="outline" size="sm" onClick={() => setActiveMenu('users')}>
                                        <Users className="h-3.5 w-3.5" />
                                        Kelola Pengguna ({users.length})
                                    </Button>
                                    <Button variant="outline" size="sm" onClick={() => setActiveMenu('import')}>
                                        <FileSpreadsheet className="h-3.5 w-3.5" />
                                        Import Excel / CSV
                                    </Button>
                                </CardContent>
                            </Card>
                        </div>
                    )}

                    {/* TAB 2: RUANGAN VIRTUAL */}
                    {activeMenu === 'rooms' && (
                        <Card>
                            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <CardTitle>Daftar Ruangan Virtual ({filteredRooms.length})</CardTitle>
                                    <CardDescription>Ruangan 3D SMP Negeri 1 Cipanas yang aktif.</CardDescription>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => router.post('/admin/rooms/bulk-lock', { locked: true })}
                                    >
                                        <DoorClosed className="h-3.5 w-3.5" />
                                        Tutup Semua Pintu
                                    </Button>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => router.post('/admin/rooms/bulk-lock', { locked: false })}
                                    >
                                        <DoorOpen className="h-3.5 w-3.5" />
                                        Buka Semua Pintu
                                    </Button>
                                    <div className="relative w-full sm:w-56">
                                        <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
                                        <Input
                                            placeholder="Cari ruangan..."
                                            value={roomSearch}
                                            onChange={(e) => setRoomSearch(e.target.value)}
                                            className="pl-9"
                                        />
                                    </div>
                                </div>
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
                                        {filteredRooms.map((room) => (
                                            <TableRow key={room.id}>
                                                <TableCell className="font-medium">{room.name}</TableCell>
                                                <TableCell className="text-zinc-500">{layoutLabel(room.layout_type)}</TableCell>
                                                <TableCell>{room.capacity} Kursi</TableCell>
                                                <TableCell>{room.active_count} orang</TableCell>
                                                <TableCell>
                                                    {hasPhysicalDoor(room.slug) ? (
                                                        <Badge variant={room.door_locked ? 'outline' : 'secondary'}>
                                                            {room.door_locked ? 'Tertutup' : 'Terbuka'}
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant="outline">Area Terbuka</Badge>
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
                    )}

                    {/* TAB 3: PENGGUNA */}
                    {activeMenu === 'users' && (
                        <Card>
                            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <CardTitle className="flex flex-wrap items-center gap-2">
                                        <Users className="h-4 w-4" />
                                        Manajemen Pengguna ({filteredUsers.length}/{users.length})
                                        {stats.pending_activations > 0 && (
                                            <Badge variant="secondary">
                                                {stats.pending_activations} Pengajuan Aktif
                                            </Badge>
                                        )}
                                    </CardTitle>
                                    <CardDescription>
                                        Kelola akun, jenis kelamin (menyesuaikan avatar 3D), &amp; status aktif.
                                    </CardDescription>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    {users.some((u) => !u.is_active) && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => router.post('/admin/users/activate-all')}
                                        >
                                            <Power className="h-3.5 w-3.5" />
                                            Aktifkan Semua ({users.filter((u) => !u.is_active).length})
                                        </Button>
                                    )}
                                    <Button size="sm" onClick={() => setShowCreateUser(!showCreateUser)}>
                                        <Plus className="h-3.5 w-3.5" />
                                        Tambah User
                                    </Button>
                                </div>
                            </CardHeader>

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
                                        <option value="requested">Pengajuan Aktif</option>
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
                                                    <TableCell className="text-xs text-zinc-600">
                                                        {user.gender === 'P' ? 'Perempuan' : 'Laki-laki'}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant={roleBadgeVariant(user.role)}>{user.role}</Badge>
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="flex flex-col items-start gap-1">
                                                            <Badge variant={user.is_active ? 'secondary' : 'outline'}>
                                                                {user.is_active ? 'Aktif' : 'Nonaktif'}
                                                            </Badge>
                                                            {!user.is_active && user.activation_requested_at && (
                                                                <span className="text-[11px] font-medium text-zinc-600">
                                                                    Ajukan aktif ({user.activation_requested_at})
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
                    )}

                    {/* TAB 4: IMPORT EXCEL */}
                    {activeMenu === 'import' && (
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0">
                                <div>
                                    <CardTitle className="flex items-center gap-2">
                                        <FileSpreadsheet className="h-4 w-4" />
                                        Import Pengguna dari Excel / CSV
                                    </CardTitle>
                                    <CardDescription>
                                        Password akun baru otomatis disamakan dengan <strong>username</strong>.
                                    </CardDescription>
                                </div>
                                <a href="/admin/users/template">
                                    <Button type="button" variant="outline" size="sm">
                                        <Download className="h-3.5 w-3.5" />
                                        Download Template
                                    </Button>
                                </a>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-600 space-y-1">
                                    <div><strong>Format kolom (.xlsx / .csv):</strong></div>
                                    <div><code>nama, username, jenis_kelamin (L/P), role (siswa/guru/admin), status (aktif/nonaktif)</code></div>
                                </div>
                                <form onSubmit={handleImportSubmit} className="flex flex-wrap items-center gap-3">
                                    <input
                                        type="file"
                                        accept=".xlsx,.csv,.txt"
                                        onChange={(e) => importForm.setData('file', e.target.files?.[0] || null)}
                                        className="block w-full max-w-md rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs"
                                        required
                                    />
                                    <Button type="submit" disabled={importForm.processing || !importForm.data.file}>
                                        <Upload className="h-3.5 w-3.5" />
                                        {importForm.processing ? 'Mengimpor...' : 'Upload & Import'}
                                    </Button>
                                </form>
                                {importForm.errors.file && (
                                    <p className="text-xs text-red-600">{importForm.errors.file}</p>
                                )}
                            </CardContent>
                        </Card>
                    )}

                    {/* TAB 5: PIALA PASSUS */}
                    {activeMenu === 'trophies' && (
                        <div className="space-y-4">
                            <Card>
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <Trophy className="h-4 w-4 text-zinc-700" />
                                        Tambah Piala Prestasi (Ruang PASSUS)
                                    </CardTitle>
                                    <CardDescription>
                                        Data ini langsung muncul saat siswa/guru mengetuk rak piala di Ruang PASSUS 3D.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <form
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            trophyForm.post('/admin/trophies', { onSuccess: () => trophyForm.reset('title', 'description') });
                                        }}
                                        className="grid gap-3 sm:grid-cols-5"
                                    >
                                        <Input
                                            placeholder="Nama Lomba / Kejuaraan"
                                            value={trophyForm.data.title}
                                            onChange={(e) => trophyForm.setData('title', e.target.value)}
                                            className="sm:col-span-2"
                                            required
                                        />
                                        <Input
                                            placeholder="Juara (misal: Juara 1)"
                                            value={trophyForm.data.rank}
                                            onChange={(e) => trophyForm.setData('rank', e.target.value)}
                                            required
                                        />
                                        <Input
                                            placeholder="Tingkat (Kabupaten/Provinsi)"
                                            value={trophyForm.data.level}
                                            onChange={(e) => trophyForm.setData('level', e.target.value)}
                                            required
                                        />
                                        <Input
                                            type="number"
                                            placeholder="Tahun"
                                            value={trophyForm.data.year}
                                            onChange={(e) => trophyForm.setData('year', e.target.value)}
                                            required
                                        />
                                        <Input
                                            placeholder="Keterangan singkat (opsional)"
                                            value={trophyForm.data.description}
                                            onChange={(e) => trophyForm.setData('description', e.target.value)}
                                            className="sm:col-span-4"
                                        />
                                        <Button type="submit" disabled={trophyForm.processing}>
                                            <Plus className="h-3.5 w-3.5" />
                                            Simpan Piala
                                        </Button>
                                    </form>
                                </CardContent>
                            </Card>

                            <Card>
                                <CardContent className="p-0">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Tahun</TableHead>
                                                <TableHead>Kejuaraan</TableHead>
                                                <TableHead>Juara</TableHead>
                                                <TableHead>Tingkat</TableHead>
                                                <TableHead className="text-right">Aksi</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {trophies.map((t) => (
                                                <TableRow key={t.id}>
                                                    <TableCell className="font-semibold">{t.year}</TableCell>
                                                    <TableCell>
                                                        <div className="font-medium">{t.title}</div>
                                                        {t.description && <div className="text-xs text-zinc-500">{t.description}</div>}
                                                    </TableCell>
                                                    <TableCell><Badge variant="secondary">{t.rank}</Badge></TableCell>
                                                    <TableCell className="text-xs text-zinc-600">{t.level}</TableCell>
                                                    <TableCell className="text-right">
                                                        <Button variant="ghost" size="icon" onClick={() => router.delete(`/admin/trophies/${t.id}`)}>
                                                            <Trash2 className="h-4 w-4 text-red-600" />
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </CardContent>
                            </Card>

                            <Card>
                                <CardHeader>
                                    <CardTitle className="text-base">Gantungan Foto Ruang PASSUS ({passusPhotos.length}/6 slot dinding)</CardTitle>
                                    <CardDescription>
                                        Foto yang diunggah tampil sebagai bingkai foto gantung di dinding kiri &amp; kanan Ruang PASSUS 3D.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <form
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            passusPhotoForm.post('/admin/passus-photos', {
                                                forceFormData: true,
                                                onSuccess: () => passusPhotoForm.reset(),
                                            });
                                        }}
                                        className="grid gap-3 sm:grid-cols-4"
                                    >
                                        <Input
                                            placeholder="Judul foto (misal: Juara LKBB 2025)"
                                            value={passusPhotoForm.data.title}
                                            onChange={(e) => passusPhotoForm.setData('title', e.target.value)}
                                            required
                                        />
                                        <Input
                                            placeholder="Keterangan singkat (opsional)"
                                            value={passusPhotoForm.data.caption}
                                            onChange={(e) => passusPhotoForm.setData('caption', e.target.value)}
                                        />
                                        <Input
                                            type="file"
                                            accept="image/*"
                                            onChange={(e) => passusPhotoForm.setData('photo', e.target.files?.[0] || null)}
                                            required
                                        />
                                        <Button type="submit" disabled={passusPhotoForm.processing}>
                                            <Upload className="h-3.5 w-3.5" />
                                            {passusPhotoForm.processing ? 'Mengunggah...' : 'Upload Foto'}
                                        </Button>
                                    </form>

                                    {passusPhotos.length > 0 && (
                                        <div className="grid gap-3 sm:grid-cols-3">
                                            {passusPhotos.map((p) => (
                                                <div key={p.id} className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
                                                    <img
                                                        src={p.image_url}
                                                        alt={p.title}
                                                        className="h-36 w-full object-cover"
                                                    />
                                                    <div className="flex items-start justify-between gap-2 p-2.5">
                                                        <div>
                                                            <div className="text-xs font-semibold text-zinc-900">{p.title}</div>
                                                            {p.caption && <div className="text-[11px] text-zinc-500">{p.caption}</div>}
                                                        </div>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => router.delete(`/admin/passus-photos/${p.id}`)}
                                                        >
                                                            <Trash2 className="h-4 w-4 text-red-600" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>
                    )}

                    {/* TAB 6: MADING DIGITAL */}
                    {activeMenu === 'mading' && (
                        <div className="space-y-4">
                            <Card>
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <Newspaper className="h-4 w-4" />
                                        Tulis Pengumuman Mading Digital
                                    </CardTitle>
                                    <CardDescription>
                                        Tampil pada papan Mading Digital 3D di dekat Lapangan SATRIA &amp; Gapura.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <form
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            madingForm.post('/admin/mading', { onSuccess: () => madingForm.reset() });
                                        }}
                                        className="space-y-3"
                                    >
                                        <Input
                                            placeholder="Judul pengumuman..."
                                            value={madingForm.data.title}
                                            onChange={(e) => madingForm.setData('title', e.target.value)}
                                            required
                                        />
                                        <textarea
                                            rows={3}
                                            placeholder="Isi pengumuman sekolah..."
                                            value={madingForm.data.content}
                                            onChange={(e) => madingForm.setData('content', e.target.value)}
                                            className="w-full rounded-md border border-zinc-200 bg-white p-3 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-950"
                                            required
                                        />
                                        <Button type="submit" disabled={madingForm.processing}>
                                            <Plus className="h-3.5 w-3.5" />
                                            Publikasikan ke Mading
                                        </Button>
                                    </form>
                                </CardContent>
                            </Card>

                            <div className="grid gap-3">
                                {madingPosts.map((post) => (
                                    <Card key={post.id}>
                                        <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                                            <div>
                                                <CardTitle className="text-sm">{post.title}</CardTitle>
                                                <CardDescription className="text-xs">Oleh {post.author_name}</CardDescription>
                                            </div>
                                            <Button variant="ghost" size="icon" onClick={() => router.delete(`/admin/mading/${post.id}`)}>
                                                <Trash2 className="h-4 w-4 text-red-600" />
                                            </Button>
                                        </CardHeader>
                                        <CardContent>
                                            <p className="text-xs leading-relaxed text-zinc-700">{post.content}</p>
                                        </CardContent>
                                    </Card>
                                ))}
                                </div>
                        </div>
                    )}

                    {/* TAB 7: LENCANA SATRIA */}
                    {activeMenu === 'badges' && (
                        <div className="space-y-4">
                            <Card>
                                <CardHeader>
                                    <CardTitle className="text-base">Tambah Lencana &amp; Soal Kuis 3D</CardTitle>
                                    <CardDescription>
                                        Siswa harus menjawab soal dengan benar di peta 3D untuk mengklaim lencana.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <form
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            badgeForm.post('/admin/badges', { onSuccess: () => badgeForm.reset() });
                                        }}
                                        className="grid gap-3 sm:grid-cols-2"
                                    >
                                        <Input
                                            placeholder="Slug unik (cth: kantin)"
                                            value={badgeForm.data.slug}
                                            onChange={(e) => badgeForm.setData('slug', e.target.value)}
                                            required
                                        />
                                        <Input
                                            placeholder="Nama Lencana (cth: Lencana Kejujuran)"
                                            value={badgeForm.data.title}
                                            onChange={(e) => badgeForm.setData('title', e.target.value)}
                                            required
                                        />
                                        <Input
                                            placeholder="Lokasi (cth: Kantin Sekolah)"
                                            value={badgeForm.data.location_name}
                                            onChange={(e) => badgeForm.setData('location_name', e.target.value)}
                                            required
                                        />
                                        <div className="grid grid-cols-2 gap-2">
                                            <Input
                                                type="number"
                                                step="0.5"
                                                placeholder="Koordinat X"
                                                value={badgeForm.data.x}
                                                onChange={(e) => badgeForm.setData('x', e.target.value)}
                                                required
                                            />
                                            <Input
                                                type="number"
                                                step="0.5"
                                                placeholder="Koordinat Z"
                                                value={badgeForm.data.z}
                                                onChange={(e) => badgeForm.setData('z', e.target.value)}
                                                required
                                            />
                                        </div>
                                        <Input
                                            className="sm:col-span-2"
                                            placeholder="Pertanyaan Kuis..."
                                            value={badgeForm.data.question}
                                            onChange={(e) => badgeForm.setData('question', e.target.value)}
                                            required
                                        />
                                        <Input
                                            placeholder="Opsi A"
                                            value={badgeForm.data.option_a}
                                            onChange={(e) => badgeForm.setData('option_a', e.target.value)}
                                            required
                                        />
                                        <Input
                                            placeholder="Opsi B"
                                            value={badgeForm.data.option_b}
                                            onChange={(e) => badgeForm.setData('option_b', e.target.value)}
                                            required
                                        />
                                        <Input
                                            placeholder="Opsi C"
                                            value={badgeForm.data.option_c}
                                            onChange={(e) => badgeForm.setData('option_c', e.target.value)}
                                            required
                                        />
                                        <Input
                                            placeholder="Opsi D"
                                            value={badgeForm.data.option_d}
                                            onChange={(e) => badgeForm.setData('option_d', e.target.value)}
                                            required
                                        />
                                        <select
                                            value={badgeForm.data.correct_option}
                                            onChange={(e) => badgeForm.setData('correct_option', e.target.value)}
                                            className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium"
                                        >
                                            <option value="a">Jawaban Benar: A</option>
                                            <option value="b">Jawaban Benar: B</option>
                                            <option value="c">Jawaban Benar: C</option>
                                            <option value="d">Jawaban Benar: D</option>
                                        </select>
                                        <Button type="submit" disabled={badgeForm.processing}>
                                            <Plus className="h-3.5 w-3.5" />
                                            Simpan Lencana
                                        </Button>
                                    </form>
                                </CardContent>
                            </Card>

                            <div className="grid gap-3 sm:grid-cols-2">
                                {satriaBadges.map((b) => (
                                    <Card key={b.id}>
                                        <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                                            <div>
                                                <CardTitle className="text-sm">{b.title}</CardTitle>
                                                <CardDescription className="text-xs">
                                                    {b.location_name} (X:{b.x}, Z:{b.z})
                                                </CardDescription>
                                            </div>
                                            <Button variant="ghost" size="icon" onClick={() => router.delete(`/admin/badges/${b.id}`)}>
                                                <Trash2 className="h-4 w-4 text-red-600" />
                                            </Button>
                                        </CardHeader>
                                        <CardContent className="space-y-1 text-xs text-zinc-700">
                                            <p className="font-semibold">{b.question}</p>
                                            <p className="text-zinc-500">
                                                A: {b.option_a} • B: {b.option_b} • C: {b.option_c} • D: {b.option_d} (Benar: {b.correct_option.toUpperCase()})
                                            </p>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
}
