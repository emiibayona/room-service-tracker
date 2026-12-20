import { parse } from './voice.ts'
export const mode='Reglas en español'
export async function interpret(text:string){ return parse(text) }
