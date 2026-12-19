export const parts = ['fuselage', 'leftWing', 'rightWing', 'tail', 'leftEngine', 'rightEngine'] as const
export type Part = typeof parts[number]
export type Vector = [number, number, number]
export type Controls = { pitch: number; roll: number; throttle: number }
