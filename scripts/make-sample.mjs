// Generates a synthetic Instagram "Download Your Information" export ZIP
// matching the file layout and JSON shape our importer understands.
// Output: sample-export.zip at the project root.

import { writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const stageRoot = join(root, '.sample-stage')
const outZip = join(root, 'sample-export.zip')
const jsonDir = join(
  stageRoot,
  'your_instagram_activity',
  'ads_information',
  'ads_and_topics',
)

rmSync(stageRoot, { recursive: true, force: true })
rmSync(outZip, { force: true })
mkdirSync(jsonDir, { recursive: true })

const reelCreators = [
  'cat_vibes', 'dog_daily', 'cooking_lab', 'dance_hq',
  'gym_bro', 'travel_nomad', 'meme_central', 'skate_life',
]
const postCreators = ['news_feed', 'photo_art', 'fashion_daily', 'foodie_life']
const suggestedCreators = ['random_acc_1', 'random_acc_2']

// Deterministic PRNG so regenerations are stable.
let seed = 42
const rand = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff
  return seed / 0x7fffffff
}
const pick = (arr) => arr[Math.floor(rand() * arr.length)]

const START = new Date('2026-02-01T00:00:00Z').getTime()
const END = new Date('2026-04-05T00:00:00Z').getTime()

function makeEntry(author, unix) {
  return {
    string_map_data: {
      Author: { href: `https://instagram.com/${author}`, value: author },
      Time: { timestamp: unix },
    },
  }
}

// Build reels: scatter across the date range with a nightly cluster
// and a couple of binge sessions to exercise the Brainrot Score.
const reels = []
for (let day = START; day <= END; day += 86_400_000) {
  const dailyCount = 20 + Math.floor(rand() * 40) // 20–60 reels/day
  for (let i = 0; i < dailyCount; i++) {
    // Weight towards evening: 17:00–01:00 next day
    const hourBias = rand()
    let hour
    if (hourBias < 0.55) hour = 17 + Math.floor(rand() * 9)       // 17–01
    else if (hourBias < 0.85) hour = 9 + Math.floor(rand() * 8)   // 09–16
    else hour = Math.floor(rand() * 9)                            // 00–08
    const minute = Math.floor(rand() * 60)
    const second = Math.floor(rand() * 60)
    const ts = Math.floor((day + hour * 3600_000 + minute * 60_000 + second * 1000) / 1000)
    reels.push(makeEntry(pick(reelCreators), ts))
  }
}

// Inject a few binge sessions: 15 consecutive views ~20s apart, after midnight.
for (const bingeDay of [START + 5 * 86_400_000, START + 20 * 86_400_000, START + 40 * 86_400_000]) {
  let ts = Math.floor((bingeDay + 1.5 * 3600_000) / 1000) // 01:30
  for (let i = 0; i < 15; i++) {
    reels.push(makeEntry(pick(reelCreators), ts))
    ts += 20 + Math.floor(rand() * 30)
  }
}

const posts = []
for (let day = START; day <= END; day += 86_400_000) {
  const count = Math.floor(rand() * 8)
  for (let i = 0; i < count; i++) {
    const hour = Math.floor(rand() * 24)
    const minute = Math.floor(rand() * 60)
    const ts = Math.floor((day + hour * 3600_000 + minute * 60_000) / 1000)
    posts.push(makeEntry(pick(postCreators), ts))
  }
}

const suggested = []
for (let day = START; day <= END; day += 3 * 86_400_000) {
  suggested.push(
    makeEntry(pick(suggestedCreators), Math.floor((day + 12 * 3600_000) / 1000)),
  )
}

writeFileSync(
  join(jsonDir, 'videos_watched.json'),
  JSON.stringify({ impressions_history_videos_watched: reels }, null, 2),
)
writeFileSync(
  join(jsonDir, 'posts_viewed.json'),
  JSON.stringify({ impressions_history_posts_seen: posts }, null, 2),
)
writeFileSync(
  join(jsonDir, 'suggested_accounts_viewed.json'),
  JSON.stringify({ impressions_history_chaining_seen: suggested }, null, 2),
)

// Zip it with PowerShell's Compress-Archive (no npm dep needed).
execSync(
  `powershell -Command "Compress-Archive -Path '${stageRoot}\\*' -DestinationPath '${outZip}' -Force"`,
  { stdio: 'inherit' },
)

rmSync(stageRoot, { recursive: true, force: true })

console.log(`\nGenerated ${outZip}`)
console.log(`  reels:      ${reels.length}`)
console.log(`  posts:      ${posts.length}`)
console.log(`  suggested:  ${suggested.length}`)
console.log(`  total:      ${reels.length + posts.length + suggested.length}`)
