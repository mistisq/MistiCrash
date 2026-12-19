import * as T from 'three'
import type { Body, Vec3, World } from 'cannon-es'
import type { createAircraft } from '../physics/aircraftBody'

type Aircraft = ReturnType<typeof createAircraft>
type Kind = 'burst' | 'fire' | 'smoke' | 'spark'

export function particles(scene: T.Scene) {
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
  const burning = new Set<Body>()
  let index = 0
  let ticks = 0

  function spawn(kind: Kind, point: Vec3 | T.Vector3, duration: number, size: number, color: number) {
    const p = pool[index++ % pool.length]
    p.kind = kind
    p.position.copy(point)
    p.color.setHex(color)
    p.duration = p.life = duration
    p.size = size
    return p.velocity
  }

  function burst(point: Vec3) {
    for (let i=0; i<20; i++) {
      const velocity = spawn('burst',point,1 + Math.random(),1,[0xff7226,0xffcf61,0x46505a][i%3])
      velocity.randomDirection().multiplyScalar(18)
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
    if (ticks % 6 === 0) {
      origin.y += 2
      const velocity = spawn('smoke',origin,2 + Math.random(),size*2.4,
        Math.random() < .5 ? 0x101114 : 0x252528)
      velocity.randomDirection().multiplyScalar(2)
      velocity.y += 9
      velocity.x += 3
    }
  }

  // Read contacts after each fixed step, including sustained sliding contacts.
  function emit(plane: Aircraft, world: World) {
    ticks++
    const { fuselage, leftEngine, rightEngine } = plane.bodies
    if (plane.active.has('Engine Fire')) burning.add(rightEngine)
    if (plane.active.has('Bird Strike')) burning.add(leftEngine)
    if (plane.crashed) burning.add(fuselage)
    let sparks = 0
    for (const contact of world.contacts) {
      const { bi, bj, ni } = contact
      if (bi.mass && bj.mass) continue
      const body = bi.mass ? bi : bj
      const offset = bi.mass ? contact.ri : contact.rj
      const velocity = body.angularVelocity.cross(offset).vadd(body.velocity)
      const tangent = velocity.vsub(ni.scale(velocity.dot(ni)))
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
    batch.count = 0
    for (const p of pool) {
      p.life -= dt
      if (p.life <= 0) continue
      p.position.addScaledVector(p.velocity,dt)
      if (p.kind === 'burst' || p.kind === 'spark') p.velocity.y -= 18*dt
      const remaining = p.life / p.duration
      const scale = p.kind === 'smoke' ? Math.min(1.5-remaining,remaining*5) : Math.sqrt(remaining)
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
    for (const p of pool) p.life = 0
    batch.count = ticks = index = 0
  }
  return { burst, emit, update, clear }
}
