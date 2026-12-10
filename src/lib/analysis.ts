import { z } from 'zod'

export const MAX_FILE_BYTES = 10_000_000
export const MAX_TEXT_LENGTH = 120_000
export const MAX_REQUEST_BYTES = 750_000
export const MAX_ANALYSIS_MS = 600_000
export const ANALYSIS_STREAM_TYPE = 'application/x-ndjson'

const languages = new Set(
  'aa ab ae af ak am an ar as av ay az ba be bg bh bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu'.split(
    ' ',
  ),
)
const currencies = new Set([
  ...Intl.supportedValuesOf('currency'),
  ...'BOV CHE CHW CLF COU MXV USN UYI UYW VED XAG XAU XBA XBB XBC XBD XDR XPD XPT XSU XTS XUA XXX'.split(
    ' ',
  ),
])

const label = z.string().trim().min(1).max(400)
export const pdfFileNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(/\.pdf$/i)
const pages = z.number().int().positive()
const date = z.iso.date()
const documentFields = z.strictObject({
  language: z.string().refine((value) => languages.has(value)),
  type: z.enum(['faktura', 'umowa', 'oferta', 'raport', 'inne']),
  title: label.nullable(),
  date: date.nullable(),
})

export const submissionSchema = z.strictObject({
  fileName: pdfFileNameSchema,
  pages,
  text: z.string().trim().min(1).max(MAX_TEXT_LENGTH),
})

export const modelSchema = z.strictObject({
  document: documentFields,
  summary: z.string().trim().min(1).max(3000),
  keyPoints: z.array(label).min(3).max(7),
  entities: z.strictObject({
    organizations: z.array(label).max(100),
    people: z.array(label).max(100),
  }),
  amounts: z
    .array(
      z.strictObject({
        value: z.number(),
        currency: z.string().refine((value) => currencies.has(value)),
        context: label,
      }),
    )
    .max(100),
  dates: z.array(z.strictObject({ date, context: label })).max(100),
  keywords: z.array(label).max(50),
})

export const analysisSchema = modelSchema
  .extend({
    document: documentFields.extend({ fileName: pdfFileNameSchema, pages }),
  })
  .superRefine(({ document, summary }, ctx) => {
    if (!languages.has(document.language)) return
    const segmenter = new Intl.Segmenter(document.language, {
      granularity: 'sentence',
    })
    const sentences = Array.from(segmenter.segment(summary)).filter(
      ({ segment }) => /[\p{L}\p{N}]/u.test(segment),
    )
    if (sentences.length < 3 || sentences.length > 5) {
      ctx.addIssue({
        code: 'custom',
        path: ['summary'],
        message: 'Podsumowanie wymaga 3–5 zdań.',
      })
    }
  })

export type Analysis = z.infer<typeof analysisSchema>
export type Submission = z.infer<typeof submissionSchema>

export const analysisEventSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('progress'), message: z.string() }),
  z.object({ kind: z.literal('error'), message: z.string() }),
  z.object({ kind: z.literal('result'), result: analysisSchema }),
])

export type AnalysisEvent = z.infer<typeof analysisEventSchema>
