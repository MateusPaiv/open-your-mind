// Gera os ícones do app (barra do sistema e ícone principal) sem depender de programas externos.
// Uso: npm run icones
import { writeFileSync, mkdirSync } from 'node:fs'
import { deflateSync, crc32 } from 'node:zlib'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const pasta = join(dirname(fileURLToPath(import.meta.url)), '..', 'resources')
mkdirSync(pasta, { recursive: true })

// ---------- PNG mínimo ----------
function chunk(tipo, dados) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(dados.length)
  const td = Buffer.concat([Buffer.from(tipo, 'ascii'), dados])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td) >>> 0)
  return Buffer.concat([len, td, crc])
}
function png(largura, altura, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(largura, 0)
  ihdr.writeUInt32BE(altura, 4)
  ihdr[8] = 8 // bits
  ihdr[9] = 6 // RGBA
  const linhas = Buffer.alloc((largura * 4 + 1) * altura)
  for (let y = 0; y < altura; y++) {
    linhas[y * (largura * 4 + 1)] = 0
    rgba.copy(linhas, y * (largura * 4 + 1) + 1, y * largura * 4, (y + 1) * largura * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(linhas)),
    chunk('IEND', Buffer.alloc(0))
  ])
}

// ---------- Símbolo: um anel "aberto" com um ponto no centro ----------
// Coordenadas normalizadas de -1 a 1 (y para baixo).
function simbolo(x, y) {
  const r = Math.hypot(x, y)
  const ang = (Math.atan2(y, x) * 180) / Math.PI // -180..180
  const noAnel = r >= 0.62 && r <= 0.9
  const naAbertura = ang > -75 && ang < -15 // abertura no canto superior direito
  const noPonto = r <= 0.28
  return (noAnel && !naAbertura) || noPonto
}

const SS = 4 // supersampling para bordas suaves
function cobertura(px, py, tam, escala = 1, fn = simbolo) {
  let n = 0
  for (let sy = 0; sy < SS; sy++)
    for (let sx = 0; sx < SS; sx++) {
      const x = ((px + (sx + 0.5) / SS) / tam) * 2 - 1
      const y = ((py + (sy + 0.5) / SS) / tam) * 2 - 1
      if (fn(x / escala, y / escala)) n++
    }
  return n / (SS * SS)
}

function iconeBandeja(tam, cor) {
  const buf = Buffer.alloc(tam * tam * 4)
  for (let y = 0; y < tam; y++)
    for (let x = 0; x < tam; x++) {
      const a = cobertura(x, y, tam, 0.94)
      const i = (y * tam + x) * 4
      buf[i] = cor[0]
      buf[i + 1] = cor[1]
      buf[i + 2] = cor[2]
      buf[i + 3] = Math.round(a * 255)
    }
  return png(tam, tam, buf)
}

function iconeApp(tam) {
  const buf = Buffer.alloc(tam * tam * 4)
  const raio = 0.22 // cantos arredondados
  const margem = 0.08
  const fundo = (x, y) => {
    const lim = 1 - margem
    const qx = Math.max(Math.abs(x) - (lim - raio), 0)
    const qy = Math.max(Math.abs(y) - (lim - raio), 0)
    return Math.hypot(qx, qy) <= raio
  }
  for (let y = 0; y < tam; y++)
    for (let x = 0; x < tam; x++) {
      const i = (y * tam + x) * 4
      const aFundo = cobertura(x, y, tam, 1, fundo)
      const aSimb = cobertura(x, y, tam, 0.5)
      // degradê violeta -> índigo
      const t = (x + y) / (2 * tam)
      const r = Math.round(139 * (1 - t) + 79 * t)
      const g = Math.round(92 * (1 - t) + 70 * t)
      const b = Math.round(246 * (1 - t) + 229 * t)
      buf[i] = Math.round(r * (1 - aSimb) + 255 * aSimb)
      buf[i + 1] = Math.round(g * (1 - aSimb) + 255 * aSimb)
      buf[i + 2] = Math.round(b * (1 - aSimb) + 255 * aSimb)
      buf[i + 3] = Math.round(aFundo * 255)
    }
  return png(tam, tam, buf)
}

// Mac: "Template" = o sistema pinta de preto/branco conforme o tema da barra
writeFileSync(join(pasta, 'trayTemplate.png'), iconeBandeja(16, [0, 0, 0]))
writeFileSync(join(pasta, 'trayTemplate@2x.png'), iconeBandeja(32, [0, 0, 0]))
// Windows: ícone colorido
writeFileSync(join(pasta, 'tray.png'), iconeBandeja(16, [124, 58, 237]))
writeFileSync(join(pasta, 'tray@2x.png'), iconeBandeja(32, [124, 58, 237]))
// Ícone do app (instaladores)
writeFileSync(join(pasta, 'icon.png'), iconeApp(1024))

console.log('Ícones gerados em', pasta)
