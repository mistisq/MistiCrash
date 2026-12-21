import * as T from 'three'
import { type Body, Vec3, type World } from 'cannon-es'
import { fleet, wingCenter } from '../types/fleet'
import { debris } from './debris'
import { smoke } from './smoke'
import type { createAircraft } from '../physics/aircraftBody'

type Aircraft = ReturnType<typeof createAircraft>
type Kind = 'burst' | 'fire' | 'spark'

export function particles(scene: T.Scene) {
  const fragments = debris(scene)
  const trail = smoke(scene)
  const vapor = smoke(scene,true)
  // Keep the light count constant to avoid recompiling materials during a crash.
  const flashes = Array.from({length:2},()=>{
    const light = new T.PointLight(0xff8c35,0,42)
    scene.add(light)
    return light
  })
  const pool = Array.from({ length: 640 }, () => ({
    position: new T.Vector3(), velocity: new T.Vector3(), color: new T.Color(),
    life: 0, duration: 0, size: 0, kind: 'burst' as Kind,
  }))
  const batch = new T.InstancedMesh(new T.IcosahedronGeometry(1), new T.MeshBasicMaterial(), pool.length)
  batch.frustumCulled = false
  batch.count = 0
  scene.add(batch)
  const transform = new T.Object3D()
  const origin = new T.Vector3()
  const slide = new T.Vector3()
  const velocity = new Vec3(), tangent = new Vec3()
  const burning = new Set<Body>()
  let index = 0
  let ticks = 0

  function spawn(kind: Kind, point: Vec3 | T.Vector3, duration: number, size: number, color: number) {
    const p = pool[index++ % pool.length]
    p.kind = kind
    p.position.copy(point)
    p.color.setHex(color).multiplyScalar(kind === 'burst' ? 5 : 2.8)
    p.duration = p.life = duration
    p.size = size
    return p.velocity
  }

  function burst(body: Body) {
    burning.add(body)
    fragments.scatter(body)
    const point = body.position
    const flash = flashes[0].intensity <= flashes[1].intensity ? flashes[0] : flashes[1]
    flash.position.copy(point)
    flash.position.y += 3
    flash.intensity = 3400
    origin.copy(point)
    trail.emit(origin,1.5)
    slide.copy(body.velocity)
    for (let i=0; i<20; i++) {
      const velocity = spawn('burst',point,.4 + Math.random()*.5,1 + Math.random()*1.6,[0xff5315,0xffad26,0xfff4b1][i%3])
      velocity.randomDirection().multiplyScalar(15).addScaledVector(slide,.4)
      velocity.y += 12
    }
  }

  function burn(body: Body, fuselage: boolean) {
    const size = fuselage ? 1.8 : 1
    origin.copy(body.position)
    origin.y += size * .8
    for (let i=0; i<2; i++) {
      const velocity = spawn('fire',origin,.3 + Math.random()*.35,size*(1 + Math.random()*.7),
        i ? 0xff5214 : 0xffcf36)
      velocity.randomDirection().multiplyScalar(4)
      velocity.y += 8
    }
    // Slow wreckage needs fewer overlapping plumes than a fast-moving engine.
    const interval = body.velocity.lengthSquared() < 900 ? 18 : 6
    if (ticks % interval === 0) {
      origin.y += 2
      trail.emit(origin,size)
    }
  }

  function flightTrails(plane:Aircraft) {
    const { fuselage,leftWing,rightWing } = plane.bodies
    const {scale,span,wingY,wingZ,radius} = fleet[plane.model]
    if (plane.leftLeak) vapor.emit(origin.set(-radius,wingY,wingZ).multiplyScalar(scale).applyQuaternion(fuselage.quaternion).add(fuselage.position),1.4,5)
    if (plane.rightLeak) vapor.emit(origin.set(6,wingY,wingZ-2).multiplyScalar(scale).applyQuaternion(fuselage.quaternion).add(fuselage.position),1.4,5)
    const highLoad = Math.abs(plane.gForce)>1.65 && !plane.onGround
    if (!highLoad && !plane.dumping) return
    for (const wing of [leftWing,rightWing]) {
      const side = wing === leftWing ? -1 : 1
      const tip = span-wingCenter(plane.model)
      const z = plane.model==='bush' ? 1 : plane.model==='cargo' ? 3 : 4
      if (highLoad) vapor.emit(origin.set(side*tip,0,z).multiplyScalar(scale).applyQuaternion(wing.quaternion).add(wing.position),1)
      if (plane.dumping) vapor.emit(origin.set(side*tip*.5,-.2,z).multiplyScalar(scale).applyQuaternion(wing.quaternion).add(wing.position),1.3,3)
    }
  }

  // Read contacts after each fixed step, including sustained sliding contacts.
  function emit(plane: Aircraft, world: World) {
    ticks++
    const { fuselage, leftEngine, rightEngine } = plane.bodies
    if (!plane.crashed) {
      if (!plane.active.has('Engine Fire')) burning.delete(rightEngine)
      flightTrails(plane)
    }
    let sparks = 0
    for (const contact of world.contacts) {
      const { bi, bj, ni } = contact
      if (bi.mass && bj.mass) continue
      const body = bi.mass ? bi : bj
      const offset = bi.mass ? contact.ri : contact.rj
      body.angularVelocity.cross(offset,velocity)
      velocity.vadd(body.velocity,velocity)
      velocity.addScaledVector(-velocity.dot(ni),ni,tangent)
      if ((body === leftEngine || body === rightEngine) && (plane.crashed || velocity.length() > 6)) {
        burning.add(body)
      }
      if (ticks % 2 || sparks >= 4 || tangent.lengthSquared() < 9) continue
      origin.copy(body.position).add(offset)
      origin.y += .25
      for (let i=0; i<2; i++) {
        const v = spawn('spark',origin,.25 + Math.random()*.3,.13,i ? 0xffad29 : 0xfff3b0)
        v.randomDirection().multiplyScalar(6).addScaledVector(slide.copy(tangent),-.25)
        v.y = Math.abs(v.y) + 3
        sparks++
      }
    }
    if (ticks % 3 === 0) for (const body of burning) burn(body,body === fuselage)
  }

  function update(dt: number) {
    fragments.update(dt)
    trail.update(dt)
    vapor.update(dt)
    for (const light of flashes) light.intensity *= Math.exp(-12*dt)
    batch.count = 0
    for (const p of pool) {
      p.life -= dt
      if (p.life <= 0) continue
      p.position.addScaledVector(p.velocity,dt)
      if (p.kind === 'burst' || p.kind === 'spark') p.velocity.y -= 18*dt
      const remaining = p.life / p.duration
      const scale = Math.sqrt(remaining)
      transform.position.copy(p.position)
      transform.scale.setScalar(p.size*scale)
      transform.quaternion.identity()
      if (p.kind === 'spark') {
        transform.lookAt(origin.copy(p.position).add(p.velocity))
        transform.scale.z *= 6
      }
      transform.updateMatrix()
      batch.setMatrixAt(batch.count,transform.matrix)
      batch.setColorAt(batch.count++,p.color)
    }
    batch.instanceMatrix.needsUpdate = true
    if (batch.instanceColor) batch.instanceColor.needsUpdate = true
  }

  function clear() {
    burning.clear()
    fragments.clear()
    trail.clear()
    vapor.clear()
    for (const light of flashes) light.intensity = 0
    for (const p of pool) p.life = 0
    batch.count = ticks = index = 0
  }
  return { burst, emit, update, clear, burning }
}
