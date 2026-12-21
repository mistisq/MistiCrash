import { fleet, type Model } from '../types/fleet'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Heightfield } from 'cannon-es'
import { half } from './terrain'

export const cameraModes = ['Chase','Cockpit','Wing'] as const
type Mode = typeof cameraModes[number]

export function flightCamera(camera:T.PerspectiveCamera,canvas:HTMLCanvasElement,core:T.Group,surface:Heightfield,model:Model) {
  const design = fleet[model]
  // Keep orbit input isolated from camera transitions and impact shake.
  const view = camera.clone()
  view.position.set(0,13,Math.max(44,43/camera.aspect))
  const orbit = new OrbitControls(view,canvas)
  orbit.enablePan = false
  orbit.enableDamping = true
  orbit.minDistance = 22
  orbit.maxDistance = Math.max(140,view.position.length())
  orbit.update()

  const eye = new T.Vector3()
  const target = new T.Vector3()
  const up = new T.Vector3()
  const look = new T.Matrix4()
  const rotation = new T.Quaternion()
  const previous = new T.Vector3()
  const previousRotation = new T.Quaternion()
  const offset = new T.Vector3()
  const orientation = new T.Quaternion()
  let mode:Mode = 'Chase', progress = 1
  // The shell and glass are front-sided. From inside, the existing frame
  // geometry surrounds the view and the glare shield masks the lower nose.
  const shield = new T.Mesh(new T.BoxGeometry(3,.42,.66),new T.MeshLambertMaterial({color:0x18232c}))
  shield.position.set(0,design.eye[1]-.45,design.eye[2]-.75)
  shield.visible = false
  core.add(shield)

  function update(next:Mode,seconds:number) {
    if (next!==mode) {
      previous.copy(offset)
      previousRotation.copy(orientation)
      progress = 0
      mode = next
      orbit.enabled = mode==='Chase'
    }
    if (mode==='Chase') {
      orbit.update()
      eye.copy(view.position).multiplyScalar(design.scale*Math.max(1,design.span/18))
      const floor = surface.getHeightAt(core.position.x+eye.x+half,half-core.position.z-eye.z,true)
      eye.y = Math.max(eye.y,floor+1-core.position.y)
      target.set(0,0,0)
      up.set(0,1,0)
    } else {
      if (mode==='Cockpit') {
        eye.set(...design.eye)
        target.set(eye.x,eye.y-.06,eye.z-1.75)
      } else {
        // Remain on the airframe so a departing starboard wing stays in view.
        target.set(...design.engine)
        target.y += .45
        if (model==='fighter') {
          target.z = 12
          eye.set(9,2,19)
        } else eye.set(target.x+7,target.y+2.35,target.z-6)
        if (camera.aspect<.8) eye.lerp(target,1-.8/camera.aspect)
      }
      eye.multiplyScalar(design.scale).applyQuaternion(core.quaternion)
      target.multiplyScalar(design.scale).applyQuaternion(core.quaternion)
      up.set(0,1,0).applyQuaternion(core.quaternion)
    }
    rotation.setFromRotationMatrix(look.lookAt(eye,target,up))
    progress = Math.min(1,progress+seconds/.52)
    const blend = progress*progress*(3-2*progress)
    offset.lerpVectors(previous,eye,blend)
    orientation.slerpQuaternions(previousRotation,rotation,blend)
    camera.position.copy(core.position).add(offset)
    camera.quaternion.copy(orientation)
    shield.visible = mode==='Cockpit' && progress>.94
    const near = mode==='Chase' && progress===1 ? 1 : .1
    if (camera.near!==near) {
      camera.near = near
      camera.updateProjectionMatrix()
    }
  }
  return {update,dispose:()=>orbit.dispose()}
}
