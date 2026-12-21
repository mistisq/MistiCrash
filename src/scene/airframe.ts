import * as T from 'three'
import { fractureFace } from './structure'
import { axleY,gearMounts,wheelRadius } from '../types'

function skin() {
  const width = 2048, height = 1024
  function layer(color:string) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = color
    ctx.fillRect(0,0,width,height)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    return {ctx,map}
  }
  const {ctx,map} = layer('#f2f5f6')
  const lights = layer('#000')
  for (const side of [-1,1]) {
    ctx.save()
    lights.ctx.save()
    for (const c of [ctx,lights.ctx]) {
      c.translate(0,side===1 ? 0 : height)
      c.scale(1,side)
    }
    // Coordinate along the fuselage is proportional to distance, including the nose taper.
    function sweep(y:number,color:string) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(0,0)
      ctx.lineTo(0,y-62)
      ctx.quadraticCurveTo(120,y+4,380,y)
      ctx.bezierCurveTo(1390,y,1540,y-50,1930,535)
      ctx.lineTo(width,535)
      ctx.lineTo(width,0)
      ctx.fill()
    }
    sweep(229,'#ff541a')
    sweep(212,'#f5f5f5')
    sweep(205,'#132e47')
    for (let i=0; i<22; i++) {
      const x = 353+i*50
      for (const [c,color] of [[ctx,'#233649'],[lights.ctx,'#000']] as const) {
        c.fillStyle = color
        c.beginPath()
        c.roundRect(x-12,270,24,39,10)
        c.fill()
        c.fillStyle = i%6===2 ? '#192637' : '#ffda92'
        c.beginPath()
        c.roundRect(x-9,274,18,31,8)
        c.fill()
      }
    }
    for (const x of [274,1452]) {
      ctx.strokeStyle='#506077'
      ctx.lineWidth=2
      ctx.beginPath()
      ctx.roundRect(x,189,51,171,12)
      ctx.stroke()
      ctx.fillStyle='#283c4e'
      ctx.fillRect(x+18,282,14,19)
      ctx.fillRect(x+27,247,14,3)
    }
    ctx.save()
    ctx.translate(655,355)
    ctx.scale(side,-1)
    ctx.font='italic 800 49px sans-serif'
    ctx.textAlign='center'
    ctx.fillStyle='#122f48'
    ctx.fillText('MISTI   AIR',0,0)
    ctx.restore()
    ctx.restore()
    lights.ctx.restore()
  }
  ctx.fillStyle='rgba(39,54,70,.23)'
  for (let x=32;x<width;x+=96) {
    ctx.fillRect(x,0,1.4,height)
    for (let y=0;y<height;y+=9) ctx.fillRect(x+4,y,1.7,1.7)
  }
  for (let y=0;y<height;y+=128) ctx.fillRect(0,y,width,1)
  return {map,emissiveMap:lights.map}
}

export function airframe() {
  const profile = new T.SplineCurve([
    [-18,.02],[-17.8,.55],[-17.15,1.03],[-15.6,1.65],[-13,1.98],[-10,2],
    [7,2],[10,1.93],[12,1.67],[15,.84],[16.85,.23],[17,.01],
  ].map(([z,r])=>new T.Vector2(r,z)))
  // Sample by distance to keep long cylindrical sections dense enough to dent.
  const stations = profile.getSpacedPoints(176)
  const cut = stations.findIndex(p=>p.y>=11.4)
  const segments = 96
  function shell(points:T.Vector2[]) {
    const body = new T.LatheGeometry(points,segments)
    const {position,uv} = body.attributes
    for (let i=0;i<position.count;i++) {
      const z = position.getY(i)
      uv.setXY(i,(z+18)/35,uv.getX(i))
      const curve = .92*T.MathUtils.smoothstep(z,9,17)-.32*T.MathUtils.smoothstep(-z,14,18)
      position.setZ(i,position.getZ(i)-curve)
    }
    body.rotateX(Math.PI/2)
    body.computeVertexNormals()
    return body
  }
  const body = shell(stations.slice(0,cut+1))
  const aft = shell(stations.slice(cut)).translate(0,-2,-14)
  const rim = Array.from({length:segments},(_,i)=>
    new T.Vector3().fromBufferAttribute(body.attributes.position,i*(cut+1)+cut))
  const bulkhead = fractureFace(rim,new T.Vector3(0,0,-1),.9)
  const tailFrame = fractureFace(rim.map(v=>v.add(new T.Vector3(0,-2,-14))),new T.Vector3(0,0,1),.8)
  const paint = new T.MeshStandardMaterial({
    ...skin(),roughness:.29,metalness:.22,emissive:0xffd49c,emissiveIntensity:2.1,
  })
  const hull = new T.Mesh(body,paint)
  const cone = new T.Mesh(aft,paint.clone())
  const trim = new T.MeshStandardMaterial({color:0x798a96,metalness:.69,roughness:.28})
  const glass = new T.MeshStandardMaterial({color:0x123044,metalness:.77,roughness:.085,envMapIntensity:1.45})
  for (let i=0;i<6;i++) {
    const cols = 14, rows = 8, stride = cols+1
    const pane = new T.PlaneGeometry(1,1,cols,rows)
    const vertices = pane.attributes.position
    for (let j=0;j<vertices.count;j++) {
      const angle = (i-2.5-vertices.getX(j)*.94)*.43
      const t = .151+.144*(1-Math.cos(angle))+.092*vertices.getY(j)
      const {x:r,y:z} = profile.getPoint(t)
      const offset = .32*T.MathUtils.smoothstep(-z,14,18)
      vertices.setXYZ(j,(r+.025)*Math.sin(angle),(r+.025)*Math.cos(angle)-offset,z)
    }
    pane.computeVertexNormals()
    const border:T.Vector3[] = []
    function corner(index:number) {
      border.push(new T.Vector3().fromBufferAttribute(vertices,index))
    }
    for (let j=0;j<cols;j++) corner(j)
    for (let j=0;j<rows;j++) corner(cols+j*stride)
    for (let j=0;j<cols;j++) corner(vertices.count-1-j)
    for (let j=rows;j>0;j--) corner(j*stride)
    const frame = new T.TubeGeometry(new T.CatmullRomCurve3(border,true),88,.029,8,true)
    hull.add(new T.Mesh(pane,glass.clone()),new T.Mesh(frame,trim.clone()))
  }
  return { hull,cone,bulkhead,tailFrame }
}

export function landingGear(scene:T.Scene,mounts=gearMounts,scale=1) {
  const rubber = new T.MeshStandardMaterial({color:0x15191e,roughness:.84})
  const chrome = new T.MeshStandardMaterial({color:0xdce3e8,metalness:.89,roughness:.19})
  const steel = new T.MeshStandardMaterial({color:0x78828c,metalness:.6,roughness:.36})
  const lamp = new T.MeshBasicMaterial({color:new T.Color(10,9,7)})
  const tire = new T.TorusGeometry(wheelRadius-.19,.19,12,28).rotateY(Math.PI/2)
  const rim = new T.CylinderGeometry(.28,.36,.4,24).rotateZ(Math.PI/2)
  const hub = new T.CylinderGeometry(.14,.14,.46,12).rotateZ(Math.PI/2)
  const up = new T.Vector3(0,1,0)
  return mounts.map(([x,y,z])=>{
    const leg = new T.Group()
    leg.scale.setScalar(scale)
    scene.add(leg)
    const length = y-axleY
    function piece(geo:T.BufferGeometry,mat:T.Material,pos:T.Vector3) {
      const mesh = new T.Mesh(geo,mat)
      mesh.castShadow = true
      mesh.position.copy(pos)
      leg.add(mesh)
      return mesh
    }
    function rod(a:T.Vector3,b:T.Vector3,r:number,mat:T.Material) {
      const cylinder = new T.CylinderGeometry(r,r,a.distanceTo(b),10)
      const part = piece(cylinder,mat,a.clone().lerp(b,.5))
      part.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize())
    }
    const axle = new T.Vector3()
    const top = new T.Vector3(0,length,x ? -.52 : .42)
    const knee = new T.Vector3(0,.84,.52)
    rod(axle,top,.125,chrome)
    rod(top.clone().multiplyScalar(.42),top,.213,steel)
    rod(new T.Vector3(0,.26,0),knee,.055,steel)
    rod(knee,top.clone().multiplyScalar(.49),.06,chrome)
    rod(top.clone().multiplyScalar(.52),new T.Vector3(-x*.15,length,x ? -.42 : .65),.083,steel)
    rod(new T.Vector3(-.45,0,0),new T.Vector3(.45,0,0),.13,steel)
    for (const side of [-1,1]) {
      const center = new T.Vector3(side*.44,0,0)
      piece(tire,rubber,center)
      piece(rim,chrome,center)
      piece(hub,steel,center)
    }
    let spot:T.SpotLight | undefined
    if (x) {
      spot = new T.SpotLight(0xfff0d0,0,155,.28,.58,2)
      spot.position.set(0,1.98,-.54)
      spot.target.position.set(x*.8,-5,-34)
      leg.add(spot,spot.target)
      piece(new T.SphereGeometry(.14,12,8),lamp,spot.position)
    }
    return {leg,length:length*scale,pivot:new T.Vector3(x,y,z).multiplyScalar(scale),spot}
  })
}
