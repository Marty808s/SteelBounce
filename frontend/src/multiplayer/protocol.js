// Síťový protokol: snímek stavu a povely. Kompaktní pole, připravené na JSON/WebSocket.
import { Vector3, Quaternion } from 'three';

const r = (v, k = 1000) => Math.round(v * k) / k;

/** Povel hráče -> síť */
export const encodeCommand = (tick, c) => [tick, r(c.throttle, 100), r(c.steer, 100), c.aim ? [r(c.aim.x, 100), r(c.aim.y, 100), r(c.aim.z, 100)] : 0, (c.fire ? 1 : 0) | (c.brake ? 2 : 0) | (c.repair ? 4 : 0) | (c.shell ? 8 : 0)];
export const decodeCommand = ([tick, throttle, steer, a, f]) => ({ tick, cmd: { throttle, steer, aim: a ? { x: a[0], y: a[1], z: a[2] } : null, fire: !!(f & 1), brake: !!(f & 2), repair: !!(f & 4), shell: f & 8 ? 1 : 0 } });

/** Úplný snímek zápasu (server -> klienti) */
export function encodeSnapshot(match) {
  return {
    t: r(match.time), s: match.state,
    k: match.tanks.map((t) => [t.id, t.pos.toArray().map((v) => r(v)), t.quat.toArray().map((v) => r(v, 1e4)), r(t.yaw, 1e4), r(t.speed, 100), r(t.turretYaw, 1e4), r(t.gunPitch, 1e4), t.hp, r(t.reload, 100), t.alive ? 1 : 0, Object.values(t.modules).map((v) => r(v, 10)), t.shell]),
    b: match.base ? [r(match.base.points, 10), match.base.owner, match.base.open ? 1 : 0] : 0,
    p: match.projectiles.map((p) => [p.id, p.owner, p.pos.toArray().map((v) => r(v)), p.vel.toArray().map((v) => r(v))]),
  };
}
export function applySnapshot(match, snap) {
  match.time = snap.t; match.state = snap.s;
  if (match.base && snap.b) Object.assign(match.base, { points: snap.b[0], owner: snap.b[1], open: !!snap.b[2] });
  for (const [id, pos, q, yaw, speed, ty, gp, hp, rl, alive, mod, shell] of snap.k) {
    const t = match.byId.get(id);
    if (!t) continue;
    const moved = t.pos.x !== pos[0] || t.pos.y !== pos[1] || t.pos.z !== pos[2]
      || t.quat.x !== q[0] || t.quat.y !== q[1] || t.quat.z !== q[2] || t.quat.w !== q[3]
      || t.turretYaw !== ty || t.gunPitch !== gp;
    if (moved) t.savePrev();
    t.pos.fromArray(pos); t.quat.fromArray(q).normalize();
    Object.assign(t, { yaw, speed, turretYaw: ty, gunPitch: gp, hp, reload: rl, alive: !!alive, shell });
    Object.keys(t.modules).forEach((k, i) => { t.modules[k] = mod[i]; });
  }
  match.projectiles = snap.p.map(([id, owner, p, v]) => ({ id, owner, pos: new Vector3(...p), vel: new Vector3(...v), life: 5 }));
}
/** Colyseus stav místnosti -> stejný snímek, jaký umí applySnapshot */
export function stateToSnapshot(state) {
  const players = [...(state.players?.values?.() || [])];
  const shots = [...(state.projectiles?.values?.() || [])];
  return {
    t: state.time, s: state.matchState,
    k: players.map((p) => [p.id, [p.x, p.y, p.z], [p.qx, p.qy, p.qz, p.qw], p.yaw, p.speed, p.turretYaw, p.gunPitch, p.hp, p.reload, p.alive ? 1 : 0, [p.track, p.engine, p.gun], p.shell]),
    b: 0,
    p: shots.map((p) => [p.id, p.owner, [p.x, p.y, p.z], [p.vx, p.vy, p.vz]]),
  };
}

const asVec = (v) => (Array.isArray(v) ? new Vector3(v[0], v[1], v[2]) : v && typeof v === 'object' && 'x' in v ? new Vector3(v.x, v.y, v.z) : v);

/** Události ze serveru zpět na Vector3, které čeká vykreslení */
export function reviveEvent(event) {
  const out = { ...event };
  for (const key of ['pos', 'dir', 'from', 'muzzle']) if (out[key]) out[key] = asVec(out[key]);
  if (Array.isArray(out.normal)) out.normal = { x: out.normal[0], y: out.normal[1], z: out.normal[2] };
  return out;
}

/** Interpolace dvou transformací pro plynulé zobrazení vzdálených tanků */
export function interpolate(a, b, t, outPos = new Vector3(), outQuat = new Quaternion()) {
  outPos.lerpVectors(a.pos, b.pos, t); outQuat.slerpQuaternions(a.quat, b.quat, t);
  return { pos: outPos, quat: outQuat };
}
