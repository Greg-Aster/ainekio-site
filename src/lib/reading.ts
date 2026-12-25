import { z } from 'astro/zod'

export const topicIds = [
  'overview',
  'legs',
  'body',
  'control',
  'perception',
  'metahuman',
  'v1',
] as const
export const topics = {
  overview: {
    title: 'Understanding Ainekio',
    description:
      'The project, its three robot generations (V1, V2 & V3), and how the systems fit together.',
    reference: 'project-overview',
  },
  legs: {
    title: 'Legs & gait',
    description:
      'Linkage geometry, printed prototypes, movement ranges, and walking experiments.',
    reference: 'gait-development',
  },
  body: {
    title: 'Chassis, shell & power',
    description:
      'Parts, packaging, weight, battery choices, and the evolving assembly.',
    reference: 'ainekio-v2',
  },
  control: {
    title: 'Firmware & connections',
    description: 'Body control, commands, safety, wired and wireless links.',
    reference: 'protocol-and-safety',
  },
  perception: {
    title: 'Vision, face & voice',
    description:
      'Camera observations, target tracking, display, listening, and speech.',
    reference: 'vision-loop',
  },
  metahuman: {
    title: 'Ainekio OS (The Mind)',
    description:
      'Local-first companion software for persistent memory, conversation, nightly consolidation, and robot reflexes.',
    reference: 'ainekio-os',
  },
  v1: {
    title: 'Ainekio V1 (8-servo)',
    description:
      'The 8-servo Ainekio V1 quadruped: hardware, clock-spring leg wiring, OLED faces, and firmware.',
    reference: 'ainekio-v1',
  },
} satisfies Record<
  (typeof topicIds)[number],
  { title: string; description: string; reference: string }
>
export const generations = {
  v1: 'V1 · 8 servos',
  v2: 'V2 "Kanzagroth" · 12 servos',
  v3: 'V3 "Killdozer" · DS3225 PRO',
  both: 'V1 · V2 · V3',
}
export const kinds = {
  reference: 'Build reference',
  theory: 'Mind & theory',
  journal: 'Dated experiment',
  original: 'Early planning note',
}

export const readingSchema = z.object({
  topic: z.enum(topicIds),
  generation: z.enum(['v1', 'v2', 'v3', 'both']),
  kind: z.enum(['journal', 'reference', 'theory', 'original']),
  supersededBy: z.string().min(1).optional(),
  next: z.string().min(1).optional(),
  related: z.array(z.string().min(1)).default([]),
})
export type Reading = z.infer<typeof readingSchema>
type ReadingPost = { id: string; data: { reading?: Reading; title: string } }

export function getReading(post: ReadingPost): Reading {
  if (!post.data.reading)
    throw new Error(`Published article needs reading context: ${post.id}`)
  return post.data.reading
}

export function validateReadingPaths(posts: ReadingPost[]) {
  const slugs = new Set(posts.map(post => post.id))
  for (const post of posts) {
    const reading = getReading(post)
    for (const target of [
      reading.next,
      reading.supersededBy,
      ...reading.related,
      topics[reading.topic].reference,
    ].filter(Boolean)) {
      if (!slugs.has(target!))
        throw new Error(`${post.id}: missing reading destination ${target}`)
    }
    if (
      reading.next === post.id ||
      reading.supersededBy === post.id ||
      reading.related.includes(post.id)
    ) {
      throw new Error(
        `${post.id}: reading links must not point to the same article`,
      )
    }
  }
}
