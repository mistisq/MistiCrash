import type { createAircraft } from '../physics/aircraftBody'
import { failures, type Controls } from '../types'
import type { soundEngine } from '../audio/soundEngine'
import './style.css'

const paths = {
  sound:'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
  mute:'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
  reset:'M3 11a9 9 0 1 1 2 7 M3 4v7h7',
  gear:'M7 3h10M12 3v10M6 13h12 M6 13v2m12-2v2 M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M21 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  alert:'M12 3 2 21h20L12 3z M12 10v4m0 3v.2',
  fire:'M12 22C2 21 3 12 8 8l1 4C13 9 13 5 11 2c10 5 13 17 1 20z',
  wing:'M2 18l9-13h10l-4 5M15 13l-3 5H2 M7 9l5 3-3 2 6 3',
  tail:'M3 19h17l-2-15h-4L9 15l-6 1z M6 12h5',
  bird:'M2 6q8 1 10 7 2-7 10-7l-5 6-5 6-5-6z',
  blast:'M3 3l7 4 4-5 1 7 7-2-4 6 4 5-8-1-3 5-2-6-7 1 5-6z',
  hydraulic:'M12 2C9 7 5 10 5 15a7 7 0 1 0 14 0c0-5-4-8-7-13z M9 15q0 3 3 3',
  flaps:'M2 12l13-4 6 2-6 2H2z M15 13l6 5',
  brake:'M2 16h20M6 14l8-9m-2 9 8-9',
  ap:'M2 12h7l3-7 3 7h7M6 17h12',
  extinguisher:'M8 10q4-6 8 0v11H8zM12 7V4h6M12 4 8 2M8 12h8M5 16v-6q0-5 6-5',
  dive:'M4 4l15 15M10 19h9v-9M3 11l8-8',
}
function icon(name:keyof typeof paths) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`
}
const errorIcons = ['fire','wing','tail','gear','bird','blast','dive','hydraulic'] as const
function gauge(name:string,unit:string) {
  return `<div class="gauge">
    <svg viewBox="0 0 112 72" aria-hidden="true">
      <path d="M8 60a48 48 0 0 1 96 0" class="track"/>
      <path d="M8 60a48 48 0 0 1 96 0" class="reading" pathLength="100"/>
      <path d="M15 60a41 41 0 0 1 82 0" pathLength="100" stroke-dasharray="1 4"/>
    </svg>
    <output aria-label="${name}"></output><small>${unit}</small><div>${name}</div>
  </div>`
}


export function flightHud(reset: () => void, aircraft: () => ReturnType<typeof createAircraft>, sound: ReturnType<typeof soundEngine>) {
  const root = document.querySelector('main')!
  root.innerHTML = `
    <header>
      <div class="brand"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M14 11V5Q16 -3 18 5V11L30 19V22L18 18V26L23 29V31L16 30L9 31V29L14 26V18L2 22V19Z"/></svg>
      <div><strong>Misti<span>Crash</span></strong><aside><b>Pacific Island</b><span> / RWY 36</span></aside></div></div>
      <div class="actions">
        <button id="mute" aria-label="Mute sound" aria-pressed="false" title="Mute (M)">${icon('sound')}</button>
        <button id="reset" aria-label="Reset" title="Reset (R)">${icon('reset')}</button>
        <button id="pause" title="Play or pause (P)">Start flight</button>
      </div>
    </header>
    <div class="compass" aria-label="Heading"><div class="tape"></div><span></span></div>
    <div class="alerts" role="alert" aria-atomic="true">
      <span hidden>PULL UP</span><span hidden>STALL</span><span hidden>SINK RATE</span>
    </div>
    <details>
      <summary>${icon('alert')} Errors</summary>
      ${failures.map((name,i) => `<button>${icon(errorIcons[i])}${name}</button>`).join('')}
    </details>
    <div class="pad" role="group" aria-label="Flight controls">
      <button data-key="ArrowDown" aria-label="Pitch up"></button>
      <button data-key="ArrowLeft" aria-label="Roll left"></button>
      <button data-key="ArrowRight" aria-label="Roll right"></button>
      <button data-key="ArrowUp" aria-label="Pitch down"></button>
    </div>
    <label class="thrust"><div>Thrust <span>40%</span></div>
      <input type="range" min="0" max="100" value="40" aria-label="Thrust">
      <nav><kbd>W</kbd> <kbd>S</kbd> Power</nav>
    </label>
    <section aria-label="Flight instruments">
      ${gauge('Airspeed','KT')}${gauge('Altitude','FT')}${gauge('G-Force','G')}
    </section>
    <div class="systems" role="group" aria-label="Aircraft systems">
      <div class="fuel"><span>Fuel</span><meter min="0" max="100" value="100" aria-label="Fuel remaining"></meter><span>100%</span></div>
      <button id="flaps" title="Cycle flaps (F)">${icon('flaps')}Flaps <span>0°</span></button>
      <button id="brake" title="Airbrake and runway braking (B)">${icon('brake')}Airbrake <span>OFF</span></button>
      <button id="dump" title="Fuel dump (D)">${icon('hydraulic')}Fuel Dump <span>OFF</span></button>
      <button id="extinguish" title="Fire extinguisher (E)" aria-label="Fire Extinguisher">${icon('extinguisher')}Extinguisher <span>2</span></button>
      <button id="ap" title="Auto-Level (A)" aria-label="Auto-Level">${icon('ap')}AP <span>OFF</span></button>
    </div>
    <div class="utilities">
      <button id="gear" title="Landing gear (G)">${icon('gear')} Gear <span>UP</span><kbd>G</kbd></button>
      <nav><kbd>↑ ↓</kbd> Pitch <kbd>← →</kbd> Bank</nav>
    </div>`
  const fuel = root.querySelector('meter')!
  const fuelText = root.querySelector('.fuel span:last-child')!
  const [flaps,brake,dump,extinguisher,ap] = root.querySelectorAll<HTMLButtonElement>('.systems button')
  const shortcuts = new Map([['KeyF',flaps],['KeyB',brake],['KeyD',dump],['KeyE',extinguisher],['KeyA',ap]])
  function bind(button:HTMLButtonElement,action:(plane:ReturnType<typeof createAircraft>)=>void) {
    button.onclick = ()=>{
      if (paused) toggle(false)
      action(aircraft())
    }
  }
  bind(flaps,plane=>plane.cycleFlaps())
  bind(brake,plane=>plane.toggleAirbrake())
  bind(dump,plane=>plane.toggleDump())
  bind(extinguisher,plane=>plane.extinguish())
  bind(ap,plane=>plane.toggleLevel())
  const gear = root.querySelector<HTMLButtonElement>('#gear')!
  const gearState = gear.querySelector('span')!
  const mute = root.querySelector<HTMLButtonElement>('#mute')!
  const heading = root.querySelector('.compass span')!
  const tape = root.querySelector<HTMLElement>('.tape')!
  const bearings = Array.from({length:9},()=>{
    const mark = document.createElement('div')
    tape.append(mark)
    return mark
  })
  const arcs = root.querySelectorAll<SVGPathElement>('.reading')
  window.addEventListener('pointerdown',sound.unlock)
  mute.onclick = ()=>{
    const muted = sound.toggle()
    mute.setAttribute('aria-pressed',String(muted))
    mute.setAttribute('aria-label',muted ? 'Unmute sound' : 'Mute sound')
    mute.innerHTML = icon(muted ? 'mute' : 'sound')
  }
  gear.onclick = ()=>{
    if (paused) toggle(false)
    aircraft().toggleGear()
  }
  const pause = root.querySelector<HTMLButtonElement>('#pause')!
  const status = root.querySelector('b')!
  const [pullUp, stall, sinkRate] = root.querySelectorAll<HTMLElement>('.alerts span')
  const values = root.querySelectorAll('output')
  const panel = root.querySelector('details')!
  const buttons = panel.querySelectorAll('button')
  const slider = root.querySelector('input')!
  const percent = root.querySelector('.thrust span')!
  const compact = matchMedia('(any-pointer: coarse), (max-width: 1100px), (max-height: 600px)')
  panel.open = !compact.matches
  compact.onchange = () => { panel.open = !compact.matches }

  const keys = new Set<string>()
  const pointers = new Map<number, string>()
  const pad = root.querySelectorAll<HTMLButtonElement>('[data-key]')
  let paused = true
  function toggle(value: boolean) {
    paused = value
    if (paused) sound.silence()
    pause.textContent = paused ? 'Resume' : 'Pause'
    keys.clear()
    pointers.clear()
    pad.forEach(button => button.classList.remove('held'))
  }
  function restart() {
    reset()
    toggle(false)
  }
  pause.onclick = () => toggle(!paused)
  root.querySelector<HTMLButtonElement>('#reset')!.onclick = restart
  window.addEventListener('blur',()=>{ if (!paused) toggle(true) })
  window.addEventListener('keydown',e=>{
    if (e.altKey || e.metaKey || e.ctrlKey || e.repeat) return
    sound.unlock()
    shortcuts.get(e.code)?.click()
    if (e.code === 'KeyM') mute.click()
    if (e.code === 'KeyG') gear.click()
    if (e.code === 'KeyP') toggle(!paused)
    if (e.code === 'KeyR') restart()
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyS'].includes(e.code)) {
      e.preventDefault()
      if (paused) toggle(false)
      if (e.code.startsWith('Arrow') && aircraft().autoLevel) aircraft().toggleLevel()
      keys.add(e.code)
    }
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))

  buttons.forEach((button,i) => {
    button.onclick = () => {
      if (paused) toggle(false)
      aircraft().trigger(failures[i])
      if (failures[i] === 'Gear Failure') sound.impact()
      if (compact.matches) panel.open = false
    }
  })
  slider.oninput = () => {
    if (paused) toggle(false)
    aircraft().thrust = slider.valueAsNumber / 100
  }
  const touching = (key: string) => Array.from(pointers.values()).includes(key)
  pad.forEach(button => {
    const key = button.dataset.key!
    button.onpointerdown = e => {
      if (e.button !== 0) return
      if (paused) toggle(false)
      if (aircraft().autoLevel) aircraft().toggleLevel()
      button.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, key)
      button.classList.add('held')
    }
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = (e: PointerEvent) => {
      pointers.delete(e.pointerId)
      button.classList.toggle('held', touching(key))
    }
  })
  const held = (key: string) => Number(keys.has(key) || touching(key))
  const axis = (a:string,b:string) => held(a)-held(b)
  function controls(): Controls {
    return { pitch:axis('ArrowDown','ArrowUp'),roll:axis('ArrowRight','ArrowLeft'),throttle:axis('KeyW','KeyS') }
  }
  function display(element: Element, text: string) {
    if (element.textContent !== text) element.textContent = text
  }
  function indicator(button:HTMLButtonElement,active:boolean,disabled:boolean,value=active ? 'ON' : 'OFF') {
    button.disabled = disabled
    button.classList.toggle('engaged',active)
    display(button.querySelector('span')!,value)
    if (button !== extinguisher && button !== flaps) button.setAttribute('aria-pressed',String(active))
  }
  function update(clearance: number, bearing:number) {
    const plane = aircraft()
    const core = plane.bodies.fuselage
    // Distances are in metres and velocities in metres per second.
    const speed = core.velocity.length()
    const landing = plane.gear === 1 && core.velocity.y > -5
    pullUp.hidden = plane.crashed || landing || clearance >= 30
    stall.hidden = plane.crashed || (landing && clearance<7) || speed >= plane.stallSpeed
    sinkRate.hidden = plane.crashed || core.velocity.y >= -10
    const warning = plane.crashed ? 'Impact · Reset' : !plane.fuel ? 'Fuel empty' :
      plane.active.has('Engine Fire') ? 'Engine Fire' : plane.hydraulic<.99 ? `HYD ${Math.round(plane.hydraulic*100)}%` :
      Array.from(plane.active).at(-1)
    display(status, warning ?? 'Pacific Island')
    status.parentElement!.classList.toggle('warning', Boolean(warning))
    const degrees = (Math.round(bearing)+360)%360
    display(heading,String(degrees).padStart(3,'0')+'°')
    bearings.forEach((mark,i)=>{
      const angle = (Math.floor(degrees/15)*15+(i-4)*15+360)%360
      display(mark,angle%90 ? String(angle) : 'NESW'[angle/90])
    })
    tape.style.transform = `translateX(${-(degrees%15)*3}px)`
    const knots = Math.round(speed*1.944), feet = Math.round(core.position.y*3.281)
    display(values[0],String(knots))
    display(values[1],String(feet))
    display(values[2],plane.gForce.toFixed(1))
    const levels = [knots/260,feet/2000,Math.abs(plane.gForce)/5]
    arcs.forEach((arc,i)=>arc.style.strokeDashoffset = String(100-Math.round(Math.min(1,Math.max(0,levels[i]))*100)))
    gear.disabled = plane.gearBroken || plane.crashed
    gear.classList.toggle('down',plane.gear===1)
    display(gearState,plane.gearBroken ? 'LOST' : plane.gearMoving ? 'MOV' : plane.gear ? 'DOWN' : 'UP')
    const leak = plane.leftLeak || plane.rightLeak
    fuel.value = Math.ceil(plane.fuel*10)/10
    display(fuelText,(leak ? 'LEAK ' : '')+fuel.value+'%')
    fuel.parentElement!.classList.toggle('low',leak || fuel.value<=15)
    indicator(flaps,!!plane.flapTarget,plane.crashed,plane.flapTarget+'°')
    indicator(brake,plane.airbrake,plane.crashed,plane.airbrake ? (plane.onGround ? 'BRK' : 'ON') : 'OFF')
    indicator(dump,plane.dumping,plane.crashed || !plane.fuel)
    indicator(extinguisher,plane.discharging,plane.crashed || !plane.charges || !plane.active.has('Engine Fire'),String(plane.charges))
    indicator(ap,plane.autoLevel,!plane.canLevel)
    const alarm = !plane.crashed && (!pullUp.hidden || !stall.hidden || !sinkRate.hidden || plane.active.has('Engine Fire'))
    const vent = plane.discharging ? .5 : plane.dumping ? .12 : leak ? .05 : 0
    sound.update(paused,plane.crashed || !plane.fuel ? -1 : plane.thrust,
      plane.gearMoving || plane.surfacesMoving,alarm,vent)
    slider.value = String(Math.round(plane.thrust * 100))
    display(percent, slider.value + '%')
    slider.style.setProperty('--power',slider.value+'%')
    buttons.forEach((button,i) => {
      const disabled = !plane.canTrigger(failures[i])
      if (button.disabled !== disabled) button.disabled = disabled
      button.classList.toggle('active', plane.active.has(failures[i]))
    })
  }
  return { controls,update,restart,get paused(){ return paused } }
}
