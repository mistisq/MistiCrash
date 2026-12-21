import { fleet, wingCenter, cargoPodOffset, type Model } from '../types/fleet'
import { Body, Box, Material, Sphere, LockConstraint, Vec3, type ContactEquation, type World } from 'cannon-es'
import { axleY as designAxle, wheelRadius as designWheel, parts, type Controls, type Failure, type Part, type Vector } from '../types'

export type SkinImpact = { point: Vec3; inward: Vec3; speed: number }

type Section = { offset: Vector; size: Vector; mass: number; parent?: Part }
function layout(model:Model):Record<Part,Section> {
  const {radius,span,wingY,wingZ,engine,engineSize} = fleet[model]
  const width = model==='airliner' ? 3.8 : radius*2
  const chord = {airliner:4,fighter:7,cargo:5.5,business:4,bush:5.4}[model]
  function wing(side:number):Section {
    return {offset:[side*wingCenter(model),wingY,wingZ],size:[span-radius,.65,chord],mass:5,parent:'fuselage'}
  }
  function power(side:number):Section {
    if (model==='bush' && side<0) {
      // A bird strike can shear the propeller off the single nose engine.
      return {offset:[0,-.18,-16.85],size:[6.6,6.6,.48],mass:.55,parent:'fuselage'}
    }
    const underWing = model==='airliner' || model==='cargo'
    return {offset:[side*engine[0],engine[1],engine[2]],size:engineSize,mass:3,
      parent:underWing ? (side<0 ? 'leftWing' : 'rightWing') : 'fuselage'}
  }
  return {
    fuselage:{offset:[0,0,0],size:[width,width,model==='bush' ? 24 : 32],mass:24},
    leftWing:wing(-1),rightWing:wing(1),
    tail:{offset:[0,2,14],size:[3,model==='cargo' ? 9 : 6,5],mass:4,parent:'fuselage'},
    leftEngine:power(-1),rightEngine:power(1),
  }
}

export function createAircraft(world:World, burst:(body:Body)=>void, model:Model='airliner') {
  const design = fleet[model]
  const {scale,cruise} = design
  const sections = layout(model)
  const gearMounts = design.mounts.map(([x,y,z])=>[x*scale,y*scale,z*scale])
  const axleY = designAxle*scale, wheelRadius = designWheel*scale
  const bodies = {} as Record<Part, Body>
  const joints = new Map<Part, LockConstraint>()
  const impacts = new Set<Part>()
  const skinImpacts = new Map<Part, SkinImpact[]>()
  const bodyParts = new Map<Body, Part>()
  let scrapeTime = 0
  const active = new Set<Failure>()
  let thrust = (cruise-design.idle)/(design.max-design.idle)
  let fireTime = 0, charges = 2, discharge = 0
  let fuel = 100, dumping = false, tankDamage = false
  let flapTarget = 0, flaps = 0, airbrake = false, spoilers = 0
  let hydraulic = 1, autoLevel = false, wheelContact = 0
  const fuelMass = 8
  const fullMass = parts.reduce((total,part)=>total+sections[part].mass,0)
  let crashed = false
  let gear = 0, gearTarget = 0, gearBroken = false, snapPending = false
  const wheels = gearMounts.map(()=>{
    const shape = new Sphere(wheelRadius)
    shape.material = new Material({friction:.015})
    return shape
  })
  const looseGear: Body[] = []
  let gForce = 1
  const acceleration = new Vec3()
  const upAxis = new Vec3(0,1,0)

  // Contact offsets and normals are world-oriented. Snapshot them before
  // Cannon recycles the equation or the section spins away from the joint.
  function recordImpact(part: Part, contact: ContactEquation, speed: number, wheel = -1) {
    const body = bodies[part]
    const first = contact.bi === body
    if ((first ? contact.bj : contact.bi).mass || speed < .8) return
    const point = body.vectorToLocalFrame(first ? contact.ri : contact.rj)
    const inward = body.vectorToLocalFrame(contact.ni)
    if (first) inward.negate(inward)
    // A failed strut transfers the strike to its bay. Wheel contacts are
    // reported on the core even when the bay belongs to a wing.
    if (wheel >= 0) {
      const [x,y,z] = gearMounts[wheel]
      if (model==='airliner' || model==='business' || model==='fighter') {
        part = x < 0 ? 'leftWing' : x > 0 ? 'rightWing' : 'fuselage'
      }
      const [dx,dy,dz] = sections[part].offset
      point.set(x-dx*scale,y-dy*scale,z-dz*scale)
    }
    point.scale(1/scale,point)
    const hits = skinImpacts.get(part) ?? []
    // Spread the budget across the contact patch instead of using the first
    // few adjacent triangles from a heightfield.
    const spacing = part === 'fuselage' ? 5 : part.endsWith('Wing') ? 3 : 1.6
    const nearby = hits.find(hit=>hit.point.distanceSquared(point) < spacing*spacing
      && hit.inward.dot(inward) > .8)
    if (nearby) {
      if (nearby.speed < speed) Object.assign(nearby,{point,inward,speed})
    } else if (hits.length < 8) hits.push({point,inward,speed})
    skinImpacts.set(part,hits)
  }

  for (const part of parts) {
    const { offset, size, mass, parent } = sections[part]
    const body = new Body({
      collisionFilterGroup: 2,
      // Close-mounted pods and propeller overlap their own airframe.
      collisionFilterMask:model==='airliner' ? -1 : 1,
      mass:mass*design.mass, position:new Vec3(offset[0]*scale,64+offset[1]*scale,2800+offset[2]*scale),
      velocity: new Vec3(0, 0, -cruise), linearDamping: 0,
      shape: new Box(new Vec3(...size).scale(.5*scale)),
    })
    if (model==='cargo' && part.endsWith('Engine')) {
      const [x,y,z] = cargoPodOffset
      body.addShape(new Box(new Vec3(...size).scale(.5*scale)),new Vec3(Math.sign(offset[0])*x,y,z).scale(scale))
    }
    bodies[part] = body
    bodyParts.set(body,part)
    world.addBody(body)
    if (parent) {
      const joint = new LockConstraint(bodies[parent], body)
      joint.collideConnected = false
      joints.set(part, joint)
      world.addConstraint(joint)
    }
    body.addEventListener('collide', ({ contact }: { contact: ContactEquation }) => {
      const impact = Math.abs(contact.getImpactVelocityAlongNormal())
      const wheel = part === 'fuselage' ? wheels.findIndex(w=>contact.si===w || contact.sj===w) : -1
      if (wheel >= 0) {
        if (impact > 5) {
          recordImpact(part,contact,impact,wheel)
          snapPending = true
          impacts.add(part)
        }
        return
      }
      recordImpact(part,contact,impact)
      if (!connected(part)) return
      if (impact > 6 || (body.velocity.length() > 35 && impact > 1)) impacts.add(part)
    })
  }

  function toggleGear() {
    if (!gearBroken && !crashed) gearTarget = 1-gearTarget
  }

  function moveGear(dt:number) {
    if (gearBroken || gear === gearTarget) return
    const core = bodies.fuselage
    if (gear === 1) for (const wheel of wheels) core.removeShape(wheel)
    gear = Math.max(0,Math.min(1,gear + (gearTarget ? dt : -dt)/1.4))
    if (gear === 1) gearMounts.forEach(([x,,z],i)=>{
      core.addShape(wheels[i],new Vec3(x,axleY,z))
    })
  }

  function snapGear() {
    if (gearBroken) return
    gearBroken = true
    const core = bodies.fuselage
    if (gear === 1) for (const wheel of wheels) core.removeShape(wheel)
    if (gear > 0) for (const [x,,z] of gearMounts) {
      const wheel = new Body({
        mass:.6*design.mass, shape:new Sphere(wheelRadius), collisionFilterGroup:2, collisionFilterMask:1,
        position:core.pointToWorldFrame(new Vec3(x,axleY,z)), quaternion:core.quaternion,
        velocity:core.velocity.vadd(new Vec3(x,-3,0)),angularVelocity:new Vec3(6,x,3),
      })
      looseGear.push(wheel)
      world.addBody(wheel)
    }
    gearTarget = gear = 0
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
    if (model==='bush' && part==='rightEngine') detach('leftEngine')
    if (part === 'leftWing' || part === 'rightWing' || part === 'tail') {
      active.add('Hydraulic Failure')
      autoLevel = false
    }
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
    burst(body)
  }

  function canTrigger(failure: Failure) {
    if (crashed || active.has(failure)) return false
    switch (failure) {
      case 'Engine Fire': return fuel > 0 && connected('rightEngine')
      case 'Bird Strike': return connected('leftEngine')
      case 'Left Wing Snap': return connected('leftWing')
      case 'Tail Snap': return connected('tail')
      case 'Gear Failure': return !gearBroken
      case 'Fuel Explosion': return fuel > 0
      case 'Hydraulic Failure':
      case 'Nose Dive': return true
    }
  }

  function trigger(failure: Failure) {
    if (!canTrigger(failure)) return
    active.add(failure)
    switch (failure) {
      case 'Engine Fire': burst(bodies.rightEngine); break
      case 'Gear Failure': snapGear(); break
      case 'Nose Dive': autoLevel = false; break
      case 'Fuel Explosion':
        fuel = 0
        crashed = true
        burst(bodies.fuselage)
        snapGear()
        for (const child of joints.keys()) detach(child)
        break
      case 'Bird Strike': detach('leftEngine'); break
      case 'Left Wing Snap': detach('leftWing'); break
      case 'Tail Snap': detach('tail'); break
    }
  }

  function extinguish() {
    if (crashed || !charges || !active.delete('Engine Fire')) return
    charges--
    discharge = .85
    fireTime = 0
  }

  function canLevel() {
    return !crashed && !active.has('Nose Dive') && connected('tail') &&
      connected('leftWing') && connected('rightWing')
  }

  function updateSystems(dt:number) {
    discharge = Math.max(0,discharge-dt)
    if (active.has('Engine Fire')) {
      fireTime += dt
      if (fireTime >= 3) tankDamage = true
      if (fireTime >= 6) active.add('Hydraulic Failure')
    }
    if (active.has('Hydraulic Failure')) hydraulic = Math.max(.17,hydraulic-dt*.55)
    const travel = hydraulic*dt
    flaps += Math.max(-18*travel,Math.min(18*travel,flapTarget-flaps))
    spoilers += Math.max(-2.5*travel,Math.min(2.5*travel,Number(airbrake)-spoilers))

    // Fuel is part of the loaded fuselage mass. Update inertia in small increments.
    const leaks = Number(!connected('leftWing')) + Number(tankDamage || !connected('rightWing'))
    const burn = thrust*.32 + leaks*1.8 + (dumping ? 4 : 0)
    fuel = Math.max(0,fuel-burn*dt)
    if (!fuel) {
      dumping = false
      thrust = 0
      active.delete('Engine Fire')
    }
    const core = bodies.fuselage
    const mass = (sections.fuselage.mass - fuelMass*(1-fuel/100))*design.mass
    if (Math.abs(core.mass-mass) >= .01 || (!fuel && core.mass !== mass)) {
      core.mass = mass
      core.updateMassProperties()
    }
  }

  function wingLoading() {
    return 1 - fuelMass*(1-fuel/100)/fullMass
  }

  function liftFactor() {
    return (1 + .6*flaps/30)*(1-.58*spoilers)/wingLoading()
  }

  function fly(input: Controls, dt: number) {
    if (input.pitch || input.roll) autoLevel = false
    thrust = Math.max(0, Math.min(1, thrust + input.throttle * .22 * dt))
    updateSystems(dt)
    const core = bodies.fuselage
    const q = core.quaternion
    const forward = q.vmult(new Vec3(0, 0, -1))
    const right = q.vmult(new Vec3(1, 0, 0))
    const up = q.vmult(new Vec3(0, 1, 0))
    const airspeed = Math.max(0, core.velocity.dot(forward))
    const pressure = (airspeed / cruise) ** 2
    const left = Number(connected('leftWing'))
    const rightWing = Number(connected('rightWing'))
    const area = (left + rightWing) / 2
    const tail = connected('tail')
    const port = Number(connected('leftEngine'))
    const starboard = Math.max(0, 1 - fireTime / 2) * Number(connected('rightEngine'))
    const power = model==='bush' ? 2*port*starboard : port+starboard
    const asymmetry = model==='bush' ? 0 : (starboard - port) * (.3 + thrust)

    // Trim against vertical airflow, with a pressure-limited lift ceiling.
    const braking = gear === 1 && wheelContact > 0 && airbrake
    const flap = flaps/30
    const trim = 9.81 + 1.4*flap - 2*core.velocity.dot(up)
    const lift = area*Math.max(-8,Math.min(design.lift*pressure*liftFactor(),
      trim*(1-spoilers*(braking ? .94 : .55))))
    const targetSpeed = design.idle + (design.max-design.idle)*thrust*power/2
    const drag = pressure*(2.6*flap + 12*spoilers)
    let drive = fuel ? (targetSpeed-airspeed)*design.acceleration : -2.6*pressure
    drive = (drive-drag)/wingLoading()
    if (braking) {
      // Weight on wheels enables braking. Fade reverse thrust below taxi speeds.
      const reverse = fuel ? 1.65*power*Math.min(1,airspeed/20) : 0
      drive = -Math.min(airspeed/dt,4.8+reverse+drag*.25)
    }
    const acceleration = up.scale(lift)
    acceleration.addScaledVector(-core.velocity.dot(right) * (tail ? 2 : .4), right, acceleration)
    acceleration.addScaledVector(drive,forward,acceleration)

    const pitchCommand = autoLevel ? -1.65*Math.asin(Math.max(-1,Math.min(1,forward.y))) :
      tail ? input.pitch*design.pitch-forward.y*.55 : input.pitch*.12-forward.y*.48
    const pitch = active.has('Nose Dive') ? -.95-forward.y*1.05 :
      hydraulic*pitchCommand - (tail ? 0 : .36)
    const bank = autoLevel ? 1.85*Math.atan2(right.y,up.y) : input.roll*design.roll+right.y*.95
    const roll = (rightWing-left)*Math.min(1.6,pressure)*1.55 + asymmetry*.32 - area*bank*hydraulic
    const rotation = q.vmult(new Vec3(pitch, asymmetry*.22, roll))
    rotation.y += right.y*.55*area
    core.angularVelocity.lerp(rotation,1-Math.exp(-design.response*hydraulic*dt),rotation)
    for (const part of parts) {
      if (!connected(part)) continue
      const body = bodies[part]
      body.angularVelocity.copy(rotation)
      body.force.addScaledVector(body.mass, acceleration, body.force)
    }
  }

  function step(input: Controls, dt: number) {
    const core = bodies.fuselage
    moveGear(dt)
    if (!crashed) fly(input, dt)
    acceleration.copy(core.velocity)
    world.step(dt)
    // The collide event only fires on first contact. Sample fast skids
    // separately, including detached sections, without scoring wheel roll.
    scrapeTime += dt
    if (scrapeTime >= .16) {
      scrapeTime = 0
      for (const contact of world.contacts) {
        const body = contact.bi.mass ? contact.bi : contact.bj
        const part = bodyParts.get(body)
        if (!part || wheels.some(w=>contact.si===w || contact.sj===w)) continue
        const speed = body.velocity.length()
        if (speed > 8) recordImpact(part,contact,Math.min(4,speed*.1))
      }
    }
    // A short grace period bridges intermittent rolling contacts between steps.
    wheelContact = Math.max(0,wheelContact-dt)
    if (gear === 1 && world.contacts.some(c=>wheels.some(w=>c.si===w || c.sj===w))) {
      wheelContact = .12
    }
    // Specific force along the aircraft's vertical axis, including gravity compensation.
    core.velocity.vsub(acceleration,acceleration)
    acceleration.scale(1/dt,acceleration)
    acceleration.vsub(world.gravity,acceleration)
    const load = acceleration.dot(core.quaternion.vmult(upAxis))/9.81
    gForce += (load-gForce)*(1-Math.exp(-12*dt))
    if (snapPending) {
      snapGear()
      snapPending = false
    }
    for (const part of impacts) {
      if (!crashed) burst(bodies.fuselage)
      crashed = true
      if (gear > 0) snapGear()
      if (part === 'fuselage') {
        for (const child of joints.keys()) detach(child)
      } else detach(part)
    }
    impacts.clear()
  }

  function dispose() {
    for (const joint of joints.values()) world.removeConstraint(joint)
    for (const wheel of looseGear) world.removeBody(wheel)
    for (const body of Object.values(bodies)) world.removeBody(body)
  }
  return {
    model, bodies, step, dispose, trigger, canTrigger, toggleGear, looseGear, connected, skinImpacts,
    cycleFlaps() { if (!crashed) flapTarget = (flapTarget+15)%45 },
    toggleAirbrake() { if (!crashed) airbrake = !airbrake },
    toggleDump() { if (!crashed && fuel) dumping = !dumping },
    toggleLevel() { if (canLevel()) autoLevel = !autoLevel },
    extinguish,
    get flapTarget() { return flapTarget },
    get flaps() { return flaps },
    get airbrake() { return airbrake },
    get spoilers() { return spoilers },
    get surfacesMoving() { return !crashed && (flaps !== flapTarget || spoilers !== Number(airbrake)) },
    get onGround() { return gear === 1 && wheelContact > 0 },
    get stallSpeed() { return cruise*Math.sqrt(9.81/(design.lift*liftFactor())) },
    get fuel() { return fuel },
    get dumping() { return !crashed && dumping },
    get leftLeak() { return !crashed && fuel > 0 && !connected('leftWing') },
    get rightLeak() { return !crashed && fuel > 0 && (tankDamage || !connected('rightWing')) },
    get charges() { return charges },
    get discharging() { return discharge > 0 && !crashed },
    get hydraulic() { return hydraulic },
    get autoLevel() { return autoLevel && !crashed },
    get canLevel() { return canLevel() },
    get gear() { return gear },
    get gearMoving() { return gear !== gearTarget },
    get gearBroken() { return gearBroken },
    get gForce() { return gForce },
    active: active as ReadonlySet<Failure>,
    get thrust() { return thrust },
    set thrust(value: number) { thrust = fuel ? Math.max(0, Math.min(1, value)) : 0 },
    get crashed() { return crashed },
    get broken() { return parts.filter(part => !connected(part)).length },
  }
}
