import * as THREE from 'three';

function makeSignTexture(text, bg = '#021A54', fg = '#FFFFFF') {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 60);
    ctx.fillStyle = fg;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 33, 236);
    return new THREE.CanvasTexture(c);
}

function createCourtTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0284C7';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 5;
    ctx.strokeRect(14, 14, 484, 228);
    ctx.beginPath();
    ctx.moveTo(256, 14);
    ctx.lineTo(256, 242);
    ctx.stroke();
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(256, 128, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0369A1';
    ctx.fillRect(14, 84, 72, 88);
    ctx.strokeRect(14, 84, 72, 88);
    ctx.fillRect(426, 84, 72, 88);
    ctx.strokeRect(426, 84, 72, 88);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('S A T R I A', 256, 36);
    return new THREE.CanvasTexture(c);
}

function createPavingTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(0, 0, 128, 128);
    const bw = 32;
    const bh = 16;
    for (let y = 0; y < 128; y += bh) {
        const offset = (y / bh) % 2 === 0 ? 0 : bw / 2;
        for (let x = -bw; x < 128 + bw; x += bw) {
            ctx.fillStyle = (x + y) % 64 === 0 ? '#B8C4D4' : '#D5DEE9';
            ctx.fillRect(x + offset + 1, y + 1, bw - 2, bh - 2);
        }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(36, 26);
    return tex;
}

function createGrassTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#4ADE80';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 220; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#22C55E' : '#86EFAC';
        ctx.fillRect((i * 37) % 126, (i * 53) % 126, 3, 5);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 6);
    return tex;
}

export function buildCampusMap(scene, labelsLayer, badges = [], passusPhotos = []) {
    const pavingTex = createPavingTexture();
    const grassTex = createGrassTexture();

    const outerGrass = new THREE.Mesh(
        new THREE.PlaneGeometry(160, 175),
        new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 })
    );
    outerGrass.rotation.x = -Math.PI / 2;
    outerGrass.position.set(0, -0.05, 4);
    scene.add(outerGrass);

    const courtyardMat = new THREE.MeshStandardMaterial({ map: pavingTex, roughness: 0.88 });
    const gardenMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.9 });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#FEFCE8', roughness: 0.72 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: '#1E3A8A', roughness: 0.7 });
    const roofTrimMat = new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.65 });
    const windowMat = new THREE.MeshStandardMaterial({ color: '#7DD3FC', roughness: 0.25, metalness: 0.15 });
    const ceilingLampMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', emissive: '#FDE047', emissiveIntensity: 0 });
    const doorFrameMat = new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.7 });

    const nightLights = [];
    [
        [-14, 3.2, -46],
        [24, 3.2, -44],
        [15, 3.2, -20],
        [-4, 3.2, 46],
    ].forEach(([lx, ly, lz]) => {
        const pt = new THREE.PointLight('#FDE047', 1.6, 36);
        pt.position.set(lx, ly, lz);
        pt.visible = false;
        scene.add(pt);
        nightLights.push(pt);
    });

    // Bintang & Bulan 3D di langit malam (terlihat jelas saat mode FPS mendongak ke atas)
    const starCount = 460;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
        const theta = ((i * 137.508) % 360) * (Math.PI / 180);
        const phi = Math.acos(0.18 + ((i * 73) % 100) / 122);
        const radius = 92 + (i % 7) * 6;
        starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * radius;
        starPositions[i * 3 + 1] = Math.cos(phi) * radius + 12;
        starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * radius;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starField = new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: '#FEF9C3', size: 0.95, sizeAttenuation: true, fog: false })
    );
    starField.visible = false;
    scene.add(starField);

    const moonMesh = new THREE.Mesh(
        new THREE.SphereGeometry(3.4, 16, 12),
        new THREE.MeshBasicMaterial({ color: '#FEF08A', fog: false })
    );
    moonMesh.position.set(-48, 62, -62);
    moonMesh.visible = false;
    scene.add(moonMesh);

    function setNightMode(isNight) {
        if (isNight) {
            windowMat.color.set('#FEF08A');
            windowMat.emissive.set('#F59E0B');
            windowMat.emissiveIntensity = 0.85;
            ceilingLampMat.emissiveIntensity = 1.1;
        } else {
            windowMat.color.set('#7DD3FC');
            windowMat.emissive.set('#000000');
            windowMat.emissiveIntensity = 0;
            ceilingLampMat.emissiveIntensity = 0;
        }
        starField.visible = Boolean(isNight);
        moonMesh.visible = Boolean(isNight);
        nightLights.forEach((l) => {
            l.visible = Boolean(isNight);
        });
    }

    const upperGround = new THREE.Mesh(new THREE.PlaneGeometry(114, 78), courtyardMat);
    upperGround.rotation.x = -Math.PI / 2;
    upperGround.position.set(0, -0.02, -25);
    scene.add(upperGround);

    const lowerGround = new THREE.Mesh(new THREE.PlaneGeometry(92, 50), courtyardMat);
    lowerGround.rotation.x = -Math.PI / 2;
    lowerGround.position.set(-4, -0.02, 46);
    scene.add(lowerGround);

    const gatePath = new THREE.Mesh(new THREE.PlaneGeometry(14, 12), courtyardMat);
    gatePath.rotation.x = -Math.PI / 2;
    gatePath.position.set(-2, -0.01, 18);
    scene.add(gatePath);

    // Gapura "SMP NEGERI 1 CIPANAS"
    const gapuraPillarMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.7 });
    const gapuraL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.2, 0.9), gapuraPillarMat);
    gapuraL.position.set(-8.5, 2.1, 15);
    const gapuraR = gapuraL.clone();
    gapuraR.position.x = 4.5;
    const gapuraBeam = new THREE.Mesh(
        new THREE.BoxGeometry(14.4, 1.1, 0.9),
        new THREE.MeshStandardMaterial({ map: makeSignTexture('SMP NEGERI 1 CIPANAS', '#021A54', '#FFFFFF') })
    );
    gapuraBeam.position.set(-2, 4.4, 15);
    scene.add(gapuraL, gapuraR, gapuraBeam);

    // Perimeter Fence
    const fenceMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.8 });
    function addFence(x, z, w, d) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, d), fenceMat);
        m.position.set(x, 0.7, z);
        scene.add(m);
    }
    addFence(0, -63, 114, 0.4);
    addFence(-57, -24, 0.4, 78);
    addFence(57, -24, 0.4, 78);
    addFence(-33, 15, 48, 0.4);
    addFence(31, 15, 52, 0.4);
    addFence(-50, 46, 0.4, 48);
    addFence(42, 46, 0.4, 48);
    addFence(-4, 70, 92, 0.4);

    const wallColliders = [];
    const upperWallColliders = [];
    const buildings = [];
    const seats = [];
    const doors = {};
    const whiteboardMeshes = [];
    const teacherChairMeshes = [];
    const classroomChairsToInstance = [];
    const classroomDesksToInstance = [];
    let nextSeatId = 1;

    function addWallBox(x, z, w, d, h = 2.6, mat = wallMat) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        mesh.position.set(x, h / 2, z);
        scene.add(mesh);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.45, d + 0.04), plinthMat);
        trim.position.set(x, 0.225, z);
        scene.add(trim);

        const eave = new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 0.24, d + 0.28), roofTrimMat);
        eave.position.set(x, h + 0.12, z);
        scene.add(eave);

        wallColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
    }

    function addGarden(x, z, w, d) {
        const curb = new THREE.Mesh(
            new THREE.BoxGeometry(w + 0.4, 0.16, d + 0.4),
            new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.8 })
        );
        curb.position.set(x, 0.08, z);
        scene.add(curb);

        const g = new THREE.Mesh(new THREE.PlaneGeometry(w, d), gardenMat);
        g.rotation.x = -Math.PI / 2;
        g.position.set(x, 0.17, z);
        scene.add(g);
    }

    function addUpperWallBox(x, z, w, d, yBase = 2.65, h = 2.45, mat = wallMat) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        mesh.position.set(x, yBase + h / 2, z);
        scene.add(mesh);

        upperWallColliders.push({
            minX: x - w / 2,
            maxX: x + w / 2,
            minZ: z - d / 2,
            maxZ: z + d / 2,
        });
    }

    function addRoom({ slug, name, x, z, w, d, door = 'south', type = 'facility', floorColor = '#F8FAFC', rotY = 0, floorY = 0 }) {
        const floor = new THREE.Mesh(
            new THREE.PlaneGeometry(w, d),
            new THREE.MeshStandardMaterial({ color: floorColor, roughness: 0.85 })
        );
        floor.rotation.x = -Math.PI / 2;
        floor.rotation.z = rotY;
        floor.position.set(x, floorY + 0.015, z);
        scene.add(floor);

        const t = 0.35;
        const doorGap = 2.6;
        const placeWall = floorY > 0
            ? (wx, wz, ww, wd) => addUpperWallBox(wx, wz, ww, wd, floorY, 2.45)
            : addWallBox;

        if (rotY === 0) {
            if (door === 'north') {
                const seg = (w - doorGap) / 2;
                placeWall(x - w / 2 + seg / 2, z - d / 2, seg, t);
                placeWall(x + w / 2 - seg / 2, z - d / 2, seg, t);
            } else {
                placeWall(x, z - d / 2, w, t);
            }
            if (door === 'south') {
                const seg = (w - doorGap) / 2;
                placeWall(x - w / 2 + seg / 2, z + d / 2, seg, t);
                placeWall(x + w / 2 - seg / 2, z + d / 2, seg, t);
            } else {
                placeWall(x, z + d / 2, w, t);
            }
            if (door === 'west') {
                const seg = (d - doorGap) / 2;
                placeWall(x - w / 2, z - d / 2 + seg / 2, t, seg);
                placeWall(x - w / 2, z + d / 2 - seg / 2, t, seg);
            } else {
                placeWall(x - w / 2, z, t, d);
            }
            if (door === 'east') {
                const seg = (d - doorGap) / 2;
                placeWall(x + w / 2, z - d / 2 + seg / 2, t, seg);
                placeWall(x + w / 2, z + d / 2 - seg / 2, t, seg);
            } else {
                placeWall(x + w / 2, z, t, d);
            }

            const signMat = new THREE.MeshStandardMaterial({ map: makeSignTexture(name) });
            if (door === 'south' || door === 'north') {
                const dz = door === 'south' ? z + d / 2 : z - d / 2;
                const win1 = new THREE.Mesh(new THREE.BoxGeometry(Math.min(2.2, w * 0.22), 0.9, 0.42), windowMat);
                win1.position.set(x - w * 0.3, floorY + 1.45, dz);
                const win2 = win1.clone();
                win2.position.x = x + w * 0.3;
                const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorGap, 0.3, 0.44), doorFrameMat);
                lintel.position.set(x, floorY + 2.35, dz);
                const sign = new THREE.Mesh(new THREE.BoxGeometry(Math.min(2.6, w * 0.6), 0.55, 0.48), signMat);
                sign.position.set(x, floorY + 2.75, dz);
                const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.35), ceilingLampMat);
                lamp.position.set(x, floorY + 2.48, z);
                scene.add(win1, win2, lintel, sign, lamp);

                // Interactive lockable 3D door panel
                const doorPanel = new THREE.Mesh(
                    new THREE.BoxGeometry(doorGap, 2.2, 0.22),
                    new THREE.MeshStandardMaterial({ color: '#B42318', roughness: 0.5 })
                );
                doorPanel.position.set(x, floorY + 1.1, dz);
                doorPanel.visible = false;
                scene.add(doorPanel);
                doors[slug] = { mesh: doorPanel, minX: x - doorGap / 2, maxX: x + doorGap / 2, minZ: dz - 0.3, maxZ: dz + 0.3, floorY };
            } else {
                const dx = door === 'east' ? x + w / 2 : x - w / 2;
                const win1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.9, Math.min(2.0, d * 0.22)), windowMat);
                win1.position.set(dx, floorY + 1.45, z - d * 0.28);
                const win2 = win1.clone();
                win2.position.z = z + d * 0.28;
                const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.3, doorGap), doorFrameMat);
                lintel.position.set(dx, floorY + 2.35, z);
                const sign = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.55, Math.min(2.6, d * 0.6)), signMat);
                sign.position.set(dx, floorY + 2.75, z);
                scene.add(win1, win2, lintel, sign);

                const doorPanel = new THREE.Mesh(
                    new THREE.BoxGeometry(0.22, 2.2, doorGap),
                    new THREE.MeshStandardMaterial({ color: '#B42318', roughness: 0.5 })
                );
                doorPanel.position.set(dx, floorY + 1.1, z);
                doorPanel.visible = false;
                scene.add(doorPanel);
                doors[slug] = { mesh: doorPanel, minX: dx - 0.3, maxX: dx + 0.3, minZ: z - doorGap / 2, maxZ: z + doorGap / 2, floorY };
            }

            if (floorY > 0) {
                const slab = new THREE.Mesh(
                    new THREE.BoxGeometry(w + 2.2, 0.2, d + 2.0),
                    new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.75 })
                );
                slab.position.set(x - 1.0, floorY - 0.1, z + 0.9);
                const topRoof = new THREE.Mesh(
                    new THREE.BoxGeometry(w + 2.4, 0.26, d + 2.2),
                    new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.7 })
                );
                topRoof.position.set(x - 1.0, floorY + 2.58, z + 0.9);
                const railFront = new THREE.Mesh(
                    new THREE.BoxGeometry(w, 0.12, 0.12),
                    new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.4 })
                );
                railFront.position.set(x, floorY + 0.95, z + d / 2 + 1.82);
                const railGlass = new THREE.Mesh(
                    new THREE.BoxGeometry(w, 0.85, 0.08),
                    new THREE.MeshStandardMaterial({ color: '#94A3B8', transparent: true, opacity: 0.45 })
                );
                railGlass.position.set(x, floorY + 0.5, z + d / 2 + 1.82);
                scene.add(slab, topRoof, railFront, railGlass);
            } else {
                const roofMat = new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.72 });
                const roofGroup = new THREE.Group();
                const roofBase = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.22, d + 0.7), roofMat);
                roofBase.position.set(x, 2.68, z);
                const roofMid = new THREE.Mesh(new THREE.BoxGeometry(Math.max(1.5, w - 0.8), 0.45, Math.max(1.5, d - 0.8)), roofMat);
                roofMid.position.set(x, 3.0, z);
                const roofTop = new THREE.Mesh(
                    new THREE.BoxGeometry(Math.max(0.8, w - 1.8), 0.22, Math.max(0.8, d - 1.8)),
                    new THREE.MeshStandardMaterial({ color: '#991B1B', roughness: 0.7 })
                );
                roofTop.position.set(x, 3.3, z);
                // Jangan beri atap di Lantai 1 9-G karena di atasnya sudah ada Lantai 2 (9-H)
                if (slug !== 'kelas-9g-l1') {
                    roofGroup.add(roofBase, roofMid, roofTop);
                    scene.add(roofGroup);
                }
                var roomRoofGroup = slug !== 'kelas-9g-l1' ? roofGroup : null;
            }
        } else {
            const g = new THREE.Group();
            g.position.set(x, 0, z);
            g.rotation.y = rotY;
            const m1 = new THREE.Mesh(new THREE.BoxGeometry(w, 2.5, t), wallMat); m1.position.set(0, 1.25, -d / 2);
            const m2 = new THREE.Mesh(new THREE.BoxGeometry(t, 2.5, d), wallMat); m2.position.set(-w / 2, 1.25, 0);
            const m3 = new THREE.Mesh(new THREE.BoxGeometry(t, 2.5, d), wallMat); m3.position.set(w / 2, 1.25, 0);
            const roofMat = new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.72 });
            const roofGroup = new THREE.Group();
            const rBase = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.22, d + 0.7), roofMat);
            rBase.position.set(0, 2.68, 0);
            const rTop = new THREE.Mesh(new THREE.BoxGeometry(Math.max(1.2, w - 1.0), 0.42, Math.max(1.2, d - 1.0)), roofMat);
            rTop.position.set(0, 2.98, 0);
            roofGroup.add(rBase, rTop);
            g.add(m1, m2, m3, roofGroup);
            scene.add(g);
            var roomRoofGroup = roofGroup;
        }

        let spawnX = x;
        let spawnZ = z;
        if (door === 'south') spawnZ = z + d / 2 - 1.2;
        if (door === 'north') spawnZ = z - d / 2 + 1.2;
        if (door === 'east') spawnX = x + w / 2 - 1.2;
        if (door === 'west') spawnX = x - w / 2 + 1.2;

        if (type === 'kelas') {
            const cols = 8;
            const rows = 5;
            const usableW = w - 2.2;
            const usableD = d - 3.2;
            const stepX = usableW / cols;
            const stepZ = usableD / rows;

            const board = new THREE.Mesh(
                new THREE.BoxGeometry(Math.min(4.5, w * 0.5), 1.1, 0.12),
                new THREE.MeshStandardMaterial({ color: '#021A54' })
            );
            board.position.set(x, floorY + 1.3, z - d / 2 + 0.3);
            board.userData = { roomSlug: slug, roomName: name };
            scene.add(board);
            whiteboardMeshes.push(board);

            // Meja & Kursi Guru di sudut kanan depan kelas
            const tx = x + w / 2 - 1.35;
            const tz = z - d / 2 + 1.25;
            const teacherDesk = new THREE.Mesh(
                new THREE.BoxGeometry(1.4, 0.72, 0.72),
                new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.75 })
            );
            teacherDesk.position.set(tx, floorY + 0.36, tz);
            const teacherSeatId = nextSeatId++;
            const teacherChair = new THREE.Mesh(
                new THREE.BoxGeometry(0.54, 0.4, 0.54),
                new THREE.MeshStandardMaterial({ color: '#021A54', roughness: 0.55 })
            );
            teacherChair.position.set(tx, floorY + 0.2, tz - 0.53);
            teacherChair.userData = { seatId: teacherSeatId, roomSlug: slug };
            scene.add(teacherDesk, teacherChair);
            teacherChairMeshes.push(teacherChair);
            seats.push({ id: teacherSeatId, room: slug, x: tx, y: floorY, z: tz - 0.53, rotY: 0, isTeacherSeat: true });

            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    const sx = x - usableW / 2 + stepX * (c + 0.5);
                    const sz = z - d / 2 + 2.2 + stepZ * (r + 0.5);
                    classroomDesksToInstance.push({ x: sx, y: floorY, z: sz - 0.38 });
                    classroomChairsToInstance.push({ x: sx, y: floorY, z: sz });
                    seats.push({ id: nextSeatId++, room: slug, x: sx, y: floorY, z: sz, rotY: Math.PI });
                }
            }
        }

        const labelEl = document.createElement('div');
        labelEl.className = 'room-tag';
        labelEl.textContent = name;
        labelsLayer.appendChild(labelEl);

        buildings.push({ slug, name, x, z, w, d, type, floorColor, spawnX, spawnZ, labelEl, rotY, floorY, roofGroup: typeof roomRoofGroup !== 'undefined' ? roomRoofGroup : null });
    }

    // KOMPLEKS ATAS
    addRoom({ slug: 'wc-atas-1', name: 'WC Atas', x: 16, z: -59, w: 6, d: 3.5, door: 'south', type: 'wc', floorColor: '#E2E8F0' });
    addRoom({ slug: 'ruang-dinas', name: 'Ruang Dinas', x: 38, z: -58, w: 6, d: 6, door: 'west', type: 'facility', floorColor: '#FEF3C7' });
    addRoom({ slug: 'wc-atas-2', name: 'WC 2.5x5m', x: 48, z: -59, w: 6, d: 3.5, door: 'south', type: 'wc', floorColor: '#E2E8F0' });

    addRoom({ slug: 'kelas-9g-l1', name: 'Kelas 9-G (Lt. 1)', x: -39, z: -50, w: 9, d: 8, door: 'south', type: 'kelas', floorColor: '#EFF6FF', floorY: 0 });
    addRoom({ slug: 'kelas-9h-l2', name: 'Kelas 9-H (Lt. 2)', x: -39, z: -50, w: 9, d: 8, door: 'south', type: 'kelas', floorColor: '#EFF6FF', floorY: 2.65 });

    // Tangga walkable menuju Lantai 2 (Kelas 9-H) di sisi kiri Kelas 9-G
    const stairMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.8 });
    for (let s = 0; s < 10; s++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.26, 0.44), stairMat);
        step.position.set(-44.5, 0.13 + s * 0.265, -40.4 - s * 0.4);
        scene.add(step);
    }
    addRoom({ slug: 'kelas-9i', name: 'Kelas 9-I', x: -14, z: -50, w: 10, d: 8, door: 'south', type: 'kelas', floorColor: '#EFF6FF' });
    addRoom({ slug: 'kelas-9j', name: 'Kelas 9-J', x: -4, z: -50, w: 10, d: 8, door: 'south', type: 'kelas', floorColor: '#EFF6FF' });
    addRoom({ slug: 'kelas-8a', name: 'Kelas 8-A', x: 8, z: -50, w: 10, d: 8, door: 'south', type: 'kelas', floorColor: '#ECFDF5' });
    addRoom({ slug: 'kelas-8b', name: 'Kelas 8-B', x: 18, z: -50, w: 10, d: 8, door: 'south', type: 'kelas', floorColor: '#ECFDF5' });
    addRoom({ slug: 'kelas-8c', name: 'Kelas 8-C', x: 30, z: -50, w: 10, d: 8, door: 'south', type: 'kelas', floorColor: '#ECFDF5' });
    addRoom({ slug: 'kelas-8d', name: 'Kelas 8-D', x: 40, z: -50, w: 10, d: 8, door: 'south', type: 'kelas', floorColor: '#ECFDF5' });
    addRoom({ slug: 'kelas-8e', name: 'Kelas 8-E', x: 50, z: -48, w: 9, d: 8, door: 'west', type: 'kelas', floorColor: '#ECFDF5' });
    addRoom({ slug: 'kelas-8f', name: 'Kelas 8-F', x: 50, z: -39, w: 9, d: 8, door: 'west', type: 'kelas', floorColor: '#ECFDF5' });

    addRoom({ slug: 'wc-barat', name: 'WC 11x7m', x: -51, z: -36, w: 7, d: 10, door: 'east', type: 'wc', floorColor: '#E2E8F0' });
    addRoom({ slug: 'kelas-9f', name: 'Kelas 9-F', x: -39, z: -40, w: 9, d: 8, door: 'east', type: 'kelas', floorColor: '#EFF6FF' });
    addRoom({ slug: 'kelas-9e', name: 'Kelas 9-E', x: -39, z: -31, w: 9, d: 8, door: 'east', type: 'kelas', floorColor: '#EFF6FF' });
    addGarden(-24, -40, 12, 6);
    addGarden(-6, -40, 10, 6);
    addRoom({ slug: 'lab-bahasa', name: 'Lab. Bahasa', x: 13, z: -40, w: 16, d: 7, door: 'south', type: 'lab', floorColor: '#FEF3C7' });
    addRoom({ slug: 'kelas-8h', name: 'Kelas 8-H', x: 30, z: -40, w: 10, d: 7, door: 'south', type: 'kelas', floorColor: '#ECFDF5' });
    addRoom({ slug: 'kelas-8g', name: 'Kelas 8-G', x: 40, z: -40, w: 10, d: 7, door: 'south', type: 'kelas', floorColor: '#ECFDF5' });
    addRoom({ slug: 'kantin-atas', name: 'Kantin', x: 51, z: -31, w: 7, d: 4.5, door: 'west', type: 'facility', floorColor: '#FFEDD5' });
    addRoom({ slug: 'toilet-kanan', name: 'Toilet', x: 51, z: -25, w: 7, d: 5.5, door: 'west', type: 'wc', floorColor: '#E2E8F0' });

    addRoom({ slug: 'kelas-9d', name: 'Kelas 9-D', x: -24, z: -31, w: 10, d: 7, door: 'south', type: 'kelas', floorColor: '#EFF6FF' });
    addRoom({ slug: 'kelas-9c', name: 'Kelas 9-C', x: -14, z: -31, w: 10, d: 7, door: 'south', type: 'kelas', floorColor: '#EFF6FF' });
    addRoom({ slug: 'ruang-ops', name: 'Ruang OPS', x: -3, z: -31, w: 8, d: 7, door: 'east', type: 'facility', floorColor: '#F3E8FF' });
    addRoom({ slug: 'gudang', name: 'Gudang', x: -3, z: -23, w: 8, d: 8, door: 'east', type: 'facility', floorColor: '#F1F5F9' });
    addRoom({ slug: 'media-center', name: 'Ruang Media Center', x: 15, z: -30, w: 18, d: 8, door: 'south', type: 'media', floorColor: '#DBEAFE' });

    const mcTable = new THREE.Mesh(
        new THREE.CylinderGeometry(2.3, 2.3, 0.65, 28),
        new THREE.MeshStandardMaterial({ color: '#94A3B8' })
    );
    mcTable.position.set(15, 0.33, -30);
    scene.add(mcTable);
    wallColliders.push({ minX: 12.8, maxX: 17.2, minZ: -32.2, maxZ: -27.8 });
    for (let i = 0; i < 20; i++) {
        const ang = (i / 20) * Math.PI * 2;
        const sx = 15 + Math.cos(ang) * 3.1;
        const sz = -30 + Math.sin(ang) * 3.1;
        classroomChairsToInstance.push({ x: sx, z: sz });
        seats.push({ id: nextSeatId++, room: 'media-center', x: sx, z: sz, rotY: Math.atan2(15 - sx, -30 - sz) });
    }

    addRoom({ slug: 'mesjid', name: 'Mesjid', x: 36, z: -27, w: 11, d: 7, door: 'south', type: 'facility', floorColor: '#DCFCE7', rotY: -0.52 });
    addRoom({ slug: 'kelas-8i', name: 'Kelas 8-I', x: 50, z: -16, w: 9, d: 8, door: 'west', type: 'kelas', floorColor: '#ECFDF5' });
    addRoom({ slug: 'kelas-8j', name: 'Kelas 8-J', x: 50, z: -7, w: 9, d: 8, door: 'west', type: 'kelas', floorColor: '#ECFDF5' });

    addRoom({ slug: 'perpustakaan', name: 'Perpustakaan', x: -32, z: -21, w: 14, d: 7, door: 'south', type: 'facility', floorColor: '#FEF9C3' });
    addRoom({ slug: 'kelas-9b', name: 'Kelas 9-B', x: -16, z: -20, w: 8, d: 8, door: 'east', type: 'kelas', floorColor: '#EFF6FF' });
    addRoom({ slug: 'kelas-9a', name: 'Kelas 9-A', x: -16, z: -11, w: 8, d: 8, door: 'east', type: 'kelas', floorColor: '#EFF6FF' });
    addRoom({ slug: 'wc-osis', name: 'WC 11x3m', x: -16, z: -5, w: 8, d: 3.5, door: 'east', type: 'wc', floorColor: '#E2E8F0' });
    addRoom({ slug: 'ruang-osis', name: 'Ruang OSIS', x: -16, z: -1, w: 8, d: 4.5, door: 'east', type: 'facility', floorColor: '#FCE7F3' });
    addRoom({ slug: 'aula-serbaguna', name: 'Aula Serbaguna', x: -36, z: -7, w: 28, d: 15, door: 'east', type: 'facility', floorColor: '#F1F5F9' });

    addGarden(15, -20, 18, 6);
    addRoom({ slug: 'ruang-guru', name: 'Ruang Guru', x: 2, z: -12, w: 14, d: 7, door: 'south', type: 'facility', floorColor: '#FFE4E6' });
    addRoom({ slug: 'ruang-kepsek', name: 'Kepsek & Meeting', x: 16, z: -12, w: 14, d: 7, door: 'south', type: 'facility', floorColor: '#FFE4E6' });
    addRoom({ slug: 'ruang-passus', name: 'Ruang PASSUS', x: 31, z: -12, w: 8, d: 7, door: 'south', type: 'passus', floorColor: '#FEF3C7' });

    // Trophies inside Ruang PASSUS (Rak 2 tingkat dengan 20 piala)
    const trophyShelf = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 0.75, 0.9),
        new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.7 })
    );
    trophyShelf.position.set(31, 0.375, -14.7);
    const trophyRiser = new THREE.Mesh(
        new THREE.BoxGeometry(6.2, 0.35, 0.42),
        new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.7 })
    );
    trophyRiser.position.set(31, 0.925, -14.94);
    scene.add(trophyShelf, trophyRiser);
    wallColliders.push({ minX: 27.8, maxX: 34.2, minZ: -15.2, maxZ: -14.1 });

    // Mading Digital 3D di Halaman (dekat Lapangan SATRIA & Gapura)
    const madingStand = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 1.1, 0.18),
        new THREE.MeshStandardMaterial({ color: '#334155' })
    );
    madingStand.position.set(-10, 0.55, 12.2);
    const madingMesh = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 1.4, 0.18),
        new THREE.MeshStandardMaterial({ map: makeSignTexture('MADING DIGITAL', '#0F172A', '#FDE68A') })
    );
    madingMesh.position.set(-10, 1.75, 12.2);
    scene.add(madingStand, madingMesh);
    wallColliders.push({ minX: -11.4, maxX: -8.6, minZ: 11.9, maxZ: 12.5 });

    const goldMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', metalness: 0.45, roughness: 0.25 });
    const silverMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.5, roughness: 0.25 });
    const baseMat = new THREE.MeshStandardMaterial({ color: '#18181B', roughness: 0.6 });
    const addTrophyCup = (tx, baseY, tz, th, isGold) => {
        const ped = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.3), baseMat);
        ped.position.set(tx, baseY + 0.11, tz);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, th * 0.58, 10), isGold ? goldMat : silverMat);
        stem.position.set(tx, baseY + 0.22 + th * 0.29, tz);
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.075, th * 0.38, 12), isGold ? goldMat : silverMat);
        cup.position.set(tx, baseY + 0.22 + th * 0.72, tz);
        const topOrb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 10), goldMat);
        topOrb.position.set(tx, baseY + 0.22 + th * 0.94, tz);
        scene.add(ped, stem, cup, topOrb);
    };
    // Baris depan (11 piala)
    [0.95, 1.25, 1.05, 1.35, 1.15, 1.45, 1.1, 1.3, 1.0, 1.25, 0.95].forEach((th, idx) => {
        addTrophyCup(28.25 + idx * 0.55, 0.75, -14.48, th, idx % 2 === 0);
    });
    // Baris belakang atas (9 piala)
    [1.15, 1.4, 1.2, 1.55, 1.65, 1.5, 1.25, 1.4, 1.1].forEach((th, idx) => {
        addTrophyCup(28.55 + idx * 0.61, 1.1, -14.94, th, idx % 2 === 1);
    });

    // Gantungan Foto PASSUS di dinding kiri & kanan Ruang PASSUS
    const passusPhotoMeshes = [];
    const texLoader = new THREE.TextureLoader();
    const frameWoodMat = new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.65 });
    const wireMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.5 });
    const frameSlots = [
        { x: 27.26, z: -13.6, rotY: Math.PI / 2 },
        { x: 27.26, z: -11.8, rotY: Math.PI / 2 },
        { x: 27.26, z: -10.0, rotY: Math.PI / 2 },
        { x: 34.74, z: -13.6, rotY: -Math.PI / 2 },
        { x: 34.74, z: -11.8, rotY: -Math.PI / 2 },
        { x: 34.74, z: -10.0, rotY: -Math.PI / 2 },
    ];
    frameSlots.forEach((slot, idx) => {
        const photoItem = passusPhotos[idx] || null;
        const g = new THREE.Group();
        g.position.set(slot.x, 1.62, slot.z);
        g.rotation.y = slot.rotY;

        const wire = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.03), wireMat);
        wire.position.set(0, 0.62, 0);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.96, 0.06), frameWoodMat);

        let artMat;
        if (photoItem?.image_url) {
            const imgTex = texLoader.load(photoItem.image_url);
            artMat = new THREE.MeshStandardMaterial({ map: imgTex, roughness: 0.5 });
        } else {
            artMat = new THREE.MeshStandardMaterial({
                map: makeSignTexture(photoItem?.title || `GALERI PASSUS #${idx + 1}`, '#F8FAFC', '#021A54'),
                roughness: 0.6,
            });
        }
        const art = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.78), artMat);
        art.position.z = 0.036;
        art.userData = { passusPhotoIndex: idx };

        g.add(wire, frame, art);
        scene.add(g);
        passusPhotoMeshes.push(art);
    });

    addRoom({ slug: 'kelas-8k', name: 'Kelas 8-K', x: 40, z: -12, w: 10, d: 7, door: 'south', type: 'kelas', floorColor: '#ECFDF5' });

    // Lapangan Basket SATRIA + Ring + Tiang Bendera
    const court = new THREE.Mesh(
        new THREE.PlaneGeometry(26, 13),
        new THREE.MeshStandardMaterial({ map: createCourtTexture(), roughness: 0.78 })
    );
    court.rotation.x = -Math.PI / 2;
    court.position.set(-34, 0.02, 7);
    scene.add(court);
    const courtBorder = new THREE.Mesh(
        new THREE.PlaneGeometry(28, 15),
        new THREE.MeshStandardMaterial({ color: '#4ADE80', roughness: 0.9 })
    );
    courtBorder.rotation.x = -Math.PI / 2;
    courtBorder.position.set(-34, 0.01, 7);
    scene.add(courtBorder);

    const basketMeshes = [];
    [-46.2, -21.8].forEach((hx) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.2, 8), new THREE.MeshStandardMaterial({ color: '#334155' }));
        pole.position.set(hx, 1.6, 7);
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 1.6), new THREE.MeshStandardMaterial({ color: '#FFFFFF' }));
        board.position.set(hx + (hx < -34 ? 0.35 : -0.35), 3.0, 7);
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 8, 16), new THREE.MeshStandardMaterial({ color: '#EA580C' }));
        hoop.rotation.x = Math.PI / 2;
        hoop.position.set(hx + (hx < -34 ? 0.65 : -0.65), 2.75, 7);
        scene.add(pole, board, hoop);
        basketMeshes.push(board, hoop);
    });

    const basketballMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 16, 12),
        new THREE.MeshStandardMaterial({ color: '#EA580C', roughness: 0.45 })
    );
    basketballMesh.position.set(-34, 0.24, 7);
    basketballMesh.castShadow = true;
    scene.add(basketballMesh);
    basketMeshes.push(basketballMesh);

    // 4 Sepeda di tepi Lapangan Basket SATRIA
    const bikeMatDark = new THREE.MeshStandardMaterial({ color: '#18181B', roughness: 0.7 });
    const bikeMatMetal = new THREE.MeshStandardMaterial({ color: '#CBD5E1', metalness: 0.5, roughness: 0.3 });
    function createBicycleMesh(frameColor) {
        const g = new THREE.Group();
        const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.4 });
        const wheelGeo = new THREE.TorusGeometry(0.32, 0.05, 8, 18);
        const wFront = new THREE.Mesh(wheelGeo, bikeMatDark);
        wFront.rotation.y = Math.PI / 2;
        wFront.position.set(0, 0.32, 0.55);
        const wRear = wFront.clone();
        wRear.position.z = -0.55;

        const barMain = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.05), frameMat);
        barMain.position.set(0, 0.66, 0);
        const seatPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.55, 8), bikeMatMetal);
        seatPost.position.set(0, 0.62, -0.25);
        const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.3), bikeMatDark);
        saddle.position.set(0, 0.9, -0.27);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 8), bikeMatMetal);
        stem.position.set(0, 0.72, 0.45);
        const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.06), bikeMatDark);
        handleBar.position.set(0, 1.04, 0.45);

        g.add(wFront, wRear, barMain, seatPost, saddle, stem, handleBar);
        return g;
    }

    const bikes = [];
    const bikeMeshes = [];
    [
        { x: -38.5, z: 13.8, color: '#DC2626' },
        { x: -35.5, z: 13.8, color: '#2563EB' },
        { x: -32.5, z: 13.8, color: '#16A34A' },
        { x: -29.5, z: 13.8, color: '#F59E0B' },
    ].forEach((spec, idx) => {
        const mesh = createBicycleMesh(spec.color);
        mesh.position.set(spec.x, 0, spec.z);
        mesh.rotation.y = Math.PI;
        const bikeId = idx + 1;
        mesh.userData = { bikeId };
        scene.add(mesh);
        bikeMeshes.push(mesh);
        bikes.push({ id: bikeId, mesh, x: spec.x, z: spec.z, rotY: Math.PI });
    });

    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 6.2, 8), new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.5 }));
    flagPole.position.set(-14, 3.1, 7);
    const flagRed = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 0.04), new THREE.MeshStandardMaterial({ color: '#DC2626' }));
    flagRed.position.set(-13.2, 5.85, 7);
    const flagWhite = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 0.04), new THREE.MeshStandardMaterial({ color: '#FFFFFF' }));
    flagWhite.position.set(-13.2, 5.4, 7);
    scene.add(flagPole, flagRed, flagWhite);

    const courtLabelEl = document.createElement('div');
    courtLabelEl.className = 'room-tag';
    courtLabelEl.textContent = 'Lapangan SATRIA';
    labelsLayer.appendChild(courtLabelEl);
    buildings.push({ slug: 'lapangan', name: 'Lapangan SATRIA', x: -34, z: 7, w: 28, d: 15, type: 'court', floorColor: '#0284C7', spawnX: -34, spawnZ: 7, labelEl: courtLabelEl, rotY: 0 });

    // Raised Panggung + Tangga + Penutup
    const panggungDeck = new THREE.Mesh(
        new THREE.BoxGeometry(6, 0.95, 9),
        new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.7 })
    );
    panggungDeck.position.set(5, 0.475, 3);
    const panggungFloor = new THREE.Mesh(
        new THREE.BoxGeometry(5.7, 0.08, 8.7),
        new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.6 })
    );
    panggungFloor.position.set(5, 0.96, 3);

    for (let st = 0; st < 3; st++) {
        const step = new THREE.Mesh(
            new THREE.BoxGeometry(0.45, 0.32 * (st + 1), 3.4),
            new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.8 })
        );
        step.position.set(1.3 + st * 0.45, 0.16 * (st + 1), 3);
        scene.add(step);
    }

    const stagePillarMat = new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.3, roughness: 0.5 });
    [[2.3, -1.2], [7.7, -1.2], [2.3, 7.2], [7.7, 7.2]].forEach(([px, pz]) => {
        const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.2, 8), stagePillarMat);
        pil.position.set(px, 2.55, pz);
        scene.add(pil);
    });
    const stageRoof = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.25, 9.8), roofTrimMat);
    stageRoof.position.set(5, 4.2, 3);
    const stageRoofPeak = new THREE.Mesh(new THREE.ConeGeometry(4.6, 1.1, 4), roofTrimMat);
    stageRoofPeak.position.set(5, 4.85, 3);
    stageRoofPeak.rotation.y = Math.PI / 4;
    const stageBackdrop = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 2.4, 8.4),
        new THREE.MeshStandardMaterial({ color: '#1E3A8A', roughness: 0.6 })
    );
    stageBackdrop.position.set(7.8, 2.15, 3);
    scene.add(panggungDeck, panggungFloor, stageRoof, stageRoofPeak, stageBackdrop);

    const pLbl = document.createElement('div');
    pLbl.className = 'room-tag';
    pLbl.textContent = 'Panggung';
    labelsLayer.appendChild(pLbl);
    buildings.push({ slug: 'panggung', name: 'Panggung', x: 5, z: 3, w: 6, d: 9, type: 'stage', floorColor: '#CBD5E1', spawnX: 5, spawnZ: 3, labelEl: pLbl, rotY: 0 });

    addRoom({ slug: 'ruang-tu', name: 'Ruang TU', x: 18, z: -2, w: 7, d: 8, door: 'west', type: 'facility', floorColor: '#FEF3C7' });
    addRoom({ slug: 'pos-satpam', name: 'Pos Satpam', x: -3, z: 11.5, w: 4, d: 4, door: 'north', type: 'facility', floorColor: '#F1F5F9' });
    addRoom({ slug: 'ruang-pramuka', name: 'Ruang Pramuka', x: 10, z: 10, w: 8, d: 4.5, door: 'north', type: 'facility', floorColor: '#FEF3C7' });
    addRoom({ slug: 'lab-biologi', name: 'Lab. IPA Biologi', x: 35, z: -1, w: 12, d: 7, door: 'west', type: 'lab', floorColor: '#FEF3C7' });
    addRoom({ slug: 'kantin-timur', name: 'Kantin & R. Dinas', x: 49, z: 0, w: 9, d: 9, door: 'west', type: 'facility', floorColor: '#FFEDD5' });
    addRoom({ slug: 'ruang-koperasi', name: 'Koperasi', x: 31, z: 10, w: 6, d: 5, door: 'north', type: 'facility', floorColor: '#F1F5F9' });
    addRoom({ slug: 'ruang-uks', name: 'Ruang UKS', x: 38, z: 10, w: 8, d: 5, door: 'north', type: 'facility', floorColor: '#FEE2E2' });
    addRoom({ slug: 'ruang-konseling', name: 'Ruang Konseling', x: 46, z: 10, w: 8, d: 5, door: 'north', type: 'facility', floorColor: '#F3E8FF' });

    // KOMPLEKS BAWAH (BLOK 7)
    addRoom({ slug: 'kelas-7b', name: 'Kelas 7-B', x: -37, z: 28, w: 10, d: 7, door: 'south', type: 'kelas', floorColor: '#FFF1F2' });
    addRoom({ slug: 'kelas-7c', name: 'Kelas 7-C', x: -27, z: 28, w: 10, d: 7, door: 'south', type: 'kelas', floorColor: '#FFF1F2' });
    addRoom({ slug: 'kelas-7d', name: 'Kelas 7-D', x: -13, z: 28, w: 9, d: 7, door: 'south', type: 'kelas', floorColor: '#FFF1F2' });
    addRoom({ slug: 'kelas-7e', name: 'Kelas 7-E', x: -4, z: 28, w: 9, d: 7, door: 'south', type: 'kelas', floorColor: '#FFF1F2' });
    addRoom({ slug: 'kelas-7f', name: 'Kelas 7-F', x: 5, z: 28, w: 9, d: 7, door: 'south', type: 'kelas', floorColor: '#FFF1F2' });
    addRoom({ slug: 'kelas-7g', name: 'Kelas 7-G', x: 14, z: 28, w: 9, d: 7, door: 'south', type: 'kelas', floorColor: '#FFF1F2' });

    addRoom({ slug: 'mushola', name: 'Mushola', x: -41, z: 43, w: 7, d: 6, door: 'east', type: 'facility', floorColor: '#DCFCE7' });
    addRoom({ slug: 'kelas-7a', name: 'Kelas 7-A', x: -32, z: 39, w: 8, d: 8, door: 'east', type: 'kelas', floorColor: '#FFF1F2' });
    addRoom({ slug: 'ruang-kesenian', name: 'Ruang Kesenian', x: -32, z: 47, w: 8, d: 7, door: 'east', type: 'facility', floorColor: '#FCE7F3' });
    addGarden(-21, 43, 6, 8);
    addGarden(-6, 43, 12, 8);
    addGarden(12, 43, 12, 8);

    addRoom({ slug: 'wc-7-kiri', name: 'WC 3x10m', x: -46, z: 58, w: 4, d: 10, door: 'east', type: 'wc', floorColor: '#E2E8F0' });
    addRoom({ slug: 'kelas-7k', name: 'Kelas 7-K', x: -37, z: 57, w: 10, d: 7, door: 'north', type: 'kelas', floorColor: '#FFF1F2' });
    addRoom({ slug: 'kelas-7j', name: 'Kelas 7-J', x: -27, z: 57, w: 10, d: 7, door: 'north', type: 'kelas', floorColor: '#FFF1F2' });
    addRoom({ slug: 'lab-fisika', name: 'Lab. IPA Fisika', x: -13, z: 57, w: 12, d: 7, door: 'north', type: 'lab', floorColor: '#FEF3C7' });
    addRoom({ slug: 'kelas-7i', name: 'Kelas 7-I', x: 2, z: 57, w: 10, d: 7, door: 'north', type: 'kelas', floorColor: '#FFF1F2' });
    addRoom({ slug: 'kelas-7h', name: 'Kelas 7-H', x: 12, z: 57, w: 10, d: 7, door: 'north', type: 'kelas', floorColor: '#FFF1F2' });
    addRoom({ slug: 'ruang-guru-7a', name: 'Ruang Guru (7)', x: 27, z: 45, w: 8, d: 9, door: 'west', type: 'facility', floorColor: '#FFE4E6' });
    addRoom({ slug: 'ruang-guru-7b', name: 'Ruang Guru (7)', x: 27, z: 55, w: 8, d: 9, door: 'west', type: 'facility', floorColor: '#FFE4E6' });
    addRoom({ slug: 'kantin-7-1', name: 'Kantin 7', x: -10, z: 66, w: 12, d: 4, door: 'north', type: 'facility', floorColor: '#FFEDD5' });
    addRoom({ slug: 'kantin-7-2', name: 'Kantin 7', x: 4, z: 66, w: 12, d: 4, door: 'north', type: 'facility', floorColor: '#FFEDD5' });

    // Special Room Interiors + Gazebo
    const domeMat = new THREE.MeshStandardMaterial({ color: '#15803D', roughness: 0.45, metalness: 0.2 });
    const shafMat = new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.9 });
    const mesjidDome = new THREE.Mesh(new THREE.SphereGeometry(2.1, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    mesjidDome.position.set(36, 2.7, -27);
    const mesjidShaf = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 4.8), shafMat);
    mesjidShaf.rotation.x = -Math.PI / 2;
    mesjidShaf.rotation.z = -0.52;
    mesjidShaf.position.set(36, 0.03, -27);
    const musholaDome = new THREE.Mesh(new THREE.SphereGeometry(1.4, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    musholaDome.position.set(-41, 2.7, 43);
    const musholaShaf = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 4.2), shafMat);
    musholaShaf.rotation.x = -Math.PI / 2;
    musholaShaf.position.set(-41, 0.03, 43);
    scene.add(mesjidDome, mesjidShaf, musholaDome, musholaShaf);

    const shelfMat = new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.7 });
    [-36, -32, -28].forEach((bx) => {
        const bookShelf = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.8, 4.2), shelfMat);
        bookShelf.position.set(bx, 0.9, -21.5);
        scene.add(bookShelf);
    });

    const labBenchMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5 });
    [[13, -40, 10], [35, -1, 7], [-13, 57, 7]].forEach(([lx, lz, lw]) => {
        [-1.3, 1.3].forEach((dz) => {
            const bench = new THREE.Mesh(new THREE.BoxGeometry(lw, 0.78, 0.9), labBenchMat);
            bench.position.set(lx, 0.39, lz + dz);
            scene.add(bench);
        });
    });

    [36.5, 39.5].forEach((ux) => {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 2.2), new THREE.MeshStandardMaterial({ color: '#FFFFFF' }));
        bed.position.set(ux, 0.25, 9.6);
        const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 1.4), new THREE.MeshStandardMaterial({ color: '#EF4444' }));
        blanket.position.set(ux, 0.54, 10.0);
        scene.add(bed, blanket);
    });
    const bkTable = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.68, 16), shelfMat);
    bkTable.position.set(46, 0.34, 10);
    scene.add(bkTable);

    // Kotak Curhat 3D di Ruang Konseling (BK)
    const curhatPost = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.9, 0.14),
        new THREE.MeshStandardMaterial({ color: '#334155' })
    );
    curhatPost.position.set(48.3, 0.45, 10.7);
    const curhatBoxMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.52, 0.45),
        new THREE.MeshStandardMaterial({ color: '#7C3AED', roughness: 0.4 })
    );
    curhatBoxMesh.position.set(48.3, 1.12, 10.7);
    const curhatSlot = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.06, 0.47),
        new THREE.MeshStandardMaterial({ color: '#FDE68A' })
    );
    curhatSlot.position.set(48.3, 1.24, 10.7);
    scene.add(curhatPost, curhatBoxMesh, curhatSlot);

    // Gazebo Taman (10 Kursi)
    const gzDeck = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.3, 0.18, 8), new THREE.MeshStandardMaterial({ color: '#D97706' }));
    gzDeck.position.set(15, 0.09, -20);
    const gzRoof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 1.5, 8), roofTrimMat);
    gzRoof.position.set(15, 3.6, -20);
    scene.add(gzDeck, gzRoof);
    for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const sx = 15 + Math.cos(ang) * 2.6;
        const sz = -20 + Math.sin(ang) * 2.6;
        classroomChairsToInstance.push({ x: sx, z: sz });
        seats.push({ id: nextSeatId++, room: 'gazebo-taman', x: sx, z: sz, rotY: Math.atan2(15 - sx, -20 - sz) });
    }
    const gzLbl = document.createElement('div');
    gzLbl.className = 'room-tag';
    gzLbl.textContent = 'Gazebo Taman';
    labelsLayer.appendChild(gzLbl);
    buildings.push({ slug: 'gazebo-taman', name: 'Gazebo Taman', x: 15, z: -20, w: 8.6, d: 8.6, type: 'gazebo', floorColor: '#FDE68A', spawnX: 15, spawnZ: -15.2, labelEl: gzLbl, rotY: 0 });

    // Pohon Harapan 3D di sebelah Gazebo Taman
    const wishingTreeGroup = new THREE.Group();
    wishingTreeGroup.position.set(9.6, 0, -20);
    const wTrunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.42, 2.2, 8),
        new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.85 })
    );
    wTrunk.position.y = 1.1;
    const wCanopy1 = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.75, 0),
        new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.8 })
    );
    wCanopy1.position.y = 2.9;
    const wCanopy2 = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.25, 0),
        new THREE.MeshStandardMaterial({ color: '#22C55E', roughness: 0.8 })
    );
    wCanopy2.position.set(0.4, 3.7, -0.2);
    wishingTreeGroup.add(wTrunk, wCanopy1, wCanopy2);

    const wishingRibbons = [];
    const ribbonColors = ['#F59E0B', '#EC4899', '#3B82F6', '#F43F5E', '#A855F7', '#FACC15'];
    for (let r = 0; r < 8; r++) {
        const ang = (r / 8) * Math.PI * 2;
        const rib = new THREE.Mesh(
            new THREE.BoxGeometry(0.1, 0.42, 0.04),
            new THREE.MeshStandardMaterial({ color: ribbonColors[r % ribbonColors.length], emissive: ribbonColors[r % ribbonColors.length], emissiveIntensity: 0.2 })
        );
        rib.position.set(Math.cos(ang) * 1.4, 2.25 + (r % 2) * 0.25, Math.sin(ang) * 1.4);
        wishingTreeGroup.add(rib);
        wishingRibbons.push(rib);
    }
    scene.add(wishingTreeGroup);

    // Api Unggun Pramuka 3D di tengah Lapangan SATRIA
    const campfireGroup = new THREE.Group();
    campfireGroup.position.set(-34, 0, 7);
    campfireGroup.visible = false;
    const logMat = new THREE.MeshStandardMaterial({ color: '#572808', roughness: 0.9 });
    for (let l = 0; l < 4; l++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.5, 7), logMat);
        log.position.y = 0.14;
        log.rotation.z = Math.PI / 2 - 0.18;
        log.rotation.y = (l / 4) * Math.PI;
        campfireGroup.add(log);
    }
    const flameOuter = new THREE.Mesh(
        new THREE.ConeGeometry(0.52, 1.45, 7),
        new THREE.MeshStandardMaterial({ color: '#F97316', emissive: '#EA580C', emissiveIntensity: 0.9, transparent: true, opacity: 0.88 })
    );
    flameOuter.position.y = 0.78;
    const flameInner = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.95, 7),
        new THREE.MeshStandardMaterial({ color: '#FACC15', emissive: '#FDE047', emissiveIntensity: 1.0 })
    );
    flameInner.position.y = 0.62;
    const campfireLight = new THREE.PointLight('#FB923C', 2.6, 26);
    campfireLight.position.set(0, 1.6, 0);
    campfireGroup.add(flameOuter, flameInner, campfireLight);
    scene.add(campfireGroup);

    // Instanced Trees
    const treeCoords = [
        [-28, -40], [-20, -40], [-9, -40], [-3, -40],
        [8, -20], [22, -20],
        [-49, -19], [-49, 12], [-18, 12], [2, 12],
        [24, 10], [54, -22], [54, 10],
        [-21, 41], [-21, 45], [-9, 43], [-3, 43], [9, 43], [15, 43],
        [-46, 36], [34, 34], [34, 62],
    ];
    const trunkInst = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.22, 0.34, 1.8, 7),
        new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.85 }),
        treeCoords.length
    );
    const canopyInst = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(1.45, 0),
        new THREE.MeshStandardMaterial({ color: '#15803D', roughness: 0.85 }),
        treeCoords.length
    );
    const treeDummy = new THREE.Object3D();
    treeCoords.forEach(([tx, tz], idx) => {
        treeDummy.position.set(tx, 0.9, tz);
        treeDummy.scale.set(1, 1, 1);
        treeDummy.updateMatrix();
        trunkInst.setMatrixAt(idx, treeDummy.matrix);

        const s = 0.9 + (idx % 3) * 0.16;
        treeDummy.position.set(tx, 2.55, tz);
        treeDummy.scale.set(s, s * 0.9, s);
        treeDummy.updateMatrix();
        canopyInst.setMatrixAt(idx, treeDummy.matrix);
    });
    scene.add(trunkInst, canopyInst);

    // Instanced Desks & Chairs
    const deskInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.75, 0.55, 0.42),
        new THREE.MeshStandardMaterial({ color: '#CBD5E1' }),
        classroomDesksToInstance.length
    );
    const dummy = new THREE.Object3D();
    classroomDesksToInstance.forEach((d, idx) => {
        dummy.position.set(d.x, (d.y || 0) + 0.275, d.z);
        dummy.updateMatrix();
        deskInst.setMatrixAt(idx, dummy.matrix);
    });
    scene.add(deskInst);

    const chairInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.48, 0.34, 0.48),
        new THREE.MeshStandardMaterial({ color: '#F9A8D4' }),
        classroomChairsToInstance.length
    );
    classroomChairsToInstance.forEach((c, idx) => {
        dummy.position.set(c.x, (c.y || 0) + 0.17, c.z);
        dummy.updateMatrix();
        chairInst.setMatrixAt(idx, dummy.matrix);
    });
    scene.add(chairInst);

    function getFloorHeightAt(x, z, curY = 0) {
        if (x >= 2 && x <= 8 && z >= -1.5 && z <= 7.5) {
            return 0.98;
        }
        if (x >= -45.6 && x <= -43.4 && z >= -44.4 && z <= -40.0) {
            const t = Math.max(0, Math.min(1, (-40.2 - z) / 4.0));
            return t * 2.65;
        }
        if (curY >= 1.8 && x >= -45.6 && x <= -34.3 && z >= -54.2 && z <= -44.0) {
            return 2.65;
        }
        return 0;
    }

    function getBuildingAt(x, z, curY = 0) {
        const matches = buildings.filter(
            (b) => x >= b.x - b.w / 2 && x <= b.x + b.w / 2 && z >= b.z - b.d / 2 && z <= b.z + b.d / 2
        );
        if (matches.length === 0) return null;
        if (curY >= 1.8) {
            return matches.find((b) => (b.floorY || 0) >= 1.8) || matches[0];
        }
        return matches.find((b) => (b.floorY || 0) < 1.8) || matches[0];
    }

    function getRoomSlugAt(x, z, curY = 0) {
        return getBuildingAt(x, z, curY)?.slug || 'yard';
    }

    function isTeacherControlledRoom(b) {
        return Boolean(b && (b.type === 'kelas' || b.type === 'media' || b.type === 'lab'));
    }

    function isFpsRoom(b) {
        return Boolean(b && (b.type === 'kelas' || b.type === 'media' || b.type === 'lab' || b.type === 'passus'));
    }

    function collides(nx, nz, roomsObj = {}, curY = 0) {
        const pad = 0.4;
        if (nx < -56 || nx > 56 || nz < -62 || nz > 70) return true;

        if (curY >= 1.8) {
            if (upperWallColliders.some((w) => nx + pad > w.minX && nx - pad < w.maxX && nz + pad > w.minZ && nz - pad < w.maxZ)) {
                return true;
            }
            for (const [slug, d] of Object.entries(doors)) {
                if ((d.floorY || 0) >= 1.8 && roomsObj?.[slug]?.door_locked) {
                    if (nx + pad > d.minX && nx - pad < d.maxX && nz + pad > d.minZ && nz - pad < d.maxZ) {
                        return true;
                    }
                }
            }
            const onStairExit = nx >= -45.6 && nx <= -43.4 && nz >= -44.6;
            if (!onStairExit && (nx < -45.3 || nx > -34.6 || nz < -53.8 || nz > -44.3)) {
                return true;
            }
            return false;
        }

        if (wallColliders.some((w) => nx + pad > w.minX && nx - pad < w.maxX && nz + pad > w.minZ && nz - pad < w.maxZ)) {
            return true;
        }
        for (const [slug, d] of Object.entries(doors)) {
            if ((d.floorY || 0) < 1.8 && roomsObj?.[slug]?.door_locked) {
                if (nx + pad > d.minX && nx - pad < d.maxX && nz + pad > d.minZ && nz - pad < d.maxZ) {
                    return true;
                }
            }
        }
        return false;
    }

    function updateRoofs(activeSlug, inFps) {
        buildings.forEach((b) => {
            if (b.roofGroup) {
                b.roofGroup.visible = inFps || b.slug !== activeSlug;
            }
        });
    }

    function updateDoors(roomsObj = {}) {
        for (const [slug, d] of Object.entries(doors)) {
            d.mesh.visible = Boolean(roomsObj?.[slug]?.door_locked);
        }
    }

    function drawMinimap(mCtx, localX, localZ, participants, myUserId) {
        mCtx.clearRect(0, 0, 170, 220);
        const toMX = (x) => ((x + 58) / 116) * 170;
        const toMZ = (z) => ((z + 64) / 138) * 220;

        buildings.forEach((b) => {
            mCtx.fillStyle = b.floorColor;
            mCtx.strokeStyle = '#94A3B8';
            mCtx.lineWidth = 0.7;
            mCtx.fillRect(toMX(b.x - b.w / 2), toMZ(b.z - b.d / 2), (b.w / 116) * 170, (b.d / 138) * 220);
            mCtx.strokeRect(toMX(b.x - b.w / 2), toMZ(b.z - b.d / 2), (b.w / 116) * 170, (b.d / 138) * 220);
        });

        participants.forEach((p) => {
            if (p.user_id === myUserId) return;
            mCtx.fillStyle = p.role === 'guru' ? '#021A54' : '#3B82F6';
            mCtx.beginPath();
            mCtx.arc(toMX(p.x), toMZ(p.z), 2.4, 0, Math.PI * 2);
            mCtx.fill();
        });

        mCtx.fillStyle = '#EF4444';
        mCtx.beginPath();
        mCtx.arc(toMX(localX), toMZ(localZ), 3.6, 0, Math.PI * 2);
        mCtx.fill();
    }

    // 3D Lencana SATRIA Pickups
    const badgeMeshes = [];
    badges.forEach((b) => {
        const group = new THREE.Group();
        group.position.set(Number(b.x) || 0, 0, Number(b.z) || 0);
        group.userData = { badgeId: b.id };

        const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.55, 0.05, 8, 24),
            new THREE.MeshStandardMaterial({ color: '#F59E0B', emissive: '#D97706', emissiveIntensity: 0.35 })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.06;

        const gem = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.42, 0),
            new THREE.MeshStandardMaterial({
                color: '#FACC15',
                emissive: '#F59E0B',
                emissiveIntensity: 0.45,
                metalness: 0.3,
                roughness: 0.25,
            })
        );
        gem.position.y = 1.35;
        gem.castShadow = true;

        group.add(ring, gem);
        group.userData.gem = gem;
        group.userData.ring = ring;
        scene.add(group);
        badgeMeshes.push(group);
    });

    function updateBadgeMeshes(claimedIds = []) {
        const claimedSet = new Set(claimedIds);
        badgeMeshes.forEach((group) => {
            const isClaimed = claimedSet.has(group.userData.badgeId);
            const gem = group.userData.gem;
            const ring = group.userData.ring;
            if (gem?.material) {
                gem.material.color.set(isClaimed ? '#34D399' : '#FACC15');
                gem.material.emissive.set(isClaimed ? '#059669' : '#F59E0B');
            }
            if (ring?.material) {
                ring.material.color.set(isClaimed ? '#10B981' : '#F59E0B');
                ring.material.emissive.set(isClaimed ? '#059669' : '#D97706');
            }
        });
    }

    let activeBallThrow = null;
    function throwBasketball3D(fromX, fromZ, pts) {
        const hoopX = fromX < -34 ? -45.55 : -22.45;
        activeBallThrow = {
            startAt: performance.now(),
            duration: 680,
            fromX,
            fromZ,
            hoopX,
            hoopZ: 7,
            pts,
            missSide: fromZ >= 7 ? -1.4 : 1.4,
        };
    }

    function animateCampusProps(nowMs) {
        const t = nowMs * 0.0025;
        badgeMeshes.forEach((group, idx) => {
            const gem = group.userData.gem;
            if (gem) {
                gem.rotation.y = t + idx * 0.8;
                gem.position.y = 1.35 + Math.sin(t * 1.4 + idx) * 0.14;
            }
        });

        wishingRibbons.forEach((rib, idx) => {
            rib.rotation.z = Math.sin(t * 1.3 + idx) * 0.18;
        });

        if (starField.visible) {
            starField.rotation.y = nowMs * 0.000015;
        }

        if (campfireGroup.visible) {
            const flicker = 0.9 + Math.sin(nowMs * 0.015) * 0.14 + Math.cos(nowMs * 0.023) * 0.08;
            flameOuter.scale.set(1, flicker, 1);
            flameInner.scale.set(1, 0.85 + Math.cos(nowMs * 0.019) * 0.2, 1);
            campfireLight.intensity = 2.2 + Math.sin(nowMs * 0.018) * 0.6;
        }

        if (activeBallThrow) {
            const elapsed = nowMs - activeBallThrow.startAt;
            const p = Math.min(1, elapsed / activeBallThrow.duration);
            const { fromX, fromZ, hoopX, hoopZ, pts, missSide } = activeBallThrow;

            if (pts > 0) {
                if (p < 0.7) {
                    const u = p / 0.7;
                    const bx = fromX + (hoopX - fromX) * u;
                    const bz = fromZ + (hoopZ - fromZ) * u;
                    const by = 1.35 + (2.78 - 1.35) * u + Math.sin(u * Math.PI) * 2.6;
                    basketballMesh.position.set(bx, by, bz);
                } else {
                    const u = (p - 0.7) / 0.3;
                    const bounce = Math.abs(Math.sin(u * Math.PI)) * 0.35 * (1 - u);
                    basketballMesh.position.set(hoopX, Math.max(0.24, 2.78 - 2.54 * u + bounce), hoopZ);
                }
            } else {
                const targetX = hoopX + (hoopX < -34 ? 0.9 : -0.9);
                const targetZ = hoopZ + missSide;
                if (p < 0.65) {
                    const u = p / 0.65;
                    basketballMesh.position.set(
                        fromX + (targetX - fromX) * u,
                        1.35 + (2.4 - 1.35) * u + Math.sin(u * Math.PI) * 2.2,
                        fromZ + (targetZ - fromZ) * u
                    );
                } else {
                    const u = (p - 0.65) / 0.35;
                    basketballMesh.position.set(
                        targetX + (hoopX < -34 ? 1.2 : -1.2) * u,
                        Math.max(0.24, 2.4 - 2.16 * u * u),
                        targetZ + missSide * 0.7 * u
                    );
                }
            }

            basketballMesh.rotation.x += 0.25;
            basketballMesh.rotation.z += 0.15;

            if (elapsed > activeBallThrow.duration + 1200) {
                activeBallThrow = null;
                basketballMesh.position.set(-34, 0.24, 7);
            }
        }
    }

    return {
        buildings,
        seats,
        chairInst,
        madingMesh,
        trophyMesh: trophyShelf,
        passusPhotoMeshes,
        curhatBoxMesh,
        wishingTreeMesh: wishingTreeGroup,
        campfireGroup,
        whiteboardMeshes,
        teacherChairMeshes,
        basketMeshes,
        bikes,
        bikeMeshes,
        badgeMeshes,
        throwBasketball3D,
        updateBadgeMeshes,
        animateCampusProps,
        groundMeshes: [upperGround, lowerGround, gatePath],
        getBuildingAt,
        getFloorHeightAt,
        getRoomSlugAt,
        isTeacherControlledRoom,
        isFpsRoom,
        collides,
        updateDoors,
        updateRoofs,
        setNightMode,
        drawMinimap,
    };
}
