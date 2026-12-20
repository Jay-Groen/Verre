import { useEffect, useState } from 'react'
import type { Cover, Trip } from '../types'
import { useStore } from '../store'
import { loadFile, removeFiles, saveFile } from './files'

/** Breedste kant van een bewaarde omslagfoto: scherp op een groot scherm, maar klein om te laden. */
const MAX_SIDE = 1920

/** Verkleint een gekozen foto tot een JPEG. Locatiegegevens uit de camera vallen daarbij weg. */
export async function prepareCover(file: File): Promise<File> {
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(file)
  } catch {
    throw new Error('Deze afbeelding kan je browser niet openen. Probeer een JPG of PNG.')
  }
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bmp.width * k))
  canvas.height = Math.max(1, Math.round(bmp.height * k))
  const ctx = canvas.getContext('2d')!
  // Doorzichtige PNG's krijgen wit in plaats van zwart.
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.82))
  if (!blob) throw new Error('Foto omzetten mislukt')
  return new File([blob], 'omslag.jpg', { type: 'image/jpeg' })
}

/** Bewaart een nieuwe foto en/of uitsnede en ruimt de vorige foto op. */
export async function saveCover(trip: Trip, file: File | null, y: number) {
  const { updateTrip } = useStore.getState()
  if (!file) {
    updateTrip(trip.id, (t) => {
      if (t.cover) t.cover.y = y
    })
    return
  }
  const att = await saveFile(trip.id, file)
  const old = useStore.getState().trips.find((t) => t.id === trip.id)?.cover
  updateTrip(trip.id, (t) => {
    t.cover = { ...att, y }
  })
  if (old) removeFiles([old])
}

export function removeCover(trip: Trip) {
  const old = trip.cover
  useStore.getState().updateTrip(trip.id, (t) => {
    delete t.cover
  })
  if (old) removeFiles([old])
}

/** Geeft een gedupliceerde reis een eigen kopie van de foto (op de achtergrond, best effort). */
export async function copyCover(from: Trip, toId: string) {
  if (!from.cover) return
  try {
    const blob = await loadFile(from.cover)
    const file = new File([blob], 'omslag.jpg', { type: 'image/jpeg' })
    for (let n = 0; n < 5; n++) {
      // De nieuwe reis moet eerst in je account staan voordat er een bestand bij mag.
      if (useStore.getState().mode === 'cloud') await new Promise((r) => setTimeout(r, 1500))
      try {
        const att = await saveFile(toId, file)
        const y = from.cover.y
        useStore.getState().updateTrip(toId, (t) => {
          t.cover = { ...att, y }
        })
        return
      } catch {
        /* nog een keer */
      }
    }
  } catch {
    /* dan zonder foto */
  }
}

interface Loaded {
  url: string
  /** Piepkleine versie, uitgerekt als zachte kleurwaas achter de pagina. */
  tint?: string
}
const cache = new Map<string, Promise<Loaded>>()

async function load(cover: Cover): Promise<Loaded> {
  const blob = await loadFile(cover)
  const url = URL.createObjectURL(blob)
  try {
    const bmp = await createImageBitmap(blob, { resizeWidth: 16, resizeHeight: 10, resizeQuality: 'high' })
    const c = document.createElement('canvas')
    c.width = 16
    c.height = 10
    c.getContext('2d')!.drawImage(bmp, 0, 0)
    return { url, tint: c.toDataURL() }
  } catch {
    return { url }
  }
}

/** Adres van de omslagfoto; undefined zolang hij laadt, null als dat niet lukt. */
export function useCover(cover: Cover): Loaded | null | undefined {
  const [res, setRes] = useState<{ path: string; value: Loaded | null }>()
  const path = cover.path
  useEffect(() => {
    let live = true
    let p = cache.get(path)
    if (!p) {
      p = load(cover)
      cache.set(path, p)
      p.catch(() => cache.delete(path)) // later opnieuw proberen
    }
    p.then(
      (value) => live && setRes({ path, value }),
      () => live && setRes({ path, value: null }),
    )
    return () => {
      live = false
    }
  }, [path]) // eslint-disable-line react-hooks/exhaustive-deps
  return res?.path === path ? res.value : undefined
}
