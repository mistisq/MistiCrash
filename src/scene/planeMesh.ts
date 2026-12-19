import * as T from 'three'
import { airframe, landingGear } from './airframe'
import { parts, type Part } from '../types'
import type { Body } from 'cannon-es'
import type { createAircraft } from '../physics/aircraftBody'

export function planeMesh(scene: T.Scene) {
  const groups = {} as Record<Part,T.Group>
  for (const name of parts) {
    groups[name] = new T.Group()
    groups[name].name = name
    scene.add(groups[name])
  }
  const white = 0xf8fafc, orange = 0xff5016
  const paint = new Map<T.MeshStandardMaterial,T.Color>()
  const scorch = new T.Color(0x201d1c)
  function finish(group: T.Group, mesh: T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>) {
    mesh.castShadow = mesh.receiveShadow = true
    paint.set(mesh.material,mesh.material.color.clone())
    group.add(mesh)
  }
  function add(group: T.Group, geometry: T.BufferGeometry, color: number, x=0,y=0,z=0) {
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({color,roughness:.36,metalness:.21}))
    mesh.position.set(x,y,z)
    finish(group,mesh)
    return mesh
  }
  function tube(group: T.Group, profile: [number,number][], color: number, start=0, arc=Math.PI*2) {
    const shape = profile.map(([z,r]) => new T.Vector2(r,z))
    const mesh = add(group,new T.LatheGeometry(shape,40,start,arc),color)
    mesh.rotation.x = Math.PI/2
    return mesh
  }
  const { fuselage, tail } = groups
  const hull = airframe()
  finish(fuselage,hull)
  const exhausts = new Map<T.Group,T.MeshStandardMaterial>()
  let clock = .45
  const matrix = new T.Matrix4()
  const fans = new Map<T.Group,T.InstancedMesh>()
  const lights = new Map<T.Group,{lens:T.Mesh; strobe:T.Mesh}>()
  function navigationLight(group: T.Group,color: number,x: number,y: number,z: number) {
    const lens = new T.Mesh(new T.SphereGeometry(.21,12,8),new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(4)}))
    lens.position.set(x,y,z)
    const halo = new T.Mesh(new T.SphereGeometry(.42,12,8),
      new T.MeshBasicMaterial({color,transparent:true,opacity:.24,blending:T.AdditiveBlending,depthWrite:false}))
    lens.add(halo)
    group.add(lens)
    const strobe = new T.Mesh(new T.SphereGeometry(.2,10,8),
      new T.MeshBasicMaterial({color:new T.Color(22,22,25)}))
    strobe.position.z = .24
    lens.add(strobe)
    lights.set(group,{lens,strobe})
  }
  navigationLight(tail,0xffffff,0,5.4,2.9)

  function panel(group: T.Group, points: number[][], thickness: number, color: number) {
    const shape = new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
    const geometry = new T.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false})
    geometry.translate(0,0,-thickness/2)
    return add(group,geometry,color)
  }
  const fin = panel(tail,[[-5,-1],[1,5.4],[3,5.4],[2,-2]],.46,orange)
  fin.rotation.y = -Math.PI/2
  panel(tail,[[-3,-1],[1.6,4],[2.9,3],[.3,-1]],.48,white).rotation.y = -Math.PI/2

  const surfaces: { flap:T.Mesh; spoiler:T.Mesh; hinge:T.Vector3 }[] = []
  for (const s of [-1,1]) {
    const wing = s<0 ? groups.leftWing : groups.rightWing
    const engine = s<0 ? groups.leftEngine : groups.rightEngine
    navigationLight(wing,s<0 ? 0xff2315 : 0x00ff86,8*s,1.97,4.58)
    // Rotate about the swept hinge line, leaving the trailing edge free to move.
    panel(wing,[[-9*s,-5],[8*s,2.6],[8*s,3.25],[-9*s,.7]],.52,white).rotation.x = Math.PI/2
    const hinge = new T.Vector3(1,0,s*.15).normalize()
    const flap = panel(wing,[[-8*s,-1.2],[8*s,1.2],[8*s,2.05],[-8*s,.12]],.32,0x98aabb)
    flap.geometry.rotateX(Math.PI/2)
    flap.position.z = 2.05
    const spoiler = panel(wing,[[-6*s,-.9],[4*s,.6],[4*s,1.5],[-6*s,.05]],.11,0x71899c)
    spoiler.geometry.rotateX(Math.PI/2)
    spoiler.position.set(0,.31,1)
    surfaces.push({flap,spoiler,hinge})
    const tip = panel(wing,[[2.5,0],[4,2],[4.8,2],[4.1,-.2]],.22,orange)
    tip.rotation.y = -Math.PI/2
    tip.position.x = 8*s
    panel(tail,[[0,-3],[7*s,.6],[7*s,2],[0,.6]],.32,white).rotation.x = Math.PI/2
    const edge = panel(wing,[[-8*s,-4.58],[8*s,2.57],[8*s,2.81],[-8*s,-4.15]],.535,0xbac5cb)
    edge.rotation.x = Math.PI/2
    edge.material.metalness = .85
    tube(engine,[[-2.1,1.29],[-1.6,1.36],[-.3,1.37],[.92,1.26],[1.85,1.01]],orange)
    const lip = tube(engine,[[-1.65,1.05],[-2.28,1.08],[-2.39,1.16],[-2.34,1.24],[-2.08,1.31]],0xd5e2e7)
    lip.material.metalness = .88
    lip.material.roughness = .21
    tube(engine,[[-1.71,0],[-1.71,1.1]],0x0d1723)
    const blades = new T.BoxGeometry(.82,.05,.21,5,1,1).rotateX(.73).translate(.615,0,0)
    const blade = blades.attributes.position
    for (let i=0;i<blade.count;i++) blade.setY(i,blade.getY(i)+.24*blade.getX(i)**2)
    blades.computeVertexNormals()
    const fan = new T.InstancedMesh(blades,new T.MeshStandardMaterial({
      color:0x97a9b6,metalness:.45,roughness:.38,
    }),22)
    for (let i=0; i<fan.count; i++) fan.setMatrixAt(i,matrix.makeRotationZ(i*2*Math.PI/fan.count))
    fan.position.z = -1.91
    finish(engine,fan)
    fans.set(engine,fan)
    tube(engine,[[-2.45,0],[-2.32,.19],[-2,.28]],0x465766)
    tube(engine,[[1.62,1.09],[1.94,.98],[2,.88],[1.76,.78]],0x5a6872).material.metalness = .84
    tube(engine,[[1.62,.54],[2.42,.33],[2.62,0]],0x25303b).material.metalness = .78
    const glow = tube(engine,[[1.73,.84],[1.73,.43]],0x3f2216)
    glow.material.emissive.set(0xff5816)
    exhausts.set(engine,glow.material)
    add(engine,new T.BoxGeometry(.48,1.8,2.6),white,0,1.25,1)
  }
  const mount = new T.Vector3()
  const gearLegs = landingGear(scene)

  function updateDetails(dt: number,plane: ReturnType<typeof createAircraft>,burning: ReadonlySet<Body>) {
    clock = (clock+dt)%1.25
    for (const {flap,spoiler,hinge} of surfaces) {
      flap.quaternion.setFromAxisAngle(hinge,T.MathUtils.degToRad(plane.flaps))
      spoiler.quaternion.setFromAxisAngle(hinge,-plane.spoilers*.98)
    }
    gearLegs.forEach(({leg,length,pivot,spot},i)=>{
      const loose = plane.looseGear[i]
      if (spot) spot.intensity = !loose && plane.gear===1 ? 7500 : 0
      leg.visible = !!loose || plane.gear > 0
      if (loose) {
        leg.position.copy(loose.position)
        leg.quaternion.copy(loose.quaternion)
      } else if (leg.visible) {
        leg.quaternion.copy(fuselage.quaternion)
        leg.rotateX((1-plane.gear)*Math.PI/2)
        leg.position.set(0,-length,0).applyQuaternion(leg.quaternion)
          .add(mount.copy(pivot).applyQuaternion(fuselage.quaternion)).add(fuselage.position)
      }
    })
    for (const part of parts) {
      const group = groups[part]
      const damaged = burning.has(plane.bodies[part])
      const fan = fans.get(group)
      if (fan && !damaged && plane.fuel) fan.rotation.z += dt*(2 + plane.thrust*8)
      const light = lights.get(group)
      if (light) {
        light.lens.visible = !damaged
        light.strobe.visible = clock<.07 || (clock>.16 && clock<.23)
      }
      const glow = exhausts.get(group)
      if (glow) glow.emissiveIntensity = damaged || !plane.fuel ? 0 : .55+3*plane.thrust
      if (group.userData.damaged === damaged) continue
      group.userData.damaged = damaged
      if (part === 'fuselage') hull.material.emissiveIntensity = damaged ? 0 : 2.1
      for (const child of group.children) {
        if (!(child instanceof T.Mesh)) continue
        const base = paint.get(child.material)
        if (base) child.material.color.copy(base).lerp(scorch,damaged ? .93 : 0)
      }
    }
  }
  return { meshes:groups,updateDetails }
}
