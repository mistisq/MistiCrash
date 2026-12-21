import { fleet, type Model } from '../types/fleet'
import * as T from 'three'
import { parts, type Part } from '../types'
import type { createAircraft, SkinImpact } from '../physics/aircraftBody'

type Aircraft = ReturnType<typeof createAircraft>
type Skin = T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>

function refresh(geometry:T.BufferGeometry) {
  geometry.attributes.position.needsUpdate = true
  geometry.attributes.color.needsUpdate = true
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  geometry.computeBoundingBox()
}

export function skinDamage(groups:Record<Part,T.Group>,model:Model) {
  const skins = new Map<Part,Skin[]>()
  const original = new Map<T.BufferGeometry,{positions:Float32Array; colors:Float32Array}>()
  for (const part of parts) {
    const meshes:Skin[] = []
    groups[part].traverse(mesh=>{
      if (!(mesh instanceof T.Mesh) || !(mesh.material instanceof T.MeshStandardMaterial)
          || mesh instanceof T.InstancedMesh) return
      meshes.push(mesh)
    })
    skins.set(part,meshes)
  }

  function dent(part:Part,hits:SkinImpact[]) {
    const meshes = skins.get(part)!
    const v = new T.Vector3()
    const worldToPart = groups[part].matrixWorld.clone().invert()
    const transform = new T.Matrix4()
    const size = part === 'fuselage' ? 4.8 : part.endsWith('Engine') ? 1.85 : 3.4
    const limit = size*.65
    const wingSide = part==='leftWing' ? -1 : part==='rightWing' ? 1 : 0
    const stamps = hits.map(hit=>{
      const severity = Math.min(1,hit.speed/48)
      const radius = size*(.27+.73*Math.sqrt(severity))
      const contact = new T.Vector3().copy(hit.point)
      const force = new T.Vector3().copy(hit.inward).normalize()
      // The tapered radome extends two metres ahead of the collision box.
      if (part==='fuselage' && contact.z < -15.9 && force.z>.65) {
        contact.set(contact.x*.2,contact.y*.2,-18)
      }
      const tip = contact.x*wingSide > (fleet[model].span-fleet[model].radius)/2-.6
      if (tip && model==='airliner') contact.z = Math.max(2.45,contact.z)
      return {contact,force,tip,severity,radiusSq:radius*radius,center:new T.Vector3(),closest:Infinity}
    })
    // Snap box contacts to the actual skin, including tapered and swept ends.
    for (const mesh of meshes) {
      if (!mesh.visible) continue
      transform.multiplyMatrices(worldToPart,mesh.matrixWorld)
      const pos = mesh.geometry.attributes.position
      for (let i=0;i<pos.count;i++) {
        v.fromBufferAttribute(pos,i).applyMatrix4(transform)
        for (const stamp of stamps) {
          const distance = v.distanceToSquared(stamp.contact)
          if (distance < stamp.closest) {
            stamp.closest = distance
            stamp.center.copy(v)
          }
        }
      }
    }
    const rest = new T.Vector3()
    const localForce = new T.Vector3()
    for (const mesh of meshes) {
      if (!mesh.visible) continue
      const geometry = mesh.geometry
      transform.multiplyMatrices(worldToPart,mesh.matrixWorld)
      const inverse = transform.clone().invert()
      const pos = geometry.attributes.position
      let base = original.get(geometry)
      let changed = false
      for (let i=0;i<pos.count;i++) {
        v.fromBufferAttribute(pos,i).applyMatrix4(transform)
        // One collision manifold can contain several overlapping contacts.
        // Apply only the strongest displacement at each vertex.
        let strongest = stamps[0], falloff = 0
        for (const stamp of stamps) {
          // Carry a tip bend up the curved winglet rather than crushing its base.
          const distance = stamp.tip ? (v.x-stamp.center.x)**2+.16*(v.z-stamp.center.z)**2
            : v.distanceToSquared(stamp.center)
          const weight = 1-distance/stamp.radiusSq
          if (weight*stamp.severity > falloff*strongest.severity) {
            strongest = stamp
            falloff = weight
          }
        }
        if (!falloff) continue
        const {severity,force} = strongest
        localForce.copy(force).transformDirection(inverse)
        if (!base) {
          if (!geometry.attributes.color) {
            geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(pos.count*3).fill(1),3))
          }
          mesh.material.vertexColors = true
          mesh.material.needsUpdate = true
          base = {positions:new Float32Array(pos.array),colors:new Float32Array(geometry.attributes.color.array)}
          original.set(geometry,base)
        }
        // Use coordinates, not vertex IDs, so coincident seams fold together.
        const fold = Math.sin(5*v.x+3*v.y-6*v.z+1.2*Math.sin(4*v.y+v.z))
        const scratch = Math.cos(31*v.x+17*v.y+3*v.z) > .82
        const buckle = strongest.tip ? .96+.04*fold : .88+.12*fold
        const depth = limit*severity*falloff*falloff*buckle
        rest.fromArray(base.positions,3*i)
        v.fromBufferAttribute(pos,i).addScaledVector(localForce,depth)
          .sub(rest).clampLength(0,limit).add(rest)
        pos.setXYZ(i,v.x,v.y,v.z)
        const colors = geometry.attributes.color
        const shade = (1-falloff*(scratch ? .98 : .46+.38*severity+.12*fold))**2
        colors.setXYZ(i,Math.min(colors.getX(i),shade*base.colors[i*3]),
          Math.min(colors.getY(i),shade*base.colors[i*3+1]),
          Math.min(colors.getZ(i),shade*base.colors[i*3+2]))
        changed = true
      }
      if (changed) refresh(geometry)
    }
  }

  let current: Aircraft | undefined
  return (plane:Aircraft)=>{
    if (plane !== current) {
      for (const [geometry,base] of original) {
        geometry.attributes.position.array.set(base.positions)
        geometry.attributes.color.array.set(base.colors)
        refresh(geometry)
      }
      original.clear()
      current = plane
    }
    for (const [part,hits] of plane.skinImpacts) {
      groups[part].updateMatrixWorld(true)
      dent(part,hits)
    }
    plane.skinImpacts.clear()
  }
}
