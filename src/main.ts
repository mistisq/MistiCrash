import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Heightfield, type ContactEquation } from 'cannon-es'
import { createAircraft } from './physics/aircraftBody'
import { createWorld } from './physics/world'
import { atmosphere, sunlight } from './scene/atmosphere'
import { terrain, heights, spacing, half } from './scene/terrain'
import { planeMesh } from './scene/planeMesh'
import { particles } from './scene/particles'
import { soundEngine } from './audio/soundEngine'
import { flightHud } from './ui/flightHud'
import { parts } from './types'

function start() {
  const renderer = new T.WebGLRenderer({ canvas:document.querySelector('canvas')!, antialias:false })
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(57,1,1,20800)
  const render = atmosphere(renderer,scene,camera)
  const updateTerrain = terrain(scene,sunlight)

  const world = createWorld(heights,spacing)
  const ground = world.bodies.find(body => body.shapes[0] instanceof Heightfield)!
  const surface = ground.shapes[0] as Heightfield
  const { meshes,updateDetails } = planeMesh(scene)
  const effects = particles(scene)
  const sound = soundEngine()
  function spawnAircraft() {
    return createAircraft(world,body=>{
      effects.burst(body)
      sound.impact()
    })
  }
  let aircraft = spawnAircraft()
  // Orbit in local space so aircraft motion and shake never feed back into input.
  const view = camera.clone()
  view.position.set(0,13,Math.max(44,43/camera.aspect))
  const orbit = new OrbitControls(view,renderer.domElement)
  orbit.enablePan = false
  orbit.enableDamping = true
  orbit.minDistance = 22
  orbit.maxDistance = Math.max(140,view.position.length())
  orbit.update()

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
  const hud = flightHud(()=>{
    aircraft.dispose()
    aircraft = spawnAircraft()
    effects.clear()
    impact = vibrationTime = 0
    trackImpacts()
  }, () => aircraft,sound)

  const forward = new T.Vector3()
  const dt = 1/120
  let last = performance.now(), remaining = 0
  renderer.setAnimationLoop(now=>{
    const elapsed = Math.min(.1,(now-last)/1000)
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
    for (const part of parts) {
      meshes[part].position.copy(aircraft.bodies[part].position)
      meshes[part].quaternion.copy(aircraft.bodies[part].quaternion)
    }
    updateDetails(hud.paused ? 0 : elapsed,aircraft,effects.burning)
    const {position} = meshes.fuselage
    if (Math.max(Math.abs(position.x),Math.abs(position.z))>half-600 || position.y < -20) {
      hud.restart()
      return
    }
    orbit.update()
    camera.position.copy(position).add(view.position)
    const floor = surface.getHeightAt(camera.position.x-ground.position.x,
      ground.position.z-camera.position.z,true)
    camera.position.y = Math.max(camera.position.y,floor+1)
    camera.lookAt(position)

    if (!hud.paused) {
      vibrationTime += elapsed
      const speed = aircraft.bodies.fuselage.velocity.length()
      const fire = aircraft.active.has('Engine Fire') && !aircraft.crashed
      const shake = Math.min(speed,150)*.00002 + (fire ? .006 : 0) + impact*.045
      camera.rotateX(shake * Math.sin(vibrationTime*83))
      camera.rotateY(shake * .7 * Math.sin(vibrationTime*107))
      impact *= Math.exp(-6*elapsed)
    }
    const local = ground.pointToLocalFrame(aircraft.bodies.fuselage.position)
    forward.set(0,0,-1).applyQuaternion(meshes.fuselage.quaternion)
    hud.update(local.z - surface.getHeightAt(local.x,local.y,true),T.MathUtils.radToDeg(Math.atan2(forward.x,-forward.z)))
    updateTerrain(hud.paused ? 0 : elapsed,position)
    render(position,hud.paused ? 0 : elapsed)
  })
}

try {
  start()
} catch (error) {
  document.querySelector('main')!.textContent = 'Could not start MistiCrash. Check WebGL 2 support and reload.'
  console.error(error)
}
