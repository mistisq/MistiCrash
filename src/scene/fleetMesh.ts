import * as T from 'three'
import { airfoil, fanRotor } from './airfoil'
import { fractureFace } from './structure'
import { cargoPodOffset, fleet, wingCenter, type Model } from '../types/fleet'
import type { Part, Vector } from '../types'
import type { createAircraft } from '../physics/aircraftBody'
import type { Body } from 'cannon-es'

type Variant = Exclude<Model,'airliner'>
type Add = (group:T.Group, geometry:T.BufferGeometry, color:number, x?:number,y?:number,z?:number)=>
  T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
type Joint = (part:Part,inner:T.Mesh,outer:T.Mesh)=>void
type Light = (group:T.Group,color:number,x:number,y:number,z:number)=>void

export const colors = {
  fighter:[0x657888,0x2b3948,0xff6733],
  cargo:[0xb3beba,0x41535b,0xef7c30],
  business:[0xf5f3eb,0x132b49,0xc9a25e],
  bush:[0xffb813,0x172d39,0xe54520],
}
const alloy = 0xa7b5bd, glass = 0x152d41

function livery(model:Variant) {
  const [paint,trim,accent] = colors[model].map(c=>'#'+new T.Color(c).getHexString())
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 768
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = paint
  ctx.fillRect(0,0,1536,768)
  for (const s of [-1,1]) {
    ctx.save()
    ctx.translate(0,s===1 ? 0 : 768)
    ctx.scale(1,s)
    for (const [i,color] of [accent,paint,trim].entries()) {
      ctx.fillStyle = color
      const y = (model==='fighter' ? 145 : 190)-i*9
      ctx.beginPath()
      ctx.moveTo(0,0)
      ctx.lineTo(0,y-55)
      ctx.bezierCurveTo(490,y+38,970,y-53,1536,model==='business' ? 355-i*24 : y+52)
      ctx.lineTo(1536,0)
      ctx.fill()
    }
    const windows = {business:8,cargo:4,bush:3,fighter:0}[model]
    for (let i=0;i<windows;i++) {
      const x = model==='bush' ? 487+108*i : model==='cargo' ? 276+280*i : 411+78*i
      const w = model==='bush' ? 94 : model==='cargo' ? 16 : 33
      const h = model==='bush' ? 69 : model==='cargo' ? 18 : 46
      ctx.fillStyle = '#152d41'
      ctx.beginPath()
      ctx.roundRect(x,207,w,h,Math.min(12,w/2))
      ctx.fill()
      ctx.strokeStyle = '#738995'
      ctx.lineWidth = 3
      ctx.stroke()
    }
    ctx.strokeStyle = '#24374755'
    ctx.lineWidth = 1
    for (let x=48;x<1536;x+=96) {
      ctx.beginPath()
      ctx.moveTo(x,0)
      ctx.lineTo(x,384)
      ctx.stroke()
      for (let y=0;y<384;y+=9) ctx.fillRect(x+4,y,1,1)
    }
    if (model==='cargo') {
      ctx.lineWidth = 3
      ctx.strokeRect(840,122,215,120)
      ctx.strokeRect(195,155,52,122)
    }
    ctx.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function fleetMesh(model:Variant,groups:Record<Part,T.Group>,add:Add,joint:Joint,light:Light) {
  const design = fleet[model]
  const {radius:r,span,wingY,wingZ} = design
  const {fuselage,tail} = groups
  const [paint,trim,accent] = colors[model]
  const fighter = model==='fighter', cargo = model==='cargo', bush = model==='bush', biz = model==='business'
  const vertical = -Math.PI/2
  const flaps:{mesh:T.Mesh; axis:T.Vector3}[] = []
  const rotors:{part:Part; rotor:T.Object3D}[] = []
  const burners:{part:Part; flame:T.Mesh; nozzle:T.MeshStandardMaterial}[] = []

  // Longitudinal stations specify distance, radius and centreline height.
  const profiles:Record<Variant,Vector[]> = {
    fighter:[[-18,.01,-.38],[-13,.88,-.17],[-8,1.28,0],[-2,r,0],[5,r,.05],[11,1,.28],[15,.54,.32],[17,.01,.32]],
    cargo:[[-18,.01,-.55],[-17,1.75,-.26],[-14.5,2.55,0],[-10,r,0],[6,r,0],[10,2.25,.39],[14,1.46,1.04],[17,.01,1.67]],
    business:[[-18,.01,-.32],[-16,.84,-.16],[-12,1.59,0],[-7,r,0],[6,r,0],[10,1.46,.18],[14,.85,.56],[17,.01,.75]],
    bush:[[-13,1.7,-.2],[-10,1.67,-.32],[-7,r,0],[-2,r,0],[3,1.89,.1],[9,1,.36],[15,.53,.52],[17,.01,.57]],
  }
  const stations = new T.CatmullRomCurve3(profiles[model].map(p=>new T.Vector3(...p))).getSpacedPoints(150)
  const seam = stations.findIndex(p=>p.x>=11.4)
  const map = livery(model)
  function shell(group:T.Group,points:T.Vector3[]) {
    const geo = new T.LatheGeometry(points.map(p=>new T.Vector2(p.y,p.x)),72).rotateX(Math.PI/2)
    const {position,uv} = geo.attributes
    for (let i=0;i<position.count;i++) {
      position.setY(i,position.getY(i)+points[i%points.length].z)
      uv.setXY(i,(position.getZ(i)+18)/35,uv.getX(i))
    }
    if (group===tail) geo.translate(0,-2,-14)
    geo.computeVertexNormals()
    add(group,geo,0xffffff).material.map = map
    return position
  }
  const skin = shell(fuselage,stations.slice(0,seam+1))
  shell(tail,stations.slice(seam))
  const rim = Array.from({length:72},(_,i)=>new T.Vector3().fromBufferAttribute(skin,i*(seam+1)+seam))
  joint('tail',fractureFace(rim,new T.Vector3(0,0,-1),.82),
    fractureFace(rim.map(v=>v.clone().sub(new T.Vector3(0,2,14))),new T.Vector3(0,0,1),.68))

  function rod(group:T.Group,a:Vector,b:Vector,width:number,color:number) {
    const start = new T.Vector3(...a), end = new T.Vector3(...b)
    const bar = new T.CylinderGeometry(width,width,start.distanceTo(end),10,4)
    const mesh = add(group,bar,color)
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.clone().sub(start).normalize())
    mesh.position.lerpVectors(start,end,.5)
  }
  if (fighter) {
    const canopy = add(fuselage,new T.SphereGeometry(1,56,32).scale(.91,1.26,4.55),glass,0,1.13,-7.15)
    canopy.material.roughness = .09
    canopy.material.metalness = .78
    for (const z of [-9.4,-5.8]) {
      const k = Math.sqrt(1-((z+7.15)/4.55)**2)
      add(fuselage,new T.TorusGeometry(1,.052,8,40,Math.PI).scale(.92*k,1.27*k,1),trim,0,1.13,z)
    }
  } else {
    // Wrap each pane around the nose using the same sections as the skin.
    const front = cargo ? -17.4 : bush ? -9.72 : -16.45
    for (let j=0;j<6;j++) {
      const pane = new T.PlaneGeometry(1,1,12,8)
      const p = pane.attributes.position
      for (let k=0;k<p.count;k++) {
        const angle = (j-2.5-p.getX(k)*.93)*.478
        const z = front+(p.getY(k)+.5)*(bush ? 3.22 : 1.68)+1.8*(1-Math.cos(angle))
        const i = stations.findIndex(v=>v.x>=z)
        const a = stations[i-1], b = stations[i]
        const section = a.clone().lerp(b,(z-a.x)/(b.x-a.x))
        p.setXYZ(k,(section.y+.04)*Math.sin(angle),section.z+(section.y+.04)*Math.cos(angle),z)
      }
      pane.computeVertexNormals()
      const window = add(fuselage,pane,glass)
      window.material.roughness = .095
      window.material.metalness = .7
      const border:T.Vector3[] = []
      const point = (i:number)=>border.push(new T.Vector3().fromBufferAttribute(p,i))
      for (let i=0;i<12;i++) point(i)
      for (let i=0;i<8;i++) point(12+13*i)
      for (let i=0;i<12;i++) point(116-i)
      for (let i=8;i>0;i--) point(i*13)
      add(fuselage,new T.TubeGeometry(new T.CatmullRomCurve3(border,true),80,.024,6,true),trim)
    }
  }

  const finHeight = cargo ? 6.8 : bush ? 3.35 : 4.25
  for (const s of fighter ? [-1,1] : [0]) {
    const fin = airfoil(40,t=>({
      x:s*(1.36+1.38*t),y:-1.65+(finHeight+1.65)*t,
      front:(fighter ? -6 : -4)+ (fighter ? 6.3 : 5)*t,back:2.3+.86*t,
      thickness:.3-.22*t,tilt:vertical,
    }))
    const tint = new Float32Array(fin.attributes.position.count*3)
    const color = new T.Color()
    for (let i=0;i<fin.attributes.position.count;i++) {
      const y = fin.attributes.position.getY(i)
      color.set(y>finHeight-.4 ? accent : y>finHeight-1 ? paint : trim).toArray(tint,i*3)
    }
    fin.setAttribute('color',new T.BufferAttribute(tint,3))
    add(tail,fin,0xffffff).material.vertexColors = true
    light(tail,0xffffff,2.74*s,finHeight,2.8)
  }

  // Root and tip leading / trailing edges define four different planforms.
  const [front,back,tipFront,tipBack,rise] = {
    fighter:[-9.2,4.5,3.1,4.95,-.22],cargo:[-5.35,2.1,1.1,3.4,-.79],
    business:[-4.7,1.05,3.6,4.7,.94],bush:[-3.1,1.95,-2.18,1.61,.46],
  }[model]
  const root = r+.68, length = span-root, center = wingCenter(model)
  for (const s of [-1,1]) {
    const part = s<0 ? 'leftWing' : 'rightWing'
    const wing = groups[part]
    function station(t:number) {
      return {x:s*(root-center+length*t),y:rise*t,front:front+(tipFront-front)*t,
        back:back+(tipBack-back)*t,thickness:(cargo ? .62 : .4)*(1-.73*t)}
    }
    const foil = airfoil(68,station,s>0,48,'root')
    const tint = new Float32Array(foil.attributes.position.count*3)
    const color = new T.Color()
    for (let i=0;i<foil.attributes.position.count;i++) {
      const row = Math.floor(i/48), j = i%48
      const stripe = row>=65 || (bush && row>=57 && row<=59) || (fighter && row===61)
      color.set(stripe ? accent : j<4 || j>44 ? alloy : paint)
      if (row%13===0 || j===17 || j===31) color.multiplyScalar(.78)
      color.toArray(tint,3*i)
    }
    foil.setAttribute('color',new T.BufferAttribute(tint,3))
    add(wing,foil,0xffffff).material.vertexColors = true
    const attach = new T.Vector3(s*center,wingY,wingZ)
    const cuff = airfoil(12,t=>station((t-1)*(root-.32)/length),s>0,48,'tip')
    add(fuselage,cuff.translate(attach.x,attach.y,attach.z),paint)
    const edge = Array.from({length:48},(_,i)=>new T.Vector3().fromBufferAttribute(foil.attributes.position,i))
    const inner = edge.map(p=>p.clone().add(attach))
    joint(part,fractureFace(inner,new T.Vector3(-s,0,0),.58),fractureFace(edge,new T.Vector3(s,0,0),.58))
    if (cargo) {
      // Fair the main bogies into the sides of the lower cargo deck.
      add(fuselage,new T.SphereGeometry(1,40,18).scale(.87,.79,4.45),trim,s*2.26,-1.36,1.4)
    }
    const end = station(1)
    light(wing,s<0 ? 0xff2010 : 0x03ff88,end.x,end.y,tipFront+.36)
    const axis = new T.Vector3(length,s*rise,s*(tipBack-back)).normalize()
    for (const [start,extent] of [[0,.52],[.53,.44]]) {
      const base = station(start)
      const flap = airfoil(32,t=>{
        const u = start+extent*t, p = station(u)
        return {x:p.x-base.x,y:p.y-base.y,front:p.back-base.back,
          back:p.back-base.back+(bush ? 1.4 : 1.16)*(1-.6*u),thickness:.13-.07*u}
      },s>0,24)
      flaps.push({mesh:add(wing,flap,bush ? trim : alloy,base.x,base.y,base.back-.06),axis})
    }
    if (biz) {
      add(wing,airfoil(18,t=>({x:end.x+s*.56*t,y:rise+2*t,front:tipFront+t,
        back:tipBack+.8*t,thickness:.12-.07*t,tilt:s*1.3}),s>0),trim)
    }
    if (bush) {
      for (const z of [-2,1.4]) rod(wing,[s*(1.65-center),-3.34,2.6],[s*(12-center),.12,z],.09,trim)
      rod(fuselage,[s*1.42,-1.25,1],[s*3.85,-1.45,1],.25,trim)
    }
    const level = cargo || biz ? finHeight-.3 : fighter ? -1.84 : -1.34
    add(tail,airfoil(36,t=>({
      x:s*t*(fighter ? 7.6 : 6.85),y:level+(fighter ? -.4 : .22)*t,
      front:(cargo || biz ? .02 : -2.8)+(fighter ? 3.6 : 2.1)*t,
      back:3.15+.64*t,thickness:.24-.16*t,
    }),s>0),paint)
  }

  function lathe(group:T.Group,profile:number[][],color:number,x=0,y=0,z=0) {
    const curve = new T.SplineCurve(profile.map(([depth,radius])=>new T.Vector2(radius,depth)))
    return add(group,new T.LatheGeometry(curve.getSpacedPoints(30),56).rotateX(Math.PI/2),color,x,y,z)
  }
  if (bush) {
    const cowl = groups.rightEngine
    lathe(cowl,[[-2.78,0],[-2.7,1.34],[-2.34,1.75],[-1,1.9],[2.4,1.84]],paint).material.side = T.DoubleSide
    add(cowl,new T.CircleGeometry(1.84,48),paint,0,0,2.4)
    lathe(cowl,[[-2.79,0],[-2.76,1.29],[-2.62,1.45]],trim)
    for (const s of [-1,1]) {
      for (let i=0;i<5;i++) {
        add(cowl,new T.BoxGeometry(.14,.86,.16,2,5,2),trim,s*1.86,.04,-.98+i*.32).rotation.x = .3
      }
      rod(cowl,[s*1.34,-.46,-1],[s*1.92,-1.44,.9],.2,alloy)
    }
    const rotor = groups.leftEngine
    lathe(rotor,[[-1.24,0],[-1,.34],[-.3,.56],[.26,.55]],accent)
    const prop = new T.Group()
    rotor.add(prop)
    for (let i=0;i<3;i++) {
      const blade = new T.Group()
      blade.rotation.z = i*2*Math.PI/3
      prop.add(blade)
      const shape = airfoil(36,t=>({x:.38*t*t,y:.32+3.34*t,front:-.36+.19*t,
        back:.32-.13*t,thickness:.11-.06*t,tilt:vertical}),false,20)
      const paintBlade = new Float32Array(shape.attributes.position.count*3)
      const color = new T.Color()
      for (let k=0;k<shape.attributes.position.count;k++) {
        color.set(shape.attributes.position.getY(k)>3.3 ? paint : trim).toArray(paintBlade,k*3)
      }
      shape.setAttribute('color',new T.BufferAttribute(paintBlade,3))
      const mesh = add(blade,shape,0xffffff)
      mesh.rotation.y = 1.12
      mesh.material.vertexColors = true
    }
    rotors.push({part:'leftEngine',rotor:prop})
  } else for (const s of [-1,1]) {
    const part = s<0 ? 'leftEngine' : 'rightEngine'
    const engine = groups[part]
    if (fighter) {
      const duct = new T.Group()
      duct.position.z = 2
      engine.add(duct)
      lathe(duct,[[-11.2,.89],[-10.4,1.05],[-4,1.29],[2,1.24],[6,1.12]],paint)
      lathe(duct,[[-11.05,.82],[-11.36,.83],[-11.26,.96],[-10.6,1.06]],alloy)
      lathe(duct,[[-11.18,0],[-11.16,.8],[-11.1,.9]],trim)
      lathe(duct,[[5.5,1.16],[6,1.19],[7.35,.91],[7.38,.8],[6.1,.76]],0x414b56).material.metalness = .88
      for (let i=0;i<16;i++) {
        const angle = i*Math.PI/8, x = Math.cos(angle), y = Math.sin(angle)
        rod(duct,[1.18*x,1.18*y,6],[.92*x,.92*y,7.34],.036,alloy)
      }
      const nozzle = lathe(duct,[[6.24,.8],[6.26,.46],[6.27,0]],0x381712).material
      nozzle.emissive.set(0xff6729)
      const flame = new T.Mesh(new T.ConeGeometry(.77,1,32,1,true).rotateX(Math.PI/2).translate(0,0,.5),
        new T.MeshBasicMaterial({color:0x719cff,transparent:true,opacity:.5,blending:T.AdditiveBlending,depthWrite:false}))
      flame.position.z = 7.25
      duct.add(flame)
      burners.push({part,flame,nozzle})
    } else {
      const pods:Vector[] = [[0,0,0]]
      if (cargo) pods.push(cargoPodOffset)
      for (const [dx,y,z] of pods) {
        const x = s*dx, size = cargo ? 1.15 : .84
        const pod = new T.Group()
        pod.position.set(x,y,z)
        pod.scale.setScalar(size)
        engine.add(pod)
        lathe(pod,[[-2.22,1.31],[-1.3,1.4],[.55,1.38],[2.08,1.05]],biz ? trim : paint)
        lathe(pod,[[-1.46,1.08],[-2.36,1.1],[-2.48,1.21],[-2.2,1.33]],alloy).material.metalness = .85
        lathe(pod,[[-1.58,0],[-1.58,1.12]],0x121b23)
        const rotor = add(pod,fanRotor(),alloy,0,0,-1.91)
        rotor.material.side = T.DoubleSide
        rotors.push({part,rotor})
        lathe(pod,[[-2.46,0],[-2.23,.23],[-1.75,.32]],trim)
        lathe(pod,[[1.8,1.13],[2.3,.95],[2.35,.83],[2,.73],[1.98,0]],0x384751)
        lathe(pod,[[1.94,.52],[2.54,.35],[2.81,0]],alloy)
        if (cargo) {
          const top = wingY-design.engine[1]+rise*(Math.abs(x)+design.engine[0]-root)/length
          add(engine,airfoil(14,t=>({x,y:y+1.14+(top-y-1.14)*t,front:z-.9+1.15*t,back:z+2.6+1.18*t,
            thickness:.23,tilt:vertical})),paint)
        } else {
          add(engine,airfoil(14,t=>({x:-s*2.2*t,y:-.16*t,front:-.86-.84*t,back:1.33,
            thickness:.2}),s<0),paint)
        }
      }
    }
  }

  return (dt:number,plane:ReturnType<typeof createAircraft>,burning:ReadonlySet<Body>)=>{
    for (const {mesh,axis} of flaps) mesh.quaternion.setFromAxisAngle(axis,T.MathUtils.degToRad(plane.flaps))
    for (const {part,rotor} of rotors) {
      const running = plane.fuel && !burning.has(plane.bodies[part]) && (!bush || !plane.active.has('Engine Fire'))
      if (running) rotor.rotation.z += dt*(bush ? 18+plane.thrust*54 : 2+plane.thrust*9)
    }
    for (const {part,flame,nozzle} of burners) {
      const power = plane.fuel && !burning.has(plane.bodies[part]) ? plane.thrust : 0
      nozzle.emissiveIntensity = power*(1+6*power)
      flame.visible = power>.65
      flame.scale.z = Math.max(0,power-.65)*15
    }
  }
}
