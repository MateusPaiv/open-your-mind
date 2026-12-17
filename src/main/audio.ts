// Arquivos WAV (16 kHz, mono, 16 bits) e medição de energia
import { closeSync, openSync, readFileSync, statSync, writeFileSync, writeSync } from 'node:fs'

export const TAXA = 16000
const BYTES_POR_SEG = TAXA * 2

export function cabecalhoWav(bytesDados: number): Buffer {
  const b = Buffer.alloc(44)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + bytesDados, 4)
  b.write('WAVE', 8)
  b.write('fmt ', 12)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20) // PCM
  b.writeUInt16LE(1, 22) // mono
  b.writeUInt32LE(TAXA, 24)
  b.writeUInt32LE(BYTES_POR_SEG, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(bytesDados, 40)
  return b
}

/** Arquivo gravado aos poucos: acerta o cabeçalho pelo tamanho real (usado também após uma queda). */
export function corrigirCabecalho(arquivo: string): number {
  const bytes = Math.max(0, statSync(arquivo).size - 44)
  const pares = bytes - (bytes % 2)
  const fd = openSync(arquivo, 'r+')
  try {
    writeSync(fd, cabecalhoWav(pares), 0, 44, 0)
  } finally {
    closeSync(fd)
  }
  return pares / BYTES_POR_SEG
}

/** Lê as amostras (aceita cabeçalhos maiores que 44 bytes). Copia para memória própria do processo. */
export function lerAmostras(arquivo: string): Int16Array {
  const dados = readFileSync(arquivo)
  const achou = dados.indexOf('data', 12)
  const inicio = achou >= 0 ? achou + 8 : 44
  const n = Math.floor((dados.length - inicio) / 2)
  const saida = new Int16Array(n)
  for (let i = 0; i < n; i++) saida[i] = dados.readInt16LE(inicio + i * 2)
  return saida
}

export function escreverWav(arquivo: string, amostras: Int16Array): void {
  const corpo = Buffer.from(amostras.buffer, amostras.byteOffset, amostras.byteLength)
  writeFileSync(arquivo, Buffer.concat([cabecalhoWav(corpo.length), corpo]))
}

export function duracaoArquivo(arquivo: string): number {
  return Math.max(0, statSync(arquivo).size - 44) / BYTES_POR_SEG
}

/**
 * Energia em janelas de 20 ms e um limiar de "tem voz" adaptado ao ruído de fundo.
 * Usado para filtrar frases que o transcritor inventa no silêncio.
 */
export function medidorDeVoz(amostras: Int16Array) {
  const janela = TAXA / 50
  const energia: number[] = []
  for (let i = 0; i + janela <= amostras.length; i += janela) {
    let soma = 0
    for (let j = i; j < i + janela; j++) soma += amostras[j] * amostras[j]
    energia.push(Math.sqrt(soma / janela))
  }
  const ordenada = [...energia].sort((a, b) => a - b)
  const fundo = ordenada[Math.floor(ordenada.length * 0.2)] ?? 0
  const limiar = Math.max(300, fundo * 3)
  const alto = (k: number) => (energia[k] ?? 0) > limiar
  /** Quantos ms com voz existem entre de e ate */
  const msComVoz = (deMs: number, ateMs: number) => {
    let n = 0
    for (let k = Math.floor(deMs / 20); k <= Math.min(energia.length - 1, Math.ceil(ateMs / 20)); k++) if (alto(k)) n++
    return n * 20
  }
  return { msComVoz }
}
