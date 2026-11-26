import { createContext } from '#src/libs/context.js'
import { send } from '#src/helpers/response.helpers.js'
import { fairnessSchemas } from '#src/schemas/fairness.schema.js'
import { GetCrashChainService } from '#src/services/fairness/getCrashChain.service.js'
import { GetCrashRoundProofService } from '#src/services/fairness/getCrashRoundProof.service.js'

export class FairnessController {
  static async chain (req, res) {
    const result = await GetCrashChainService.run({}, createContext({ log: req.log }))
    send(res, 200, result, fairnessSchemas.chain.response)
  }

  static async round (req, res) {
    const result = await GetCrashRoundProofService.run({ roundId: req.valid.params.id }, createContext({ log: req.log }))
    send(res, 200, result, fairnessSchemas.round.response)
  }
}
