import type { createAircraft } from '../physics/aircraftBody'
import { failures, type Controls } from '../types'
import './style.css'

export function flightHud(reset: () => void, aircraft: () => ReturnType<typeof createAircraft>) {
  const root = document.querySelector('main')!
  root.innerHTML = `
    <header><strong><svg viewBox="0 0 32 32" width="30" height="30" fill="currentColor" aria-hidden="true">
    <path d="M14 11V5Q16 -3 18 5V11L30 19V22L18 18V26L23 29V31L16 30L9 31V29L14 26V18L2 22V19Z"/></svg>Misti<span>Crash</span></strong>
    <div><button id="pause">Start flight</button> <button id="reset" title="Reset (R)">↻ Reset</button></div></header>
    <aside><i></i><b>Alpine Valley</b><span> &nbsp; / &nbsp; RWY 36</span></aside>
    <div class="alerts" role="alert" aria-atomic="true">
      <span hidden>PULL UP</span><span hidden>STALL</span><span hidden>SINK RATE</span>
    </div>
    <details>
      <summary>MistiCrash Failures</summary>
      ${failures.map(name => `<button>${name}</button>`).join('')}
    </details>
    <div class="pad" role="group" aria-label="Flight controls">
      <button data-key="ArrowDown" aria-label="Pitch up"></button>
      <button data-key="ArrowLeft" aria-label="Roll left"></button>
      <button data-key="ArrowRight" aria-label="Roll right"></button>
      <button data-key="ArrowUp" aria-label="Pitch down"></button>
    </div>
    <label class="thrust">Thrust
      <input type="range" min="0" max="100" value="40" aria-label="Thrust">
      <span>40%</span>
    </label>
    <footer><section>
      <label>Airspeed<output></output></label><label>Altitude<output></output></label>
      <label>Integrity<output></output></label>
    </section><nav><kbd>↑ ↓</kbd> Pitch <kbd>← →</kbd> Bank <kbd>W S</kbd> Thrust <kbd>P</kbd> Pause</nav></footer>`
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
    pause.textContent = paused ? 'Resume' : 'Ⅱ  Pause'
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
    if (e.code === 'KeyP') toggle(!paused)
    if (e.code === 'KeyR') restart()
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyS'].includes(e.code)) {
      e.preventDefault()
      if (paused) toggle(false)
      keys.add(e.code)
    }
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))

  buttons.forEach((button,i) => {
    button.onclick = () => {
      if (paused) toggle(false)
      aircraft().trigger(failures[i])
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
  function update(clearance: number) {
    const plane = aircraft()
    const core = plane.bodies.fuselage
    // Distances are in metres and velocities in metres per second.
    const speed = core.velocity.length()
    pullUp.hidden = plane.crashed || clearance >= 30
    stall.hidden = plane.crashed || speed >= 46
    sinkRate.hidden = plane.crashed || core.velocity.y >= -10
    const warning = plane.crashed ? 'Impact · Reset' : Array.from(plane.active).at(-1)
    display(status, warning ?? 'Alpine Valley')
    status.parentElement!.classList.toggle('warning', Boolean(warning))
    display(values[0], Math.round(speed*1.944)+' kt')
    display(values[1], Math.round(core.position.y*3.281)+' ft')
    display(values[2], (100-20*plane.broken)+'%')
    slider.value = String(Math.round(plane.thrust * 100))
    display(percent, slider.value + '%')
    buttons.forEach((button,i) => {
      const disabled = !plane.canTrigger(failures[i])
      if (button.disabled !== disabled) button.disabled = disabled
      button.classList.toggle('active', plane.active.has(failures[i]))
    })
  }
  return { controls,update,restart,get paused(){ return paused } }
}
