// Baixa os modelos de transcrição e separação de pessoas para a pasta modelos/ (fora do Git).
// Com --resumo, baixa também o modelo que resume as reuniões (5,7 GB, opcional).
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { tmpdir } from 'node:os'

const pasta = join(process.cwd(), 'modelos')
mkdirSync(pasta, { recursive: true })

const SHERPA = 'https://github.com/k2-fsa/sherpa-onnx/releases/download'
const arquivos = [
  ['ggml-large-v3-turbo-q5_0.bin', 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin'],
  ['ggml-silero-v5.1.2.bin', 'https://huggingface.co/ggml-org/whisper-vad/resolve/main/ggml-silero-v5.1.2.bin'],
  ['voz-titanet-small.onnx', `${SHERPA}/speaker-recongition-models/nemo_en_titanet_small.onnx`]
]

async function baixar(url, destino) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${r.status} ao baixar ${url}`)
  await pipeline(Readable.fromWeb(r.body), createWriteStream(destino + '.parcial'))
  renameSync(destino + '.parcial', destino)
}

for (const [nome, url] of arquivos) {
  const destino = join(pasta, nome)
  if (existsSync(destino)) {
    console.log(`✓ ${nome} (já existe)`)
    continue
  }
  console.log(`↓ ${nome}…`)
  await baixar(url, destino)
}

const seg = join(pasta, 'segmentacao-pyannote-3.onnx')
if (existsSync(seg)) console.log('✓ segmentacao-pyannote-3.onnx (já existe)')
else {
  console.log('↓ segmentacao-pyannote-3.onnx…')
  const tmp = join(tmpdir(), 'oym-segmentacao')
  rmSync(tmp, { recursive: true, force: true })
  mkdirSync(tmp, { recursive: true })
  await baixar(`${SHERPA}/speaker-segmentation-models/sherpa-onnx-pyannote-segmentation-3-0.tar.bz2`, join(tmp, 'seg.tar.bz2'))
  execFileSync('tar', ['-xjf', join(tmp, 'seg.tar.bz2'), '-C', tmp])
  renameSync(join(tmp, 'sherpa-onnx-pyannote-segmentation-3-0', 'model.onnx'), seg)
  rmSync(tmp, { recursive: true, force: true })
}

if (process.argv.includes('--resumo')) {
  const nome = 'Qwen3.5-9B-Q4_K_M.gguf'
  const versao = '3885219b6810b007914f3a7950a8d1b469d598a5'
  const sha256 = '03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8'
  const destino = join(pasta, nome)
  if (existsSync(destino)) console.log(`✓ ${nome} (já existe)`)
  else {
    console.log(`↓ ${nome} (5,7 GB, pode demorar)…`)
    const r = await fetch(`https://huggingface.co/unsloth/Qwen3.5-9B-GGUF/resolve/${versao}/${nome}`)
    if (!r.ok) throw new Error(`${r.status} ao baixar ${nome}`)
    await pipeline(Readable.fromWeb(r.body), createWriteStream(destino + '.baixando'))
    const conta = createHash('sha256')
    await pipeline(createReadStream(destino + '.baixando'), conta)
    if (conta.digest('hex') !== sha256) {
      rmSync(destino + '.baixando', { force: true })
      throw new Error('O arquivo chegou com defeito. Rode o comando de novo.')
    }
    renameSync(destino + '.baixando', destino)
  }
}
console.log('Pronto: modelos em', pasta)
