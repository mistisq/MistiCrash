import { Body, Box, LockConstraint, Vec3, type ContactEquation, type World } from 'cannon-es'
import { parts, type Controls, type Part, type Vector } from '../types'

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
  let speed = 68
  let crashed = false

  for (const part of parts) {
    const { offset, size, mass, parent } = sections[part]
    const body = new Body({
      mass, position: new Vec3(offset[0], 64 + offset[1], 840 + offset[2]),
      velocity: new Vec3(0, 0, -speed), linearDamping: 0,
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
      const impact = Math.abs(contact.getImpactVelocityAlongNormal())
      if (impact > 6 || (body.velocity.length() > 35 && impact > 1)) impacts.add(part)
    })
  }

  function detach(part: Part) {
    const joint = joints.get(part)
    if (!joint) return
    world.removeConstraint(joint)
    joints.delete(part)
    const body = bodies[part]
    body.angularVelocity.set(1, Math.sign(body.position.x - bodies.fuselage.position.x), 2)
    burst(body.position)
  }

  function step(input: Controls, dt: number) {
    const core = bodies.fuselage
    if (!crashed) {
      speed = Math.max(28, Math.min(130, speed + input.throttle * 22 * dt))
      const q = core.quaternion
      const forward = q.vmult(new Vec3(0, 0, -1))
      const right = q.vmult(new Vec3(1, 0, 0))
      const rotation = q.vmult(new Vec3(input.pitch * .58 - forward.y * .55, 0,
        -input.roll * 1.15 - right.y * .95))
      rotation.y += right.y * .55
      const target = forward.scale(speed)
      target.y -= Math.max(0, 46 - speed)
      for (const part of parts) {
        const body = bodies[part]
        const arm = body.position.vsub(core.position)
        body.angularVelocity.copy(rotation)
        body.velocity.copy(target.vadd(rotation.cross(arm)))
        body.force.y += body.mass * 9.81
      }
    }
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
  return { bodies, step, dispose, get crashed() { return crashed }, get broken() { return 5 - joints.size } }
}
