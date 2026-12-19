import { AVATAR_LARGE_SIZE, AVATAR_SMALL_SIZE } from '@gentle-brothers/shared'

export interface CropArea {
  x: number
  y: number
  width: number
  height: number
}

export interface CroppedAvatar {
  contentType: 'image/webp' | 'image/jpeg'
  small: Blob
  large: Blob
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('image load failed'))
    img.src = src
  })
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
}

/**
 * 고른 영역을 정사각형으로 잘라 작은 사진(표시용)과 큰 사진(크게 보기용)으로 줄인다.
 * 캔버스로 다시 그리므로 촬영 위치 등 EXIF는 남지 않는다. WebP를 못 만드는 브라우저는 JPEG로 만든다.
 */
export async function cropAvatar(src: string, area: CropArea): Promise<CroppedAvatar> {
  const img = await loadImage(src)
  const render = async (target: number, quality: number, type: string) => {
    const size = Math.min(target, Math.round(area.width))
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas unavailable')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, size, size)
    return toBlob(canvas, type, quality)
  }
  for (const type of ['image/webp', 'image/jpeg'] as const) {
    const [small, large] = await Promise.all([render(AVATAR_SMALL_SIZE, 0.8, type), render(AVATAR_LARGE_SIZE, 0.85, type)])
    if (small?.type === type && large?.type === type) return { contentType: type, small, large }
  }
  throw new Error('image encode failed')
}
