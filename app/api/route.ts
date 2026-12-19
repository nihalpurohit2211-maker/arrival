import { handle } from '../../src/api.ts'
import { Store } from '../../src/store.ts'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
let db: Store | undefined
async function run(request: Request) {
  db ??= new Store(process.env.AW_DB || 'arrival.sqlite')
  return handle(request, db)
}
export { run as GET, run as POST }
