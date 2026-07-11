import { Leaderboard } from "@/components/leaderboard"
import { SiteHeader } from "@/components/site-header"
import { getAllRanking, getGamemodeRanking, getGamemodes, getPlayers, getTitles } from "@/lib/data"
import type { Player } from "@/lib/data"

export const dynamic = "force-dynamic"

export default async function HomePage() {
  const gamemodes = await getGamemodes()
  const [all, players, titles, ...perMode] = await Promise.all([
    getAllRanking(),
    getPlayers(),
    getTitles(),
    ...gamemodes.map((gm) => getGamemodeRanking(gm.slug)),
  ])

  const rankings: Record<string, Player[]> = {}
  gamemodes.forEach((gm, i) => {
    rankings[gm.slug] = perMode[i]
  })

  return (
    <main className="min-h-dvh">
      <SiteHeader titles={titles} />
      <div className="mx-auto max-w-2xl px-4 py-6 lg:max-w-7xl lg:px-8 lg:py-8">
        <Leaderboard
          gamemodes={gamemodes}
          all={all}
          rankings={rankings}
          players={players}
          titles={titles}
        />
      </div>
    </main>
  )
}
