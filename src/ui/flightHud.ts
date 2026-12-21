import { fleet, models, type Model } from '../types/fleet'
import type { createAircraft } from '../physics/aircraftBody'
import { failures, type Controls } from '../types'
import type { soundEngine } from '../audio/soundEngine'
import { cameraModes } from '../scene/flightCamera'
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
  dive:'M4 4l15 15M10 19h9v-9M3 11l8-8',
}
function icon(name:keyof typeof paths) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`
}
const errorIcons = ['fire','wing','tail','gear','bird','blast','dive','hydraulic'] as const
function instrument(label:string,unit:string) {
  return `<div><small>${label} <em>${unit}</em></small><output aria-label="${label} ${unit}"></output></div>`
}

export function flightHud(reset: (model?:Model) => void, aircraft: () => ReturnType<typeof createAircraft>, sound: ReturnType<typeof soundEngine>) {
  const root = document.querySelector('main')!
  root.innerHTML = `
    <header>
      <details>
        <summary>${icon('alert')} ERRORS <span>[0]</span></summary>
        <div class="drawer">
          ${failures.map((name,i) => `<button>${icon(errorIcons[i])}${name}<span>OK</span></button>`).join('')}
        </div>
      </details>
      <section aria-label="Flight instruments">
        ${instrument('IAS','KT')}${instrument('ALT','FT')}${instrument('V/S','FPM')}
        ${instrument('G-LOAD','')}${instrument('FUEL','')}${instrument('HDG','')}
      </section>
      <div class="actions">
        <label class="aircraft">Aircraft
          <select aria-label="Aircraft">
            ${models.map(id=>`<option value="${id}">${fleet[id].name}</option>`).join('')}
          </select>
        </label>
        <button id="cam" title="Cycle camera">CAM</button>
        <button id="slow" aria-pressed="false" title="Quarter speed">SLO-MO</button>
        <button id="mute" aria-label="Mute sound" aria-pressed="false" title="Mute (M)">${icon('sound')}</button>
        <button id="reset" aria-label="Reset" title="Reset (R)">${icon('reset')}</button>
        <button id="pause" title="Play or pause (P)">Start flight</button>
      </div>
    </header>
    <div class="alerts" role="alert" aria-atomic="true">
      <span hidden></span><span hidden>PULL UP</span><span hidden>STALL</span><span hidden>SINK RATE</span>
    </div>
    <label class="thrust">
      THR <span>40%</span>
      <input type="range" min="0" max="100" step="1" value="40" aria-label="Thrust" aria-orientation="vertical">
      <kbd>W / S</kbd>
    </label>
    <div class="controls">
      <div class="systems" role="group" aria-label="Aircraft systems">
        <button id="gear" title="Landing gear (G)">Gear <span>UP</span></button>
        <button id="flaps" title="Cycle flaps (F)">Flaps <span>0°</span></button>
        <button id="brake" title="Airbrake and runway braking (B)">Brake <span>OFF</span></button>
        <button id="extinguish" title="Fire extinguisher (E)" aria-label="Fire Extinguisher">Ext <span>2</span></button>
        <button id="dump" title="Fuel dump (D)">Dump <span>OFF</span></button>
        <button id="ap" title="Auto-Level (A)" aria-label="Auto-Level">AP <span>OFF</span></button>
      </div>
      <div class="pad" role="group" aria-label="Flight controls">
        <button data-key="ArrowDown" aria-label="Pitch up"></button>
        <button data-key="ArrowLeft" aria-label="Roll left"></button>
        <button data-key="ArrowRight" aria-label="Roll right"></button>
        <button data-key="ArrowUp" aria-label="Pitch down"></button>
      </div>
    </div>`
  const system = (id:string)=>root.querySelector<HTMLButtonElement>('#'+id)!
  const cam = system('cam'), slow = system('slow')
  let mode = 0, timeScale = 1
  function cameraLabel() {
    cam.title = 'Cycle camera · '+cameraModes[mode]
    cam.setAttribute('aria-label',cam.title)
    cam.classList.toggle('selected',mode!==0)
  }
  cameraLabel()
  cam.onclick = ()=>{
    mode = (mode+1)%cameraModes.length
    cameraLabel()
  }
  slow.onclick = ()=>{
    timeScale = timeScale===1 ? .25 : 1
    slow.setAttribute('aria-pressed',String(timeScale!==1))
    sound.slowMotion(timeScale!==1)
  }
  const flaps = system('flaps'), brake = system('brake'), dump = system('dump')
  const extinguisher = system('extinguish'), ap = system('ap')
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
  const [status, pullUp, stall, sinkRate] = root.querySelectorAll<HTMLElement>('.alerts span')
  const [ias,alt,vertical,gLoad,fuel,heading] = root.querySelectorAll('output')
  const panel = root.querySelector('details')!
  const buttons = panel.querySelectorAll('button')
  const slider = root.querySelector('input')!
  const percent = root.querySelector('.thrust span')!
  const compact = matchMedia('(any-pointer: coarse), (max-width: 1100px), (max-height: 600px)')
  const count = panel.querySelector('summary span')!
  const tags = panel.querySelectorAll('.drawer span')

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
  const selector = root.querySelector('select')!
  selector.value = aircraft().model
  selector.onchange = ()=>{
    const model = models[selector.selectedIndex]
    if (!model || model===aircraft().model) return
    panel.open = false
    mode = 0
    cameraLabel()
    reset(model)
    toggle(paused)
    selector.blur()
  }
  pause.onclick = () => toggle(!paused)
  root.querySelector<HTMLButtonElement>('#reset')!.onclick = restart
  window.addEventListener('blur',()=>{ if (!paused) toggle(true) })
  window.addEventListener('keydown',e=>{
    if (e.target===selector || e.altKey || e.metaKey || e.ctrlKey || e.repeat) return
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
    status.hidden = !warning
    display(status, warning ?? '')
    const degrees = (Math.round(bearing)+360)%360
    display(heading,String(degrees).padStart(3,'0')+'°')
    display(ias,String(Math.round(speed*1.944)))
    display(alt,String(Math.round(core.position.y*3.281)))
    const fpm = Math.round(core.velocity.y*60*3.281)
    display(vertical,(fpm>0 ? '+' : '')+fpm)
    display(gLoad,plane.gForce.toFixed(1))
    gear.disabled = plane.gearBroken || plane.crashed
    gear.classList.toggle('down',plane.gear===1)
    display(gearState,plane.gearBroken ? 'LOST' : plane.gearMoving ? 'MOV' : plane.gear ? 'DOWN' : 'UP')
    const leak = plane.leftLeak || plane.rightLeak
    display(fuel,String(Math.ceil(plane.fuel*10)/10)+'%')
    fuel.classList.toggle('low',leak || plane.fuel<=15)
    fuel.parentElement!.classList.toggle('leak',leak)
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
    display(count,'['+plane.active.size+']')
    panel.classList.toggle('fault',plane.active.size>0)
    buttons.forEach((button,i) => {
      const disabled = !plane.canTrigger(failures[i])
      if (button.disabled !== disabled) button.disabled = disabled
      const active = plane.active.has(failures[i])
      button.classList.toggle('active', active)
      display(tags[i],active ? 'FAIL' : 'OK')
    })
  }
  return {
    controls,update,restart,
    get paused(){ return paused },
    get cameraMode(){ return cameraModes[mode] },
    get timeScale(){ return timeScale },
  }
}
