import { ajv } from '#src/libs/ajv.js'
import { withTransaction } from '#src/libs/db.js'
import { ValidationError } from '#src/errors/app.error.js'

const validators = new Map()

/**
 * Base class for all business logic.
 *  - `static schema`: Ajv schema for the service input, validated (and defaulted) before run().
 *    The worker calls services directly, so it gets the same guarantees as an HTTP request.
 *  - `static transactional`: run inside a unit of work (joins the caller's transaction if any).
 * Services read `this.args` / `this.ctx` and never mutate them.
 */
export class ServiceBase {
  static schema = null
  static transactional = false

  static validator () {
    if (!this.schema) return null
    if (!validators.has(this)) validators.set(this, ajv.compile(this.schema))
    return validators.get(this)
  }

  constructor (args, ctx) {
    this.args = Object.freeze(args)
    this.ctx = ctx
  }

  static async run (args = {}, ctx) {
    const input = structuredClone(args)
    const validate = this.validator()
    if (validate && !validate(input)) {
      throw ValidationError.fromAjv(validate.errors, 'service', `${this.name} received invalid input`)
    }
    if (this.transactional) return withTransaction(ctx, (txCtx) => new this(input, txCtx).run())
    return new this(input, ctx).run()
  }

  async run () {
    throw new Error(`${this.constructor.name} must implement run()`)
  }
}
