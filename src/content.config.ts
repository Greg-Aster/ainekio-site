import { defineCollection } from 'astro:content'
import { glob } from 'astro/loaders'
import { z } from 'astro/zod'
import { readingSchema } from './lib/reading'
import { postsSchema, specSchema, updatesSchema } from './schemas/content'

const posts = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/posts' }),
  schema: postsSchema
    .extend({ reading: readingSchema.optional() })
    .superRefine((post, ctx) => {
      if (!post.draft && !post.reading) {
        ctx.addIssue({
          code: 'custom',
          path: ['reading'],
          message:
            'Published articles need a topic, robot version, and document type.',
        })
      }
    }),
})
const spec = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/spec' }),
  schema: specSchema,
})
const updates = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/updates' }),
  schema: updatesSchema.extend({
    current: updatesSchema.shape.current.unwrap().extend({
      status: z.string().min(1),
      updated: z.date(),
      note: z.string().min(1),
      nextStop: z.string().min(1),
      areas: z
        .array(
          z.object({
            label: z.string().min(1),
            status: z.string().min(1),
            detail: z.string().min(1),
          }),
        )
        .min(1),
    }),
  }),
})
const avatar = defineCollection({
  loader: () => [],
  schema: z.object({}),
})

export const collections = {
  avatar,
  posts,
  spec,
  updates,
}
