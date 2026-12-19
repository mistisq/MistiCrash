import * as T from 'three'
import { Heightfield } from 'cannon-es'
import { createAircraft } from './physics/aircraftBody'
import { createWorld } from './physics/world'
import { terrain, heights, spacing } from './scene/terrain'
import { planeMesh } from './scene/planeMesh'
import { particles } from './scene/particles'
import { flightHud } from './ui/flightHud'
import { parts } from './types'

function start() {
  const renderer = new T.WebGLRenderer({ canvas:document.querySelector('canvas')!, antialias:true })
  const scene = new T.Scene()
  scene.fog = new T.FogExp2(0xc8e5f4,.00068)
  const sky = new T.Mesh(new T.SphereGeometry(4500,32,24), new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false,
    vertexShader:`
      varying float h;
      void main(){
        h = normalize(position).y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying float h;
      void main(){
        gl_FragColor=vec4(mix(vec3(.79,.91,.98),vec3(.12,.51,.87),smoothstep(-.04,.38,h)),1.);
      }`,
  }))
  const sun = new T.DirectionalLight(0xffe4bd,2.2)
  sun.position.set(-5,7,3)
  scene.add(sky,sun,new T.HemisphereLight(0xeaf6ff,0xb7b4a7,1.65))
  terrain(scene)
  const camera = new T.PerspectiveCamera(57,1,.3,5200)
  function resize() {
    camera.aspect = innerWidth/innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio,2))
    renderer.setSize(innerWidth,innerHeight,false)
  }
  resize()
  window.addEventListener('resize',resize)

  const world = createWorld(heights,spacing)
  const ground = world.bodies.find(body => body.shapes[0] instanceof Heightfield)!
  const surface = ground.shapes[0] as Heightfield
  const meshes = planeMesh(scene)
  const effects = particles(scene)
  let aircraft = createAircraft(world,effects.burst)
  let heading = 0
  const hud = flightHud(()=>{
    aircraft.dispose()
    aircraft = createAircraft(world,effects.burst)
    effects.clear()
    heading = 0
  }, () => aircraft)

  const offset = new T.Vector3()
  const up = new T.Vector3(0,1,0)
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
    const {position,quaternion} = meshes.fuselage
    if (Math.max(Math.abs(position.x),Math.abs(position.z))>2250 || position.y < -20) {
      hud.restart()
      return
    }
    if (!aircraft.crashed) {
      offset.set(0,0,1).applyQuaternion(quaternion)
      heading = Math.atan2(offset.x,offset.z)
    }
    offset.set(0,16,Math.max(44,43/camera.aspect)).applyAxisAngle(up,heading)
    camera.position.copy(position).add(offset)
    camera.lookAt(position.x,position.y+3,position.z)
    sky.position.copy(camera.position)
    const local = ground.pointToLocalFrame(aircraft.bodies.fuselage.position)
    hud.update(local.z - surface.getHeightAt(local.x,local.y,true))
    renderer.render(scene,camera)
  })
}

try {
  start()
} catch (error) {
  document.querySelector('main')!.textContent = 'Could not start MistiCrash. Check WebGL 2 support and reload.'
  console.error(error)
}
