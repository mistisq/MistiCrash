import * as T from 'three'
import { airframe, landingGear } from './airframe'
import { airfoil, fanRotor, finPaint, mainWing } from './airfoil'
import { fractureFace } from './structure'
import { skinDamage } from './skinDamage'
import { colors, fleetMesh } from './fleetMesh'
import { fleet, wingCenter, type Model } from '../types/fleet'
import { parts, type Part } from '../types'
import type { Body } from 'cannon-es'
import type { createAircraft } from '../physics/aircraftBody'

export function planeMesh(scene:T.Scene,model:Model='airliner') {
  const {scale,mounts} = fleet[model]
  const groups = {} as Record<Part,T.Group>
  for (const name of parts) {
    groups[name] = new T.Group()
    groups[name].name = name
    groups[name].scale.setScalar(scale)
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
  function tube(group: T.Group, profile: [number,number][], color: number) {
    const shape = profile.map(([z,r]) => new T.Vector2(r,z))
    const points = shape.length>2 ? new T.SplineCurve(shape).getSpacedPoints(32) : shape
    const mesh = add(group,new T.LatheGeometry(points,80).rotateX(Math.PI/2),color)
    return mesh
  }
  const { fuselage, tail } = groups
  const fractures = new Map<Part,T.Mesh[]>()
  function joint(part:Part,inner:T.Mesh,outer:T.Mesh) {
    fuselage.add(inner)
    groups[part].add(outer)
    fractures.set(part,[inner,outer])
  }
  const exhausts = new Map<T.Group,T.MeshStandardMaterial>()
  let clock = .45
  const fans = new Map<T.Group,T.Mesh>()
  const lights:{group:T.Group; lens:T.Mesh; strobe:T.Mesh}[] = []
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
    lights.push({group,lens,strobe})
  }
  const surfaces: { flap:T.Mesh; spoiler:T.Mesh; hinge:T.Vector3 }[] = []
  function airliner() {
    const {hull,cone,bulkhead,tailFrame} = airframe()
    finish(fuselage,hull)
    finish(tail,cone)
    joint('tail',bulkhead,tailFrame)
    navigationLight(tail,0xffffff,0,5.4,2.9)

    const vertical = -Math.PI/2
    const fin = airfoil(40,t=>({
      x:0,y:-1+6.4*t,front:-4.6+5.65*t,back:2+1*t,thickness:.32-.245*t,tilt:vertical,
    }))
    add(tail,fin,white).material.map = finPaint(fin)

    for (const s of [-1,1]) {
      const part = s<0 ? 'leftWing' : 'rightWing'
      const wing = groups[part]
      const engine = s<0 ? groups.leftEngine : groups.rightEngine
      navigationLight(wing,s<0 ? 0xff2315 : 0x00ff86,8.34*s,2.04,4.53)
      const foil = mainWing(s)
      add(wing,foil.wing,white).material.vertexColors = true
      add(fuselage,foil.root,white)
      const spar = fractureFace(foil.rim,new T.Vector3(s,0,0),.62)
      const root = foil.rim.map(v=>v.add(new T.Vector3(10*s,0,1)))
      joint(part,fractureFace(root,new T.Vector3(-s,0,0),.55),spar)

      const hinge = new T.Vector3(1,s*.29/14.85,s*2.3/14.85).normalize()
      const flap = add(wing,airfoil(52,t=>({
        x:s*14.85*t,y:.29*t,front:2.3*t,back:1.28+1.77*t,thickness:.16-.09*t,
      }),s>0,24),0x98aabb,-7.35*s,0,.91)
      const spoiler = add(wing,airfoil(36,t=>({
        x:s*10*t,y:.15*t,front:1.55*t,back:.73+1.48*t,thickness:.036,
      }),s>0,16),0x71899c,-6*s,.215,.31)
      surfaces.push({flap,spoiler,hinge})
      add(tail,airfoil(36,t=>({
        x:s*7*t,y:-.54+.64*t,front:-2.4+3*t,back:.6+1.4*t,thickness:.22-.16*t,
      }),s>0),white)
      tube(engine,[[-2.1,1.29],[-1.6,1.36],[-.3,1.37],[.92,1.26],[1.85,1.01]],orange)
      const lip = tube(engine,[[-1.65,1.05],[-2.28,1.08],[-2.39,1.16],[-2.34,1.24],[-2.08,1.31]],0xd5e2e7)
      lip.material.metalness = .88
      lip.material.roughness = .21
      tube(engine,[[-1.71,0],[-1.71,1.1]],0x0d1723)
      const fan = new T.Mesh(fanRotor(),new T.MeshStandardMaterial({
        color:0x97a9b6,metalness:.59,roughness:.31,side:T.DoubleSide,
      }))
      fan.position.z = -1.91
      finish(engine,fan)
      fans.set(engine,fan)
      tube(engine,[[-2.45,0],[-2.32,.19],[-2,.28]],0x465766)
      tube(engine,[[1.62,1.09],[1.94,.98],[2,.88],[1.76,.78]],0x5a6872).material.metalness = .84
      tube(engine,[[1.62,.54],[2.42,.33],[2.62,0]],0x25303b).material.metalness = .78
      const glow = tube(engine,[[1.73,.84],[1.73,.43]],0x3f2216)
      glow.material.emissive.set(0xff5816)
      exhausts.set(engine,glow.material)
      add(engine,airfoil(14,t=>({
        x:0,y:1.04+.86*t,front:-.72+1.32*t,back:1.63+1.33*t,thickness:.24,tilt:vertical,
      })),white)
    }
    return (dt:number,plane:ReturnType<typeof createAircraft>,burning:ReadonlySet<Body>)=>{
      hull.material.emissiveIntensity = burning.has(plane.bodies.fuselage) ? 0 : 2.1
      cone.material.emissiveIntensity = burning.has(plane.bodies.tail) ? 0 : 2.1
      for (const {flap,spoiler,hinge} of surfaces) {
        flap.quaternion.setFromAxisAngle(hinge,T.MathUtils.degToRad(plane.flaps))
        spoiler.quaternion.setFromAxisAngle(hinge,-plane.spoilers*.98)
      }
    }
  }
  const animate = model==='airliner' ? airliner() : fleetMesh(model,groups,add,joint,navigationLight)
  const doors:{mesh:T.Mesh; side:number}[] = []
  for (const [x,y,z] of mounts) {
    const s = Math.sign(x)
    const wingBay = x && model!=='cargo' && model!=='bush'
    const group = wingBay ? (s<0 ? groups.leftWing : groups.rightWing) : fuselage
    const cx = wingBay ? x-wingCenter(model)*s : x
    const cy = wingBay ? y-fleet[model].wingY-(model==='airliner' ? .12 : .24) : y-(x ? .05 : .34)
    const bayColor = model==='airliner' ? white : colors[model][model==='bush' || model==='cargo' ? 1 : 0]
    const cz = z-(wingBay ? fleet[model].wingZ : 0)-(x ? .7 : .6)
    const width = .77
    add(group,new T.SphereGeometry(1,48,20).scale(.89,.33,1.97),bayColor,cx,cy+.07,cz)
    add(group,new T.SphereGeometry(1,48,20).scale(width,.27,1.74),0x22303b,cx,cy-.05,cz)
    for (const side of [-1,1]) {
      const door = new T.SphereGeometry(1,24,12,side*Math.PI/2,Math.PI,Math.PI/2,Math.PI/2)
      door.scale(width+.02,.295,1.76).translate(-side*width,0,0)
      const mesh = add(group,door,bayColor,cx+side*width,cy-.05,cz)
      mesh.material.side = T.DoubleSide
      doors.push({mesh,side})
    }
  }
  const updateDamage = skinDamage(groups,model)
  const mount = new T.Vector3()
  const gearLegs = landingGear(scene,mounts,scale)

  function updateDetails(dt: number,plane: ReturnType<typeof createAircraft>,burning: ReadonlySet<Body>) {
    clock = (clock+dt)%1.25
    animate(dt,plane,burning)
    for (const {mesh,side} of doors) mesh.rotation.z = side*Math.min(1,plane.gear*3)*1.22
    for (const [part,faces] of fractures) {
      for (const face of faces) face.visible = !plane.connected(part)
    }
    updateDamage(plane)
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
    for (const {group,lens,strobe} of lights) {
      lens.visible = !burning.has(plane.bodies[group.name as Part])
      strobe.visible = clock<.07 || (clock>.16 && clock<.23)
    }
    for (const part of parts) {
      const group = groups[part]
      const damaged = burning.has(plane.bodies[part])
      const fan = fans.get(group)
      if (fan && !damaged && plane.fuel) fan.rotation.z += dt*(2 + plane.thrust*8)
      const glow = exhausts.get(group)
      if (glow) glow.emissiveIntensity = damaged || !plane.fuel ? 0 : .55+3*plane.thrust
      if (group.userData.damaged === damaged) continue
      group.userData.damaged = damaged
      for (const child of group.children) {
        if (!(child instanceof T.Mesh)) continue
        const base = paint.get(child.material)
        if (base) child.material.color.copy(base).lerp(scorch,damaged ? .36 : 0)
      }
    }
  }
  function dispose() {
    const resources = new Set<T.BufferGeometry | T.Material | T.Texture>()
    for (const group of [...Object.values(groups),...gearLegs.map(g=>g.leg)]) {
      group.removeFromParent()
      group.traverse(obj=>{
        if (!(obj instanceof T.Mesh)) return
        resources.add(obj.geometry)
        resources.add(obj.material)
        if (obj.material.map) resources.add(obj.material.map)
        if (obj.material.emissiveMap) resources.add(obj.material.emissiveMap)
      })
    }
    for (const resource of resources) resource.dispose()
  }
  return { meshes:groups,updateDetails,dispose }
}
