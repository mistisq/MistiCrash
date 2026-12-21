import * as T from 'three'

import { city, landmarks } from './landmarks'

export const seaLevel = -5

// The skyline and airport share their footprints with the static colliders.
type Building = { x:number; z:number; w:number; d:number; h:number; color:number; base:number }
export const buildings: Building[] = []
const rand = T.MathUtils.seededRandom
rand(42)
for (let row=0; row<city.blocks; row++) {
  for (let col=0; col<city.blocks; col++) {
    if (rand()<.08) continue
    const x = city.x + (col+.5)*city.step, z = city.z + (row+.5)*city.step
    const w = 30+rand()*28, d = 32+rand()*27
    const h = 24 + rand()**3*192 + 212*Math.exp(-((col-8)**2+(row-6)**2)/10)
    const color = [0xa8c6d1,0x6896af,0xe2d3bc,0x9bb1ba,0x537595][Math.floor(rand()*5)]
    buildings.push({x,z,w,d,h,color,base:0})
    if (h>105) buildings.push({x,z,w:w*.64,d:d*.64,h:h*.16,color,base:h})
  }
}
for (const z of [780,920,1060]) {
  buildings.push({x:-304,z,w:110,d:108,h:28,color:0xd8e0e5,base:0})
}

function canvas(width:number,height:number) {
  const surface = document.createElement('canvas')
  surface.width = width
  surface.height = height
  const texture = new T.CanvasTexture(surface)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return {ctx:surface.getContext('2d')!,texture}
}

function facade(hangar:boolean) {
  const {ctx,texture} = canvas(512,512)
  const emission = canvas(512,512)
  ctx.fillStyle = hangar ? '#97a5ad' : '#27384a'
  ctx.fillRect(0,0,512,512)
  if (hangar) {
    for (let i=0;i<512;i+=8) {
      ctx.fillStyle = '#bdc8cc'
      ctx.fillRect(i,0,5,512)
    }
    ctx.fillStyle = '#334453'
    ctx.fillRect(28,112,456,400)
    for (let x=32;x<484;x+=56) {
      ctx.fillStyle = '#697786'
      ctx.fillRect(x,120,52,392)
      for (let y=128;y<512;y+=24) {
        ctx.fillStyle = '#8798a5'
        ctx.fillRect(x,y,52,3)
      }
      emission.ctx.fillStyle = '#ffca79'
      emission.ctx.fillRect(x,68,52,24)
    }
  } else {
    for (let y=0;y<512;y+=16) {
      const occupied = rand()<.33
      for (let x=0;x<512;x+=32) {
        ctx.fillStyle = rand()<.55 ? '#8eaac3' : '#6c8fa6'
        ctx.fillRect(x+1,y+1,29,12)
        if (rand()<(occupied ? .41 : .053)) {
          emission.ctx.fillStyle = rand()<.8 ? '#ffc986' : '#ffe5b8'
          emission.ctx.fillRect(x+2,y+2,27,10)
        }
      }
    }
    ctx.fillStyle = '#bac7cb'
    for (let x=0;x<512;x+=128) ctx.fillRect(x,0,4,512)
  }
  return new T.MeshStandardMaterial({
    map:texture,emissiveMap:emission.texture,emissive:0xffe3bb,emissiveIntensity:hangar ? 1.65 : .48,
    roughness:hangar ? .38 : .12,metalness:hangar ? .4 : .73,
  })
}

function skyline(scene:T.Scene) {
  const matrix = new T.Matrix4(), tint = new T.Color()
  const roof = new T.MeshStandardMaterial({color:0x8593a1,roughness:.6})
  for (const hangar of [false,true]) {
    const walls = facade(hangar)
    const set = buildings.filter(b=>(b.z>0 && b.w>50)===hangar)
    const block = new T.BoxGeometry()
    const towers = new T.InstancedMesh(block,[walls,walls,roof,roof,walls,walls],set.length)
    set.forEach(({x,z,w,d,h,color,base},i)=>{
      towers.setMatrixAt(i,matrix.makeScale(w,h,d).setPosition(x,base+h/2,z))
      towers.setColorAt(i,tint.set(color))
    })
    towers.castShadow = towers.receiveShadow = true
    scene.add(towers)
  }
  const {ctx,texture} = canvas(128,128)
  ctx.fillStyle = '#34454b'
  ctx.fillRect(0,0,128,128)
  ctx.strokeStyle = '#ffcf52'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.arc(64,64,55,0,2*Math.PI)
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 80px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('H',64,93)
  // Bound rooftop batches by district so a single visible antenna doesn't
  // force the entire city into every camera and shadow pass.
  const pad = new T.CircleGeometry(.5,20).rotateX(-Math.PI/2)
  const paint = new T.MeshStandardMaterial({map:texture})
  const mast = new T.CylinderGeometry(.14,.48,1,6)
  const lens = new T.SphereGeometry(.65,6,4)
  const light = new T.MeshBasicMaterial({color:new T.Color(12,.07,.01)})
  const districts = Array.from({length:4},()=>[] as number[])
  buildings.forEach(({x,z,h,base},i)=>{
    if (z>0 || (!base && h>105)) return
    const middle = city.step*city.blocks/2
    districts[Number(x>city.x+middle)+2*Number(z>city.z+middle)].push(i)
  })
  for (const ids of districts) {
    const pads = new T.InstancedMesh(pad,paint,ids.length)
    const antennas = new T.InstancedMesh(mast,roof,ids.length)
    const beacons = new T.InstancedMesh(lens,light,ids.length)
    pads.count = antennas.count = beacons.count = 0
    for (const i of ids) {
      const {x,z,w,d,h,base} = buildings[i]
      const top = base+h
      if (i%4===0) {
        const diameter = Math.min(w,d)*.8
        pads.setMatrixAt(pads.count++,matrix.makeScale(diameter,1,diameter).setPosition(x,top+.1,z))
      } else if (top>95) {
        antennas.setMatrixAt(antennas.count++,matrix.makeScale(1,18,1).setPosition(x,top+9,z))
        beacons.setMatrixAt(beacons.count++,matrix.makeTranslation(x,top+18,z))
      }
    }
    for (const batch of [pads,antennas,beacons]) {
      if (!batch.count) continue
      batch.computeBoundingSphere()
      batch.frustumCulled = true
      scene.add(batch)
    }
  }
}

// Encode distance to the nearest dry heightfield sample for the surf shader.
function coastline(heights:number[][]) {
  const size = heights.length
  const values = new Uint8Array(size*size)
  for (let i=0;i<size;i++) for (let j=0;j<size;j++) {
    let nearest = 16
    for (let dx=-3;dx<=3;dx++) for (let dz=-3;dz<=3;dz++) {
      if (heights[i+dx]?.[j+dz]>seaLevel) nearest=Math.min(nearest,dx*dx+dz*dz)
    }
    values[j*size+i] = Math.round(255*(1-Math.sqrt(nearest)/4))
  }
  const map = new T.DataTexture(values,size,size,T.RedFormat)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export function island(scene:T.Scene,heights:number[][],spacing:number,sunlight:T.Vector3) {
  skyline(scene)
  landmarks(scene)
  const time = {value:0}
  const ocean = new T.Mesh(new T.PlaneGeometry(48000,48000,32,32).rotateX(-Math.PI/2),
    new T.ShaderMaterial({
      uniforms:{time,coast:{value:coastline(heights)},span:{value:heights.length*spacing},
        horizon:{value:scene.fog?.color},sunlight:{value:sunlight}},
      vertexShader:`
        varying vec3 point;
        void main(){
          point = (modelMatrix * vec4(position,1.)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(point,1.);
        }`,
      fragmentShader:`
        varying vec3 point;
        uniform float time,span;
        uniform sampler2D coast;
        uniform vec3 horizon,sunlight;
        float swell(vec2 p) {
          return sin(dot(p,vec2(.21,.56))+time+sin(p.x*.19-time))*.55
               + sin(dot(p,vec2(-.41,.37))-time*1.43)*.31
               + sin(p.y*1.56+sin(p.x*.77-time)*2.+time*1.9)*.14;
        }
        void main(){
          vec3 view = cameraPosition-point;
          float dist = length(view);
          vec2 p = point.xz;
          float wave = swell(p);
          vec3 normal = normalize(vec3(wave-swell(p+vec2(.6,0.)),1.,wave-swell(p+vec2(0.,.6))));
          vec3 reflection = reflect(-view/dist,normal);
          float glint = max(dot(reflection,sunlight),0.);
          float shore = texture2D(coast,vec2(.5)+vec2(p.x,-p.y)/span).r;
          float edge = shore+.023*wave+.018*sin(time*1.6+p.y*.23);
          float foam = smoothstep(.69,.78,edge) + .3*smoothstep(.55,.94,sin(edge*110.-time*2.))*smoothstep(.43,.72,edge);
          foam *= 1.-smoothstep(2500.,6300.,dist);
          float fresnel = pow(1.-clamp(view.y/dist,0.,1.),5.);
          vec3 color = mix(vec3(.008,.135,.21),vec3(.02,.45,.43),shore);
          color = mix(color,vec3(.39,.57,.69),fresnel*.72);
          color += wave*.036 + vec3(.93,.95,.87)*foam;
          color += vec3(1.,.6,.23)*(.4*pow(glint,14.)+3.7*pow(glint,280.));
          color = mix(color,horizon,1.-exp(-.0000000256*dist*dist));
          gl_FragColor = vec4(color,1.);
          #include <colorspace_fragment>
        }`,
    }))
  ocean.position.y = seaLevel+.12
  scene.add(ocean)
  return (dt:number)=>{ time.value += dt }
}
