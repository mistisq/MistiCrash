import * as T from 'three'
import { flightCamera } from './scene/flightCamera'
import { Vec3, Heightfield, type ContactEquation } from 'cannon-es'
import { createAircraft } from './physics/aircraftBody'
import { createWorld } from './physics/world'
import { atmosphere, sunlight } from './scene/atmosphere'
import { terrain, heights, spacing, half } from './scene/terrain'
import { planeMesh } from './scene/planeMesh'
import { particles } from './scene/particles'
import { soundEngine } from './audio/soundEngine'
import { flightHud } from './ui/flightHud'
import { parts } from './types'
import type { Model } from './types/fleet'

function start() {
  const renderer = new T.WebGLRenderer({ canvas:document.querySelector('canvas')!, antialias:false })
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(57,1,1,20800)
  const render = atmosphere(renderer,scene,camera)
  const updateTerrain = terrain(scene,sunlight)

  const world = createWorld(heights,spacing)
  const ground = world.bodies.find(body => body.shapes[0] instanceof Heightfield)!
  const surface = ground.shapes[0] as Heightfield
  let model:Model = 'airliner'
  let visual = planeMesh(scene,model)
  const effects = particles(scene)
  const sound = soundEngine()
  function spawnAircraft() {
    return createAircraft(world,body=>{
      effects.burst(body)
      sound.impact()
    },model)
  }
  let aircraft = spawnAircraft()
  let view = flightCamera(camera,renderer.domElement,visual.meshes.fuselage,surface,model)
  const local = new Vec3()
  const nextRotation = new T.Quaternion()

  let impact = 0
  let vibrationTime = 0
  function trackImpacts() {
    for (const part of parts) {
      aircraft.bodies[part].addEventListener('collide',({ body,contact }: {
        body: typeof ground
        contact: ContactEquation
      })=>{
        if (body.mass || (aircraft.crashed && part !== 'fuselage')) return
        const speed = Math.abs(contact.getImpactVelocityAlongNormal())
        if (speed>4) sound.impact()
        impact = Math.max(impact,Math.min(1,speed/30))
      })
    }
  }
  trackImpacts()
  const hud = flightHud((selection=model)=>{
    aircraft.dispose()
    if (selection!==model) {
      view.dispose()
      visual.dispose()
      model = selection
      visual = planeMesh(scene,model)
      view = flightCamera(camera,renderer.domElement,visual.meshes.fuselage,surface,model)
    }
    remaining = 0
    aircraft = spawnAircraft()
    effects.clear()
    impact = vibrationTime = 0
    trackImpacts()
  }, () => aircraft,sound)

  const forward = new T.Vector3()
  const dt = 1/120
  let last = performance.now(), remaining = 0
  renderer.setAnimationLoop(now=>{
    const seconds = Math.max(0,(now-last)/1000)
    const elapsed = hud.paused ? 0 : Math.min(.1,seconds)*hud.timeScale
    last = now
    if (!hud.paused) {
      remaining += elapsed
      const controls = hud.controls()
      while (remaining >= dt) {
        aircraft.step(controls,dt)
        effects.emit(aircraft,world)
        remaining -= dt
      }
      effects.update(elapsed)
    }
    const {meshes,updateDetails} = visual
    for (const part of parts) {
      const mesh = meshes[part], body = aircraft.bodies[part]
      // Interpolate between fixed steps for smooth quarter-speed playback.
      mesh.position.copy(body.previousPosition).lerp(body.position,remaining/dt)
      mesh.quaternion.copy(body.previousQuaternion).slerp(nextRotation.copy(body.quaternion),remaining/dt)
    }
    updateDetails(elapsed,aircraft,effects.burning)
    const {position} = meshes.fuselage
    if (Math.max(Math.abs(position.x),Math.abs(position.z))>half-600 || position.y < -20) {
      hud.restart()
      return
    }
    view.update(hud.cameraMode,seconds)

    if (!hud.paused) {
      vibrationTime += elapsed
      const speed = aircraft.bodies.fuselage.velocity.length()
      const fire = aircraft.active.has('Engine Fire') && !aircraft.crashed
      const shake = Math.min(speed,150)*.00002 + (fire ? .006 : 0) + impact*.045
      camera.rotateX(shake * Math.sin(vibrationTime*83))
      camera.rotateY(shake * .7 * Math.sin(vibrationTime*107))
      impact *= Math.exp(-6*elapsed)
    }
    ground.pointToLocalFrame(aircraft.bodies.fuselage.position,local)
    forward.set(0,0,-1).applyQuaternion(meshes.fuselage.quaternion)
    hud.update(local.z - surface.getHeightAt(local.x,local.y,true),T.MathUtils.radToDeg(Math.atan2(forward.x,-forward.z)))
    updateTerrain(elapsed,position)
    render(position,elapsed)
  })
}

try {
  start()
} catch (error) {
  document.querySelector('main')!.textContent = 'Could not start MistiCrash. Check WebGL 2 support and reload.'
  console.error(error)
}
