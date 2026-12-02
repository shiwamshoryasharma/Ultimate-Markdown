import { readImage } from './readImage'

/**
 * Last-resort recovery for a remote image the browser could not display.
 * 1. A credential-free, referrer-free CORS read (works when the server allows cross-origin reads).
 * 2. The companion extension, only if the user already approved this visit; this never prompts.
 * Authentication, login walls and access rules are never bypassed: if the source refuses, the image stays a link.
 */
export async function recoverImage(url: string): Promise<string> {
  const signal = AbortSignal.timeout(10000)
  try { return await readImage(url, signal) } catch { /* try the extension */ }
  const { getExtensionStatus } = await import('@/services/import/extension')
  if (!getExtensionStatus().approved || !/^https?:/i.test(url)) throw new Error('Image unavailable')
  const { downloadResource } = await import('@/services/import/remote')
  const { data } = await downloadResource(url, 'image', signal)
  if (!data || !/^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(data)) throw new Error('Image unavailable')
  return data
}
