// Baixa os modelos de transcrição e separação de pessoas para a pasta modelos/ (fora do Git).
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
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
  ['voz-3dspeaker-eres2net.onnx', `${SHERPA}/speaker-recongition-models/3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k.onnx`]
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
console.log('Pronto: modelos em', pasta)
