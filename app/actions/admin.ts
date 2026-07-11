"use server"

import { revalidatePath } from "next/cache"
import { put } from "@vercel/blob"
import { query } from "@/lib/db"
import { isAdmin, signInAdmin, signOutAdmin } from "@/lib/admin"
import { GAMEMODE_ICONS } from "@/lib/tiers"

async function requireAdmin() {
  if (!(await isAdmin())) throw new Error("Unauthorized")
}

async function gamemodeExists(slug: string): Promise<boolean> {
  const rows = await query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM gamemodes WHERE slug = $1`, [slug])
  return (rows[0]?.n ?? 0) > 0
}

export async function loginAction(_prev: unknown, formData: FormData) {
  const code = String(formData.get("code") ?? "")
  const ok = await signInAdmin(code)
  if (!ok) return { error: "Invalid access code." }
  revalidatePath("/admin")
  return { error: null }
}

export async function logoutAction() {
  await signOutAdmin()
  revalidatePath("/admin")
}

export async function createPlayer(formData: FormData) {
  await requireAdmin()
  const username = String(formData.get("username") ?? "").trim()
  const region = String(formData.get("region") ?? "").trim() || null
  if (!username) return
  await query(`INSERT INTO players (username, region) VALUES ($1, $2)`, [username, region])
  revalidatePath("/admin")
  revalidatePath("/")
}

export async function deletePlayer(formData: FormData) {
  await requireAdmin()
  const id = Number(formData.get("id"))
  if (!id) return
  await query(`DELETE FROM player_tiers WHERE player_id = $1`, [id])
  await query(`DELETE FROM players WHERE id = $1`, [id])
  revalidatePath("/admin")
  revalidatePath("/")
}

export async function setTier(formData: FormData) {
  await requireAdmin()
  const playerId = Number(formData.get("playerId"))
  const gamemode = String(formData.get("gamemode") ?? "")
  const tier = Number(formData.get("tier"))
  const tierType = String(formData.get("tierType") ?? "")

  if (!playerId || tier < 1 || tier > 5 || !["HT", "LT"].includes(tierType)) return
  if (!(await gamemodeExists(gamemode))) return

  // Enforce a single HT1 per gamemode: clear any other player's HT1 first.
  if (tierType === "HT" && tier === 1) {
    await query(
      `DELETE FROM player_tiers
       WHERE gamemode = $1 AND tier = 1 AND tier_type = 'HT' AND player_id <> $2`,
      [gamemode, playerId],
    )
  }

  await query(
    `INSERT INTO player_tiers (player_id, gamemode, tier, tier_type)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (player_id, gamemode)
     DO UPDATE SET tier = EXCLUDED.tier, tier_type = EXCLUDED.tier_type`,
    [playerId, gamemode, tier, tierType],
  )
  revalidatePath("/admin")
  revalidatePath("/")
}

export async function removeTier(formData: FormData) {
  await requireAdmin()
  const playerId = Number(formData.get("playerId"))
  const gamemode = String(formData.get("gamemode") ?? "")
  if (!playerId || !gamemode) return
  await query(`DELETE FROM player_tiers WHERE player_id = $1 AND gamemode = $2`, [playerId, gamemode])
  revalidatePath("/admin")
  revalidatePath("/")
}

// ----- Gamemode configuration -----

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

export async function createGamemode(formData: FormData) {
  await requireAdmin()
  const label = String(formData.get("label") ?? "").trim()
  let icon = String(formData.get("icon") ?? "sword").trim()
  if (!label) return
  if (!GAMEMODE_ICONS[icon]) icon = "sword"

  const slug = slugify(label)
  if (!slug) return
  if (await gamemodeExists(slug)) return

  const rows = await query<{ max: number | null }>(`SELECT MAX(sort_order) AS max FROM gamemodes`)
  const nextOrder = (rows[0]?.max ?? -1) + 1

  await query(
    `INSERT INTO gamemodes (slug, label, icon, sort_order) VALUES ($1, $2, $3, $4)`,
    [slug, label, icon, nextOrder],
  )
  revalidatePath("/admin")
  revalidatePath("/")
}

export async function updateGamemodeIcon(formData: FormData) {
  await requireAdmin()
  const id = Number(formData.get("id"))
  let icon = String(formData.get("icon") ?? "").trim()
  if (!id || !GAMEMODE_ICONS[icon]) return
  await query(`UPDATE gamemodes SET icon = $1 WHERE id = $2`, [icon, id])
  revalidatePath("/admin")
  revalidatePath("/")
}

export async function deleteGamemode(formData: FormData) {
  await requireAdmin()
  const id = Number(formData.get("id"))
  if (!id) return
  const rows = await query<{ slug: string }>(`SELECT slug FROM gamemodes WHERE id = $1`, [id])
  const slug = rows[0]?.slug
  if (!slug) return
  await query(`DELETE FROM player_tiers WHERE gamemode = $1`, [slug])
  await query(`DELETE FROM gamemodes WHERE id = $1`, [id])
  revalidatePath("/admin")
  revalidatePath("/")
}

// ----- Title configuration -----

const TITLE_COLORS = [
  "text-amber-400",
  "text-orange-400",
  "text-rose-400",
  "text-red-400",
  "text-red-300",
  "text-emerald-400",
  "text-sky-400",
  "text-muted-foreground",
]

export async function updateTitle(formData: FormData) {
  await requireAdmin()
  const id = Number(formData.get("id"))
  const name = String(formData.get("name") ?? "").trim()
  const min = Number(formData.get("min"))
  let className = String(formData.get("className") ?? "").trim()
  if (!id || !name || Number.isNaN(min)) return
  if (!TITLE_COLORS.includes(className)) className = "text-red-300"
  await query(`UPDATE titles SET name = $1, min_points = $2, class_name = $3 WHERE id = $4`, [
    name,
    min,
    className,
    id,
  ])
  revalidatePath("/admin")
  revalidatePath("/")
}

export async function createTitle(formData: FormData) {
  await requireAdmin()
  const name = String(formData.get("name") ?? "").trim()
  const min = Number(formData.get("min"))
  let className = String(formData.get("className") ?? "").trim()
  if (!name || Number.isNaN(min)) return
  if (!TITLE_COLORS.includes(className)) className = "text-red-300"
  await query(`INSERT INTO titles (name, min_points, class_name) VALUES ($1, $2, $3)`, [name, min, className])
  revalidatePath("/admin")
  revalidatePath("/")
}

export async function deleteTitle(formData: FormData) {
  await requireAdmin()
  const id = Number(formData.get("id"))
  if (!id) return
  await query(`DELETE FROM titles WHERE id = $1`, [id])
  revalidatePath("/admin")
  revalidatePath("/")
}

// ----- Player skin uploads -----

export async function uploadPlayerSkin(formData: FormData) {
  await requireAdmin()
  const playerId = Number(formData.get("playerId"))
  const file = formData.get("skin")
  if (!playerId || !(file instanceof File) || file.size === 0) return

  // "skin" = a raw Minecraft skin texture PNG (face gets pixel-cropped),
  // "upload" = a regular photo shown directly as the avatar.
  const kind = String(formData.get("kind") ?? "upload") === "skin" ? "skin" : "upload"

  const ext = (file.name.split(".").pop() || "png").toLowerCase()
  const blob = await put(`skins/${playerId}-${Date.now()}.${ext}`, file, {
    access: "public",
    addRandomSuffix: true,
  })

  await query(`UPDATE players SET skin_url = $1, skin_source = $2 WHERE id = $3`, [blob.url, kind, playerId])
  revalidatePath("/admin")
  revalidatePath("/")
}

export async function removePlayerSkin(formData: FormData) {
  await requireAdmin()
  const playerId = Number(formData.get("playerId"))
  if (!playerId) return
  await query(`UPDATE players SET skin_url = NULL, skin_source = NULL WHERE id = $1`, [playerId])
  revalidatePath("/admin")
  revalidatePath("/")
}
