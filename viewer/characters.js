import * as THREE from 'three';

export const CHARACTER_CATALOG = [
  {
    id: 'male_student',
    name: '海高校服男',
    icon: '🧑',
    tag: '海高枣红校服 · 青春少年',
    skillName: '挥手致意',
    skillIcon: '👋',
    desc: '1:1 还原海高枣红色拉链校服与花灰条纹运动裤，校园阳光少年。',
    badgeBg: 'linear-gradient(135deg, #801723 0%, #3a4252 100%)',
  },
  {
    id: 'female_student',
    name: '海高校服女',
    icon: '👧',
    tag: '海高枣红校服 · 马尾少女',
    skillName: '元气致意',
    skillIcon: '🌸',
    desc: '同款海高枣红校服搭配飘逸高马尾，校园漫步轻盈灵动。',
    badgeBg: 'linear-gradient(135deg, #981e30 0%, #4b3d58 100%)',
  },
  {
    id: 'naiwa',
    name: '奶娃',
    icon: '🐣',
    tag: '奶黄圆润 · 绿环大眼',
    skillName: '出拳起势',
    skillIcon: '🥋',
    desc: '严格按设定图还原奶黄胖身、奶白肚皮与棕掌绿眼；按技能摆出经典扎马步出拳起势！',
    badgeBg: 'linear-gradient(135deg, #f7b818 0%, #7fb868 100%)',
  },
  {
    id: 'miejianguo',
    name: '灭建国',
    icon: '🫰',
    tag: '紫色巨人 · 无限手套',
    skillName: '打响指/复原',
    skillIcon: '🫰',
    desc: '紫色泰坦之躯佩戴六宝石无限手套！按技能高举手套播放「我要打响指了」，万物化灰消散（再按复原）。',
    badgeBg: 'linear-gradient(135deg, #74498a 0%, #d4a644 100%)',
  },
  {
    id: 'doubao',
    name: '豆包',
    icon: '👩',
    tag: '偏分短发 · 黑T白鞋',
    skillName: '元气比耶',
    skillIcon: '✌️',
    desc: '按参考图建模：深棕齐下巴偏分波波头、亮眼红晕、修身黑T长裤与小白鞋。',
    badgeBg: 'linear-gradient(135deg, #432f25 0%, #5c90cc 100%)',
  },
];

function makeShadowDisc(radius = 0.42) {
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.26, depthWrite: false })
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.03;
  return disc;
}

// ---------------------------------------------------------------------------
// 1 & 2. Haizhou Senior High Uniform Students (Male & Female)
// ---------------------------------------------------------------------------
function buildHaizhouStudent(isFemale = false) {
  const root = new THREE.Group();
  const matSkin = new THREE.MeshStandardMaterial({ color: isFemale ? 0xf7d3bc : 0xf4ccb0, roughness: 0.60 });
  const matBlush = new THREE.MeshStandardMaterial({ color: isFemale ? 0xee8f88 : 0xe89c8a, roughness: 0.68 });
  const matHair = new THREE.MeshStandardMaterial({ color: 0x1b1e25, roughness: 0.58, metalness: 0.06 });
  const matEye = new THREE.MeshStandardMaterial({ color: 0x12151a, roughness: 0.16, metalness: 0.15 });
  const matBurgundy = new THREE.MeshStandardMaterial({ color: 0x801723, roughness: 0.72 });
  const matBurgundyDark = new THREE.MeshStandardMaterial({ color: 0x62101a, roughness: 0.78 });
  const matWhite = new THREE.MeshStandardMaterial({ color: 0xf7f8fa, roughness: 0.58 });
  const matGrayPants = new THREE.MeshStandardMaterial({ color: 0xb0b5bb, roughness: 0.76 });
  const matShoe = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.48 });
  const matSole = new THREE.MeshStandardMaterial({ color: 0xc8cdd4, roughness: 0.80 });
  const matTie = new THREE.MeshStandardMaterial({ color: 0xd94862, roughness: 0.6 });

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const torsoW = isFemale ? 1.04 : 1.16;
  const torsoD = isFemale ? 0.66 : 0.72;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.172, 0.32, 10, 20), matBurgundy);
  torso.scale.set(torsoW, 1.0, torsoD);
  torso.position.set(0, 1.11, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.172, 0.06, 20), matBurgundyDark);
  hem.scale.set(torsoW, 1.0, torsoD);
  hem.position.set(0, 0.88, 0);
  bodyGroup.add(hem);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.112, 0.085, 16), matBurgundy);
  collar.position.set(0, 1.40, 0);
  bodyGroup.add(collar);
  const innerTee = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.18, 0.024), matWhite);
  innerTee.position.set(0, 1.33, -0.112);
  bodyGroup.add(innerTee);
  const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.44, 0.022), matWhite);
  zipper.position.set(0, 1.11, -0.118);
  bodyGroup.add(zipper);

  // Left chest circular Haizhou High emblem
  const crestOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.008, 16), matWhite);
  crestOuter.rotation.x = Math.PI / 2;
  crestOuter.position.set(0.082, 1.25, -0.118);
  bodyGroup.add(crestOuter);
  const crestInner = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.010, 14), matBurgundyDark);
  crestInner.rotation.x = Math.PI / 2;
  crestInner.position.set(0.082, 1.25, -0.119);
  bodyGroup.add(crestInner);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.11, 14), matSkin);
  neck.position.set(0, 1.44, 0);
  bodyGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.60, 0);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.132, 22, 18), matSkin);
  head.scale.set(isFemale ? 0.93 : 0.96, isFemale ? 1.03 : 1.06, 0.97);
  head.castShadow = true;
  headGroup.add(head);

  for (const ex of [-0.120, 0.120]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), matSkin);
    ear.scale.set(0.55, 1.1, 0.82);
    ear.position.set(ex, -0.01, 0.01);
    headGroup.add(ear);
  }
  for (const ex of [-0.044, 0.044]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.017 : 0.014, 12, 10), matEye);
    eye.position.set(ex, 0.006, -0.120);
    headGroup.add(eye);
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 6), matWhite);
    gl.position.set(ex + 0.004, 0.012, -0.134);
    headGroup.add(gl);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.006, 0.008), matHair);
    brow.position.set(ex, 0.034, -0.120);
    headGroup.add(brow);
    if (isFemale) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.020, 8, 8), matBlush);
      cheek.scale.set(1.2, 0.65, 0.35);
      cheek.position.set(ex * 1.32, -0.022, -0.114);
      headGroup.add(cheek);
    }
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.007, 0.008), matBlush);
  mouth.position.set(0, -0.048, -0.122);
  headGroup.add(mouth);

  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.142, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.65), matHair);
  hairCap.scale.set(0.98, 1.04, 1.03);
  hairCap.position.set(0, 0.016, 0.012);
  hairCap.rotation.x = -0.22;
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  let ponytail = null;
  if (isFemale) {
    // Soft parted bangs + side locks + bouncy high ponytail
    for (const [bx, by, bz, rz] of [[-0.056, 0.080, -0.106, 0.42], [0.056, 0.080, -0.106, -0.42]]) {
      const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.052, 5, 8), matHair);
      bang.scale.set(1.12, 1.0, 0.50);
      bang.position.set(bx, by, bz);
      bang.rotation.z = rz;
      bang.rotation.x = 0.22;
      headGroup.add(bang);
    }
    for (const sx of [-0.112, 0.112]) {
      const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.11, 6, 8), matHair);
      sideLock.position.set(sx, -0.045, -0.042);
      headGroup.add(sideLock);
    }
    const hairTie = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.010, 8, 14), matTie);
    hairTie.position.set(0, 0.055, 0.145);
    headGroup.add(hairTie);

    ponytail = new THREE.Group();
    ponytail.position.set(0, 0.052, 0.152);
    const tailMain = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.34, 14), matHair);
    tailMain.rotation.x = Math.PI + 0.35;
    tailMain.position.set(0, -0.15, 0.065);
    tailMain.castShadow = true;
    ponytail.add(tailMain);
    headGroup.add(ponytail);
  } else {
    for (const [bx, by, bz, rz] of [[-0.045, 0.072, -0.112, 0.28], [0.005, 0.078, -0.118, -0.08], [0.055, 0.068, -0.108, -0.32]]) {
      const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.045, 5, 8), matHair);
      bang.scale.set(1.1, 1.0, 0.55);
      bang.position.set(bx, by, bz);
      bang.rotation.z = rz;
      bang.rotation.x = 0.25;
      headGroup.add(bang);
    }
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.128, 16, 12), matHair);
    backHair.scale.set(0.96, 0.95, 0.72);
    backHair.position.set(0, -0.015, 0.056);
    headGroup.add(backHair);
  }

  const makeArm = (side) => {
    const pivot = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(isFemale ? 0.048 : 0.056, 0.35, 8, 12), matBurgundy);
    upper.position.y = -0.21;
    upper.castShadow = true;
    pivot.add(upper);
    const piping = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.36, 0.015), matWhite);
    piping.position.set(side * (isFemale ? 0.044 : 0.052), -0.20, 0);
    pivot.add(piping);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.039, 0.042, 12), matBurgundyDark);
    cuff.position.y = -0.405;
    pivot.add(cuff);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), matSkin);
    hand.scale.set(0.88, 1.08, 0.95);
    hand.position.y = -0.455;
    pivot.add(hand);
    return pivot;
  };
  const armShX = isFemale ? 0.218 : 0.244;
  const armL = makeArm(-1);
  armL.position.set(-armShX, 1.34, 0);
  bodyGroup.add(armL);
  const armR = makeArm(1);
  armR.position.set(armShX, 1.34, 0);
  bodyGroup.add(armR);

  const makeLeg = (side) => {
    const pivot = new THREE.Group();
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(isFemale ? 0.068 : 0.074, 0.52, 8, 14), matGrayPants);
    leg.position.y = -0.33;
    leg.castShadow = true;
    pivot.add(leg);
    const redStripe = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.54, 0.034), matBurgundy);
    redStripe.position.set(side * (isFemale ? 0.062 : 0.068), -0.33, 0);
    pivot.add(redStripe);
    const whiteTrimF = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.54, 0.010), matWhite);
    whiteTrimF.position.set(side * (isFemale ? 0.061 : 0.067), -0.33, -0.022);
    pivot.add(whiteTrimF);
    const whiteTrimB = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.54, 0.010), matWhite);
    whiteTrimB.position.set(side * (isFemale ? 0.061 : 0.067), -0.33, 0.022);
    pivot.add(whiteTrimB);
    const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.12, 8, 12), matShoe);
    shoeUpper.rotation.x = Math.PI / 2;
    shoeUpper.position.set(0, -0.73, -0.042);
    shoeUpper.castShadow = true;
    pivot.add(shoeUpper);
    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.22), matSole);
    shoeSole.position.set(0, -0.775, -0.042);
    pivot.add(shoeSole);
    return pivot;
  };
  const legL = makeLeg(-1);
  legL.position.set(-0.098, 0.82, 0);
  bodyGroup.add(legL);
  const legR = makeLeg(1);
  legR.position.set(0.098, 0.82, 0);
  bodyGroup.add(legR);

  const shadowDisc = makeShadowDisc(0.42);
  root.add(shadowDisc);
  return {
    id: isFemale ? 'female_student' : 'male_student',
    eyeHeight: 1.62,
    camTargetY: 1.38,
    root, bodyGroup, headGroup, armL, armR, legL, legR, ponytail, shadowDisc,
  };
}

// ---------------------------------------------------------------------------
// 3. 奶娃 (Naiwa) — Strictly modeled after P1 (Turnaround) + P2 (Kung-Fu Skill Pose)!
// ---------------------------------------------------------------------------
function buildNaiwa() {
  const root = new THREE.Group();
  const matYellow = new THREE.MeshStandardMaterial({ color: 0xffc624, roughness: 0.44, metalness: 0.02 });
  const matBelly = new THREE.MeshStandardMaterial({ color: 0xf7ecd4, roughness: 0.56 });
  const matBrown = new THREE.MeshStandardMaterial({ color: 0x5c4b2c, roughness: 0.62 });
  const matGreenIris = new THREE.MeshStandardMaterial({ color: 0x7ebc66, roughness: 0.42 });
  const matPupil = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.12, metalness: 0.22 });
  const matWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Seamless Pixar-smooth teardrop/pear Lathe body (zero neck seam, matching P1 front & side!)
  const profile = [
    new THREE.Vector2(0.00, 0.28),
    new THREE.Vector2(0.24, 0.30),
    new THREE.Vector2(0.39, 0.42),
    new THREE.Vector2(0.45, 0.62),
    new THREE.Vector2(0.42, 0.85),
    new THREE.Vector2(0.34, 1.06),
    new THREE.Vector2(0.26, 1.24),
    new THREE.Vector2(0.21, 1.40),
    new THREE.Vector2(0.16, 1.50),
    new THREE.Vector2(0.07, 1.55),
    new THREE.Vector2(0.00, 1.56),
  ];
  const bodyGeo = new THREE.LatheGeometry(profile, 32);
  // Subtle forward tummy push on front belly vertices (matching P1 profile side view!)
  const posAttr = bodyGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    if (z < 0 && y < 1.05 && y > 0.34) {
      const bellyW = Math.sin(((y - 0.34) / 0.71) * Math.PI);
      posAttr.setZ(i, z - 0.085 * bellyW);
    }
  }
  bodyGeo.computeVertexNormals();
  const bodyMesh = new THREE.Mesh(bodyGeo, matYellow);
  bodyMesh.scale.set(1.06, 1.0, 0.96);
  bodyMesh.castShadow = true;
  bodyGroup.add(bodyMesh);

  // Rounded cream belly oval patch flush on front tummy (visible in front AND side turnaround!)
  const bellyPatch = new THREE.Mesh(new THREE.SphereGeometry(0.345, 24, 20), matBelly);
  bellyPatch.scale.set(0.92, 0.98, 0.56);
  bellyPatch.position.set(0, 0.68, -0.32);
  bodyGroup.add(bellyPatch);

  // Head/face markers at upper dome (no separate head seam, eyes & smile sit cleanly on dome)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.38, 0);
  bodyGroup.add(headGroup);

  for (const ex of [-0.118, 0.118]) {
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 14), matGreenIris);
    iris.scale.set(1.0, 1.08, 0.72);
    iris.position.set(ex, 0.02, -0.186);
    iris.rotation.y = ex < 0 ? 0.36 : -0.36;
    headGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), matPupil);
    pupil.scale.set(1.0, 1.08, 0.68);
    pupil.position.set(ex * 1.04, 0.02, -0.214);
    headGroup.add(pupil);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), matWhite);
    glint.position.set(ex * 1.04 - 0.012, 0.040, -0.238);
    headGroup.add(glint);
  }
  // Gentle curved smiling line
  const smileCurve = new THREE.TorusGeometry(0.085, 0.0085, 8, 16, Math.PI * 0.55);
  const smile = new THREE.Mesh(smileCurve, matPupil);
  smile.rotation.z = Math.PI * 1.22;
  smile.rotation.x = 0.20;
  smile.position.set(0, -0.025, -0.218);
  headGroup.add(smile);

  // Articulated Arms (Upper Arm + Elbow Pivot + Olive-Brown Hands!)
  // Left Arm (-X) has open 4-finger+thumb palm (raised in P2!); Right Arm (+X) curls into closed fist (tucked in P2!)
  const makeNaiwaArm = (side, openPalm) => {
    const shoulder = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.17, 8, 12), matYellow);
    upper.position.y = -0.13;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.23, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.076, 0.14, 8, 12), matYellow);
    forearm.position.y = -0.10;
    forearm.castShadow = true;
    elbow.add(forearm);

    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.060, 0.06, 12), matBrown);
    wrist.position.y = -0.19;
    elbow.add(wrist);

    if (openPalm) {
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), matBrown);
      palm.scale.set(0.92, 1.12, 0.52);
      palm.position.y = -0.255;
      elbow.add(palm);
      for (let f = 0; f < 4; f++) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.042, 4, 8), matBrown);
        finger.position.set(-0.042 + f * 0.028, -0.325, 0);
        finger.rotation.z = (f - 1.5) * 0.08;
        elbow.add(finger);
      }
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.036, 4, 8), matBrown);
      thumb.position.set(0.062, -0.25, -0.015);
      thumb.rotation.z = 0.65;
      elbow.add(thumb);
    } else {
      const fist = new THREE.Mesh(new THREE.SphereGeometry(0.074, 12, 10), matBrown);
      fist.scale.set(0.95, 1.05, 0.92);
      fist.position.y = -0.255;
      elbow.add(fist);
    }
    shoulder.userData.elbow = elbow;
    return shoulder;
  };
  const armL = makeNaiwaArm(-1, true);
  armL.position.set(-0.37, 0.98, -0.02);
  bodyGroup.add(armL);

  const armR = makeNaiwaArm(1, false);
  armR.position.set(0.37, 0.98, -0.02);
  bodyGroup.add(armR);

  // Articulated Chubby Legs + Wide 3-Toed Dark Olive Feet (P1 & P2 squat!)
  const makeNaiwaLeg = (side) => {
    const hip = new THREE.Group();
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.14, 8, 12), matYellow);
    thigh.position.y = -0.11;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.21, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.056, 0.16, 12), matYellow);
    shin.position.y = -0.08;
    shin.castShadow = true;
    knee.add(shin);

    const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.075, 0.06, 12), matBrown);
    ankle.position.y = -0.175;
    knee.add(ankle);

    // Wide 3-toed webbed foot pointing forward (-Z)
    const footPad = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), matBrown);
    footPad.scale.set(1.05, 0.36, 1.38);
    footPad.position.set(0, -0.21, -0.065);
    knee.add(footPad);
    for (const tx of [-0.055, 0.0, 0.055]) {
      const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.065, 5, 8), matBrown);
      toe.rotation.x = Math.PI / 2;
      toe.rotation.z = tx * -1.4;
      toe.position.set(tx, -0.22, -0.165);
      knee.add(toe);
    }

    hip.userData.knee = knee;
    return hip;
  };
  const legL = makeNaiwaLeg(-1);
  legL.position.set(-0.20, 0.44, 0);
  bodyGroup.add(legL);

  const legR = makeNaiwaLeg(1);
  legR.position.set(0.20, 0.44, 0);
  bodyGroup.add(legR);

  const shadowDisc = makeShadowDisc(0.56);
  root.add(shadowDisc);
  return {
    id: 'naiwa',
    eyeHeight: 1.42,
    camTargetY: 1.15,
    root, bodyGroup, headGroup, armL, armR, legL, legR, shadowDisc,
  };
}

// ---------------------------------------------------------------------------
// 4. 灭建国 (Thanos with Purple Titan Build, Chin Grooves & Left-Hand Infinity Gauntlet!)
// ---------------------------------------------------------------------------
function buildMiejianguo() {
  const root = new THREE.Group();
  const matPurple = new THREE.MeshStandardMaterial({ color: 0x7c618a, roughness: 0.56 });
  const matPurpleDark = new THREE.MeshStandardMaterial({ color: 0x584266, roughness: 0.65 });
  const matNavyArmor = new THREE.MeshStandardMaterial({ color: 0x22273c, roughness: 0.52, metalness: 0.25 });
  const matGold = new THREE.MeshStandardMaterial({ color: 0xd8a842, roughness: 0.26, metalness: 0.82 });
  const matGauntlet = new THREE.MeshStandardMaterial({ color: 0xe4b648, roughness: 0.20, metalness: 0.88 });
  const matDarkPants = new THREE.MeshStandardMaterial({ color: 0x1d202d, roughness: 0.68 });
  const matEyeGlow = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xff9238, emissiveIntensity: 0.9, roughness: 0.2 });

  const bodyGroup = new THREE.Group();
  // Titan height scale (~2.12m tall!)
  bodyGroup.scale.set(1.18, 1.18, 1.18);
  root.add(bodyGroup);

  // Broad muscular Titan chest & navy armor vest
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.215, 0.34, 10, 20), matNavyArmor);
  torso.scale.set(1.26, 1.0, 0.78);
  torso.position.set(0, 1.13, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Gold sculpted Titan collar & Y-chestplate (matching video!)
  const chestPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.14, 0.16, 16), matGold);
  chestPlate.scale.set(1.24, 1.0, 0.82);
  chestPlate.position.set(0, 1.31, -0.02);
  bodyGroup.add(chestPlate);

  // Sculpted Gold V-Chestplate Straps (matching Thanos video!)
  for (const s of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.20, 0.036), matGold);
    strap.position.set(s * 0.068, 1.24, -0.148);
    strap.rotation.z = s * -0.42;
    bodyGroup.add(strap);
  }
  const chestV = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.16, 0.040), matGold);
  chestV.position.set(0, 1.12, -0.155);
  bodyGroup.add(chestV);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.212, 0.095, 18), matGold);
  belt.scale.set(1.18, 1.0, 0.78);
  belt.position.set(0, 0.88, 0);
  bodyGroup.add(belt);

  // Heavy Titan shoulders / pauldrons
  for (const sx of [-0.285, 0.285]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), matGold);
    sh.scale.set(1.08, 0.85, 1.02);
    sh.position.set(sx, 1.36, 0);
    bodyGroup.add(sh);
  }

  // Thick muscular Titan neck & bald purple head with signature Thanos chin grooves!
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.092, 0.10, 14), matPurple);
  neck.position.set(0, 1.44, 0);
  bodyGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.60, 0);
  bodyGroup.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.136, 20, 16), matPurple);
  cranium.scale.set(0.96, 1.08, 1.02);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.118, 18, 14), matPurple);
  jaw.scale.set(0.95, 0.88, 0.92);
  jaw.position.set(0, -0.058, -0.015);
  headGroup.add(jaw);

  // Subtle realistic Thanos chin ridges (flush tapered capsules)
  for (let i = -2; i <= 2; i++) {
    const groove = new THREE.Mesh(new THREE.CapsuleGeometry(0.0032, 0.038, 4, 6), matPurpleDark);
    groove.position.set(i * 0.016, -0.090, -0.106);
    headGroup.add(groove);
  }

  // Heavy stern brow ridge + glowing amber eyes + broad purple nose
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.028, 0.055), matPurpleDark);
  brow.position.set(0, 0.032, -0.118);
  headGroup.add(brow);
  for (const ex of [-0.044, 0.044]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), matEyeGlow);
    eye.position.set(ex, 0.010, -0.124);
    headGroup.add(eye);
  }
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.048, 0.038), matPurple);
  nose.position.set(0, -0.014, -0.130);
  headGroup.add(nose);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.012, 0.016), matPurpleDark);
  mouth.position.set(0, -0.052, -0.120);
  headGroup.add(mouth);

  // Right Arm (+X): Muscular purple arm + gold forearm bracer
  const armR = new THREE.Group();
  armR.position.set(0.295, 1.33, 0);
  const upperR = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.17, 8, 12), matPurple);
  upperR.position.y = -0.12;
  upperR.castShadow = true;
  armR.add(upperR);
  const elbowR = new THREE.Group();
  elbowR.position.set(0, -0.22, 0);
  armR.add(elbowR);
  const bracerR = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.052, 0.21, 12), matGold);
  bracerR.position.y = -0.11;
  elbowR.add(bracerR);
  const fistR = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), matPurple);
  fistR.position.y = -0.24;
  elbowR.add(fistR);
  armR.userData.elbow = elbowR;
  bodyGroup.add(armR);

  // LEFT Arm (-X): THE INFINITY GAUNTLET + 6 Glowing Infinity Stones + PointLight!
  const armL = new THREE.Group();
  armL.position.set(-0.295, 1.33, 0);
  const upperL = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.17, 8, 12), matPurple);
  upperL.position.y = -0.12;
  upperL.castShadow = true;
  armL.add(upperL);

  const elbowL = new THREE.Group();
  elbowL.position.set(0, -0.22, 0);
  armL.add(elbowL);

  const gauntletCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.062, 0.22, 14), matGauntlet);
  gauntletCuff.position.y = -0.11;
  gauntletCuff.castShadow = true;
  elbowL.add(gauntletCuff);

  const gauntletHand = new THREE.Group();
  gauntletHand.position.set(0, -0.25, 0);
  elbowL.add(gauntletHand);

  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.105, 0.078), matGauntlet);
  gauntletHand.add(palm);

  for (let f = 0; f < 4; f++) {
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.055, 4, 8), matGauntlet);
    finger.position.set(-0.036 + f * 0.024, -0.078, 0);
    gauntletHand.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.048, 4, 8), matGauntlet);
  thumb.position.set(0.060, -0.025, -0.025);
  thumb.rotation.z = 0.55;
  gauntletHand.add(thumb);

  // 6 Glowing Infinity Stones (Mind center + 4 knuckles + Time thumb!)
  const stoneSpecs = [
    { pos: [0, 0.005, -0.044], r: 0.018, col: 0xffe047 },    // Mind (Gold/Yellow)
    { pos: [-0.036, -0.038, -0.042], r: 0.012, col: 0xd040ff }, // Power (Purple)
    { pos: [-0.012, -0.038, -0.042], r: 0.012, col: 0x38a8ff }, // Space (Blue)
    { pos: [0.012, -0.038, -0.042], r: 0.012, col: 0xff3648 },  // Reality (Red)
    { pos: [0.036, -0.038, -0.042], r: 0.012, col: 0xff8c28 },  // Soul (Orange)
    { pos: [0.054, 0.005, -0.032], r: 0.013, col: 0x38ff7a },   // Time (Green)
  ];
  const stoneMats = [];
  for (const st of stoneSpecs) {
    const sm = new THREE.MeshStandardMaterial({
      color: st.col,
      emissive: st.col,
      emissiveIntensity: 1.8,
      roughness: 0.15,
    });
    stoneMats.push(sm);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(st.r, 1), sm);
    gem.position.set(st.pos[0], st.pos[1], st.pos[2]);
    gauntletHand.add(gem);
  }

  const gauntletLight = new THREE.PointLight(0xffcb52, 0.6, 14, 1.5);
  gauntletLight.position.set(0, -0.02, -0.10);
  gauntletHand.add(gauntletLight);

  armL.userData.elbow = elbowL;
  bodyGroup.add(armL);

  const makeTitanLeg = () => {
    const pivot = new THREE.Group();
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.46, 8, 14), matDarkPants);
    leg.position.y = -0.31;
    leg.castShadow = true;
    pivot.add(leg);
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.092, 0.24, 12), matNavyArmor);
    boot.position.y = -0.64;
    pivot.add(boot);
    const bootRim = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.094, 0.036, 12), matGold);
    bootRim.position.y = -0.53;
    pivot.add(bootRim);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.055, 0.265), matDarkPants);
    sole.position.set(0, -0.76, -0.042);
    pivot.add(sole);
    return pivot;
  };
  const legL = makeTitanLeg();
  legL.position.set(-0.125, 0.80, 0);
  bodyGroup.add(legL);
  const legR = makeTitanLeg();
  legR.position.set(0.125, 0.80, 0);
  bodyGroup.add(legR);

  const shadowDisc = makeShadowDisc(0.54);
  root.add(shadowDisc);
  return {
    id: 'miejianguo',
    eyeHeight: 1.94,
    camTargetY: 1.62,
    root, bodyGroup, headGroup, armL, armR, legL, legR,
    gauntletLight, stoneMats, shadowDisc,
  };
}

// ---------------------------------------------------------------------------
// 5. 豆包 (Doubao) — Strictly modeled after the Last Reference Turnaround Image!
// Sleek asymmetrical dark-brown bob, big dark-brown eyes w/ blush, black short-sleeve tee,
// black straight trousers, white sneakers!
// ---------------------------------------------------------------------------
function buildDoubao() {
  const root = new THREE.Group();
  const matSkin = new THREE.MeshStandardMaterial({ color: 0xf9d6c2, roughness: 0.56 });
  const matBlush = new THREE.MeshStandardMaterial({ color: 0xf2968e, roughness: 0.65 });
  const matLips = new THREE.MeshStandardMaterial({ color: 0xeb8470, roughness: 0.58 });
  const matHair = new THREE.MeshStandardMaterial({ color: 0x453025, roughness: 0.42, metalness: 0.05 });
  const matEye = new THREE.MeshStandardMaterial({ color: 0x24140e, roughness: 0.14, metalness: 0.18 });
  const matWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
  const matBlackTee = new THREE.MeshStandardMaterial({ color: 0x1c1e24, roughness: 0.78 });
  const matBlackPants = new THREE.MeshStandardMaterial({ color: 0x191b20, roughness: 0.74 });
  const matShoe = new THREE.MeshStandardMaterial({ color: 0xf5f7fa, roughness: 0.46 });
  const matSole = new THREE.MeshStandardMaterial({ color: 0xd4d9e0, roughness: 0.75 });

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Slim natural-shouldered black short-sleeve crew-neck tee (matching Doubao turnaround!)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.118, 0.36, 20), matBlackTee);
  torso.scale.set(1.06, 1.0, 0.68);
  torso.position.set(0, 1.05, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  const hip = new THREE.Mesh(new THREE.SphereGeometry(0.122, 16, 12), matBlackPants);
  hip.scale.set(1.05, 0.78, 0.68);
  hip.position.set(0, 0.85, 0);
  bodyGroup.add(hip);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.12, 14), matSkin);
  neck.position.set(0, 1.33, 0);
  bodyGroup.add(neck);

  // Stylized cute big-eyed chibi-anime head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.156, 24, 20), matSkin);
  head.scale.set(0.96, 1.02, 0.94);
  head.castShadow = true;
  headGroup.add(head);

  for (const ex of [-0.145, 0.145]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), matSkin);
    ear.scale.set(0.55, 1.12, 0.80);
    ear.position.set(ex, -0.015, 0.006);
    headGroup.add(ear);
  }
  for (const ex of [-0.054, 0.054]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 12), matEye);
    eye.scale.set(1.0, 1.12, 0.56);
    eye.position.set(ex, -0.006, -0.140);
    headGroup.add(eye);

    const gl1 = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), matWhite);
    gl1.position.set(ex - 0.007, 0.007, -0.155);
    headGroup.add(gl1);
    const gl2 = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 6, 6), matWhite);
    gl2.position.set(ex + 0.008, -0.012, -0.153);
    headGroup.add(gl2);

    const lash = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.008, 0.010), matEye);
    lash.position.set(ex, 0.026, -0.142);
    lash.rotation.z = ex < 0 ? 0.14 : -0.14;
    headGroup.add(lash);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.0065, 0.008), matHair);
    brow.position.set(ex, 0.052, -0.138);
    brow.rotation.z = ex < 0 ? 0.10 : -0.10;
    headGroup.add(brow);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), matBlush);
    cheek.scale.set(1.3, 0.65, 0.28);
    cheek.position.set(ex * 1.46, -0.042, -0.128);
    headGroup.add(cheek);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0052, 8, 14, Math.PI * 0.72), matLips);
  smile.rotation.z = Math.PI * 1.14;
  smile.position.set(0, -0.066, -0.142);
  headGroup.add(smile);

  // Sleek Smooth Asymmetrical Dark-Brown Chin-Length Bob (NO protruding capsule horns!)
  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.168, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.56), matHair);
  hairCrown.scale.set(1.03, 1.04, 1.04);
  hairCrown.position.set(0, 0.024, 0.018);
  hairCrown.rotation.x = 0.34; // Exposes clean anime forehead & parted bangs!
  hairCrown.castShadow = true;
  headGroup.add(hairCrown);

  // Smooth rounded bell back-of-head bob cap hugging the nape cleanly
  const bobBack = new THREE.Mesh(new THREE.SphereGeometry(0.172, 22, 18), matHair);
  bobBack.scale.set(1.02, 1.16, 0.88);
  bobBack.position.set(0, -0.028, 0.045);
  bobBack.castShadow = true;
  headGroup.add(bobBack);

  // Smooth curved side-parted curtain hair framing her RIGHT cheek (viewer's left)
  const sideSweepR = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 14), matHair);
  sideSweepR.scale.set(0.68, 2.25, 0.96);
  sideSweepR.position.set(0.128, -0.015, -0.042);
  sideSweepR.rotation.z = -0.16;
  headGroup.add(sideSweepR);

  // Smooth tucked bob cheek lock on her LEFT side (behind ear!)
  const sideTuckL = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 14), matHair);
  sideTuckL.scale.set(0.65, 2.05, 0.92);
  sideTuckL.position.set(-0.132, -0.018, 0.012);
  sideTuckL.rotation.z = 0.14;
  headGroup.add(sideTuckL);

  // Short-sleeve tee cuffs + slender bare arms!
  const makeDoubaoArm = (side) => {
    const pivot = new THREE.Group();
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.046, 0.125, 14), matBlackTee);
    sleeve.position.y = -0.055;
    sleeve.rotation.z = side * 0.14;
    sleeve.castShadow = true;
    pivot.add(sleeve);

    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.30, 8, 12), matSkin);
    arm.position.y = -0.250;
    arm.castShadow = true;
    pivot.add(arm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), matSkin);
    hand.scale.set(0.85, 1.12, 0.90);
    hand.position.y = -0.43;
    pivot.add(hand);
    return pivot;
  };
  const armL = makeDoubaoArm(-1);
  armL.position.set(-0.166, 1.21, 0);
  bodyGroup.add(armL);
  const armR = makeDoubaoArm(1);
  armR.position.set(0.166, 1.21, 0);
  bodyGroup.add(armR);

  // Slim straight black trousers + crisp white sneakers
  const makeDoubaoLeg = () => {
    const pivot = new THREE.Group();
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.64, 14), matBlackPants);
    leg.position.y = -0.34;
    leg.castShadow = true;
    pivot.add(leg);
    const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.049, 0.115, 8, 12), matShoe);
    shoeUpper.rotation.x = Math.PI / 2;
    shoeUpper.position.set(0, -0.71, -0.038);
    shoeUpper.castShadow = true;
    pivot.add(shoeUpper);
    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.028, 0.205), matSole);
    shoeSole.position.set(0, -0.755, -0.038);
    pivot.add(shoeSole);
    return pivot;
  };
  const legL = makeDoubaoLeg();
  legL.position.set(-0.080, 0.78, 0);
  bodyGroup.add(legL);
  const legR = makeDoubaoLeg();
  legR.position.set(0.080, 0.78, 0);
  bodyGroup.add(legR);

  const shadowDisc = makeShadowDisc(0.38);
  root.add(shadowDisc);
  return {
    id: 'doubao',
    eyeHeight: 1.58,
    camTargetY: 1.32,
    root, bodyGroup, headGroup, armL, armR, legL, legR, shadowDisc,
  };
}

export function createCharacterRig(charId) {
  switch (charId) {
    case 'female_student': return buildHaizhouStudent(true);
    case 'naiwa':          return buildNaiwa();
    case 'miejianguo':     return buildMiejianguo();
    case 'doubao':         return buildDoubao();
    case 'male_student':
    default:               return buildHaizhouStudent(false);
  }
}

export function resetCharacterJoints(rig) {
  rig.bodyGroup.position.set(0, 0, 0);
  rig.bodyGroup.rotation.set(0, 0, 0);
  rig.headGroup.rotation.set(0, 0, 0);
  rig.armL.rotation.set(0, 0, 0);
  rig.armR.rotation.set(0, 0, 0);
  rig.legL.rotation.set(0, 0, 0);
  rig.legR.rotation.set(0, 0, 0);
  if (rig.armL.userData.elbow) rig.armL.userData.elbow.rotation.set(0, 0, 0);
  if (rig.armR.userData.elbow) rig.armR.userData.elbow.rotation.set(0, 0, 0);
  if (rig.legL.userData.knee) rig.legL.userData.knee.rotation.set(0, 0, 0);
  if (rig.legR.userData.knee) rig.legR.userData.knee.rotation.set(0, 0, 0);
}
