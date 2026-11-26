import { Router } from 'express'
import { validate } from '#src/middlewares/validate.middleware.js'
import { authenticate, requireRole } from '#src/middlewares/auth.middleware.js'
import { authSchemas } from '#src/schemas/auth.schema.js'
import { walletSchemas } from '#src/schemas/wallet.schema.js'
import { crashSchemas } from '#src/schemas/crash.schema.js'
import { diceSchemas } from '#src/schemas/dice.schema.js'
import { fairnessSchemas } from '#src/schemas/fairness.schema.js'
import { adminSchemas } from '#src/schemas/admin.schema.js'
import { AuthController } from '#src/controllers/auth.controller.js'
import { WalletController } from '#src/controllers/wallet.controller.js'
import { GamesController } from '#src/controllers/games.controller.js'
import { CrashController } from '#src/controllers/crash.controller.js'
import { DiceController } from '#src/controllers/dice.controller.js'
import { FairnessController } from '#src/controllers/fairness.controller.js'
import { AdminController } from '#src/controllers/admin.controller.js'

// Every route reads as: auth → validate(request schema) → controller (→ send with response schema).
export const apiRouter = Router()

apiRouter.post('/auth/register', validate(authSchemas.register.request), AuthController.register)
apiRouter.post('/auth/login', validate(authSchemas.login.request), AuthController.login)
apiRouter.get('/auth/me', authenticate(), AuthController.me)

apiRouter.get('/wallet', authenticate(), WalletController.balance)
apiRouter.get('/wallet/ledger', authenticate(), validate(walletSchemas.ledger.request), WalletController.ledger)
apiRouter.post('/wallet/faucet', authenticate(), WalletController.faucet)

apiRouter.get('/games', GamesController.list)

apiRouter.get('/crash/state', authenticate({ optional: true }), CrashController.state)
apiRouter.post('/crash/bets', authenticate(), validate(crashSchemas.placeBet.request), CrashController.placeBet)
apiRouter.post('/crash/cashout', authenticate(), validate(crashSchemas.cashout.request), CrashController.cashout)

apiRouter.post('/dice/bets', authenticate(), validate(diceSchemas.placeBet.request), DiceController.placeBet)
apiRouter.get('/dice/bets', authenticate(), validate(diceSchemas.listBets.request), DiceController.listBets)
apiRouter.get('/dice/seed', authenticate(), DiceController.seed)
apiRouter.post('/dice/seed/rotate', authenticate(), validate(diceSchemas.rotateSeed.request), DiceController.rotateSeed)

apiRouter.get('/fairness/crash/chain', FairnessController.chain)
apiRouter.get('/fairness/crash/rounds/:id', validate(fairnessSchemas.round.request), FairnessController.round)

const admin = Router()
admin.use(authenticate(), requireRole('admin'))
admin.get('/settings', AdminController.listSettings)
admin.patch('/settings/:game', validate(adminSchemas.updateSetting.request), AdminController.updateSetting)
admin.get('/stats', AdminController.stats)
apiRouter.use('/admin', admin)
