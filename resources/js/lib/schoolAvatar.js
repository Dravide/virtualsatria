import * as THREE from 'three';

// Shared geometries for high mobile FPS (created once, reused across all 60+ avatars)
const SHARED_GEO = {
    ring: new THREE.RingGeometry(0.62, 0.78, 28),
    shoe: new THREE.BoxGeometry(0.22, 0.12, 0.34),
    sole: new THREE.BoxGeometry(0.23, 0.04, 0.35),
    leg: new THREE.BoxGeometry(0.21, 0.34, 0.22),
    hips: new THREE.BoxGeometry(0.54, 0.24, 0.34),
    skirt: new THREE.BoxGeometry(0.62, 0.34, 0.42),
    belt: new THREE.BoxGeometry(0.56, 0.06, 0.36),
    torso: new THREE.BoxGeometry(0.54, 0.54, 0.34),
    collar: new THREE.BoxGeometry(0.32, 0.07, 0.36),
    tie: new THREE.BoxGeometry(0.1, 0.34, 0.04),
    badge: new THREE.BoxGeometry(0.09, 0.09, 0.03),
    sleeve: new THREE.BoxGeometry(0.18, 0.22, 0.2),
    forearm: new THREE.BoxGeometry(0.15, 0.28, 0.16),
    head: new THREE.BoxGeometry(0.52, 0.48, 0.48),
    hairTop: new THREE.BoxGeometry(0.56, 0.16, 0.52),
    hairBack: new THREE.BoxGeometry(0.56, 0.34, 0.14),
    hairLongBack: new THREE.BoxGeometry(0.58, 0.58, 0.16),
    hairSide: new THREE.BoxGeometry(0.08, 0.42, 0.24),
    hairBangs: new THREE.BoxGeometry(0.54, 0.11, 0.08),
    eyeWhite: new THREE.BoxGeometry(0.1, 0.1, 0.03),
    eyePupil: new THREE.BoxGeometry(0.06, 0.07, 0.04),
    backpack: new THREE.BoxGeometry(0.42, 0.42, 0.2),
    backpackPocket: new THREE.BoxGeometry(0.32, 0.2, 0.08),
    glassesBar: new THREE.BoxGeometry(0.38, 0.03, 0.04),
    glassesLens: new THREE.BoxGeometry(0.13, 0.1, 0.04),
    hijabWrap: new THREE.BoxGeometry(0.62, 0.56, 0.56),
    hijabDrape: new THREE.BoxGeometry(0.62, 0.22, 0.44),
    capCrown: new THREE.BoxGeometry(0.56, 0.16, 0.52),
    capVisor: new THREE.BoxGeometry(0.5, 0.05, 0.24),
    peci: new THREE.BoxGeometry(0.52, 0.18, 0.48),
};

const SHARED_MAT = {
    skin: new THREE.MeshStandardMaterial({ color: '#F6C7A1', roughness: 0.65 }),
    hairDark: new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.8 }),
    smpWhite: new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.55 }),
    smpNavy: new THREE.MeshStandardMaterial({ color: '#1E3A8A', roughness: 0.65 }),
    beltDark: new THREE.MeshStandardMaterial({ color: '#18181B', roughness: 0.5 }),
    osisGold: new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.4 }),
    shoeBlack: new THREE.MeshStandardMaterial({ color: '#18181B', roughness: 0.6 }),
    soleWhite: new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.5 }),
    eyeWhite: new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.3 }),
    eyePupil: new THREE.MeshStandardMaterial({ color: '#09090B', roughness: 0.2 }),
    guruBatik: new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.6 }),
    guruAccent: new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.5 }),
    guruSlacks: new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.7 }),
    glasses: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.3 }),
};

/**
 * Creates a stylized 3D Indonesian SMP Student (Putih-Biru uniform + backpack)
 * or Teacher (Batik/Khaki + slacks + glasses) with articulated limbs.
 */
export function createSchoolAvatar({ role = 'siswa', gender = 'L', accentColor = '#FF85BB', accessory = 'none' }) {
    const isTeacher = role === 'guru' || role === 'admin';
    const isFemale = gender === 'P';
    const root = new THREE.Group();
    root.scale.setScalar(isTeacher ? 0.72 : 0.66);

    // Speaking indicator ring (depthWrite: false prevents Z-fighting/flicker when 2 users meet)
    const ringMat = new THREE.MeshBasicMaterial({
        color: '#12B76A',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
    });
    const ring = new THREE.Mesh(SHARED_GEO.ring, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.045;
    ring.renderOrder = 2;
    ring.visible = false;
    root.add(ring);

    const bodyRoot = new THREE.Group();
    root.add(bodyRoot);

    // Legs (pivoted at hip y = 0.46)
    function makeLeg(xOffset) {
        const legPivot = new THREE.Group();
        legPivot.position.set(xOffset, 0.46, 0);

        const legMat = isTeacher ? SHARED_MAT.guruSlacks : SHARED_MAT.skin;
        const legMesh = new THREE.Mesh(SHARED_GEO.leg, legMat);
        legMesh.position.y = -0.17;
        legMesh.castShadow = true;

        const shoe = new THREE.Mesh(SHARED_GEO.shoe, SHARED_MAT.shoeBlack);
        shoe.position.set(0, -0.37, 0.05);
        shoe.castShadow = true;

        const sole = new THREE.Mesh(SHARED_GEO.sole, isTeacher ? SHARED_MAT.shoeBlack : SHARED_MAT.soleWhite);
        sole.position.set(0, -0.44, 0.05);

        legPivot.add(legMesh, shoe, sole);
        return legPivot;
    }

    const legL = makeLeg(-0.14);
    const legR = makeLeg(0.14);
    bodyRoot.add(legL, legR);

    // Hips / SMP Navy Shorts or Skirt (Perempuan) or Teacher Slacks/Skirt
    const hips = new THREE.Mesh(
        isFemale ? SHARED_GEO.skirt : SHARED_GEO.hips,
        isTeacher ? SHARED_MAT.guruSlacks : SHARED_MAT.smpNavy
    );
    hips.position.y = isFemale ? 0.52 : 0.56;
    hips.castShadow = true;
    bodyRoot.add(hips);

    const belt = new THREE.Mesh(SHARED_GEO.belt, SHARED_MAT.beltDark);
    belt.position.y = 0.69;
    bodyRoot.add(belt);

    // Torso (White SMP Shirt or Teacher Batik)
    const torso = new THREE.Mesh(
        SHARED_GEO.torso,
        isTeacher ? SHARED_MAT.guruBatik : SHARED_MAT.smpWhite
    );
    torso.position.y = 0.98;
    torso.castShadow = true;
    bodyRoot.add(torso);

    let packMat = null;
    if (isTeacher) {
        const batikStripe = new THREE.Mesh(SHARED_GEO.tie, SHARED_MAT.guruAccent);
        batikStripe.position.set(0, 0.98, 0.185);
        bodyRoot.add(batikStripe);
    } else {
        const collar = new THREE.Mesh(SHARED_GEO.collar, SHARED_MAT.smpWhite);
        collar.position.set(0, 1.24, 0.01);
        const tie = new THREE.Mesh(SHARED_GEO.tie, SHARED_MAT.smpNavy);
        tie.position.set(0, 1.03, 0.18);
        const badge = new THREE.Mesh(SHARED_GEO.badge, SHARED_MAT.osisGold);
        badge.position.set(0.15, 1.06, 0.18);

        packMat = new THREE.MeshStandardMaterial({
            color: accentColor || '#3B82F6',
            roughness: 0.6,
        });
        const backpack = new THREE.Mesh(SHARED_GEO.backpack, packMat);
        backpack.position.set(0, 0.98, -0.25);
        backpack.castShadow = true;
        const pocket = new THREE.Mesh(SHARED_GEO.backpackPocket, packMat);
        pocket.position.set(0, 0.89, -0.37);

        bodyRoot.add(collar, tie, badge, backpack, pocket);
    }

    // Arms (pivoted at shoulder y = 1.2)
    function makeArm(xOffset) {
        const armPivot = new THREE.Group();
        armPivot.position.set(xOffset, 1.2, 0);

        const sleeve = new THREE.Mesh(
            SHARED_GEO.sleeve,
            isTeacher ? SHARED_MAT.guruBatik : SHARED_MAT.smpWhite
        );
        sleeve.position.y = -0.1;
        sleeve.castShadow = true;

        const forearm = new THREE.Mesh(SHARED_GEO.forearm, SHARED_MAT.skin);
        forearm.position.y = -0.32;
        forearm.castShadow = true;

        armPivot.add(sleeve, forearm);
        return armPivot;
    }

    const armL = makeArm(-0.37);
    const armR = makeArm(0.37);
    bodyRoot.add(armL, armR);

    // Head, Hair & Face
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.52, 0);

    const headMesh = new THREE.Mesh(SHARED_GEO.head, SHARED_MAT.skin);
    headMesh.castShadow = true;

    const hairTop = new THREE.Mesh(SHARED_GEO.hairTop, SHARED_MAT.hairDark);
    hairTop.position.set(0, 0.22, -0.01);
    const hairBack = new THREE.Mesh(
        isFemale ? SHARED_GEO.hairLongBack : SHARED_GEO.hairBack,
        SHARED_MAT.hairDark
    );
    hairBack.position.set(0, isFemale ? -0.06 : 0.05, -0.22);
    const hairBangs = new THREE.Mesh(SHARED_GEO.hairBangs, SHARED_MAT.hairDark);
    hairBangs.position.set(0, 0.16, 0.23);

    if (isFemale) {
        const hairSideL = new THREE.Mesh(SHARED_GEO.hairSide, SHARED_MAT.hairDark);
        hairSideL.position.set(-0.26, -0.02, -0.04);
        const hairSideR = hairSideL.clone();
        hairSideR.position.x = 0.26;
        headGroup.add(hairSideL, hairSideR);
    }

    const eyeWL = new THREE.Mesh(SHARED_GEO.eyeWhite, SHARED_MAT.eyeWhite);
    eyeWL.position.set(-0.12, 0.02, 0.245);
    const eyeWR = eyeWL.clone();
    eyeWR.position.x = 0.12;

    const pupilL = new THREE.Mesh(SHARED_GEO.eyePupil, SHARED_MAT.eyePupil);
    pupilL.position.set(-0.12, 0.02, 0.255);
    const pupilR = pupilL.clone();
    pupilR.position.x = 0.12;

    headGroup.add(headMesh, hairTop, hairBack, hairBangs, eyeWL, eyeWR, pupilL, pupilR);

    if (isTeacher) {
        const gBar = new THREE.Mesh(SHARED_GEO.glassesBar, SHARED_MAT.glasses);
        gBar.position.set(0, 0.03, 0.285);
        const gL = new THREE.Mesh(SHARED_GEO.glassesLens, SHARED_MAT.glasses);
        gL.position.set(-0.12, 0.02, 0.28);
        const gR = gL.clone();
        gR.position.x = 0.12;
        headGroup.add(gBar, gL, gR);
    }

    // Accessories: Hijab (SMP White), Topi OSIS (Navy/White), Peci (Black)
    const hijabGroup = new THREE.Group();
    const hijabWrap = new THREE.Mesh(SHARED_GEO.hijabWrap, SHARED_MAT.smpWhite);
    hijabWrap.position.set(0, 0.04, -0.05);
    const hijabDrape = new THREE.Mesh(SHARED_GEO.hijabDrape, SHARED_MAT.smpWhite);
    hijabDrape.position.set(0, -0.22, 0.02);
    hijabGroup.add(hijabWrap, hijabDrape);
    hijabGroup.visible = accessory === 'hijab';

    const topiGroup = new THREE.Group();
    const capCrown = new THREE.Mesh(SHARED_GEO.capCrown, SHARED_MAT.smpNavy);
    capCrown.position.set(0, 0.28, 0);
    const capVisor = new THREE.Mesh(SHARED_GEO.capVisor, SHARED_MAT.smpNavy);
    capVisor.position.set(0, 0.22, 0.3);
    topiGroup.add(capCrown, capVisor);
    topiGroup.visible = accessory === 'topi';

    const peciMesh = new THREE.Mesh(SHARED_GEO.peci, SHARED_MAT.beltDark);
    peciMesh.position.set(0, 0.28, 0);
    peciMesh.visible = accessory === 'peci';

    headGroup.add(hijabGroup, topiGroup, peciMesh);

    bodyRoot.add(headGroup);

    root.userData = {
        ring,
        bodyRoot,
        legL,
        legR,
        armL,
        armR,
        packMat,
        hijabGroup,
        topiGroup,
        peciMesh,
        accessory,
        accentColor,
    };

    // Prevent Three.js frustum culling from hiding articulated avatar parts near screen edges
    root.traverse((obj) => {
        if (obj.isMesh) {
            obj.frustumCulled = false;
        }
    });

    return root;
}

export function updateSchoolAvatarAppearance(mesh, { accessory, accentColor }) {
    const u = mesh.userData;
    if (!u) return;
    if (accessory !== undefined && u.accessory !== accessory) {
        u.accessory = accessory;
        if (u.hijabGroup) u.hijabGroup.visible = accessory === 'hijab';
        if (u.topiGroup) u.topiGroup.visible = accessory === 'topi';
        if (u.peciMesh) u.peciMesh.visible = accessory === 'peci';
    }
    if (accentColor && u.packMat && u.accentColor !== accentColor) {
        u.accentColor = accentColor;
        u.packMat.color.set(accentColor);
    }
}

/**
 * Animates walking, sitting, hand-raising, and speaking ring smoothly.
 */
export function updateSchoolAvatarPose(mesh, { moving, walkPhase, sitting, handRaised, speaking, throwing = false, nowMs }) {
    const { ring, bodyRoot, legL, legR, armL, armR } = mesh.userData;

    if (throwing) {
        armL.rotation.x += (-Math.PI * 0.78 - armL.rotation.x) * 0.45;
        armR.rotation.x += (-Math.PI * 0.78 - armR.rotation.x) * 0.45;
        legL.rotation.x *= 0.78;
        legR.rotation.x *= 0.78;
        bodyRoot.position.y = 0.08;
    } else if (sitting) {
        legL.rotation.x = -Math.PI * 0.45;
        legR.rotation.x = -Math.PI * 0.45;
        armL.rotation.x = -0.25;
        armR.rotation.x = handRaised ? -Math.PI * 0.88 : -0.25;
        bodyRoot.position.y = -0.14;
    } else if (moving) {
        const swing = Math.sin(walkPhase) * 0.55;
        legL.rotation.x = swing;
        legR.rotation.x = -swing;
        armL.rotation.x = -swing * 0.8;
        armR.rotation.x = handRaised ? -Math.PI * 0.88 : swing * 0.8;
        bodyRoot.position.y = Math.abs(Math.sin(walkPhase)) * 0.06;
    } else {
        legL.rotation.x *= 0.78;
        legR.rotation.x *= 0.78;
        armL.rotation.x *= 0.78;
        const targetArmR = handRaised ? -Math.PI * 0.88 : 0;
        armR.rotation.x += (targetArmR - armR.rotation.x) * 0.22;
        bodyRoot.position.y *= 0.78;
    }

    ring.visible = Boolean(speaking);
    if (speaking) {
        const sc = 1 + Math.sin(nowMs / 160) * 0.11;
        ring.scale.set(sc, sc, 1);
    }
}
