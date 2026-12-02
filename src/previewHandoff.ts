// Shared by the tablet app (src/preview.ts) and the admin page: no imports on purpose, so the
// admin bundle does not pull in the tablet's menu or sync code.
import type { Menu } from './data/types.ts'

export const PREVIEW_KEY = 'kb-preview'

export type PreviewHandoff = {
  data: Menu
  /** Absolute URL prefix of the draft's relative photo paths (the photo bucket). */
  imageBase: string
  /** Show the menu as this branch sees it (null = every product). */
  branch: string | null
}
