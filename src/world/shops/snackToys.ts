// 깡통 위에 넘치는 간식·장난감 더미 + 반쯤 열린 뚜껑
import * as THREE from 'three';
import { Kit, M, box, cyl, ball, bone, stripeBall, fishGeo } from './kit';

/** 면을 안쪽으로 뒤집기(원통 안벽용) */
export function inward(geo: THREE.BufferGeometry) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i += 3) {
    for (const a of [p, n]) {
      const x = a.getX(i + 1), y = a.getY(i + 1), z = a.getZ(i + 1);
      a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)); a.setXYZ(i + 2, x, y, z);
    }
  }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

const T = { treat: 0xf2a23e, treatDark: 0xd17c25, blue: 0x5a8ed8, blueDark: 0x3f6fb8, belly: 0xeef4fb, chunk: 0x94562e, chunk2: 0xb06a36, cookie: 0xe9b56f, cookieDark: 0xa9652f, silver: 0xc9c5bd, silverDark: 0xa6a097 };

export function canTop(k: Kit, rand: () => number, top: number, R: number) {
  k.tag = 'fill';
  // 속을 채운 갈색 밥 + 덩어리
  k.add(cyl(R - 0.1, R - 0.1, 0.12, 24, true), T.chunk, M([0, top - 0.15, 0]), 0);
  k.add(new THREE.CircleGeometry(R - 0.1, 24).rotateX(-Math.PI / 2), T.chunk, M([0, top - 0.09, 0]), 0);
  for (let i = 0; i < 7; i++) {
    const a = rand() * 6.28, r = Math.sqrt(rand()) * (R - 0.6);
    k.add(new THREE.IcosahedronGeometry(0.42 + rand() * 0.25, 0), rand() > 0.5 ? T.chunk : T.chunk2,
      M([Math.cos(a) * r, top - 0.05 + rand() * 0.15, Math.sin(a) * r], [1, 0.7, 1], [rand(), rand() * 3, 0]), 0.08);
  }

  // 밥 위로 쌓인 작은 과자 더미(속이 꽉 찬 느낌)
  for (let i = 0; i < 7; i++) {
    const a = rand() * 6.28, r = Math.sqrt(rand()) * (R - 0.7);
    k.add(new THREE.IcosahedronGeometry(0.3 + rand() * 0.15, 0), [0xe9a54a, 0xd98a3a, 0xf0c070, 0xc4703a][i % 4],
      M([Math.cos(a) * r, top + 0.15 + rand() * 0.2, Math.sin(a) * r], [1.3, 0.7, 1], [rand(), rand() * 3, 0]), 0.06);
  }

  k.tag = 'fishTreat';
  // 큰 생선 과자(노랑·주황, 격자 무늬) — 앞 왼쪽에서 비스듬히 솟음
  k.push(M([-1.2, top + 1.05, 0.9], 1.1, [-0.55, 0.35, 0.22]));
  k.add(fishGeo(3.0, 1.6, 0.5), T.treat, undefined, 0);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++)
    k.add(new THREE.BoxGeometry(0.06, 1.0, 0.04), T.treatDark, M([-0.55 + i * 0.38, 0.0, s * 0.43], 1, [0, 0, 0.6]), 0);
  for (const s of [-1, 1]) k.add(ball(0.13, 6, 4), 0x4a2b1a, M([1.05, 0.2, s * 0.4]), 0);
  k.pop();

  k.tag = 'blueFish';
  // 파란 물고기 장난감(큰 눈) — 뒤 오른쪽, 머리를 위로
  k.push(M([1.5, top + 0.95, -0.3], 1.05, [-0.45, 0.35, 0.3]));
  k.add(ball(1, 12, 8), (p) => (p.y < -0.35 ? T.belly : T.blue), M([0, 0, 0], [1.45, 0.72, 0.62]), 0);
  k.add(fishGeo(1.2, 1.3, 0.14, false).translate(0.55, 0, 0), T.blueDark, M([-1.7, 0, 0]), 0); // 꼬리
  k.add(new THREE.ConeGeometry(0.35, 0.7, 4), T.blueDark, M([-0.1, 0.75, 0], [1.4, 1, 0.3]), 0); // 등지느러미
  for (const s of [-1, 1]) {
    k.add(ball(0.27, 7, 5), 0xffffff, M([0.85, 0.15, s * 0.42]), 0);
    k.add(ball(0.15, 6, 4), 0x1e2233, M([0.93, 0.16, s * 0.56]), 0);
    k.add(box(0.07, 0.07, 0.07), 0xffffff, M([0.98, 0.22, s * 0.67]), 0);
    k.add(ball(0.26, 6, 4), T.blueDark, M([0.1, -0.3, s * 0.55], [1, 0.5, 0.25], [0, 0, -0.5]), 0); // 옆지느러미
  }
  k.add(new THREE.TorusGeometry(0.18, 0.05, 3, 6, Math.PI).rotateZ(Math.PI * 1.1), 0x2a2f45, M([1.33, -0.12, 0]), 0); // 입
  k.pop();

  k.tag = 'balls+bones+cookies';
  // 줄무늬 공·뼈다귀·발바닥 쿠키
  stripeBall(k, -2.6, top + 0.4, -0.6, 0.55, [0x7cc47a, 0xe35d4f, 0xf6d55c, 0x7cc47a, 0xe35d4f], [0.3, 0, 0.5]);
  stripeBall(k, 0.35, top + 0.35, 2.4, 0.48, [0xf6d55c, 0x6fa9e0, 0xf6d55c, 0xe35d4f], [0.5, 0, -0.3]);
  stripeBall(k, 2.6, top + 0.3, 1.2, 0.45, [0xe35d4f, 0xfbf5ea, 0x7cc47a, 0xfbf5ea], [-0.4, 0, 0.2]);
  for (const [x, y, z, s, rx, ry, rz] of [[1.4, 0.38, 2.2, 1.1, 0.2, 0.6, 0.35], [-2.4, 0.45, 1.5, 1.0, -0.3, -0.5, -0.4],
    [2.9, 0.6, -1.0, 1.2, 0.3, 1.2, 0.6], [-0.5, 0.5, -2.6, 1.2, -0.2, 0.2, 0.3], [0.9, 0.45, 0.9, 0.9, 0.5, -1.1, 0.2]] as const)
    bone(k, M([x, top + y, z], s, [rx, ry, rz]), 0xf0c98a, 1);
  stripeBall(k, -1.4, top + 0.45, -2.4, 0.5, [0xe35d4f, 0xf6d55c, 0x7cc47a, 0xf6d55c], [0.2, 0, -0.4], 8);
  for (const [x, z, ry, rx] of [[-0.6, 2.9, 0.3, 0.75], [3.1, 0.3, 1.2, 0.35], [-3.1, 0.9, 2.0, 0.6], [2.0, -2.6, -2.6, 0.45]] as const) {
    k.push(M([x, top + 0.4, z], 1, [rx, ry, 0]));
    k.add(cyl(0.55, 0.55, 0.16, 10), T.cookie, M([0, 0, 0.0], [1, 1, 0.9]), 0.05);
    for (const [px, pz, r] of [[0, 0.1, 0.22], [-0.27, -0.2, 0.09], [-0.09, -0.32, 0.09], [0.09, -0.32, 0.09], [0.27, -0.2, 0.09]])
      k.add(new THREE.CircleGeometry(r, 7).rotateX(-Math.PI / 2), T.cookieDark, M([px, 0.085, pz], [r === 0.22 ? 1.2 : 1, 1, 1]), 0);
    k.pop();
  }
}
