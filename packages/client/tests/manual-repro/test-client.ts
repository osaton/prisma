import {
  Prisma,
  PrismaClient,
} from '../functional/extensions/.generated/extensions.client (provider=postgresql)/generated/prisma/client'

export function createClient() {
  const prisma = new PrismaClient()

  const xprisma = prisma.$extends({
    client: {
      get test() {
        const ctx = Prisma.getExtensionContext(this)
        return ctx.user.findMany()
      },
    },
  })

  const tota = xprisma.test

  tota.user.findMany()
}
