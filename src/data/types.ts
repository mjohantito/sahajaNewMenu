export type Category = { id: string; label: string }

export type Choice = {
  id: string
  label: string
  /** Rupiah added to the price when chosen (0 = free). */
  priceDelta: number
  /** Pre-selected when the product opens (single-select groups). */
  default?: boolean
}

export type OptionGroup = {
  id: string
  label: string
  type: 'single' | 'multi'
  choices: Choice[]
}

export type Product = {
  id: string
  name: string
  categoryId: string
  shortDescription: string
  longDescription: string
  /** Path relative to /public, e.g. "images/es-kopi-susu.webp", or an https URL (synced menus). */
  image: string
  /** Optional smaller image for rail/grid/recommendation cards (~600x600). Falls back to `image`. */
  thumb?: string
  /**
   * "cutout" = transparent background (WebP/PNG cut-out), shown over the tint circle.
   * "photo"  = normal square photo, shown rounded with a soft shadow. Default: "photo".
   */
  imageType?: 'cutout' | 'photo'
  /** Backdrop circle colour behind the product, per theme. */
  tint?: { light: string; dark: string }
  /** Served hot: the hero shows a gentle steam effect. */
  hot?: boolean
  /** Base price in rupiah. */
  price: number
  promo?: { price: number }
  optionGroups: OptionGroup[]
  recommendationIds: string[]
  /** Branch slugs (see `?branch=`) where this product is not shown. */
  hiddenInBranches?: string[]
}

export type Branch = { slug: string; label: string }

export type Menu = {
  categories: Category[]
  products: Product[]
  /** Optional list of branches, only used to catch typos in `hiddenInBranches`. */
  branches?: Branch[]
}
