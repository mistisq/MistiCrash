import { Body, Box, LockConstraint, Vec3, type ContactEquation, type World } from 'cannon-es'
import { parts, type Controls, type Failure, type Part, type Vector } from '../types'

type Section = { offset: Vector; size: Vector; mass: number; parent?: Part }
const sections: Record<Part, Section> = {
  fuselage: { offset: [0,0,0], size: [3.8,3.8,32], mass: 24 },
  leftWing: { offset: [-10,0,1], size: [16,.65,4], mass: 5, parent: 'fuselage' },
  rightWing: { offset: [10,0,1], size: [16,.65,4], mass: 5, parent: 'fuselage' },
  tail: { offset: [0,2,14], size: [3,6,5], mass: 4, parent: 'fuselage' },
  leftEngine: { offset: [-7,-1.8,-2], size: [2.5,2.5,4], mass: 3, parent: 'leftWing' },
  rightEngine: { offset: [7,-1.8,-2], size: [2.5,2.5,4], mass: 3, parent: 'rightWing' },
}

export function createAircraft(world: World, burst: (point: Vec3) => void) {
  const bodies = {} as Record<Part, Body>
  const joints = new Map<Part, LockConstraint>()
  const impacts = new Set<Part>()
  const active = new Set<Failure>()
  let thrust = .4
  let fireTime = 0
  let crashed = false

  for (const part of parts) {
    const { offset, size, mass, parent } = sections[part]
    const body = new Body({
      collisionFilterGroup: 2,
      mass, position: new Vec3(offset[0], 64 + offset[1], 840 + offset[2]),
      velocity: new Vec3(0, 0, -68), linearDamping: 0,
      shape: new Box(new Vec3(...size).scale(.5)),
    })
    bodies[part] = body
    world.addBody(body)
    if (parent) {
      const joint = new LockConstraint(bodies[parent], body)
      joint.collideConnected = false
      joints.set(part, joint)
      world.addConstraint(joint)
    }
    body.addEventListener('collide', ({ contact }: { contact: ContactEquation }) => {
      if (!connected(part)) return
      const impact = Math.abs(contact.getImpactVelocityAlongNormal())
      if (impact > 6 || (body.velocity.length() > 35 && impact > 1)) impacts.add(part)
    })
  }

  // An engine can still be bolted to a wing that has left the aircraft.
  function connected(part: Part): boolean {
    const parent = sections[part].parent
    return !parent || (joints.has(part) && connected(parent))
  }

  function detach(part: Part) {
    const joint = joints.get(part)
    if (!joint) return
    world.removeConstraint(joint)
    joints.delete(part)
    const body = bodies[part]
    if (crashed) {
      body.angularVelocity.set(1, Math.sign(body.position.x - bodies.fuselage.position.x), 2)
    } else {
      // Joined colliders overlap at the root. Avoid a second impact on separation.
      for (const piece of parts) {
        if (!connected(piece)) bodies[piece].collisionFilterMask = 1
      }
      const side = Math.sign(sections[part].offset[0])
      const impulse = new Vec3(side * 5, -2, part === 'tail' ? 9 : 3)
      body.applyLocalImpulse(impulse.scale(body.mass))
      body.angularVelocity.set(.6, side * .25, -side)
      body.linearDamping = .12
    }
    burst(body.position)
  }

  function canTrigger(failure: Failure) {
    if (crashed || active.has(failure)) return false
    switch (failure) {
      case 'Engine Fire': return connected('rightEngine')
      case 'Bird Strike': return connected('leftEngine')
      case 'Detach Left Wing': return connected('leftWing')
      case 'Detach Tail': return connected('tail')
      case 'Nose Dive': return true
    }
  }

  function trigger(failure: Failure) {
    if (!canTrigger(failure)) return
    active.add(failure)
    switch (failure) {
      case 'Engine Fire': burst(bodies.rightEngine.position); break
      case 'Bird Strike': detach('leftEngine'); break
      case 'Detach Left Wing': detach('leftWing'); break
      case 'Detach Tail': detach('tail'); break
    }
  }

  function fly(input: Controls, dt: number) {
    thrust = Math.max(0, Math.min(1, thrust + input.throttle * .22 * dt))
    const core = bodies.fuselage
    const q = core.quaternion
    const forward = q.vmult(new Vec3(0, 0, -1))
    const right = q.vmult(new Vec3(1, 0, 0))
    const up = q.vmult(new Vec3(0, 1, 0))
    const airspeed = Math.max(0, core.velocity.dot(forward))
    const pressure = (airspeed / 68) ** 2
    const left = Number(connected('leftWing'))
    const rightWing = Number(connected('rightWing'))
    const area = (left + rightWing) / 2
    const tail = connected('tail')
    if (active.has('Engine Fire')) fireTime += dt
    const port = Number(connected('leftEngine'))
    const starboard = Math.max(0, 1 - fireTime / 2) * Number(connected('rightEngine'))
    const asymmetry = (starboard - port) * (.3 + thrust)

    // Trim at cruise. Limit lift at low airspeed and with reduced wing area.
    const lift = area * Math.max(-8, Math.min(22 * pressure, 9.81 - 2 * core.velocity.dot(up)))
    const targetSpeed = 28 + 50 * thrust * (port + starboard)
    const acceleration = up.scale(lift)
    acceleration.addScaledVector(-core.velocity.dot(right) * (tail ? 2 : .4), right, acceleration)
    acceleration.addScaledVector((targetSpeed - airspeed) * .55, forward, acceleration)

    // Roll toward the missing wing. Loss of the stabilizer reduces pitch authority.
    const pitch = active.has('Nose Dive') ? -.95 - forward.y * 1.05 :
      tail ? input.pitch * .58 - forward.y * .55 : input.pitch * .12 - .36 - forward.y * .48
    const roll = (rightWing - left) * Math.min(1.6, pressure) * 1.55 + asymmetry * .32
      - area * (input.roll * 1.15 + right.y * .95)
    const rotation = q.vmult(new Vec3(pitch, asymmetry * .22, roll))
    rotation.y += right.y * .55 * area
    core.angularVelocity.lerp(rotation, 1 - Math.exp(-5 * dt), rotation)
    for (const part of parts) {
      if (!connected(part)) continue
      const body = bodies[part]
      body.angularVelocity.copy(rotation)
      body.force.addScaledVector(body.mass, acceleration, body.force)
    }
  }

  function step(input: Controls, dt: number) {
    if (!crashed) fly(input, dt)
    world.step(dt)
    for (const part of impacts) {
      if (!crashed) burst(bodies[part].position)
      crashed = true
      if (part === 'fuselage') {
        for (const child of joints.keys()) detach(child)
      } else detach(part)
    }
    impacts.clear()
  }

  function dispose() {
    for (const joint of joints.values()) world.removeConstraint(joint)
    for (const body of Object.values(bodies)) world.removeBody(body)
  }
  return {
    bodies, step, dispose, trigger, canTrigger,
    active: active as ReadonlySet<Failure>,
    get thrust() { return thrust },
    set thrust(value: number) { thrust = Math.max(0, Math.min(1, value)) },
    get crashed() { return crashed },
    get broken() { return parts.filter(part => !connected(part)).length },
  }
}
