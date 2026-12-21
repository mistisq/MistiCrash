import * as T from 'three'

type Section = {
  x:number; y:number; front:number; back:number; thickness:number; tilt?:number
}

// Closed chord loops with a rounded leading edge and a thin trailing edge.
// Tilt rotates the thickness axis as the wing sweeps up into the winglet.
export function airfoil(rows:number, section:(t:number)=>Section, reverse=false, segments=40, open?:'root'|'tip') {
  const vertices:number[] = [], indices:number[] = []
  for (let i=0;i<=rows;i++) {
    const {x,y,front,back,thickness,tilt=0} = section(i/rows)
    for (let j=0;j<segments;j++) {
      const angle = j*2*Math.PI/segments
      const chord = .5-.5*Math.cos(angle)
      const offset = thickness*Math.sin(angle)*(1.28-.96*chord)
      vertices.push(x-Math.sin(tilt)*offset,y+Math.cos(tilt)*offset,front+(back-front)*chord)
      if (i===rows) continue
      const a = i*segments+j, b = i*segments+(j+1)%segments
      if (reverse) indices.push(a,b,a+segments,b,b+segments,a+segments)
      else indices.push(a,a+segments,b,b,a+segments,b+segments)
    }
  }
  // Duplicate each end loop so the cap doesn't round off the skin normals.
  for (const row of [0,rows]) {
    if (open === (row ? 'tip' : 'root')) continue
    const start = vertices.length/3
    const first = row*segments*3
    vertices.push(...vertices.slice(first,first+segments*3))
    for (let j=1;j<segments-1;j++) {
      if (reverse !== (row===0)) indices.push(start,start+j,start+j+1)
      else indices.push(start,start+j+1,start+j)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function mainWing(side:number) {
  const orange = new T.Color(0xff5016), metal = new T.Color(0xa4b4be)
  const segments = 64
  function station(t:number) {
    return {x:side*(-7.35+14.85*t),y:.29*t,front:-4.3+6.72*t,back:.96+2.3*t,thickness:.45-.34*t}
  }
  const wing = airfoil(88,t=>{
    const row = t*88
    if (row<=68) return station(row/68)
    const bend = Math.min(1,(row-68)/8)*1.39
    const rise = Math.max(0,(row-76)/12)
    const y = .62*(1-Math.cos(bend))+rise*1.24
    return {
      x:side*(7.5+.62*Math.sin(bend)+rise*.23),y:.29+y,
      front:2.42+y*.88,back:3.26+y*.8,tilt:side*bend,
      thickness:(.11-.055*rise)*(row===88 ? .01 : 1),
    }
  },side>0,segments,'root')
  const colors = new Float32Array(wing.attributes.position.count*3).fill(1)
  for (let i=0;i<wing.attributes.position.count;i++) {
    const j = i%segments
    if (i>=74*segments) orange.toArray(colors,i*3)
    else if (j<=5 || j>=segments-5) metal.toArray(colors,i*3)
  }
  wing.setAttribute('color',new T.BufferAttribute(colors,3))
  // A short fixed fairing remains on the fuselage after the wing departs.
  const root = airfoil(8,t=>{
    const p = station((t-1)*1.25/14.85)
    return {...p,x:p.x+side*10,front:p.front+1,back:p.back+1}
  },side>0,segments,'tip')
  const rim = Array.from({length:segments},(_,i)=>new T.Vector3().fromBufferAttribute(wing.attributes.position,i))
  return {wing,root,rim}
}

export function finPaint(fin:T.BufferGeometry) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ff5016'
  ctx.fillRect(0,0,512,512)
  ctx.fillStyle = '#f5f8fa'
  ctx.beginPath()
  ctx.moveTo(78,512)
  ctx.lineTo(408,103)
  ctx.quadraticCurveTo(355,245,240,512)
  ctx.fill()
  const pos = fin.attributes.position
  const uv = new Float32Array(pos.count*2)
  for (let i=0;i<pos.count;i++) {
    uv[2*i] = (pos.getZ(i)+4.6)/7.6
    uv[2*i+1] = (pos.getY(i)+1)/6.4
  }
  fin.setAttribute('uv',new T.BufferAttribute(uv,2))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

export function fanRotor() {
  const positions:number[] = [], indices:number[] = []
  const blades = 28
  for (let i=0;i<blades;i++) {
    for (let j=0;j<=12;j++) {
      const t = j/12
      const r = .21+.83*t
      for (let k=0;k<=4;k++) {
        const u = k/4-.5
        const angle = i*2*Math.PI/blades+.32*t*t+u*.215
        const z = u*(.25-.14*t)+.055*Math.cos(u*Math.PI)
        const a = positions.length/3
        positions.push(r*Math.cos(angle),r*Math.sin(angle),z)
        if (j<12 && k<4) indices.push(a,a+1,a+5,a+1,a+6,a+5)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
